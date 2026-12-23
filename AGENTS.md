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
- The display's 860 x 1864 canvases are minified up to about 2.9 texels per device pixel, so the three canvas textures the scene samples (`offT`, `lineT`, `dmgT`), `normalRT` and `homeRT` mipmap and are anisotropic. The two home-screen layers (`baseT`, `gridT`) are read only with `texelFetch` by the compositing pass, so they use `NearestFilter` with no mipmaps. Do not set `minFilter = LinearFilter` or `generateMipmaps = false` on them: `Texture` already defaults to `LinearMipmapLinearFilter` with mipmaps on, and the old overrides were the WebGL 1 non-power-of-two workaround, which r170 does not need. `WebGLRenderTarget` does not share those defaults, so `normalRT` sets them itself; r170 regenerates its mipmaps on every bake. `anisotropy` must be set on each, because `Texture.DEFAULT_ANISOTROPY` is 1.
- Neutral tone mapping at `EXPOSURE` 4; the display is drawn at 1 / `EXPOSURE` so the home screen keeps its true colours.
- `prefers-reduced-motion` makes page changes jump instead of slide and holds the phone still.
- The scene is rendered only when the picture has changed — `renderer.render` is called once, guarded by `needsRender`. The cover glass is transmissive, so r170 sizes a transmission target to the whole viewport with `samples: 4` and `generateMipmaps`, redraws every opaque object into it and regenerates its mipmaps, every frame; with the phone held still that was an identical frame for that price. **Anything new that changes what is on screen must call `invalidate()`**, or the page will simply stop updating under reduced motion. `frame-check.mjs` lists the seven paths that must do so.
- The pixel ratio is capped lower on a small screen (1.75 under 540 CSS px, else 2), because the transmission target follows the drawing buffer and costs the square of it. `texture-check.mjs` reads that cap out of `resize()`; keep it recognisable.
- The bake shader writes a flat normal (0.5, 0.5, 1.0) in its outermost texel ring. `faceGeo` is the whole phone front but the cover glass takes its UVs from the display, so over the bezel the UV leaves 0..1 and the default `ClampToEdge` repeats the edge texels — a crack reaching the display edge was dragged across the aluminium as a straight band.
- A swipe uploads no canvas per frame. The home screen is two layers: `drawBase` (backdrop, page dots, dock) and `drawGrid` (both icon pages on one strip, one screen width apart). `updateHome` composites them into `homeRT` with `homeMat`, moving only `uShift`; the base layer is uploaded when the minute or the active page changes, both when the fonts arrive. The blend is done on premultiplied sRGB values, as the canvas did, and written out linear into the sRGB target. The backdrop is still cached on its own canvas. The icon rows end above the page dots and the dock, which is what lets those live under the strip.
- When WebGL is unavailable, the page shows the `#nogl` message instead of a blank screen.
- The owner approved the look on 2026-11-11. Change it only when asked, one part at a time. The 2026-12-23 change to how the home screen is drawn has not been seen in a browser, and approval of the changed page is pending.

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
node texture-check.mjs ../index.html                # exit 0: the display is minified ~2.9x; the sampled canvas textures, normalRT and homeRT mipmap and are anisotropic
node texture-check.mjs ../index.html --control      # exit 1: the old LinearFilter / generateMipmaps false overrides put back
node texture-check.mjs ../index.html --control-rt   # exit 1: normalRT back to its old options, so it inherits WebGLRenderTarget's LinearFilter
node frame-check.mjs                                # exit 0: one guarded render call, all seven invalidation paths present, flat-normal border on the bake
node frame-check.mjs --control                      # exit 1: renders every frame, so an idle reduced-motion page keeps paying for the transmission pass
node frame-check.mjs --control-bezel                # exit 1: no flat-normal border, so the display edge smears across the bezel
node upload-check.mjs ../index.html                 # exit 0: a whole swipe uploads the base layer once and the icon strip never
node upload-check.mjs ../index.html --control       # exit 1: the strip uploaded on every call
```

Run the crack check when `crackImpact` or `classifyGesture` changes, the phone check when the phone sizes, the camera distance, the cover-glass UVs or the tap mapping change, the texture check when `texOf`, `normalRT`, `homeRT` or the camera fit changes, the upload check when `updateHome`, the frame loop or the fonts handler changes, and the HDR check when the texture changes.

`texture-check.mjs` derives the minification from the page's own `const d = Math.max(...)` and `phonePx = (DW ...)` lines, so keep both recognisable, and bounds the result at both ends: a figure that is too large means it is reading the wrong lines, not that the page is worse.

A shader or WebGL error does not show up in these checks. It only appears in the browser console, so serve the folder (`python3 -m http.server -b 127.0.0.1`) and ask the owner to confirm the render. The bind address is not optional: `http.server` listens on every interface by default and serves dot-directories, so without it anyone on the same network can read the whole repository folder, generated local state and caches included. Do not use browser automation, screenshots, recordings or traces unless the project owner explicitly authorizes that exact action in the current request.

## Repository safety

- Use `SUDARSHANCHAUDHARI <sunny.sudarshan@gmail.com>` for Git operations.
- Stage files explicitly; do not use `git add .`.
- Never commit `.env*`, credentials, private keys, host-local state, or generated caches.
- This repository is **public**: the project owner approved public visibility on 2026-12-04. Everything committed here is world-readable, so never add anything that should not be.
- Do not add GitHub Actions workflows.

## Open code-review findings (2026-11-12)

Found by reading the code on 2026-11-12. An item marked fixed has been confirmed in the code and, where stated, by a check in `checks/`. No check rasterises anything, so how the page looks still has to be confirmed on screen. "Verified" means checked in the code and r170 source; the rest are reviewer findings or suspicions.

- ~~Flicker, medium (verified): canvas textures use `LinearFilter` with `generateMipmaps = false`, so sub-pixel crack lines and screen text shimmer as the phone sways. Fix: mipmaps on canvas textures and `normalRT`.~~ **Fixed 2026-12-04, still to be confirmed on screen.** Quantified first from the page's own camera fit: up to 2.87 display texels per device pixel, so each screen pixel covered about eight texels and one bilinear tap was picked out of them. The two overrides are gone — `Texture` already defaults to `LinearMipmapLinearFilter` with `generateMipmaps` true, and they were the WebGL 1 non-power-of-two workaround, which r170 does not need — and `normalRT` asks for both explicitly, because `WebGLRenderTarget` forces them off. All five textures also get `anisotropy`, which `Texture.DEFAULT_ANISOTROPY` leaves at 1. Covered by `checks/texture-check.mjs`, with `--control` and `--control-rt`. Whether the shimmer is gone **on screen** is not settled: no check here rasterises anything.
- ~~Medium: full-res MSAA transmission pass every frame is heavy on phone GPUs; still renders every frame under reduced motion.~~ **Fixed 2026-12-04.** Confirmed in r170: the transmission target is `new WebGLRenderTarget(1, 1, { ... samples: 4, generateMipmaps: true ... })`, resized to the full viewport every frame, with its mipmaps regenerated — none of it configurable from the material. So the page stopped drawing frames nobody can distinguish: one `renderer.render` guarded by `needsRender`, with seven invalidation paths. The pixel ratio is also capped at 1.75 below 540 CSS px, which cuts that target's pixels by about a third on a phone. Covered by `checks/frame-check.mjs`, with `--control`.
- ~~Low: cracks reaching the display edge smear across the bezel (clamp-to-edge); `homeT` re-uploads 860x1864 every swipe frame.~~ **Bezel fixed 2026-12-04** — the bake shader writes a flat normal in its outermost texel ring, so `ClampToEdge` has nothing to smear; the cracks stop 1/860 of the display short of the edge. `--control-bezel` reproduces it. **Upload fixed 2026-12-23, not yet seen in a browser.** The full 860 × 1864 canvas was repainted and uploaded with its mipmaps on every frame of a drag and of the ease after it (69 uploads for a swipe in the simulation), and also on the minute and when the fonts arrived. The wallpaper side and the icon pages are now two textures composited on the GPU into `homeRT`, so the same swipe uploads the base layer once and the strip not at all. The GPU still draws one full-screen pass and regenerates `homeRT`'s mipmaps on each frame that moves. It costs about 14 MB more texture memory (a 1720 × 1040 strip and a second screen-sized layer). Covered by `checks/upload-check.mjs`, with `--control`. Also fixed on the way: the fonts arriving did not clear the backdrop's cache key, so the clock kept the fallback font until the next minute.
- ~~Low: `RGBELoader().load` has no onError, so a failed HDR shows no message and the blob URL is never revoked.~~ **Fixed 2026-12-04.** `load` has an onError that revokes the blob URL and logs; the surrounding `fetch().catch` cannot see a loader failure.
