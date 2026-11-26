import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, Languages, Loader2, Sparkles, Trash2, Wand2 } from "lucide-react";
import { aiRewriteSynopsis, deleteCollection, getAiConfig, planCollections, saveAiKey, saveAiRouting, saveSubtitle, translateSubtitles } from "@/lib/ai.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

type T = { id: string; title: string };
const TASKS = [
  ["default", "Default"], ["assistant", "Dola chat assistant"], ["translate", "Subtitle translator"], ["planner", "Catalog planner"], ["autoedit", "Synopsis writer"],
] as const;
const sel = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

const Box = ({ icon: I, title, desc, children }: { icon: typeof Bot; title: string; desc: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-border bg-card p-5 md:p-6">
    <h2 className="flex items-center gap-2 font-display text-xl"><I className="size-5 text-primary" />{title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
    <div className="mt-4">{children}</div>
  </section>
);

export function AiSynopsisButton({ id, onText }: { id: string; onText: (t: string) => void }) {
  const run = useServerFn(aiRewriteSynopsis);
  const m = useMutation({ mutationFn: () => run({ data: { id, force: true } }), onSuccess: (r) => (r.ok ? (onText(r.synopsis), toast.success("Synopsis written")) : toast.error(r.error)) });
  return <Button type="button" size="sm" variant="ghost" onClick={() => m.mutate()} disabled={m.isPending}>{m.isPending ? <Loader2 className="animate-spin" /> : <Wand2 />}Write with AI</Button>;
}

export function AiStudio({ titles, onDone }: { titles: T[]; onDone: () => void }) {
  const fetchCfg = useServerFn(getAiConfig);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["ai-config"], queryFn: () => fetchCfg() });
  const reload = () => { qc.invalidateQueries({ queryKey: ["ai-config"] }); onDone(); };
  if (q.isLoading || !q.data) return <div className="grid place-items-center py-16"><Loader2 className="size-6 animate-spin text-primary" /></div>;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Routing cfg={q.data} onSaved={reload} />
      <Planner cfg={q.data} onSaved={reload} />
      <Translator cfg={q.data} titles={titles} onSaved={reload} />
    </div>
  );
}

type Cfg = Awaited<ReturnType<typeof getAiConfig>>;

function Routing({ cfg, onSaved }: { cfg: Cfg; onSaved: () => void }) {
  const save = useServerFn(saveAiRouting);
  const saveKey = useServerFn(saveAiKey);
  const [r, setR] = useState<Record<string, string>>({ default: "openai/gpt-6.1-sol", ...cfg.routing });
  const [keys, setKeys] = useState<Record<string, string>>({});
  return (
    <Box icon={Bot} title="Model routing" desc="Pick which AI model handles each job. ChatGPT, Gemini and Claude are built in — no keys needed. Grok, Kimi and Groq/Qwen use your own keys. If a chosen model fails, AMAKA falls back to ChatGPT.">
      <div className="grid gap-3">
        {TASKS.map(([k, label]) => (
          <div key={k} className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-center">
            <Label htmlFor={`route-${k}`}>{label}</Label>
            <select id={`route-${k}`} className={sel} value={r[k] ?? ""} onChange={(e) => setR({ ...r, [k]: e.target.value })}>
              {k !== "default" && <option value="">Use default</option>}
              {cfg.models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </div>
        ))}
        <Button className="justify-self-start" onClick={async () => { const x = await save({ data: r }); x.ok ? toast.success("Routing saved") : toast.error("Could not save"); onSaved(); }}>Save routing</Button>
        <div className="mt-2 grid gap-2 border-t border-border pt-4">
          {cfg.byo.map((b) => (
            <form key={b.id} className="flex items-center gap-2" onSubmit={async (e) => { e.preventDefault(); await saveKey({ data: { provider: b.id, api_key: keys[b.id] ?? "" } }); setKeys({ ...keys, [b.id]: "" }); toast.success(`${b.label} key saved`); onSaved(); }}>
              <span className="w-32 shrink-0 text-sm">{b.label}</span>
              <Input type="password" aria-label={`${b.label} API key`} placeholder={b.keyHint ?? "API key"} value={keys[b.id] ?? ""} onChange={(e) => setKeys({ ...keys, [b.id]: e.target.value })} />
              <Button size="sm" variant="secondary" type="submit">Save</Button>
            </form>
          ))}
        </div>
      </div>
    </Box>
  );
}

function Planner({ cfg, onSaved }: { cfg: Cfg; onSaved: () => void }) {
  const plan = useServerFn(planCollections);
  const del = useServerFn(deleteCollection);
  const [brief, setBrief] = useState("");
  const m = useMutation({ mutationFn: (save: boolean) => plan({ data: { brief, save } }), onSuccess: (r, save) => { if (!r.ok) toast.error(r.error); else if (save) { toast.success("Collections published to the home page"); onSaved(); } } });
  return (
    <Box icon={Sparkles} title="AI catalog planner" desc="Describe a theme and the AI curates discovery collections from your catalog. Published collections appear as rows on the home page.">
      <Textarea rows={2} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. Weekend picks: West African thrillers and feel-good Korean series" aria-label="Planner brief" />
      <div className="mt-2 flex gap-2">
        <Button variant="secondary" onClick={() => m.mutate(false)} disabled={m.isPending}>{m.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}Preview</Button>
        {m.data?.ok && <Button onClick={() => m.mutate(true)} disabled={m.isPending}>Publish these</Button>}
      </div>
      {m.data?.ok && <ul className="mt-3 space-y-2 text-sm">{m.data.plan.map((c) => <li key={c.name}><p className="font-medium">{c.name} <span className="text-xs text-muted-foreground">· {c.title_ids.length} titles</span></p><p className="text-xs text-muted-foreground">{c.description}</p></li>)}</ul>}
      {cfg.collections.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-2 text-xs uppercase tracking-widest text-muted-foreground">Live collections</p>
          <ul className="space-y-1">{cfg.collections.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{c.name} <span className="text-xs text-muted-foreground">({c.title_ids.length})</span></span>
              <Button size="icon" variant="ghost" aria-label={`Remove ${c.name}`} onClick={async () => { await del({ data: { id: c.id } }); onSaved(); }}><Trash2 className="text-destructive" /></Button></li>
          ))}</ul>
        </div>
      )}
    </Box>
  );
}

