import * as THREE from 'three';
import { G, mat, part, pivot } from './kit.js';

const M = {
  get metal() { return mat(0x4a4e54, { standard: true, rough: 0.4, metal: 0.55 }); },
  get dark() { return mat(0x2c2e32, { standard: true, rough: 0.6, metal: 0.2 }); },
  get poly() { return mat(0x323438, { standard: true, rough: 0.75 }); },
  get wood() { return mat(0x7a4a26, { standard: true, rough: 0.65, map: 'wood' }); },
  get chrome() { return mat(0xc9ccd0, { standard: true, rough: 0.18, metal: 1 }); },
  get tan() { return mat(0xb09468, { standard: true, rough: 0.7 }); },
  get olive() { return mat(0x4c5638, { standard: true, rough: 0.75 }); },
  get steel() { return mat(0xb8bcc0, { standard: true, rough: 0.3, metal: 0.9 }); },
  get red() { return mat(0xa61b18, { standard: true, rough: 0.55 }); },
  get orange() { return mat(0xe0661a, { standard: true, rough: 0.5 }); },
  get yellow() { return mat(0xe0b81c, { standard: true, rough: 0.5 }); },
  get white() { return mat(0xe6e6e0, { standard: true, rough: 0.6 }); },
  get glass() { return mat(0x6a5a30, { standard: true, rough: 0.1, metal: 0.1, transparent: true, opacity: 0.75, depthWrite: true }); },
  get lens() { return mat(0x2a4a6a, { standard: true, rough: 0.05, metal: 0.4, emissive: 0x0a1424 }); },
};

function muzzle(g, x, y, z) {
  const m = new THREE.Object3D();
  m.position.set(x, y, z);
  g.add(m);
  g.userData.muzzle = m;
}

function base(kind) {
  const g = new THREE.Group();
  g.userData = { kind, muzzle: null, gripL: new THREE.Vector3(0, 0.02, -0.25), mag: null, pump: null };
  return g;
}

function grip(g, m, z = 0.02, ang = 0.28) {
  part(g, G.box(0.032, 0.11, 0.045), m, 0, -0.04, z, ang);
}

function trigger(g) {
  part(g, G.box(0.006, 0.03, 0.04), M.metal, 0, -0.005, -0.035);
}

