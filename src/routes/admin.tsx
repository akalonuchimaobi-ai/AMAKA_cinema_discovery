import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, CircleSlash, KeyRound, Loader2, LogOut, Pencil, Plus, RefreshCw, Search, Star, Trash2, XCircle } from "lucide-react";
import {
  addMirror, changePasscode, deleteTitle, getAdminStatus, getDashboard, logoutAdmin, saveProvider, saveSettings, saveTitle, syncNow, syncSearch, updateMirror, autoEditNow, selfFillNow,
} from "@/lib/admin.functions";
import { AiStudio, AiSynopsisButton } from "@/components/amaka/AiStudio";
import { adminToken } from "@/lib/admin-token";
import { PasscodeModal } from "@/components/amaka/PasscodeModal";
import { MediaImage } from "@/components/amaka/MediaImage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { Title } from "@/lib/catalog";

export const Route = createFileRoute("/admin")({
  ssr: false,
  loader: () => getAdminStatus(),
  head: () => ({ meta: [{ title: "Admin Dashboard — AMAKA" }, { name: "description", content: "AMAKA catalog administration." }, { property: "og:title", content: "AMAKA Admin" }, { property: "og:description", content: "Catalog administration" }, { name: "robots", content: "noindex" }] }),
  component: AdminPage,
});

type Dash = Awaited<ReturnType<typeof getDashboard>>;
type Attempt = { provider: string; status: string; detail: string };

function AdminPage() {
  const status = Route.useLoaderData();
  const router = useRouter();
  const [gate, setGate] = useState(!status.authenticated);
  if (!status.authenticated)
    return (
      <main className="grid min-h-screen place-items-center px-4 text-center">
        <div>
          <KeyRound className="mx-auto size-10 text-primary" />
          <h1 className="mt-4 font-display text-3xl">Admin dashboard locked</h1>
          <p className="mt-2 text-muted-foreground">Unlock with your passcode to manage AMAKA.</p>
          <Button className="mt-6" onClick={() => setGate(true)}>Enter passcode</Button>
        </div>
        <PasscodeModal open={gate} onOpenChange={(o) => { setGate(o); if (!o) void router.invalidate(); }} />
      </main>
    );
  return <Dashboard />;
}

function Dashboard() {
  const fetchDash = useServerFn(getDashboard);
  const qc = useQueryClient();
  const router = useRouter();
  const logout = useServerFn(logoutAdmin);
  const q = useQuery({ queryKey: ["admin"], queryFn: () => fetchDash() });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin"] }); qc.invalidateQueries({ queryKey: ["catalog"] }); qc.invalidateQueries({ queryKey: ["title"] }); };

  if (q.isLoading) return <main className="grid min-h-screen place-items-center"><Loader2 className="size-8 animate-spin text-primary" /></main>;
  if (q.error || !q.data)
    return <main className="grid min-h-screen place-items-center text-center"><div><p>Couldn't load the dashboard.</p><Button className="mt-4" onClick={() => router.invalidate()}>Retry</Button></div></main>;
  const d = q.data;

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 pb-20 pt-24 md:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">Control room</p>
          <h1 className="font-display text-3xl md:text-4xl">Admin Dashboard</h1>
        </div>
        <Button variant="outline" onClick={async () => { await logout(); adminToken.clear(); qc.removeQueries({ queryKey: ["admin"] }); router.invalidate(); }}><LogOut />Lock</Button>
      </div>
      <Tabs defaultValue="sync">
        <TabsList className="no-scrollbar mb-6 flex h-auto w-full justify-start overflow-x-auto bg-secondary p-1">
          <TabsTrigger value="sync">Sync</TabsTrigger>
          <TabsTrigger value="catalog">Catalog ({d.titles.length})</TabsTrigger>
          <TabsTrigger value="sources">Sources & keys</TabsTrigger>
          <TabsTrigger value="ai">AI Studio</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          <TabsTrigger value="logs">Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="sync"><SyncPanel d={d} onDone={refresh} /></TabsContent>
        <TabsContent value="catalog"><CatalogPanel d={d} onDone={refresh} /></TabsContent>
        <TabsContent value="sources"><SourcesPanel d={d} onDone={refresh} /></TabsContent>
        <TabsContent value="ai"><AiStudio titles={d.titles} onDone={refresh} /></TabsContent>
        <TabsContent value="settings"><SettingsPanel d={d} onDone={refresh} /></TabsContent>
        <TabsContent value="logs"><LogsPanel d={d} /></TabsContent>
      </Tabs>
    </main>
  );
}

