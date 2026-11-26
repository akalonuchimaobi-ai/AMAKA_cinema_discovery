import type { MetadataCandidate } from "./reconcile";

export interface ProviderDef {
  id: string;
  name: string;
  needsKey: boolean;
  keyHelp?: string;
  search: (q: string, key: string | null) => Promise<MetadataCandidate | null>;
  discover?: (key: string | null) => Promise<MetadataCandidate[]>;
}

async function getJson<T>(url: string, timeoutMs = 6000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { accept: "application/json", "user-agent": "AMAKA-Catalog/1.0" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

const strip = (s?: string | null) => (s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const yr = (s?: string | null) => Number((s ?? "").slice(0, 4)) || null;

const TMDB_GENRES: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime", 99: "Documentary", 18: "Drama",
  10751: "Family", 14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance",
  878: "Sci-Fi", 53: "Thriller", 10752: "War", 37: "Western", 10759: "Action", 10765: "Sci-Fi", 10768: "War", 10764: "Reality", 10767: "Talk",
};
const REGION: Record<string, string> = {
  US: "United States", GB: "United Kingdom", NG: "Nigeria", KR: "South Korea", JP: "Japan", FR: "France", IN: "India",
  MX: "Mexico", ES: "Spain", DE: "Germany", IT: "Italy", BR: "Brazil", CN: "China", GH: "Ghana", KE: "Kenya", ZA: "South Africa", CA: "Canada", AU: "Australia", TR: "Turkey", EG: "Egypt",
};

type TmdbItem = {
  id: number; media_type?: string; title?: string; name?: string; overview?: string; release_date?: string; first_air_date?: string;
  original_language?: string; vote_average?: number; poster_path?: string | null; backdrop_path?: string | null; genre_ids?: number[]; origin_country?: string[];
};
function fromTmdb(r: TmdbItem): MetadataCandidate | null {
  const name = r.title ?? r.name;
  if (!name || (r.media_type && r.media_type !== "movie" && r.media_type !== "tv")) return null;
  const isTv = r.media_type === "tv" || (!r.title && !!r.name);
  return {
    provider: "tmdb", externalId: `${isTv ? "tv" : "movie"}:${r.id}`, title: name, media_type: isTv ? "tv" : "movie",
    synopsis: r.overview, year: yr(r.release_date ?? r.first_air_date), language: r.original_language?.toUpperCase(),
    origin_country: r.origin_country?.[0] ? REGION[r.origin_country[0]] ?? r.origin_country[0] : null,
    categories: (r.genre_ids ?? []).map((g) => TMDB_GENRES[g]).filter((g): g is string => !!g),
    poster_url: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : null,
    backdrop_url: r.backdrop_path ? `https://image.tmdb.org/t/p/w1280${r.backdrop_path}` : null,
    rating: r.vote_average ?? null,
  };
}
async function tmdbTrailer(c: MetadataCandidate, key: string) {
  try {
    const [kind, id] = c.externalId.split(":");
    const v = await getJson<{ results?: Array<{ site: string; type: string; key: string }> }>(
      `https://api.themoviedb.org/3/${kind}/${id}/videos?api_key=${encodeURIComponent(key)}`, 4000);
    const t = v.results?.find((x) => x.site === "YouTube" && x.type === "Trailer") ?? v.results?.find((x) => x.site === "YouTube");
    if (t) c.trailer_url = `https://www.youtube.com/watch?v=${t.key}`;
  } catch { /* trailer is optional */ }
  return c;
}

const tmdb: ProviderDef = {
  id: "tmdb", name: "TMDB", needsKey: true, keyHelp: "themoviedb.org → Settings → API → API Key (v3)",
  async search(q, key) {
    if (!key) return null;
    const d = await getJson<{ results?: TmdbItem[] }>(`https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&include_adult=false`);
    const hit = (d.results ?? []).map(fromTmdb).find(Boolean) ?? null;
    return hit ? tmdbTrailer(hit, key) : null;
  },
  async discover(key) {
    if (!key) return [];
    const d = await getJson<{ results?: TmdbItem[] }>(`https://api.themoviedb.org/3/trending/all/week?api_key=${encodeURIComponent(key)}`);
    return (d.results ?? []).map(fromTmdb).filter((x): x is MetadataCandidate => !!x);
  },
};

const omdb: ProviderDef = {
  id: "omdb", name: "OMDb", needsKey: true, keyHelp: "omdbapi.com → API Key (free tier available)",
  async search(q, key) {
    if (!key) return null;
    const o = await getJson<Record<string, string>>(`https://www.omdbapi.com/?apikey=${encodeURIComponent(key)}&t=${encodeURIComponent(q)}&plot=short`);
    if (o["Response"] !== "True" || !o["Title"]) return null;
    const na = (v?: string) => (v && v !== "N/A" ? v : null);
    return {
      provider: "omdb", externalId: o["imdbID"] ?? q, title: o["Title"], media_type: o["Type"] === "series" ? "tv" : "movie",
      synopsis: na(o["Plot"]), year: yr(o["Year"]), runtime_minutes: parseInt(o["Runtime"] ?? "", 10) || null,
      language: na(o["Language"])?.split(",")[0]?.trim(), origin_country: na(o["Country"])?.split(",")[0]?.trim(),
      categories: (na(o["Genre"]) ?? "").split(",").map((g) => g.trim()).filter(Boolean),
      poster_url: na(o["Poster"]), rating: Number(o["imdbRating"]) || null, director: na(o["Director"]),
    };
  },
};

type TvMazeShow = {
  id: number; name?: string; summary?: string; premiered?: string; runtime?: number; averageRuntime?: number; language?: string; genres?: string[];
  network?: { country?: { name?: string } }; webChannel?: { country?: { name?: string } | null }; rating?: { average?: number }; image?: { medium?: string; original?: string };
};
const fromTvMaze = (s: TvMazeShow): MetadataCandidate | null =>
  s?.name ? {
    provider: "tvmaze", externalId: String(s.id), title: s.name, media_type: "tv", synopsis: strip(s.summary), year: yr(s.premiered),
    runtime_minutes: s.runtime ?? s.averageRuntime ?? null, language: s.language, origin_country: s.network?.country?.name ?? s.webChannel?.country?.name ?? null,
    categories: s.genres ?? [], poster_url: s.image?.original ?? s.image?.medium ?? null, rating: s.rating?.average ?? null,
  } : null;
const tvmaze: ProviderDef = {
  id: "tvmaze", name: "TVmaze", needsKey: false,
  async search(q) {
    try { return fromTvMaze(await getJson<TvMazeShow>(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(q)}`)); }
    catch (e) { if (String(e).includes("404")) return null; throw e; }
  },
  async discover() {
    const eps = await getJson<Array<{ _embedded?: { show?: TvMazeShow } }>>(`https://api.tvmaze.com/schedule/web`);
    const seen = new Set<number>();
    return eps.map((e) => e._embedded?.show).filter((s): s is TvMazeShow => !!s && !seen.has(s.id) && !!seen.add(s.id) && !!s.image)
      .map(fromTvMaze).filter((x): x is MetadataCandidate => !!x);
  },
};

type ItunesItem = { trackId?: number; trackName?: string; longDescription?: string; shortDescription?: string; releaseDate?: string; trackTimeMillis?: number; primaryGenreName?: string; artworkUrl100?: string; previewUrl?: string; country?: string };
const bigArt = (u?: string) => (u ? u.replace(/\d+x\d+bb/, "600x900bb") : null);
const fromItunes = (r: ItunesItem): MetadataCandidate | null =>
  r.trackName ? {
    provider: "itunes", externalId: String(r.trackId), title: r.trackName, media_type: "movie", synopsis: r.longDescription ?? r.shortDescription,
    year: yr(r.releaseDate), runtime_minutes: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 60000) : null,
    categories: r.primaryGenreName ? [r.primaryGenreName] : [], poster_url: bigArt(r.artworkUrl100), trailer_url: r.previewUrl ?? null,
  } : null;
const itunes: ProviderDef = {
  id: "itunes", name: "Apple iTunes", needsKey: false,
  async search(q) {
    const d = await getJson<{ results?: ItunesItem[] }>(`https://itunes.apple.com/search?media=movie&entity=movie&limit=1&term=${encodeURIComponent(q)}`);
    return d.results?.[0] ? fromItunes(d.results[0]) : null;
  },
  async discover() {
    const d = await getJson<{ feed?: { entry?: Array<{ id?: { attributes?: { "im:id"?: string } } }> } }>(`https://itunes.apple.com/us/rss/topmovies/limit=15/json`);
    const ids = (d.feed?.entry ?? []).map((e) => e.id?.attributes?.["im:id"]).filter(Boolean).join(",");
    if (!ids) return [];
    const l = await getJson<{ results?: ItunesItem[] }>(`https://itunes.apple.com/lookup?id=${ids}`);
    return (l.results ?? []).map(fromItunes).filter((x): x is MetadataCandidate => !!x);
  },
};

type KitsuAnime = { id: string; attributes: { canonicalTitle?: string; synopsis?: string; startDate?: string; episodeLength?: number; averageRating?: string; subtype?: string; posterImage?: { large?: string }; coverImage?: { large?: string } | null; youtubeVideoId?: string | null } };
const fromKitsu = (a: KitsuAnime): MetadataCandidate | null => {
  const t = a.attributes;
  return t.canonicalTitle ? {
    provider: "kitsu", externalId: a.id, title: t.canonicalTitle, media_type: t.subtype === "movie" ? "movie" : "tv", synopsis: t.synopsis,
    year: yr(t.startDate), runtime_minutes: t.episodeLength ?? null, language: "Japanese", origin_country: "Japan", categories: ["Animation"],
    poster_url: t.posterImage?.large ?? null, backdrop_url: t.coverImage?.large ?? null,
    trailer_url: t.youtubeVideoId ? `https://www.youtube.com/watch?v=${t.youtubeVideoId}` : null,
    rating: t.averageRating ? Number(t.averageRating) / 10 : null,
  } : null;
};
const kitsu: ProviderDef = {
  id: "kitsu", name: "Kitsu (anime)", needsKey: false,
  async search(q) {
    const d = await getJson<{ data?: KitsuAnime[] }>(`https://kitsu.io/api/edge/anime?filter[text]=${encodeURIComponent(q)}&page[limit]=1`);
    return d.data?.[0] ? fromKitsu(d.data[0]) : null;
  },
  async discover() {
    const d = await getJson<{ data?: KitsuAnime[] }>(`https://kitsu.io/api/edge/trending/anime?limit=10`);
    return (d.data ?? []).map(fromKitsu).filter((x): x is MetadataCandidate => !!x);
  },
};

const wikipedia: ProviderDef = {
  id: "wikipedia", name: "Wikipedia", needsKey: false,
  async search(q) {
    const s = await getJson<{ pages?: Array<{ key: string }> }>(`https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(q + " film")}&limit=1`);
    const key = s.pages?.[0]?.key;
    if (!key) return null;
    const p = await getJson<{ title?: string; extract?: string; description?: string; thumbnail?: { source?: string }; originalimage?: { source?: string } }>(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(key)}`);
    if (!p.title || !/film|series|movie|television/i.test(p.description ?? "")) return null;
    return {
      provider: "wikipedia", externalId: key, title: p.title.replace(/\s*\((\d{4} )?(film|TV series|miniseries)\)$/i, ""),
      media_type: /series|television/i.test(p.description ?? "") ? "tv" : "movie", synopsis: p.extract,
      year: Number((p.description ?? "").match(/\b(19|20)\d{2}\b/)?.[0]) || null, poster_url: p.originalimage?.source ?? p.thumbnail?.source ?? null,
    };
  },
};

export const PROVIDERS: ProviderDef[] = [tmdb, omdb, tvmaze, itunes, kitsu, wikipedia];
export const providerById = (id: string) => PROVIDERS.find((p) => p.id === id);
