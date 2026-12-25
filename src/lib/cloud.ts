/*
 * The point cloud of the home page: seven shapes with the same number of points, and the rule that opens a round hole around
 * the pointer. Pure math, no browser objects, so it is unit tested. Shapes are in units of roughly -1.9..1.9, y up.
 */

/** Deterministic random numbers, so every visit draws the same cloud. */
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V3 = [number, number, number];
type Rng = () => number;
const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Picks a part by weight, so each part of a shape gets its share of the points. */
function parts(r: Rng, list: [number, (r: Rng) => V3][]): V3 {
  let x = r() * list.reduce((n, p) => n + p[0], 0);
  for (const [w, f] of list) if ((x -= w) < 0) return f(r);
  return list[list.length - 1][1](r);
}

/** A point on the surface of a box, denser on its edges so the outline reads. */
const box = (c: V3, h: V3) => (r: Rng): V3 => {
  const p: V3 = [mix(-1, 1, r()), mix(-1, 1, r()), mix(-1, 1, r())];
  const axis = Math.floor(r() * 3);
  p[axis] = r() < 0.5 ? -1 : 1;
  if (r() < 0.55) p[(axis + 1 + Math.floor(r() * 2)) % 3] = r() < 0.5 ? -1 : 1;
  return [c[0] + p[0] * h[0], c[1] + p[1] * h[1], c[2] + p[2] * h[2]];
};
const line = (a: V3, b: V3, blur = 0.012) => (r: Rng): V3 => {
  const t = r();
  return [mix(a[0], b[0], t) + (r() - 0.5) * blur, mix(a[1], b[1], t) + (r() - 0.5) * blur, mix(a[2], b[2], t) + (r() - 0.5) * blur];
};

/** 1 and 7: a ball with three thin orbits outside it. */
function globe(r: Rng, i: number): V3 {
  if (i % 7 === 0) {
    const a = r() * TAU;
    const tilt = ((i / 7) % 3) * (Math.PI / 3) + 0.12;
    return [1.9 * Math.cos(a), 1.9 * Math.sin(a) * Math.cos(tilt), 1.9 * Math.sin(a) * Math.sin(tilt)];
  }
  const y = mix(-1, 1, r());
  const a = r() * TAU;
  const ring = Math.sqrt(1 - y * y);
  return [1.5 * ring * Math.cos(a), 1.5 * y, 1.5 * ring * Math.sin(a)];
}

/** 2: a square fort: walls with battlements, four corner towers, a keep in the middle. */
function fort(r: Rng): V3 {
  const wall = (q: Rng): V3 => {
    const along = mix(-1.1, 1.1, q());
    const top = -0.1 + (Math.floor((along + 1.1) / 0.183) % 2 === 0 ? 0.18 : 0);
    const y = q() < 0.4 ? top : mix(-0.85, top, Math.floor(q() * 6) / 6);
    const side = Math.floor(q() * 4);
    const d = 1.2;
    return side === 0 ? [along, y, d] : side === 1 ? [along, y, -d] : side === 2 ? [d, y, along] : [-d, y, along];
  };
  const tower = (q: Rng): V3 => {
    const a = q() * TAU;
    const roof = q() < 0.3;
    const crown = q() < 0.35;
    const rad = (crown ? 0.34 : 0.27) * (roof ? Math.sqrt(q()) : 1);
    const y = roof ? 0.42 : crown ? mix(0.18, 0.42, Math.floor(q() * 3) / 2) : mix(-0.85, 0.18, q());
    return [1.2 * (q() < 0.5 ? -1 : 1) + rad * Math.cos(a), y, 1.2 * (q() < 0.5 ? -1 : 1) + rad * Math.sin(a)];
  };
  return parts(r, [
    [4, wall],
    [4, tower],
    [2.2, box([0, 0.1, 0], [0.42, 0.95, 0.42])],
    [0.8, box([0, 1.15, 0], [0.52, 0.1, 0.52])],
  ]);
}

/** 3: two keys side by side, one with a round head, one with a square head. */
function keys(r: Rng): V3 {
  const depth = () => (r() - 0.5) * 0.16;
  const left = r() < 0.5;
  const p = parts(r, [
    [4, (q) => {
      const a = q() * TAU;
      const s = q() < 0.4 ? 0.26 : 0.5;
      const m = left ? 1 : Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) / 0.92;
      return [(s * Math.cos(a)) / m, 0.85 + (s * Math.sin(a)) / m, depth()];
    }],
    [2.4, (q) => [(q() < 0.5 ? -1 : 1) * 0.09, mix(-1.35, 0.36, q()), depth()]],
    [0.9, (q) => [0.09 + q() * 0.36, -1.28 + (q() < 0.5 ? 0 : 0.17), depth()]],
    [0.9, (q) => [0.09 + q() * 0.27, -0.86 + (q() < 0.5 ? 0 : 0.17), depth()]],
    [0.3, (q) => [0.45, mix(-1.28, -1.11, q()), depth()]],
    [0.3, (q) => [0.36, mix(-0.86, -0.69, q()), depth()]],
  ]);
  return [(left ? -0.68 : 0.68) + p[0], left ? p[1] : -p[1], p[2]];
}

