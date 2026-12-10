import * as THREE from 'three';
import { G, mat, part, pivot, mergeGeos, geoAt, colorGeo, setShadows } from './kit.js';
import { buildHumanoid, resetPose, walkLegs } from './humanoid.js';
import { getTexture } from '../core/textures.js';

export const SKINS = [0x9aa088, 0x8a9478, 0xb0a890, 0x7a8068, 0xa89c88, 0x6e6a5a, 0xa0a490, 0x8c7c6c];
export const SHIRTS = [0xd8d4c8, 0x2a3e6a, 0x7a1e1a, 0x3a5a32, 0x8aa8c8, 0x1c2a44, 0xd06a20, 0x202020, 0x6a6a6a, 0x8a6a4a, 0xa8b8c8, 0x5a3a6a];
export const PANTS = [0x2a3a5a, 0x8a7a5a, 0x1c1c1c, 0x4a4a4a, 0x3a3022, 0x2a4a6a, 0x5a5a6a];

const HIP = 0.88;

function buildCommonGeos() {
  const dark = (h) => new THREE.Color(h);
  const C = (geo, hex) => colorGeo(geo, hex);
  const torso = mergeGeos([
    { ...geoAt(C(new THREE.BoxGeometry(0.4, 0.6, 0.23), 0xffffff), 0, 0.3, 0) },
    { ...geoAt(C(new THREE.BoxGeometry(0.16, 0.2, 0.02), 0x7a3028), 0.06, 0.32, -0.12) },
    { ...geoAt(C(new THREE.BoxGeometry(0.42, 0.06, 0.25), 0xb8b0a8), 0, 0.57, 0) },
  ], true);
  const pelvis = mergeGeos([{ ...geoAt(C(new THREE.BoxGeometry(0.33, 0.17, 0.22), 0xffffff), 0, 0.02, 0) }], true);
  const head = mergeGeos([
    { ...geoAt(C(new THREE.BoxGeometry(0.21, 0.23, 0.22), 0xffffff), 0, 0.13, 0) },
    { ...geoAt(C(new THREE.BoxGeometry(0.17, 0.07, 0.17), 0xeeeeee), 0, 0.0, -0.025, 0.25) },
    { ...geoAt(C(new THREE.BoxGeometry(0.045, 0.03, 0.02), 0x501010), -0.05, 0.15, -0.112) },
    { ...geoAt(C(new THREE.BoxGeometry(0.045, 0.03, 0.02), 0x501010), 0.05, 0.15, -0.112) },
    { ...geoAt(C(new THREE.BoxGeometry(0.1, 0.04, 0.02), 0x180606), 0, 0.045, -0.105) },
    { ...geoAt(C(new THREE.BoxGeometry(0.22, 0.05, 0.2), 0x403028), 0, 0.245, 0.01) },
    { ...geoAt(C(new THREE.BoxGeometry(0.03, 0.06, 0.05), 0xffffff), -0.115, 0.13, 0) },
    { ...geoAt(C(new THREE.BoxGeometry(0.03, 0.06, 0.05), 0xffffff), 0.115, 0.13, 0) },
  ], true);
  const upper = mergeGeos([{ ...geoAt(C(new THREE.BoxGeometry(0.1, 0.31, 0.1), 0xffffff), 0, -0.14, 0) }], true);
  const fore = mergeGeos([
    { ...geoAt(C(new THREE.BoxGeometry(0.085, 0.28, 0.085), 0xffffff), 0, -0.14, 0) },
    { ...geoAt(C(new THREE.BoxGeometry(0.09, 0.09, 0.1), 0xd8d0c8), 0, -0.32, 0) },
    { ...geoAt(C(new THREE.BoxGeometry(0.07, 0.07, 0.02), 0x3a2a20), 0, -0.38, -0.03) },
  ], true);
  const thigh = mergeGeos([{ ...geoAt(C(new THREE.BoxGeometry(0.14, 0.42, 0.15), 0xffffff), 0, -0.21, 0) }], true);
  const shin = mergeGeos([
    { ...geoAt(C(new THREE.BoxGeometry(0.12, 0.38, 0.13), 0xffffff), 0, -0.19, 0) },
    { ...geoAt(C(new THREE.BoxGeometry(0.12, 0.08, 0.24), 0x383838), 0, -0.42, -0.05) },
  ], true);
  void dark;
  return { torso, pelvis, head, upper, fore, thigh, shin };
}