const Panel = ({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-border bg-card p-5 md:p-6">
    <h2 className="font-display text-xl">{title}</h2>
    {desc && <p className="mt-1 text-sm text-muted-foreground">{desc}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

function Attempts({ list }: { list: Attempt[] }) {
  return (
    <ul className="grid gap-1.5 text-sm">
      {list.map((a) => (
        <li key={a.provider} className="flex items-center gap-2">
          {a.status === "hit" ? <CheckCircle2 className="size-4 text-primary" /> : a.status === "error" ? <XCircle className="size-4 text-destructive" /> : <CircleSlash className="size-4 text-muted-foreground" />}
          <span className="font-medium">{a.provider}</span><span className="text-muted-foreground">— {a.detail}</span>
        </li>
      ))}
    </ul>
  );
}

function SyncPanel({ d, onDone }: { d: Dash; onDone: () => void }) {
  const run = useServerFn(syncNow);
  const search = useServerFn(syncSearch);
  const [query, setQuery] = useState("");
  const sync = useMutation({ mutationFn: () => run(), onSuccess: (r) => { toast.success(`Sync finished: ${r.detail}`); onDone(); }, onError: () => toast.error("Sync failed") });
  const look = useMutation({ mutationFn: (commit: boolean) => search({ data: { query, commit } }), onSuccess: (r, commit) => { if (commit && r.outcome) { toast.success(`${r.outcome.status}: ${r.outcome.title}`); onDone(); } } });
  const state = d.settings["sync_state"] as { lastRunAt?: string | null; lastResult?: string } | undefined;
  const platform = d.settings["platform"] as { autoSyncEnabled?: boolean; autoSyncHours?: number } | undefined;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Global catalog sync" desc="Pulls new drops from every enabled source, merges duplicates by priority, and only fills gaps in existing entries.">
        <div className="space-y-3 text-sm">
          <p><span className="text-muted-foreground">Last run: </span>{state?.lastRunAt ? new Date(state.lastRunAt).toLocaleString() : "Never"}</p>
          {state?.lastResult && <p className="text-muted-foreground">{state.lastResult}</p>}
          <p><span className="text-muted-foreground">Automatic sync: </span>{platform?.autoSyncEnabled ? `every ${platform.autoSyncHours ?? 24}h` : "off"}</p>
          <Button onClick={() => sync.mutate()} disabled={sync.isPending} className="shadow-gold">
            {sync.isPending ? <Loader2 className="animate-spin" /> : <RefreshCw />}Sync now
          </Button>
          {sync.data && <Attempts list={sync.data.attempts} />}
        </div>
      </Panel>
      <MaintenancePanel onDone={onDone} />
      <Panel title="Fetch a specific title" desc="Searches all sources at once and reconciles the results before adding.">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); look.mutate(false); }}>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. Parasite, Shōgun, Lionheart" aria-label="Title to fetch" />
          <Button type="submit" variant="secondary" disabled={look.isPending || query.trim().length < 2}>{look.isPending ? <Loader2 className="animate-spin" /> : <Search />}Look up</Button>
        </form>
        {look.data && (
          <div className="mt-4 space-y-4">
            <Attempts list={look.data.attempts} />
            {look.data.merged ? (
              <div className="flex gap-3 rounded-lg border border-border bg-secondary/50 p-3">
                <MediaImage src={look.data.merged.poster_url} alt={look.data.merged.title} className="aspect-[2/3] w-20 shrink-0 rounded" />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{look.data.merged.title} <span className="text-muted-foreground">({look.data.merged.year ?? "?"})</span></p>
                  <p className="text-xs text-primary">via {look.data.merged.provider}</p>
                  <p className="mt-1 line-clamp-3 text-muted-foreground">{look.data.merged.synopsis}</p>
                  {look.data.outcome ? <Badge className="mt-2">{look.data.outcome.status}</Badge> :
                    <Button size="sm" className="mt-2" onClick={() => look.mutate(true)} disabled={look.isPending}><Plus />Add to catalog</Button>}
                </div>
              </div>
            ) : <p className="text-sm text-muted-foreground">No source found a match.</p>}
          </div>
        )}
      </Panel>
    </div>
  );
}

