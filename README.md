<div align="center">
  <img src="docs/assets/orbit-banner.svg" width="100%" alt="Orbit Game Library — a better way to explore games">

  <h1>Orbit Game Library</h1>
  <p><strong>A beautifully organized game metadata catalogue, right in your browser.</strong></p>
  <p>Discover games, explore the FitGirl catalogue, browse upcoming titles and compare Steam popularity — without an account or installation.</p>

  <p>
    <a href="https://mrluxy.github.io/orbit-game-library/"><img src="https://img.shields.io/badge/LAUNCH_ORBIT-8E72ED?style=for-the-badge&logo=github&logoColor=white" alt="Launch Orbit"></a>
    <a href="README.fr.md"><img src="https://img.shields.io/badge/FRAN%C3%87AIS-29243C?style=for-the-badge&logoColor=white" alt="Lire en français"></a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Interface-v0.7.8-8E72ED?style=flat-square" alt="Interface v0.7.8">
    <img src="https://img.shields.io/badge/JavaScript-native-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="Vanilla JavaScript">
    <img src="https://img.shields.io/badge/GitHub_Pages-live-69D5B4?style=flat-square&logo=githubpages&logoColor=white" alt="Live on GitHub Pages">
    <img src="https://img.shields.io/badge/Account-not_required-302D41?style=flat-square" alt="No account required">
  </p>

  [**Live demo**](https://mrluxy.github.io/orbit-game-library/) · [Features](#features) · [Screenshots](#screenshots) · [Run locally](#run-locally) · [Report an issue](https://github.com/mrluxy/orbit-game-library/issues/new)
</div>

---

## What is Orbit?

Orbit is an independent, client-side game **discovery and metadata browser**. Inspired by the visual clarity of desktop game libraries, it brings the catalogue, upcoming game announcements, game information and popularity indicators together in a fast, responsive interface.

It is **not a game launcher, installer, download client or file-sharing service**. It does not host game files or provide direct game-download links.

## Screenshots

<p align="center">
  <a href="docs/assets/catalogue.jpg"><img src="docs/assets/catalogue.jpg" alt="Orbit game catalogue showing the navigation, genre filters, grid view and cover art" width="100%"></a>
  <br><sub>Browse the catalogue with searchable, filterable game cards.</sub>
</p>

<p align="center">
  <a href="docs/assets/game-detail.jpg"><img src="docs/assets/game-detail.jpg" alt="Orbit game detail with cinematic header, summary, Steam screenshots and game information" width="100%"></a>
  <br><sub>Open a game to see its information, visuals and store references.</sub>
</p>

## Features

| Explore | Make it yours |
| --- | --- |
| **Game catalogue** — responsive vertical cards, list and bento views, pagination and cover art. | **Local favorites** — save games in your browser with no account. |
| **Smart search** — title suggestions, combined genres (AND / OR) and multiple sorting modes. | **Cinematic details** — random visual backdrops, summaries, screenshots and game facts. |
| **Live updates** — visible-tab monitoring, without interrupting an open game detail. | **Upcoming titles** — separate announced games from published catalogue entries. |
| **News & announcements** — editorial publications in their own section. | **Popularity** — distinct source-reported counters and Steam player charts. |
| **Official store references** — Steam, GOG and encyclopedic sources when available. | **Mobile-friendly UI** — responsive cards, swipeable galleries and concise detail views. |

### Popularity with context

Orbit displays Steam's concurrent-player counts and 24-hour peaks separately from source-reported popularity and activity. Rankings apply to the **measured subset**, before filters or pagination. Coverage, measurement dates and missing values are visible; an unknown value is never treated as zero.

### Upcoming games

The upcoming section follows the current source announcement list. When a matching game is identified, Orbit adds Steam cover art, genres, a short description, screenshots, release information and an official store link. Ambiguous matches remain unassigned. An announcement is not a guaranteed publication date.

### Languages

Available in French, English, Hindi, Filipino, Brazilian Portuguese, Arabic and Bengali. Orbit follows the browser language when supported and provides a language selector. Titles and third-party descriptions retain their original wording; Wikipedia is shown in the chosen language when available.

## Run locally

No package installation or server framework is required to run the web interface.

```bash
git clone https://github.com/mrluxy/orbit-game-library.git
cd orbit-game-library
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). On Windows, `py -m http.server 8000` works as well.

Use **Preferences** to switch between the main catalogue and demo mode. Choose vertical cards, list or bento. An internet connection is required for external metadata and artwork.

## How it works

```mermaid
flowchart LR
  A["Orbit · static web interface"] --> B["Public catalogue API"]
  A --> C["Wikidata / Wikipedia"]
  A --> D["Shared metadata snapshots"]
  A --> E["Local browser cache"]
  F["Scheduled GitHub Actions"] --> D
  F --> G["Steam charts & game metadata"]
```

- **Frontend:** HTML, CSS and native JavaScript modules; no custom backend for visitors.
- **Data:** public catalogue metadata, Steam, Wikidata and Wikipedia; official store links remain distinct from catalogue attribution.
- **Caching:** localStorage / IndexedDB and shared cached snapshots, with refresh intervals, request deduplication and error backoff.
- **Hosting:** [GitHub Pages](https://mrluxy.github.io/orbit-game-library/), with scheduled GitHub Actions refreshing shared public metadata.

This is a live catalogue, so counts, artwork availability and the list of matched titles can change over time. External providers may receive ordinary network requests from your browser. Orbit does not require user credentials.

## Development

```bash
node --test *.test.mjs
node --check app.mjs
python3 -m unittest discover -s scripts -p 'test_*.py'
```

See [technical overview](docs/architecture.md) for the module layout, cache behavior, data boundaries and tests. The [responsive preview](https://mrluxy.github.io/orbit-game-library/tests/mobile-preview.html) is available for UI testing.

Found a bug or a missing game match? [Open an issue](https://github.com/mrluxy/orbit-game-library/issues/new) with the title, expected behavior, browser and a screenshot if useful.

## Credits and independence

- Visual design takes inspiration from [GOG Galaxy](https://www.gog.com/galaxy) and the [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/).
- Catalogue metadata is attributed to its original source. Selected game information comes from [Steam](https://store.steampowered.com/), [Wikidata](https://www.wikidata.org/) and [Wikipedia](https://www.wikipedia.org/), with attribution where applicable.
- Screenshots above illustrate Orbit's interface; game artwork, trademarks and third-party media belong to their respective rights holders. Public availability does not grant redistribution rights.
- Orbit is independent and is not affiliated with FitGirl, Steam, GOG, Riot Pixels, Wikimedia or any game publisher.

<div align="center">

  <sub>Made for people who love discovering games.</sub><br>
  <a href="https://mrluxy.github.io/orbit-game-library/"><strong>Explore Orbit ↗</strong></a>

</div>