const PARTS = [
  ['pelvis', 'pelvis', 'pants'],
  ['torso', 'torso', 'shirt'],
  ['head', 'head', 'skin'],
  ['uaL', 'upper', 'shirt'],
  ['uaR', 'upper', 'shirt'],
  ['faL', 'fore', 'skin'],
  ['faR', 'fore', 'skin'],
  ['thL', 'thigh', 'pants'],
  ['thR', 'thigh', 'pants'],
  ['shL', 'shin', 'pants'],
  ['shR', 'shin', 'pants'],
];

const _E = new THREE.Euler();
const _L = new THREE.Matrix4();
const _S = new THREE.Vector3();
const _col = new THREE.Color();
const _v = new THREE.Vector3();

export class HordeRenderer {
  constructor(scene, max = 110) {
    this.max = max;
    const geos = buildCommonGeos();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, map: getTexture('grime') });
    this.meshes = {};
    this.W = {};
    for (const [name, gk] of PARTS) {
      const im = new THREE.InstancedMesh(geos[gk], m, max);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = true;
      for (let i = 0; i < max; i++) im.setColorAt(i, _col.setHex(0xffffff));
      im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
      this.meshes[name] = im;
      this.W[name] = new THREE.Matrix4();
    }
    this.n = 0;
  }

  setVisible(v) {
    for (const k in this.meshes) this.meshes[k].visible = v;
  }

  begin() {
    this.n = 0;
  }

  _set(name, parentW, px, py, pz, rx, ry, rz, order = 'XYZ') {
    _E.set(rx, ry, rz, order);
    _L.makeRotationFromEuler(_E);
    _L.setPosition(px, py, pz);
    const W = this.W[name];
    W.multiplyMatrices(parentW, _L);
    this.meshes[name].setMatrixAt(this.n, W);
    return W;
  }

  draw(z, p) {
    if (this.n >= this.max) return;
    const i = this.n;
    const root = this.W.root || (this.W.root = new THREE.Matrix4());
    _E.set(p.fallX, z.yaw, p.fallZ, 'YXZ');
    root.makeRotationFromEuler(_E);
    const s = z.scale || 1;
    root.scale(_S.set(s, s, s));
    root.setPosition(z.x, z.y + p.rootY, z.z);
    const pel = this._set('pelvis', root, 0, p.hipY, p.hipZ, p.pelvisX, 0, 0);
    const tor = this._set('torso', pel, 0, 0.06, 0, p.torsoX, p.torsoY, p.torsoZ);
    const head = this._set('head', tor, 0, 0.6, 0.0, p.headX, p.headY, p.headZ);
    const uaL = this._set('uaL', tor, -0.255, 0.53, 0, p.armLX, 0, p.armLZ);
    const uaR = this._set('uaR', tor, 0.255, 0.53, 0, p.armRX, 0, p.armRZ);
    this._set('faL', uaL, 0, -0.3, 0, p.elbowL, 0, 0);
    this._set('faR', uaR, 0, -0.3, 0, p.elbowR, 0, 0);
    const thL = this._set('thL', pel, -0.09, -0.04, 0, p.legLX, 0, p.legLZ);
    const thR = this._set('thR', pel, 0.09, -0.04, 0, p.legRX, 0, p.legRZ);
    this._set('shL', thL, 0, -0.42, 0, p.kneeL, 0, 0);
    this._set('shR', thR, 0, -0.42, 0, p.kneeR, 0, 0);
    _v.set(0, 0.14, -0.01).applyMatrix4(head);
    z.hx = _v.x; z.hy = _v.y; z.hz = _v.z;
    _v.set(0, 0.32, 0).applyMatrix4(tor);
    z.bx = _v.x; z.by = _v.y; z.bz = _v.z;
    const M = this.meshes;
    M.pelvis.setColorAt(i, _col.setHex(z.pants));
    M.thL.setColorAt(i, _col);
    M.thR.setColorAt(i, _col);
    M.shL.setColorAt(i, _col);
    M.shR.setColorAt(i, _col);
    M.torso.setColorAt(i, _col.setHex(z.shirt));
    M.uaL.setColorAt(i, z.sleeveless ? _col.setHex(z.skin) : _col);
    M.uaR.setColorAt(i, _col);
    M.head.setColorAt(i, _col.setHex(z.burning > 0 ? 0x3a2a20 : z.skin));
    M.faL.setColorAt(i, _col);
    M.faR.setColorAt(i, _col);
    this.n++;
  }

  end() {
    for (const k in this.meshes) {
      const m = this.meshes[k];
      m.count = this.n;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
  }
}

