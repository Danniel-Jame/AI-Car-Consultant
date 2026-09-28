# Data readiness audit — 2026-09-26

## Scope and question coverage

The current normalized catalog covers seven entries (VF 3/5/6/7/8, VF 8 All New, VF 9) and thirteen variants. VF 8 is marked legacy. The live VinFast navigation also lists VF 2, VF MPV 7 and service models; those are outside this catalog. Decide whether the product promises *personal VinFast cars in this selected scope* or the entire current VinFast lineup before treating model coverage as complete.

`data/quality/question_coverage.json` has 46 customer questions across pricing/configuration, comparison, charging, warranty, ownership costs, stock and needs-based advice. Status is conservative: a value with only an official URL reference is partial until its exact primary-source excerpt is archived and reviewed.

## Provenance

The 113 normalized facts, 13 normalized prices and 123 feature-availability claims previously labelled verified had no archived source artifact and exact locator. `audit_provenance.py` changed them to `UNVERIFIED`; the previous fact origin is now `LEGACY`. The serving export retains numerical facts as labelled reference data but withholds unverified features from the feature filter and recommendation service. `data/raw/vinfast/general/warranty_2026-09-26.json` is a reviewed, paraphrased excerpt of the official automotive warranty page with section locators. It covers standard-use vehicle and battery duration; commercial-use and transfer questions still require further review.

The existing automatic crawler received HTTP 403 on all seven registered product pages. A browser-rendered page allowed downloading seven official CDN car images. `data/raw/vinfast/images/manifest.json` records their URL, hash and local path. License status remains `review_required`, so the application does not publish these images yet. They are overview images, not the GLB models, internal part images, mesh maps or hotspots required for the 3D experience.

## Serving state

`build_serving_catalog.py` produces `data/catalog/catalog_normalized.json` with seven vehicles and thirteen variants. It also adds approximate hp values calculated from reference kW values, clearly labelled as derived. `scripts.load_catalog` now uses this generated document by default; the local SQLite catalog was synchronized after a backup at `data/app.before-normalized-catalog.db`. Chat factual answers and explicit variant comparisons query this serving document deterministically, include the source URL and unverified label, and say when a field or variant is missing. Warranty answers use reviewed knowledge chunks. Other FAQ, brochure, charging and sales-policy content is still absent, so broad RAG is not ready.

## Next verification queue

1. Capture official product pages or brochures with exact section/page locators per variant; reconcile values and generation, especially range standards and current promotions.
2. Capture offer conditions and effective dates separately from list prices. Do not reuse promotional prices after expiry.
3. Review feature availability source IDs; some rows refer to a different model's product page.
4. Add AC/DC charging specifications, connector types, usable battery capacity and part-specific facts for the 3D cards.
5. Obtain authorized 3D GLB assets and mesh/hotspot metadata, then review image use rights before serving the archived photos.
6. Expand product scope deliberately if VF 2, VF MPV 7 or Green service vehicles are intended to be recommended.

## Validation

The generated catalog passed Pydantic schema validation and a dry-run and real local loader run. The full test suite passes (67 tests). Two graph tests that expected the earlier `analysis`/query-echo contract were updated to assert the current clarification and grounded comparison behavior.
