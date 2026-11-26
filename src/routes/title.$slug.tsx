import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Clapperboard, Play, Star } from "lucide-react";
import { catalogQuery, titleDetailQuery } from "@/lib/catalog-queries";
import { buildPlaybackQueue, formatRuntime } from "@/lib/catalog";
import { MediaImage } from "@/components/amaka/MediaImage";
import { PlayerModal } from "@/components/amaka/PlayerModal";
import { TitleRow } from "@/components/amaka/TitleCard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/title/$slug")({
  validateSearch: (q: Record<string, unknown>): { play?: boolean | undefined } => (q["play"] === true || q["play"] === "true" ? { play: true } : {}),
  loader: async ({ context, params }) => {
    const [detail] = await Promise.all([
      context.queryClient.ensureQueryData(titleDetailQuery(params.slug)),
      context.queryClient.ensureQueryData(catalogQuery),
    ]);
    if (!detail) throw notFound();
    return { name: detail.title.title, synopsis: detail.title.synopsis, image: detail.title.backdrop_url ?? detail.title.poster_url };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Title unavailable — AMAKA" }, { name: "robots", content: "noindex" }] };
    const desc = loaderData.synopsis.slice(0, 155);
    const img = loaderData.image?.startsWith("https://") ? loaderData.image : null;
    return {
      meta: [
        { title: `${loaderData.name} — Watch on AMAKA` },
        { name: "description", content: desc },
        { property: "og:title", content: `${loaderData.name} — AMAKA` },
        { property: "og:description", content: desc },
        { property: "og:type", content: "video.movie" },
        ...(img ? [{ property: "og:image", content: img }, { name: "twitter:image", content: img }] : []),
      ],
    };
  },
  notFoundComponent: () => (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <Clapperboard className="mx-auto size-10 text-primary" />
        <h1 className="mt-4 font-display text-3xl">This title has left the catalog</h1>
        <p className="mt-2 text-muted-foreground">It may have been removed or renamed.</p>
        <Button asChild className="mt-6"><Link to="/">Browse catalog</Link></Button>
      </div>
    </main>
  ),
  component: TitlePage,
});

function TitlePage() {
  const { slug } = Route.useParams();
  const { play } = Route.useSearch();
  const navigate = useNavigate({ from: "/title/$slug" });
  const { data } = useSuspenseQuery(titleDetailQuery(slug));
  const { data: catalog } = useSuspenseQuery(catalogQuery);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (play) setOpen(true); }, [play]);
  const queue = useMemo(() => (data ? buildPlaybackQueue(data.title, data.mirrors) : []), [data]);
  if (!data) return null;
  const { title, cast } = data;
  const hasFeature = queue.some((q) => q.label !== "Trailer");
  const director = cast.find((c) => c.role === "director");
  const more = catalog.titles.filter((t) => t.id !== title.id && t.categories.some((c) => title.categories.includes(c))).slice(0, 16);

  const setPlayer = (o: boolean) => { setOpen(o); if (!o && play) navigate({ search: {}, replace: true }); };

  return (
    <main className="min-h-screen pb-20">
      <section className="relative min-h-[70vh] w-full overflow-hidden">
        <div className="absolute inset-0"><MediaImage src={title.backdrop_url ?? title.poster_url} alt="" eager className="size-full opacity-60" /></div>
        <div className="absolute inset-0 bg-hero-side" /><div className="absolute inset-0 bg-hero-fade" />
        <div className="relative mx-auto flex max-w-[1600px] flex-col gap-8 px-4 pb-10 pt-24 md:flex-row md:items-end md:px-10 md:pt-32">
          <div className="w-40 shrink-0 overflow-hidden rounded-xl shadow-card ring-1 ring-border md:w-60">
            <MediaImage src={title.poster_url} alt={title.title} eager className="aspect-[2/3] w-full" />
          </div>
          <div className="max-w-3xl">
            <Link to="/" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Catalog</Link>
            <h1 className="font-display text-4xl leading-tight md:text-6xl">{title.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1 text-primary"><Star className="size-4 fill-current" />{title.rating.toFixed(1)}</span>
              <span>{title.year}</span><span>{formatRuntime(title.runtime_minutes)}{title.media_type === "tv" && " / ep"}</span>
              <span>{title.language}</span><span>{title.origin_country}</span>
              <span className="rounded border border-border px-1.5 text-xs uppercase">{title.media_type === "tv" ? "Series" : "Film"}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {title.categories.map((c) => (
                <Link key={c} to="/" search={{ genre: c }} className="rounded-full bg-secondary px-3 py-1 text-xs text-foreground hover:bg-accent">{c}</Link>
              ))}
            </div>
            <p className="mt-5 leading-relaxed text-foreground/90">{title.synopsis}</p>
            {(director || cast.length > 0) && (
              <dl className="mt-5 grid gap-1 text-sm">
                {director && <div><dt className="inline text-muted-foreground">Director </dt><dd className="inline">{director.name}</dd></div>}
                {cast.filter((c) => c.role !== "director").length > 0 && (
                  <div><dt className="inline text-muted-foreground">Starring </dt><dd className="inline">{cast.filter((c) => c.role !== "director").map((c) => c.name + (c.character ? ` (${c.character})` : "")).join(", ")}</dd></div>
                )}
              </dl>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              <Button size="lg" className="shadow-gold" onClick={() => setPlayer(true)}><Play className="fill-current" />{hasFeature ? "Play" : queue.length ? "Watch trailer" : "Play"}</Button>
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto max-w-[1600px] pt-6"><TitleRow label="More like this" titles={more} /></div>
      <PlayerModal open={open} onOpenChange={setPlayer} title={title} queue={queue} subtitles={data.subtitles} />
    </main>
  );
}
