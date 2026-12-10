import * as THREE from 'three';
import { G, mat, part, pivot } from './kit.js';

export function buildHumanoid(o) {
  const B = Object.assign(
    { shoulderW: 0.42, hipW: 0.32, torsoH: 0.58, torsoD: 0.24, upper: 0.3, fore: 0.27, thigh: 0.44, shin: 0.44, arm: 0.11, leg: 0.15, head: [0.21, 0.25, 0.23], neck: 0.06, sleeve: 'short', handCol: null },
    o.build || {}
  );
  const M = {
    skin: mat(o.skin ?? 0xc89070),
    shirt: mat(o.shirt ?? 0x555555, o.shirtMap ? { map: o.shirtMap } : {}),
    pants: mat(o.pants ?? 0x333344, o.pantsMap ? { map: o.pantsMap } : {}),
    shoes: mat(o.shoes ?? 0x1a1a1a),
    eye: o.eyeMat || mat(0x111111),
    sleeve: mat(o.sleeve ?? o.shirt ?? 0x555555),
  };
  const root = new THREE.Group();
  const body = pivot(root);
  body.scale.setScalar(o.scale || 1);
  const hipY = B.thigh + B.shin + 0.05;
  const hips = pivot(body, 0, hipY, 0);
  part(hips, G.box(B.hipW, 0.17, B.torsoD * 0.95), M.pants, 0, 0.02, 0);
  const torso = pivot(hips, 0, 0.07, 0);
  const chest = part(torso, G.box(B.shoulderW, B.torsoH, B.torsoD), M.shirt, 0, B.torsoH / 2, 0);
  const neck = pivot(torso, 0, B.torsoH, 0);
  part(neck, G.box(0.1, B.neck + 0.03, 0.1), M.skin, 0, B.neck / 2, 0);
  const head = pivot(neck, 0, B.neck, 0);
  const [hw, hh, hd] = B.head;
  const headMesh = part(head, G.box(hw, hh, hd), M.skin, 0, hh / 2, 0);
  part(head, G.box(0.042, 0.028, 0.02), M.eye, -0.05, hh * 0.56, -hd / 2 - 0.004);
  part(head, G.box(0.042, 0.028, 0.02), M.eye, 0.05, hh * 0.56, -hd / 2 - 0.004);
  part(head, G.box(0.032, 0.05, 0.03), M.skin, 0, hh * 0.42, -hd / 2 - 0.01);
  part(head, G.box(0.03, 0.06, 0.05), M.skin, -hw / 2 - 0.01, hh * 0.5, 0);
  part(head, G.box(0.03, 0.06, 0.05), M.skin, hw / 2 + 0.01, hh * 0.5, 0);

  const shY = B.torsoH - 0.07, shX = B.shoulderW / 2 + B.arm / 2;
  const mkArm = (side) => {
    const a = pivot(torso, side * shX, shY, 0);
    part(a, G.box(B.arm * 1.15, 0.12, B.arm * 1.15), M.shirt, 0, -0.03, 0);
    part(a, G.box(B.arm, B.upper, B.arm), B.sleeve === 'none' ? M.skin : M.sleeve, 0, -B.upper / 2, 0);
    const e = pivot(a, 0, -B.upper, 0);
    part(e, G.box(B.arm * 0.9, B.fore, B.arm * 0.9), B.sleeve === 'long' ? M.sleeve : M.skin, 0, -B.fore / 2, 0);
    const h = pivot(e, 0, -B.fore, 0);
    part(h, G.box(0.085, 0.1, 0.1), B.handCol ? mat(B.handCol) : M.skin, 0, -0.045, 0);
    return [a, e, h];
  };
  const [armL, elbowL, handL] = mkArm(-1);
  const [armR, elbowR, handR] = mkArm(1);
  const mkLeg = (side) => {
    const l = pivot(hips, side * B.hipW * 0.27, -0.03, 0);
    part(l, G.box(B.leg, B.thigh, B.leg * 1.05), M.pants, 0, -B.thigh / 2, 0);
    const k = pivot(l, 0, -B.thigh, 0);
    part(k, G.box(B.leg * 0.88, B.shin - 0.06, B.leg * 0.9), o.shinMat || M.pants, 0, -(B.shin - 0.06) / 2, 0);
    part(k, G.box(B.leg * 0.95, 0.08, 0.25), M.shoes, 0, -B.shin + 0.04, -0.05);
    return [l, k];
  };
  const [legL, kneeL] = mkLeg(-1);
  const [legR, kneeR] = mkLeg(1);
  const gunMount = pivot(handR, 0, -0.06, -0.01);
  gunMount.rotation.x = -Math.PI / 2;
  return { root, body, hips, torso, chest, neck, head, headMesh, armL, armR, elbowL, elbowR, handL, handR, legL, legR, kneeL, kneeR, gunMount, B, M, hipY, scale: o.scale || 1 };
}

export function resetPose(r) {
  for (const k of ['torso', 'neck', 'head', 'armL', 'armR', 'elbowL', 'elbowR', 'legL', 'legR', 'kneeL', 'kneeR', 'handL', 'handR']) r[k].rotation.set(0, 0, 0);
  r.body.rotation.set(0, 0, 0);
  r.body.position.set(0, 0, 0);
  r.hips.position.y = r.hipY;
  r.hips.position.z = 0;
}

export function walkLegs(r, phase, amt, crouch = 0) {
  const s = Math.sin(phase);
  r.legL.rotation.x = s * 0.75 * amt + crouch * 1.2;
  r.legR.rotation.x = -s * 0.75 * amt + crouch * 1.2;
  r.kneeL.rotation.x = -Math.max(0, Math.sin(phase + 1.2)) * 1.1 * amt - crouch * 1.9;
  r.kneeR.rotation.x = -Math.max(0, Math.sin(phase + 1.2 + Math.PI)) * 1.1 * amt - crouch * 1.9;
  r.hips.position.y = r.hipY - crouch * 0.38 + Math.abs(Math.cos(phase)) * 0.045 * amt;
}
