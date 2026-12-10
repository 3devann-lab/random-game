import * as THREE from 'three';
import { G, mat, part, pivot } from './kit.js';
import { textTexture } from '../core/textures.js';

const glass = () => mat(0x0e1418, { standard: true, rough: 0.15, metal: 0.6 });
const tire = () => mat(0x141414);
const chromeM = () => mat(0x9a9ea2, { standard: true, rough: 0.3, metal: 0.9 });

function wheels(g, xs, zs, r = 0.34, w = 0.24) {
  for (const x of xs) for (const z of zs) {
    part(g, G.cyl(r, r, w, 12), tire(), x, r, z, 0, 0, Math.PI / 2);
    part(g, G.cyl(r * 0.55, r * 0.55, w + 0.01, 8), chromeM(), x, r, z, 0, 0, Math.PI / 2);
  }
}

export const PROPS = {
  car(color = 0x7a1e1e, wrecked = false) {
    const g = new THREE.Group();
    const body = wrecked ? mat(0x2a2422, { map: 'metal' }) : mat(color, { standard: true, rough: 0.45, metal: 0.4 });
    part(g, G.box(1.8, 0.62, 4.3), body, 0, 0.62, 0);
    part(g, G.box(1.62, 0.56, 2.2), body, 0, 1.2, 0.25);
    part(g, G.box(1.64, 0.42, 1.9), glass(), 0, 1.2, 0.25);
    part(g, G.box(1.5, 0.05, 2.0), body, 0, 1.49, 0.25);
    part(g, G.box(1.84, 0.18, 0.12), chromeM(), 0, 0.48, -2.16);
    part(g, G.box(1.84, 0.18, 0.12), chromeM(), 0, 0.48, 2.16);
    const lamp = wrecked ? mat(0x333333) : mat(0xfff2c0, { emissive: 0x403a20 });
    part(g, G.box(0.36, 0.14, 0.04), lamp, -0.6, 0.72, -2.16);
    part(g, G.box(0.36, 0.14, 0.04), lamp, 0.6, 0.72, -2.16);
    part(g, G.box(0.36, 0.12, 0.04), mat(0x6a0a0a, { emissive: 0x1a0000 }), -0.6, 0.72, 2.16);
    part(g, G.box(0.36, 0.12, 0.04), mat(0x6a0a0a, { emissive: 0x1a0000 }), 0.6, 0.72, 2.16);
    wheels(g, [-0.82, 0.82], [-1.35, 1.35]);
    if (wrecked) part(g, G.box(1.2, 0.02, 1.6), mat(0x050505), 0, 0.94, -1.3);
    return { g, col: [[0, 0.15, 0, 1.82, 0.8, 4.3], [0, 0.95, 0.25, 1.62, 0.56, 2.2]] };
  },
  police() {
    const r = PROPS.car(0x14161c);
    const g = r.g;
    const w = mat(0xe8e8e8, { standard: true, rough: 0.5 });
    part(g, G.box(1.82, 0.3, 1.5), w, 0, 0.75, 0.3);
    part(g, G.box(1.1, 0.1, 0.28), mat(0x222222), 0, 1.56, 0.4);
    part(g, G.box(0.5, 0.11, 0.25), mat(0xff2020, { emissive: 0xaa0000, emissiveIntensity: 1.5 }), -0.28, 1.6, 0.4);
    part(g, G.box(0.5, 0.11, 0.25), mat(0x2040ff, { emissive: 0x0010bb, emissiveIntensity: 1.5 }), 0.28, 1.6, 0.4);
    return r;
  },
  van(color = 0xe8e8e8, stripe = 0xb01818, lights = true) {
    const g = new THREE.Group();
    const b = mat(color, { standard: true, rough: 0.5, metal: 0.2 });
    part(g, G.box(2.0, 2.0, 5.2), b, 0, 1.35, 0.4);
    part(g, G.box(1.95, 1.0, 1.4), b, 0, 0.95, -2.6);
    part(g, G.box(1.9, 0.55, 0.05), glass(), 0, 1.65, -2.2, -0.35);
    part(g, G.box(2.02, 0.25, 5.22), mat(stripe), 0, 1.25, 0.4);
    if (lights) {
      part(g, G.box(0.6, 0.15, 0.3), mat(0xff2020, { emissive: 0xaa0000, emissiveIntensity: 1.5 }), -0.5, 2.42, -1.8);
      part(g, G.box(0.6, 0.15, 0.3), mat(0xff2020, { emissive: 0xaa0000, emissiveIntensity: 1.5 }), 0.5, 2.42, -1.8);
    }
    wheels(g, [-0.9, 0.9], [-2.2, 1.9], 0.4);
    return { g, col: [[0, 0.3, 0.4, 2.02, 2.05, 5.2], [0, 0.3, -2.6, 1.95, 1.2, 1.4]] };
  },
  bus(color = 0xe0a818) {
    const g = new THREE.Group();
    const b = mat(color, { standard: true, rough: 0.5, metal: 0.2 });
    part(g, G.box(2.5, 2.6, 11), b, 0, 1.75, 0);
    part(g, G.box(2.52, 0.8, 10.2), glass(), 0, 2.25, 0.2);
    part(g, G.box(2.4, 1.1, 0.05), glass(), 0, 2.2, -5.5);
    part(g, G.box(2.54, 0.12, 11.02), mat(0x111111), 0, 1.4, 0);
    wheels(g, [-1.1, 1.1], [-3.6, 3.6], 0.5, 0.35);
    return { g, col: [[0, 0.4, 0, 2.5, 2.7, 11]] };
  },
  semi() {
    const g = new THREE.Group();
    const cab = mat(0x2a3e6a, { standard: true, rough: 0.5, metal: 0.3 });
    part(g, G.box(2.5, 2.4, 2.4), cab, 0, 1.9, -6.6);
    part(g, G.box(2.5, 1.3, 1.6), cab, 0, 1.25, -8.4);
    part(g, G.box(2.3, 0.9, 0.05), glass(), 0, 2.4, -7.82);
    part(g, G.box(2.6, 3.0, 11), mat(0xb8b8b0, { map: 'corrugated' }), 0, 2.6, 0.5);
    part(g, G.box(0.18, 1.6, 0.18), chromeM(), 1.15, 3.1, -5.5);
    wheels(g, [-1.05, 1.05], [-8.0, -5.6, 3.5, 4.8], 0.52, 0.4);
    return { g, col: [[0, 1.0, 0.5, 2.6, 3.1, 11], [0, 0.6, -6.6, 2.5, 2.6, 2.4], [0, 0.6, -8.4, 2.5, 1.4, 1.6]] };
  },
  tree(scale = 1, kind = 'leafy') {
    const g = new THREE.Group();
    const bark = mat(0x5a4a3a, { map: 'bark' });
    const h = 3.2 * scale;
    part(g, G.cyl(0.14 * scale, 0.24 * scale, h, 7), bark, 0, h / 2, 0);
    if (kind === 'dead') {
      part(g, G.cyl(0.04 * scale, 0.08 * scale, 1.6 * scale, 5), bark, 0.4 * scale, h * 0.8, 0, 0, 0, -0.9);
      part(g, G.cyl(0.04 * scale, 0.07 * scale, 1.4 * scale, 5), bark, -0.35 * scale, h * 0.7, 0.2, 0.3, 0, 0.8);
      part(g, G.cyl(0.03 * scale, 0.06 * scale, 1.2 * scale, 5), bark, 0, h * 0.95, -0.3 * scale, -0.7, 0, 0);
    } else if (kind === 'pine') {
      const f = mat(0x1e2e1c, { map: 'foliage' });
      for (let i = 0; i < 4; i++) part(g, G.cone((1.7 - i * 0.35) * scale, 1.9 * scale, 8), f, 0, h * 0.5 + i * 1.05 * scale, 0);
    } else {
      const f = mat(0x2a3a20, { map: 'foliage' });
      part(g, G.ico(1.5 * scale, 1), f, 0, h + 0.6 * scale, 0);
      part(g, G.ico(1.1 * scale, 1), f, 0.8 * scale, h + 0.1 * scale, 0.4 * scale);
      part(g, G.ico(1.0 * scale, 1), f, -0.7 * scale, h + 0.3 * scale, -0.5 * scale);
    }
    return { g, col: [[0, 0, 0, 0.45 * scale, h, 0.45 * scale]] };
  },
  lamp() {
    const g = new THREE.Group();
    const m = mat(0x2a2c2e, { standard: true, metal: 0.6, rough: 0.5 });
    part(g, G.cyl(0.07, 0.11, 6.2, 8), m, 0, 3.1, 0);
    part(g, G.box(0.1, 0.1, 1.6), m, 0, 6.1, -0.75);
    part(g, G.box(0.4, 0.15, 0.7), m, 0, 6.0, -1.5);
    part(g, G.box(0.3, 0.04, 0.55), mat(0xffd9a0, { emissive: 0xffc070, emissiveIntensity: 2 }), 0, 5.91, -1.5);
    return { g, col: [[0, 0, 0, 0.25, 6, 0.25]], light: [0, 5.75, -1.5] };
  },
  barrel(fire = false) {
    const g = new THREE.Group();
    part(g, G.cyl(0.3, 0.3, 0.9, 12), mat(0x6a3a1c, { map: 'metal' }), 0, 0.45, 0);
    part(g, G.cyl(0.31, 0.31, 0.04, 12), mat(0x3a2010), 0, 0.3, 0);
    part(g, G.cyl(0.31, 0.31, 0.04, 12), mat(0x3a2010), 0, 0.65, 0);
    if (fire) part(g, G.cyl(0.27, 0.27, 0.02, 10), mat(0xff8a30, { emissive: 0xff6a10, emissiveIntensity: 2 }), 0, 0.86, 0);
    return { g, col: [[0, 0, 0, 0.6, 0.9, 0.6]], fire: fire ? [0, 0.88, 0] : null };
  },
  dumpster() {
    const g = new THREE.Group();
    const m = mat(0x2a5a32, { map: 'metal' });
    part(g, G.box(1.9, 1.2, 1.1), m, 0, 0.7, 0);
    part(g, G.box(1.95, 0.06, 1.2), mat(0x1a1a1a), 0, 1.33, -0.05, -0.15);
    for (const x of [-0.8, 0.8]) for (const z of [-0.4, 0.4]) part(g, G.cyl(0.07, 0.07, 0.1, 6), tire(), x, 0.07, z, 0, 0, Math.PI / 2);
    return { g, col: [[0, 0, 0, 1.95, 1.35, 1.15]] };
  },
  crate(s = 1) {
    const g = new THREE.Group();
    part(g, G.box(s, s, s), mat(0x9a7a4a, { map: 'crate' }), 0, s / 2, 0);
    return { g, col: [[0, 0, 0, s, s, s]] };
  },
  crates() {
    const g = new THREE.Group();
    const m = mat(0x9a7a4a, { map: 'crate' });
    part(g, G.box(1, 1, 1), m, 0, 0.5, 0);
    part(g, G.box(1, 1, 1), m, 1.05, 0.5, 0.1, 0, 0.2);
    part(g, G.box(0.9, 0.9, 0.9), m, 0.5, 1.45, 0.05, 0, -0.3);
    return { g, col: [[0.5, 0, 0.05, 2.1, 1.0, 1.1], [0.5, 1.0, 0.05, 0.9, 0.9, 0.9]] };
  },
  barrier(len = 3) {
    const g = new THREE.Group();
    const m = mat(0x8a8780, { map: 'concrete' });
    part(g, G.box(0.62, 0.3, len), m, 0, 0.15, 0);
    part(g, G.box(0.35, 0.55, len), m, 0, 0.55, 0);
    part(g, G.box(0.36, 0.08, len), mat(0xb08a20), 0, 0.6, 0);
    return { g, col: [[0, 0, 0, 0.62, 0.82, len]] };
  },
  sandbags(len = 3) {
    const g = new THREE.Group();
    const m = mat(0x8a7a5a, { map: 'cloth' });
    const n = Math.max(2, Math.round(len / 0.6));
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < n; i++) {
        const z = -len / 2 + (i + 0.5 + (row % 2) * 0.5) * (len / n);
        if (z > len / 2) continue;
        part(g, G.box(0.5, 0.22, 0.58), m, 0, 0.11 + row * 0.22, z, 0, 0, 0, 1, 1, 1);
      }
    return { g, col: [[0, 0, 0, 0.55, 0.66, len]] };
  },
  fence(len = 4, h = 1.2) {
    const g = new THREE.Group();
    const m = mat(0x6a5038, { map: 'wood' });
    const posts = Math.max(2, Math.round(len / 2) + 1);
    for (let i = 0; i < posts; i++) part(g, G.box(0.12, h + 0.1, 0.12), m, 0, (h + 0.1) / 2, -len / 2 + (i * len) / (posts - 1));
    part(g, G.box(0.05, 0.14, len), m, 0.05, h * 0.82, 0);
    part(g, G.box(0.05, 0.14, len), m, 0.05, h * 0.42, 0);
    return { g, col: [[0, 0, 0, 0.15, h, len]] };
  },
  chainlink(len = 4, h = 2.4) {
    const g = new THREE.Group();
    const pm = mat(0x7a7e82, { standard: true, metal: 0.7, rough: 0.5 });
    const posts = Math.max(2, Math.round(len / 2.5) + 1);
    for (let i = 0; i < posts; i++) part(g, G.cyl(0.04, 0.04, h, 6), pm, 0, h / 2, -len / 2 + (i * len) / (posts - 1));
    const net = new THREE.Mesh(new THREE.PlaneGeometry(len, h), mat(0xa0a4a8, { map: 'chainlink', alphaTest: 0.4, side: 'double' }));
    const tex = net.material.map;
    if (tex) tex.repeat.set(1, 1);
    const uv = net.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 1.5, uv.getY(i) * h * 1.5);
    net.position.set(0, h / 2, 0);
    net.rotation.y = Math.PI / 2;
    g.add(net);
    part(g, G.cyl(0.03, 0.03, len, 6), pm, 0, h, 0, Math.PI / 2);
    return { g, col: [[0, 0, 0, 0.1, h, len]], shoot: false, sight: false };
  },
  hay(round = false) {
    const g = new THREE.Group();
    const m = mat(0xb89a4a, { map: 'dirt' });
    if (round) {
      part(g, G.cyl(0.75, 0.75, 1.2, 12), mat(0xc8a858), 0, 0.75, 0, 0, 0, Math.PI / 2);
      return { g, col: [[0, 0, 0, 1.2, 1.5, 1.4]] };
    }
    part(g, G.box(1.3, 0.75, 0.8), m, 0, 0.375, 0);
    return { g, col: [[0, 0, 0, 1.3, 0.75, 0.8]] };
  },
  tractor() {
    const g = new THREE.Group();
    const red = mat(0x9a1a14, { standard: true, rough: 0.5, metal: 0.3 });
    part(g, G.box(1.1, 1.0, 2.4), red, 0, 1.3, -0.6);
    part(g, G.box(1.4, 0.3, 1.4), red, 0, 1.2, 0.9);
    part(g, G.box(0.06, 1.5, 0.06), mat(0x222222), -0.6, 2.4, 1.4);
    part(g, G.box(0.06, 1.5, 0.06), mat(0x222222), 0.6, 2.4, 1.4);
    part(g, G.box(0.06, 1.5, 0.06), mat(0x222222), -0.6, 2.4, 0.4);
    part(g, G.box(0.06, 1.5, 0.06), mat(0x222222), 0.6, 2.4, 0.4);
    part(g, G.box(1.4, 0.06, 1.2), red, 0, 3.15, 0.9);
    part(g, G.cyl(0.07, 0.07, 1.1, 8), mat(0x222222), 0.35, 2.2, -1.4);
    part(g, G.cyl(0.85, 0.85, 0.5, 14), tire(), -0.95, 0.85, 0.9, 0, 0, Math.PI / 2);
    part(g, G.cyl(0.85, 0.85, 0.5, 14), tire(), 0.95, 0.85, 0.9, 0, 0, Math.PI / 2);
    part(g, G.cyl(0.45, 0.45, 0.3, 12), tire(), -0.75, 0.45, -1.4, 0, 0, Math.PI / 2);
    part(g, G.cyl(0.45, 0.45, 0.3, 12), tire(), 0.75, 0.45, -1.4, 0, 0, Math.PI / 2);
    return { g, col: [[0, 0, 0, 2.4, 1.8, 4.0]] };
  },
  tent() {
    const g = new THREE.Group();
    const m = mat(0x4a5638, { map: 'cloth', side: 'double' });
    part(g, G.cyl(1.9, 1.9, 5, 3, true), m, 0, 0.95, 0, -Math.PI / 2, 0, 0);
    part(g, G.box(3.2, 0.02, 4.9), mat(0x3a3a2a), 0, 0.01, 0);
    return { g, col: [[0, 0, 0, 3.3, 2.6, 5]] };
  },
  ammo() {
    const g = new THREE.Group();
    const ol = mat(0x4a5432, { standard: true, rough: 0.6, metal: 0.3 });
    part(g, G.box(0.9, 0.5, 0.6), mat(0x7a6a44, { map: 'crate' }), 0, 0.25, 0);
    part(g, G.box(0.42, 0.26, 0.2), ol, -0.2, 0.63, -0.12);
    part(g, G.box(0.42, 0.26, 0.2), ol, 0.22, 0.63, 0.1, 0, 0.3);
    part(g, G.box(0.42, 0.26, 0.2), ol, -0.05, 0.89, 0.0, 0, -0.2);
    const brass = mat(0xc8a03a, { standard: true, metal: 0.9, rough: 0.3, emissive: 0x201400 });
    for (let i = 0; i < 6; i++) part(g, G.cyl(0.02, 0.02, 0.08, 6), brass, -0.35 + i * 0.05, 0.54, 0.22);
    part(g, G.box(0.9, 0.02, 0.6), mat(0xffd860, { emissive: 0x5a4010 }), 0, 0.505, 0);
    return { g, col: [[0, 0, 0, 0.9, 0.5, 0.6]] };
  },
  table(w = 1.8, d = 0.8) {
    const g = new THREE.Group();
    const m = mat(0x5a4028, { map: 'wood' });
    part(g, G.box(w, 0.06, d), m, 0, 0.82, 0);
    for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) part(g, G.box(0.06, 0.8, 0.06), m, x, 0.4, z);
    return { g, col: [[0, 0, 0, w, 0.85, d]] };
  },
  radio() {
    const g = new THREE.Group();
    const r = PROPS.table(1.4, 0.7);
    g.add(r.g);
    part(g, G.box(0.6, 0.35, 0.35), mat(0x3a4a2a, { standard: true, rough: 0.6 }), 0, 1.03, 0);
    part(g, G.box(0.4, 0.12, 0.01), mat(0x102010, { emissive: 0x30ff60, emissiveIntensity: 0.8 }), 0, 1.08, -0.18);
    part(g, G.cyl(0.006, 0.006, 1.0, 4), mat(0x222222), 0.25, 1.7, 0.1);
    part(g, G.sph(0.03, 6, 4), mat(0xff3030, { emissive: 0xff0000, emissiveIntensity: 2 }), -0.22, 1.18, -0.15);
    return { g, col: r.col };
  },
  container(color = 0x8a2a1a) {
    const g = new THREE.Group();
    part(g, G.box(2.44, 2.6, 6.1), mat(color, { map: 'corrugated' }), 0, 1.3, 0);
    return { g, col: [[0, 0, 0, 2.44, 2.6, 6.1]] };
  },
  pole() {
    const g = new THREE.Group();
    const w = mat(0x4a3a2a, { map: 'bark' });
    part(g, G.cyl(0.12, 0.15, 9, 6), w, 0, 4.5, 0);
    part(g, G.box(0.12, 0.12, 2.0), w, 0, 8.4, 0);
    return { g, col: [[0, 0, 0, 0.3, 9, 0.3]] };
  },
  sign(text = 'EVAC ZONE', color = '#e8e8e0', bg = '#1a5a2a') {
    const g = new THREE.Group();
    const pm = mat(0x7a7e82, { standard: true, metal: 0.6, rough: 0.4 });
    part(g, G.cyl(0.05, 0.05, 2.6, 6), pm, -0.9, 1.3, 0);
    part(g, G.cyl(0.05, 0.05, 2.6, 6), pm, 0.9, 1.3, 0);
    const t = textTexture(text, { w: 512, h: 160, bg, color, font: 'bold 70px Arial, sans-serif' });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7), new THREE.MeshLambertMaterial({ map: t }));
    pl.position.set(0, 2.4, -0.03);
    pl.rotation.y = Math.PI;
    g.add(pl);
    part(g, G.box(2.24, 0.74, 0.04), pm, 0, 2.4, 0.0);
    return { g, col: [[0, 0, 0, 2.0, 2.0, 0.15]] };
  },
  bench() {
    const g = new THREE.Group();
    const w = mat(0x6a4a2a, { map: 'wood' });
    const m = mat(0x222222);
    part(g, G.box(1.6, 0.06, 0.45), w, 0, 0.45, 0);
    part(g, G.box(1.6, 0.4, 0.05), w, 0, 0.75, 0.2);
    part(g, G.box(0.06, 0.45, 0.45), m, -0.7, 0.22, 0);
    part(g, G.box(0.06, 0.45, 0.45), m, 0.7, 0.22, 0);
    return { g, col: [[0, 0, 0, 1.6, 0.5, 0.5]] };
  },
  cone() {
    const g = new THREE.Group();
    part(g, G.cone(0.16, 0.6, 10), mat(0xff6a10), 0, 0.33, 0);
    part(g, G.box(0.4, 0.04, 0.4), mat(0xff6a10), 0, 0.02, 0);
    part(g, G.cyl(0.11, 0.13, 0.08, 10), mat(0xeeeeee), 0, 0.3, 0);
    return { g, col: [] };
  },
  sawhorse() {
    const g = new THREE.Group();
    part(g, G.box(2.2, 0.25, 0.06), mat(0xe8e8e0, { map: 'hazard' }), 0, 0.85, 0);
    const w = mat(0x6a5a3a, { map: 'wood' });
    for (const x of [-0.9, 0.9]) {
      part(g, G.box(0.06, 0.95, 0.06), w, x, 0.45, -0.2, 0.25);
      part(g, G.box(0.06, 0.95, 0.06), w, x, 0.45, 0.2, -0.25);
    }
    return { g, col: [[0, 0, 0, 2.2, 1.0, 0.5]] };
  },
  tires() {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) part(g, G.torus(0.32, 0.12, 6, 12), tire(), 0, 0.12 + i * 0.22, 0, Math.PI / 2);
    return { g, col: [[0, 0, 0, 0.9, 0.9, 0.9]] };
  },
  pallet() {
    const g = new THREE.Group();
    const w = mat(0x8a6a3a, { map: 'wood' });
    for (let i = 0; i < 5; i++) part(g, G.box(1.2, 0.03, 0.14), w, 0, 0.14, -0.4 + i * 0.2);
    for (const z of [-0.45, 0, 0.45]) part(g, G.box(1.2, 0.1, 0.1), w, 0, 0.06, z);
    return { g, col: [] };
  },
  helipad() {
    const g = new THREE.Group();
    part(g, G.box(14, 0.3, 14), mat(0x8a8a8a, { map: 'helipad' }), 0, 0.15, 0);
    const lm = mat(0x40ff60, { emissive: 0x20ff40, emissiveIntensity: 2 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      part(g, G.cyl(0.1, 0.12, 0.12, 6), lm, Math.cos(a) * 6.6, 0.36, Math.sin(a) * 6.6);
    }
    return { g, col: [[0, 0, 0, 14, 0.3, 14]], nonav: true };
  },
  dock(len = 16, w = 4) {
    const g = new THREE.Group();
    const wd = mat(0x6a5236, { map: 'wood' });
    part(g, G.box(w, 0.2, len), wd, 0, 0.9, 0);
    for (let z = -len / 2 + 1; z <= len / 2; z += 3) for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) part(g, G.cyl(0.13, 0.13, 2.2, 6), wd, x, 0.1, z);
    return { g, col: [[0, 0.8, 0, w, 0.2, len]], nonav: true };
  },
  watertower() {
    const g = new THREE.Group();
    const m = mat(0x8a8e92, { map: 'metal' });
    for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) part(g, G.cyl(0.12, 0.15, 9, 6), m, x, 4.5, z, 0, 0, x * -0.03);
    part(g, G.cyl(3, 3, 3.5, 14), mat(0xb0b4b8, { map: 'metal' }), 0, 10.6, 0);
    part(g, G.cone(3.2, 1.4, 14), m, 0, 13.0, 0);
    return { g, col: [[-1.8, 0, -1.8, 0.4, 9, 0.4], [1.8, 0, -1.8, 0.4, 9, 0.4], [-1.8, 0, 1.8, 0.4, 9, 0.4], [1.8, 0, 1.8, 0.4, 9, 0.4]] };
  },
  silo() {
    const g = new THREE.Group();
    part(g, G.cyl(2.8, 2.8, 14, 16), mat(0xa8aaa6, { map: 'corrugated' }), 0, 7, 0);
    part(g, G.sph(2.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8a8c88, { map: 'metal' }), 0, 14, 0);
    return { g, col: [[0, 0, 0, 5.4, 14, 5.4]] };
  },
  propane() {
    const g = new THREE.Group();
    const m = mat(0xd8d8d0, { standard: true, rough: 0.4, metal: 0.4 });
    part(g, G.cyl(0.18, 0.18, 0.55, 12), m, 0, 0.42, 0);
    part(g, G.sph(0.18, 12, 6), m, 0, 0.7, 0, 0, 0, 0, 1, 0.5, 1);
    part(g, G.sph(0.18, 12, 6), m, 0, 0.15, 0, 0, 0, 0, 1, 0.5, 1);
    part(g, G.cyl(0.07, 0.07, 0.1, 8), mat(0x6a6a6a), 0, 0.82, 0);
    part(g, G.box(0.37, 0.08, 0.02), mat(0xb02020), 0, 0.45, -0.18);
    return { g, col: [] };
  },
  gascan() {
    const g = new THREE.Group();
    const m = mat(0xc41a14, { standard: true, rough: 0.4, metal: 0.2 });
    part(g, G.box(0.32, 0.38, 0.18), m, 0, 0.19, 0);
    part(g, G.box(0.2, 0.05, 0.05), mat(0x222222), 0, 0.42, 0.0);
    part(g, G.cyl(0.03, 0.03, 0.12, 6), mat(0xd8b818), 0.12, 0.42, 0, 0, 0, -0.6);
    return { g, col: [] };
  },
  bodybag() {
    const g = new THREE.Group();
    part(g, G.capsule(0.22, 1.4, 4, 8), mat(0x1a1c18, { standard: true, rough: 0.4 }), 0, 0.2, 0, Math.PI / 2);
    return { g, col: [] };
  },
};
