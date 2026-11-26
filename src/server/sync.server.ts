import { PROVIDERS, providerById } from "@/lib/metadata/providers";
import { candidateToNewTitle, mergeIntoExisting, reconcileCandidates, sameWork, type MetadataCandidate } from "@/lib/metadata/reconcile";
import { slugify, type Title } from "@/lib/catalog";
import { autoEditPatch, missingFields } from "@/lib/metadata/autoedit";

type Admin = (typeof import("@/integrations/supabase/client.server"))["supabaseAdmin"];
export type Attempt = { provider: string; status: "hit" | "miss" | "skipped" | "error"; detail: string };

async function loadProviders(db: Admin) {
  const { data } = await db.from("provider_settings").select("provider, api_key, enabled, priority").order("priority");
  return (data ?? [])
    .map((r) => ({ ...r, def: providerById(r.provider) }))
    .filter((r): r is typeof r & { def: NonNullable<typeof r.def> } => !!r.def);
}

export async function log(db: Admin, actor: string, action: string, detail: string) {
  await db.from("sync_logs").insert({ actor, action, detail });
}

async function upsertCandidate(db: Admin, merged: MetadataCandidate, existingAll: Title[]) {
  const slug = slugify(merged.title);
  const existing = existingAll.find((t) => t.slug === slug || t.title.toLowerCase() === merged.title.toLowerCase());
  const incoming = candidateToNewTitle(merged, `amk-${crypto.randomUUID().slice(0, 8)}`);
  if (existing) {
    const patch = mergeIntoExisting(existing, incoming);
    if (Object.keys(patch).length) {
      await db.from("titles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", existing.id);
      return { status: "updated" as const, title: existing.title };
    }
    return { status: "unchanged" as const, title: existing.title };
  }
  const { error } = await db.from("titles").insert({ ...incoming, external_ids: { [merged.provider]: merged.externalId } });
  if (error) return { status: "error" as const, title: incoming.title, error: error.message };
  existingAll.push({ ...incoming, featured: false } as Title);
  if (merged.director) await db.from("cast_members").insert({ title_id: incoming.id, name: merged.director, role: "director" });
  return { status: "created" as const, title: incoming.title };
}

/** Search every enabled provider in priority order and reconcile. */
export async function syncByQuery(db: Admin, query: string, commit: boolean) {
  const providers = await loadProviders(db);
  const attempts: Attempt[] = [];
  const results = await Promise.all(
    providers.map(async (p) => {
      if (!p.enabled) return attempts.push({ provider: p.def.name, status: "skipped", detail: "Disabled" }), null;
      if (p.def.needsKey && !p.api_key) return attempts.push({ provider: p.def.name, status: "skipped", detail: "No API key" }), null;
      try {
        const hit = await p.def.search(query, p.api_key);
        attempts.push({ provider: p.def.name, status: hit ? "hit" : "miss", detail: hit ? `Matched "${hit.title}"` : "No match" });
        return hit;
      } catch (e) {
        attempts.push({ provider: p.def.name, status: "error", detail: e instanceof Error ? e.message : "Lookup failed" });
        return null;
      }
    }),
  );
  const hits = results.filter((x): x is MetadataCandidate => !!x);
  const primary = hits[0];
  const merged = primary ? reconcileCandidates(hits.filter((h) => sameWork(primary, h))) : null;
  let outcome: Awaited<ReturnType<typeof upsertCandidate>> | null = null;
  if (merged && commit) {
    const { data } = await db.from("titles").select("*");
    outcome = await upsertCandidate(db, merged, (data ?? []) as Title[]);
    await log(db, `metadata:${merged.provider}`, "metadata:search", `${outcome.status} "${outcome.title}"`);
  }
  return { attempts, merged, outcome };
}

