import { describe, expect, it } from "vitest";
import { mergeIntoExisting, reconcileCandidates, candidateToNewTitle, type MetadataCandidate } from "./reconcile";
import type { Title } from "../catalog";

const base: Title = {
  id: "t1", slug: "x", title: "X", synopsis: "Curated synopsis", year: 2020, runtime_minutes: 90,
  language: "English", origin_country: "Nigeria", categories: ["Drama"], media_type: "movie",
  poster_url: "/__l5e/a.jpg", backdrop_url: null, video_url: null, trailer_url: null,
  rating: 8, featured: true, locked: true, source_provider: "manual",
};

describe("reconcileCandidates", () => {
  it("higher-priority provider wins each field, lower ones fill gaps", () => {
    const a: MetadataCandidate = { provider: "tmdb", externalId: "1", title: "Film", media_type: "movie", rating: 7.1, synopsis: null };
    const b: MetadataCandidate = { provider: "omdb", externalId: "2", title: "Film", media_type: "movie", rating: 9, synopsis: "From OMDB" };
    const m = reconcileCandidates([a, b])!;
    expect(m.rating).toBe(7.1);
    expect(m.synopsis).toBe("From OMDB");
    expect(m.provider).toBe("tmdb+omdb");
  });
});

describe("mergeIntoExisting", () => {
  it("never overwrites curated (locked) fields, only fills empty ones", () => {
    const incoming = candidateToNewTitle({ provider: "tmdb", externalId: "1", title: "X", media_type: "movie", synopsis: "Other", rating: 5, backdrop_url: "https://img/b.jpg" }, "n");
    const patch = mergeIntoExisting(base, incoming);
    expect(patch.synopsis).toBeUndefined();
    expect(patch.rating).toBeUndefined();
    expect(patch.backdrop_url).toBe("https://img/b.jpg");
  });
  it("never blanks a field with an empty value", () => {
    const incoming = { ...candidateToNewTitle({ provider: "tvmaze", externalId: "1", title: "X", media_type: "tv" }, "n"), poster_url: null };
    expect(mergeIntoExisting({ ...base, locked: false }, incoming).poster_url).toBeUndefined();
  });
});
