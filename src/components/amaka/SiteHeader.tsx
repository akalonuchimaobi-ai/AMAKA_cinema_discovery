import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Lock, Search, X } from "lucide-react";
import { PasscodeModal } from "./PasscodeModal";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const search = useRouterState({ select: (s) => s.location.search as { q?: string } });
  const [gate, setGate] = useState(false);
  const [q, setQ] = useState(search.q ?? "");
  const [scrolled, setScrolled] = useState(false);
  const press = useRef<number | null>(null);

  useEffect(() => setQ(search.q ?? ""), [search.q]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "a") { e.preventDefault(); setGate(true); } };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("keydown", onKey); };
  }, []);

  const submit = (value: string) =>
    navigate({ to: "/", search: (prev: Record<string, unknown>) => ({ ...prev, q: value.trim() || undefined }), replace: pathname === "/" });

  return (
    <header className={cn("fixed inset-x-0 top-0 z-40 transition-colors duration-300", scrolled || pathname !== "/" ? "bg-background/90 backdrop-blur-md border-b border-border" : "bg-gradient-to-b from-background/90 to-transparent")}>
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 md:px-10">
        <Link to="/" className="shrink-0 select-none" aria-label="AMAKA home"
          onPointerDown={() => { press.current = window.setTimeout(() => setGate(true), 1200); }}
          onPointerUp={() => press.current && window.clearTimeout(press.current)}
          onPointerLeave={() => press.current && window.clearTimeout(press.current)}>
          <span className="font-display text-2xl tracking-[0.18em] text-gradient-gold">AMAKA</span>
          <span className="ml-2 hidden text-[10px] uppercase tracking-[0.3em] text-muted-foreground lg:inline">Cinema Without Borders</span>
        </Link>
        <form className="relative ml-auto w-full max-w-sm" onSubmit={(e) => { e.preventDefault(); submit(q); }} role="search">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={q} onChange={(e) => { setQ(e.target.value); if (pathname === "/") submit(e.target.value); }}
            placeholder="Search films, series, countries…" aria-label="Search catalog"
            className="h-10 w-full rounded-full border border-input bg-secondary/70 pl-9 pr-20 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
          {q && <button type="button" onClick={() => { setQ(""); submit(""); }} aria-label="Clear search" className="absolute right-12 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="size-4" /></button>}
          <button type="button" onClick={() => setGate(true)} aria-label="Admin" title="Admin"
            className="absolute right-1 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-gradient-gold text-primary-foreground shadow-gold transition hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Lock className="size-3.5" />
          </button>
        </form>
      </div>
      <PasscodeModal open={gate} onOpenChange={setGate} />
    </header>
  );
}