function MaintenancePanel({ onDone }: { onDone: () => void }) {
  const edit = useServerFn(autoEditNow);
  const fill = useServerFn(selfFillNow);
  const ae = useMutation({ mutationFn: () => edit(), onSuccess: (r) => { toast.success(r.detail); onDone(); }, onError: () => toast.error("Auto-edit failed") });
  const sf = useMutation({ mutationFn: () => fill(), onSuccess: (r) => { toast.success(r.detail); onDone(); }, onError: () => toast.error("Self-fill failed") });
  const changes = (ae.data?.changes ?? []).concat(sf.data?.changes ?? []);
  return (
    <Panel title="Self-fill & auto-edit" desc="Self-fill looks up incomplete titles across every source and fills only empty or placeholder fields. Auto-edit tidies names, genres, countries, languages and broken links. Both also run after every sync; curated (locked) values are never rewritten.">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => sf.mutate()} disabled={sf.isPending}>{sf.isPending ? <Loader2 className="animate-spin" /> : <Search />}Self-fill missing data</Button>
        <Button variant="secondary" onClick={() => ae.mutate()} disabled={ae.isPending}>{ae.isPending ? <Loader2 className="animate-spin" /> : <Pencil />}Auto-edit catalog</Button>
      </div>
      {changes.length > 0 && <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-xs text-muted-foreground">{changes.map((c) => <li key={c}>{c}</li>)}</ul>}
      {(ae.data && !ae.data.fixed) || (sf.data && !sf.data.filled) ? <p className="mt-3 text-xs text-muted-foreground">Nothing needed changing.</p> : null}
    </Panel>
  );
}

const blank = { title: "", synopsis: "", year: new Date().getFullYear(), runtime_minutes: 100, language: "English", origin_country: "", categories: "Drama", media_type: "movie", poster_url: "", backdrop_url: "", video_url: "", trailer_url: "", rating: 7, featured: false, locked: true };
type Form = typeof blank & { id?: string };

