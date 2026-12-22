# Data Sources Documentation

## Official VinFast Sources

### Website Domains
- `vinfastauto.com` — Main product pages, FAQ, comparison, policies
- `shop.vinfastauto.com` — Shop/pricing pages, brochure PDFs

### Access Notes
Both domains return HTTP 403 for programmatic access. Use browser-based crawling or manual extraction.

### Sources Per Vehicle

| Vehicle | Product Page | Brochure | FAQ | Warranty | Charging |
|---|---|---|---|---|---|
| VF 3 | ✅ | ❌ | ❌ | ✅ (general) | ✅ (general) |
| VF 5 | ✅ | ❌ | ❌ | ✅ (general) | ✅ (general) |
| VF 6 | ✅ | ❌ | ✅ | ✅ (general) | ✅ (general) |
| VF 7 | ✅ | ❌ | ❌ | ✅ (general) | ✅ (general) |
| VF 8 | ✅ | ✅ (04/2025) | ❌ | ✅ (general) | ✅ (general) |
| VF 8 All New | ✅ | ❌ | ❌ | ✅ (general) | ✅ (general) |
| VF 9 | ✅ | ✅ (06/2025) | ❌ | ✅ (general) | ✅ (general) |

### Source Registry Files
- `data/sources/vinfast_vehicle_registry.json` — All vehicles with status
- `data/sources/vinfast_sources.yaml` — Detailed source URLs per vehicle
- `data/sources/source_discovery_todo.md` — What needs manual verification
