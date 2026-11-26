import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { adminToken } from "@/lib/admin-token";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { claimAdmin, getAdminStatus, loginAdmin } from "@/lib/admin.functions";

export function PasscodeModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const router = useRouter();
  const status = useServerFn(getAdminStatus);
  const login = useServerFn(loginAdmin);
  const claim = useServerFn(claimAdmin);
  const [mode, setMode] = useState<"loading" | "login" | "setup" | "success">("loading");
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const latest = useRef("");
  latest.current = code;

  useEffect(() => {
    if (!open) return;
    setCode(""); setConfirm(""); setError(null); setMode("loading");
    status().then((s) => {
      if (s.authenticated) { onOpenChange(false); navigate({ to: "/admin" }); return; }
      setMode(s.needsSetup ? "setup" : "login");
    }).catch(() => { setMode("login"); setError("Couldn't reach the server. Try again."); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Login mode: try the passcode automatically once typing pauses — no submit tap needed.
  useEffect(() => {
    if (mode !== "login" || code.length < 6 || busy) return;
    const t = window.setTimeout(() => void attempt(), 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, mode, busy]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await attempt();
  }

  async function attempt() {
    if (busy || mode === "success") return;
    setError(null);
    if (mode === "setup" && code !== confirm) return setError("Passcodes don't match.");
    setBusy(true);
    const tried = code;
    try {
      const r = mode === "setup" ? await claim({ data: { passcode: tried } }) : await login({ data: { passcode: tried } });
      // Still typing? Ignore this stale result — the newer input is checked next.
      if (!r.ok) { if (latest.current === tried) setError(r.error); return; }
      adminToken.set(r.token);
      setMode("success");
      await navigate({ to: "/admin" });
      await router.invalidate();
      onOpenChange(false);
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm border-border bg-card">
        <DialogHeader className="items-center text-center">
          <div className="mb-2 grid size-12 place-items-center rounded-full bg-gradient-gold text-primary-foreground shadow-gold">
            {mode === "setup" ? <ShieldCheck className="size-6" /> : <KeyRound className="size-6" />}
          </div>
          <DialogTitle className="font-display text-2xl">{mode === "setup" ? "Create admin passcode" : "Admin access"}</DialogTitle>
          <DialogDescription>{mode === "setup" ? "First launch: choose a passcode (6+ characters) to protect the dashboard." : "Type your passcode — the dashboard opens automatically when it matches."}</DialogDescription>
        </DialogHeader>
        {mode === "success" ? (
          <div role="status" className="flex flex-col items-center gap-2 py-4 text-primary">
            <CheckCircle2 className="size-10" /><p className="font-medium">Access granted — opening dashboard…</p>
          </div>
        ) : mode === "loading" ? (
          <div className="grid place-items-center py-6"><Loader2 className="size-6 animate-spin text-primary" /></div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <Input type="password" autoFocus autoComplete={mode === "setup" ? "new-password" : "current-password"} placeholder="Passcode"
              aria-label="Passcode" value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} className="h-11 text-center tracking-[0.3em]" />
            {mode === "setup" && (
              <Input type="password" autoComplete="new-password" placeholder="Confirm passcode" aria-label="Confirm passcode"
                value={confirm} onChange={(e) => setConfirm(e.target.value)} className="h-11 text-center tracking-[0.3em]" />
            )}
            {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
            <Button type="submit" className="h-11 w-full" disabled={busy || code.length < (mode === "setup" ? 6 : 1)}>
              {busy && <Loader2 className="size-4 animate-spin" />}{mode === "setup" ? "Create & unlock" : "Unlock dashboard"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
