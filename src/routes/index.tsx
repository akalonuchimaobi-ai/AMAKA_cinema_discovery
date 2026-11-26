import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Info, Play, Star, X } from "lucide-react";
import { catalogQuery } from "@/lib/catalog-queries";
import { extractCountries, extractGenres, extractYears, filterTitles, formatRuntime, groupByGenre, type CatalogFilters, type Title } from "@/lib/catalog";
import { TitleCard, TitleRow } from "@/components/amaka/TitleCard";
import { MediaImage } from "@/components/amaka/MediaImage";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const s = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 80) : undefined);

export const Route = createFileRoute("/")({
  validateSearch: (q: Record<string, unknown>): { q?: string | undefined; genre?: string | undefined; country?: string | undefined; year?: string | undefined; type?: string | undefined } => {
    const out: Record<string, string> = {};
    for (const k of ["q", "genre", "country", "year", "type"]) { const v = s(q[k]); if (v) out[k] = v; }
    return out;
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogQuery),
  head: () => ({
    meta: [
      { title: "AMAKA — Stream World Cinema & Series" },
      { name: "description", content: "Discover films and series from Nigeria, Korea, France, Mexico and beyond. Filter by genre, country and year." },
      { property: "og:title", content: "AMAKA — Stream World Cinema & Series" },
      { property: "og:description", content: "Curated international films and series, streaming without borders." },
    ],
  }),
  component: Home,
});

