// Known-answer check for index.html: a swipe uploads no full screen per frame.
//
// The home screen used to be one 860 x 1864 canvas, repainted and re-uploaded (with mipmaps) on every
// frame of a drag and of the ease after it. It is now two layers composited on the GPU: the base layer
// (backdrop, page dots, dock) and a two-page icon strip. A swipe only moves a shader uniform.
//
// The page's own updateHome is run here with counting stubs for the two textures and the renderer:
//  1. the first call uploads both layers once and composes;
//  2. a drag to 0.8 and the ease to 1 composes on every frame that moves a texel, uploads the base layer
//     exactly once (the page dots flip at half way) and never uploads the strip;
//  3. a frame that does not move a whole texel does nothing at all;
//  4. a new minute uploads the base layer only; fonts arriving upload both.
//
// Usage, from checks/: node upload-check.mjs [../index.html] [--control]
// --control uploads the strip on every call, as the single canvas did, and must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
const src = readFileSync(page, 'utf8');
let code = src.match(/let gridStale = true[\s\S]*?\n\}\n/)?.[0];
assert.ok(code, 'updateHome was not found in the page');
if (process.argv.includes('--control')) {
  code = code.replace('function updateHome(now) {', 'function updateHome(now) {\n  gridT.needsUpdate = true;');
}
assert.ok(!/homeT\b/.test(src), 'the old full-screen canvas texture is back');
assert.ok(/updateHome\(date\);\n\s*state\.dirty = false;/.test(src), 'the frame loop no longer calls updateHome');
assert.ok(/document\.fonts\.ready\.then\(\(\) => \{[^}]*gridStale = true;[^}]*state\.dirty = true;/.test(src), 'fonts arriving no longer redraws the layers');

const uploads = { base: 0, grid: 0, compose: 0 };
const tex = (name) => ({ set needsUpdate(v) { if (v) uploads[name]++; } });
const state = { slide: 0 };
const stubs = {
  state, W: 860, H: 1864, S: 2, gridC: {}, baseX: {}, baseT: tex('base'), gridT: tex('grid'),
  drawGrid() {}, drawBase() {}, homeLayout: () => ({ top: 440, rows: 5, cellH: 208 }),
  homeMat: { uniforms: { uShift: { value: 0 }, uGridY: { value: 0 } } }, homeRT: {}, homeScene: {}, bakeCam: {},
  renderer: { setRenderTarget() {}, render() { uploads.compose++; } },
};
const { updateHome, fonts } = new Function(...Object.keys(stubs),
  `${code}\nreturn { updateHome, fonts: () => { baseKey = ''; gridStale = true; } };`)(...Object.values(stubs));
const at = (slide, date) => { state.slide = slide; updateHome(date); };
const delta = (fn) => { const b = { ...uploads }; fn(); return Object.fromEntries(Object.keys(b).map((k) => [k, uploads[k] - b[k]])); };
const t0 = new Date(2026, 0, 1, 10, 0), t1 = new Date(2026, 0, 1, 10, 1);

assert.deepEqual(delta(() => at(0, t0)), { base: 1, grid: 1, compose: 1 }, 'first frame');

const slides = [];
for (let i = 1; i <= 30; i++) slides.push((0.8 * i) / 30);                                   // the drag
for (let v = 0.8; Math.abs(v - 1) > 1e-4;) slides.push((v += (1 - v) * (1 - Math.exp(-12 / 60))));   // the ease, 60 fps
const swipe = delta(() => slides.forEach((v) => at(v, t0)));
assert.equal(swipe.grid, 0, `the icon strip was uploaded ${swipe.grid} times during one swipe`);
assert.equal(swipe.base, 1, `the base layer was uploaded ${swipe.base} times during one swipe, expected once`);
const moved = new Set(slides.map((v) => Math.round(v * 860))).size;
assert.equal(swipe.compose, moved, 'every frame that moves a texel composes once');
console.log(`swipe ok: ${slides.length} frames, ${swipe.compose} compositing draws, ${swipe.base} base upload, ${swipe.grid} strip uploads (the old page uploaded ${slides.length} full screens)`);

assert.deepEqual(delta(() => at(state.slide, t0)), { base: 0, grid: 0, compose: 0 }, 'an unchanged frame');
assert.deepEqual(delta(() => at(state.slide, t1)), { base: 1, grid: 0, compose: 1 }, 'a new minute');
assert.deepEqual(delta(() => { fonts(); at(state.slide, t1); }), { base: 1, grid: 1, compose: 1 }, 'fonts arriving');
console.log('crackedscreen upload-check: all passed');
