import { describe, expect, it } from "vitest";
import { autoEditPatch, missingFields, normalizeTitleText } from "./autoedit";
import type { Title } from "../catalog";

const base: Title = { id: "x", slug: "x", title: "Road to Kano", synopsis: "A long enough synopsis describing the film's journey north.", year: 2020, runtime_minutes: 100, language: "English", origin_country: "Nigeria", categories: ["Drama"], media_type: "movie", poster_url: "https://a/p.jpg", backdrop_url: "https://a/b.jpg", video_url: null, trailer_url: null, rating: 7, featured: false, locked: false, source_provider: "manual" };

describe("auto-edit", () => {
  it("fixes ALL-CAPS titles but keeps mixed case", () => {
    expect(normalizeTitleText("  THE GOLDEN   MASK ")).toBe("The Golden Mask");
    expect(normalizeTitleText("iCarly")).toBe("iCarly");
  });
  it("canonicalises genres, country and language codes on unlocked titles", () => {
    const p = autoEditPatch({ ...base, categories: ["science fiction", "Sci-Fi", "drama"], origin_country: "KR", language: "ko" });
    expect(p.categories).toEqual(["Sci-Fi", "Drama"]);
    expect(p.origin_country).toBe("South Korea");
    expect(p.language).toBe("Korean");
  });
  it("never rewrites curated values on locked titles", () => {
    const p = autoEditPatch({ ...base, locked: true, title: "THE GOLDEN MASK", categories: ["science fiction"], origin_country: "KR" });
    expect(p.title).toBeUndefined();
    expect(p.categories).toBeUndefined();
    expect(p.origin_country).toBeUndefined();
  });
  it("drops broken links and repairs empty categories", () => {
    const p = autoEditPatch({ ...base, trailer_url: "javascript:alert(1)", categories: [] });
    expect(p.trailer_url).toBeNull();
    expect(p.categories).toEqual(["Drama"]);
  });
  it("flags placeholder fields for self-filling", () => {
    expect(missingFields({ ...base, origin_country: "International", synopsis: "Road to Kano (2020)." })).toEqual(expect.arrayContaining(["synopsis", "origin_country", "trailer_url", "categories"]));
  });
});
