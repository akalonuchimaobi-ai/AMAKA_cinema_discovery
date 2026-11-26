<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## AMAKA architecture
- Admin access is a shared passcode (PBKDF2 hash in `admin_credential`, or `ADMIN_PASSCODE` env override) unlocking an encrypted `useSession` cookie; every admin server function calls `requireAdmin()` first. Why: owner wanted a passcode gate, not user accounts.
- Private tables (`admin_credential`, `provider_settings`, `sync_logs`, `watch_history`) have no anon/authenticated grants; only server functions touch them via the service-role client. Why: provider API keys must never reach the browser.
- Metadata providers live in `src/lib/metadata/providers.ts` as adapters behind one `ProviderDef` interface; `reconcile.ts` merges by provider priority and never overwrites curated (`locked`) fields. Why: add sources without touching sync logic.
- Scheduled sync hits `/api/public/cron/sync` (managed cron, every 6h) which respects the admin's interval setting.
- Player tries active mirrors by priority, then `video_url`, then `trailer_url`; hls.js is dynamically imported client-side only.