const B = {
  pistol() {
    const g = base('pistol');
    part(g, G.box(0.034, 0.034, 0.19), M.metal, 0, 0.055, -0.06);
    part(g, G.box(0.03, 0.03, 0.15), M.dark, 0, 0.025, -0.05);
    part(g, G.cyl(0.008, 0.008, 0.02, 8), M.dark, 0, 0.058, -0.16, Math.PI / 2);
    part(g, G.box(0.008, 0.012, 0.01), M.dark, 0, 0.078, -0.14);
    part(g, G.box(0.016, 0.01, 0.01), M.dark, 0, 0.078, 0.025);
    grip(g, M.dark);
    trigger(g);
    muzzle(g, 0, 0.058, -0.17);
    g.userData.gripL.set(-0.005, -0.02, 0.0);
    g.userData.mag = part(g, G.box(0.026, 0.06, 0.036), M.metal, 0, -0.095, 0.035, 0.28);
    return g;
  },
  magnum() {
    const g = base('pistol');
    part(g, G.cyl(0.014, 0.014, 0.21, 10), M.steel, 0, 0.07, -0.15, Math.PI / 2);
    part(g, G.box(0.018, 0.02, 0.2), M.steel, 0, 0.088, -0.15);
    part(g, G.cyl(0.032, 0.032, 0.05, 8), M.steel, 0, 0.06, -0.02, Math.PI / 2);
    part(g, G.box(0.028, 0.05, 0.09), M.steel, 0, 0.055, 0.0);
    part(g, G.box(0.034, 0.12, 0.05), M.wood, 0, -0.04, 0.03, 0.3);
    part(g, G.box(0.008, 0.016, 0.01), M.steel, 0, 0.1, -0.24);
    trigger(g);
    muzzle(g, 0, 0.07, -0.26);
    g.userData.gripL.set(-0.005, -0.02, 0.0);
    g.userData.mag = part(g, G.cyl(0.03, 0.03, 0.045, 8), M.metal, 0, 0.06, -0.02, Math.PI / 2);
    return g;
  },
  smg() {
    const g = base('smg');
    part(g, G.box(0.048, 0.07, 0.27), M.dark, 0, 0.05, -0.06);
    part(g, G.box(0.05, 0.02, 0.2), M.metal, 0, 0.09, -0.06);
    part(g, G.cyl(0.011, 0.011, 0.08, 8), M.metal, 0, 0.05, -0.23, Math.PI / 2);
    part(g, G.box(0.034, 0.12, 0.05), M.poly, 0, -0.035, 0.0, 0.08);
    part(g, G.box(0.008, 0.015, 0.01), M.metal, 0, 0.105, -0.17);
    part(g, G.box(0.012, 0.012, 0.18), M.metal, -0.02, 0.06, 0.15);
    part(g, G.box(0.012, 0.012, 0.18), M.metal, 0.02, 0.06, 0.15);
    part(g, G.box(0.05, 0.05, 0.012), M.metal, 0, 0.05, 0.24);
    trigger(g);
    g.userData.mag = part(g, G.box(0.028, 0.15, 0.04), M.metal, 0, -0.12, 0.005, 0.08);
    muzzle(g, 0, 0.05, -0.28);
    g.userData.gripL.set(0, 0.0, -0.16);
    return g;
  },
  smg_silenced() {
    const g = base('smg');
    part(g, G.box(0.046, 0.065, 0.24), M.poly, 0, 0.05, -0.05);
    part(g, G.cyl(0.022, 0.022, 0.22, 12), M.dark, 0, 0.055, -0.28, Math.PI / 2);
    part(g, G.box(0.034, 0.11, 0.045), M.poly, 0, -0.035, 0.02, 0.2);
    part(g, G.box(0.03, 0.03, 0.2), M.poly, 0, 0.04, 0.16);
    part(g, G.box(0.03, 0.07, 0.02), M.poly, 0, 0.03, 0.26);
    part(g, G.box(0.008, 0.02, 0.012), M.metal, 0, 0.095, -0.13);
    trigger(g);
    g.userData.mag = part(g, G.box(0.026, 0.14, 0.04), M.metal, 0, -0.07, -0.1, -0.1);
    muzzle(g, 0, 0.055, -0.4);
    g.userData.gripL.set(0, 0.0, -0.15);
    return g;
  },
  pump() {
    const g = base('shotgun');
    part(g, G.box(0.05, 0.075, 0.2), M.metal, 0, 0.05, -0.04);
    part(g, G.cyl(0.017, 0.017, 0.52, 10), M.metal, 0, 0.075, -0.4, Math.PI / 2);
    part(g, G.cyl(0.015, 0.015, 0.42, 10), M.metal, 0, 0.04, -0.33, Math.PI / 2);
    g.userData.pump = part(g, G.box(0.05, 0.05, 0.16), M.wood, 0, 0.042, -0.3);
    part(g, G.box(0.045, 0.09, 0.32), M.wood, 0, 0.0, 0.2, 0.12);
    part(g, G.box(0.04, 0.1, 0.05), M.wood, 0, -0.04, 0.06, 0.4);
    part(g, G.sph(0.006, 6, 4), M.steel, 0, 0.095, -0.64);
    trigger(g);
    muzzle(g, 0, 0.075, -0.66);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  chrome() {
    const g = base('shotgun');
    part(g, G.box(0.05, 0.075, 0.2), M.chrome, 0, 0.05, -0.04);
    part(g, G.cyl(0.017, 0.017, 0.5, 10), M.chrome, 0, 0.075, -0.39, Math.PI / 2);
    part(g, G.cyl(0.015, 0.015, 0.4, 10), M.chrome, 0, 0.04, -0.32, Math.PI / 2);
    g.userData.pump = part(g, G.box(0.052, 0.05, 0.15), M.poly, 0, 0.042, -0.3);
    part(g, G.box(0.045, 0.09, 0.3), M.poly, 0, 0.0, 0.19, 0.12);
    part(g, G.box(0.04, 0.1, 0.05), M.poly, 0, -0.04, 0.06, 0.4);
    trigger(g);
    muzzle(g, 0, 0.075, -0.64);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  auto() {
    const g = base('shotgun');
    part(g, G.box(0.052, 0.085, 0.28), M.dark, 0, 0.05, -0.06);
    part(g, G.cyl(0.018, 0.018, 0.46, 10), M.metal, 0, 0.08, -0.42, Math.PI / 2);
    part(g, G.cyl(0.016, 0.016, 0.38, 10), M.dark, 0, 0.045, -0.36, Math.PI / 2);
    part(g, G.box(0.05, 0.05, 0.2), M.poly, 0, 0.045, -0.3);
    part(g, G.box(0.045, 0.1, 0.3), M.poly, 0, 0.01, 0.22, 0.1);
    part(g, G.box(0.034, 0.1, 0.045), M.poly, 0, -0.045, 0.05, 0.3);
    part(g, G.torus(0.014, 0.003, 4, 8), M.metal, 0, 0.11, 0.02);
    trigger(g);
    g.userData.mag = part(g, G.box(0.03, 0.03, 0.06), M.metal, 0, 0.02, -0.02);
    muzzle(g, 0, 0.08, -0.66);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  combat() {
    const g = base('shotgun');
    part(g, G.box(0.054, 0.09, 0.27), M.dark, 0, 0.05, -0.05);
    part(g, G.box(0.05, 0.05, 0.42), M.metal, 0, 0.085, -0.38);
    part(g, G.cyl(0.016, 0.016, 0.4, 10), M.dark, 0, 0.045, -0.36, Math.PI / 2);
    part(g, G.box(0.056, 0.055, 0.18), M.poly, 0, 0.045, -0.3);
    part(g, G.box(0.034, 0.11, 0.045), M.poly, 0, -0.045, 0.05, 0.25);
    part(g, G.box(0.012, 0.012, 0.3), M.metal, 0, 0.11, 0.18);
    part(g, G.box(0.05, 0.03, 0.015), M.metal, 0, 0.1, 0.33);
    trigger(g);
    g.userData.mag = part(g, G.box(0.03, 0.03, 0.06), M.metal, 0, 0.02, -0.02);
    muzzle(g, 0, 0.085, -0.62);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  rifle() {
    const g = base('rifle');
    part(g, G.box(0.05, 0.08, 0.3), M.dark, 0, 0.05, -0.05);
    part(g, G.box(0.026, 0.035, 0.16), M.dark, 0, 0.115, -0.04);
    part(g, G.box(0.03, 0.01, 0.16), M.dark, 0, 0.135, -0.04);
    part(g, G.cyl(0.03, 0.03, 0.26, 10), M.poly, 0, 0.06, -0.32, Math.PI / 2);
    part(g, G.cyl(0.011, 0.011, 0.24, 8), M.metal, 0, 0.06, -0.56, Math.PI / 2);
    part(g, G.box(0.008, 0.05, 0.015), M.dark, 0, 0.1, -0.47);
    part(g, G.box(0.045, 0.075, 0.26), M.poly, 0, 0.03, 0.25, 0.06);
    part(g, G.box(0.034, 0.11, 0.045), M.poly, 0, -0.04, 0.06, 0.3);
    trigger(g);
    g.userData.mag = part(g, G.box(0.028, 0.15, 0.06), M.metal, 0, -0.07, -0.1, -0.12);
    muzzle(g, 0, 0.06, -0.69);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  ak() {
    const g = base('rifle');
    part(g, G.box(0.05, 0.075, 0.3), M.metal, 0, 0.05, -0.05);
    part(g, G.box(0.052, 0.06, 0.22), M.wood, 0, 0.045, -0.3);
    part(g, G.cyl(0.012, 0.012, 0.18, 8), M.metal, 0, 0.09, -0.32, Math.PI / 2);
    part(g, G.cyl(0.011, 0.011, 0.26, 8), M.metal, 0, 0.055, -0.5, Math.PI / 2);
    part(g, G.box(0.008, 0.045, 0.015), M.metal, 0, 0.085, -0.6);
    part(g, G.box(0.042, 0.075, 0.28), M.wood, 0, 0.02, 0.25, 0.12);
    part(g, G.box(0.034, 0.1, 0.045), M.wood, 0, -0.04, 0.06, 0.35);
    trigger(g);
    const mg = pivot(g, 0, 0.0, -0.11);
    part(mg, G.box(0.028, 0.09, 0.055), M.metal, 0, -0.04, 0, -0.15);
    part(mg, G.box(0.028, 0.09, 0.055), M.metal, 0, -0.12, -0.03, -0.45);
    g.userData.mag = mg;
    muzzle(g, 0, 0.055, -0.64);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  desert() {
    const g = base('rifle');
    part(g, G.box(0.052, 0.085, 0.34), M.tan, 0, 0.05, -0.08);
    part(g, G.box(0.03, 0.015, 0.34), M.dark, 0, 0.1, -0.08);
    part(g, G.cyl(0.012, 0.012, 0.25, 8), M.dark, 0, 0.06, -0.38, Math.PI / 2);
    part(g, G.cyl(0.02, 0.02, 0.05, 8), M.dark, 0, 0.06, -0.52, Math.PI / 2);
    part(g, G.box(0.04, 0.06, 0.24), M.tan, 0, 0.04, 0.22);
    part(g, G.box(0.04, 0.09, 0.03), M.dark, 0, 0.03, 0.34);
    part(g, G.box(0.034, 0.11, 0.045), M.dark, 0, -0.04, 0.06, 0.3);
    part(g, G.box(0.03, 0.045, 0.06), M.dark, 0, 0.13, -0.05);
    trigger(g);
    g.userData.mag = part(g, G.box(0.028, 0.14, 0.06), M.dark, 0, -0.06, -0.12, -0.1);
    muzzle(g, 0, 0.06, -0.55);
    g.userData.gripL.set(0, 0.02, -0.28);
    return g;
  },
  hunting() {
    const g = base('sniper');
    part(g, G.box(0.045, 0.06, 0.25), M.metal, 0, 0.055, -0.08);
    part(g, G.box(0.05, 0.06, 0.4), M.wood, 0, 0.03, -0.32);
    part(g, G.cyl(0.012, 0.012, 0.36, 8), M.metal, 0, 0.065, -0.62, Math.PI / 2);
    part(g, G.box(0.046, 0.1, 0.34), M.wood, 0, 0.0, 0.22, 0.12);
    part(g, G.box(0.04, 0.09, 0.05), M.wood, 0, -0.035, 0.06, 0.45);
    part(g, G.cyl(0.018, 0.018, 0.26, 10), M.dark, 0, 0.125, -0.08, Math.PI / 2);
    part(g, G.cyl(0.026, 0.02, 0.06, 10), M.dark, 0, 0.125, -0.22, Math.PI / 2);
    part(g, G.cyl(0.024, 0.018, 0.05, 10), M.dark, 0, 0.125, 0.06, Math.PI / 2);
    part(g, G.cyl(0.022, 0.022, 0.005, 10), M.lens, 0, 0.125, -0.252, Math.PI / 2);
    part(g, G.box(0.015, 0.04, 0.02), M.dark, 0, 0.1, -0.15);
    part(g, G.box(0.015, 0.04, 0.02), M.dark, 0, 0.1, -0.01);
    trigger(g);
    g.userData.mag = part(g, G.box(0.028, 0.06, 0.07), M.metal, 0, -0.01, -0.06);
    muzzle(g, 0, 0.065, -0.8);
    g.userData.gripL.set(0, 0.02, -0.32);
    return g;
  },
  sniper() {
    const g = base('sniper');
    part(g, G.box(0.05, 0.08, 0.32), M.dark, 0, 0.05, -0.07);
    part(g, G.box(0.055, 0.06, 0.3), M.poly, 0, 0.04, -0.36);
    part(g, G.cyl(0.014, 0.014, 0.4, 8), M.metal, 0, 0.065, -0.66, Math.PI / 2);
    part(g, G.box(0.04, 0.03, 0.06), M.metal, 0, 0.065, -0.88);
    part(g, G.box(0.046, 0.1, 0.3), M.poly, 0, 0.01, 0.24, 0.08);
    part(g, G.box(0.04, 0.03, 0.12), M.poly, 0, 0.075, 0.24);
    part(g, G.box(0.034, 0.11, 0.045), M.poly, 0, -0.04, 0.07, 0.3);
    part(g, G.cyl(0.022, 0.022, 0.3, 12), M.dark, 0, 0.135, -0.08, Math.PI / 2);
    part(g, G.cyl(0.032, 0.022, 0.07, 12), M.dark, 0, 0.135, -0.25, Math.PI / 2);
    part(g, G.cyl(0.026, 0.02, 0.05, 12), M.dark, 0, 0.135, 0.09, Math.PI / 2);
    part(g, G.cyl(0.028, 0.028, 0.005, 12), M.lens, 0, 0.135, -0.287, Math.PI / 2);
    part(g, G.cyl(0.006, 0.006, 0.2, 6), M.metal, -0.015, 0.0, -0.42, Math.PI / 2 - 0.15);
    part(g, G.cyl(0.006, 0.006, 0.2, 6), M.metal, 0.015, 0.0, -0.42, Math.PI / 2 - 0.15);
    trigger(g);
    g.userData.mag = part(g, G.box(0.03, 0.09, 0.07), M.metal, 0, -0.03, -0.1);
    muzzle(g, 0, 0.065, -0.92);
    g.userData.gripL.set(0, 0.02, -0.33);
    return g;
  },
  glauncher() {
    const g = base('launcher');
    part(g, G.cyl(0.034, 0.034, 0.36, 12), M.olive, 0, 0.07, -0.2, Math.PI / 2);
    part(g, G.cyl(0.026, 0.026, 0.005, 12), M.dark, 0, 0.07, -0.382, Math.PI / 2);
    part(g, G.box(0.05, 0.08, 0.14), M.metal, 0, 0.05, 0.02);
    part(g, G.box(0.046, 0.09, 0.3), M.wood, 0, 0.0, 0.22, 0.14);
    part(g, G.box(0.04, 0.1, 0.05), M.wood, 0, -0.04, 0.07, 0.4);
    part(g, G.box(0.03, 0.05, 0.04), M.metal, 0, 0.12, -0.05);
    trigger(g);
    g.userData.mag = part(g, G.cyl(0.025, 0.025, 0.06, 10), mat(0x8a7a2a, { standard: true, metal: 0.6, rough: 0.4 }), 0, 0.07, 0.02, Math.PI / 2);
    muzzle(g, 0, 0.07, -0.39);
    g.userData.gripL.set(0, 0.03, -0.22);
    return g;
  },
  lmg() {
    const g = base('lmg');
    part(g, G.box(0.06, 0.1, 0.36), M.dark, 0, 0.05, -0.06);
    part(g, G.cyl(0.018, 0.018, 0.55, 10), M.metal, 0, 0.065, -0.5, Math.PI / 2);
    part(g, G.cyl(0.03, 0.03, 0.2, 10), M.poly, 0, 0.065, -0.32, Math.PI / 2);
    part(g, G.box(0.03, 0.015, 0.18), M.dark, 0, 0.125, -0.06);
    part(g, G.box(0.05, 0.1, 0.3), M.poly, 0, 0.02, 0.27, 0.06);
    part(g, G.box(0.034, 0.11, 0.045), M.poly, 0, -0.045, 0.08, 0.3);
    part(g, G.box(0.1, 0.1, 0.12), M.olive, -0.07, -0.0, -0.04);
    part(g, G.box(0.02, 0.02, 0.1), mat(0xb08a2a, { standard: true, metal: 0.8, rough: 0.3 }), -0.02, 0.05, -0.04, 0, 0, 0.6);
    part(g, G.cyl(0.006, 0.006, 0.24, 6), M.metal, -0.03, -0.02, -0.68, Math.PI / 2 - 0.25, 0, 0.2);
    part(g, G.cyl(0.006, 0.006, 0.24, 6), M.metal, 0.03, -0.02, -0.68, Math.PI / 2 - 0.25, 0, -0.2);
    part(g, G.torus(0.04, 0.008, 4, 10, Math.PI), M.metal, 0, 0.12, -0.28, 0, Math.PI / 2);
    trigger(g);
    g.userData.mag = part(g, G.box(0.06, 0.03, 0.08), M.metal, 0, 0.11, -0.04);
    muzzle(g, 0, 0.065, -0.79);
    g.userData.gripL.set(0, 0.02, -0.3);
    return g;
  },
  axe() {
    const g = base('melee');
    part(g, G.cyl(0.016, 0.018, 0.78, 8), M.wood, 0, 0, -0.27, Math.PI / 2);
    part(g, G.box(0.02, 0.07, 0.07), M.red, 0, 0, -0.64);
    part(g, G.box(0.012, 0.12, 0.05), M.red, 0, 0.08, -0.64);
    part(g, G.box(0.004, 0.13, 0.02), M.steel, 0, 0.09, -0.675);
    part(g, G.cone(0.02, 0.12, 4), M.red, 0, -0.09, -0.64, Math.PI);
    return g;
  },
  machete() {
    const g = base('melee');
    part(g, G.box(0.03, 0.035, 0.13), M.dark, 0, 0, 0.0);
    part(g, G.box(0.05, 0.04, 0.012), M.dark, 0, 0, -0.07);
    part(g, G.box(0.004, 0.05, 0.48), M.steel, 0, 0.005, -0.32);
    part(g, G.box(0.004, 0.035, 0.08), M.steel, 0, 0.012, -0.58, 0.3);
    return g;
  },
  bat() {
    const g = base('melee');
    part(g, G.cyl(0.035, 0.016, 0.82, 10), mat(0xb08a52, { standard: true, rough: 0.5 }), 0, 0, -0.32, Math.PI / 2);
    part(g, G.cyl(0.02, 0.02, 0.02, 10), M.dark, 0, 0, 0.09, Math.PI / 2);
    part(g, G.cyl(0.017, 0.017, 0.14, 10), M.dark, 0, 0, 0.02, Math.PI / 2);
    return g;
  },
  crowbar() {
    const g = base('melee');
    const m = mat(0x7a1a14, { standard: true, rough: 0.5, metal: 0.5 });
    part(g, G.cyl(0.011, 0.011, 0.7, 8), m, 0, 0, -0.27, Math.PI / 2);
    part(g, G.torus(0.04, 0.011, 6, 10, Math.PI), m, 0, 0.04, -0.62, 0, Math.PI / 2);
    part(g, G.box(0.02, 0.008, 0.05), m, 0, 0.0, 0.1, 0.3);
    return g;
  },
  katana() {
    const g = base('melee');
    part(g, G.cyl(0.015, 0.015, 0.26, 8), M.dark, 0, 0, 0.0, Math.PI / 2);
    part(g, G.cyl(0.04, 0.04, 0.01, 10), mat(0x9a7a2a, { standard: true, metal: 0.8, rough: 0.3 }), 0, 0, -0.135, Math.PI / 2);
    part(g, G.box(0.005, 0.03, 0.7), M.chrome, 0, 0.004, -0.49, -0.03);
    return g;
  },
  pan() {
    const g = base('melee');
    part(g, G.cyl(0.013, 0.015, 0.22, 8), M.dark, 0, 0, -0.04, Math.PI / 2);
    part(g, G.cyl(0.13, 0.11, 0.035, 18), mat(0x2a2a2c, { standard: true, metal: 0.6, rough: 0.5 }), 0, 0, -0.28);
    return g;
  },
  chainsaw() {
    const g = base('chainsaw');
    part(g, G.box(0.11, 0.17, 0.3), M.orange, 0, 0.02, 0.02);
    part(g, G.box(0.1, 0.06, 0.12), M.dark, 0, 0.12, 0.05);
    part(g, G.box(0.014, 0.065, 0.46), M.steel, 0, 0.0, -0.36);
    part(g, G.box(0.018, 0.075, 0.46), M.dark, 0, 0.0, -0.36);
    part(g, G.torus(0.07, 0.012, 4, 10, Math.PI), M.dark, 0, 0.1, -0.08, 0, Math.PI / 2);
    part(g, G.box(0.03, 0.04, 0.1), M.dark, 0, -0.02, 0.2);
    muzzle(g, 0, 0, -0.55);
    g.userData.gripL.set(0, 0.16, -0.08);
    return g;
  },
  pipebomb() {
    const g = base('throw');
    part(g, G.cyl(0.024, 0.024, 0.18, 10), mat(0x7a7d80, { standard: true, metal: 0.8, rough: 0.4 }), 0, 0.05, -0.02, Math.PI / 2);
    part(g, G.cyl(0.028, 0.028, 0.025, 10), M.metal, 0, 0.05, -0.11, Math.PI / 2);
    part(g, G.cyl(0.028, 0.028, 0.025, 10), M.metal, 0, 0.05, 0.07, Math.PI / 2);
    part(g, G.cyl(0.026, 0.026, 0.05, 10), mat(0x9a1a1a), 0, 0.05, -0.02, Math.PI / 2);
    g.userData.light = part(g, G.sph(0.012, 6, 4), mat(0xff2020, { emissive: 0xff0000, emissiveIntensity: 2 }), 0, 0.08, -0.02);
    part(g, G.box(0.003, 0.003, 0.08), mat(0x2266ff), 0.012, 0.075, 0.03, 0, 0, 0.4);
    return g;
  },
  molotov() {
    const g = base('throw');
    part(g, G.cyl(0.035, 0.035, 0.14, 10), M.glass, 0, 0.06, 0, 0, 0, 0);
    part(g, G.cyl(0.03, 0.03, 0.12, 10), mat(0x9a6a1a, { emissive: 0x201000 }), 0, 0.055, 0);
    part(g, G.cyl(0.014, 0.03, 0.06, 10), M.glass, 0, 0.16, 0);
    part(g, G.box(0.03, 0.08, 0.02), mat(0xd8cfb8), 0, 0.22, 0, 0, 0, 0.2);
    g.userData.wick = new THREE.Object3D();
    g.userData.wick.position.set(0, 0.26, 0);
    g.add(g.userData.wick);
    return g;
  },
  bilejar() {
    const g = base('throw');
    part(g, G.cyl(0.045, 0.045, 0.12, 12), mat(0x8aa040, { standard: true, rough: 0.1, transparent: true, opacity: 0.6, depthWrite: true }), 0, 0.06, 0);
    part(g, G.cyl(0.04, 0.04, 0.1, 12), mat(0x5a7a10, { emissive: 0x2a4000 }), 0, 0.055, 0);
    part(g, G.cyl(0.047, 0.047, 0.02, 12), M.metal, 0, 0.13, 0);
    return g;
  },
  medkit() {
    const g = base('item');
    part(g, G.box(0.3, 0.19, 0.12), mat(0xb02418, { standard: true, rough: 0.8 }), 0, 0.06, -0.05);
    part(g, G.box(0.1, 0.03, 0.005), M.white, 0, 0.06, -0.113);
    part(g, G.box(0.03, 0.1, 0.005), M.white, 0, 0.06, -0.113);
    part(g, G.box(0.12, 0.03, 0.04), M.dark, 0, 0.17, -0.05);
    return g;
  },
  defib() {
    const g = base('item');
    part(g, G.box(0.28, 0.12, 0.2), M.yellow, 0, 0.05, -0.05);
    part(g, G.box(0.08, 0.04, 0.12), mat(0xc84418), -0.07, 0.13, -0.05);
    part(g, G.box(0.08, 0.04, 0.12), mat(0xc84418), 0.07, 0.13, -0.05);
    part(g, G.box(0.06, 0.02, 0.005), mat(0x222222, { emissive: 0x22aa22 }), 0, 0.07, -0.152);
    return g;
  },
  pills() {
    const g = base('item');
    part(g, G.cyl(0.028, 0.028, 0.09, 10), mat(0xe07a20, { standard: true, rough: 0.3, transparent: true, opacity: 0.85, depthWrite: true }), 0, 0.045, 0);
    part(g, G.cyl(0.031, 0.031, 0.025, 10), M.white, 0, 0.1, 0);
    part(g, G.cyl(0.029, 0.029, 0.04, 10), M.white, 0, 0.045, 0);
    return g;
  },
  adrenaline() {
    const g = base('item');
    part(g, G.cyl(0.012, 0.012, 0.13, 8), mat(0xe8d040, { standard: true, rough: 0.3, transparent: true, opacity: 0.85, depthWrite: true }), 0, 0, -0.02, Math.PI / 2);
    part(g, G.cyl(0.006, 0.006, 0.06, 6), M.white, 0, 0, 0.07, Math.PI / 2);
    part(g, G.cyl(0.016, 0.016, 0.006, 8), M.white, 0, 0, 0.1, Math.PI / 2);
    part(g, G.cyl(0.0015, 0.0015, 0.04, 4), M.steel, 0, 0, -0.105, Math.PI / 2);
    part(g, G.cyl(0.014, 0.014, 0.02, 8), mat(0xff6020), 0, 0, -0.08, Math.PI / 2);
    return g;
  },
};
B.pistols = B.pistol;

export function buildWeapon(id) {
  const fn = B[id];
  if (!fn) return new THREE.Group();
  const g = fn();
  g.userData.id = id;
  return g;
}

export const WEAPON_MODEL_IDS = Object.keys(B).filter((k) => k !== 'pistols');
