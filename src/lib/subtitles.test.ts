import { describe, expect, it } from "vitest";
import { joinCues, splitCues, toVtt } from "./subtitles";
describe("subtitles", () => {
  it("converts SRT to WebVTT and round-trips cues with timings intact", () => {
    const vtt = toVtt("1\r\n00:00:01,000 --> 00:00:02,500\r\nHello\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nWorld");
    const cues = splitCues(vtt);
    expect(cues).toEqual([{ start: "00:00:01.000", end: "00:00:02.500", text: "Hello" }, { start: "00:00:03.000", end: "00:00:04.000", text: "World" }]);
    expect(joinCues(cues)).toContain("00:00:03.000 --> 00:00:04.000\nWorld");
  });
});