/** 4: a gatehouse: an arch with its grille, between two round towers. */
function gate(r: Rng): V3 {
  const arch = 0.62;
  return parts(r, [
    [2.6, (q) => {
      const a = q() * Math.PI;
      const rad = arch + Math.floor(q() * 3) * 0.09;
      return [rad * Math.cos(a), 0.15 + rad * Math.sin(a), 0.3];
    }],
    [1.2, (q) => [(q() < 0.5 ? -1 : 1) * (arch + Math.floor(q() * 3) * 0.09), mix(-1.15, 0.15, q()), 0.3]],
    [2.6, (q) => {
      if (q() < 0.55) {
        const c = (Math.floor(q() * 5) - 2) * 0.21;
        return [c, mix(-0.75, 0.15 + Math.sqrt(arch * arch - c * c), q()), 0.12];
      }
      const y = -0.65 + Math.floor(q() * 6) * 0.22;
      const half = y <= 0.15 ? arch : Math.sqrt(Math.max(0, arch * arch - (y - 0.15) ** 2));
      return [mix(-half, half, q()), y, 0.12];
    }],
    [4.6, (q) => {
      const a = q() * TAU;
      const crown = q() < 0.3;
      const rad = crown ? 0.44 : 0.36;
      const y = crown ? 1.05 + Math.floor(q() * 3) * 0.13 : mix(-1.15, 1.05, Math.floor(q() * 15) / 14);
      return [(q() < 0.5 ? -1 : 1) * 1.22 + rad * Math.cos(a), y, rad * Math.sin(a)];
    }],
    [0.8, (q) => [mix(-0.86, 0.86, q()), 0.95 + (Math.floor(q() * 8) % 2) * 0.12, 0.3]],
  ]);
}

/** 5: four tablets on a turning stair, each tied to the one before it. */
function tablets(r: Rng): V3 {
  const at = (n: number): V3 => [-1.2 + n * 0.8, -0.72 + n * 0.48, 0.45 * Math.cos(n * 1.7)];
  const n = Math.floor(r() * 4);
  const c = at(n);
  const next = at(n + 1);
  return parts(r, [
    [5, box(c, [0.3, 0.46, 0.09])],
    [1.6, (q) => [c[0] + mix(-0.2, q() < 0.4 ? 0.02 : 0.2, q()), c[1] + 0.3 - Math.floor(q() * 5) * 0.14, c[2] + 0.095]],
    [1.2, n < 3 ? line([c[0] + 0.3, c[1], c[2]], [next[0] - 0.3, next[1], next[2]], 0.05) : box(c, [0.3, 0.46, 0.09])],
  ]);
}

/** 6: limits inside limits: four frames, one in another. */
function frames(r: Rng): V3 {
  const n = Math.floor(Math.pow(r(), 0.7) * 4);
  const s = [0.32, 0.62, 0.95, 1.3][n];
  const p: V3 = [r() < 0.5 ? -s : s, r() < 0.5 ? -s : s, r() < 0.5 ? -s : s];
  p[Math.floor(r() * 3)] = mix(-s, s, r());
  const a = n * 0.26;
  return [p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1], p[0] * Math.sin(a) + p[2] * Math.cos(a)];
}

export const SHAPES = 7;

/** All seven shapes, `count` points each, as flat xyz arrays. */
export function buildShapes(count: number): Float32Array[] {
  const makers: ((r: Rng, i: number) => V3)[] = [globe, fort, keys, gate, tablets, frames, globe];
  return makers.map((make, k) => {
    // Shapes 1 and 7 share a seed: the cloud ends as it began.
    const r = random(k === 6 ? 101 : 101 + k);
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) out.set(make(r, i), i * 3);
    return out;
  });
}

/**
 * How far a point at distance `d` from the pointer moves outwards. Everything inside `reach` ends up between `hole` and
 * `reach`: the disc around the pointer is empty, and points gather at its rim (about twice the usual density).
 */
export function openingOffset(d: number, hole: number, reach: number): number {
  if (d >= reach || hole <= 0) return 0;
  const x = d / reach;
  return Math.max(0, hole + (reach - hole) * x * x - d);
}

/** Damped spring, advanced by `dt` in units of 1/60 s. Returns the new offset and speed. */
export function spring(offset: number, speed: number, target: number, dt: number): [number, number] {
  const v = (speed + (target - offset) * 0.075 * dt) * Math.pow(0.76, dt);
  return [offset + v * dt, v];
}
