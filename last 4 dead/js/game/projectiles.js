import * as THREE from 'three';
import { buildWeapon } from '../models/weapons.js';
import { G, mat } from '../models/kit.js';
import { getTexture } from '../core/textures.js';
import { rand } from '../core/util.js';

const STEP = 1 / 60;

export class Projectiles {
  constructor(game) {
    this.g = game;
    this.scene = game.engine.scene;
    this.list = [];
    this.areas = [];
    this.acc = 0;
    this.flameMat = new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0xff9a40, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  }

  _mesh(kind) {
    if (kind === 'pipebomb' || kind === 'molotov' || kind === 'bilejar') {
      const m = buildWeapon(kind);
      if (kind === 'molotov') {
        const f = new THREE.Sprite(this.flameMat);
        f.scale.set(0.35, 0.5, 1);
        f.position.set(0, 0.27, 0);
        m.add(f);
      }
      return m;
    }
    if (kind === 'grenade') return new THREE.Mesh(G.cyl(0.03, 0.03, 0.09, 8), mat(0x6a6a30, { standard: true, metal: 0.5, rough: 0.5 }));
    if (kind === 'rock') return new THREE.Mesh(G.dode(0.38), mat(0x6a6660, { map: 'concrete' }));
    const m = new THREE.Mesh(G.sph(0.17, 8, 6), mat(0x88ff33, { emissive: 0x66dd11, emissiveIntensity: 1.6 }));
    return m;
  }

  spawn(kind, x, y, z, vx, vy, vz, by, extra = {}) {
    const p = { kind, x, y, z, vx, vy, vz, by, t: 0, fuse: kind === 'pipebomb' ? 6 : 0, beep: 0, rest: false, bounces: 0, done: false, extra, mesh: this._mesh(kind) };
    p.mesh.position.set(x, y, z);
    this.scene.add(p.mesh);
    this.list.push(p);
    const A = this.g.audio;
    if (kind === 'rock') A.play('rock', p);
    else if (kind === 'acid') A.play('spit', p);
    else if (kind === 'grenade') A.play('glauncher', p);
    else A.play('throw', p);
    return p;
  }