const P = { fallX: 0, fallZ: 0, rootY: 0, hipY: HIP, hipZ: 0, pelvisX: 0, torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0, headZ: 0, armLX: 0, armLZ: 0, armRX: 0, armRZ: 0, elbowL: 0, elbowR: 0, legLX: 0, legLZ: 0, legRX: 0, legRZ: 0, kneeL: 0, kneeR: 0 };

export function commonPose(z, t) {
  for (const k in P) P[k] = 0;
  P.hipY = HIP;
  const v = z.variant || 0;
  const ph = z.phase || 0;
  const st = z.state;
  if (st === 'dead') {
    const k = Math.min(1, (z.deadT || 0) / 0.55);
    const e = k * k * (3 - 2 * k);
    const dir = z.fallDir || 1;
    P.fallX = dir * e * 1.5;
    P.rootY = 0.08 * e;
    P.hipY = HIP * (1 - e * 0.85);
    P.torsoX = -dir * 0.2 * e;
    P.armLX = 0.4 + e * (dir > 0 ? -1.2 : 2.2);
    P.armRX = 0.2 + e * (dir > 0 ? -0.8 : 2.6);
    P.armLZ = -0.6 * e;
    P.armRZ = 0.7 * e;
    P.legLX = dir * 0.4 * e;
    P.legRZ = 0.3 * e;
    P.kneeL = -0.6 * e;
    P.headY = 0.8 * e * (v % 2 ? 1 : -1);
    return P;
  }
  if (st === 'idle') {
    if (v % 5 === 0) {
      P.hipY = 0.28;
      P.legLX = 1.45; P.legRX = 1.3;
      P.kneeL = -0.3; P.kneeR = -0.9;
      P.torsoX = 0.15 + Math.sin(t * 0.7 + v) * 0.05;
      P.headX = -0.5; P.headZ = 0.3;
      P.armLX = 0.3; P.armRX = 0.5; P.elbowL = 0.4;
      return P;
    }
    const sway = Math.sin(t * 0.9 + v * 1.7);
    P.torsoX = -0.25 + sway * 0.05;
    P.torsoZ = sway * 0.06;
    P.headX = -0.35 + Math.sin(t * 0.5 + v) * 0.15;
    P.headZ = 0.35 * Math.sin(v * 3.1);
    P.armLX = 0.15 + sway * 0.08;
    P.armRX = 0.1 - sway * 0.08;
    P.armLZ = -0.12;
    P.armRZ = 0.12;
    P.kneeL = -0.15; P.kneeR = -0.1;
    P.legLX = 0.08;
    return P;
  }
  const run = Math.min(1, z.run || 0);
  const s = Math.sin(ph);
  P.legLX = s * (0.35 + 0.65 * run);
  P.legRX = -s * (0.35 + 0.65 * run);
  P.kneeL = -Math.max(0, Math.sin(ph + 1.2)) * (0.6 + 0.9 * run) - 0.1;
  P.kneeR = -Math.max(0, Math.sin(ph + 1.2 + Math.PI)) * (0.6 + 0.9 * run) - 0.1;
  P.hipY = HIP - 0.04 * run + Math.abs(Math.cos(ph)) * 0.05 * run;
  P.torsoX = -0.2 - 0.35 * run;
  P.torsoZ = Math.sin(ph) * 0.08;
  P.torsoY = Math.sin(ph) * 0.12 * run;
  P.headX = 0.25 * run - 0.1;
  P.headZ = Math.sin(ph * 0.5 + v) * 0.15;
  if (v % 3 === 0) {
    P.armLX = 1.3 + Math.sin(ph * 1.3) * 0.35;
    P.armRX = 1.1 + Math.cos(ph * 1.1) * 0.35;
    P.elbowL = 0.3; P.elbowR = 0.5;
  } else if (v % 3 === 1) {
    P.armLX = -s * 0.9 * run + 0.3;
    P.armRX = s * 0.9 * run + 0.3;
    P.elbowL = 0.6; P.elbowR = 0.6;
  } else {
    P.armLX = 0.8 + s * 0.5;
    P.armRX = 0.2 - s * 0.7;
    P.armRZ = 0.3;
    P.elbowL = 0.9;
  }
  P.armLZ -= 0.15;
  P.armRZ += 0.15;
  if (st === 'attack') {
    const k = z.atkT || 0;
    const sw = Math.sin(Math.min(1, k) * Math.PI);
    P.armLX = 2.4 - sw * 1.8 * (v % 2 ? 1 : 0.6);
    P.armRX = 2.2 - sw * 1.9 * (v % 2 ? 0.6 : 1);
    P.elbowL = 0.3; P.elbowR = 0.3;
    P.torsoX = -0.45 - sw * 0.2;
  }
  if (st === 'stagger') {
    const k = Math.min(1, z.stagT || 0);
    P.torsoX = 0.45 * (1 - k * 0.5);
    P.armLX = 1.6; P.armLZ = -1.0;
    P.armRX = 1.4; P.armRZ = 1.1;
    P.headX = 0.4;
  }
  if (st === 'climb') {
    P.torsoX = -0.9;
    P.armLX = 2.8; P.armRX = 2.6;
  }
  return P;
}

