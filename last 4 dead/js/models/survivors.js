import * as THREE from 'three';
import { G, mat, part, pivot, setShadows } from './kit.js';
import { buildHumanoid, resetPose, walkLegs } from './humanoid.js';
import { buildWeapon } from './weapons.js';

export const LOOKS = {
  medic: { name: 'Rosa', female: true, skin: 0xb07a58, shirt: 0x1d8582, pants: 0x1b7471, shoes: 0xd8d8d8, hair: 0x23150c },
  assault: { name: 'Dex', skin: 0xe2b393, shirt: 0x6b6f72, pants: 0x2f4a6e, shoes: 0x4a3420, hair: 0x6a4424 },
  demo: { name: 'Kenji', skin: 0xd8a47a, shirt: 0x2a4f8a, pants: 0x2a4f8a, shoes: 0x222222, hair: 0x0e0e0e },
  scout: { name: 'Jules', female: true, skin: 0x7a4a30, shirt: 0xb3261e, pants: 0x9c8a62, shoes: 0xe8e8e8, hair: 0x140c08 },
  brawler: { name: 'Bruno', skin: 0xc08a64, shirt: 0x1b1b1d, pants: 0x262a33, shoes: 0x111111, hair: null },
};

export function buildSurvivor(cls) {
  const L = LOOKS[cls] || LOOKS.assault;
  const F = !!L.female;
  const build = F
    ? { shoulderW: 0.37, hipW: 0.31, torsoH: 0.54, torsoD: 0.22, upper: 0.28, fore: 0.25, thigh: 0.43, shin: 0.43, arm: 0.095, leg: 0.14, head: [0.2, 0.24, 0.22] }
    : { shoulderW: 0.44, hipW: 0.33, torsoH: 0.59, torsoD: 0.25, upper: 0.3, fore: 0.27, thigh: 0.45, shin: 0.45, arm: 0.115, leg: 0.155 };
  const opts = { skin: L.skin, shirt: L.shirt, pants: L.pants, shoes: L.shoes, build, scale: 1 };
  if (cls === 'medic') build.sleeve = 'short';
  if (cls === 'assault') { build.sleeve = 'short'; build.handCol = 0xb08a50; }
  if (cls === 'demo') build.sleeve = 'long';
  if (cls === 'scout') { build.sleeve = 'long'; opts.shinMat = mat(L.skin); }
  if (cls === 'brawler') { build.sleeve = 'long'; build.shoulderW = 0.52; build.torsoD = 0.29; build.arm = 0.135; build.leg = 0.17; opts.scale = 1.07; build.handCol = 0x1a1a1a; }
  const r = buildHumanoid(opts);
  const hh = r.B.head[1], hd = r.B.head[2], hw = r.B.head[0];
  const hairM = L.hair !== null ? mat(L.hair) : null;
  const tH = r.B.torsoH, tD = r.B.torsoD, sW = r.B.shoulderW;

  if (cls === 'medic') {
    part(r.head, G.box(hw + 0.02, 0.07, hd + 0.02), hairM, 0, hh - 0.01, 0.005);
    part(r.head, G.box(hw + 0.02, hh * 0.6, 0.05), hairM, 0, hh * 0.62, hd / 2);
    part(r.head, G.sph(0.065, 8, 6), hairM, 0, hh * 0.85, hd / 2 + 0.06);
    const armband = mat(0xeeeeee);
    part(r.armL, G.box(0.11, 0.06, 0.11), armband, 0, -0.12, 0);
    part(r.armL, G.box(0.02, 0.045, 0.115), mat(0x27b04a, { emissive: 0x0a4018 }), 0, -0.12, 0);
    part(r.torso, G.box(0.3, 0.36, 0.14), mat(0xd0d0cc), 0, tH * 0.55, tD / 2 + 0.07);
    part(r.torso, G.box(0.1, 0.03, 0.01), mat(0x27b04a), 0, tH * 0.55, tD / 2 + 0.145);
    part(r.torso, G.box(0.03, 0.1, 0.01), mat(0x27b04a), 0, tH * 0.55, tD / 2 + 0.145);
    part(r.torso, G.torus(0.11, 0.012, 4, 12), mat(0x222222), 0, tH - 0.02, -0.02, Math.PI / 2 - 0.3);
    part(r.torso, G.box(0.08, 0.1, 0.01), mat(0xdedede), 0.1, tH * 0.7, -tD / 2 - 0.005);
  }
  if (cls === 'assault') {
    part(r.head, G.box(hw + 0.02, 0.06, hd + 0.02), hairM, 0, hh - 0.02, 0);
    part(r.head, G.box(hw + 0.01, 0.08, 0.04), hairM, 0, hh * 0.18, -hd / 2 - 0.01);
    part(r.head, G.box(0.08, 0.03, 0.03), hairM, 0, hh * 0.3, -hd / 2 - 0.02);
    const hat = mat(0xe8c21a, { standard: true, rough: 0.4 });
    part(r.head, G.cyl(0.13, 0.14, 0.1, 12), hat, 0, hh + 0.03, 0);
    part(r.head, G.sph(0.13, 12, 6), hat, 0, hh + 0.07, 0, 0, 0, 0, 1, 0.6, 1);
    part(r.head, G.box(0.24, 0.015, 0.12), hat, 0, hh, -0.14);
    const vest = mat(0xff6a00, { emissive: 0x401a00 });
    part(r.torso, G.box(sW + 0.025, tH * 0.82, tD + 0.03), vest, 0, tH * 0.52, 0);
    const refl = mat(0xdddddd, { emissive: 0x666666 });
    part(r.torso, G.box(sW + 0.03, 0.035, tD + 0.035), refl, 0, tH * 0.38, 0);
    part(r.torso, G.box(sW + 0.03, 0.035, tD + 0.035), refl, 0, tH * 0.68, 0);
    part(r.hips, G.box(r.B.hipW + 0.02, 0.05, r.B.torsoD), mat(0x3a2414), 0, 0.08, 0);
  }
  if (cls === 'demo') {
    part(r.head, G.box(hw + 0.02, 0.05, hd + 0.02), hairM, 0, hh - 0.005, 0);
    for (let i = 0; i < 5; i++) part(r.head, G.cone(0.03, 0.07, 4), hairM, -0.07 + i * 0.035, hh + 0.04, -0.02 + (i % 2) * 0.05);
    part(r.head, G.box(hw + 0.025, 0.03, hd + 0.025), mat(0x222222), 0, hh * 0.86, 0);
    const lens = mat(0x5a8a5a, { standard: true, rough: 0.2, metal: 0.3, emissive: 0x0a1a0a });
    part(r.head, G.cyl(0.035, 0.035, 0.03, 10), lens, -0.05, hh * 0.86, -hd / 2 - 0.01, Math.PI / 2);
    part(r.head, G.cyl(0.035, 0.035, 0.03, 10), lens, 0.05, hh * 0.86, -hd / 2 - 0.01, Math.PI / 2);
    const belt = mat(0x5a3a1c);
    part(r.hips, G.box(r.B.hipW + 0.03, 0.07, r.B.torsoD + 0.03), belt, 0, 0.08, 0);
    part(r.hips, G.box(0.08, 0.1, 0.06), belt, -0.14, 0.02, -0.12);
    part(r.hips, G.box(0.08, 0.1, 0.06), belt, 0.14, 0.02, -0.12);
    part(r.hips, G.box(0.04, 0.14, 0.03), mat(0x888888, { standard: true, metal: 0.7, rough: 0.4 }), 0.17, -0.02, -0.15);
    part(r.torso, G.box(0.09, 0.04, 0.01), mat(0xdedede), -0.11, tH * 0.78, -tD / 2 - 0.005);
    part(r.torso, G.box(0.14, 0.18, 0.012), mat(0x23457a), 0.08, tH * 0.6, -tD / 2 - 0.006);
  }
  if (cls === 'scout') {
    part(r.head, G.box(hw + 0.02, 0.07, hd + 0.02), hairM, 0, hh - 0.01, 0.005);
    part(r.head, G.box(0.06, 0.2, 0.05), hairM, 0, hh * 0.45, hd / 2 + 0.05, 0.3);
    const cap = mat(0x151515);
    part(r.head, G.cyl(0.125, 0.125, 0.07, 12), cap, 0, hh + 0.02, 0);
    part(r.head, G.box(0.2, 0.015, 0.12), cap, 0, hh - 0.005, 0.15);
    const stripe = mat(0xf2c320, { emissive: 0x3a2a00 });
    part(r.torso, G.box(sW + 0.012, 0.04, tD + 0.012), stripe, 0, tH * 0.62, 0);
    part(r.armL, G.box(0.1, 0.04, 0.1), stripe, 0, -0.16, 0);
    part(r.armR, G.box(0.1, 0.04, 0.1), stripe, 0, -0.16, 0);
    const strap = mat(0x2a2a2a);
    part(r.torso, G.box(0.05, 0.7, 0.02), strap, 0, tH * 0.5, -tD / 2 - 0.012, 0, 0, 0.75);
    part(r.torso, G.box(0.05, 0.7, 0.02), strap, 0, tH * 0.5, tD / 2 + 0.012, 0, 0, 0.75);
    part(r.hips, G.box(0.28, 0.2, 0.08), mat(0x3a4a2a), 0.22, 0.05, 0.03, 0, Math.PI / 2);
    part(r.kneeL, G.box(0.12, 0.05, 0.12), mat(L.pants), 0, -0.02, 0);
    part(r.kneeR, G.box(0.12, 0.05, 0.12), mat(L.pants), 0, -0.02, 0);
  }
  if (cls === 'brawler') {
    const leather = mat(0x161618, { standard: true, rough: 0.35, metal: 0.1 });
    r.chest.material = leather;
    part(r.torso, G.box(0.16, tH * 0.7, 0.01), mat(0xe8e8e2), 0, tH * 0.45, -tD / 2 - 0.004);
    part(r.torso, G.box(sW + 0.04, 0.08, tD + 0.04), leather, 0, tH - 0.03, 0);
    part(r.head, G.box(0.17, 0.035, 0.02), mat(0x050505, { standard: true, rough: 0.1, metal: 0.5 }), 0, hh * 0.56, -hd / 2 - 0.016);
    part(r.head, G.box(hw * 0.9, 0.04, 0.02), mat(0x5a3a28), 0, hh * 0.22, -hd / 2 - 0.006);
    part(r.torso, G.box(0.12, 0.012, 0.012), mat(0xc9a227, { standard: true, metal: 0.9, rough: 0.3 }), 0, tH - 0.02, -tD / 2 - 0.01);
  }

  setShadows(r.root, true, false);
  r.cls = cls;
  r.weaponId = null;
  return r;
}

