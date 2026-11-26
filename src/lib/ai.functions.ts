import { createServerFn } from "@tanstack/react-start";
import { requireAdmin } from "@/server/admin-session.server";

const db = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ai = () => import("@/server/ai.server");

/** Public: Dola, the catalog assistant. Grounded in the live catalog. */
export const askDola = createServerFn({ method: "POST" })
  .inputValidator((d: { messages: Array<{ role: string; content: string }> }) => ({
    messages: (Array.isArray(d?.messages) ? d.messages : []).slice(-10).map((m) => ({ role: m.role === "assistant" ? ("assistant" as const) : ("user" as const), content: str(m.content, 1500) })).filter((m) => m.content),
  }))
  .handler(async ({ data }) => {
    if (!data.messages.length) return { ok: false as const, error: "Say something to Dola." };
    const sb = await db();
    const { data: titles } = await sb.from("titles").select("slug,title,year,origin_country,language,categories,media_type,rating,synopsis").order("rating", { ascending: false }).limit(300);
    const catalog = (titles ?? []).map((t) => `${t.slug} | ${t.title} (${t.year}, ${t.origin_country}, ${t.language}, ${t.media_type}, ${t.categories.join("/")}, ★${t.rating}) — ${t.synopsis.slice(0, 120)}`).join("\n");
    const system = `You are Dola, the warm, concise film concierge for AMAKA — Cinema Without Borders. Recommend ONLY titles from the catalog below. When you mention a title, write it as [Title](/title/slug). Keep answers under 120 words. Reply in the user's language. If nothing fits, say so and suggest the closest options.\n\nCATALOG:\n${catalog}`;
    try {
      const { aiText } = await ai();
      const r = await aiText(sb, "assistant", system, data.messages);
      return { ok: true as const, reply: r.text };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Dola is unavailable right now." };
    }
  });

export const getAiConfig = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const sb = await db();
  const { AI_MODELS, BYO_AI } = await ai();
  const [{ data: route }, { data: keys }, { data: collections }, { data: subs }] = await Promise.all([
    sb.from("platform_settings").select("value").eq("key", "ai_routing").maybeSingle(),
    sb.from("provider_settings").select("provider, api_key").like("provider", "ai_%"),
    sb.from("collections").select("*").order("position"),
    sb.from("subtitle_tracks").select("id,title_id,lang,label,created_at").order("created_at", { ascending: false }),
  ]);
  return {
    models: [...AI_MODELS.map((m) => ({ id: m.id as string, label: m.label, builtIn: true })), ...BYO_AI.map((b) => ({ id: b.id as string, label: `${b.label} — own key`, builtIn: false }))],
    byo: BYO_AI.map((b) => { const k = keys?.find((x) => x.provider === b.id)?.api_key; return { id: b.id as string, label: b.label, hasKey: !!k, keyHint: k ? `••••${k.slice(-4)}` : null }; }),
    routing: (route?.value ?? {}) as Record<string, string>,
    collections: collections ?? [],
    subtitles: subs ?? [],
  };
});

export const saveAiRouting = createServerFn({ method: "POST" })
  .inputValidator((d: Record<string, string>) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    const { AI_MODELS, BYO_AI } = await ai();
    const ok = new Set<string>([...AI_MODELS.map((m) => m.id), ...BYO_AI.map((b) => b.id)]);
    const value: Record<string, string> = {};
    for (const k of ["default", "assistant", "translate", "planner", "autoedit"]) if (ok.has(data[k] ?? "")) value[k] = data[k]!;
    const { error } = await (await db()).from("platform_settings").upsert({ key: "ai_routing", value, updated_at: new Date().toISOString() });
    return { ok: !error };
  });

export const saveAiKey = createServerFn({ method: "POST" })
  .inputValidator((d: { provider: string; api_key: string }) => ({ provider: str(d?.provider, 40), api_key: str(d?.api_key, 300) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    if (!data.provider.startsWith("ai_")) return { ok: false };
    const { error } = await (await db()).from("provider_settings").upsert({ provider: data.provider, api_key: data.api_key || null, priority: 90, updated_at: new Date().toISOString() });
    return { ok: !error };
  });

/** Subtitle translator: SRT or WebVTT in, WebVTT out, cue timings preserved. */
export const translateSubtitles = createServerFn({ method: "POST" })
  .inputValidator((d: { title_id: string; source: string; target: string; save: boolean }) => ({ title_id: str(d?.title_id, 64), source: str(d?.source, 60000), target: str(d?.target, 40), save: !!d?.save }))
  .handler(async ({ data }) => {
    await requireAdmin();
    if (!data.source || !data.target) return { ok: false as const, error: "Paste subtitles and choose a language." };
    const { toVtt, splitCues, joinCues } = await import("@/lib/subtitles");
    const cues = splitCues(toVtt(data.source));
    if (!cues.length) return { ok: false as const, error: "No subtitle cues found — paste SRT or WebVTT text." };
    const sb = await db();
    const { aiText, parseJson } = await ai();
    const out: string[] = [];
    try {
      for (let i = 0; i < cues.length; i += 60) {
        const batch = cues.slice(i, i + 60);
        const r = await aiText(sb, "translate", `Translate subtitle lines into ${data.target}. Return ONLY a JSON array of strings, same length and order as the input. Keep line breaks as \\n. Keep names untranslated.`, [{ role: "user", content: JSON.stringify(batch.map((c) => c.text)) }]);
        const arr = parseJson<string[]>(r.text);
        if (!arr || arr.length !== batch.length) return { ok: false as const, error: "The AI returned an incomplete translation — try again." };
        out.push(...arr);
      }
    } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : "Translation failed" }; }
    const vtt = joinCues(cues.map((c, i) => ({ ...c, text: out[i] ?? c.text })));
    if (data.save && data.title_id) {
      const lang = data.target.slice(0, 2).toLowerCase();
      await sb.from("subtitle_tracks").insert({ title_id: data.title_id, lang, label: data.target, vtt });
      await sb.from("sync_logs").insert({ actor: "admin", action: "subtitles:translate", detail: `${data.title_id} → ${data.target}` });
    }
    return { ok: true as const, vtt, cues: cues.length };
  });

