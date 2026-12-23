# ThreeJSCrackedScreen

**Live demo:** https://crackedscreen-three.sudarshantechlabs.com

![License: MIT](https://img.shields.io/badge/license-MIT-green) ![three.js r170](https://img.shields.io/badge/three.js-r170-black) ![WebGL](https://img.shields.io/badge/platform-WebGL-blue)

> A phone home screen that works until you tap it: every tap adds a spiderweb crack that shifts and bends the picture, with ink blots and dead pixel lines underneath, rendered live with three.js.

ThreeJSCrackedScreen is a single-page WebGL piece. A real 3D phone stands in a photographed living room. Its display shows a home screen with a live clock, app icons and a dock, and you can swipe between its pages. Each tap cracks the glass from that point; the cracks build up, the pieces of glass sit slightly askew, and the display under them starts to fail. It is for anyone who has ever dropped a phone.

## Screenshots

![ThreeJSCrackedScreen screenshot 1](screenshots/screenshot-1.jpg)
![ThreeJSCrackedScreen screenshot 2](screenshots/screenshot-2.jpg)
![ThreeJSCrackedScreen screenshot 3](screenshots/screenshot-3.jpg)
![ThreeJSCrackedScreen screenshot 4](screenshots/screenshot-4.jpg)
![ThreeJSCrackedScreen screenshot 5](screenshots/screenshot-5.jpg)

## Overview

The home screen is drawn on two 2D canvases, one for what stays put and one for the two pages of icons, which the GPU composites so a swipe does not upload a canvas on every frame. Three more canvases hold the damage: how far each piece of glass shifts the picture, the crack lines, and the LCD damage. The phone's display shows the home screen with the ink blots and dead lines in it. The pieces and the crack lines are baked into a normal map for the cover glass, and three.js transmission refracts the display through it, so the picture shifts from piece to piece and bends at each crack. A 360° HDR photo of the room lights the phone and shows in its glass. There is no model file, no npm install and no build step.

## Features

- A real 3D phone in a photographed living room at sunset: a bevelled aluminium band, a frosted glass back, a black border and a cover glass over the display. It turns slowly, a few degrees each way, so the room slides across the glass.
- A working home screen on the phone's display: wallpaper, status bar, a big live clock and date, an app grid on two pages, page dots and a dock.
- Drag left or right to swipe between the pages; a tap anywhere cracks the glass there.
- Spiderweb cracks: jagged spokes, broken rings near the impact, a crushed white spot, and long cracks that wander and branch.
- Pieces of glass sit slightly askew, so the picture jumps from piece to piece and bends at every crack, with the colours split at steep tilts. The room's reflections in the glass break up along the cracks too.
- Under the glass: an ink-black LCD blot with a rainbow rim, and one or two coloured dead pixel lines per crack.
- A settings button opens: **Screen damage** (ink and lines, or glass only), **Bend**, **Spread** and **New screen**.
- Keyboard: Enter adds a crack, arrow keys change page.
- Reduced-motion support: with `prefers-reduced-motion`, page changes jump instead of sliding and the phone holds still.
- A plain message instead of a blank screen when WebGL is not available.

## Usage

Open the page through any static file server (the room HDR loads from the `textures/` folder):

```sh
git clone https://github.com/SUDARSHANCHAUDHARI/ThreeJSCrackedScreen.git
cd ThreeJSCrackedScreen
python3 -m http.server -b 127.0.0.1 8080
# open http://127.0.0.1:8080
```

Requirements: a current browser with WebGL and an internet connection. three.js and the fonts load from a CDN.

## How It Works

- **Cracks.** `crackImpact` lays jittered spokes out from the tap and joins them near it with partial jagged rings. The rings mark off pieces of glass, built from the same jagged lines as the cracks, so every jump in the picture sits on a crack line. Pieces nearer the tap shift more; the outermost ring's pieces do not shift at all. Spokes run on past the rings, wandering, sometimes with a branch.
- **Gestures.** `classifyGesture` treats a short touch that barely moves as a tap, and a long sideways drag as a swipe.
- **The home screen.** One canvas holds the wallpaper, status bar, clock, page dots and dock; a second holds both icon pages side by side. A shader lays the icon strip over the first into a mipmapped render target, shifted by the swipe, so the canvases are uploaded only when the minute, the active page or the fonts change.
- **Seeds.** Each crack keeps its random seed, so a resize redraws exactly the same cracks.
- **The phone.** A 7.2 × 14.9 × 0.8 cm body (`ExtrudeGeometry` with a bevel) with a 19.5:9 display under a cover glass. The display draws the home screen and the LCD damage as its own light, at 1 / exposure so it keeps its true colours after tone mapping.
- **Cracks in 3D.** Red and green of the pieces canvas give each piece's tilt, and a soft band around each crack is a groove. Both are baked on the GPU into a normal map whenever the glass changes. The cover glass is a `MeshPhysicalMaterial` with transmission and dispersion that refracts the display through that normal map, so the picture shifts from piece to piece, bends at the cracks and changes as the phone turns. The fracture lines themselves are a rough white layer lit by the room.
- **Light.** Poly Haven's "Kiara Interior" HDRI is the only light: it is the scene's environment and its blurred background, loaded with `RGBELoader` from base64 text (`textures/kiara_interior_1k.hdr.b64.txt`) decoded in the page into a blob. It is turned 45° so the window is behind the camera and the screen glass reflects it. Neutral tone mapping at exposure 4 matches Poly Haven's own JPG of the room.

## Tech Stack

- [three.js](https://threejs.org/) r170, loaded as ES modules from jsDelivr through an import map
- `MeshPhysicalMaterial` with transmission and dispersion, `ExtrudeGeometry`, `RGBELoader`, a `ShaderMaterial` display and a normal map baked into a `WebGLRenderTarget` from `CanvasTexture`s
- WebGL and GLSL, Canvas 2D for the home screen and the damage maps
- HTML and CSS, no framework and no build step
- Fonts: Inter and Inter Tight from Google Fonts; app icons are system emoji
- Room and light: [Kiara Interior](https://polyhaven.com/a/kiara_interior) HDRI from [Poly Haven](https://polyhaven.com/) (CC0), as a 1k `.hdr` (base64 text)
- Node checks: three.js r170 (MIT), fetched into `checks/vendor/` and not committed

## Deployment

Served by the shared **threejs-sites** Cloudflare Worker at
**https://crackedscreen-three.sudarshantechlabs.com**. A push to `main` does not deploy: after a change, redeploy from the `stl-edge` repo.

`_headers` adds the security headers. There is no `_redirects`: it is one page with no routes.

**Visit counter.** The `threejs-sites` Worker that serves the page also answers `/api/visits` (GET reads, POST adds one). The page counts one visit per browser per day and shows the total in the bottom-right corner. The count is stored in the shared D1 database `sudarshantechlabs-visits`, bound to the Worker as `DB`, in the row `crackedscreen`. On a local server the counter simply stays hidden. `functions/api/visits.js` is the older Cloudflare Pages version of the counter; it is kept in the repository but not deployed.

## License

MIT © 2026 Sudarshan Kishor Chaudhari (SudarshanTechLabs) — see [LICENSE](LICENSE). The room HDRI in `textures/` comes from Poly Haven under CC0. three.js is MIT licensed.

---

## About

I'm Sudarshan Kishor Chaudhari, a Senior Quality Engineer, Test Automation specialist, and AI systems builder based in Bangkok, Thailand.

I have 13+ years of experience in software quality engineering, working across SaaS, fintech, gaming, web, mobile, cloud, and digital signage platforms. My background combines hands-on test automation with QA leadership, test strategy, CI/CD, release quality, production investigation, and cross-platform validation.

Alongside my professional QA career, I run [SudarshanTechLabs](https://sudarshantechlabs.com/), my independent engineering and product lab where I design, build, test, and ship software across Android, web, AI, cybersecurity, developer tooling, and cross-platform applications.

### What I work on

- ⚙️ **Quality Engineering & Test Automation** — Playwright, Selenium, Cypress, Appium, API testing, automation frameworks, end-to-end testing, CI/CD, release gates, GitHub Actions, risk-based testing, and production validation
- 🤖 **AI Systems & Automation** — AI agents, multi-agent orchestration, MCP servers, AI-assisted QA, prompt tooling, developer workflows, automation systems, and Claude Code plugins
- 📱 **Mobile & Cross-Platform Applications** — Android applications built with Kotlin and Jetpack Compose, Google Play releases, automated build and publishing pipelines, and cross-platform development spanning iOS, web, Windows, and macOS
- 🌐 **Web Applications & Platforms** — Full-stack applications using Next.js, TypeScript, Firebase, Cloudflare, REST APIs, and modern web infrastructure
- 🛠️ **Developer Tooling & CLI Engineering** — Rust, Python, TypeScript, CLI utilities, multi-repository tooling, build automation, release tooling, and engineering productivity systems
- 🛡️ **Cybersecurity & Observability** — Threat detection, log analysis, security auditing, vulnerability assessment, monitoring, and security-focused developer tools
- 📺 **Digital Signage & Device Platforms** — Content validation, playback testing, device compatibility, production investigation, monitoring, and QA across diverse hardware and operating-system environments

My work sits at the intersection of quality engineering, automation, AI, and software development. I approach products with a QA mindset from the beginning: understanding failure modes, designing for testability, automating repetitive work, and building release confidence into the engineering process.

Through SudarshanTechLabs, I also build products and tools from idea to production, covering architecture, development, testing, CI/CD, release automation, monitoring, and ongoing maintenance.

🌐 [sudarshantechlabs.com](https://sudarshantechlabs.com/) · 💼 [LinkedIn](https://linkedin.com/in/sudarshan-chaudhari) · 🐙 [GitHub](https://github.com/SUDARSHANCHAUDHARI) · ✉️ [sunny.sudarshan@gmail.com](mailto:sunny.sudarshan@gmail.com)
