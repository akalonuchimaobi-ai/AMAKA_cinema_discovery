import { createServerFn } from "@tanstack/react-start";
import { getAdminSession, hashPasscode, issueAdminToken, isAdmin, requireAdmin, safeEqual } from "@/server/admin-session.server";
import { PROVIDERS } from "@/lib/metadata/providers";
import { isSafeMediaUrl, slugify } from "@/lib/catalog";

const db = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const envPasscode = () => process.env["ADMIN_PASSCODE"]?.trim() || null;
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const getAdminStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { data } = await (await db()).from("admin_credential").select("id").maybeSingle();
  const usesEnv = !!envPasscode();
  return { configured: usesEnv || !!data, needsSetup: !usesEnv && !data, authenticated: await isAdmin() };
});

export const claimAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: { passcode: string }) => ({ passcode: str(d?.passcode, 128) }))
  .handler(async ({ data }) => {
    const sb = await db();
    if (envPasscode()) return { ok: false as const, error: "Passcode is managed by the server configuration." };
    const { data: existing } = await sb.from("admin_credential").select("id").maybeSingle();
    if (existing) return { ok: false as const, error: "Admin access was already set up. Please sign in." };
    if (data.passcode.length < 6) return { ok: false as const, error: "Passcode must be at least 6 characters." };
    const { hash, salt } = await hashPasscode(data.passcode);
    const { error } = await sb.from("admin_credential").insert({ id: 1, passcode_hash: hash, salt });
    if (error) return { ok: false as const, error: "Could not save passcode. Try again." };
    await (await getAdminSession()).update({ admin: true, at: Date.now() });
    await sb.from("sync_logs").insert({ actor: "admin", action: "admin:claim", detail: "Admin passcode created" });
    return { ok: true as const, token: await issueAdminToken() };
  });

export const loginAdmin = createServerFn({ method: "POST" })
  .inputValidator((d: { passcode: string }) => ({ passcode: str(d?.passcode, 128) }))
  .handler(async ({ data }) => {
    let ok = false;
    const env = envPasscode();
    if (env) {
      const [a, b] = await Promise.all([hashPasscode(data.passcode, "env"), hashPasscode(env, "env")]);
      ok = safeEqual(a.hash, b.hash);
    } else {
      const { data: cred } = await (await db()).from("admin_credential").select("passcode_hash, salt").maybeSingle();
      if (!cred) return { ok: false as const, error: "No passcode set yet." };
      ok = safeEqual((await hashPasscode(data.passcode, cred.salt)).hash, cred.passcode_hash);
    }
    if (!ok) {
      await new Promise((r) => setTimeout(r, 500));
      return { ok: false as const, error: "Incorrect passcode." };
    }
    await (await getAdminSession()).update({ admin: true, at: Date.now() });
    return { ok: true as const, token: await issueAdminToken() };
  });

export const logoutAdmin = createServerFn({ method: "POST" }).handler(async () => {
  await (await getAdminSession()).clear();
  return { ok: true };
});

export const changePasscode = createServerFn({ method: "POST" })
  .inputValidator((d: { next: string }) => ({ next: str(d?.next, 128) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    if (envPasscode()) return { ok: false as const, error: "Passcode is managed by server configuration." };
    if (data.next.length < 6) return { ok: false as const, error: "Passcode must be at least 6 characters." };
    const { hash, salt } = await hashPasscode(data.next);
    await (await db()).from("admin_credential").upsert({ id: 1, passcode_hash: hash, salt, updated_at: new Date().toISOString() });
    return { ok: true as const };
  });

export const getDashboard = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const sb = await db();
  const [titles, mirrors, logs, providers, settings] = await Promise.all([
    sb.from("titles").select("*").order("updated_at", { ascending: false }),
    sb.from("stream_mirrors").select("*").order("priority"),
    sb.from("sync_logs").select("*").order("created_at", { ascending: false }).limit(40),
    sb.from("provider_settings").select("*").order("priority"),
    sb.from("platform_settings").select("*"),
  ]);
  return {
    titles: (titles.data ?? []).map((t) => ({ ...t, rating: Number(t.rating) })),
    mirrors: mirrors.data ?? [],
    logs: logs.data ?? [],
    providers: (providers.data ?? []).map((p) => {
      const def = PROVIDERS.find((d) => d.id === p.provider);
      return {
        provider: p.provider, name: def?.name ?? p.provider, needsKey: !!def?.needsKey, keyHelp: def?.keyHelp ?? null,
        canDiscover: !!def?.discover, enabled: p.enabled, priority: p.priority,
        hasKey: !!p.api_key, keyHint: p.api_key ? `••••${p.api_key.slice(-4)}` : null,
      };
    }),
    settings: Object.fromEntries((settings.data ?? []).map((s) => [s.key, s.value])) as Record<string, Record<string, string | number | boolean | null>>,
  };
});

