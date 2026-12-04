# ThreeJSCrackedScreen Repository Instructions

## Scope

ThreeJSCrackedScreen is a single static page, `index.html`, plus the room's HDR (as base64 text) in `textures/`, with no build step. Node checks live in `checks/`. Its runtime is three.js r170 (ES modules from jsDelivr through an import map, pinned to an exact version) and Google Fonts. Do not add a framework, bundler, backend or analytics unless the project owner explicitly asks. The home screen is generic: no real brand names, logos or app icons.

## Behavior contracts

- The glass pieces of one crack tile the area inside its outer ring exactly, no piece crosses itself, and pieces are built from the same jagged lines that are drawn as cracks.
- The outermost ring's pieces never shift, so the picture never jumps without a crack line.
- A short touch that barely moves is a tap (crack); a long sideways drag is a swipe (change page).
- Each crack keeps its seed; a resize redraws the same cracks.
- LCD damage sits under the glass and shifts with the pieces.
- The settings button opens and closes the panel with correct `aria-expanded`.
- A tap on the display, through the cover glass at any sway, lands on the display canvas point it was aimed at; the whole phone stays in view on tall, square and wide windows; the cover glass's UVs line up with the display's, so the baked crack normal map sits exactly over the picture.
- The room loads from `textures/kiara_interior_1k.hdr.b64.txt` by relative path; keep it next to `index.html`. It is the Poly Haven 1k `.hdr` as base64 text: the page fetches it, decodes it to a blob and loads it with `RGBELoader` as `scene.environment` and `scene.background` (equirectangular, turned by `ENV_YAW`). It must decode byte for byte to Poly Haven's `kiara_interior_1k.hdr`. It is the only light; do not bring back `RoomEnvironment`.
- The display's 860 x 1864 canvases are minified up to about 2.9 texels per device pixel, so all four canvas textures and `normalRT` mipmap and are anisotropic. Do not set `minFilter = LinearFilter` or `generateMipmaps = false` on them: `Texture` already defaults to `LinearMipmapLinearFilter` with mipmaps on, and the old overrides were the WebGL 1 non-power-of-two workaround, which r170 does not need. `WebGLRenderTarget` does not share those defaults, so `normalRT` sets them itself; r170 regenerates its mipmaps on every bake. `anisotropy` must be set on each, because `Texture.DEFAULT_ANISOTROPY` is 1.
- Neutral tone mapping at `EXPOSURE` 4; the display is drawn at 1 / `EXPOSURE` so the home screen keeps its true colours.
- `prefers-reduced-motion` makes page changes jump instead of slide and holds the phone still.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- The owner approved the current look on 2026-11-11. Change it only when asked, one part at a time.

## Verification

Syntax-check the module script before committing:

```sh
awk '/<script type="module">/{f=1;next}/<\/script>/{f=0}f' index.html > /tmp/crackedscreen-check.mjs && node --check /tmp/crackedscreen-check.mjs
```

The Node checks in `checks/` cut the page's own functions out of `index.html` and run them, the phone check against real three.js r170. Run everything below from `checks/`. First fetch the vendor files into `checks/vendor/` (ignored by Git):

```sh
curl --create-dirs -fsSLo vendor/three.module.js https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js
curl -fsSL https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/RGBELoader.js | sed "s#from 'three'#from './three.module.js'#" > vendor/RGBELoader.js
curl --create-dirs -fsSLo vendor/kiara_interior_1k.hdr https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kiara_interior_1k.hdr
```

Then run each check and its control:

```sh
node crack-check.mjs ../index.html               # exit 0: pieces tile the outer ring, none crosses itself, outer ring never shifted; tap and swipe cases
node crack-check.mjs ../index.html --control     # exit 1: straight ring arcs inside the pieces
node phone-check.mjs ../index.html               # exit 0: taps land on the point aimed at, phone stays in view, glass UVs match the display
node phone-check.mjs ../index.html --control     # exit 1: tap mapped without flipping v
node hdr-check.mjs ../textures/kiara_interior_1k.hdr.b64.txt vendor/kiara_interior_1k.hdr   # exit 0: byte-identical decode
node texture-check.mjs ../index.html                # exit 0: the display is minified ~2.9x, and all four canvas textures plus normalRT mipmap and are anisotropic
node texture-check.mjs ../index.html --control      # exit 1: the old LinearFilter / generateMipmaps false overrides put back
node texture-check.mjs ../index.html --control-rt   # exit 1: normalRT back to its old options, so it inherits WebGLRenderTarget's LinearFilter
```

Run the crack check when `crackImpact` or `classifyGesture` changes, the phone check when the phone sizes, the camera distance, the cover-glass UVs or the tap mapping change, the texture check when `texOf`, `normalRT` or the camera fit changes, and the HDR check when the texture changes.

`texture-check.mjs` derives the minification from the page's own `const d = Math.max(...)` and `phonePx = (DW ...)` lines, so keep both recognisable, and bounds the result at both ends: a figure that is too large means it is reading the wrong lines, not that the page is worse.

A shader or WebGL error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server`) and ask the owner to confirm the render. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12; nothing has been fixed. Parked until the owner finishes his manual test. Fix only what he confirms on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions not yet seen in a browser.

- ~~Flicker, medium (verified): canvas textures use `LinearFilter` with `generateMipmaps = false`, so sub-pixel crack lines and screen text shimmer as the phone sways. Fix: mipmaps on canvas textures and `normalRT`.~~ **Fixed 2026-12-04, still to be confirmed on screen.** Quantified first from the page's own camera fit: up to 2.87 display texels per device pixel, so each screen pixel covered about eight texels and one bilinear tap was picked out of them. The two overrides are gone — `Texture` already defaults to `LinearMipmapLinearFilter` with `generateMipmaps` true, and they were the WebGL 1 non-power-of-two workaround, which r170 does not need — and `normalRT` asks for both explicitly, because `WebGLRenderTarget` forces them off. All five textures also get `anisotropy`, which `Texture.DEFAULT_ANISOTROPY` leaves at 1. Covered by `checks/texture-check.mjs`, with `--control` and `--control-rt`. Whether the shimmer is gone **on screen** is not settled: no check here rasterises anything.
- Medium: full-res MSAA transmission pass every frame is heavy on phone GPUs; still renders every frame under reduced motion.
- Low: cracks reaching the display edge smear across the bezel (clamp-to-edge); `homeT` re-uploads 860x1864 every swipe frame.
- Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.
