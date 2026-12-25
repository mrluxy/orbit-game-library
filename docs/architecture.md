# Orbit · Technical overview

Orbit is a static game metadata browser. The browser requests public catalogue metadata directly, while GitHub Actions periodically maintains small shared metadata snapshots. No custom visitor backend or user login is required.

## Modules

| File | Role |
| --- | --- |
| `index.html`, `style.css`, `app.mjs` | Responsive interface, navigation, game details, source selection, favorites and rendering |
| `catalog.mjs` | Source validation, metadata normalization, genre expressions, conservative matching and media URL validation |
| `live-updates.mjs` | Publication polling, visibility and interaction checks, deduplication and backoff |
| `snapshot-cache.mjs` | Persistent TTL cache, request coalescing, cross-tab locks and stale fallback |
| `popularity.mjs`, `source-popularity.mjs` | Validated rankings, covered subsets and freshness |
| `upcoming.mjs`, `upcoming-games.mjs` | Announced titles, conservative game identity mapping and official visual metadata |
| `scripts/` and `.github/workflows/` | Scheduled public metadata snapshots and qualification |

## Data and cache boundaries

- Catalogue API requests are paginated; tags are combinable in AND/OR modes. Only the current page needs visual metadata.
- Local favorites and preferences are stored per source. Listing and taxonomy caches are bounded to 25 entries.
- The publication watcher checks every two minutes only when the tab is visible, online and enabled. A dialog, active search, non-recent sort or other page prevents disruptive updates. It never refreshes popularity as a side effect.
- Shared popularity snapshots have local freshness windows of 30 minutes (source-reported metrics) and 60 minutes (Steam). Missing measurements are unknown, not zero. Source ranks use eligible measured entries globally, before filters; Steam ranks relate to its published top-player chart.
- The upcoming announcement list has a ten-minute cache. Its game metadata index has a thirty-minute cache and refreshes independently. Exact title or explicit edition-to-base matches are kept distinct; uncertain matches remain unknown.
- Same-origin tabs use Web Locks when available; persistent caches back off after a failed refresh. Third-party APIs must permit the requested usage and CORS.
- Media is restricted to approved HTTPS image hosts and source attribution. Optional animated previews are loaded only when a GIF is admissible or a WebM is verified to have no audio track. Reduced-motion preferences are respected.

## Verification

Run the tests from the repository root:

```sh
node --test *.test.mjs
node --check app.mjs
python3 -m unittest discover -s scripts -p 'test_*.py'
```

The test suite covers metadata parsing, title matching, genre expressions, ranking freshness, cache sharing and failure handling, visible-tab monitoring, upcoming lists, source URL validation and media checks.

For UI validation, open the deployed application and check catalogue vertical cards, list and bento, a search with multiple genres, game details, announcements, upcoming titles, and the [responsive preview](https://mrluxy.github.io/orbit-game-library/tests/mobile-preview.html).

## Deployment

Deploy the repository's static web files to GitHub Pages. The application loads JavaScript ES modules, so use HTTP(S) rather than `file://`. The shared snapshots are maintained in separate data branches; the frontend tolerates partial coverage and service outages. Do not run external data refresh jobs without the applicable source authorization.

## Scope

Orbit is an information browser. It does not provide direct game-download links, host game files or contact trackers. It is not affiliated with the services or publishers whose metadata it displays. Respect their terms and intellectual property rights.