function CatalogPanel({ d, onDone }: { d: Dash; onDone: () => void }) {
  const [filter, setFilter] = useState("");
  const [edit, setEdit] = useState<Form | null>(null);
  const save = useServerFn(saveTitle);
  const del = useServerFn(deleteTitle);
  const list = d.titles.filter((t) => t.title.toLowerCase().includes(filter.toLowerCase()));
  const toggleFeatured = async (t: (typeof d.titles)[number]) => {
    const r = await save({ data: { ...t, poster_url: t.poster_url ?? "", backdrop_url: t.backdrop_url ?? "", video_url: t.video_url ?? "", trailer_url: t.trailer_url ?? "", featured: !t.featured } });
    if (r.ok) onDone(); else toast.error(r.error);
  };
  return (
    <Panel title="Catalog" desc="Locked titles are curated: automatic syncs only fill missing fields and never overwrite them.">
      <div className="mb-4 flex gap-2">
        <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter titles" aria-label="Filter titles" />
        <Button onClick={() => setEdit({ ...blank })}><Plus />Add title</Button>
      </div>
      <ul className="divide-y divide-border">
        {list.map((t) => (
          <li key={t.id} className="flex items-center gap-3 py-2.5">
            <MediaImage src={t.poster_url} alt={t.title} className="aspect-[2/3] w-10 shrink-0 rounded" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{t.title} {t.locked && <Badge variant="outline" className="ml-1 text-[10px]">locked</Badge>}</p>
              <p className="truncate text-xs text-muted-foreground">{t.year} · {t.origin_country} · {t.media_type} · {t.source_provider} · {d.mirrors.filter((m) => m.title_id === t.id).length} streams</p>
            </div>
            <Button size="icon" variant="ghost" aria-label={t.featured ? "Unfeature" : "Feature"} onClick={() => toggleFeatured(t)}>
              <Star className={t.featured ? "fill-primary text-primary" : ""} />
            </Button>
            <Button size="icon" variant="ghost" aria-label={`Edit ${t.title}`} onClick={() => setEdit({ ...t, categories: t.categories.join(", "), poster_url: t.poster_url ?? "", backdrop_url: t.backdrop_url ?? "", video_url: t.video_url ?? "", trailer_url: t.trailer_url ?? "" })}><Pencil /></Button>
            <Button size="icon" variant="ghost" aria-label={`Delete ${t.title}`} onClick={async () => { if (confirm(`Delete "${t.title}"?`)) { await del({ data: { id: t.id } }); onDone(); } }}><Trash2 className="text-destructive" /></Button>
          </li>
        ))}
      </ul>
      {edit && <TitleEditor form={edit} d={d} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onDone(); }} />}
    </Panel>
  );
}

