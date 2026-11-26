import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronRight, Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { PlaybackSource, Title } from "@/lib/catalog";
import { MediaImage } from "./MediaImage";

const progressKey = (id: string) => `amaka:progress:${id}`;
type Sub = { id: string; lang: string; label: string; vtt: string };
type HlsLike = { destroy: () => void; currentLevel: number; levels: Array<{ height: number; bitrate: number }> };
const sel = "h-8 rounded-md border border-border bg-background px-2 text-xs";
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function PlayerModal({ open, onOpenChange, title, queue, subtitles = [] }: { open: boolean; onOpenChange: (o: boolean) => void; title: Title; queue: PlaybackSource[]; subtitles?: Sub[] }) {
  const [index, setIndex] = useState(0);
  const [failures, setFailures] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [levels, setLevels] = useState<Array<{ i: number; label: string }>>([]);
  const [level, setLevel] = useState(-1);
  const [speed, setSpeed] = useState(1);
  const [caption, setCaption] = useState<string>("off");
  const [resumed, setResumed] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<HlsLike | null>(null);
  const source = queue[index];

  // Subtitle tracks as same-origin blob URLs (no CORS issues for WebVTT).
  const tracks = useMemo(() => (typeof window === "undefined" ? [] : subtitles.map((s) => ({ ...s, src: URL.createObjectURL(new Blob([s.vtt], { type: "text/vtt" })) }))), [subtitles]);
  useEffect(() => () => tracks.forEach((t) => URL.revokeObjectURL(t.src)), [tracks]);

  useEffect(() => { if (open) { setIndex(0); setFailures([]); } }, [open]);

  const fail = (why: string) => {
    if (!source) return;
    setFailures((f) => [...f, `${source.label}: ${why}`]);
    setIndex((i) => i + 1);
  };

  useEffect(() => {
    if (!open || !source || source.kind === "youtube") return;
    const video = videoRef.current;
    if (!video) return;
    setLoading(true); setLevels([]); setLevel(-1); setResumed(null);
    let cancelled = false;
    let stall: number | undefined;
    const timeout = window.setTimeout(() => { if (video.readyState < 2) fail("timed out"); }, 15000);
    const resume = () => {
      const saved = Number(localStorage.getItem(progressKey(title.id)) ?? 0);
      if (saved > 5 && video.duration && saved < video.duration - 10) { video.currentTime = saved; setResumed(saved); }
      video.playbackRate = speed;
    };
    const ok = () => { window.clearTimeout(timeout); setLoading(false); };
    const onErr = () => { window.clearTimeout(timeout); fail("stream unavailable"); };
    // Buffering that never recovers (dead CDN, redirect to a non-video page) → next source.
    const onWaiting = () => { setLoading(true); window.clearTimeout(stall); stall = window.setTimeout(() => fail("stalled"), 20000); };
    const onPlaying = () => { setLoading(false); window.clearTimeout(stall); };
    video.addEventListener("loadedmetadata", resume, { once: true });
    video.addEventListener("canplay", ok, { once: true });
    video.addEventListener("error", onErr);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);

    (async () => {
      if (source.kind === "hls" && !video.canPlayType("application/vnd.apple.mpegurl")) {
        const { default: Hls } = await import("hls.js");
        if (cancelled) return;
        if (!Hls.isSupported()) return onErr();
        const h = new Hls({ maxBufferLength: 30, capLevelToPlayerSize: true, startLevel: -1 });
        hlsRef.current = h as unknown as HlsLike;
        h.on(Hls.Events.MANIFEST_PARSED, (_e, d) => {
          setLevels(d.levels.map((l, i) => ({ i, label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)} kbps` })).sort((a, b) => b.i - a.i));
        });
        h.on(Hls.Events.ERROR, (_e, d) => {
          if (!d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR) h.recoverMediaError(); else onErr();
        });
        h.loadSource(source.url);
        h.attachMedia(video);
      } else {
        video.src = source.url;
      }
      video.play().catch(() => undefined);
    })();
    const save = () => { if (video.currentTime > 0) localStorage.setItem(progressKey(title.id), String(Math.floor(video.currentTime))); };
    const tick = window.setInterval(save, 5000);
    return () => {
      cancelled = true; save(); window.clearTimeout(timeout); window.clearTimeout(stall); window.clearInterval(tick);
      video.removeEventListener("error", onErr); video.removeEventListener("waiting", onWaiting); video.removeEventListener("playing", onPlaying);
      hlsRef.current?.destroy(); hlsRef.current = null; video.removeAttribute("src"); video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, source?.url]);

  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = speed; }, [speed]);
  useEffect(() => { if (hlsRef.current) hlsRef.current.currentLevel = level; }, [level]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    for (const t of Array.from(v.textTracks)) t.mode = t.label === caption ? "showing" : "disabled";
  }, [caption, index, tracks]);

  const isVideo = source && source.kind !== "youtube";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden border-border bg-surface-deep p-0 sm:rounded-xl [&>button]:hidden">
        <DialogTitle className="sr-only">Playing {title.title}</DialogTitle>
        <DialogDescription className="sr-only">Video player</DialogDescription>
        <div className="relative aspect-video w-full bg-surface-deep">
          {source?.kind === "youtube" ? (
            <iframe className="size-full" src={`https://www.youtube-nocookie.com/embed/${source.url}?autoplay=1&rel=0`} title={`${title.title} trailer`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
          ) : source ? (
            <>
              <video ref={videoRef} className="size-full" controls playsInline preload="metadata" poster={title.backdrop_url ?? undefined} crossOrigin="anonymous">
                {tracks.map((t) => <track key={t.id} kind="subtitles" src={t.src} srcLang={t.lang} label={t.label} />)}
              </video>
              {loading && <div className="pointer-events-none absolute inset-0 grid place-items-center"><Loader2 className="size-10 animate-spin text-primary" /></div>}
              {resumed !== null && !loading && <button onClick={() => { if (videoRef.current) videoRef.current.currentTime = 0; setResumed(null); }} className="absolute left-3 top-3 rounded-full bg-background/80 px-3 py-1 text-xs backdrop-blur">Resumed at {fmt(resumed)} · Start over</button>}
            </>
          ) : (
            <div className="relative size-full">
              <MediaImage src={title.backdrop_url ?? title.poster_url} alt={title.title} className="size-full opacity-30" />
              <div className="absolute inset-0 grid place-items-center p-6 text-center">
                <div className="max-w-md space-y-3">
                  <AlertTriangle className="mx-auto size-8 text-primary" />
                  <p className="font-display text-xl">This screening isn't available right now</p>
                  <p className="text-sm text-muted-foreground">{queue.length ? "Every stream we tried failed. Please try again later." : "No stream or trailer has been added for this title yet."}</p>
                  {failures.length > 0 && <ul className="text-xs text-muted-foreground">{failures.map((f, i) => <li key={`${f}-${i}`}>{f}</li>)}</ul>}
                  {queue.length > 0 && <Button variant="outline" onClick={() => { setFailures([]); setIndex(0); }}>Retry</Button>}
                </div>
              </div>
            </div>
          )}
          <button onClick={() => onOpenChange(false)} aria-label="Close player"
            className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-background/70 text-foreground backdrop-blur transition hover:bg-background">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm">
          <div className="min-w-0">
            <p className="truncate font-display text-base">{title.title}</p>
            {source && <p className="text-xs text-muted-foreground">Source: {source.label}{failures.length > 0 && ` · switched after ${failures.length} failed`}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isVideo && levels.length > 1 && (
              <select aria-label="Quality" className={sel} value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                <option value={-1}>Auto quality</option>
                {levels.map((l) => <option key={l.i} value={l.i}>{l.label}</option>)}
              </select>
            )}
            {isVideo && tracks.length > 0 && (
              <select aria-label="Subtitles" className={sel} value={caption} onChange={(e) => setCaption(e.target.value)}>
                <option value="off">Subtitles off</option>
                {tracks.map((t) => <option key={t.id} value={t.label}>{t.label}</option>)}
              </select>
            )}
            {isVideo && (
              <select aria-label="Playback speed" className={sel} value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {[0.75, 1, 1.25, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
              </select>
            )}
            {source && index < queue.length - 1 && (
              <Button size="sm" variant="ghost" onClick={() => setIndex((i) => i + 1)}>Next source <ChevronRight className="size-4" /></Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
