export type MediaType = "movie" | "tv";

export interface Title {
  id: string;
  slug: string;
  title: string;
  synopsis: string;
  year: number;
  runtime_minutes: number;
  language: string;
  origin_country: string;
  categories: string[];
  media_type: string;
  poster_url: string | null;
  backdrop_url: string | null;
  video_url: string | null;
  trailer_url: string | null;
  rating: number;
  featured: boolean;
  locked: boolean;
  source_provider: string;
}

export interface CastMember {
  id: string;
  title_id: string;
  name: string;
  role: string;
  character: string | null;
}

export interface StreamMirror {
  id: string;
  title_id: string;
  label: string;
  url: string;
  priority: number;
  active: boolean;
}

export interface CatalogFilters {
  query: string;
  genre: string;
  country: string;
  year: string;
  type: string;
}

export const emptyFilters: CatalogFilters = { query: "", genre: "", country: "", year: "", type: "" };

export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function formatRuntime(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "—";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function filterTitles(titles: Title[], f: CatalogFilters): Title[] {
  const q = f.query.trim().toLowerCase();
  return titles.filter((t) => {
    if (f.genre && !t.categories.some((c) => c.toLowerCase() === f.genre.toLowerCase())) return false;
    if (f.country && t.origin_country.toLowerCase() !== f.country.toLowerCase()) return false;
    if (f.year && t.year !== Number(f.year)) return false;
    if (f.type && t.media_type !== f.type) return false;
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.synopsis.toLowerCase().includes(q) ||
      t.origin_country.toLowerCase().includes(q) ||
      t.language.toLowerCase().includes(q) ||
      String(t.year) === q ||
      t.categories.some((c) => c.toLowerCase().includes(q))
    );
  });
}

const uniqSorted = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export const extractGenres = (titles: Title[]) => uniqSorted(titles.flatMap((t) => t.categories));
export const extractCountries = (titles: Title[]) => uniqSorted(titles.map((t) => t.origin_country));
export const extractYears = (titles: Title[]) =>
  [...new Set(titles.map((t) => t.year))].sort((a, b) => b - a);

export function groupByGenre(titles: Title[], minSize = 2): Array<[string, Title[]]> {
  const map = new Map<string, Title[]>();
  for (const t of titles) for (const c of t.categories) map.set(c, [...(map.get(c) ?? []), t]);
  return [...map.entries()].filter(([, v]) => v.length >= minSize).sort((a, b) => b[1].length - a[1].length);
}

export function isSafeMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const s = url.trim();
  if (s.startsWith("/")) return !s.startsWith("//");
  try {
    const p = new URL(s);
    return p.protocol === "https:" || p.protocol === "http:";
  } catch {
    return false;
  }
}

export const isHlsUrl = (url: string) => /\.m3u8(\?|$)/i.test(url);
export const youtubeId = (url: string | null | undefined): string | null => {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/);
  return m?.[1] ?? null;
};

export type PlaybackSource = { kind: "video" | "hls" | "youtube"; url: string; label: string };

/** Ordered list of sources the player will try: active mirrors by priority, then the title's own video, then trailer. */
export function buildPlaybackQueue(title: Title, mirrors: StreamMirror[]): PlaybackSource[] {
  const out: PlaybackSource[] = [];
  const push = (url: string | null, label: string) => {
    if (!url || !isSafeMediaUrl(url) || out.some((s) => s.url === url)) return;
    const yt = youtubeId(url);
    if (yt) out.push({ kind: "youtube", url: yt, label });
    else out.push({ kind: isHlsUrl(url) ? "hls" : "video", url, label });
  };
  [...mirrors]
    .filter((m) => m.active && m.title_id === title.id)
    .sort((a, b) => a.priority - b.priority)
    .forEach((m) => push(m.url, m.label));
  push(title.video_url, "Feature");
  push(title.trailer_url, "Trailer");
  return out;
}
