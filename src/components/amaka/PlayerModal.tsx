import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ChevronRight, Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { PlaybackSource, Title } from "@/lib/catalog";
import { MediaImage } from "./MediaImage";

const progressKey = (id: string) => `amaka:progress:${id}`;

export function PlayerModal({ open, onOpenChange, title, queue }: { open: boolean; onOpenChange: (o: boolean) => void; title: Title; queue: PlaybackSource[] }) {
  const [index, setIndex] = useState(0);
  const [failures, setFailures] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const source = queue[index];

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
    setLoading(true);
    let hls: { destroy: () => void } | null = null;
    let cancelled = false;
    const timeout = window.setTimeout(() => { if (video.readyState < 2) fail("timed out"); }, 15000);
    const resume = () => {
      const saved = Number(localStorage.getItem(progressKey(title.id)) ?? 0);
      if (saved > 5 && video.duration && saved < video.duration - 10) video.currentTime = saved;
    };
    const ok = () => { window.clearTimeout(timeout); setLoading(false); };
    video.addEventListener("loadedmetadata", resume, { once: true });
    video.addEventListener("canplay", ok, { once: true });
    const onErr = () => { window.clearTimeout(timeout); fail("stream unavailable"); };
    video.addEventListener("error", onErr);

    (async () => {
      if (source.kind === "hls" && !video.canPlayType("application/vnd.apple.mpegurl")) {
        const { default: Hls } = await import("hls.js");
        if (cancelled) return;
        if (!Hls.isSupported()) return onErr();
        const h = new Hls({ maxBufferLength: 30, capLevelToPlayerSize: true });
        hls = h;
        h.on(Hls.Events.ERROR, (_e, d) => { if (d.fatal) onErr(); });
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
      cancelled = true; save(); window.clearTimeout(timeout); window.clearInterval(tick);
      video.removeEventListener("error", onErr); hls?.destroy(); video.removeAttribute("src"); video.load();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index, source?.url]);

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
              <video ref={videoRef} className="size-full" controls playsInline preload="metadata" poster={title.backdrop_url ?? undefined} crossOrigin="anonymous" />
              {loading && <div className="pointer-events-none absolute inset-0 grid place-items-center"><Loader2 className="size-10 animate-spin text-primary" /></div>}
            </>
          ) : (
            <div className="relative size-full">
              <MediaImage src={title.backdrop_url ?? title.poster_url} alt={title.title} className="size-full opacity-30" />
              <div className="absolute inset-0 grid place-items-center p-6 text-center">
                <div className="max-w-md space-y-3">
                  <AlertTriangle className="mx-auto size-8 text-primary" />
                  <p className="font-display text-xl">This screening isn't available right now</p>
                  <p className="text-sm text-muted-foreground">{queue.length ? "Every stream we tried failed. Please try again later." : "No stream or trailer has been added for this title yet."}</p>
                  {failures.length > 0 && <ul className="text-xs text-muted-foreground">{failures.map((f) => <li key={f}>{f}</li>)}</ul>}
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
          {source && index < queue.length - 1 && (
            <Button size="sm" variant="ghost" onClick={() => setIndex((i) => i + 1)}>Next source <ChevronRight className="size-4" /></Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