  update(dt) {
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 6) {
      this.acc -= STEP;
      n++;
      this._step(STEP);
    }
    if (n >= 6) this.acc = 0;
    const E = this.g.effects;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.done) {
        this.scene.remove(p.mesh);
        this.list.splice(i, 1);
        continue;
      }
      p.mesh.position.set(p.x, p.y, p.z);
      if (!p.rest) {
        p.mesh.rotation.x += dt * 9;
        p.mesh.rotation.z += dt * 5;
      }
      if (p.kind === 'pipebomb') {
        p.beep -= dt;
        const rate = Math.max(0.08, p.fuse / 10);
        if (p.beep <= 0) {
          p.beep = rate;
          this.g.audio.play('beep', p);
          const l = p.mesh.userData.light;
          if (l) l.visible = true;
          E.add.emit(p.x, p.y + 0.1, p.z, 0, 0, 0, 0.08, 0.35, 0xff3020, 1);
        }
      } else if (p.kind === 'molotov' && Math.random() < dt * 30) E.add.emit(p.x, p.y + 0.15, p.z, rand(-0.3, 0.3), rand(0.5, 1.5), rand(-0.3, 0.3), 0.3, 0.25, 0xff8a30, 0.9);
      else if (p.kind === 'acid' && Math.random() < dt * 40) E.add.emit(p.x, p.y, p.z, rand(-0.3, 0.3), rand(-0.5, 0.5), rand(-0.3, 0.3), 0.4, 0.18, 0x88ff33, 0.9, 3);
      else if (p.kind === 'grenade' && Math.random() < dt * 40) E.normal.emit(p.x, p.y, p.z, 0, 0.2, 0, 0.6, 0.2, 0x8a8a88, 0.4, -0.2, 0.5, 0.6);
    }
    this._areas(dt);
  }

  _step(h) {
    const C = this.g.world.collision;
    for (const p of this.list) {
      if (p.done) continue;
      p.t += h;
      if (p.kind === 'pipebomb') {
        p.fuse -= h;
        if (p.fuse <= 0) {
          p.done = true;
          const k = this.g.explosiveMult(p.by);
          this.explode(p.x, p.y, p.z, 6.5 * k, 600 * k, p.by, 'pipebomb');
          continue;
        }
      }
      if (p.t > 14) { p.done = true; continue; }
      if (p.rest) continue;
      const grav = p.kind === 'grenade' ? 7 : p.kind === 'rock' ? 15 : 18;
      p.vy -= grav * h;
      const sx = p.vx * h, sy = p.vy * h, sz = p.vz * h;
      const len = Math.hypot(sx, sy, sz);
      if (len < 1e-6) continue;
      const rad = p.kind === 'rock' ? 0.38 : 0.08;
      const hit = C.raycast(p.x, p.y, p.z, sx / len, sy / len, sz / len, len + rad, 'shoot', true);
      if (p.kind === 'rock' && this.g.rockHit(p)) {
        p.done = true;
        this._impact(p, p);
        continue;
      }
      if (p.kind === 'grenade' && p.t > 0.04 && this.g.zombies.anyNear(p.x, p.y, p.z, 0.75)) {
        p.done = true;
        this._impact(p, { x: p.x, y: p.y, z: p.z, nx: 0, ny: 1, nz: 0 });
        continue;
      }
      if (hit) {
        if (p.kind === 'pipebomb') {
          const dot = p.vx * hit.nx + p.vy * hit.ny + p.vz * hit.nz;
          p.vx = (p.vx - 2 * dot * hit.nx) * 0.42;
          p.vy = (p.vy - 2 * dot * hit.ny) * 0.42;
          p.vz = (p.vz - 2 * dot * hit.nz) * 0.42;
          p.x = hit.x + hit.nx * 0.06;
          p.y = hit.y + hit.ny * 0.06;
          p.z = hit.z + hit.nz * 0.06;
          if (++p.bounces > 6 || Math.hypot(p.vx, p.vy, p.vz) < 1.2) {
            if (hit.ny > 0.5) {
              p.rest = true;
              p.y = hit.y + 0.03;
            }
          }
          this.g.audio.play('impact', p, 0.6, 0.6);
        } else {
          p.x = hit.x + hit.nx * 0.05;
          p.y = hit.y + hit.ny * 0.05;
          p.z = hit.z + hit.nz * 0.05;
          p.done = true;
          this._impact(p, hit);
        }
      } else {
        p.x += sx;
        p.y += sy;
        p.z += sz;
      }
    }
  }

  _ground(x, y, z) {
    return this.g.world.collision.groundAt(x, z, y + 0.5, 0.05);
  }

  _impact(p, hit) {
    const A = this.g.audio, E = this.g.effects;
    const gy = this._ground(hit.x, hit.y, hit.z);
    if (p.kind === 'molotov') {
      A.play('glass', hit);
      A.play('ignite', hit);
      const k = this.g.explosiveMult(p.by);
      this.addArea('fire', hit.x, gy, hit.z, 4.2 * Math.sqrt(k), 15, p.by);
    } else if (p.kind === 'bilejar') {
      A.play('glass', hit);
      A.play('splat', hit);
      E.splash(hit.x, hit.y + 0.2, hit.z, 0x7a9a20, 30, 4);
      this.addArea('bile', hit.x, gy, hit.z, 3.5, 18, p.by);
    } else if (p.kind === 'grenade') {
      const k = this.g.explosiveMult(p.by);
      this.explode(hit.x, hit.y, hit.z, 4.8 * k, 420 * k, p.by, 'grenade');
    } else if (p.kind === 'rock') {
      A.play('crumble', hit);
      E.dust(hit.x, hit.y, hit.z, 20);
      for (let i = 0; i < 14; i++) E.normal.emit(hit.x, hit.y + 0.3, hit.z, rand(-5, 5), rand(2, 7), rand(-5, 5), rand(0.8, 1.5), rand(0.15, 0.3), 0x6a6660, 1, 14, 0.3, 0);
    } else if (p.kind === 'acid') {
      A.play('sizzle', hit);
      E.splash(hit.x, gy + 0.2, hit.z, 0x88ff33, 20, 3);
      this.addArea('acid', hit.x, gy, hit.z, 2.7, 7.5, p.by);
    }
  }

  explode(x, y, z, r, dmg, by, kind) {
    const E = this.g.effects;
    E.explosion(x, y, z, Math.min(1.6, r / 5));
    this.g.audio.play('explosion', { x, y, z });
    this.g.addNoise(x, z, 60);
    this.g.shakeFrom(x, y, z, r);
    this.g.onExplosion(x, y, z, r, dmg, by, kind);
  }

  addArea(kind, x, y, z, r, dur, by) {
    const a = { kind, x, y, z, r, t: 0, dur, by, tick: 0, mesh: null, snd: null };
    const A = this.g.audio;
    if (kind === 'fire') {
      a.snd = A.loop('fire', { x, y, z }, 0.9);
      this.g.effects.scorch.place(x, y + 0.012, z, 0, 1, 0, r * 2);
    } else if (kind === 'acid' || kind === 'bile') {
      const tex = getTexture(kind);
      a.mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }));
      a.mesh.rotation.x = -Math.PI / 2;
      a.mesh.position.set(x, y + 0.03, z);
      a.mesh.renderOrder = 1;
      this.scene.add(a.mesh);
      if (kind === 'acid') a.snd = A.loop('acid', { x, y, z }, 0.35);
    }
    this.areas.push(a);
    return a;
  }

  _areas(dt) {
    const E = this.g.effects;
    for (let i = this.areas.length - 1; i >= 0; i--) {
      const a = this.areas[i];
      a.t += dt;
      const left = a.dur - a.t;
      if (left <= 0) {
        if (a.mesh) this.scene.remove(a.mesh);
        if (a.snd) a.snd.stop(0.6);
        this.areas.splice(i, 1);
        continue;
      }
      const fade = Math.min(1, left / 1.5);
      if (a.kind === 'fire') {
        E.fire(a.x, a.y, a.z, a.r * 0.9, dt, fade * 1.1);
        a.tick -= dt;
        if (a.tick <= 0) {
          a.tick = 0.12;
          E.lights.flash(a.x, a.y + 1.2, a.z, 0xff7a2a, 22 * fade, a.r * 4, 0.16);
        }
      } else if (a.kind === 'acid') {
        E.acidBubbles(a.x, a.y, a.z, a.r * 0.8, dt);
        a.mesh.material.opacity = 0.9 * fade;
      } else if (a.kind === 'bile') {
        a.mesh.material.opacity = 0.85 * fade;
        if (Math.random() < dt * 4) E.add.emit(a.x + rand(-a.r, a.r) * 0.5, a.y + 0.1, a.z + rand(-a.r, a.r) * 0.5, 0, rand(0.2, 0.6), 0, 0.8, 0.2, 0x9ab020, 0.6);
      }
    }
  }

  hazardAt(x, y, z) {
    let fire = null, acid = null;
    for (const a of this.areas) {
      if (a.kind !== 'fire' && a.kind !== 'acid') continue;
      if (Math.abs(y - a.y) > 1.6) continue;
      if ((x - a.x) ** 2 + (z - a.z) ** 2 < a.r * a.r) {
        if (a.kind === 'fire') fire = a;
        else acid = a;
      }
    }
    return { fire, acid };
  }

  attractors() {
    const out = [];
    for (const p of this.list) if (p.kind === 'pipebomb' && !p.done) out.push({ x: p.x, z: p.z, kind: 'pipe' });
    for (const a of this.areas) if (a.kind === 'bile') out.push({ x: a.x, z: a.z, kind: 'bile', r: a.r });
    return out;
  }

  clear() {
    for (const p of this.list) this.scene.remove(p.mesh);
    for (const a of this.areas) {
      if (a.mesh) this.scene.remove(a.mesh);
      if (a.snd) a.snd.stop(0.1);
    }
    this.list = [];
    this.areas = [];
  }
}
