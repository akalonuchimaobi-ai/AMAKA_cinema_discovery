import { useEffect, useRef, useState } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, MessageCircle, Send, X } from "lucide-react";
import { askDola } from "@/lib/ai.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type M = { role: "user" | "assistant"; content: string };

function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\(\/title\/[a-z0-9-]+\))/g);
  return <>{parts.map((p, i) => {
    const m = p.match(/^\[([^\]]+)\]\(\/title\/([a-z0-9-]+)\)$/);
    return m ? <Link key={i} to="/title/$slug" params={{ slug: m[2]! }} className="font-medium text-primary underline-offset-2 hover:underline">{m[1]}</Link> : <span key={i}>{p.replace(/\*\*/g, "")}</span>;
  })}</>;
}

export function DolaChat() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const ask = useServerFn(askDola);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<M[]>([{ role: "assistant", content: "Hi, I'm Dola. Tell me your mood, a country or a genre and I'll find something to watch." }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, busy]);
  if (path.startsWith("/admin")) return null;

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next = [...msgs, { role: "user" as const, content: text }];
    setMsgs(next); setInput(""); setBusy(true);
    try {
      const r = await ask({ data: { messages: next.slice(1) } });
      setMsgs([...next, { role: "assistant", content: r.ok ? r.reply : r.error }]);
    } catch { setMsgs([...next, { role: "assistant", content: "I couldn't reach the server — please try again." }]); }
    finally { setBusy(false); }
  };

  return (
    <>
      {!open && (
        <button onClick={() => setOpen(true)} aria-label="Ask Dola for recommendations"
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-gold transition hover:scale-105">
          <MessageCircle className="size-4" />Ask Dola
        </button>
      )}
      {open && (
        <div role="dialog" aria-label="Dola assistant" className="fixed inset-x-2 bottom-2 z-50 flex h-[70vh] max-h-[560px] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-card sm:inset-x-auto sm:right-4 sm:w-96">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div><p className="font-display text-lg leading-none">Dola</p><p className="text-xs text-muted-foreground">Your AMAKA film concierge</p></div>
            <Button size="icon" variant="ghost" aria-label="Close Dola" onClick={() => setOpen(false)}><X /></Button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "ml-8 rounded-xl bg-primary/15 px-3 py-2" : "mr-8 rounded-xl bg-secondary px-3 py-2 leading-relaxed whitespace-pre-wrap"}>
                {m.role === "assistant" ? <Rich text={m.content} /> : m.content}
              </div>
            ))}
            {busy && <Loader2 className="size-4 animate-spin text-primary" />}
            <div ref={end} />
          </div>
          <form className="flex gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. a Nigerian thriller under 2 hours" aria-label="Message Dola" />
            <Button type="submit" size="icon" disabled={busy || !input.trim()} aria-label="Send"><Send /></Button>
          </form>
        </div>
      )}
    </>
  );
}
