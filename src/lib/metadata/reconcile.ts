import { slugify, type Title } from "../catalog";

/** A normalised record returned by any metadata provider. */
export interface MetadataCandidate {
  provider: string;
  externalId: string;
  title: string;
  media_type: "movie" | "tv";
  synopsis?: string | null | undefined;
  year?: number | null | undefined;
  runtime_minutes?: number | null | undefined;
  language?: string | null | undefined;
  origin_country?: string | null | undefined;
  categories?: string[] | undefined;
  poster_url?: string | null | undefined;
  backdrop_url?: string | null | undefined;
  trailer_url?: string | null | undefined;
  rating?: number | null | undefined;
  director?: string | null | undefined;
}

const present = (v: unknown) =>
  v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0) && !(typeof v === "number" && !Number.isFinite(v));

const FIELDS = [
  "synopsis", "year", "runtime_minutes", "language", "origin_country", "categories",
  "poster_url", "backdrop_url", "trailer_url", "rating", "director",
] as const;

/**
 * Merge candidates for the same work. Candidates must already be sorted by provider
 * priority (highest first). For each field the highest-priority non-empty value wins.
 */
export function reconcileCandidates(sorted: MetadataCandidate[]): MetadataCandidate | null {
  const head = sorted[0];
  if (!head) return null;
  const merged: MetadataCandidate = { ...head };
  for (const f of FIELDS) {
    if (present(merged[f])) continue;
    const donor = sorted.find((c) => present(c[f]));
    if (donor) (merged as unknown as Record<string, unknown>)[f] = donor[f];
  }
  merged.provider = [...new Set(sorted.map((c) => c.provider))].join("+");
  return merged;
}

/** Group candidates that describe the same work (same slug + year within 1). */
export function sameWork(a: MetadataCandidate, b: MetadataCandidate): boolean {
  if (slugify(a.title) !== slugify(b.title)) return false;
  if (a.year && b.year) return Math.abs(a.year - b.year) <= 1;
  return true;
}

export type TitleRow = Omit<Title, "featured"> & { featured?: boolean; external_ids?: Record<string, string> };

export function candidateToNewTitle(c: MetadataCandidate, id: string): TitleRow {
  const year = c.year && c.year > 1880 ? c.year : new Date().getUTCFullYear();
  return {
    id,
    slug: slugify(c.title) || id,
    title: c.title.trim(),
    synopsis: (c.synopsis ?? "").trim() || `${c.title} (${year}).`,
    year,
    runtime_minutes: c.runtime_minutes && c.runtime_minutes > 0 ? Math.round(c.runtime_minutes) : 100,
    language: c.language || "English",
    origin_country: c.origin_country || "International",
    categories: (c.categories ?? []).slice(0, 3).length ? (c.categories ?? []).slice(0, 3) : ["Drama"],
    media_type: c.media_type,
    poster_url: c.poster_url ?? null,
    backdrop_url: c.backdrop_url ?? c.poster_url ?? null,
    video_url: null,
    trailer_url: c.trailer_url ?? null,
    rating: Number(Math.min(10, Math.max(0, c.rating ?? 0)).toFixed(1)),
    locked: false,
    source_provider: c.provider,
  };
}

/**
 * Compute the patch to apply to an existing catalog entry without breaking it.
 * - Never overwrites a value with an empty one.
 * - Locked (curated) entries only get missing fields filled.
 * - Unlocked entries get refreshed rating/artwork/trailer; text fields only if empty.
 */
export function mergeIntoExisting(existing: Title, incoming: TitleRow): Partial<Title> {
  const patch: Partial<Title> = {};
  const fillOnly = ["synopsis", "poster_url", "backdrop_url", "trailer_url"] as const;
  for (const f of fillOnly) {
    if (!present(existing[f]) && present(incoming[f])) (patch as Record<string, unknown>)[f] = incoming[f];
  }
  // Self-fill placeholders left by earlier imports (applies to curated titles too — only empty/generic values).
  if ((!existing.origin_country || existing.origin_country === "International") && incoming.origin_country && incoming.origin_country !== "International") patch.origin_country = incoming.origin_country;
  if ((!existing.categories?.length || (existing.categories.length === 1 && existing.categories[0] === "Drama")) && incoming.categories.length && incoming.categories.join() !== "Drama") patch.categories = incoming.categories;
  if (!existing.language && incoming.language) patch.language = incoming.language;
  if ((!existing.rating || Number(existing.rating) === 0) && incoming.rating > 0) patch.rating = incoming.rating;
  if (existing.synopsis.trim() === `${existing.title} (${existing.year}).` && incoming.synopsis && incoming.synopsis !== `${incoming.title} (${incoming.year}).`) patch.synopsis = incoming.synopsis;
  if (!existing.locked) {
    if (present(incoming.rating) && incoming.rating > 0 && incoming.rating !== Number(existing.rating)) patch.rating = incoming.rating;
    if (present(incoming.poster_url) && incoming.poster_url !== existing.poster_url && !existing.poster_url?.startsWith("/")) patch.poster_url = incoming.poster_url;
    if (present(incoming.trailer_url) && !existing.trailer_url) patch.trailer_url = incoming.trailer_url;
  }
  return patch;
}
