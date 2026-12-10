import * as THREE from 'three';
import { buildSurvivor, setSurvivorWeapon, poseSurvivor, LOOKS } from '../models/survivors.js';
import { WEAPONS } from './data.js';
import { labelCanvas } from '../core/textures.js';

export const F = { crouch: 1, down: 2, dead: 4, flash: 8, biled: 16, reviving: 32, healing: 64, air: 128, bw: 256, walking: 512, moving: 1024, fire: 2048 };

export function encodeSurv(o) {
  return [
    Math.round(o.t || 0), o.x.toFixed(2), o.y.toFixed(2), o.z.toFixed(2), o.yaw.toFixed(3), o.pitch.toFixed(3), o.weapon || '',
    Math.ceil(o.hp), Math.ceil(o.temp || 0), o.maxHp, o.flags | 0, o.shots | 0, o.sw | 0, o.shv | 0, o.rev || '', Math.ceil(o.downHp || 0), o.items || '--',
    (o.vx || 0).toFixed(1), (o.vz || 0).toFixed(1), o.downCount | 0,
  ].join('|');
}

export function decodeSurv(s) {
  const a = s.split('|');
  if (a.length < 19) return null;
  return {
    t: +a[0], x: +a[1], y: +a[2], z: +a[3], yaw: +a[4], pitch: +a[5], weapon: a[6], hp: +a[7], temp: +a[8], maxHp: +a[9], flags: +a[10],
    shots: +a[11], sw: +a[12], shv: +a[13], rev: a[14], downHp: +a[15], items: a[16], vx: +a[17], vz: +a[18], downCount: +(a[19] || 0),
  };
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function sampleBuffer(buf, now, delay = 110) {
  if (!buf.length) return null;
  const rt = now - delay;
  if (buf.length === 1 || rt <= buf[0].rt) return buf[0];
  for (let i = buf.length - 1; i > 0; i--) {
    const a = buf[i - 1], b = buf[i];
    if (rt >= a.rt && rt <= b.rt) {
      const k = (rt - a.rt) / Math.max(1, b.rt - a.rt);
      return { ...b, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: lerpAngle(a.yaw, b.yaw, k), pitch: a.pitch + (b.pitch - a.pitch) * k };
    }
  }
  return buf[buf.length - 1];
}

const _v = new THREE.Vector3();
const _q = new THREE.Vector3();

export class Avatars {
  constructor(game) {
    this.g = game;
    this.map = new Map();
    const bg = new THREE.ConeGeometry(1.7, 11, 16, 1, true);
    bg.translate(0, -5.5, 0);
    bg.rotateX(-Math.PI / 2);
    this.beamGeo = bg;
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  }

  _tag(a, name, hp, cls) {
    const key = name + '|' + Math.round(hp / 10) + '|' + cls;
    if (a.tagKey === key) return;
    a.tagKey = key;
    const col = hp > 39 ? '#7dff7a' : hp > 19 ? '#ffd23a' : '#ff4a3a';
    const c = labelCanvas(name, col);
    if (a.tag.material.map) a.tag.material.map.dispose();
    a.tag.material.map = new THREE.CanvasTexture(c);
    a.tag.material.map.colorSpace = THREE.SRGBColorSpace;
    a.tag.material.needsUpdate = true;
  }

  ensure(s) {
    let a = this.map.get(s.id);
    if (a && a.cls !== s.cls) {
      this.remove(s.id);
      a = null;
    }
    if (!a) {
      const rig = buildSurvivor(s.cls);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true }));
      tag.scale.set(1.1, 0.28, 1);
      tag.renderOrder = 10;
      const beam = new THREE.Mesh(this.beamGeo, this.beamMat);
      beam.renderOrder = 4;
      this.g.engine.scene.add(rig.root);
      this.g.engine.scene.add(tag);
      this.g.engine.scene.add(beam);
      a = { id: s.id, cls: s.cls, rig, tag, beam, phase: 0, shots: s.shots, sw: s.sw, shv: s.shv, swingT: -1, shoveT: -1, fireT: 0, tagKey: '' };
      this.map.set(s.id, a);
    }
    return a;
  }

  remove(id) {
    const a = this.map.get(id);
    if (!a) return;
    const sc = this.g.engine.scene;
    sc.remove(a.rig.root);
    sc.remove(a.tag);
    sc.remove(a.beam);
    this.map.delete(id);
  }

  clear() {
    for (const id of [...this.map.keys()]) this.remove(id);
  }

  update(dt, t) {
    const g = this.g;
    const seen = new Set();
    for (const s of g.survivors) {
      if (s.isLocal) continue;
      seen.add(s.id);
      const a = this.ensure(s);
      const r = a.rig;
      r.root.position.set(s.x, s.y, s.z);
      r.root.rotation.y = s.yaw;
      setSurvivorWeapon(r, s.dead ? null : s.weapon);
      const sp = Math.hypot(s.vx || 0, s.vz || 0);
      a.phase += dt * sp * 1.7;
      const pin = g.zombies.pinnerOf(s.id);
      let state = 'normal';
      if (s.dead) state = 'dead';
      else if (pin) state = pin.state === 'pull' ? 'dragged' : pin.state === 'carry' ? 'carried' : 'pinned';
      else if (s.down) state = 'down';
      else if (s.reviving) state = 'reviving';
      else if (s.healing) state = 'healing';
      if (s.shots !== a.shots) {
        const n = s.shots - a.shots;
        a.shots = s.shots;
        if (n > 0 && n < 30 && !s.dead) this._shot(s, a);
      }
      if (s.sw !== a.sw) {
        a.sw = s.sw;
        a.swingT = 0;
        g.audio.play('swing', s, 0.8);
      }
      if (s.shv !== a.shv) {
        a.shv = s.shv;
        a.shoveT = 0;
        g.audio.play('shove', s, 0.6);
      }
      if (a.swingT >= 0) { a.swingT += dt / 0.45; if (a.swingT > 1) a.swingT = -1; }
      if (a.shoveT >= 0) { a.shoveT += dt / 0.35; if (a.shoveT > 1) a.shoveT = -1; }
      a.fireT = Math.max(0, a.fireT - dt * 8);
      poseSurvivor(r, { state, pitch: s.pitch, move: Math.min(1, sp / 6), phase: a.phase, crouch: s.crouch, air: s.air, weapon: s.weapon, swing: a.swingT >= 0 ? a.swingT : 0, shove: a.shoveT >= 0 ? a.shoveT : 0, fire: a.fireT }, t);
      const hp = s.down ? 10 : s.hp + s.temp;
      this._tag(a, s.name, hp, s.cls);
      a.tag.visible = !s.dead || true;
      a.tag.position.set(s.x, s.y + (s.dead || s.down || pin ? 1.0 : 2.15), s.z);
      a.tag.material.opacity = s.dead ? 0.45 : 1;
      a.beam.visible = !!s.flash && !s.dead;
      if (a.beam.visible) {
        const ey = s.y + (s.down ? 0.7 : s.crouch ? 1.05 : 1.5);
        a.beam.position.set(s.x - Math.sin(s.yaw) * 0.25, ey, s.z - Math.cos(s.yaw) * 0.25);
        a.beam.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
      }
      s.headX = s.x; s.headY = s.y + (s.down ? 0.7 : s.crouch ? 1.1 : 1.55); s.headZ = s.z;
    }
    for (const id of [...this.map.keys()]) if (!seen.has(id)) this.remove(id);
  }

  _shot(s, a) {
    const g = this.g;
    const w = WEAPONS[s.weapon];
    if (!w || w.type === 'melee' || w.type === 'chainsaw' || w.type === 'throw') return;
    a.fireT = 1;
    const fx = -Math.sin(s.yaw) * Math.cos(s.pitch), fy = Math.sin(s.pitch), fz = -Math.cos(s.yaw) * Math.cos(s.pitch);
    let mx = s.x + fx * 0.7 - Math.cos(s.yaw) * 0.18, my = s.y + (s.down ? 0.75 : s.crouch ? 1.05 : 1.42) + fy * 0.7, mz = s.z + fz * 0.7 + Math.sin(s.yaw) * 0.18;
    const m = a.rig.muzzle;
    if (m) {
      m.getWorldPosition(_v);
      mx = _v.x; my = _v.y; mz = _v.z;
    }
    g.effects.muzzle(mx, my, mz, w.type === 'shotgun' || w.type === 'sniper' ? 1.4 : 1);
    const hit = g.world.collision.raycast(mx, my, mz, fx, fy, fz, 60, 'shoot', true);
    const len = hit ? hit.t : 60;
    if (Math.random() < 0.6) g.effects.tracer(mx, my, mz, mx + fx * len, my + fy * len, mz + fz * len);
    if (hit && Math.random() < 0.4) g.effects.impact(hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz);
    g.audio.play(w.sound, { x: mx, y: my, z: mz }, 0.9);
    if (g.isHost && !s.isBot) g.addNoise(s.x, s.z, w.quiet ? 10 : 30, s.id);
  }

  rayTest(ox, oy, oz, dx, dy, dz, maxT, skipDead = true) {
    let best = null, bt = maxT;
    for (const s of this.g.survivors) {
      if (s.isLocal || (skipDead && s.dead)) continue;
      const top = s.dead || s.down ? 0.6 : s.crouch ? 1.2 : 1.75;
      const t = this.g.zombies._rayCapsule(ox, oy, oz, dx, dy, dz, s.x, s.y + 0.25, s.z, s.x, s.y + top, s.z, s.dead || s.down ? 0.5 : 0.33);
      if (t >= 0 && t < bt) {
        bt = t;
        best = s;
      }
    }
    return best ? { s: best, t: bt } : null;
  }
}