/** Pull new global drops from every provider that supports discovery. */
export async function runGlobalSync(db: Admin, actor: string) {
  const { data: settingsRow } = await db.from("platform_settings").select("value").eq("key", "platform").maybeSingle();
  const maxNew = Number((settingsRow?.value as Record<string, unknown> | null)?.["maxNewPerSync"] ?? 20);
  const providers = (await loadProviders(db)).filter((p) => p.enabled && p.def.discover && (!p.def.needsKey || p.api_key));
  const attempts: Attempt[] = [];
  const pool: MetadataCandidate[] = [];
  for (const p of providers) {
    try {
      const items = await p.def.discover!(p.api_key);
      attempts.push({ provider: p.def.name, status: items.length ? "hit" : "miss", detail: `${items.length} items` });
      pool.push(...items);
    } catch (e) {
      attempts.push({ provider: p.def.name, status: "error", detail: e instanceof Error ? e.message : "Failed" });
    }
  }
  for (const p of PROVIDERS.filter((d) => d.discover && !providers.some((x) => x.def.id === d.id)))
    attempts.push({ provider: p.name, status: "skipped", detail: p.needsKey ? "No API key or disabled" : "Disabled" });

  // Group the same work across providers (pool is already in priority order).
  const groups: MetadataCandidate[][] = [];
  for (const c of pool) {
    const g = groups.find((grp) => sameWork(grp[0]!, c));
    if (g) g.push(c); else groups.push([c]);
  }
  const { data } = await db.from("titles").select("*");
  const all = (data ?? []) as Title[];
  const counts = { created: 0, updated: 0, unchanged: 0, error: 0 };
  for (const g of groups) {
    const merged = reconcileCandidates(g);
    if (!merged || !merged.poster_url) continue;
    const isNew = !all.some((t) => t.slug === slugify(merged.title));
    if (isNew && counts.created >= maxNew) continue;
    const r = await upsertCandidate(db, merged, all);
    counts[r.status]++;
  }
  const detail = `+${counts.created} new · ${counts.updated} refreshed · ${counts.unchanged} unchanged${counts.error ? ` · ${counts.error} errors` : ""}`;
  await log(db, actor, "catalog:sync", detail);
  try { await runAutoEdit(db, actor); await runSelfFill(db, actor, 6); } catch { /* maintenance is best-effort */ }
  await db.from("platform_settings").upsert({ key: "sync_state", value: { lastRunAt: new Date().toISOString(), lastResult: detail }, updated_at: new Date().toISOString() });
  return { attempts, counts, detail };
}

/** Auto-Edit: normalise every catalog record (curated values are never rewritten). */
export async function runAutoEdit(db: Admin, actor: string) {
  const { data } = await db.from("titles").select("*");
  let fixed = 0;
  const changes: string[] = [];
  for (const t of (data ?? []) as Title[]) {
    const patch = autoEditPatch({ ...t, rating: Number(t.rating) });
    if (!Object.keys(patch).length) continue;
    const { error } = await db.from("titles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", t.id);
    if (!error) { fixed++; changes.push(`${t.title}: ${Object.keys(patch).join(", ")}`); }
  }
  const detail = `${fixed} titles cleaned`;
  await log(db, actor, "catalog:autoedit", detail);
  return { fixed, changes: changes.slice(0, 50), detail };
}

/** Self-Fill: look up incomplete titles across providers and fill only missing/placeholder fields. */
export async function runSelfFill(db: Admin, actor: string, limit = 12) {
  const { data } = await db.from("titles").select("*").order("updated_at", { ascending: true });
  const all = (data ?? []) as Title[];
  const todo = all.filter((t) => missingFields(t).length).slice(0, limit);
  const providers = (await loadProviders(db)).filter((p) => p.enabled && (!p.def.needsKey || p.api_key));
  let filled = 0;
  const changes: string[] = [];
  for (const t of todo) {
    const hits = (await Promise.all(providers.map((p) => p.def.search(t.title, p.api_key).catch(() => null))))
      .filter((h): h is MetadataCandidate => !!h && slugify(h.title) === slugify(t.title));
    const merged = reconcileCandidates(hits);
    if (!merged) continue;
    const patch = mergeIntoExisting({ ...t, rating: Number(t.rating) }, candidateToNewTitle(merged, t.id));
    if (Object.keys(patch).length) {
      await db.from("titles").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", t.id);
      filled++; changes.push(`${t.title}: ${Object.keys(patch).join(", ")}`);
    } else {
      await db.from("titles").update({ updated_at: new Date().toISOString() }).eq("id", t.id);
    }
    if (merged.director) {
      const { data: c } = await db.from("cast_members").select("id").eq("title_id", t.id).eq("role", "director").maybeSingle();
      if (!c) await db.from("cast_members").insert({ title_id: t.id, name: merged.director, role: "director" });
    }
  }
  const detail = `${filled}/${todo.length} incomplete titles filled`;
  await log(db, actor, "catalog:selffill", detail);
  return { checked: todo.length, filled, changes, detail };
}
