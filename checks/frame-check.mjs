// Known-answer checks for index.html: an idle frame costs nothing, and the bezel stays clean.
//
// The cover glass is transmissive, and r170 answers that with a transmission pass that sizes a render
// target to the whole viewport with samples 4 and generateMipmaps, redraws every opaque object into it
// and regenerates its mipmaps -- every frame, with no setting to ask for less. So a frame identical to
// the last one is the most expensive idle work on the page, and under prefers-reduced-motion the phone
// is held still, which made every frame identical.
//
//  1. r170 really does build that target the way the reasoning above assumes.
//  2. The page only calls renderer.render when something has changed, and every path that changes the
//     picture invalidates. A missing invalidate is the dangerous half of this: the page would simply
//     stop updating for someone with reduced motion on.
//  3. The bake shader writes a flat normal in its outermost texel ring. The cover glass spans the whole
//     phone front but takes its UVs from the display, so over the bezel the UV leaves 0..1 and the
//     default ClampToEdge repeats the edge texels; a crack that reached the display edge was dragged
//     across the aluminium as a straight band.
//
// Usage, from checks/: node frame-check.mjs [../index.html] [--control] [--control-bezel]
// --control renders unconditionally, as the page used to, and must fail.
// --control-bezel drops the flat-normal border and must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../index.html', import.meta.url);
let src = readFileSync(page, 'utf8');
if (process.argv.includes('--control')) {
  src = src.replace(/  if \(needsRender\) \{\n    renderer\.render\(scene, camera\);\n    needsRender = false;\n  \}/, '  renderer.render(scene, camera);');
}
if (process.argv.includes('--control-bezel')) {
  src = src.replace(/  if \(any\(lessThan\(vUv, uTexel\)\)[\s\S]*?\n  \}\n/, '');
}
const three = readFileSync(new URL('./vendor/three.module.js', import.meta.url), 'utf8');

// 1. The r170 behaviour that makes an idle frame expensive.
assert.ok(
  /transmissionRenderTarget\[ camera\.id \] = new WebGLRenderTarget\( 1, 1, \{[\s\S]*?samples: 4,/.test(three),
  "r170's transmission target no longer asks for samples 4; re-derive why an idle frame is costly",
);
assert.ok(
  three.includes('transmissionRenderTarget.setSize( activeViewport.z, activeViewport.w );'),
  "r170 no longer sizes the transmission target to the whole viewport; re-derive the pixel-ratio cap",
);
assert.ok(
  three.includes('textures.updateRenderTargetMipmap( transmissionRenderTarget );'),
  "r170 no longer regenerates the transmission target's mipmaps each frame",
);
console.log('r170 ok: the transmission target is viewport-sized, samples 4, mipmaps regenerated every frame');

// 2. Rendering is on demand, and everything that changes the picture says so.
assert.ok(/let needsRender = true;/.test(src), 'needsRender is gone, so every frame renders');
assert.ok(/const invalidate = \(\) => \{ needsRender = true; \};/.test(src), 'invalidate is gone');
const renderCalls = [...src.matchAll(/renderer\.render\(scene, camera\)/g)].length;
assert.equal(renderCalls, 1, `expected exactly one renderer.render(scene, camera), found ${renderCalls}`);
assert.ok(
  /if \(needsRender\) \{\n\s*renderer\.render\(scene, camera\);\n\s*needsRender = false;\n\s*\}/.test(src),
  'the scene renders unconditionally, so an idle reduced-motion page keeps paying for the transmission pass',
);
assert.ok(/if \(!still\) invalidate\(\);/.test(src), 'the sway no longer invalidates, so the phone would freeze mid-turn');

// Every path that changes what is on screen must invalidate. Each entry is a thing the page does and
// the place that has to mark the frame dirty; a new one of these without an invalidate is a freeze.
const paths = [
  ['a new crack', /bakeNormals\(\);\n\s*hint\.classList\.add\('gone'\);\n\s*invalidate\(\);/],
  ['clearing the cracks', /function redrawGlass\(\)[\s\S]*?invalidate\(\);\n\}/],
  ['a resize', /function resize\(\)[\s\S]*?invalidate\(\);/],
  ['the home screen redraw', /state\.dirty = false;\n\s*invalidate\(\);/],
  ['the room arriving', /invalidate\(\);\s*\/\/ the room is the only light/],
  ['a settings slider', /onChange\(v\);\n\s*invalidate\(\);/],
  ['reduced motion being toggled', /reduceMotion\.addEventListener\('change', invalidate\);/],
];
for (const [what, re] of paths) assert.ok(re.test(src), `${what} does not invalidate, so the picture would not update`);
console.log(`render ok: one render call, guarded by needsRender, and all ${paths.length} picture-changing paths invalidate`);

// 3. The flat-normal border that keeps the clamped normal map off the bezel.
assert.ok(
  /if \(any\(lessThan\(vUv, uTexel\)\) \|\| any\(greaterThan\(vUv, vec2\(1\.0\) - uTexel\)\)\) \{\s*gl_FragColor = vec4\(0\.5, 0\.5, 1\.0, 1\.0\);/.test(src),
  'the bake shader has no flat-normal border, so ClampToEdge smears the display edge across the bezel',
);
// The premise: the cover glass really is bigger than the display it takes UVs from.
const face = src.match(/const faceGeo = new THREE\.ShapeGeometry\(roundedRect\(PW - ([\d.]+), PH - ([\d.]+)/);
assert.ok(face, 'faceGeo not found; the bezel reasoning depends on its size');
assert.ok(/uv\.setXY\(i, p\.getX\(i\) \/ DW \+ 0\.5, p\.getY\(i\) \/ DH \+ 0\.5\)/.test(src), 'the cover glass UVs no longer come from DW/DH; re-check the bezel');
const bezel = Number(src.match(/BEZEL = ([\d.]+)/)[1]);
assert.ok(bezel > 0, 'with no bezel the cover glass would not sample outside the display');
console.log(`bezel ok: the glass is PW x PH with display UVs and a ${bezel} bezel, so it samples outside 0..1 -- and the border texel is a flat normal`);

console.log('crackedscreen frame-check: all passed');