function Translator({ cfg, titles, onSaved }: { cfg: Cfg; titles: T[]; onSaved: () => void }) {
  const tr = useServerFn(translateSubtitles);
  const up = useServerFn(saveSubtitle);
  const [titleId, setTitleId] = useState(titles[0]?.id ?? "");
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("French");
  const m = useMutation({ mutationFn: (save: boolean) => tr({ data: { title_id: titleId, source, target, save } }), onSuccess: (r, save) => { if (!r.ok) toast.error(r.error); else { toast.success(save ? `Saved ${target} subtitles (${r.cues} lines)` : `Translated ${r.cues} lines`); if (save) onSaved(); } } });
  const name = (id: string) => titles.find((t) => t.id === id)?.title ?? id;
  return (
    <Box icon={Languages} title="Subtitles & translator" desc="Paste SRT or WebVTT subtitles. Upload them as-is, or translate into any language with AI — timings stay intact. Saved tracks show up in the player's captions menu.">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="sub-title">Title</Label><select id="sub-title" className={sel} value={titleId} onChange={(e) => setTitleId(e.target.value)}>{titles.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
        <div className="space-y-1"><Label htmlFor="sub-lang">Language</Label><Input id="sub-lang" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="French, Yoruba, Swahili…" /></div>
      </div>
      <Textarea className="mt-3 font-mono text-xs" rows={6} value={source} onChange={(e) => setSource(e.target.value)} placeholder={"1\n00:00:01,000 --> 00:00:03,000\nWelcome to AMAKA"} aria-label="Subtitle text" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="secondary" disabled={m.isPending || !source} onClick={() => m.mutate(false)}>{m.isPending ? <Loader2 className="animate-spin" /> : <Languages />}Translate preview</Button>
        <Button disabled={m.isPending || !source} onClick={() => m.mutate(true)}>Translate & save</Button>
        <Button variant="outline" disabled={!source} onClick={async () => { const r = await up({ data: { title_id: titleId, label: target, source } }); r.ok ? (toast.success("Subtitles uploaded"), onSaved()) : toast.error(r.error); }}>Upload as {target || "track"}</Button>
      </div>
      {m.data?.ok && <pre className="mt-3 max-h-48 overflow-auto rounded-md bg-secondary p-3 text-xs">{m.data.vtt}</pre>}
      {cfg.subtitles.length > 0 && (
        <ul className="mt-4 space-y-1 border-t border-border pt-3 text-sm">{cfg.subtitles.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-2"><span className="truncate">{name(s.title_id)} <Badge variant="outline" className="ml-1">{s.label}</Badge></span>
            <Button size="icon" variant="ghost" aria-label={`Remove ${s.label} subtitles`} onClick={async () => { await up({ data: { title_id: s.title_id, label: s.label, remove: s.id } }); onSaved(); }}><Trash2 className="text-destructive" /></Button></li>
        ))}</ul>
      )}
    </Box>
  );
}
