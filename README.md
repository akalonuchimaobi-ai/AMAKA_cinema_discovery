# Amaka Cinema Discovery

Act as the lead architect and developer for AMAKA — Cinema Without Borders, a sleek dark-mode movie and television streaming platform. You have full authority to build, structure, add features, and deploy this application directly on Lovable's native hosting environment based solely on my instructions.



Design the UI with a refined dark-mode aesthetic (deep charcoal and calm black surfaces with crisp typography and gold/accent highlights), responsive mobile-first layouts, smooth filtering by genre, country, and year, and a custom video player modal.



Execute the build in strict priority order:



### 1. ADMIN PASSCODE & DASHBOARD (PRIORITY #1 — BUILD & VERIFY FIRST)

- Implement a clear, reliable trigger in the UI (such as a dedicated button or clear gesture) that opens a clean passcode modal.

- Ensure passcode authentication works reliably and unlocks a functional Admin Dashboard where I can manage catalog content, configure API keys (TMDB, OMDB, and additional metadata sources), trigger manual syncs, and adjust platform settings.

- Verify that opening the passcode prompt, authenticating, and accessing dashboard controls works cleanly before moving on.



### 2. UNIVERSAL AUTO-FETCH & GLOBAL CATALOG SYNCHRONIZATION

- Build a provider-agnostic metadata ingestion engine that supports 5 or more external sources (starting with TMDB and OMDB, plus additional movie/TV providers) using a priority-based fallback hierarchy and conflict reconciliation.

- Include automated/scheduled sync logic and a manual "Sync Now" action in the admin panel so new global movie and show drops update the catalog cleanly without breaking existing entries.



### 3. CORE PLATFORM FEATURES & ARCHITECTURE

- **Catalog & Discovery:** Featured hero showcase, horizontal/grid rows by genre/category, search bar, country/year/genre filters, and rich title detail views.

- **Custom Player & Resilience:** Custom streaming/trailer player with fallback handling for missing or redirected streams, error boundaries, and 404/fallback routes.

- **Performance & Security:** Lazy loading/prefetching for media and subtitles, clean environment/secret handling for API keys, and fast global caching.



### 4. SELF-CONTAINED HOSTING & LIVE DEPLOYMENT (WRAP-UP)

- Configure the entire application to run and host directly on Lovable's built-in cloud/hosting infrastructure without requiring external deployment setup.

- Run a full end-to-end check on routes, API connections, admin login, and responsiveness so the project is 100% ready for immediate one-click publishing to a live production URL.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://amaka-cinema-discovery.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/0b28e787-fc39-41eb-9314-098014186072).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