export function setSurvivorWeapon(r, id) {
  if (r.weaponId === id) return;
  r.weaponId = id;
  while (r.gunMount.children.length) r.gunMount.remove(r.gunMount.children[0]);
  if (!id) return;
  const w = buildWeapon(id);
  w.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  r.gunMount.add(w);
  r.muzzle = w.userData.muzzle || null;
}

export function weaponPoseType(id) {
  if (!id) return 'none';
  if (['pistol', 'pistols', 'magnum'].includes(id)) return 'pistol';
  if (['axe', 'machete', 'bat', 'crowbar', 'katana', 'pan', 'chainsaw'].includes(id)) return 'melee';
  if (['pipebomb', 'molotov', 'bilejar', 'medkit', 'defib', 'pills', 'adrenaline'].includes(id)) return 'item';
  return 'gun';
}

export function poseSurvivor(r, s, t) {
  resetPose(r);
  const pitch = s.pitch || 0;
  const st = s.state || 'normal';
  if (st === 'dead') {
    r.body.rotation.x = -Math.PI / 2;
    r.body.position.y = 0.13;
    r.armL.rotation.x = 2.7; r.armR.rotation.x = 2.3;
    r.armL.rotation.z = -0.35; r.armR.rotation.z = 0.5;
    r.legL.rotation.z = -0.12; r.legR.rotation.z = 0.18;
    r.head.rotation.y = 0.9;
    return;
  }
  if (st === 'down') {
    r.hips.position.y = 0.17;
    r.legL.rotation.x = 1.45; r.legR.rotation.x = 1.25;
    r.legL.rotation.z = -0.15; r.legR.rotation.z = 0.2;
    r.kneeL.rotation.x = -0.15; r.kneeR.rotation.x = -0.55;
    r.torso.rotation.x = 0.5;
    r.armL.rotation.x = -0.25; r.armL.rotation.z = -0.55; r.elbowL.rotation.x = 0.35;
    const tot = Math.PI / 2 + pitch - 0.5;
    r.armR.rotation.x = tot * 0.85;
    r.elbowR.rotation.x = tot - r.armR.rotation.x;
    r.head.rotation.x = pitch * 0.5 - 0.15;
    return;
  }
  if (st === 'pinned') {
    r.body.rotation.x = Math.PI / 2;
    r.body.position.y = 0.13;
    r.armL.rotation.x = 2.2 + Math.sin(t * 14) * 0.45; r.armR.rotation.x = 2.0 + Math.cos(t * 13) * 0.45;
    r.armL.rotation.z = -0.4; r.armR.rotation.z = 0.4;
    r.elbowL.rotation.x = 0.9; r.elbowR.rotation.x = 0.9;
    r.legL.rotation.x = 0.3 + Math.sin(t * 10) * 0.35; r.legR.rotation.x = 0.2 + Math.cos(t * 11) * 0.35;
    r.kneeL.rotation.x = -0.6; r.kneeR.rotation.x = -0.4;
    r.head.rotation.y = Math.sin(t * 7) * 0.5;
    return;
  }
  if (st === 'dragged') {
    r.body.rotation.x = -Math.PI / 2 + 0.2;
    r.body.position.y = 0.16;
    r.armL.rotation.x = 2.9 + Math.sin(t * 9) * 0.3; r.armR.rotation.x = 2.9 - Math.sin(t * 9) * 0.3;
    r.legL.rotation.x = Math.sin(t * 8) * 0.25; r.legR.rotation.x = -Math.sin(t * 8) * 0.25;
    return;
  }
  if (st === 'carried') {
    r.body.position.y = 0.35;
    r.body.rotation.x = 0.8;
    r.armL.rotation.x = 1.5 + Math.sin(t * 12) * 0.6; r.armR.rotation.x = 1.6 + Math.cos(t * 12) * 0.6;
    r.legL.rotation.x = 0.4 + Math.sin(t * 9) * 0.4; r.legR.rotation.x = 0.2 - Math.sin(t * 9) * 0.4;
    return;
  }
  const crouch = s.crouch || st === 'reviving' || st === 'healing' ? 1 : 0;
  walkLegs(r, s.phase || 0, Math.min(1, s.move || 0), crouch);
  if (s.air) {
    r.legL.rotation.x = 0.6; r.kneeL.rotation.x = -1.0;
    r.legR.rotation.x = 0.1; r.kneeR.rotation.x = -0.5;
  }
  r.torso.rotation.x = -0.1 * (s.move || 0) - crouch * 0.2 + pitch * 0.25;
  r.head.rotation.x = pitch * 0.6;
  const tot = Math.PI / 2 + pitch - r.torso.rotation.x;
  const wt = weaponPoseType(s.weapon);
  const sw = Math.sin((s.phase || 0)) * 0.5 * (s.move || 0);
  if (st === 'reviving' || st === 'healing') {
    r.armL.rotation.x = 1.0; r.elbowL.rotation.x = 0.4; r.armL.rotation.z = 0.2;
    r.armR.rotation.x = 1.0; r.elbowR.rotation.x = 0.4; r.armR.rotation.z = -0.2;
    r.head.rotation.x = -0.4;
  } else if (wt === 'gun') {
    r.armR.rotation.x = tot * 0.6 - (s.fire || 0) * 0.12;
    r.elbowR.rotation.x = tot - r.armR.rotation.x;
    r.armR.rotation.z = 0.12;
    r.armL.rotation.x = tot * 0.88;
    r.armL.rotation.z = 0.62;
    r.elbowL.rotation.x = tot * 0.32;
  } else if (wt === 'pistol') {
    r.armR.rotation.x = tot * 0.92 - (s.fire || 0) * 0.15;
    r.elbowR.rotation.x = tot - r.armR.rotation.x;
    r.armL.rotation.x = tot * 0.88;
    r.armL.rotation.z = 0.45;
    r.elbowL.rotation.x = 0.2;
  } else if (wt === 'melee') {
    const k = s.swing || 0;
    r.armR.rotation.x = 0.5 + Math.sin(k * Math.PI) * 1.9;
    r.armR.rotation.z = 0.2 - Math.sin(k * Math.PI) * 0.6;
    r.elbowR.rotation.x = 1.1 - k * 0.6;
    r.armL.rotation.x = -sw;
  } else {
    r.armR.rotation.x = 0.8;
    r.elbowR.rotation.x = 0.7;
    r.armL.rotation.x = -sw;
  }
  if (s.shove > 0) {
    const k = Math.sin(s.shove * Math.PI);
    r.armL.rotation.x = 1.5 * k + (1 - k) * r.armL.rotation.x;
    r.armL.rotation.z = 0.25;
    r.elbowL.rotation.x = 0.2;
    r.torso.rotation.y = -0.3 * k;
  }
}
