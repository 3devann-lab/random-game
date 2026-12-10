import * as THREE from 'three';
import { G, mat, part, pivot, setShadows } from './kit.js';
import { getTexture } from '../core/textures.js';

function beam(len = 30, r = 4, color = 0xfff2d0) {
  const geo = new THREE.ConeGeometry(r, len, 16, 1, true);
  geo.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  return m;
}

export function buildHeli() {
  const g = new THREE.Group();
  const body = mat(0x3a4630, { standard: true, rough: 0.55, metal: 0.3 });
  const dark = mat(0x1a1c1e, { standard: true, rough: 0.6 });
  const glass = mat(0x1a2a3a, { standard: true, rough: 0.1, metal: 0.5, emissive: 0x050a10 });
  part(g, G.box(2.4, 2.2, 5.2), body, 0, 2.2, 0);
  part(g, G.box(2.2, 1.6, 1.8), glass, 0, 2.0, -3.1);
  part(g, G.box(1.9, 1.3, 1.0), body, 0, 1.8, -3.9, 0.3);
  part(g, G.box(0.6, 0.7, 6.5), body, 0, 2.7, 5.6);
  part(g, G.box(0.15, 1.8, 1.2), body, 0, 3.5, 8.6);
  part(g, G.box(1.6, 0.1, 0.6), body, 0, 2.8, 8.2);
  part(g, G.box(1.4, 0.6, 1.4), dark, 0, 3.55, -0.2);
  for (const x of [-1.2, 1.2]) {
    part(g, G.box(0.12, 0.12, 4.4), dark, x, 0.3, -0.2);
    part(g, G.box(0.08, 0.9, 0.08), dark, x * 0.9, 0.75, -1.4, 0, 0, -x * 0.15);
    part(g, G.box(0.08, 0.9, 0.08), dark, x * 0.9, 0.75, 1.0, 0, 0, -x * 0.15);
  }
  part(g, G.box(0.05, 1.6, 1.6), mat(0x050505), 1.21, 2.0, 0.2);
  const rotor = pivot(g, 0, 3.95, -0.2);
  for (let i = 0; i < 4; i++) part(rotor, G.box(0.35, 0.05, 6.5), dark, 0, 0, 3.25, 0, (i * Math.PI) / 2, 0).position.set(Math.sin((i * Math.PI) / 2) * 3.25, 0, Math.cos((i * Math.PI) / 2) * 3.25);
  part(rotor, G.cyl(0.25, 0.25, 0.3, 8), dark, 0, 0, 0);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(6.5, 24), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2;
  rotor.add(disc);
  const tail = pivot(g, 0.12, 3.5, 8.8);
  part(tail, G.box(0.04, 1.6, 0.2), dark, 0, 0, 0);
  part(tail, G.box(0.04, 0.2, 1.6), dark, 0, 0, 0);
  const nav1 = part(g, G.sph(0.08, 6, 4), mat(0xff2020, { emissive: 0xff0000, emissiveIntensity: 3 }), -1.25, 2.6, 0);
  const nav2 = part(g, G.sph(0.08, 6, 4), mat(0x20ff40, { emissive: 0x00ff20, emissiveIntensity: 3 }), 1.25, 2.6, 0);
  const lightHolder = pivot(g, 0, 1.0, -3.4);
  const b = beam(28, 5);
  b.rotation.x = 0.5;
  lightHolder.add(b);
  setShadows(g, true, false);
  b.castShadow = false;
  disc.castShadow = false;
  return {
    group: g,
    update(dt, t) {
      rotor.rotation.y += dt * 24;
      tail.rotation.x += dt * 30;
      const blink = Math.sin(t * 5) > 0.6;
      nav1.visible = blink;
      nav2.visible = !blink;
    },
  };
}

export function buildBoat() {
  const g = new THREE.Group();
  const hull = mat(0xe8e8e0, { standard: true, rough: 0.5 });
  const trim = mat(0x1a4a8a, { standard: true, rough: 0.5 });
  part(g, G.box(3.0, 1.2, 7.0), hull, 0, 0.6, 0.5);
  part(g, G.cone(1.5, 2.4, 4), hull, 0, 0.6, -4.1, -Math.PI / 2, Math.PI / 4, 0, 1.4, 1, 0.55);
  part(g, G.box(3.04, 0.25, 7.04), trim, 0, 0.95, 0.5);
  part(g, G.box(2.2, 1.4, 2.4), hull, 0, 1.9, 1.2);
  part(g, G.box(2.24, 0.6, 2.0), mat(0x1a2a3a, { standard: true, rough: 0.1, metal: 0.5 }), 0, 2.2, 1.0);
  part(g, G.box(0.6, 1.1, 0.6), mat(0x222222), 0, 1.2, 4.3);
  part(g, G.box(2.6, 0.06, 0.06), mat(0xb0b0b0), 0, 1.6, -2.0);
  part(g, G.box(0.06, 0.06, 5.0), mat(0xb0b0b0), -1.4, 1.6, 0.4);
  part(g, G.box(0.06, 0.06, 5.0), mat(0xb0b0b0), 1.4, 1.6, 0.4);
  const lightHolder = pivot(g, 0, 2.8, -0.2);
  const b = beam(26, 4);
  b.rotation.x = 1.15;
  lightHolder.add(b);
  setShadows(g, true, false);
  b.castShadow = false;
  return {
    group: g,
    update(dt, t) {
      g.children[0].parent.rotation.z = Math.sin(t * 1.3) * 0.03;
    },
  };
}

export function buildTruck() {
  const g = new THREE.Group();
  const ol = mat(0x4a5434, { standard: true, rough: 0.7, metal: 0.2 });
  const dark = mat(0x1a1c1e);
  part(g, G.box(2.6, 1.8, 3.0), ol, 0, 1.8, -2.8);
  part(g, G.box(2.4, 0.6, 0.05), mat(0x10181e, { standard: true, rough: 0.1, metal: 0.5 }), 0, 2.3, -4.31);
  part(g, G.box(2.7, 2.4, 5.0), mat(0x55603c, { map: 'cloth' }), 0, 2.3, 1.4);
  part(g, G.box(2.8, 0.3, 8.4), dark, 0, 0.85, -0.3);
  for (const z of [-3.2, 0.6, 2.4]) for (const x of [-1.2, 1.2]) part(g, G.cyl(0.55, 0.55, 0.45, 12), mat(0x141414), x, 0.55, z, 0, 0, Math.PI / 2);
  part(g, G.box(0.5, 0.2, 0.05), mat(0xfff0c0, { emissive: 0xffe0a0, emissiveIntensity: 2 }), -0.85, 1.4, -4.32);
  part(g, G.box(0.5, 0.2, 0.05), mat(0xfff0c0, { emissive: 0xffe0a0, emissiveIntensity: 2 }), 0.85, 1.4, -4.32);
  const lightHolder = pivot(g, 0, 1.4, -4.4);
  const b = beam(22, 5);
  b.rotation.x = Math.PI / 2 + 0.1;
  lightHolder.add(b);
  setShadows(g, true, false);
  b.castShadow = false;
  return { group: g, update() {} };
}

export function buildVehicle(kind) {
  if (kind === 'heli') return buildHeli();
  if (kind === 'boat') return buildBoat();
  return buildTruck();
}
