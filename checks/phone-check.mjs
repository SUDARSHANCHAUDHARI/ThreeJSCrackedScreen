// Known-answer checks for the 3D phone in index.html, run against real three.js r170. Cuts the page's own
// phone sizes, roundedRect, camera distance, cover-glass UV mapping and tap-to-canvas mapping out of the file.
//  1. A tap anywhere on the display, at the strongest sway, lands on the same display canvas point it was aimed
//     at (ray through the screen point, hit.uv mapped as the page maps it), on tall, square and wide windows.
//  2. The whole phone (all 8 corners of its box) stays inside the view at every sway extreme and window shape.
//  3. The cover glass's UVs line up with the display's: every glass vertex inside the display has the UV the
//     display has at that point, so the crack normal map sits exactly over the picture.
// --control maps the tap without flipping v (hit.uv.y instead of 1 - hit.uv.y), which must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from './vendor/three.module.js';

const src = readFileSync(process.argv[2], 'utf8');
const grab = (re, what) => { const m = src.match(re); assert.ok(m, `${what} not found in the page`); return m[0]; };
const consts = [/const W = .*;/, /const DW = .*;/, /const PW = .*;/, /const FRONT = .*;/].map((re) => grab(re, re.source)).join('\n');
const rounded = grab(/function roundedRect\([\s\S]*?\n}\n/, 'roundedRect');
const dLine = grab(/const d = Math\.max\(.*\);/, 'camera distance');
const uvLine = grab(/uv\.setXY\(i, .*\);/, 'cover glass UV mapping');
let tapMap = grab(/crackAt\(hit\.uv\.x, [^)]*\)/, 'tap mapping').replace(/^crackAt\(/, '[').replace(/\)$/, ']');
if (process.argv.includes('--control')) tapMap = tapMap.replace('1 - hit.uv.y', 'hit.uv.y');
const page = new Function('THREE', `${consts}\n${rounded}\nreturn {
  W, H, DW, DH, PW, PH, DEPTH, CORNER, FRONT, roundedRect,
  dist: (camera, t) => { ${dLine} return d; },
  remap: (p, uv, i) => { ${uvLine} },
  tap: (hit) => ${tapMap},
};`)(THREE);

const { DW, DH, PW, PH, DEPTH, CORNER, FRONT } = page;
const phone = new THREE.Group();
const display = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial());
display.position.z = FRONT + 0.001;
phone.add(display);
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
const raycaster = new THREE.Raycaster();
const sways = [[0.01, -0.19], [0.09, -0.19], [0.01, -0.05], [0.09, -0.05]];   // the extremes of the page's sway
let taps = 0;
for (const aspect of [0.46, 1, 1.78, 2.4]) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, 0, page.dist(camera, t));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  for (const [rx, ry] of sways) {
    phone.rotation.set(rx, ry, 0);
    phone.updateMatrixWorld(true);
    // 1. Taps on a grid over the display, edges included.
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const u = 0.02 + 0.96 * (i / 10), v = 0.02 + 0.96 * (j / 10);   // canvas coords, v down
      const world = display.localToWorld(new THREE.Vector3((u - 0.5) * DW, (0.5 - v) * DH, 0));
      const ndc = world.clone().project(camera);
      raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
      const hit = raycaster.intersectObject(display)[0];
      assert.ok(hit, `no hit at u ${u}, v ${v} (aspect ${aspect})`);
      const [cu, cv] = page.tap(hit);
      assert.ok(Math.abs(cu - u) < 1e-4 && Math.abs(cv - v) < 1e-4, `tap aimed at ${u.toFixed(3)},${v.toFixed(3)} landed at ${cu.toFixed(3)},${cv.toFixed(3)} (aspect ${aspect})`);
      taps++;
    }
    // 2. The phone's box stays in view.
    for (const x of [-PW / 2, PW / 2]) for (const y of [-PH / 2, PH / 2]) for (const z of [-DEPTH / 2, DEPTH / 2]) {
      const p = phone.localToWorld(new THREE.Vector3(x, y, z)).project(camera);
      assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1, `phone corner off screen: ${p.x.toFixed(3)}, ${p.y.toFixed(3)} (aspect ${aspect}, sway ${rx},${ry})`);
    }
  }
}
console.log(`taps ok: ${taps} taps over 4 window shapes and 4 sway extremes land on the canvas point aimed at; phone stays in view`);

// 3. Cover-glass UVs against the display's own UVs.
const glassGeo = new THREE.ShapeGeometry(page.roundedRect(PW - 0.006, PH - 0.006, CORNER - 0.003), 24);
const p = glassGeo.attributes.position, uv = glassGeo.attributes.uv;
for (let i = 0; i < p.count; i++) page.remap(p, uv, i);
const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
const flat = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial());
flat.updateMatrixWorld();
// The glass's vertices all sit on its rounded outline, outside the display, so sample points inside each
// triangle (barycentric, as the GPU interpolates) and compare where they fall over the display.
const index = glassGeo.index.array;
let s = 12345;
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
let inside = 0;
for (let k = 0; k < index.length; k += 3) {
  for (let n = 0; n < 200; n++) {
    let a = rnd(), b = rnd();
    if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const w = [1 - a - b, a, b], ids = [index[k], index[k + 1], index[k + 2]];
    let x = 0, y = 0, gu = 0, gv = 0;
    ids.forEach((id, m) => { x += w[m] * p.getX(id); y += w[m] * p.getY(id); gu += w[m] * uv.getX(id); gv += w[m] * uv.getY(id); });
    if (Math.abs(x) > DW / 2 - 1e-6 || Math.abs(y) > DH / 2 - 1e-6) continue;
    ray.ray.origin.set(x, y, 1);
    const hit = ray.intersectObject(flat)[0];
    assert.ok(Math.abs(hit.uv.x - gu) < 1e-6 && Math.abs(hit.uv.y - gv) < 1e-6, `glass UV ${gu},${gv} vs display ${hit.uv.x},${hit.uv.y} at ${x},${y}`);
    inside++;
  }
}
assert.ok(inside >= 100, `only ${inside} glass points over the display`);
console.log(`glass uv ok: ${inside} points of the cover glass over the display carry the display's own UV`);
