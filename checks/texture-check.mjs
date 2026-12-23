// Known-answer checks for the display textures in index.html, run against real three.js r170.
// Nothing here needs a GPU: these are texture settings and arithmetic.
//
//  1. How hard the display is actually minified, from the page's own camera fit and phonePx formula.
//     860 texels across land on a few hundred pixels, so a screen pixel covers several texels and
//     filtering without mipmaps has to pick one of them -- which is why a one-texel crack line or
//     glyph stem flickered as the phone swayed.
//  2. The canvas textures the scene samples mipmap and are anisotropic. three.js's Texture already
//     defaults to LinearMipmapLinearFilter with generateMipmaps true, so this mostly checks the page is
//     not turning those off again; anisotropy has to be asked for, because DEFAULT_ANISOTROPY is 1.
//     The two home-screen layers are exempt: only the compositing pass reads them, with texelFetch.
//  3. normalRT and homeRT the same. WebGLRenderTarget does not share Texture's defaults: it forces
//     generateMipmaps false and minFilter LinearFilter, so both must be set explicitly. homeRT must
//     also be sRGB, or the home screen is stored as 8-bit linear and the dark wallpaper bands.
// --control puts the old `minFilter = LinearFilter; generateMipmaps = false` back on the canvas
//     textures, which must fail check 2.
// --control-rt drops the render target's options back to the page's old ones, failing check 3.
//
// Like the other checks here, this runs slices of the page with `new Function`, so what is tested is
// the repository's own code and not a copy of it that can drift.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const CONTROL = process.argv.includes('--control');
const CONTROL_RT = process.argv.includes('--control-rt');
const pagePath = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
const src = readFileSync(pagePath, 'utf8');
const grab = (re, what) => { const m = src.match(re); assert.ok(m, `${what} not found in the page`); return m[0]; };

const MIPMAP_FILTERS = new Set([
  THREE.NearestMipmapNearestFilter, THREE.NearestMipmapLinearFilter,
  THREE.LinearMipmapNearestFilter, THREE.LinearMipmapLinearFilter,
]);

