# ID Migration Guide

This guide defines the process for handling identifiers across the VinFast dataset.

## Canonical IDs
The primary identifier system uses semantic VinFast IDs (e.g., `vf6`, `vf7`, `vf8_all_new`). These are canonical and must be used for all new Agent and Database components.

## Legacy IDs
Previous legacy IDs (e.g., `model-x6`, `variant-x6-plus`) are preserved within `legacy_ids` arrays in the `vehicles.json` and `variants.json` normalized datasets. 
This allows backward compatibility through an ID resolver or compatibility adapter at the application layer without polluting the canonical data model.

## Demo IDs
Identifiers prefixed with `vehicle-x*` belong to the legacy Demo/Mock catalog ("Xe X"). These IDs are completely isolated into `data/legacy/demo_catalog/` and are strictly excluded from the canonical VinFast product facts. No Agent factual query should ever process these demo records.
