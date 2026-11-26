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
        const result = await runGlobalSync(supabaseAdmin, "scheduler");
        return Response.json({ ok: true, ...result.counts });
      },
    },
  },
});
