import * as THREE from 'three';
import { INFECTED, TYPE_CODES } from './data.js';
import { HordeRenderer, commonPose, buildSpecial, poseSpecial, SKINS, SHIRTS, PANTS } from '../models/infected.js';
import { rand, clamp, approachAngle, b64FromBytes, bytesFromB64, SpatialHash, mulberry32 } from '../core/util.js';
import { mat } from '../models/kit.js';

export const STATES = ['idle', 'wander', 'chase', 'attack', 'stagger', 'dead', 'stalk', 'crouch', 'leap', 'pin', 'tongue', 'pull', 'choke', 'charge', 'carry', 'pummel', 'throw', 'flee', 'rage', 'spit', 'vomit'];
const SIDX = Object.fromEntries(STATES.map((s, i) => [s, i]));
export const PIN_STATES = new Set(['pin', 'pull', 'choke', 'carry', 'pummel']);
const LOW_STATES = new Set(['stalk', 'crouch', 'pin']);
const REC = 15;
const _dir = { x: 0, z: 0 };
const _vel = { x: 0, y: 0, z: 0 };

export class Zombies {
  constructor(game) {
    this.g = game;
    this.scene = game.engine.scene;
    this.list = [];
    this.byId = new Map();
    this.nextId = 1;
    this.horde = new HordeRenderer(this.scene, 110);
    this.hash = new SpatialHash(2);
    this._near = [];
    this.frame = 0;
    this.snapN = 0;
    this.tendrils = [];
    const tg = new THREE.CylinderGeometry(0.035, 0.05, 1, 6);
    tg.rotateX(Math.PI / 2);
    tg.translate(0, 0, 0.5);
    const tm = mat(0x9a3a4a, { emissive: 0x2a0508 });
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(tg, tm);
      m.visible = false;
      this.scene.add(m);
      this.tendrils.push(m);
    }
  }

  get count() {
    return this.list.length;
  }

  countType(type, aliveOnly = true) {
    let n = 0;
    for (const r of this.list) if (r.type === type && (!aliveOnly || r.state !== 'dead')) n++;
    return n;
  }

  _newId() {
    do this.nextId = (this.nextId % 65000) + 1;
    while (this.byId.has(this.nextId));
    return this.nextId;
  }

  _make(id, type, x, y, z) {
    const def = INFECTED[type];
    const R = mulberry32(id * 7919 + 13);
    const r = {
      id, type, def, x, y, z, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, kx: 0, kz: 0, tx: x, ty: y, tz: z,
      yaw: R() * 6.283, tyaw: 0, hp: def.hp, maxHp: def.hp, state: type === 'common' || type === 'weeper' ? 'idle' : 'stalk', stT: 0,
      target: null, phase: R() * 6, run: 0, atkT: 0, cd: rand(2, 5), stagT: 0, deadT: 0, fallDir: 1, burning: 0, burnBy: null,
      variant: Math.floor(R() * 100), scale: type === 'common' ? 0.92 + R() * 0.16 : 1,
      skin: SKINS[Math.floor(R() * SKINS.length)], shirt: SHIRTS[Math.floor(R() * SHIRTS.length)], pants: PANTS[Math.floor(R() * PANTS.length)], sleeveless: R() < 0.25,
      hx: x, hy: y + 1.6, hz: z, bx: x, by: y + 1, bz: z, losT: 0, los: false, alerted: false, thinkT: R(), anger: 0, angerBy: {}, dmgTaken: 0,
      seen: 0, predDead: false, predT: 0, rig: null, onGround: true, airT: 0, aux: 0, sig: '', remove: false, hitWall: false,
    };
    if (type === 'brute') r.hp = r.maxHp = this.g.diff.bruteHp;
    if (type !== 'common') {
      r.rig = buildSpecial(type);
      r.rig.root.position.set(x, y, z);
      this.scene.add(r.rig.root);
    }
    if (type === 'weeper') r.cry = this.g.audio.loop('cry', { x, y: y + 1, z }, 0.9);
    return r;
  }

  spawn(type, x, z, opts = {}) {
    const id = this._newId();
    const y = this.g.world.collision.groundAt(x, z, 2.5, 0.2);
    const r = this._make(id, type, x, y, z);
    if (opts.alert) {
      r.alerted = true;
      if (type === 'common') r.state = 'chase';
    }
    if (opts.yaw !== undefined) r.yaw = opts.yaw;
    this.list.push(r);
    this.byId.set(id, r);
    return r;
  }

  remove(r) {
    const i = this.list.indexOf(r);
    if (i >= 0) this.list.splice(i, 1);
    this.byId.delete(r.id);
    if (r.rig) this.scene.remove(r.rig.root);
    if (r.cry) r.cry.stop(0.3);
  }

  clear() {
    for (const r of [...this.list]) this.remove(r);
    this.horde.begin();
    this.horde.end();
  }

  pinnerOf(sid) {
    for (const r of this.list) if (r.target === sid && r.state !== 'dead' && PIN_STATES.has(r.state)) return r;
    return null;
  }

  anyNear(x, y, z, rad) {
    for (const r of this.list) {
      if (r.state === 'dead') continue;
      if ((r.bx - x) ** 2 + (r.by - y) ** 2 + (r.bz - z) ** 2 < (rad + r.def.bodyR) ** 2) return true;
    }
    return false;
  }

  simulate(dt) {
    this.hash.clear();
    for (const r of this.list) if (r.state !== 'dead') this.hash.insert(r, r.x, r.z);
    const S = this.g.survivors;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i];
      this._sim(r, dt, S);
      if (r.remove) this.remove(r);
    }
  }

  _sim(r, dt, S) {
    r.stT += dt;
    if (r.state === 'dead') {
      r.deadT += dt;
      if (r.deadT > (r.type === 'common' ? 10 : 18)) r.remove = true;
      this._gravity(r, dt);
      return;
    }
    if (r.burning > 0) {
      r.burning -= dt;
      const dps = r.type === 'common' ? 32 : r.type === 'brute' ? r.maxHp / 42 : r.type === 'weeper' ? 70 : 45;
      this._damage(r, dps * dt, { by: r.burnBy, f: 1 });
      if (r.state === 'dead') return;
    }
    r.losT -= dt;
    let mode = 'walk';
    switch (r.type) {
      case 'common': this._common(r, dt, S); break;
      case 'leaper': mode = this._leaper(r, dt, S); break;
      case 'strangler': this._strangler(r, dt, S); break;
      case 'rammer': mode = this._rammer(r, dt, S); break;
      case 'spewer': this._spewer(r, dt, S); break;
      case 'corroder': this._corroder(r, dt, S); break;
      case 'brute': this._brute(r, dt, S); break;
      case 'weeper': this._weeper(r, dt, S); break;
    }
    if (mode !== 'nomove') this._move(r, dt, mode);
  }

  _surv(id) {
    return id ? this.g.survivorById.get(id) : null;
  }

  _nearest(r, S, maxD = 999, opt = 0) {
    let best = null, bd = maxD * maxD;
    for (const s of S) {
      if (s.dead) continue;
      if (opt === 1 && (s.down || s.pinned)) continue;
      const d = (s.x - r.x) ** 2 + (s.z - r.z) ** 2;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  _los(r, s) {
    if (r.losT <= 0 || r.losTarget !== s.id) {
      r.losT = 0.3 + Math.random() * 0.15;
      r.losTarget = s.id;
      r.los = this.g.world.collision.los(r.x, r.y + r.def.height * 0.8, r.z, s.x, s.y + 1.2, s.z, 'sight');
    }
    return r.los;
  }

  _seek(r, tx, tz, speed) {
    const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz) || 1;
    r.wx = (dx / d) * speed;
    r.wz = (dz / d) * speed;
  }

  _follow(r, field, speed, s) {
    const dx = s.x - r.x, dz = s.z - r.z, d = Math.hypot(dx, dz);
    if ((d < 9 && this._los(r, s)) || !field) return this._seek(r, s.x, s.z, speed);
    if (this.g.world.nav.dir(field, r.x, r.z, _dir)) {
      r.wx = _dir.x * speed;
      r.wz = _dir.z * speed;
    } else this._seek(r, s.x, s.z, speed);
  }

  _flee(r, s, speed) {
    const dx = r.x - s.x, dz = r.z - s.z, d = Math.hypot(dx, dz) || 1;
    r.wx = (dx / d) * speed;
    r.wz = (dz / d) * speed;
  }

  _face(r, s, dt, rate = 10) {
    r.yaw = approachAngle(r.yaw, Math.atan2(-(s.x - r.x), -(s.z - r.z)), dt * rate);
  }

  _gravity(r, dt) {
    _vel.x = 0; _vel.y = r.vy - 18 * dt; _vel.z = 0;
    this.g.world.collision.move(r, _vel, dt, 0.2, 1.5, 0.45);
    r.vy = _vel.y;
  }

  _move(r, dt, mode) {
    if (mode === 'leap' || mode === 'charge') {
    } else {
      const a = Math.min(1, (r.type === 'brute' ? 5 : 9) * dt);
      r.vx += (r.wx - r.vx) * a;
      r.vz += (r.wz - r.vz) * a;
    }
    if (r.type === 'common' || r.type === 'spewer' || r.type === 'corroder') {
      this.hash.query(r.x, r.z, 0.75, this._near);
      for (const o of this._near) {
        if (o === r) continue;
        const dx = r.x - o.x, dz = r.z - o.z, d2 = dx * dx + dz * dz;
        if (d2 < 0.5 && d2 > 1e-6) {
          const d = Math.sqrt(d2), f = (0.71 - d) * 7;
          r.vx += (dx / d) * f * dt * 10;
          r.vz += (dz / d) * f * dt * 10;
        }
      }
    }
    _vel.x = r.vx; _vel.y = r.vy - 18 * dt; _vel.z = r.vz;
    const res = this.g.world.collision.move(r, _vel, dt, r.def.r, Math.min(2, r.def.height), 0.5);
    r.vy = _vel.y;
    r.onGround = res.onGround;
    r.hitWall = res.hitWall;
    const sp = Math.hypot(r.vx, r.vz);
    if (sp > 0.4 && mode !== 'charge' && !PIN_STATES.has(r.state) && r.state !== 'attack') r.yaw = approachAngle(r.yaw, Math.atan2(-r.vx, -r.vz), dt * 9);
    if (mode === 'charge') r.yaw = Math.atan2(-r.vx, -r.vz);
    r.run = sp / r.def.speed;
    r.phase += dt * sp * (r.type === 'brute' ? 1.1 : 1.9);
    if (r.type === 'brute' && sp > 1 && Math.sin(r.phase) * Math.sin(r.phase - dt * sp * 1.1) < 0) this.g.audio.play('brute_step', r, 1, 1);
  }

  _alertCheck(r, S) {
    for (const s of S) {
      if (s.dead) continue;
      const d = Math.hypot(s.x - r.x, s.z - r.z);
      if (d < (s.crouch ? 5 : 11)) return s;
      if (d < 26) {
        const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
        if (((s.x - r.x) * fx + (s.z - r.z) * fz) / d > 0.2 && this._los(r, s)) return s;
      }
      if (s.flash && d < 22 && s.biled) return s;
    }
    for (const n of this.g.noises) {
      if ((n.x - r.x) ** 2 + (n.z - r.z) ** 2 < n.r * n.r) return this._nearest(r, S);
    }
    return null;
  }

  _alert(r, s) {
    r.alerted = true;
    r.state = 'chase';
    r.target = s ? s.id : null;
    if (Math.random() < 0.35) this.g.audio.play('alert', r);
  }

  _common(r, dt, S) {
    const g = this.g;
    if (r.state === 'stagger') {
      r.stagT -= dt;
      r.wx = r.kx; r.wz = r.kz;
      r.kx *= 0.9; r.kz *= 0.9;
      if (r.stagT <= 0) r.state = r.alerted ? 'chase' : 'idle';
      return;
    }
    if (!r.alerted) {
      r.thinkT -= dt;
      if (r.thinkT <= 0) {
        r.thinkT = 0.35 + Math.random() * 0.3;
        const s = this._alertCheck(r, S);
        if (s) return this._alert(r, s);
        if (g.attract(r)) return this._alert(r, null);
        if (r.state === 'idle' && Math.random() < 0.06) {
          r.state = 'wander';
          r.stT = 0;
          r.wa = Math.random() * 6.28;
        } else if (r.state === 'wander' && r.stT > 4) r.state = 'idle';
        if (Math.random() < 0.015) g.audio.play('groan', r, 0.8);
      }
      if (r.state === 'wander') {
        r.wx = Math.sin(r.wa) * 0.8;
        r.wz = Math.cos(r.wa) * 0.8;
      } else {
        r.wx = 0;
        r.wz = 0;
      }
      return;
    }
    r.thinkT -= dt;
    if (r.thinkT <= 0) {
      r.thinkT = 0.45 + Math.random() * 0.35;
      let best = null, bd = 1e9;
      for (const s of S) {
        if (s.dead) continue;
        const d = (s.x - r.x) ** 2 + (s.z - r.z) ** 2 - (s.biled ? 3600 : 0);
        if (d < bd) { bd = d; best = s; }
      }
      r.target = best ? best.id : null;
      r.attr = g.attract(r);
      if (Math.random() < 0.05) g.audio.play('groan', r, 0.7, 1.15);
    }
    if (r.attr) {
      const a = r.attr;
      const d = Math.hypot(a.x - r.x, a.z - r.z);
      if (d < 1.6) {
        r.state = 'attack';
        r.atkT = (r.atkT + dt * 1.5) % 1;
        r.wx = r.wz = 0;
      } else {
        r.state = 'chase';
        if (a.field && g.world.nav.dir(a.field, r.x, r.z, _dir) && d > 6) {
          r.wx = _dir.x * r.def.speed;
          r.wz = _dir.z * r.def.speed;
        } else this._seek(r, a.x, a.z, r.def.speed);
      }
      if (!g.attractStill(r.attr)) r.attr = null;
      return;
    }
    const s = this._surv(r.target);
    if (!s || s.dead) {
      r.wx = r.wz = 0;
      r.thinkT = Math.min(r.thinkT, 0.2);
      return;
    }
    const dx = s.x - r.x, dz = s.z - r.z, d = Math.hypot(dx, dz), dy = s.y - r.y;
    if (r.state === 'attack') {
      this._face(r, s, dt);
      r.atkT += dt * 1.6;
      if (!r.hitDone && r.atkT > 0.45) {
        r.hitDone = true;
        if (d < 1.7 && dy < 2.3 && dy > -1.2) {
          g.damageSurvivor(s.id, g.diff.commonDmg, { common: true, x: r.x, z: r.z });
          g.audio.play('attack', r, 0.9);
        }
      }
      r.wx = (dx / (d || 1)) * 0.6;
      r.wz = (dz / (d || 1)) * 0.6;
      if (r.atkT >= 1) {
        r.state = 'chase';
        r.atkT = 0;
      }
      return;
    }
    if (d < 1.3 && dy < 2.3 && dy > -1.0) {
      r.state = 'attack';
      r.atkT = 0;
      r.hitDone = false;
      r.wx = r.wz = 0;
      return;
    }
    r.state = 'chase';
    this._follow(r, g.fieldSurv, r.def.speed * (r.burning > 0 ? 1.1 : 1), s);
  }

  _ballistic(fx, fy, fz, tx, ty, tz, speed, grav, minT = 0.35, maxT = 1.6) {
    const dx = tx - fx, dz = tz - fz, d = Math.hypot(dx, dz);
    const T = clamp(d / speed, minT, maxT);
    return { vx: dx / T, vz: dz / T, vy: (ty - fy + 0.5 * grav * T * T) / T };
  }

  _stagger(r, dt, next) {
    r.stagT -= dt;
    r.wx = r.kx; r.wz = r.kz;
    r.kx *= 0.9; r.kz *= 0.9;
    if (r.stagT <= 0) r.state = next;
  }

  _leaper(r, dt, S) {
    const g = this.g;
    if (r.state === 'stagger') { this._stagger(r, dt, 'stalk'); return 'walk'; }
    if (r.state === 'pin') {
      const s = this._surv(r.target);
      if (!s || s.dead) { r.state = 'stalk'; r.cd = 3; r.target = null; return 'walk'; }
      r.x = s.x; r.z = s.z; r.y = s.y + 0.15;
      r.vx = r.vz = 0;
      r.yaw = s.yaw;
      r.atkT -= dt;
      if (r.atkT <= 0) {
        r.atkT = 0.5;
        g.damageSurvivor(s.id, 5 * g.diff.specialMult, { special: 'leaper', x: r.x, z: r.z });
        if (Math.random() < 0.4) g.audio.play('leaper_growl', r, 0.8, 1.3);
      }
      return 'nomove';
    }
    if (r.state === 'leap') {
      r.airT += dt;
      for (const s of S) {
        if (s.dead || s.pinned) continue;
        if ((s.x - r.x) ** 2 + (s.y + 0.9 - r.y - 0.6) ** 2 + (s.z - r.z) ** 2 < 1.6) {
          r.state = 'pin';
          r.target = s.id;
          r.atkT = 0.4;
          r.vx = r.vz = r.vy = 0;
          const impact = clamp(r.leapD * 1.1, 1, 25) * g.diff.specialMult;
          g.damageSurvivor(s.id, impact, { special: 'leaper', x: r.x, z: r.z });
          g.audio.play('leaper_scream', r, 1, 1.2);
          return 'nomove';
        }
      }
      if ((r.onGround && r.airT > 0.25) || r.airT > 2.5) {
        r.state = 'stalk';
        r.cd = 1.2;
      }
      return 'leap';
    }
    if (r.state === 'crouch') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (!s || s.dead) { r.state = 'stalk'; return 'walk'; }
      this._face(r, s, dt, 14);
      if (r.stT > 0.65) {
        const b = this._ballistic(r.x, r.y + 0.5, r.z, s.x + (s.vx || 0) * 0.25, s.y + 0.8, s.z + (s.vz || 0) * 0.25, 16, 18, 0.35, 1.25);
        r.vx = b.vx; r.vy = b.vy; r.vz = b.vz;
        r.y += 0.3;
        r.leapD = Math.hypot(s.x - r.x, s.z - r.z);
        r.state = 'leap';
        r.airT = 0;
        g.audio.play('leaper_scream', r);
      }
      return 'walk';
    }
    r.state = 'stalk';
    r.cd -= dt;
    const s = this._nearest(r, S, 999, 1);
    if (!s) { r.wx = r.wz = 0; return 'walk'; }
    r.target = s.id;
    const d = Math.hypot(s.x - r.x, s.z - r.z);
    if (r.cd <= 0 && d > 3.5 && d < 22 && this._los(r, s)) {
      r.state = 'crouch';
      r.stT = 0;
      return 'walk';
    }
    if (Math.random() < dt * 0.25) g.audio.play('leaper_growl', r);
    this._follow(r, g.fieldSurv, d > 14 ? r.def.speed : 3.6, s);
    return 'walk';
  }

  _release(r, cd) {
    r.state = 'stalk';
    r.cd = cd;
    r.stT = 0;
  }

  _strangler(r, dt, S) {
    const g = this.g;
    if (r.state === 'stagger') return this._stagger(r, dt, 'stalk');
    if (r.state === 'tongue') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (!s || s.dead) return this._release(r, 3);
      this._face(r, s, dt);
      if (r.stT > 0.55) {
        r.losT = 0;
        const d = Math.hypot(s.x - r.x, s.z - r.z);
        if (!s.pinned && d < 27 && this._los(r, s)) {
          r.state = 'pull';
          r.dmgTaken = 0;
          r.losLost = 0;
          g.audio.play('tongue', r);
        } else this._release(r, 4);
      }
      return;
    }
    if (r.state === 'pull' || r.state === 'choke') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (!s || s.dead) return this._release(r, 10);
      this._face(r, s, dt);
      const d = Math.hypot(s.x - r.x, s.z - r.z);
      if (!this._los(r, s)) {
        r.losLost += dt;
        if (r.losLost > 1.2) return this._release(r, 10);
      } else r.losLost = 0;
      if (r.state === 'pull' && d < 1.8) {
        r.state = 'choke';
        r.atkT = 0.3;
      }
      if (r.state === 'choke') {
        r.atkT -= dt;
        if (r.atkT <= 0) {
          r.atkT = 0.5;
          g.damageSurvivor(s.id, 5 * g.diff.specialMult, { special: 'strangler', x: r.x, z: r.z });
        }
      }
      if (r.dmgTaken > 50) {
        this._release(r, 10);
        r.state = 'stagger';
        r.stagT = 1;
      }
      return;
    }
    r.state = 'stalk';
    r.cd -= dt;
    const s = this._nearest(r, S, 999, 1);
    if (!s) { r.wx = r.wz = 0; return; }
    r.target = s.id;
    const d = Math.hypot(s.x - r.x, s.z - r.z);
    const los = this._los(r, s);
    if (r.cd <= 0 && los && d < 25 && d > 3) {
      r.state = 'tongue';
      r.stT = 0;
      g.audio.play('strangler', r);
      return;
    }
    if (Math.random() < dt * 0.2) g.audio.play('strangler', r, 0.7);
    if (d < 8) this._flee(r, s, 4);
    else if (!los || d > 22) this._follow(r, g.fieldSurv, r.def.speed, s);
    else { r.wx *= 0.9; r.wz *= 0.9; }
  }

  _rammer(r, dt, S) {
    const g = this.g;
    if (r.state === 'stagger') { this._stagger(r, dt, 'chase'); return 'walk'; }
    if (r.state === 'charge' || r.state === 'carry') {
      r.chargeT += dt;
      r.vx = r.cdx * 13;
      r.vz = r.cdz * 13;
      for (const s of S) {
        if (s.dead || s.id === r.target && r.state === 'carry') continue;
        const d = Math.hypot(s.x - r.x, s.z - r.z);
        if (d < 1.4 && Math.abs(s.y - r.y) < 1.6) {
          if (r.state === 'charge' && !s.pinned) {
            r.state = 'carry';
            r.target = s.id;
            r.carryT = 0;
            g.damageSurvivor(s.id, 10 * g.diff.specialMult, { special: 'rammer', x: r.x, z: r.z });
            g.audio.play('slam', r);
          } else if (!r.flung.has(s.id)) {
            r.flung.add(s.id);
            const side = (s.x - r.x) * r.cdz - (s.z - r.z) * r.cdx > 0 ? 1 : -1;
            g.flingSurvivor(s.id, r.cdz * side * 7 + r.cdx * 4, 4, -r.cdx * side * 7 + r.cdz * 4, 5 * g.diff.specialMult);
          }
        }
      }
      if (r.state === 'carry') r.carryT += dt;
      if (r.hitWall || r.chargeT > 2.4 || (r.state === 'carry' && r.carryT > 1.3)) {
        if (r.hitWall) g.audio.play('slam', r);
        r.vx = r.vz = 0;
        if (r.state === 'carry') {
          r.state = 'pummel';
          r.atkT = 0.6;
        } else {
          r.state = 'stagger';
          r.stagT = r.hitWall ? 1.6 : 0.6;
          r.kx = r.kz = 0;
          r.cd = 6;
        }
      }
      return 'charge';
    }
    if (r.state === 'pummel') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (!s || s.dead) { r.state = 'chase'; r.cd = 8; return 'walk'; }
      this._face(r, s, dt);
      r.atkT -= dt;
      if (r.atkT <= 0) {
        r.atkT = 1.0;
        g.damageSurvivor(s.id, 15 * g.diff.specialMult, { special: 'rammer', x: r.x, z: r.z });
        g.audio.play('slam', r);
      }
      return 'walk';
    }
    if (r.state === 'attack') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      r.atkT += dt * 1.4;
      if (s && !r.hitDone && r.atkT > 0.5) {
        r.hitDone = true;
        if (Math.hypot(s.x - r.x, s.z - r.z) < 2.2) g.damageSurvivor(s.id, 10 * g.diff.specialMult, { special: 'rammer', x: r.x, z: r.z });
      }
      if (r.atkT >= 1) r.state = 'chase';
      return 'walk';
    }
    r.state = 'chase';
    r.cd -= dt;
    const s = this._nearest(r, S, 999, 1) || this._nearest(r, S);
    if (!s) { r.wx = r.wz = 0; return 'walk'; }
    r.target = s.id;
    const dx = s.x - r.x, dz = s.z - r.z, d = Math.hypot(dx, dz);
    if (d < 1.8) {
      r.state = 'attack';
      r.atkT = 0;
      r.hitDone = false;
      return 'walk';
    }
    if (r.cd <= 0 && !s.pinned && d > 5 && d < 22 && this._los(r, s) && this.g.world.collision.los(r.x, r.y + 0.6, r.z, s.x, s.y + 0.6, s.z, 'solid')) {
      r.state = 'charge';
      r.chargeT = 0;
      r.cdx = dx / d;
      r.cdz = dz / d;
      r.flung = new Set();
      g.audio.play('rammer', r);
      return 'charge';
    }
    if (Math.random() < dt * 0.15) g.audio.play('rammer', r, 0.6);
    this._follow(r, g.fieldSurv, r.def.speed, s);
    return 'walk';
  }

  _spewer(r, dt, S) {
    const g = this.g;
    if (r.state === 'stagger') return this._stagger(r, dt, 'chase');
    if (r.state === 'vomit') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (s) this._face(r, s, dt);
      if (!r.vomited && r.stT > 0.3) {
        r.vomited = true;
        const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
        g.netEvent({ k: 'vomit', x: r.x + fx * 0.4, y: r.y + 1.45, z: r.z + fz * 0.4, dx: fx, dz: fz });
        for (const o of S) {
          if (o.dead) continue;
          const dx = o.x - r.x, dz = o.z - r.z, d = Math.hypot(dx, dz);
          if (d < 6.5 && (dx * fx + dz * fz) / (d || 1) > 0.65 && g.world.collision.los(r.x, r.y + 1.4, r.z, o.x, o.y + 1.2, o.z)) g.bileSurvivor(o.id);
        }
      }
      if (r.stT > 1.3) { r.state = 'chase'; r.cd = 22; }
      return;
    }
    r.state = 'chase';
    r.cd -= dt;
    const s = this._nearest(r, S);
    if (!s) { r.wx = r.wz = 0; return; }
    r.target = s.id;
    const d = Math.hypot(s.x - r.x, s.z - r.z);
    if (r.cd <= 0 && d < 4.6 && this._los(r, s)) {
      r.state = 'vomit';
      r.stT = 0;
      r.vomited = false;
      g.audio.play('vomit', r);
      return;
    }
    if (Math.random() < dt * 0.3) g.audio.play('spewer', r);
    if (r.cd > 3 && d < 7) this._flee(r, s, 3);
    else this._follow(r, g.fieldSurv, r.def.speed, s);
  }

  _corroder(r, dt, S) {
    const g = this.g;
    if (r.state === 'stagger') return this._stagger(r, dt, 'stalk');
    if (r.state === 'spit') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (s) this._face(r, s, dt);
      if (s && !r.spat && r.stT > 0.7) {
        r.spat = true;
        const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
        const ox = r.x + fx * 0.4, oy = r.y + 1.45, oz = r.z + fz * 0.4;
        const b = this._ballistic(ox, oy, oz, s.x + (s.vx || 0) * 0.7, s.y, s.z + (s.vz || 0) * 0.7, 15, 18, 0.6, 1.6);
        g.netEvent({ k: 'throw', p: 'acid', x: ox, y: oy, z: oz, vx: b.vx, vy: b.vy, vz: b.vz, by: 'z' + r.id });
      }
      if (r.stT > 1.2) { r.state = 'flee'; r.stT = 0; r.cd = 16; }
      return;
    }
    if (r.state === 'flee') {
      const s = this._nearest(r, S);
      if (s) this._flee(r, s, 6);
      if (r.stT > 2.5) r.state = 'stalk';
      return;
    }
    r.state = 'stalk';
    r.cd -= dt;
    const s = this._nearest(r, S);
    if (!s) { r.wx = r.wz = 0; return; }
    r.target = s.id;
    const d = Math.hypot(s.x - r.x, s.z - r.z);
    const los = this._los(r, s);
    if (r.cd <= 0 && los && d > 5 && d < 28) {
      r.state = 'spit';
      r.stT = 0;
      r.spat = false;
      g.audio.play('corroder', r);
      return;
    }
    if (Math.random() < dt * 0.15) g.audio.play('corroder', r, 0.6);
    if (d < 8) this._flee(r, s, 5);
    else if (!los || d > 24) this._follow(r, g.fieldSurv, r.def.speed, s);
    else { r.wx *= 0.9; r.wz *= 0.9; }
  }

  _brute(r, dt, S) {
    const g = this.g;
    if (r.state === 'attack') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (s) this._face(r, s, dt, 6);
      r.atkT += dt * 1.8;
      if (!r.hitDone && r.atkT > 0.5) {
        r.hitDone = true;
        const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
        for (const o of S) {
          if (o.dead) continue;
          const dx = o.x - r.x, dz = o.z - r.z, d = Math.hypot(dx, dz);
          if (d < 3.0 && Math.abs(o.y - r.y) < 2.2 && (dx * fx + dz * fz) / (d || 1) > 0.2) {
            const nx = dx / (d || 1), nz = dz / (d || 1);
            g.flingSurvivor(o.id, nx * 10, 5.5, nz * 10, (o.down ? 12 : 24) * g.diff.specialMult);
            g.audio.play('punch', o);
          }
        }
      }
      if (r.atkT >= 1) { r.state = 'chase'; r.atkT = 0; }
      return;
    }
    if (r.state === 'throw') {
      r.wx = r.wz = 0;
      const s = this._surv(r.target);
      if (s) this._face(r, s, dt, 5);
      r.atkT = r.stT / 1.6;
      if (s && !r.thrown && r.stT > 1.15) {
        r.thrown = true;
        const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
        const ox = r.x + fx * 1.0, oy = r.y + 3.4, oz = r.z + fz * 1.0;
        const b = this._ballistic(ox, oy, oz, s.x + (s.vx || 0) * 0.5, s.y + 1.0, s.z + (s.vz || 0) * 0.5, 24, 15, 0.5, 1.7);
        g.netEvent({ k: 'throw', p: 'rock', x: ox, y: oy, z: oz, vx: b.vx, vy: b.vy, vz: b.vz, by: 'z' + r.id });
      }
      if (r.stT > 1.7) { r.state = 'chase'; r.cd = 9; }
      return;
    }
    r.state = 'chase';
    r.cd -= dt;
    const s = this._nearest(r, S, 999, 1) || this._nearest(r, S);
    if (!s) { r.wx = r.wz = 0; return; }
    r.target = s.id;
    const d = Math.hypot(s.x - r.x, s.z - r.z);
    if (d < 2.7 && Math.abs(s.y - r.y) < 2.2) {
      r.state = 'attack';
      r.atkT = 0;
      r.hitDone = false;
      return;
    }
    if (r.cd <= 0 && d > 12 && d < 45 && this._los(r, s)) {
      r.state = 'throw';
      r.stT = 0;
      r.thrown = false;
      g.audio.play('brute_roar', r);
      return;
    }
    this._follow(r, g.fieldSurv, r.def.speed * (r.burning > 0 ? 1.12 : 1), s);
  }

  _weeper(r, dt, S) {
    const g = this.g;
    if (r.state === 'idle') {
      r.wx = r.wz = 0;
      let inc = 0;
      for (const s of S) {
        if (s.dead) continue;
        const dx = r.x - s.x, dz = r.z - s.z, d = Math.hypot(dx, dz);
        let a = 0;
        if (d < 14) {
          a = ((14 - d) / 14) * 0.3;
          if (!s.crouch && s.moving && !s.walking) a *= 1.7;
        }
        if (s.flash && d < 20 && d > 0.1) {
          const lx = -Math.sin(s.yaw) * Math.cos(s.pitch), lz = -Math.cos(s.yaw) * Math.cos(s.pitch);
          if ((dx * lx + dz * lz) / d > 0.93) a += 0.55 * (1 - d / 20);
        }
        if (a > 0) {
          inc += a;
          r.angerBy[s.id] = (r.angerBy[s.id] || 0) + a * dt;
        }
      }
      for (const n of g.noises) {
        if (!n.weeper && (n.x - r.x) ** 2 + (n.z - r.z) ** 2 < 22 * 22) {
          inc += 4;
          if (n.by) r.angerBy[n.by] = (r.angerBy[n.by] || 0) + 0.3;
        }
      }
      r.anger = clamp(r.anger + inc * dt - (inc === 0 ? 0.05 * dt : 0), 0, 1);
      if (r.anger >= 1) {
        let best = null, bv = -1;
        for (const k in r.angerBy) if (r.angerBy[k] > bv) { bv = r.angerBy[k]; best = k; }
        this._enrage(r, best || (this._nearest(r, S) || {}).id);
      }
      return;
    }
    if (r.state === 'rage' || r.state === 'attack') {
      const s = this._surv(r.target);
      if (!s || s.dead) { r.state = 'flee'; r.stT = 0; return; }
      const d = Math.hypot(s.x - r.x, s.z - r.z);
      if (r.state === 'rage') {
        if (d < 1.4) { r.state = 'attack'; r.atkT = 0.1; }
        else this._follow(r, g.fieldSurv, r.def.speed, s);
        return;
      }
      r.wx = r.wz = 0;
      this._face(r, s, dt);
      r.atkT -= dt;
      if (r.atkT <= 0) {
        r.atkT = 0.5;
        const dmg = s.down ? 20 : g.diff.weeperIncap ? 200 : 40;
        g.damageSurvivor(s.id, dmg, { special: 'weeper', x: r.x, z: r.z });
      }
      if (d > 2) r.state = 'rage';
      return;
    }
    if (r.state === 'flee') {
      const s = this._nearest(r, S);
      if (s) this._flee(r, s, 8);
      if (r.stT > 6) r.remove = true;
    }
  }

  _enrage(r, sid) {
    if (r.state !== 'idle') return;
    r.state = 'rage';
    r.anger = 1;
    r.target = sid;
    r.stT = 0;
    if (r.cry) { r.cry.stop(0.2); r.cry = null; }
    this.g.netEvent({ k: 'scream', x: r.x, y: r.y + 1.4, z: r.z });
  }

  applyHit(h) {
    const r = this.byId.get(h.z);
    if (!r || r.state === 'dead') return;
    if (h.sv) return this._shove(r, h);
    if (h.f) {
      r.burning = r.type === 'brute' ? 999 : 6;
      r.burnBy = h.by;
    }
    r.alerted = true;
    if (!r.target && h.by && this.g.survivorById.has(h.by)) r.target = h.by;
    if (r.type === 'common' && (r.state === 'idle' || r.state === 'wander')) r.state = 'chase';
    if (r.type === 'weeper' && r.state === 'idle') this._enrage(r, h.by);
    if (r.type === 'strangler' && (r.state === 'pull' || r.state === 'choke')) r.dmgTaken += h.d;
    if (r.type === 'common' && h.d > 0 && !h.f && h.kx !== undefined && Math.random() < 0.15) {
      r.kx = h.kx * 1.5; r.kz = h.kz * 1.5;
    }
    this._damage(r, h.d, h);
  }

  _damage(r, d, h) {
    if (r.state === 'dead') return;
    r.hp -= d;
    if (r.hp <= 0) this._die(r, h);
  }

  _die(r, h) {
    r.state = 'dead';
    r.deadT = 0;
    r.hp = 0;
    r.stT = 0;
    r.wx = r.wz = r.vx = r.vz = 0;
    const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
    r.fallDir = h && h.kx !== undefined ? (h.kx * fx + h.kz * fz > 0 ? -1 : 1) : Math.random() < 0.5 ? 1 : -1;
    const g = this.g;
    if (r.cry) { r.cry.stop(0.3); r.cry = null; }
    g.onKill(r, h ? h.by : null);
    if (r.type === 'spewer') g.netEvent({ k: 'pop', x: r.x, y: r.y + 1, z: r.z });
    else if (r.type === 'corroder') g.netEvent({ k: 'area', a: 'acid', x: r.x, y: r.y, z: r.z, r: 1.8, d: 4 });
    else if (r.type === 'strangler') g.netEvent({ k: 'smoke', x: r.x, y: r.y + 1, z: r.z });
  }

  _shove(r, h) {
    const kx = h.kx || 0, kz = h.kz || 0;
    const f = h.f2 || 1;
    r.alerted = true;
    if (!r.target) r.target = h.by;
    const stag = (t, s) => {
      r.state = 'stagger';
      r.stagT = t;
      r.kx = kx * s * f;
      r.kz = kz * s * f;
      r.vx = r.kx;
      r.vz = r.kz;
    };
    switch (r.type) {
      case 'common': stag(0.9, 4); break;
      case 'leaper':
        if (r.state === 'pin' && r.target === h.by) break;
        if (r.state === 'leap' || r.state === 'pin' || r.state === 'stalk' || r.state === 'crouch') {
          if (r.state === 'pin') r.cd = 2.5;
          stag(1.3, 5);
        }
        break;
      case 'strangler':
        if (r.state === 'pull' || r.state === 'choke') this._release(r, 10);
        stag(1.0, 3.5);
        break;
      case 'spewer': stag(1.0, 3); break;
      case 'corroder': stag(0.9, 4); break;
      case 'rammer': if (r.state === 'chase' || r.state === 'attack') stag(0.5, 2); break;
      case 'weeper': if (r.state === 'idle') this._enrage(r, h.by); break;
    }
  }

  freeVictim(sid) {
    for (const r of this.list) if (r.type === 'strangler' && r.target === sid && (r.state === 'pull' || r.state === 'choke')) this._release(r, 10);
  }

  explosion(x, y, z, rad, dmg, by) {
    for (const r of this.list) {
      if (r.state === 'dead') continue;
      const dx = r.x - x, dz = r.z - z, dy = r.y + 1 - y, d = Math.hypot(dx, dy, dz);
      if (d > rad) continue;
      const k = 1 - (d / rad) * 0.6;
      const amt = r.type === 'common' ? dmg * k : r.type === 'brute' ? dmg * k * 1.5 : dmg * k * 0.6;
      const n = d || 1;
      this.applyHit({ z: r.id, d: amt, by, kx: dx / n, kz: dz / n });
      if (r.state !== 'dead' && r.type !== 'brute' && r.type !== 'rammer') {
        r.state = 'stagger';
        r.stagT = 0.8;
        r.kx = (dx / n) * 5; r.kz = (dz / n) * 5;
      }
    }
  }

  burnArea(x, z, rad, by) {
    for (const r of this.list) {
      if (r.state === 'dead') continue;
      if ((r.x - x) ** 2 + (r.z - z) ** 2 < rad * rad) this.applyHit({ z: r.id, d: 0, f: 1, by });
    }
  }

  raycast(ox, oy, oz, dx, dy, dz, maxD, out) {
    out.length = 0;
    for (const r of this.list) {
      if (r.state === 'dead') continue;
      const qx = r.x - ox, qz = r.z - oz;
      const tq = qx * dx + qz * dz;
      if (tq < -2 || tq > maxD + 2) continue;
      const hr = r.def.headR * (r.scale || 1);
      let best = Infinity, head = false;
      const cx = r.hx - ox, cy = r.hy - oy, cz = r.hz - oz;
      const t = cx * dx + cy * dy + cz * dz;
      if (t > 0) {
        const px = cx - dx * t, py = cy - dy * t, pz = cz - dz * t;
        const d2 = px * px + py * py + pz * pz;
        if (d2 < hr * hr) { best = t - Math.sqrt(hr * hr - d2); head = true; }
      }
      const br = r.def.bodyR * (r.scale || 1);
      const tb = this._rayCapsule(ox, oy, oz, dx, dy, dz, r.x, r.y + Math.min(0.35, r.def.height * 0.2), r.z, r.bx, r.by, r.bz, br);
      if (tb >= 0 && tb < best - 0.05) { best = tb; head = false; }
      if (best <= maxD) out.push({ r, t: best, head });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }

  _rayCapsule(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, rad) {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const wx = ox - ax, wy = oy - ay, wz = oz - az;
    const a = 1, b = dx * ux + dy * uy + dz * uz, c = ux * ux + uy * uy + uz * uz;
    const d = dx * wx + dy * wy + dz * wz, e = ux * wx + uy * wy + uz * wz;
    const den = a * c - b * b;
    let s = den > 1e-8 ? (b * e - c * d) / den : 0;
    let t = den > 1e-8 ? (a * e - b * d) / den : 0;
    t = clamp(t, 0, 1);
    s = Math.max(0, -d + b * t);
    const px = ox + dx * s - (ax + ux * t), py = oy + dy * s - (ay + uy * t), pz = oz + dz * s - (az + uz * t);
    const dist2 = px * px + py * py + pz * pz;
    if (dist2 > rad * rad) return -1;
    return Math.max(0, s - Math.sqrt(rad * rad - dist2));
  }

  predictHit(r, dmg) {
    if (r.state === 'dead') return false;
    r.hpEst = (r.hpEst ?? r.hp) - dmg;
    if (r.hpEst <= 0 && r.type === 'common') {
      r.state = 'dead';
      r.deadT = 0;
      r.predDead = true;
      r.predT = performance.now();
      return true;
    }
    return false;
  }

  encode(full) {
    const S = this.g.survivors;
    const ids = S.map((s) => s.id);
    const idx = new Map(ids.map((id, i) => [id, i]));
    const recs = [];
    for (const r of this.list) {
      const qx = Math.round(r.x * 20), qy = Math.round(r.y * 20), qz = Math.round(r.z * 20);
      const qyaw = Math.round((((r.yaw % 6.2832) + 6.2832) % 6.2832) / 6.2832 * 255) & 255;
      const hp = Math.max(0, Math.min(255, Math.round((r.hp / r.maxHp) * 255)));
      const ti = r.target && idx.has(r.target) ? idx.get(r.target) : 255;
      const aux = r.type === 'weeper' ? Math.round(r.anger * 255) : Math.min(255, Math.round(r.stT * 40));
      const flags = r.burning > 0 ? 1 : 0;
      const sig = qx + ',' + qy + ',' + qz + ',' + qyaw + ',' + r.state + ',' + hp + ',' + ti + ',' + flags + ',' + (r.type === 'weeper' ? aux : 0);
      if (!full && sig === r.sig) continue;
      r.sig = sig;
      recs.push([r, qx, qy, qz, qyaw, hp, ti, flags, aux]);
    }
    const bytes = new Uint8Array(recs.length * REC);
    const dv = new DataView(bytes.buffer);
    let o = 0;
    for (const [r, qx, qy, qz, qyaw, hp, ti, flags, aux] of recs) {
      dv.setUint16(o, r.id);
      dv.setUint8(o + 2, (TYPE_CODES.indexOf(r.type) << 5) | SIDX[r.state]);
      dv.setInt16(o + 3, qx);
      dv.setInt16(o + 5, qy);
      dv.setInt16(o + 7, qz);
      dv.setUint8(o + 9, qyaw);
      dv.setUint8(o + 10, hp);
      dv.setUint8(o + 11, ti);
      dv.setUint8(o + 12, flags);
      dv.setUint8(o + 13, aux);
      dv.setUint8(o + 14, 0);
      o += REC;
    }
    return (full ? '1' : '0') + '|' + ids.join(',') + '|' + b64FromBytes(bytes);
  }

  applySnapshot(str) {
    const p1 = str.indexOf('|'), p2 = str.indexOf('|', p1 + 1);
    if (p1 < 0 || p2 < 0) return;
    const full = str.slice(0, p1) === '1';
    const ids = str.slice(p1 + 1, p2) ? str.slice(p1 + 1, p2).split(',') : [];
    const bytes = bytesFromB64(str.slice(p2 + 1));
    const dv = new DataView(bytes.buffer);
    this.frame++;
    const now = performance.now();
    for (let o = 0; o + REC <= bytes.length; o += REC) {
      const id = dv.getUint16(o);
      const tb = dv.getUint8(o + 2);
      const type = TYPE_CODES[tb >> 5], state = STATES[tb & 31];
      const x = dv.getInt16(o + 3) / 20, y = dv.getInt16(o + 5) / 20, z = dv.getInt16(o + 7) / 20;
      let r = this.byId.get(id);
      if (r && r.type !== type) { this.remove(r); r = null; }
      if (!r) {
        r = this._make(id, type, x, y, z);
        r.yaw = (dv.getUint8(o + 9) / 255) * 6.2832;
        this.list.push(r);
        this.byId.set(id, r);
      }
      r.tx = x; r.ty = y; r.tz = z;
      r.tyaw = (dv.getUint8(o + 9) / 255) * 6.2832;
      if (r.predDead && state !== 'dead' && now - r.predT < 800) {
      } else {
        if (state === 'dead' && r.state !== 'dead') r.deadT = 0;
        if (state !== r.state) r.stT = 0;
        r.predDead = false;
        r.state = state;
      }
      r.hp = (dv.getUint8(o + 10) / 255) * r.maxHp;
      if (!r.predDead) r.hpEst = r.hp;
      const ti = dv.getUint8(o + 11);
      r.target = ti < ids.length ? ids[ti] : null;
      r.burning = dv.getUint8(o + 12) & 1 ? 1 : 0;
      const aux = dv.getUint8(o + 13);
      if (type === 'weeper') r.anger = aux / 255;
      r.seen = this.frame;
    }
    if (full) for (const r of [...this.list]) if (r.seen !== this.frame) this.remove(r);
  }

  becomeHost() {
    for (const r of this.list) {
      r.x = r.tx; r.y = r.ty; r.z = r.tz;
      r.vx = r.vz = r.vy = 0;
      r.alerted = r.state !== 'idle' && r.state !== 'wander';
      r.cd = rand(1, 4);
      r.sig = '';
      if (r.predDead) r.predDead = false;
      if (r.state === 'leap') r.state = 'stalk';
      if (r.state === 'charge' || r.state === 'carry') r.state = 'chase';
    }
  }

  interpolate(dt) {
    const k = 1 - Math.exp(-14 * dt);
    for (const r of this.list) {
      r.stT += dt;
      if (r.state === 'dead') {
        r.deadT += dt;
        r.y += (r.ty - r.y) * k;
        continue;
      }
      const px = r.x, pz = r.z;
      if (Math.hypot(r.tx - r.x, r.tz - r.z) > 8) {
        r.x = r.tx; r.y = r.ty; r.z = r.tz;
      } else {
        r.x += (r.tx - r.x) * k;
        r.y += (r.ty - r.y) * k;
        r.z += (r.tz - r.z) * k;
      }
      r.yaw = approachAngle(r.yaw, r.tyaw, dt * 12);
      const sp = Math.hypot(r.x - px, r.z - pz) / Math.max(dt, 1e-4);
      r.vx = (r.x - px) / Math.max(dt, 1e-4);
      r.vz = (r.z - pz) / Math.max(dt, 1e-4);
      r.run += (Math.min(1.2, sp / r.def.speed) - r.run) * Math.min(1, dt * 8);
      r.phase += dt * sp * (r.type === 'brute' ? 1.1 : 1.9);
      if (r.type === 'brute' && sp > 1 && Math.sin(r.phase) * Math.sin(r.phase - dt * sp * 1.1) < 0) this.g.audio.play('brute_step', r);
      if (r.state === 'attack') r.atkT = (r.atkT + dt * 1.6) % 1;
      else if (r.state === 'throw') r.atkT = r.stT / 1.6;
      else r.atkT = 0;
      if (r.state === 'stagger') r.stagT = 0.5;
      if (r.type === 'weeper' && r.state !== 'idle' && r.cry) { r.cry.stop(0.2); r.cry = null; }
    }
  }

  render(dt, t) {
    const E = this.g.effects;
    this.horde.begin();
    let tn = 0;
    for (const r of this.list) {
      if (r.type === 'common') {
        const p = commonPose(r, t);
        this.horde.draw(r, p);
      } else {
        const rig = r.rig;
        rig.root.position.set(r.x, r.y, r.z);
        rig.root.rotation.y = r.yaw;
        poseSpecial(rig, r.type, r, t);
        const h = r.def.height;
        const low = LOW_STATES.has(r.state) || (r.type === 'weeper' && r.state === 'idle') || r.state === 'leap';
        const fx = -Math.sin(r.yaw), fz = -Math.cos(r.yaw);
        const hf = low ? 0.5 : 0.9;
        r.hx = r.x + fx * (low ? 0.35 : 0.05);
        r.hz = r.z + fz * (low ? 0.35 : 0.05);
        r.hy = r.y + h * hf - r.def.headR;
        r.bx = r.x; r.bz = r.z;
        r.by = r.y + h * (low ? 0.35 : 0.55);
        if (r.cry) r.cry.setPos({ x: r.x, y: r.y + 1, z: r.z });
        if ((r.state === 'pull' || r.state === 'choke') && tn < this.tendrils.length) {
          const s = this._surv(r.target);
          if (s) {
            const m = this.tendrils[tn++];
            m.visible = true;
            m.position.set(r.x - Math.sin(r.yaw) * 0.2, r.y + h * 0.62, r.z - Math.cos(r.yaw) * 0.2);
            const ex = s.x, ey = s.y + (r.state === 'choke' ? 1.2 : 0.4), ez = s.z;
            m.lookAt(ex, ey, ez);
            m.scale.z = Math.hypot(ex - m.position.x, ey - m.position.y, ez - m.position.z);
          }
        }
      }
      if (r.burning > 0 && r.state !== 'dead') E.burnOn(r.x, r.y, r.z, dt);
    }
    for (let i = tn; i < this.tendrils.length; i++) this.tendrils[i].visible = false;
    this.horde.end();
  }
}