type TitleInput = {
  id?: string; title: string; synopsis: string; year: number; runtime_minutes: number; language: string; origin_country: string;
  categories: string[]; media_type: string; poster_url: string; backdrop_url: string; video_url: string; trailer_url: string;
  rating: number; featured: boolean; locked: boolean;
};
export const saveTitle = createServerFn({ method: "POST" })
  .inputValidator((d: TitleInput) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    const errors: string[] = [];
    const title = str(data.title, 200);
    if (title.length < 1) errors.push("Title is required.");
    const year = Math.round(Number(data.year));
    if (!(year >= 1880 && year <= 2100)) errors.push("Year must be between 1880 and 2100.");
    const urls = { poster_url: str(data.poster_url), backdrop_url: str(data.backdrop_url), video_url: str(data.video_url), trailer_url: str(data.trailer_url) };
    for (const [k, v] of Object.entries(urls)) if (v && !isSafeMediaUrl(v)) errors.push(`${k.replace("_url", "")} link must be a valid http(s) URL.`);
    if (errors.length) return { ok: false as const, error: errors.join(" ") };
    const row = {
      title, synopsis: str(data.synopsis, 4000), year, runtime_minutes: Math.max(1, Math.round(Number(data.runtime_minutes) || 100)),
      language: str(data.language, 60) || "English", origin_country: str(data.origin_country, 80) || "International",
      categories: (data.categories ?? []).map((c) => str(c, 40)).filter(Boolean).slice(0, 6),
      media_type: data.media_type === "tv" ? "tv" : "movie",
      poster_url: urls.poster_url || null, backdrop_url: urls.backdrop_url || null, video_url: urls.video_url || null, trailer_url: urls.trailer_url || null,
      rating: Math.min(10, Math.max(0, Number(Number(data.rating || 0).toFixed(1)))), featured: !!data.featured, locked: !!data.locked,
      updated_at: new Date().toISOString(),
    };
    const sb = await db();
    if (data.id) {
      const { error } = await sb.from("titles").update(row).eq("id", data.id);
      if (error) return { ok: false as const, error: error.message };
      await sb.from("sync_logs").insert({ actor: "admin", action: "title:update", detail: title });
      return { ok: true as const, id: data.id };
    }
    const id = `amk-${crypto.randomUUID().slice(0, 8)}`;
    let slug = slugify(title) || id;
    const { data: clash } = await sb.from("titles").select("id").eq("slug", slug).maybeSingle();
    if (clash) slug = `${slug}-${id.slice(4)}`;
    const { error } = await sb.from("titles").insert({ ...row, id, slug, source_provider: "manual", locked: true });
    if (error) return { ok: false as const, error: error.message };
    await sb.from("sync_logs").insert({ actor: "admin", action: "title:create", detail: title });
    return { ok: true as const, id };
  });

export const deleteTitle = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => ({ id: str(d?.id, 64) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const sb = await db();
    const { error } = await sb.from("titles").delete().eq("id", data.id);
    if (!error) await sb.from("sync_logs").insert({ actor: "admin", action: "title:delete", detail: data.id });
    return { ok: !error };
  });

export const addMirror = createServerFn({ method: "POST" })
  .inputValidator((d: { title_id: string; label: string; url: string; priority: number }) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    if (!isSafeMediaUrl(data.url)) return { ok: false as const, error: "Stream link must be a valid http(s) URL." };
    const { error } = await (await db()).from("stream_mirrors").insert({
      title_id: str(data.title_id, 64), label: str(data.label, 80) || "Mirror", url: str(data.url), priority: Math.max(1, Math.round(Number(data.priority) || 1)),
    });
    return error ? { ok: false as const, error: error.message } : { ok: true as const };
  });

export const updateMirror = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; active?: boolean; remove?: boolean }) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    const t = (await db()).from("stream_mirrors");
    const { error } = data.remove ? await t.delete().eq("id", data.id) : await t.update({ active: !!data.active }).eq("id", data.id);
    return { ok: !error };
  });

export const saveProvider = createServerFn({ method: "POST" })
  .inputValidator((d: { provider: string; enabled: boolean; priority: number; api_key?: string | null }) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    if (!PROVIDERS.some((p) => p.id === data.provider)) return { ok: false };
    const patch: { enabled: boolean; priority: number; updated_at: string; api_key?: string | null } = {
      enabled: !!data.enabled, priority: Math.max(1, Math.round(Number(data.priority) || 10)), updated_at: new Date().toISOString(),
    };
    if (data.api_key !== undefined) patch.api_key = data.api_key ? str(data.api_key, 200) : null;
    const sb = await db();
    const { error } = await sb.from("provider_settings").update(patch).eq("provider", data.provider);
    await sb.from("sync_logs").insert({ actor: "admin", action: "provider:update", detail: `${data.provider} · enabled=${patch.enabled} · priority=${patch.priority}${data.api_key !== undefined ? " · key updated" : ""}` });
    return { ok: !error };
  });

export const saveSettings = createServerFn({ method: "POST" })
  .inputValidator((d: { siteName: string; tagline: string; autoSyncEnabled: boolean; autoSyncHours: number; maxNewPerSync: number }) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    const value = {
      siteName: str(data.siteName, 60) || "AMAKA", tagline: str(data.tagline, 120),
      autoSyncEnabled: !!data.autoSyncEnabled, autoSyncHours: Math.min(168, Math.max(1, Math.round(Number(data.autoSyncHours) || 24))),
      maxNewPerSync: Math.min(100, Math.max(1, Math.round(Number(data.maxNewPerSync) || 20))),
    };
    const { error } = await (await db()).from("platform_settings").upsert({ key: "platform", value, updated_at: new Date().toISOString() });
    return { ok: !error };
  });

export const syncNow = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { runGlobalSync } = await import("@/server/sync.server");
  return runGlobalSync(await db(), "admin");
});

export const syncSearch = createServerFn({ method: "POST" })
  .inputValidator((d: { query: string; commit: boolean }) => ({ query: str(d?.query, 120), commit: !!d?.commit }))
  .handler(async ({ data }) => {
    await requireAdmin();
    if (data.query.length < 2) return { attempts: [], merged: null, outcome: null };
    const { syncByQuery } = await import("@/server/sync.server");
    return syncByQuery(await db(), data.query, data.commit);
  });

export const autoEditNow = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { runAutoEdit } = await import("@/server/sync.server");
  return runAutoEdit(await db(), "admin");
});

export const selfFillNow = createServerFn({ method: "POST" }).handler(async () => {
  await requireAdmin();
  const { runSelfFill } = await import("@/server/sync.server");
  return runSelfFill(await db(), "admin", 12);
});
