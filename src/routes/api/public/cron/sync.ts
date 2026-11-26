import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/cron/sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runGlobalSync } = await import("@/server/sync.server");
        const { data } = await supabaseAdmin.from("platform_settings").select("value").eq("key", "platform").maybeSingle();
        const v = (data?.value ?? {}) as Record<string, unknown>;
        if (v["autoSyncEnabled"] === false) return Response.json({ skipped: "auto sync disabled" });
        // The scheduler checks every 6 hours; honour the admin's chosen interval.
        const { data: st } = await supabaseAdmin.from("platform_settings").select("value").eq("key", "sync_state").maybeSingle();
        const last = Date.parse(String((st?.value as Record<string, unknown> | null)?.["lastRunAt"] ?? ""));
        const hours = Number(v["autoSyncHours"] ?? 24);
        if (Number.isFinite(last) && Date.now() - last < (hours - 0.5) * 3600_000) return Response.json({ skipped: "not due yet" });
        const result = await runGlobalSync(supabaseAdmin, "scheduler");
        return Response.json({ ok: true, ...result.counts });
      },
    },
  },
});