// 1. The minification, from the page's own numbers.
{
  const consts = [/const W = .*;/, /const DW = .*;/, /const PW = .*;/].map((re) => grab(re, re.source)).join('\n');
  const dLine = grab(/const d = Math\.max\(.*\);/, 'the camera distance');
  // Not /phonePx = .*;/ : that matches `let phonePx = 1;` higher up, which silently made the
  // display one pixel wide and the minification come out as 860 texels per pixel.
  const pxLine = grab(/phonePx = \(DW .*;/, 'the phonePx formula');
  const fov = Number(grab(/new THREE\.PerspectiveCamera\((\d+(?:\.\d+)?),/, 'the camera fov').match(/\((\d+(?:\.\d+)?),/)[1]);
  const run = new Function('THREE', 'fov', 'w', 'h', `
    ${consts}
    const camera = { fov, aspect: w / h };
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    ${dLine}
    let phonePx;
    ${pxLine}
    return { W, phonePx };`);
  /* The page's own pixel-ratio cap, read out of resize() rather than written here: it caps small
     screens lower than large ones, because the transmission pass is sized to the drawing buffer and
     costs the square of it. Hard-coding [1, 2] here meant the minification figure stopped matching
     the page the moment that cap changed. */
  const capM = src.match(/renderer\.setPixelRatio\(Math\.min\(dpr, Math\.min\(w, h\) < (\d+) \? ([\d.]+) : ([\d.]+)\)\);/);
  assert.ok(capM, "the pixel-ratio cap in resize() was not found; this check's minification figure needs it");
  const [, smallBelow, smallCap, bigCap] = capM.map(Number);
  const capFor = (w, h) => (Math.min(w, h) < smallBelow ? smallCap : bigCap);

  let worst = 0, worstAt = null;
  // A laptop, a tall phone and a wide desktop, at the pixel ratios real devices report.
  for (const [w, h] of [[1440, 900], [390, 844], [2560, 1440]]) {
    for (const deviceDpr of [1, 2, 3]) {
      const dpr = Math.min(deviceDpr, capFor(w, h));
      const { W, phonePx } = run(THREE, fov, w, h);
      const texelsPerPixel = W / (phonePx * dpr);
      if (texelsPerPixel > worst) { worst = texelsPerPixel; worstAt = `${w}x${h} at device dpr ${deviceDpr}, capped to ${dpr}`; }
    }
  }
  // Bounded both ways on purpose. Too small and the premise of this check is wrong. Too large and
  // the numbers were not really extracted from the page -- which is what happened when the regex
  // above picked up `let phonePx = 1;` and this read 860 texels per pixel.
  assert.ok(worst > 1.5, `the display is only minified ${worst.toFixed(2)}x, so this check's premise is wrong; re-derive it`);
  assert.ok(worst < 20, `minification came out at ${worst.toFixed(2)}x, which is not plausible for a phone on screen; the extraction above is picking up the wrong lines`);
  console.log(`minification ok: up to ${worst.toFixed(2)} display texels per device pixel (${worstAt}) - mipmaps and anisotropy are needed, not optional`);
}

// 2. The canvas textures.
{
  let code = grab(/const W = 860[\s\S]*?(?=const state = \{)/, 'the canvases section');
  if (CONTROL) {
    const old = code.replace(/const texOf = \(c\) => \{ const t = new THREE\.CanvasTexture\(c\);[^\n]*\};/,
      'const texOf = (c) => { const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };');
    assert.notEqual(old, code, 'control: the texOf line was not found in the page');
    code = old;
  }
  const document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({}) }) };
  const renderer = { capabilities: { getMaxAnisotropy: () => 16 } };
  const { offT, lineT, dmgT } = new Function('THREE', 'document', 'renderer',
    `${code}\nreturn { offT, lineT, dmgT };`)(THREE, document, renderer);
  for (const layer of ['tBase', 'tGrid']) {
    assert.ok(new RegExp(`texelFetch\\(${layer},`).test(src) && !new RegExp(`texture(2D)?\\(\\s*${layer}\\b`).test(src),
      `${layer} is filtered somewhere, so it now needs mipmaps like the others`);
  }

  for (const [name, t] of Object.entries({ offT, lineT, dmgT })) {
    assert.ok(MIPMAP_FILTERS.has(t.minFilter), `${name} has minFilter ${t.minFilter}, which does not mipmap: one bilinear tap per pixel out of ${'860x1864'}, so thin lines flicker`);
    assert.equal(t.generateMipmaps, true, `${name} has generateMipmaps off, so its mipmap minFilter has no mipmaps to read`);
    assert.ok(t.anisotropy > 1, `${name} has anisotropy ${t.anisotropy}; the phone is seen at an angle, where trilinear alone blurs the short axis as hard as the long one`);
  }
  console.log(`canvas textures ok: 3 textures, mipmapped (minFilter ${offT.minFilter}), anisotropy ${offT.anisotropy}`);
}

// 3. The baked normal map.
{
  let rtLine = grab(/const normalRT = new THREE\.WebGLRenderTarget\([\s\S]*?\}\);/, 'the normalRT construction');
  if (CONTROL_RT) {
    rtLine = 'const normalRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });';
  }
  const normalRT = new Function('THREE', 'W', 'H', 'MAX_ANISO', `${rtLine}\nreturn normalRT;`)(THREE, 860, 1864, 16);
  const t = normalRT.texture;
  assert.ok(MIPMAP_FILTERS.has(t.minFilter), `normalRT has minFilter ${t.minFilter}; WebGLRenderTarget forces LinearFilter unless asked otherwise, and this texture carries the crack grooves`);
  assert.equal(t.generateMipmaps, true, 'normalRT has generateMipmaps off; WebGLRenderTarget defaults it to false, so it must be set here');
  assert.ok(t.anisotropy > 1, `normalRT has anisotropy ${t.anisotropy}`);
  // r170 regenerates a render target's mipmaps at the end of every render into it, so bakeNormals
  // needs no extra call. If that ever stops being true, the mipmaps would go stale after a tap.
  assert.ok(/updateRenderTargetMipmap/.test(readFileSync(new URL('./vendor/three.module.js', import.meta.url), 'utf8')),
    'r170 no longer has updateRenderTargetMipmap; bakeNormals may need to regenerate mipmaps itself');
  console.log(`normalRT ok: mipmapped (minFilter ${t.minFilter}), anisotropy ${t.anisotropy}, regenerated by r170 on every bake`);
}

// 4. The composed home screen, which the display samples.
{
  const rtLine = grab(/const homeRT = new THREE\.WebGLRenderTarget\([\s\S]*?\}\);/, 'the homeRT construction');
  const t = new Function('THREE', 'W', 'H', 'MAX_ANISO', `${rtLine}\nreturn homeRT;`)(THREE, 860, 1864, 16).texture;
  assert.ok(MIPMAP_FILTERS.has(t.minFilter) && t.generateMipmaps === true && t.anisotropy > 1, 'homeRT must be mipmapped and anisotropic');
  assert.equal(t.colorSpace, THREE.SRGBColorSpace, 'homeRT must be sRGB');
  console.log(`homeRT ok: sRGB, mipmapped, anisotropy ${t.anisotropy}`);
}