const eyeGlow = (hex, k = 1.5) => mat(hex, { emissive: hex, emissiveIntensity: k });

export function buildSpecial(type) {
  let r;
  const parts = {};
  if (type === 'leaper') {
    r = buildHumanoid({
      skin: 0x878a7e, shirt: 0x878a7e, pants: 0x262f42, shoes: 0x55584e, eyeMat: eyeGlow(0xffd23a, 2),
      build: { shoulderW: 0.38, hipW: 0.28, torsoH: 0.56, torsoD: 0.2, upper: 0.36, fore: 0.37, thigh: 0.47, shin: 0.49, arm: 0.085, leg: 0.12, head: [0.18, 0.24, 0.22], sleeve: 'none' },
    });
    const rib = mat(0x5a5c52);
    for (let i = 0; i < 4; i++) part(r.torso, G.box(0.34, 0.02, 0.01), rib, 0, 0.18 + i * 0.07, -0.105);
    for (let i = 0; i < 5; i++) part(r.torso, G.cone(0.025, 0.07, 4), mat(0xc8c0a8), 0, 0.1 + i * 0.1, 0.11, -Math.PI / 2);
    const claw = mat(0x2a2620);
    for (const h of [r.handL, r.handR]) for (let i = -1; i <= 1; i++) part(h, G.cone(0.012, 0.1, 4), claw, i * 0.025, -0.13, -0.02, Math.PI);
    part(r.head, G.box(0.19, 0.05, 0.2), mat(0x3a3a34), 0, 0.235, 0.01);
    part(r.head, G.box(0.12, 0.035, 0.02), mat(0x200808), 0, 0.06, -0.112);
  } else if (type === 'spewer') {
    r = buildHumanoid({
      skin: 0xa3a65c, shirt: 0xa3a65c, pants: 0x5a4a30, shoes: 0x3a3a2a, eyeMat: eyeGlow(0xc8ff40, 1.2),
      build: { shoulderW: 0.46, hipW: 0.4, torsoH: 0.56, torsoD: 0.3, upper: 0.27, fore: 0.25, thigh: 0.37, shin: 0.37, arm: 0.15, leg: 0.19, head: [0.17, 0.2, 0.19], sleeve: 'none' },
    });
    r.chest.visible = false;
    const belly = part(r.torso, G.sph(0.42, 14, 10), mat(0xa3a65c, { map: 'grime' }), 0, 0.3, -0.06, 0, 0, 0, 1.05, 0.95, 1);
    parts.belly = belly;
    const pus = mat(0xd8e050, { emissive: 0x9aa020, emissiveIntensity: 0.9 });
    const seeds = [[0.2, 0.4, -0.38], [-0.25, 0.25, -0.36], [0.05, 0.1, -0.45], [-0.1, 0.5, -0.33], [0.32, 0.15, -0.25], [-0.36, 0.42, -0.12], [0.3, 0.55, -0.1], [0.0, 0.62, 0.22], [-0.2, 0.2, 0.32]];
    for (const [x, y, z] of seeds) part(r.torso, G.sph(0.045 + Math.abs(x) * 0.08, 6, 5), pus, x, y, z);
    part(r.head, G.box(0.12, 0.04, 0.02), mat(0x302a08), 0, 0.05, -0.1);
  } else if (type === 'strangler') {
    r = buildHumanoid({
      skin: 0x6e6072, shirt: 0x2c2a30, pants: 0x1e1c22, shoes: 0x1a1a1a, eyeMat: eyeGlow(0xff5a2a, 1.4), scale: 1.12,
      build: { shoulderW: 0.4, hipW: 0.28, torsoH: 0.6, torsoD: 0.2, upper: 0.34, fore: 0.34, thigh: 0.48, shin: 0.48, arm: 0.085, leg: 0.12, head: [0.19, 0.25, 0.22], sleeve: 'short' },
    });
    part(r.torso, G.box(0.2, 0.26, 0.04), mat(0x4a0a10, { emissive: 0x200204 }), 0, 0.32, -0.1);
    parts.coil = part(r.torso, G.torus(0.07, 0.025, 6, 12), mat(0xa04a5a), 0, 0.32, -0.13);
    const spore = mat(0x9a8a4a, { emissive: 0x2a2408 });
    for (const [x, y, s] of [[0.1, 0.45, 0.11], [-0.12, 0.38, 0.09], [0.02, 0.22, 0.08], [0.16, 0.25, 0.06]]) part(r.torso, G.sph(s, 8, 6), spore, x, y, 0.12);
    part(r.head, G.sph(0.08, 6, 5), spore, 0.09, 0.2, 0.05);
  } else if (type === 'rammer') {
    r = buildHumanoid({
      skin: 0x8a5a48, shirt: 0x8a5a48, pants: 0x3a3028, shoes: 0x2a2018, eyeMat: eyeGlow(0xff3020, 1.6), scale: 1.18,
      build: { shoulderW: 0.56, hipW: 0.36, torsoH: 0.62, torsoD: 0.32, upper: 0.34, fore: 0.33, thigh: 0.42, shin: 0.42, arm: 0.17, leg: 0.18, head: [0.2, 0.22, 0.22], sleeve: 'none' },
    });
    const bone = mat(0xd6c9a8, { map: 'concrete' });
    part(r.armL, G.dode(0.17), bone, -0.03, 0.02, 0, 0.3, 0.2, 0);
    part(r.armR, G.dode(0.17), bone, 0.03, 0.02, 0, 0.1, 0.5, 0);
    part(r.torso, G.box(0.5, 0.18, 0.36), bone, 0, 0.55, 0.0);
    part(r.head, G.cone(0.08, 0.18, 4), bone, 0, 0.2, -0.08, -1.2);
    part(r.head, G.box(0.06, 0.06, 0.22), bone, 0, 0.26, 0.02);
    part(r.torso, G.box(0.46, 0.3, 0.02), mat(0x5a2a20), 0, 0.25, -0.165);
  } else if (type === 'corroder') {
    r = buildHumanoid({
      skin: 0x8a9a6a, shirt: 0x4a4a3a, pants: 0x3a3a2c, shoes: 0x2a2a20, eyeMat: eyeGlow(0x88ff44, 1.6), scale: 0.95,
      build: { shoulderW: 0.36, hipW: 0.3, torsoH: 0.5, torsoD: 0.22, upper: 0.3, fore: 0.3, thigh: 0.42, shin: 0.42, arm: 0.08, leg: 0.12, head: [0.17, 0.22, 0.2], sleeve: 'none' },
    });
    parts.sac = part(r.torso, G.sph(0.32, 14, 10), mat(0x66ee22, { standard: true, rough: 0.2, emissive: 0x2a7a08, emissiveIntensity: 1.4, transparent: true, opacity: 0.85, depthWrite: true }), 0, 0.42, 0.32);
    part(r.torso, G.sph(0.22, 10, 8), mat(0x2a5a10, { emissive: 0x145a04 }), 0, 0.42, 0.32);
    part(r.head, G.box(0.1, 0.06, 0.02), mat(0x66ff22, { emissive: 0x44cc11, emissiveIntensity: 1.5 }), 0, 0.05, -0.1);
  } else if (type === 'brute') {
    r = buildHumanoid({
      skin: 0x9a6452, shirt: 0x9a6452, pants: 0x2a2620, shoes: 0x3a2a20, eyeMat: eyeGlow(0xff4a1a, 1.8), scale: 1.55,
      build: { shoulderW: 0.78, hipW: 0.42, torsoH: 0.66, torsoD: 0.42, upper: 0.42, fore: 0.44, thigh: 0.38, shin: 0.36, arm: 0.24, leg: 0.22, head: [0.2, 0.2, 0.22], neck: 0.0, sleeve: 'none' },
    });
    r.neck.position.z = -0.08;
    r.neck.position.y -= 0.08;
    const bone = mat(0xcfc2a2, { map: 'concrete' });
    part(r.torso, G.box(0.7, 0.2, 0.44), mat(0x8a5444, { map: 'grime' }), 0, 0.6, 0.02);
    part(r.torso, G.box(0.5, 0.12, 0.05), bone, 0, 0.4, 0.215);
    part(r.torso, G.box(0.4, 0.1, 0.05), bone, 0, 0.25, 0.215);
    for (const h of [r.handL, r.handR]) part(h, G.box(0.26, 0.24, 0.26), mat(0x8a5444), 0, -0.1, 0);
    const iron = mat(0x3a3a3c, { standard: true, metal: 0.8, rough: 0.5 });
    part(r.elbowL, G.torus(0.14, 0.03, 6, 10), iron, 0, -0.38, 0, Math.PI / 2);
    part(r.elbowR, G.torus(0.14, 0.03, 6, 10), iron, 0, -0.38, 0, Math.PI / 2);
    part(r.elbowR, G.box(0.04, 0.25, 0.04), iron, 0.12, -0.5, 0, 0, 0, 0.3);
    parts.rock = part(r.handR, G.dode(0.32), mat(0x6a6660, { map: 'concrete' }), 0, -0.3, -0.1);
    parts.rock.visible = false;
  } else if (type === 'weeper') {
    r = buildHumanoid({
      skin: 0xd8d4c8, shirt: 0xc4c0b2, pants: 0xc4c0b2, shoes: 0xd0ccc0, eyeMat: null, scale: 1.0,
      build: { shoulderW: 0.34, hipW: 0.3, torsoH: 0.54, torsoD: 0.2, upper: 0.32, fore: 0.32, thigh: 0.44, shin: 0.44, arm: 0.07, leg: 0.11, head: [0.18, 0.23, 0.21], sleeve: 'none' },
    });
    const eye = mat(0x66aaff, { emissive: 0x3388ff, emissiveIntensity: 2 }).clone();
    parts.eyeMat = eye;
    r.head.children.forEach((c) => {
      if (c.geometry && c.geometry.parameters && c.geometry.parameters.height === 0.028) c.material = eye;
    });
    const cloth = mat(0xc8c4b6, { map: 'cloth', side: 'double' });
    part(r.head, G.cone(0.2, 0.42, 7, true), cloth, 0, 0.18, 0.075);
    part(r.torso, G.cone(0.42, 1.0, 8, true), cloth, 0, 0.1, 0.02, 0, 0.3);
    part(r.hips, G.cone(0.48, 0.7, 8, true), cloth, 0, -0.3, 0, Math.PI, 0.2);
    const bone = mat(0xf0ece0);
    for (const h of [r.handL, r.handR]) for (let i = -1.5; i <= 1.5; i++) part(h, G.box(0.012, 0.16, 0.012), bone, i * 0.02, -0.15, -0.02);
    parts.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0x5599ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    parts.glow.scale.set(1.6, 1.6, 1.6);
    parts.glow.position.set(0, 0.15, -0.12);
    r.head.add(parts.glow);
  }
  setShadows(r.root, true, false);
  r.type = type;
  r.parts = parts;
  return r;
}

