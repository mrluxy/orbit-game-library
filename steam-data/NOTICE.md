# Independent store reference data

This standalone collection is a factual-only transformation of the [Game Gauntlets catalog](https://github.com/leinstay/steamdb) by leinstay, release [2026-12-24](https://github.com/leinstay/steamdb/releases/tag/2026-12-24), under **GPL-3.0**. The upstream compressed bundle SHA-256 is `db785321297d85cd78d3f9fed4e687509da020b0116710c9133978605fb2d9b6`. This data collection and its transformation script preserve the upstream license; no claim is made over third-party names, trademarks, artwork or other rights. The surrounding Orbit application is separate from this compilation.

Only factual names, Steam/GOG identifiers, genres, a bounded number of community tags, and verified-format official image references have been retained. No descriptions, media files, reviews, prices, download addresses, or raw source markup are redistributed. Steam and GOG artwork remains hosted by their respective storefronts. `s:<hash>/header.jpg` represents a validated original Steam CDN asset path for the recorded AppID, not a guessed external URL.

The 201,178 normalized reference records are split into three hot shards (recent/popular titles and GOG exclusives), and twelve cold shards. The application loads hot shards first and progressively loads remaining shards from its own static hosting when the single catalogue has missing or failed artwork. Ambiguous canonical names are marked during generation so partially loaded shards cannot select a conflicting app. The data enriches the existing catalogue and does not add separate game listings.

Manual rebuild (no API key or scheduled GitHub Action): download the compressed official release from the upstream repository, verify its digest, then run `node --max-old-space-size=4096 steam-data/build-index.mjs <bundle.json.gz> <release-date>`. Update the snapshot date in `steam-metadata.mjs` and verify the tests. Do not query or scrape any publication provider for this dataset.

## Directly verified supplementary titles

`official-supplement.json` is a small, independent projection of factual title, Steam application ID, genres and official header path verified directly through the public Steam storefront on 2026-12-25. It contains no game files, descriptions, reviews or downloadable content. Steam/GOG artwork remains hosted by the original storefront.
