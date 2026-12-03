// Known-answer checks for index.html: cuts the page's own polyArea, crackImpact and classifyGesture out of the file.
//  1. The glass pieces of one crack tile the area inside its outer ring exactly (areas sum to the ring's area),
//     no piece crosses itself, and every point of the outer ring belongs to a piece that is not shifted, so the
//     picture never jumps at the ring without a crack line there. Many seeds and sizes.
//  2. Gestures: a 3 px, 120 ms touch is a tap; a 120 px left drag is "next", a right drag "prev"; a mostly
//     vertical drag and a slow press are neither.
// --control makes ring arcs straight inside the pieces (not the same jagged line as the outline), which must fail.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(process.argv[2], 'utf8');
const cut = (name) => {
  const m = src.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n}\\n`));
  assert.ok(m, `${name} not found in the page`);
  return m[0];
};
let code = cut('polyArea') + cut('crackImpact') + cut('classifyGesture');
if (process.argv.includes('--control')) {
  code = code.replace('follow(poly, ringEdge[i][k1]);', 'poly.push(ringEdge[i][k1][ringEdge[i][k1].length - 1]);');
}
const { polyArea, crackImpact, classifyGesture } = new Function(`${code}; return { polyArea, crackImpact, classifyGesture };`)();

const seeded = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
let runs = 0, cellsMin = Infinity, cellsMax = 0;
for (const size of [700, 1400, 2400]) {
  for (const spread of [0.4, 1, 1.6]) {
    for (let seed = 1; seed <= 15; seed++) {
      const { cells, outline } = crackImpact(500, 400, size, spread, seeded(seed * 7919 + size));
      const ring = Math.abs(polyArea(outline));
      let sum = 0;
      for (const { poly } of cells) {
        sum += Math.abs(polyArea(poly));
        const n = poly.length;
        for (let e1 = 0; e1 < n; e1++) {
          for (let e2 = e1 + 2; e2 < n; e2++) {
            if (e1 === 0 && e2 === n - 1) continue;
            const p = poly[e1], q = poly[(e1 + 1) % n], u = poly[e2], v = poly[(e2 + 1) % n];
            const d1 = cross(p, q, u), d2 = cross(p, q, v), d3 = cross(u, v, p), d4 = cross(u, v, q);
            assert.ok(!(d1 * d2 < -1e-9 && d3 * d4 < -1e-9), `piece crosses itself (size ${size}, spread ${spread}, seed ${seed})`);
          }
        }
      }
      assert.ok(Math.abs(sum - ring) < ring * 1e-9, `pieces cover ${sum.toFixed(3)} px², ring is ${ring.toFixed(3)} (size ${size}, seed ${seed})`);
      const still = new Set();
      for (const { poly, off } of cells) if (off[0] === 0 && off[1] === 0) for (const p of poly) still.add(p);
      for (const p of outline) assert.ok(still.has(p), `outer ring point on a shifted piece (size ${size}, seed ${seed})`);
      cellsMin = Math.min(cellsMin, cells.length); cellsMax = Math.max(cellsMax, cells.length);
      runs++;
    }
  }
}
console.log(`cracks ok: ${runs} runs, pieces tile the ring exactly, none crosses itself, outer ring never shifted; ${cellsMin}..${cellsMax} pieces`);

const cases = [[[3, 2, 120], 'tap'], [[-120, 10, 200], 'next'], [[120, -8, 200], 'prev'], [[30, 140, 200], 'none'], [[2, 1, 900], 'none']];
for (const [[dx, dy, ms], want] of cases) assert.equal(classifyGesture(dx, dy, ms), want, `gesture ${dx},${dy},${ms}ms`);
console.log(`gestures ok: ${cases.length} cases`);