export function poseSpecial(r, type, s, t) {
  resetPose(r);
  const ph = s.phase || 0;
  const run = Math.min(1, s.run || 0);
  const st = s.state;
  if (st === 'dead') {
    const k = Math.min(1, (s.deadT || 0) / 0.6);
    const e = k * k * (3 - 2 * k);
    r.body.rotation.x = e * 1.5 * (s.fallDir || 1);
    r.body.position.y = 0.1 * e;
    r.armL.rotation.x = 2 * e; r.armR.rotation.x = 1.6 * e;
    r.armL.rotation.z = -0.5 * e; r.armR.rotation.z = 0.6 * e;
    return;
  }
  walkLegs(r, ph, run * (type === 'spewer' ? 0.6 : 1), 0);
  if (type === 'leaper') {
    if (st === 'leap') {
      r.torso.rotation.x = -1.2;
      r.armL.rotation.x = 2.9; r.armR.rotation.x = 2.9;
      r.legL.rotation.x = -0.6; r.legR.rotation.x = -0.4;
      r.kneeL.rotation.x = -0.4; r.kneeR.rotation.x = -0.8;
      r.head.rotation.x = 0.9;
    } else if (st === 'pin') {
      r.hips.position.y = 0.5;
      r.torso.rotation.x = -1.0;
      r.legL.rotation.x = 1.4; r.legR.rotation.x = 1.4;
      r.kneeL.rotation.x = -2.2; r.kneeR.rotation.x = -2.2;
      r.armL.rotation.x = 1.2 + Math.sin(t * 18) * 0.9;
      r.armR.rotation.x = 1.2 + Math.sin(t * 18 + Math.PI) * 0.9;
      r.head.rotation.x = 0.6;
    } else {
      r.hips.position.y = 0.55 + run * 0.1;
      r.torso.rotation.x = -1.05;
      r.legL.rotation.x = 1.3 + Math.sin(ph) * 0.5 * run; r.legR.rotation.x = 1.3 - Math.sin(ph) * 0.5 * run;
      r.kneeL.rotation.x = -2.1; r.kneeR.rotation.x = -2.1;
      r.armL.rotation.x = 1.0 + Math.sin(ph + Math.PI) * 0.5 * run; r.armR.rotation.x = 1.0 + Math.sin(ph) * 0.5 * run;
      r.elbowL.rotation.x = 0.1; r.elbowR.rotation.x = 0.1;
      r.head.rotation.x = 0.95;
      if (st === 'crouch') {
        r.hips.position.y = 0.42;
        r.head.rotation.x = 1.1;
      }
    }
  } else if (type === 'spewer') {
    r.torso.rotation.z = Math.sin(ph) * 0.1;
    r.armL.rotation.z = -0.7; r.armR.rotation.z = 0.7;
    r.armL.rotation.x = 0.3 + Math.sin(ph) * 0.2; r.armR.rotation.x = 0.3 - Math.sin(ph) * 0.2;
    if (r.parts.belly) {
      const b = 1 + Math.sin(t * 3) * 0.03;
      r.parts.belly.scale.set(1.05 * b, 0.95 * b, b);
    }
    if (st === 'attack') {
      r.torso.rotation.x = -0.35;
      r.head.rotation.x = 0.4;
      r.armL.rotation.x = -0.4; r.armR.rotation.x = -0.4;
    }
  } else if (type === 'strangler') {
    r.torso.rotation.x = -0.45;
    r.head.rotation.x = 0.35;
    r.armL.rotation.x = 0.4 + Math.sin(ph) * 0.3 * run; r.armR.rotation.x = 0.4 - Math.sin(ph) * 0.3 * run;
    r.armL.rotation.z = -0.15; r.armR.rotation.z = 0.15;
    if (st === 'attack' || st === 'pull' || st === 'choke') {
      r.torso.rotation.x = -0.2;
      r.armL.rotation.x = 1.2; r.armR.rotation.x = 1.0;
      r.armL.rotation.z = 0.3; r.armR.rotation.z = -0.3;
      if (r.parts.coil) r.parts.coil.visible = false;
    } else if (r.parts.coil) r.parts.coil.visible = true;
  } else if (type === 'rammer') {
    r.torso.rotation.x = -0.3 - run * 0.3;
    r.armL.rotation.x = 0.4 + Math.sin(ph) * 0.6 * run; r.armR.rotation.x = 0.4 - Math.sin(ph) * 0.6 * run;
    r.armL.rotation.z = -0.25; r.armR.rotation.z = 0.25;
    if (st === 'charge' || st === 'carry') {
      r.torso.rotation.x = -0.9;
      r.head.rotation.x = -0.1;
      r.armL.rotation.x = -0.6; r.armR.rotation.x = st === 'carry' ? 1.6 : -0.6;
      r.elbowR.rotation.x = st === 'carry' ? 1.2 : 0;
    } else if (st === 'pummel') {
      const k = Math.sin(t * 7);
      r.torso.rotation.x = -0.4 - k * 0.5;
      r.armR.rotation.x = 2.6 - (k + 1) * 1.2;
      r.armL.rotation.x = 0.5;
      r.legL.rotation.x = 0.4; r.kneeL.rotation.x = -0.6;
    }
  } else if (type === 'corroder') {
    r.torso.rotation.x = -0.6;
    r.head.rotation.x = 0.5;
    r.armL.rotation.x = 0.5 + Math.sin(ph) * 0.4 * run; r.armR.rotation.x = 0.5 - Math.sin(ph) * 0.4 * run;
    r.armL.rotation.z = -0.3; r.armR.rotation.z = 0.3;
    if (r.parts.sac) {
      const b = 1 + Math.sin(t * 4) * 0.05;
      r.parts.sac.scale.set(b, b, b);
    }
    if (st === 'attack') {
      r.torso.rotation.x = 0.1;
      r.head.rotation.x = 0.7;
    }
  } else if (type === 'brute') {
    r.torso.rotation.x = -0.35 - run * 0.2;
    r.torso.rotation.y = Math.sin(ph) * 0.15 * run;
    r.armL.rotation.x = 0.3 + Math.sin(ph + Math.PI) * 0.7 * run; r.armR.rotation.x = 0.3 + Math.sin(ph) * 0.7 * run;
    r.armL.rotation.z = -0.35; r.armR.rotation.z = 0.35;
    r.elbowL.rotation.x = 0.4; r.elbowR.rotation.x = 0.4;
    r.head.rotation.x = 0.3;
    if (r.parts.rock) r.parts.rock.visible = st === 'throw';
    if (st === 'attack') {
      const k = Math.sin(Math.min(1, s.atkT || 0) * Math.PI);
      r.armR.rotation.x = 0.3 + k * 2.2;
      r.armR.rotation.z = 0.35 - k * 0.6;
      r.torso.rotation.y = -0.5 * k;
    } else if (st === 'throw') {
      const k = Math.min(1, s.atkT || 0);
      r.armR.rotation.x = k < 0.7 ? 3.0 : 3.0 - (k - 0.7) * 8;
      r.armL.rotation.x = k < 0.7 ? 2.6 : 1.0;
      r.torso.rotation.x = k < 0.7 ? 0.1 : -0.5;
    }
  } else if (type === 'weeper') {
    if (st === 'idle') {
      r.hips.position.y = 0.32;
      r.legL.rotation.x = 1.6; r.legR.rotation.x = 1.5;
      r.kneeL.rotation.x = -2.5; r.kneeR.rotation.x = -2.5;
      const rock = Math.sin(t * 1.4) * 0.12;
      r.torso.rotation.x = -0.7 + rock;
      r.head.rotation.x = -0.4;
      r.armL.rotation.x = 1.9; r.armR.rotation.x = 1.9;
      r.armL.rotation.z = 0.5; r.armR.rotation.z = -0.5;
      r.elbowL.rotation.x = 1.9; r.elbowR.rotation.x = 1.9;
    } else {
      r.torso.rotation.x = -0.75;
      r.head.rotation.x = 0.6;
      r.armL.rotation.x = 1.3 + Math.sin(ph) * 0.6; r.armR.rotation.x = 1.3 - Math.sin(ph) * 0.6;
      r.armL.rotation.z = -0.5; r.armR.rotation.z = 0.5;
      if (st === 'attack') {
        r.armL.rotation.x = 2.5 - Math.abs(Math.sin(t * 16)) * 2;
        r.armR.rotation.x = 2.5 - Math.abs(Math.cos(t * 16)) * 2;
      }
    }
    if (r.parts.eyeMat) {
      const a = Math.min(1, s.anger || 0);
      const c = new THREE.Color(0x3388ff).lerp(new THREE.Color(0xff2a10), a);
      r.parts.eyeMat.emissive.copy(c);
      r.parts.eyeMat.color.copy(c);
      if (r.parts.glow) {
        r.parts.glow.material.color.copy(c);
        r.parts.glow.material.opacity = 0.3 + a * 0.6;
      }
    }
  }
  if (st === 'stagger') {
    r.torso.rotation.x = 0.4;
    r.armL.rotation.z = -1.0; r.armR.rotation.z = 1.0;
  }
}
