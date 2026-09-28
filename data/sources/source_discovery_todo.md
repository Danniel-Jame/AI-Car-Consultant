# Source Discovery TODO — VinFast Data Pipeline

## Status: PARTIAL — reviewed official extracts added 2026-09-27

Official FAQ/product pages and September 2026 price/charging PDFs were reviewed
through web extraction and recorded with section locators in `data/raw/vinfast`.
The original HTML/PDF files are still not archived. The current scoped catalog
has 7 models and 13 variants; VF 2 and VF MPV 7 appear in the official policy
but are outside this catalog. See `data/quality/dataset_readiness.json` for the
current field-level gaps. The older checklist below is historical context and
must not be treated as the current audit result.

### Problem
VinFast websites (`vinfastauto.com`, `shop.vinfastauto.com`) return **HTTP 403** for direct programmatic access (both `read_url_content` and standard HTTP clients).

The websites appear to use bot protection / Cloudflare / WAF that blocks automated requests.

### What Was Discovered (via Web Search)
All key specifications, pricing, warranty, and charging data were discovered through web search results that reference official VinFast sources. The data has been cross-referenced across multiple sources for consistency.

### What Needs Manual Verification

#### Per Vehicle (Priority 0 — Official Sources)
For each vehicle (VF3, VF5, VF6, VF7, VF8, VF8 All New, VF9):

- [ ] **Product page** — Open in browser, verify specs match extracted data
- [ ] **Specification page** — Full detailed spec table
- [ ] **Brochure PDF** — Download and extract structured data
- [ ] **FAQ page** — Extract Q&A pairs for RAG
- [ ] **Owner's manual** — Check if publicly accessible
- [ ] **Warranty page** — Verify warranty terms per model
- [ ] **Charging info** — Verify AC/DC charging specs
- [ ] **Pricing page** — Current promotional vs list prices
- [ ] **Configuration page** — Color options, variants, packages
- [ ] **Gallery/Images** — High-res official images for each view

#### General Sources
- [ ] `https://vinfastauto.com/vn_vi/chinh-sach-bao-hanh` — Warranty policy
- [ ] `https://vinfastauto.com/vn_vi/chinh-sach-sac` — Charging policy
- [ ] `https://vinfastauto.com/vn_vi/so-sanh-xe` — Official comparison tool
- [ ] `https://vinfastauto.com/vn_vi/he-thong-tram-sac` — Charging station network
- [ ] `https://vinfastauto.com/vn_vi/chinh-sach-ban-hang` — Sales policy

### Recommended Approach for Production
1. **Browser-based crawling** (Playwright) for JavaScript-rendered pages
2. **Manual one-time extraction** for pages that resist automation
3. **PDF direct download** for brochures (CDN URLs may work)
4. **Regular verification schedule** (weekly for prices, monthly for specs)

### Brochure PDF URLs (May Be Directly Accessible)
```
VF8: https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dw4642b15e/Document/VF8_Brochure_T04.pdf
VF9: https://shop.vinfastauto.com/on/demandware.static/-/Sites-app_vinfast_vn-Library/default/dwd7a5ae21/raisinghands/documents/VF9_Brochure_VN.pdf
```

### Data Extracted from Web Search (Used as Baseline)
Despite HTTP 403 blocks, we successfully extracted comprehensive data for all 7 vehicles through web search results that cite official VinFast sources. This data is stored in `data/processed/` and marked with appropriate `verification_status`.
