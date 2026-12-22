# VF 3 exterior showroom — 2026-10-09

## Result and boundary

The VF 3 Vehicle Detail section now uses an exterior image sequence instead of
the previously rejected community GLB. Six colours have 36 distinct angles each.
Dragging and arrow keys rotate horizontally, colour changes preserve the angle,
and the viewer includes zoom, reset and an expanded view. This is an image-based
360-degree exterior, not a mesh with arbitrary elevation or AR geometry.

The interior tab still displays the existing reference cabin photograph and
explicitly says it is not a 360-degree view. The complete exterior + interior
Mercedes-like outcome is **not achieved**. No panorama was fabricated from this
single photograph. No claim of OEM/production trim fidelity is made.

## Asset provenance

Source: https://www.vinfastthinhvuong.vn/vinfast-vf-3

The page's `VF_ROTATE_ALBUMS` contains seven colour albums. Six contain a cover
image followed by 36 angles. The cover image differs in composition and wheels,
so it is excluded. The yellow album has fewer angles and is excluded rather than
patched with a duplicate. Each retained PNG, original URL and SHA-256 is recorded
in `frontend/public/data/showroom/vf3.spin.json`.

216 PNGs, 20,542,335 bytes total. Each has a 16:9 ratio; most are 1024×576.
The current rendering canvas is 1024×576. Only the selected colour is decoded,
with four concurrent image requests. Failed/missing target angles use the nearest
decoded angle; retry is exposed. Initial failure preserves a poster.

These are publicly accessible dealer images, **not a verified redistribution
licence**. This is a local evaluation build. Production publication requires
permission or replacement media with an appropriate licence. The reference shows
steel wheels and is not guaranteed to match every current trim.

## Evidence

- `node --test tests/*.test.mjs`: 82 passed before the final asset-integrity test;
  the three focused spin tests also passed after that test was added.
- Production build passed; existing large-main-chunk warning remains.
- Browser on the real Vehicle Detail page: all 36 angles loaded; keyboard wrap
  350° → 0°; red colour preserved 0°; reset returned to 260°; zoom changed scale;
  pointer drag moved 260° → 340°.
- Expanded desktop and 390×844 viewport visually inspected. Evidence screenshots
  are in this directory. A viewport simulation is not a physical mobile benchmark.
- Interior tab visually confirmed to show the explicit non-360 label.
- Impeccable detector returned no findings for the two new UI files.

## Review without Docker

`node frontend/scripts/build-vf3-preview.mjs` builds `outputs/vf3-showroom.html`
from the same React component, with all images and runtime embedded. It needs no
API, database, external image service, or backend to operate. The generated file
is about 28 MB. Open it in a desktop browser manually.

The embedded build completed successfully. Automated file:// execution was not
verified because the connected browser disallows that protocol; this restriction
was not bypassed. The same component was verified over the local application.

## Interior sourcing still unresolved

- Reviewed dealer pages, VinFast Vietnam/Indonesia pages, and public 360 listings:
  no reusable, verified VF 3 interior panorama obtained.
- Leo Tran's Sketchfab model explicitly has no interior and is not downloadable.
- Ardhi3D listings explicitly have no interior.
- CGTrader's $50 `vietnam-vinfast-vf3` claims an interior, but the seller's visible
  model is a low-detail modified vehicle with roof rack/bull bar and opaque glass;
  not approved or purchased.
- No Higgsfield credits spent. An image generator is not evidence of an accurate
  cabin or a consistent 360-degree reconstruction.

Completion needs a verified VF 3 cabin panorama with usage rights, or a licensed
interior mesh suitable for rendering close views. Human visual acceptance and
physical mobile validation remain open.
