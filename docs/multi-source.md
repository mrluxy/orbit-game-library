# Unified catalogue · integration candidate

Orbit's existing frontend remains unchanged until the second provider is qualified. This branch is an isolated, testable foundation for a unified view with independent source checkboxes and reliable deduplication.

## Intended experience

- Choose FitGirl, Skidrow Reloaded, both or neither.
- Display one game card for a matched identity, retaining every visible source-specific publication and version inside the group. Source badges distinguish the provenance.
- Filter and search the merged catalogue, then paginate the deduplicated results, not each provider page separately.
- An absent, partial or outdated source is explicitly identified. No game counts or placeholders are fabricated.

The isolated [prototype](../tests/multisource-preview.html) uses **fictional fixtures only** and demonstrates the checkboxes, search, one-card-per-game behavior and separate publication variants. No source requests are performed by this prototype.

## Access status · 25 December 2026

- The second provider's WordPress metadata endpoint returned HTTP 403 with an access verification challenge. No attempt is made to bypass it.
- A separately published RSS feed returned ten entries, all dated 10 November 2025, and did not expose cross-origin access. It cannot represent a current or complete catalogue.
- Therefore the second source is not enabled in the public application. A current, authorized metadata endpoint or export is required to complete the live integration.
- The existing FitGirl catalogue snapshot is already available in Orbit's data branch. Its metadata-only adapter is prepared and independently tested.

## Data contract

Each source publishes an envelope with `source`, `status` (complete, partial, stale or unavailable), `observedAt` and `entries`. Each entry supplies its original provider ID, title, kind (game/news/upcoming), published and modified timestamps, normalized display labels for genres and optionally **verified** official game identifiers (Steam app, GOG product, Wikidata entity).

Only active complete/partial snapshots can contribute to the catalogue. A feed's observation time is insufficient if its actual publication list is frozen. A feed is never identified as a complete catalogue.

## Identity rules

1. Source record identity is composite: source and ID. Identical numbers from different providers are distinct records.
2. Known release metadata, such as a trailing explicit version, build or ordinary edition label, is stripped only for candidate grouping. The complete original title and parsed version are retained.
3. Verified game identifiers can link aliases. Conflicting verified identifiers and ambiguous title buckets remain separate rather than guessing.
4. Exact normalized titles can group variants when no conflicting identity evidence exists. These matches stay explicitly marked as title matches. Sequels, remasters, named DLC and GTA V Legacy/Enhanced remain distinct.
5. The group is built over the available snapshots before source selection so the group key remains stable when a checkbox changes.
6. Source filters select visible variants; search and genre combinations are evaluated against those variants. Sorting and pagination occur after grouping. Rankings remain provider-specific, never summed.

## Next integration step

Once access to current metadata is authorized, configure a provider adapter and verify its completeness, refresh intervals and taxonomy. Connect the merge result to Orbit's existing card and details layout. Existing favorites, editions, source-specific popularity, live monitoring, caching and localization must be qualified before publishing to main. No new download links or files are included in this work.

## Tests

```bash
node --test multi-source.test.mjs
node --test *.test.mjs
```
