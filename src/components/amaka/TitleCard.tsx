import { Link } from "@tanstack/react-router";
import { Star } from "lucide-react";
import type { Title } from "@/lib/catalog";
import { MediaImage } from "./MediaImage";

export function TitleCard({ title }: { title: Title }) {
  return (
    <Link to="/title/$slug" params={{ slug: title.slug }} preload="intent"
      className="group block w-full shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-card shadow-card ring-1 ring-border transition duration-300 group-hover:-translate-y-1 group-hover:ring-primary/60">
        <MediaImage src={title.poster_url} alt={title.title} className="size-full transition duration-500 group-hover:scale-105" />
        <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-semibold text-primary backdrop-blur">
          <Star className="size-3 fill-current" aria-hidden />{title.rating.toFixed(1)}
        </div>
        {title.media_type === "tv" && (
          <span className="absolute right-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">Series</span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-sm font-semibold text-foreground">{title.title}</p>
        <p className="truncate text-xs text-muted-foreground">{title.year} · {title.origin_country}</p>
      </div>
    </Link>
  );
}

export function TitleRow({ label, titles }: { label: string; titles: Title[] }) {
  if (!titles.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="px-4 font-display text-xl text-foreground md:px-10 md:text-2xl">{label}</h2>
      <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:gap-4 md:px-10">
        {titles.map((t) => (
          <div key={t.id} className="w-[36vw] max-w-[180px] snap-start sm:w-[160px]"><TitleCard title={t} /></div>
        ))}
      </div>
    </section>
  );
}
