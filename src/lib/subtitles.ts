export type Cue = { start: string; end: string; text: string };

/** Convert SRT (or VTT) text to WebVTT. */
export function toVtt(src: string): string {
  const s = src.replace(/\r/g, "").trim();
  if (s.startsWith("WEBVTT")) return s + "\n";
  return "WEBVTT\n\n" + s.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2") + "\n";
}

export function splitCues(vtt: string): Cue[] {
  const out: Cue[] = [];
  for (const block of vtt.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [start, end] = lines[i]!.split("-->").map((x) => x.trim());
    out.push({ start: start ?? "", end: end ?? "", text: lines.slice(i + 1).join("\n").trim() });
  }
  return out;
}

export const joinCues = (cues: Cue[]) => "WEBVTT\n\n" + cues.map((c) => `${c.start} --> ${c.end}\n${c.text}`).join("\n\n") + "\n";