function Hero({ items }: { items: Title[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const t = window.setInterval(() => setI((x) => (x + 1) % items.length), 8000);
    return () => window.clearInterval(t);
  }, [items.length]);
  const t = items[i];
  if (!t) return null;
  return (
    <section className="relative h-[78vh] min-h-[520px] w-full overflow-hidden">
      <div key={t.id} className="absolute inset-0 animate-in fade-in duration-1000">
        <MediaImage src={t.backdrop_url ?? t.poster_url} alt={t.title} eager className="cinema-pan size-full" />
      </div>
      <div className="absolute inset-0 bg-hero-side" />
      <div className="absolute inset-0 bg-hero-fade" />
      <div className="relative mx-auto flex h-full max-w-[1600px] flex-col justify-end px-4 pb-14 md:px-10 md:pb-20">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-primary">Featured · {t.origin_country}</p>
        <h1 className="max-w-2xl font-display text-4xl leading-tight text-foreground md:text-6xl">{t.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span className="flex items-center gap-1 text-primary"><Star className="size-4 fill-current" />{t.rating.toFixed(1)}</span>
          <span>{t.year}</span><span>{formatRuntime(t.runtime_minutes)}</span><span>{t.language}</span>
          <span className="hidden sm:inline">{t.categories.join(" · ")}</span>
        </div>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-foreground/85 line-clamp-3 md:text-base">{t.synopsis}</p>
        <div className="mt-6 flex gap-3">
          <Button asChild size="lg" className="shadow-gold"><Link to="/title/$slug" params={{ slug: t.slug }} search={{ play: true }}><Play className="fill-current" />Play</Link></Button>
          <Button asChild size="lg" variant="secondary"><Link to="/title/$slug" params={{ slug: t.slug }}><Info />Details</Link></Button>
        </div>
        {items.length > 1 && (
          <div className="mt-8 flex gap-2">
            {items.map((x, k) => (
              <button key={x.id} onClick={() => setI(k)} aria-label={`Show ${x.title}`} className={cn("h-1 rounded-full transition-all", k === i ? "w-8 bg-primary" : "w-4 bg-foreground/30")} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className={cn("h-9 shrink-0 rounded-full border bg-secondary px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring", value ? "border-primary text-primary" : "border-border text-foreground")}>
      <option value="">{label}</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

function Home() {
  const { data } = useSuspenseQuery(catalogQuery);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/" });
  const filters: CatalogFilters = { query: search.q ?? "", genre: search.genre ?? "", country: search.country ?? "", year: search.year ?? "", type: search.type ?? "" };
  const active = !!(filters.query || filters.genre || filters.country || filters.year || filters.type);
  const set = (k: keyof CatalogFilters, v: string) => navigate({ search: (p: Record<string, unknown>) => ({ ...p, [k]: v || undefined }), replace: true });

  const titles = data.titles;
  const results = useMemo(() => filterTitles(titles, filters), [titles, filters.query, filters.genre, filters.country, filters.year, filters.type]);
  const featured = titles.filter((t) => t.featured).slice(0, 5);
  const rows = useMemo(() => groupByGenre(titles), [titles]);
  const [continueIds, setContinueIds] = useState<string[]>([]);
  useEffect(() => {
    setContinueIds(Object.keys(localStorage).filter((k) => k.startsWith("amaka:progress:")).map((k) => k.slice(15)));
  }, []);

  return (
    <main className="min-h-screen pb-20">
      {!active ? <Hero items={featured.length ? featured : titles.slice(0, 3)} /> : <div className="h-20" />}

      <div className={cn("sticky top-16 z-30 border-b border-border bg-background/85 backdrop-blur", !active && "-mt-6")}>
        <div className="no-scrollbar mx-auto flex max-w-[1600px] items-center gap-2 overflow-x-auto px-4 py-3 md:px-10">
          {(["", "movie", "tv"] as const).map((v) => (
            <button key={v} onClick={() => set("type", v)}
              className={cn("h-9 shrink-0 rounded-full px-4 text-sm font-medium transition", filters.type === v ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground hover:bg-accent")}>
              {v === "" ? "All" : v === "movie" ? "Films" : "Series"}
            </button>
          ))}
          <FilterSelect label="Genre" value={filters.genre} options={extractGenres(titles)} onChange={(v) => set("genre", v)} />
          <FilterSelect label="Country" value={filters.country} options={extractCountries(titles)} onChange={(v) => set("country", v)} />
          <FilterSelect label="Year" value={filters.year} options={extractYears(titles).map(String)} onChange={(v) => set("year", v)} />
          {active && (
            <Button variant="ghost" size="sm" className="shrink-0" onClick={() => navigate({ search: {}, replace: true })}><X />Clear</Button>
          )}
        </div>
      </div>

      {active ? (
        <section className="mx-auto max-w-[1600px] px-4 pt-6 md:px-10">
          <p className="mb-4 text-sm text-muted-foreground">{results.length} {results.length === 1 ? "title" : "titles"}{filters.query && <> for “<span className="text-foreground">{filters.query}</span>”</>}</p>
          {results.length ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{results.map((t) => <TitleCard key={t.id} title={t} />)}</div>
          ) : (
            <div className="rounded-xl border border-dashed border-border py-16 text-center text-muted-foreground">Nothing matches those filters yet.</div>
          )}
        </section>
      ) : (
        <div className="mx-auto max-w-[1600px] space-y-10 pt-8">
          <TitleRow label="Continue watching" titles={titles.filter((t) => continueIds.includes(t.id))} />
          {(data.collections ?? []).map((c) => { const list = c.title_ids.map((id) => titles.find((t) => t.id === id)).filter((t): t is Title => !!t); return <TitleRow key={c.id} label={c.name} titles={list} />; })}
          <TitleRow label="Top rated" titles={[...titles].sort((a, b) => b.rating - a.rating).slice(0, 16)} />
          <TitleRow label="Series" titles={titles.filter((t) => t.media_type === "tv").slice(0, 20)} />
          <TitleRow label="African cinema" titles={titles.filter((t) => ["Nigeria", "Ghana", "Kenya", "Tanzania", "South Africa", "Senegal"].includes(t.origin_country))} />
          {rows.slice(0, 8).map(([g, list]) => <TitleRow key={g} label={g} titles={list.slice(0, 20)} />)}
        </div>
      )}
    </main>
  );
}
