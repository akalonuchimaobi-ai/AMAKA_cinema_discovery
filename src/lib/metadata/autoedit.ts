import { isSafeMediaUrl, type Title } from "../catalog";

const GENRE_ALIASES: Record<string, string> = {
  "science fiction": "Sci-Fi", "sci fi": "Sci-Fi", scifi: "Sci-Fi", "sci-fi": "Sci-Fi", "sci-fi & fantasy": "Sci-Fi",
  "action & adventure": "Action", "action/adventure": "Action", romcom: "Romance", "romantic comedy": "Romance",
  docu: "Documentary", documentaries: "Documentary", "tv movie": "Drama", "war & politics": "War", suspense: "Thriller",
  anime: "Animation", kids: "Family", children: "Family",
};
const COUNTRY: Record<string, string> = {
  US: "United States", USA: "United States", UK: "United Kingdom", GB: "United Kingdom", NG: "Nigeria", KR: "South Korea",
  "KOREA, REPUBLIC OF": "South Korea", JP: "Japan", FR: "France", IN: "India", MX: "Mexico", ES: "Spain", DE: "Germany",
  IT: "Italy", BR: "Brazil", CN: "China", GH: "Ghana", KE: "Kenya", ZA: "South Africa", CA: "Canada", AU: "Australia", TR: "Turkey", EG: "Egypt", TZ: "Tanzania", SN: "Senegal",
};
const LANG: Record<string, string> = {
  EN: "English", FR: "French", ES: "Spanish", KO: "Korean", JA: "Japanese", YO: "Yoruba", IG: "Igbo", HA: "Hausa", SW: "Swahili",
  HI: "Hindi", ZH: "Chinese", DE: "German", IT: "Italian", PT: "Portuguese", AR: "Arabic", TR: "Turkish", TW: "Twi",
};

const clean = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s\-(])(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase());

export function canonicalGenre(g: string): string | null {
  const s = clean(g);
  if (!s) return null;
  return GENRE_ALIASES[s.toLowerCase()] ?? titleCase(s);
}
export const canonicalCountry = (c: string) => { const s = clean(c); return COUNTRY[s.toUpperCase()] ?? s; };
export const canonicalLanguage = (l: string) => { const s = clean(l); return LANG[s.toUpperCase()] ?? (s.length <= 3 ? s.toUpperCase() : titleCase(s)); };

/** Title text: trim, collapse spaces, fix ALL-CAPS / all-lowercase names. Leaves mixed-case names untouched. */
export function normalizeTitleText(t: string): string {
  const s = clean(t);
  const letters = s.replace(/[^\p{L}]/gu, "");
  if (letters.length > 3 && (letters === letters.toUpperCase() || letters === letters.toLowerCase())) return titleCase(s);
  return s;
}

/**
 * Auto-Edit: compute a cleanup patch for a catalog record.
 * Curated (locked) titles only get whitespace/broken-link cleanup and empty-field repair — their values are never rewritten.
 */
export function autoEditPatch(t: Title): Partial<Title> {
  const p: Partial<Title> = {};
  const set = <K extends keyof Title>(k: K, v: Title[K]) => { if (JSON.stringify(v) !== JSON.stringify(t[k])) p[k] = v; };
  const name = t.locked ? clean(t.title) : normalizeTitleText(t.title);
  if (name) set("title", name);
  set("synopsis", clean(t.synopsis ?? "") || `${name || t.title} (${t.year}).`);
  const genres = [...new Set((t.categories ?? []).map((g) => (t.locked ? clean(g) : canonicalGenre(g))).filter((g): g is string => !!g))].slice(0, 6);
  set("categories", genres.length ? genres : ["Drama"]);
  set("origin_country", (t.locked ? clean(t.origin_country ?? "") : canonicalCountry(t.origin_country ?? "")) || "International");
  set("language", (t.locked ? clean(t.language ?? "") : canonicalLanguage(t.language ?? "")) || "English");
  const r = Number(t.rating);
  set("rating", Number.isFinite(r) ? Number(Math.min(10, Math.max(0, r)).toFixed(1)) : 0);
  if (!(t.runtime_minutes > 0)) set("runtime_minutes", 100);
  if (t.media_type !== "movie" && t.media_type !== "tv") set("media_type", "movie");
  for (const k of ["poster_url", "backdrop_url", "video_url", "trailer_url"] as const) {
    const v = t[k];
    if (v !== null && !isSafeMediaUrl(v)) set(k, null);
    else if (v && v !== v.trim()) set(k, v.trim());
  }
  if (!t.backdrop_url && t.poster_url && isSafeMediaUrl(t.poster_url)) set("backdrop_url", t.poster_url);
  return p;
}

/** Fields that are empty or still holding a generic placeholder and should be self-filled from providers. */
export function missingFields(t: Title): string[] {
  const out: string[] = [];
  if (!t.synopsis || t.synopsis.trim() === `${t.title} (${t.year}).` || t.synopsis.length < 40) out.push("synopsis");
  if (!t.poster_url) out.push("poster_url");
  if (!t.backdrop_url || t.backdrop_url === t.poster_url) out.push("backdrop_url");
  if (!t.trailer_url) out.push("trailer_url");
  if (!t.rating) out.push("rating");
  if (!t.origin_country || t.origin_country === "International") out.push("origin_country");
  if (!t.categories?.length || (t.categories.length === 1 && t.categories[0] === "Drama")) out.push("categories");
  return out;
}