function TitleEditor({ form: initial, d, onClose, onSaved }: { form: Form; d: Dash; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = useServerFn(saveTitle);
  const add = useServerFn(addMirror);
  const upd = useServerFn(updateMirror);
  const [mirror, setMirror] = useState({ label: "", url: "", priority: 1 });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const mirrors = d.mirrors.filter((m) => m.title_id === f.id);
  const field = (k: keyof Form, label: string, type = "text") => (
    <div className="space-y-1"><Label htmlFor={`f-${k}`}>{label}</Label>
      <Input id={`f-${k}`} type={type} value={String(f[k] ?? "")} onChange={(e) => set(k, (type === "number" ? Number(e.target.value) : e.target.value) as never)} /></div>
  );
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await save({ data: { ...f, categories: f.categories.split(",").map((c) => c.trim()).filter(Boolean) } as Parameters<typeof save>[0]["data"] });
    setBusy(false);
    if (r.ok) { toast.success("Saved"); onSaved(); } else toast.error(r.error);
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-border bg-card">
        <DialogHeader><DialogTitle className="font-display text-2xl">{f.id ? "Edit title" : "Add title"}</DialogTitle><DialogDescription>Links accept https:// images, MP4, HLS (.m3u8) or YouTube.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">{field("title", "Title")}</div>
          <div className="space-y-1 sm:col-span-2"><div className="flex items-center justify-between"><Label htmlFor="f-syn">Synopsis</Label>{f.id && <AiSynopsisButton id={f.id} onText={(t) => set("synopsis", t)} />}</div><Textarea id="f-syn" rows={3} value={f.synopsis} onChange={(e) => set("synopsis", e.target.value)} /></div>
          {field("year", "Year", "number")}{field("runtime_minutes", "Runtime (min)", "number")}
          {field("language", "Language")}{field("origin_country", "Country")}
          {field("categories", "Genres (comma separated)")}{field("rating", "Rating (0–10)", "number")}
          <div className="space-y-1"><Label htmlFor="f-type">Type</Label>
            <select id="f-type" value={f.media_type} onChange={(e) => set("media_type", e.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"><option value="movie">Film</option><option value="tv">Series</option></select></div>
          <div className="flex items-end gap-5 pb-2">
            <label className="flex items-center gap-2 text-sm"><Switch checked={f.featured} onCheckedChange={(v) => set("featured", v)} />Featured</label>
            <label className="flex items-center gap-2 text-sm"><Switch checked={f.locked} onCheckedChange={(v) => set("locked", v)} />Locked</label>
          </div>
          {field("poster_url", "Poster image link")}{field("backdrop_url", "Backdrop image link")}
          {field("video_url", "Main video link")}{field("trailer_url", "Trailer link")}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Save</Button></div>
        </form>
        {f.id && (
          <div className="mt-4 border-t border-border pt-4">
            <h3 className="font-display text-lg">Stream mirrors</h3>
            <p className="text-xs text-muted-foreground">The player tries active mirrors by priority, then the main video, then the trailer.</p>
            <ul className="mt-3 space-y-2">
              {mirrors.map((m) => (
                <li key={m.id} className="flex items-center gap-2 text-sm">
                  <Switch checked={m.active} onCheckedChange={async (v) => { await upd({ data: { id: m.id, active: v } }); onSaved(); }} aria-label={`Toggle ${m.label}`} />
                  <span className="w-6 text-muted-foreground">#{m.priority}</span>
                  <span className="min-w-0 flex-1 truncate"><b>{m.label}</b> <span className="text-muted-foreground">{m.url}</span></span>
                  <Button size="icon" variant="ghost" aria-label="Remove mirror" onClick={async () => { await upd({ data: { id: m.id, remove: true } }); onSaved(); }}><Trash2 className="text-destructive" /></Button>
                </li>
              ))}
            </ul>
            <form className="mt-3 grid grid-cols-[1fr_2fr_auto_auto] gap-2" onSubmit={async (e) => {
              e.preventDefault();
              const r = await add({ data: { title_id: f.id!, ...mirror } });
              if (r.ok) { setMirror({ label: "", url: "", priority: mirror.priority + 1 }); onSaved(); } else toast.error(r.error);
            }}>
              <Input placeholder="Label" aria-label="Mirror label" value={mirror.label} onChange={(e) => setMirror({ ...mirror, label: e.target.value })} />
              <Input placeholder="https://…/stream.m3u8" aria-label="Mirror link" value={mirror.url} onChange={(e) => setMirror({ ...mirror, url: e.target.value })} />
              <Input type="number" className="w-16" aria-label="Priority" value={mirror.priority} onChange={(e) => setMirror({ ...mirror, priority: Number(e.target.value) })} />
              <Button type="submit" size="icon" aria-label="Add mirror"><Plus /></Button>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SourcesPanel({ d, onDone }: { d: Dash; onDone: () => void }) {
  return (
    <Panel title="Metadata sources" desc="Lower priority number wins when sources disagree. Keys are stored privately on the server and never sent to visitors.">
      <div className="grid gap-3">{d.providers.map((p) => <ProviderRow key={p.provider} p={p} onDone={onDone} />)}</div>
    </Panel>
  );
}

function ProviderRow({ p, onDone }: { p: Dash["providers"][number]; onDone: () => void }) {
  const save = useServerFn(saveProvider);
  const [key, setKey] = useState("");
  const [priority, setPriority] = useState(p.priority);
  const commit = async (patch: { enabled?: boolean; api_key?: string | null }) => {
    const r = await save({ data: { provider: p.provider, enabled: patch.enabled ?? p.enabled, priority, ...(patch.api_key !== undefined ? { api_key: patch.api_key } : {}) } });
    if (r.ok) { toast.success(`${p.name} updated`); setKey(""); onDone(); } else toast.error("Couldn't save");
  };
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Switch checked={p.enabled} onCheckedChange={(v) => commit({ enabled: v })} aria-label={`Enable ${p.name}`} />
        <p className="font-semibold">{p.name}</p>
        {p.needsKey ? (p.hasKey ? <Badge>Key saved {p.keyHint}</Badge> : <Badge variant="outline">Needs key</Badge>) : <Badge variant="secondary">No key needed</Badge>}
        {p.canDiscover && <Badge variant="outline">New drops</Badge>}
        <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">Priority
          <Input type="number" min={1} className="h-8 w-16" value={priority} onChange={(e) => setPriority(Number(e.target.value))} onBlur={() => priority !== p.priority && commit({})} /></label>
      </div>
      {p.needsKey && (
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (key.trim()) commit({ api_key: key.trim() }); }}>
          <Input type="password" autoComplete="off" placeholder={p.hasKey ? "Replace key" : "Paste API key"} aria-label={`${p.name} API key`} value={key} onChange={(e) => setKey(e.target.value)} className="max-w-sm" />
          <Button type="submit" size="sm" disabled={!key.trim()}>Save key</Button>
          {p.hasKey && <Button type="button" size="sm" variant="ghost" onClick={() => commit({ api_key: null })}>Remove</Button>}
          {p.keyHelp && <p className="w-full text-xs text-muted-foreground">{p.keyHelp}</p>}
        </form>
      )}
    </div>
  );
}

function SettingsPanel({ d, onDone }: { d: Dash; onDone: () => void }) {
  const cur = (d.settings["platform"] ?? {}) as { siteName?: string; tagline?: string; autoSyncEnabled?: boolean; autoSyncHours?: number; maxNewPerSync?: number };
  const [f, setF] = useState({ siteName: cur.siteName ?? "AMAKA", tagline: cur.tagline ?? "", autoSyncEnabled: cur.autoSyncEnabled ?? true, autoSyncHours: cur.autoSyncHours ?? 24, maxNewPerSync: cur.maxNewPerSync ?? 20 });
  const [pass, setPass] = useState("");
  const save = useServerFn(saveSettings);
  const change = useServerFn(changePasscode);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Platform">
        <form className="grid gap-3" onSubmit={async (e) => { e.preventDefault(); const r = await save({ data: f }); if (r.ok) { toast.success("Settings saved"); onDone(); } }}>
          <div className="space-y-1"><Label htmlFor="s-name">Site name</Label><Input id="s-name" value={f.siteName} onChange={(e) => setF({ ...f, siteName: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="s-tag">Tagline</Label><Input id="s-tag" value={f.tagline} onChange={(e) => setF({ ...f, tagline: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><Switch checked={f.autoSyncEnabled} onCheckedChange={(v) => setF({ ...f, autoSyncEnabled: v })} />Automatic sync</label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label htmlFor="s-h">Sync every (hours, checked every 6h)</Label><Input id="s-h" type="number" value={f.autoSyncHours} onChange={(e) => setF({ ...f, autoSyncHours: Number(e.target.value) })} /></div>
            <div className="space-y-1"><Label htmlFor="s-m">Max new titles per sync</Label><Input id="s-m" type="number" value={f.maxNewPerSync} onChange={(e) => setF({ ...f, maxNewPerSync: Number(e.target.value) })} /></div>
          </div>
          <Button type="submit" className="justify-self-start">Save settings</Button>
        </form>
      </Panel>
      <Panel title="Admin passcode">
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); const r = await change({ data: { next: pass } }); if (r.ok) { toast.success("Passcode changed"); setPass(""); } else toast.error(r.error); }}>
          <Input type="password" autoComplete="new-password" placeholder="New passcode (6+ characters)" aria-label="New passcode" value={pass} onChange={(e) => setPass(e.target.value)} />
          <Button type="submit" disabled={pass.length < 6}>Change</Button>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">Open the dashboard from the lock button in the top bar, by holding the AMAKA logo, or with Ctrl/⌘ + Shift + A. <Link to="/" className="text-primary">Back to site</Link></p>
      </Panel>
    </div>
  );
}

function LogsPanel({ d }: { d: Dash }) {
  return (
    <Panel title="Recent activity">
      <ul className="divide-y divide-border text-sm">
        {d.logs.map((l) => (
          <li key={l.id} className="flex flex-wrap gap-x-3 py-2">
            <span className="text-muted-foreground">{new Date(l.created_at).toLocaleString()}</span>
            <span className="font-medium text-primary">{l.action}</span><span className="text-muted-foreground">{l.actor}</span><span className="w-full sm:w-auto">{l.detail}</span>
          </li>
        ))}
        {!d.logs.length && <li className="py-6 text-center text-muted-foreground">No activity yet.</li>}
      </ul>
    </Panel>
  );
}