export const saveSubtitle = createServerFn({ method: "POST" })
  .inputValidator((d: { title_id: string; label: string; source?: string; remove?: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin();
    const sb = await db();
    if (data.remove) { await sb.from("subtitle_tracks").delete().eq("id", data.remove); return { ok: true as const }; }
    const { toVtt } = await import("@/lib/subtitles");
    const vtt = toVtt(str(data.source, 200000));
    if (!vtt.includes("-->")) return { ok: false as const, error: "No subtitle cues found." };
    const label = str(data.label, 40) || "English";
    const { error } = await sb.from("subtitle_tracks").insert({ title_id: str(data.title_id, 64), lang: label.slice(0, 2).toLowerCase(), label, vtt });
    return error ? { ok: false as const, error: error.message } : { ok: true as const };
  });

/** AI catalog planner: proposes discovery collections from the real catalog. */
export const planCollections = createServerFn({ method: "POST" })
  .inputValidator((d: { brief: string; save: boolean }) => ({ brief: str(d?.brief, 500), save: !!d?.save }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const sb = await db();
    const { data: titles } = await sb.from("titles").select("id,title,year,origin_country,categories,media_type,rating");
    const list = (titles ?? []).map((t) => `${t.id} | ${t.title} (${t.year}, ${t.origin_country}, ${t.media_type}, ${t.categories.join("/")}, ★${t.rating})`).join("\n");
    const { aiText, parseJson } = await ai();
    try {
      const r = await aiText(sb, "planner", `You are AMAKA's catalog curator. Create 3 to 5 themed discovery collections using ONLY the ids below. Each needs 4-12 titles. Return ONLY JSON: [{"name":"...","description":"one sentence","title_ids":["..."]}].\n\nCATALOG:\n${list}`, [{ role: "user", content: data.brief || "Build a balanced set of collections that highlight global cinema." }]);
      const ids = new Set((titles ?? []).map((t) => t.id));
      const plan = (parseJson<Array<{ name: string; description: string; title_ids: string[] }>>(r.text) ?? [])
        .map((c) => ({ name: str(c.name, 60), description: str(c.description, 200), title_ids: (c.title_ids ?? []).filter((id) => ids.has(id)) }))
        .filter((c) => c.name && c.title_ids.length >= 2).slice(0, 6);
      if (!plan.length) return { ok: false as const, error: "The AI didn't return usable collections — try a different brief." };
      if (data.save) await sb.from("collections").insert(plan.map((c, i) => ({ ...c, position: 10 + i })));
      return { ok: true as const, plan, model: r.model };
    } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : "Planner failed" }; }
  });

export const deleteCollection = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => ({ id: str(d?.id, 64) }))
  .handler(async ({ data }) => { await requireAdmin(); await (await db()).from("collections").delete().eq("id", data.id); return { ok: true }; });

/** AI rewrite of a single title's synopsis (respects locked titles unless empty). */
export const aiRewriteSynopsis = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; force?: boolean }) => ({ id: str(d?.id, 64), force: !!d?.force }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const sb = await db();
    const { data: t } = await sb.from("titles").select("*").eq("id", data.id).maybeSingle();
    if (!t) return { ok: false as const, error: "Title not found" };
    if (t.locked && t.synopsis.length > 40 && !data.force) return { ok: false as const, error: "This title is curated (locked). Unlock it to let AI rewrite the synopsis." };
    const { aiText } = await ai();
    try {
      const r = await aiText(sb, "autoedit", "Write a vivid, spoiler-free streaming synopsis of 50-80 words. Plain text only. If you don't know the work, write from the given facts without inventing plot specifics.", [{ role: "user", content: `${t.title} (${t.year}), ${t.media_type}, ${t.origin_country}, ${t.language}, genres ${t.categories.join(", ")}. Current text: ${t.synopsis}` }]);
      const synopsis = r.text.trim().replace(/^"|"$/g, "").slice(0, 1200);
      if (synopsis.length < 20) return { ok: false as const, error: "AI returned an empty synopsis." };
      await sb.from("titles").update({ synopsis, updated_at: new Date().toISOString() }).eq("id", t.id);
      return { ok: true as const, synopsis };
    } catch (e) { return { ok: false as const, error: e instanceof Error ? e.message : "AI failed" }; }
  });
