import * as THREE from 'three';
import { WEAPONS, CLASSES, SURVIVOR } from './data.js';
import { F, encodeSurv } from './avatars.js';
import { itemName } from './items.js';
import { clamp, rand } from '../core/util.js';

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _m = new THREE.Vector3();
const DEG = Math.PI / 180;

function jitter(fx, fy, fz, deg, out) {
  const a = Math.random() * Math.PI * 2, s = Math.tan(deg * DEG) * Math.sqrt(Math.random());
  let ux = 0, uy = 1, uz = 0;
  if (Math.abs(fy) > 0.95) { ux = 1; uy = 0; }
  let rx = uy * fz - uz * fy, ry = uz * fx - ux * fz, rz = ux * fy - uy * fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;
  const vx = ry * fz - rz * fy, vy = rz * fx - rx * fz, vz = rx * fy - ry * fx;
  const c = Math.cos(a) * s, d = Math.sin(a) * s;
  out.x = fx + rx * c + vx * d;
  out.y = fy + ry * c + vy * d;
  out.z = fz + rz * c + vz * d;
  const l = Math.hypot(out.x, out.y, out.z);
  out.x /= l; out.y /= l; out.z /= l;
  return out;
}

export class Player {
  constructor(game, id, name, cls) {
    this.g = game;
    this.id = id;
    this.name = name;
    this.cls = cls;
    this.C = CLASSES[cls];
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.onGround = true;
    this.crouch = false;
    this.crouchK = 0;
    this.walking = false;
    this.flash = true;
    this.maxHp = this.C.hp;
    this.hp = this.maxHp;
    this.temp = 0;
    this.tempT = 0;
    this.down = false;
    this.downHp = 0;
    this.downCount = 0;
    this.dead = false;
    this.deadT = 0;
    this.respawnT = 0;
    this.inv = [null, null, null, null, null];
    this.slot = 0;
    this.lastSlot = 1;
    this.ws = { cd: 0, reload: -1, reloadDur: 1, switchT: 1, burst: 0, burstT: 0, pump: 1, swingT: -1, swingHit: true, shoveT: -1, shoveCd: 0, shoves: 0, shoveWin: 0, useT: -1, useKind: null, useTarget: null, arm: false, saw: null, sawT: 0 };
    this.biledT = 0;
    this.adrenT = 0;
    this.hzT = 0;
    this.acidT = 0;
    this.shake = 0;
    this.punch = 0;
    this.recoil = 0;
    this.shots = 0;
    this.sw = 0;
    this.shv = 0;
    this.revTarget = null;
    this.revT = 0;
    this.scoped = false;
    this.footT = 0;
    this.lastLook = { x: 0, y: 0 };
    this.interact = null;
    this.spectate = 0;
    this.stats = { kills: 0, specials: 0, headshots: 0, revives: 0, dmgTaken: 0, ff: 0, heals: 0 };
    this.pinned = null;
    this.airT = 0;
    this.prevGround = true;
    this.giveLoadout();
  }

  giveLoadout(minimal = false) {
    const st = this.C.start;
    const mk = (id) => {
      if (!id) return null;
      const w = WEAPONS[id];
      if (w.type === 'melee') return { id };
      if (w.type === 'chainsaw') return { id, fuel: w.fuel };
      if (w.mag) return { id, mag: w.mag, reserve: w.reserve === Infinity ? Infinity : Math.round(w.reserve * (this.C.ammoMult || 1)) };
      return { id };
    };
    if (minimal) {
      this.inv = [null, mk('pistol'), null, null, null];
      this.slot = 1;
      return;
    }
    this.inv = [mk(st.primary), mk(st.secondary || 'pistol'), st.throwable ? { id: st.throwable, count: st.throwCount || 1 } : null, st.health ? { id: st.health } : null, st.pills ? { id: st.pills } : null];
    this.slot = this.inv[0] ? 0 : 1;
    this.ws.switchT = 1;
  }

  spawnAt(x, y, z, yaw) {
    this.pos.x = x; this.pos.y = y; this.pos.z = z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = yaw || 0;
    this.pitch = 0;
  }

  get alive() { return !this.dead; }
  get cur() { return this.inv[this.slot]; }
  get w() { return this.cur ? WEAPONS[this.cur.id] : null; }
  get eyeH() {
    if (this.dead) return 0.3;
    if (this.down) return 0.72;
    if (this.pinned && (this.pinned.state === 'pin' || this.pinned.state === 'pummel')) return 0.45;
    return SURVIVOR.eye - (SURVIVOR.eye - SURVIVOR.crouchEye) * this.crouchK;
  }
  get bw() { return this.downCount >= 2; }

  forward(out) {
    const cp = Math.cos(this.pitch);
    out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    return out;
  }

  eye(out) {
    out.set(this.pos.x, this.pos.y + this.eyeH, this.pos.z);
    return out;
  }

  switchTo(slot) {
    if (slot === this.slot || !this.inv[slot]) return;
    if (this.down && slot !== 1) return;
    this.lastSlot = this.slot;
    this.slot = slot;
    this.ws.switchT = 0;
    this.ws.reload = -1;
    this.ws.swingT = -1;
    this.ws.useT = -1;
    this.ws.arm = false;
    this.ws.burst = 0;
    this.scoped = false;
    if (this.ws.saw) { this.ws.saw.stop(0.2); this.ws.saw = null; }
    this.g.audio.play('ui', null, 0.6, 0.6);
  }

  nextSlot(dir) {
    for (let i = 1; i <= 5; i++) {
      const s = (this.slot + dir * i + 5) % 5;
      if (this.inv[s]) return this.switchTo(s);
    }
  }

  update(dt, input) {
    const g = this.g;
    const look = input.consumeMouse();
    this.lastLook = look;
    const zoom = this.scoped ? 0.35 : 1;
    if (!this.dead) {
      this.yaw -= look.x * zoom;
      this.pitch = clamp(this.pitch - look.y * zoom, -1.52, 1.52);
    }
    this.pinned = this.dead ? null : g.zombies.pinnerOf(this.id);
    this.biledT = Math.max(0, this.biledT - dt);
    this.adrenT = Math.max(0, this.adrenT - dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.punch *= Math.max(0, 1 - dt * 9);
    this.recoil = Math.max(0, this.recoil - dt * 6);
    if (this.temp > 0) {
      this.tempT += dt;
      if (this.tempT > 3.2) { this.tempT = 0; this.temp = Math.max(0, this.temp - 1); }
    }
    if (input.pressed('KeyF')) {
      this.flash = !this.flash;
      g.audio.play('ui', null, 0.5, 1.4);
    }
    if (this.dead) return this._dead(dt, input);
    if (this.down) {
      if (!this.pinned) {
        this.downHp -= dt * (this.bw ? 1.3 : 1);
        if (this.downHp <= 0) return this.die();
      }
      if (this.slot !== 1) { this.slot = 1; this.ws.switchT = 0; }
    }
    this._move(dt, input);
    this._hazards(dt);
    this._interact(dt, input);
    this._weapon(dt, input);
  }

  _move(dt, input) {
    const g = this.g, S = SURVIVOR, C = g.world.collision;
    const p = this.pinned;
    let wx = 0, wz = 0;
    const canMove = !this.down && !p && this.ws.useT < 0 && !this.revTarget;
    this.walking = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const wantCrouch = input.isDown('ControlLeft') || input.isDown('KeyC') || input.isDown('ControlRight');
    if (wantCrouch) this.crouch = true;
    else if (this.crouch) {
      const ceil = C.ceilingAt(this.pos.x, this.pos.z, this.pos.y + S.crouchHeight, 0.25);
      if (ceil > this.pos.y + S.height) this.crouch = false;
    }
    this.crouchK += ((this.crouch ? 1 : 0) - this.crouchK) * Math.min(1, dt * 12);
    if (canMove) {
      let ix = 0, iz = 0;
      if (input.isDown('KeyW')) iz -= 1;
      if (input.isDown('KeyS')) iz += 1;
      if (input.isDown('KeyA')) ix -= 1;
      if (input.isDown('KeyD')) ix += 1;
      const l = Math.hypot(ix, iz);
      if (l > 0) {
        ix /= l; iz /= l;
        const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
        let sp = S.run * (this.C.speed || 1);
        if (this.walking) sp = S.walk;
        if (this.crouch) sp = S.crouchSpeed;
        const hp = this.hp + this.temp;
        if (this.adrenT > 0) sp *= 1.15;
        else if (hp < 10) sp *= 0.68;
        else if (hp < 40) sp *= 0.85;
        if (this.ws.useT >= 0) sp *= 0.3;
        wx = (ix * c + iz * s) * sp;
        wz = (-ix * s + iz * c) * sp;
      }
      if (input.pressed('Space') && this.onGround && !this.crouch) {
        this.vel.y = S.jump;
        this.onGround = false;
      }
    }
    if (p) {
      if (p.state === 'pull') {
        const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
        wx = (dx / d) * 3.4;
        wz = (dz / d) * 3.4;
      } else if (p.state === 'carry' || p.state === 'pummel') {
        const f = p.state === 'carry' ? 0.8 : 1.15;
        this.pos.x += (p.x - Math.sin(p.yaw) * f - this.pos.x) * Math.min(1, dt * 15);
        this.pos.z += (p.z - Math.cos(p.yaw) * f - this.pos.z) * Math.min(1, dt * 15);
        this.pos.y = p.y;
        this.vel.x = this.vel.z = this.vel.y = 0;
        return;
      }
    }
    const acc = this.onGround ? 11 : 2;
    this.vel.x += (wx - this.vel.x) * Math.min(1, acc * dt);
    this.vel.z += (wz - this.vel.z) * Math.min(1, acc * dt);
    this.vel.y -= S.gravity * dt;
    for (const o of g.survivors) {
      if (o.isLocal || o.dead) continue;
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d2 = dx * dx + dz * dz;
      if (d2 < 0.5 && d2 > 1e-5 && Math.abs(o.y - this.pos.y) < 1.5) {
        const d = Math.sqrt(d2);
        this.vel.x += (dx / d) * (0.71 - d) * 18 * dt;
        this.vel.z += (dz / d) * (0.71 - d) * 18 * dt;
      }
    }
    for (const r of g.zombies.list) {
      if (r.state === 'dead' || PIN_SKIP.has(r.state)) continue;
      const dx = this.pos.x - r.x, dz = this.pos.z - r.z, d2 = dx * dx + dz * dz;
      const rr = r.def.r + 0.3;
      if (d2 < rr * rr && d2 > 1e-5 && Math.abs(r.y - this.pos.y) < 1.6) {
        const d = Math.sqrt(d2);
        const push = (rr - d) / dt * 0.5;
        this.vel.x += (dx / d) * Math.min(push, 30) * dt * 8;
        this.vel.z += (dz / d) * Math.min(push, 30) * dt * 8;
      }
    }
    const h = this.down ? 0.8 : this.crouch ? S.crouchHeight : S.height;
    const wasY = this.vel.y;
    const res = C.move(this.pos, this.vel, dt, S.radius, h, 0.45);
    if (res.onGround && !this.onGround && wasY < -6) {
      g.audio.play('land', null, Math.min(1, -wasY / 12));
      this.punch -= 0.04;
      if (wasY < -14) this.damage((-wasY - 14) * 6, { fall: true });
    }
    this.onGround = res.onGround;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hs > 1.5 && !this.walking && !this.crouch) {
      this.footT -= dt * hs;
      if (this.footT <= 0) {
        this.footT = 2.1;
        g.audio.play('footstep', null, 0.8, 0.9 + Math.random() * 0.2);
      }
    }
    if (this.pos.y < -20) this.respawn();
  }

  _hazards(dt) {
    const g = this.g;
    const hz = g.proj.hazardAt(this.pos.x, this.pos.y, this.pos.z);
    this.inFire = !!hz.fire;
    this.inAcid = !!hz.acid;
    if (!hz.fire && !hz.acid) {
      this.acidT = 0;
      this.hzT = 0;
      return;
    }
    this.hzT -= dt;
    if (this.hzT > 0) return;
    this.hzT = 0.5;
    if (hz.fire && !(hz.fire.by === this.id && this.cls === 'demo')) this.damage(2 + 3 * g.diff.specialMult, { fire: true });
    if (hz.acid) {
      this.acidT += 0.5;
      this.damage(Math.min(7, 1 + this.acidT * 2) * Math.max(0.6, g.diff.specialMult), { acid: true });
    }
  }

  _dead(dt, input) {
    this.deadT += dt;
    this.respawnT -= dt;
    if (input.pressed('Mouse0') || input.pressed('Space')) this.spectate++;
    if (this.respawnT <= 0 && this.g.phase !== 'won' && this.g.phase !== 'lost') this.respawn();
  }

  respawn(atBody = false) {
    const g = this.g;
    let p = atBody ? { x: this.pos.x, y: this.pos.y, z: this.pos.z } : g.respawnPoint();
    if (!p) p = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
    this.dead = false;
    this.down = false;
    this.hp = 50;
    this.temp = 0;
    this.downCount = 0;
    this.pos.x = p.x; this.pos.y = p.y + 0.1; this.pos.z = p.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    if (!atBody) this.giveLoadout(true);
    else if (!this.inv[1]) this.inv[1] = { id: 'pistol', mag: 15, reserve: Infinity };
    this.slot = this.inv[0] ? 0 : 1;
    this.ws.switchT = 0;
    g.hud.toast(atBody ? 'You were brought back with a defibrillator' : 'You rejoined the team', 'good');
  }

  damage(amt, info = {}) {
    const g = this.g;
    if (this.dead || amt <= 0) return;
    if (g.phase === 'won') return;
    if (info.common && this.C.commonResist) amt *= this.C.commonResist;
    this.stats.dmgTaken += amt;
    if (info.x !== undefined) g.hud.damageDir(Math.atan2(info.x - this.pos.x, info.z - this.pos.z) - this.yaw + Math.PI);
    g.hud.flashDamage(Math.min(1, amt / 25));
    this.shake = Math.min(1, this.shake + amt / 30);
    if (g.isHost && g.director) g.director.noteDamage(amt);
    if (this.down) {
      this.downHp -= amt;
      if (this.downHp <= 0) this.die();
      return;
    }
    const t = Math.min(this.temp, amt);
    this.temp -= t;
    this.hp -= amt - t;
    if (Math.random() < 0.6) g.audio.play(this.cls === 'medic' || this.cls === 'scout' ? 'hurt_f' : 'hurt', null, 0.8);
    if (this.hp + this.temp <= 0) this.goDown();
  }

  goDown() {
    const g = this.g;
    if (this.downCount >= 2) return this.die();
    this.down = true;
    this.downHp = 300;
    this.downCount++;
    this.hp = 0;
    this.temp = 0;
    this.crouch = false;
    this.scoped = false;
    this.ws.useT = -1;
    this.revTarget = null;
    if (!this.inv[1] || WEAPONS[this.inv[1].id].type === 'melee' || WEAPONS[this.inv[1].id].type === 'chainsaw') this.downWeapon = { id: 'pistol', mag: 15, reserve: Infinity };
    this.slot = 1;
    this.ws.switchT = 0;
    g.audio.play('downed');
    g.announceDown(this);
  }

  die() {
    const g = this.g;
    this.dead = true;
    this.down = false;
    this.deadT = 0;
    this.respawnT = 40;
    this.hp = 0;
    this.temp = 0;
    this.scoped = false;
    if (this.ws.saw) { this.ws.saw.stop(0.2); this.ws.saw = null; }
    g.announceDeath(this);
  }

  revive() {
    if (!this.down || this.dead) return;
    this.down = false;
    this.hp = 1;
    this.temp = 29;
    this.downWeapon = null;
    this.slot = this.inv[0] ? 0 : 1;
    this.ws.switchT = 0;
    this.g.audio.play('revived');
  }

  heal(mult = 1) {
    if (this.dead || this.down) return;
    this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - this.hp) * 0.8 * mult);
    this.temp = Math.max(0, Math.min(this.temp, this.maxHp - this.hp));
    this.downCount = 0;
    this.g.audio.play('heal');
  }

  fling(vx, vy, vz, dmg) {
    if (this.dead) return;
    this.vel.x = vx; this.vel.y = vy; this.vel.z = vz;
    this.onGround = false;
    this.pos.y += 0.05;
    this.shake = 1;
    this.damage(dmg, { x: this.pos.x - vx, z: this.pos.z - vz });
  }

  bile() {
    this.biledT = 15;
    this.g.audio.play('splat', null, 0.7);
  }

  activeWeaponId() {
    if (this.down && this.downWeapon) return this.downWeapon.id;
    return this.cur ? this.cur.id : null;
  }

  _interact(dt, input) {
    const g = this.g;
    this.interact = null;
    if (this.down || this.pinned) {
      this.revTarget = null;
      return;
    }
    const e = this.eye(_m), f = this.forward(_f);
    let best = null, bd = 2.2;
    for (const s of g.survivors) {
      if (s.isLocal || s.dead || !s.down) continue;
      const dx = s.x - this.pos.x, dz = s.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * f.x + dz * f.z) / (d || 1) > 0.2) { bd = d; best = s; }
    }
    if (best) {
      this.interact = { kind: 'revive', s: best, text: 'Hold [E] to revive ' + best.name };
      if (input.isDown('KeyE')) {
        if (this.revTarget !== best.id) { this.revTarget = best.id; this.revT = 0; }
        this.revT += dt * (this.C.reviveSpeed || 1) * (this.adrenT > 0 ? 1.6 : 1);
        if (this.revT >= 4) {
          g.reviveSurvivor(best.id, this.id);
          this.stats.revives++;
          this.revTarget = null;
          this.revT = 0;
        }
      } else this.revTarget = null;
      return;
    }
    this.revTarget = null;
    const fin = g.world.def.finale;
    if (g.phase === 'playing' && Math.hypot(fin.radio.x - this.pos.x, fin.radio.z - this.pos.z) < 2.8) {
      this.interact = { kind: 'radio', text: 'Press [E] to radio for rescue' };
      if (input.pressed('KeyE')) g.requestFinale();
      return;
    }
    const it = g.items.pick(e.x, e.y, e.z, f.x, f.y, f.z, 2.4, this.pos);
    if (it) {
      const n = itemName(it.type);
      this.interact = { kind: 'item', it, text: (it.type === 'ammo' ? 'Press [E] to refill ammo' : 'Press [E] to pick up ' + n) };
      if (input.pressed('KeyE')) this.pickup(it);
      return;
    }
    const w = this.w;
    if (w && (w.type === 'heal' || w.type === 'pills' || w.type === 'defib')) {
      const hit = g.avatars.rayTest(e.x, e.y, e.z, f.x, f.y, f.z, 2.6, w.type !== 'defib');
      if (hit && (w.type === 'defib' ? hit.s.dead : !hit.s.dead && !hit.s.down)) {
        const txt = w.type === 'defib' ? 'Hold [LMB] to shock ' + hit.s.name : w.type === 'heal' ? 'Hold [RMB] to heal ' + hit.s.name : '[RMB] to give ' + w.name + ' to ' + hit.s.name;
        this.interact = { kind: 'mate', s: hit.s, text: txt };
      }
    }
  }

  pickup(it) {
    const g = this.g;
    const t = it.type;
    if (t === 'ammo') {
      const p = this.inv[0];
      if (!p) return g.hud.toast('No primary weapon to refill');
      const w = WEAPONS[p.id];
      if (w.noRefill) return g.hud.toast("Can't refill the " + w.name);
      const max = Math.round(w.reserve * (this.C.ammoMult || 1));
      if (p.reserve >= max) return g.hud.toast('Ammo is already full');
      p.reserve = max;
      g.audio.play('ammo');
      return;
    }
    const w = WEAPONS[t];
    if (!w) return;
    const slot = w.slot;
    const cur = this.inv[slot];
    const make = () => {
      if (w.type === 'melee') return { id: t };
      if (w.type === 'chainsaw') return { id: t, fuel: it.ammo ?? w.fuel };
      if (w.mag) return { id: t, mag: it.mag ?? w.mag, reserve: w.reserve === Infinity ? Infinity : it.ammo ?? Math.round(w.reserve * (this.C.ammoMult || 1)) };
      if (slot === 2) return { id: t, count: 1 };
      return { id: t };
    };
    if (slot === 2 && cur && cur.id === t) {
      if (cur.count >= (this.C.throwCap || 1)) return g.hud.toast('You can only carry ' + (this.C.throwCap || 1));
      cur.count++;
    } else if (slot === 1 && t === 'pistol' && cur && cur.id === 'pistol') {
      this.inv[1] = { id: 'pistols', mag: 30, reserve: Infinity };
    } else if (slot === 0 && cur && cur.id === t && it.infinite) {
      cur.reserve = Math.round(w.reserve * (this.C.ammoMult || 1));
      cur.mag = w.mag;
    } else if (slot === 3 && cur && cur.id === t) {
      return g.hud.toast('Already carrying a ' + w.name);
    } else if (slot === 4 && cur && cur.id === t) {
      return g.hud.toast('Already carrying ' + w.name);
    } else {
      if (cur) this.drop(slot);
      this.inv[slot] = make();
    }
    if (!it.infinite) g.claimItem(it);
    g.audio.play('pickup');
    if (slot !== 3 && slot !== 4 && slot !== 2) {
      this.slot = slot;
      this.ws.switchT = 0;
      this.ws.reload = -1;
    }
  }

  drop(slot) {
    const c = this.inv[slot];
    if (!c) return;
    let type = c.id;
    if (type === 'pistols') {
      this.inv[slot] = { id: 'pistol', mag: 15, reserve: Infinity };
      type = 'pistol';
    } else this.inv[slot] = null;
    const f = this.forward(_f);
    this.g.dropItem({ t: type, x: this.pos.x + f.x * 0.6, y: this.g.world.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5, 0.1) + 0.02, z: this.pos.z + f.z * 0.6, r: this.yaw, a: c.reserve === Infinity ? null : c.reserve ?? c.fuel ?? null, m: c.mag ?? null });
  }

  _weapon(dt, input) {
    const g = this.g, ws = this.ws;
    ws.cd -= dt;
    ws.shoveCd -= dt;
    ws.shoveWin -= dt;
    if (ws.shoveWin <= 0) ws.shoves = 0;
    if (ws.switchT < 1) ws.switchT = Math.min(1, ws.switchT + dt / (0.5 / (this.C.swapSpeed || 1)));
    if (ws.pump < 1) ws.pump += dt / 0.5;
    if (ws.shoveT >= 0) {
      ws.shoveT += dt / 0.35;
      if (ws.shoveT > 0.25 && !ws.shoveHit) { ws.shoveHit = true; this._shoveHit(); }
      if (ws.shoveT >= 1) ws.shoveT = -1;
    }
    if (this.pinned) {
      ws.reload = -1;
      return;
    }
    if (!this.down) {
      for (let i = 0; i < 5; i++) if (input.pressed('Digit' + (i + 1))) this.switchTo(i);
      if (input.pressed('KeyQ')) this.switchTo(this.lastSlot);
      const wh = input.consumeWheel();
      if (wh) this.nextSlot(wh > 0 ? 1 : -1);
    } else input.consumeWheel();
    const c = this.down && this.downWeapon ? this.downWeapon : this.cur;
    if (!c) return;
    const w = WEAPONS[c.id];
    if (ws.switchT < 1) return;
    const lmb = input.isDown('Mouse0'), lmbP = input.pressed('Mouse0'), lmbR = input.released('Mouse0');
    const rmbP = input.pressed('Mouse2'), rmb = input.isDown('Mouse2');
    const usesRmb = (w.type === 'heal' || w.type === 'pills') && this.interact && this.interact.kind === 'mate';
    if (rmbP && !usesRmb && !this.down && ws.shoveCd <= 0 && ws.useT < 0) {
      ws.shoveT = 0;
      ws.shoveHit = false;
      ws.shoves++;
      ws.shoveWin = 2.5;
      ws.shoveCd = this.C.shoveNoFatigue ? 0.45 : ws.shoves > 4 ? 1.3 : 0.6;
      ws.reload = w.shell ? -1 : ws.reload;
      this.shv++;
      g.audio.play('shove', null, 0.7);
    }
    if ((input.pressed('KeyZ') || input.pressed('Mouse1')) && w.scope) this.scoped = !this.scoped;
    if (!w.scope) this.scoped = false;
    switch (w.type) {
      case 'pistol': case 'smg': case 'rifle': case 'shotgun': case 'sniper': case 'launcher':
        this._gun(dt, input, c, w, lmb, lmbP);
        break;
      case 'melee':
        if (ws.swingT >= 0) {
          ws.swingT += dt / w.rate;
          if (ws.swingT > 0.28 && !ws.swingHit) { ws.swingHit = true; this._meleeHit(w); }
          if (ws.swingT >= 1) ws.swingT = -1;
        } else if (lmb && ws.shoveT < 0) {
          ws.swingT = 0;
          ws.swingHit = false;
          this.sw++;
          g.audio.play('swing', null, 0.8);
        }
        break;
      case 'chainsaw':
        if (lmb && c.fuel > 0 && ws.shoveT < 0) {
          if (!ws.saw) ws.saw = g.audio.loop('chainsaw', null, 0.45);
          if (ws.saw) ws.saw.setPitch(1.35);
          c.fuel -= dt;
          ws.sawT -= dt;
          if (ws.sawT <= 0) {
            ws.sawT = 0.1;
            this.sw++;
            this._sawHit(w);
          }
        } else {
          if (ws.saw) ws.saw.setPitch(1);
          if (c.fuel <= 0) {
            if (ws.saw) { ws.saw.stop(0.3); ws.saw = null; }
            this.inv[1] = { id: 'pistol', mag: 15, reserve: Infinity };
            g.hud.toast('The chainsaw ran out of fuel');
          }
        }
        break;
      case 'throw':
        if (lmb && !ws.arm) ws.arm = true;
        if (lmbR && ws.arm) {
          ws.arm = false;
          this._throw(c);
        }
        break;
      case 'heal':
        this._useItem(dt, w, c, lmb, rmb);
        break;
      case 'defib':
        this._useItem(dt, w, c, lmb, false);
        break;
      case 'pills':
        if (lmbP) {
          this.temp = Math.min(this.maxHp - this.hp, this.temp + w.temp);
          if (w.boost) this.adrenT = w.boost;
          this.inv[4] = null;
          g.audio.play('pills');
          this.switchTo(this.inv[0] ? 0 : 1);
        } else if (rmbP && usesRmb) {
          const s = this.interact.s;
          if (s.items && s.items[1] !== '-') g.hud.toast(s.name + ' already has some');
          else {
            g.sendInbox(s.id, { t: 'give', i: c.id, by: this.id });
            this.inv[4] = null;
            g.hud.toast('Gave ' + w.name + ' to ' + s.name, 'good');
            this.switchTo(this.inv[0] ? 0 : 1);
          }
        }
        break;
    }
  }

  _useItem(dt, w, c, lmb, rmb) {
    const ws = this.ws, g = this.g;
    const mate = this.interact && this.interact.kind === 'mate' ? this.interact.s : null;
    const want = w.type === 'defib' ? (lmb && mate && mate.dead ? 'defib' : null) : lmb ? 'self' : rmb && mate ? 'mate' : null;
    if (want === 'self' && this.hp >= this.maxHp - 1) {
      if (g.input.pressed('Mouse0')) g.hud.toast('Already at full health');
      ws.useT = -1;
      return;
    }
    if (!want || (ws.useKind && ws.useKind !== want) || (want !== 'self' && ws.useTarget && ws.useTarget !== mate.id)) {
      ws.useT = -1;
      ws.useKind = null;
      ws.useTarget = null;
      if (!want) return;
    }
    if (ws.useT < 0) {
      ws.useT = 0;
      ws.useKind = want;
      ws.useTarget = mate ? mate.id : null;
      g.audio.play('bandage', null, 0.6);
    }
    const speed = (w.type === 'heal' ? this.C.healSpeed || 1 : 1) * (this.adrenT > 0 ? 1.5 : 1);
    ws.useT += dt * speed;
    if (ws.useT >= w.time) {
      ws.useT = -1;
      if (want === 'self') this.heal(this.C.healMult || 1);
      else if (want === 'mate') {
        g.healSurvivor(mate.id, this.C.healMult || 1, this.id);
        this.stats.heals++;
      } else if (want === 'defib') g.defibSurvivor(mate.id, this.id);
      this.inv[3] = null;
      ws.useKind = null;
      this.switchTo(this.inv[0] ? 0 : 1);
    }
  }

  _gun(dt, input, c, w, lmb, lmbP) {
    const ws = this.ws, g = this.g;
    if (ws.reload >= 0) {
      ws.reload += dt * (this.C.reloadSpeed || 1) * (this.adrenT > 0 ? 1.4 : 1);
      if (w.shell) {
        if (ws.reload >= w.reload) {
          ws.reload = 0;
          if (c.mag < w.mag && c.reserve > 0) {
            c.mag++;
            if (c.reserve !== Infinity) c.reserve--;
            g.audio.play('shell', null, 0.8);
          }
          if (c.mag >= w.mag || c.reserve <= 0) {
            ws.reload = -1;
            if (w.pump) { g.audio.play('pump'); ws.pump = 0; }
          }
        }
        if (lmbP && c.mag > 0) ws.reload = -1;
        else return;
      } else {
        if (ws.reload >= w.reload) {
          ws.reload = -1;
          const need = w.mag - c.mag;
          const take = c.reserve === Infinity ? need : Math.min(need, c.reserve);
          c.mag += take;
          if (c.reserve !== Infinity) c.reserve -= take;
        }
        return;
      }
    }
    const canReload = c.mag < w.mag && (c.reserve > 0 || c.reserve === Infinity);
    if (input.pressed('KeyR') && canReload && ws.shoveT < 0) return this._startReload(w);
    if (ws.shoveT >= 0) return;
    if (ws.burst > 0) {
      ws.burstT -= dt;
      if (ws.burstT <= 0 && c.mag > 0) {
        ws.burstT = w.burstRate;
        ws.burst--;
        this._shoot(c, w);
      }
      return;
    }
    const trig = w.auto ? lmb : lmbP;
    if (trig && ws.cd <= 0) {
      if (c.mag <= 0) {
        if (canReload) return this._startReload(w);
        if (lmbP) g.audio.play('empty');
        ws.cd = 0.25;
        return;
      }
      ws.cd = w.rate;
      if (w.burst) {
        ws.burst = w.burst - 1;
        ws.burstT = w.burstRate;
      }
      this._shoot(c, w);
    }
    if (c.mag <= 0 && canReload && ws.cd <= 0 && !lmb) this._startReload(w);
  }

  _startReload(w) {
    this.ws.reload = 0;
    this.scoped = false;
    this.g.audio.play('reload', null, 0.9, (w.shell ? 0.5 : w.reload / 2) / (this.C.reloadSpeed || 1));
  }

  _shoot(c, w) {
    const g = this.g;
    c.mag--;
    this.shots++;
    const e = this.eye(_m), f = this.forward(_f);
    const moving = Math.hypot(this.vel.x, this.vel.z) > 1.2;
    if (w.type === 'launcher') {
      const right = _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      g.throwProjectile('grenade', e.x + f.x * 0.5 + right.x * 0.12, e.y + f.y * 0.5 - 0.1, e.z + f.z * 0.5 + right.z * 0.12, f.x * w.speed, f.y * w.speed + 1.5, f.z * w.speed);
    } else {
      let spr = this.scoped ? w.spread * 0.25 : w.hipSpread || w.spread;
      if (moving) spr *= 1.7;
      if (this.crouch && !moving) spr *= 0.65;
      if (!this.onGround) spr *= 2.5;
      if (this.down) spr *= 1.4;
      spr += this.recoil * 1.2;
      this._bullets(e, f, w, spr);
    }
    const big = w.type === 'shotgun' || w.type === 'sniper' ? 1.5 : w.type === 'pistol' && w.dmg > 50 ? 1.3 : 1;
    if (!w.quiet) {
      g.vm.fire(big);
      const mw = g.vm.muzzleWorld(new THREE.Vector3());
      void mw;
      g.effects.lights.flash(e.x + f.x * 0.8, e.y + f.y * 0.8 - 0.1, e.z + f.z * 0.8, 0xffb866, 7 * big, 10, 0.06);
    } else g.vm.fire(0.3);
    g.audio.play(w.sound, null, 1);
    g.addNoise(this.pos.x, this.pos.z, w.quiet ? 10 : w.type === 'sniper' ? 45 : 30, this.id);
    const rc = w.recoil * (this.crouch ? 0.7 : 1);
    this.pitch = Math.min(1.5, this.pitch + rc * 0.011);
    this.yaw += (Math.random() - 0.5) * rc * 0.007;
    this.punch += rc * 0.012;
    this.recoil = Math.min(3, this.recoil + rc * 0.25);
    if (w.pump) this.ws.pump = -0.3;
    if (w.pump) setTimeout(() => this.g.audio.play('pump', null, 0.8), 260);
  }

  _bullets(e, f, w, spr) {
    const g = this.g;
    const pellets = w.pellets || 1;
    const acc = new Map();
    const d = { x: 0, y: 0, z: 0 };
    let tracerDone = 0;
    const ff = g.diff.ff;
    for (let i = 0; i < pellets; i++) {
      jitter(f.x, f.y, f.z, spr, d);
      const res = g.traceShot(e.x, e.y, e.z, d.x, d.y, d.z, w.range || 80, w.pen || 1);
      for (const h of res.zombies) {
        let dmg = w.dmg;
        if (pellets > 1) dmg *= h.t < 6 ? 1 : h.t < 14 ? 0.7 : h.t < 24 ? 0.4 : 0.2;
        if (['rifle', 'smg', 'shotgun'].includes(w.type)) dmg *= this.C.gunDmg || 1;
        if (h.head) dmg *= (w.head || 1) * (this.C.headMult || 1);
        let a = acc.get(h.r);
        if (!a) acc.set(h.r, (a = { r: h.r, dmg: 0, head: false, t: h.t, hx: e.x + d.x * h.t, hy: e.y + d.y * h.t, hz: e.z + d.z * h.t }));
        a.dmg += dmg;
        a.head = a.head || h.head;
      }
      const endT = res.stop;
      if (res.wall && res.wallUsed) {
        const wl = res.wall;
        if (pellets === 1 || i % 3 === 0) {
          g.effects.impact(wl.x, wl.y, wl.z, wl.nx, wl.ny, wl.nz);
          if (Math.random() < 0.3) g.audio.play('impact', wl, 0.7, 0.8 + Math.random() * 0.4);
        }
      }
      if (res.prop) g.shootProp(res.prop.prop.id);
      if (res.mate && ff > 0) {
        g.friendlyFire(res.mate.s.id, w.dmg * ff * (pellets > 1 ? 0.4 : 1));
        this.stats.ff += w.dmg * ff;
      }
      if (tracerDone < 2 && (pellets === 1 ? this.shots % 2 === 0 : Math.random() < 0.3)) {
        tracerDone++;
        const mw = g.vm.muzzleWorld(_r) ? this._vmToWorld(_r) : null;
        const sx = mw ? mw.x : e.x + f.x * 0.6, sy = mw ? mw.y : e.y - 0.12, sz = mw ? mw.z : e.z + f.z * 0.6;
        g.effects.tracer(sx, sy, sz, e.x + d.x * endT, e.y + d.y * endT, e.z + d.z * endT);
      }
    }
    let killed = false, hitAny = false;
    for (const a of acc.values()) {
      hitAny = true;
      const n = Math.hypot(a.hx - e.x, a.hz - e.z) || 1;
      if (g.hitZombie(a.r, a.dmg, { hd: a.head ? 1 : 0, kx: (a.hx - e.x) / n, kz: (a.hz - e.z) / n, x: a.hx, y: a.hy, z: a.hz })) killed = true;
      if (a.head) this.stats.headshots++;
    }
    if (hitAny) g.hud.hitmarker(killed);
  }

  _vmToWorld(v) {
    const cam = this.g.engine.camera;
    _f.copy(v).applyQuaternion(cam.quaternion).add(cam.position);
    return _f;
  }

  _meleeHit(w) {
    const g = this.g;
    const e = this.eye(_m), f = this.forward(_f);
    const fl = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / fl, fz = f.z / fl;
    const cos = Math.cos((w.arc / 2) * DEG);
    let n = 0, killed = false;
    const hits = [];
    for (const r of g.zombies.list) {
      if (r.state === 'dead') continue;
      const dx = r.bx - e.x, dz = r.bz - e.z, d = Math.hypot(dx, dz);
      if (d > w.range + r.def.bodyR || Math.abs(r.by - e.y) > 1.6) continue;
      if (d > 0.3 && (dx * fx + dz * fz) / d < cos) continue;
      hits.push([d, r]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    for (const [d, r] of hits.slice(0, 3)) {
      const n2 = d || 1;
      let dmg = w.dmg * (this.C.meleeMult || 1);
      if (r.type === 'brute') dmg = r.maxHp * 0.04 * (this.C.meleeMult || 1);
      if (g.hitZombie(r, dmg, { hd: r.type === 'common' ? 1 : 0, kx: (r.x - e.x) / n2, kz: (r.z - e.z) / n2, x: r.bx, y: r.by, z: r.bz, melee: 1 })) killed = true;
      n++;
    }
    if (!n) {
      const hit = g.world.collision.raycast(e.x, e.y, e.z, f.x, f.y, f.z, w.range, 'shoot', true);
      if (hit) {
        g.effects.impact(hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz);
        g.audio.play('impact', hit);
      }
    } else {
      g.audio.play(w.hit || 'hit', null, 1);
      g.hud.hitmarker(killed);
    }
  }

  _sawHit(w) {
    const g = this.g;
    const e = this.eye(_m), f = this.forward(_f);
    const fl = Math.hypot(f.x, f.z) || 1;
    let any = false;
    for (const r of g.zombies.list) {
      if (r.state === 'dead') continue;
      const dx = r.bx - e.x, dz = r.bz - e.z, d = Math.hypot(dx, dz);
      if (d > w.range + r.def.bodyR || Math.abs(r.by - e.y) > 1.5) continue;
      if (d > 0.3 && (dx * f.x + dz * f.z) / (d * fl) < 0.5) continue;
      g.hitZombie(r, w.dps * 0.1 * (this.C.meleeMult || 1), { kx: dx / (d || 1), kz: dz / (d || 1), x: r.bx, y: r.by, z: r.bz, melee: 1 });
      any = true;
    }
    if (any) g.hud.hitmarker(false);
  }

  _shoveHit() {
    const g = this.g;
    const e = this.eye(_m), f = this.forward(_f);
    const fl = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / fl, fz = f.z / fl;
    let any = false;
    for (const r of g.zombies.list) {
      if (r.state === 'dead') continue;
      const dx = r.x - this.pos.x, dz = r.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.9 + r.def.r || Math.abs(r.y - this.pos.y) > 1.8) continue;
      if (d > 0.3 && (dx * fx + dz * fz) / d < 0.35) continue;
      g.hitZombie(r, 0, { sv: 1, kx: fx, kz: fz, f2: this.C.shoveNoFatigue ? 1.5 : 1 });
      any = true;
    }
    for (const s of g.survivors) {
      if (s.isLocal || s.dead) continue;
      const dx = s.x - this.pos.x, dz = s.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 2.2 && (dx * fx + dz * fz) / (d || 1) > 0.3) {
        const p = g.zombies.pinnerOf(s.id);
        if (p && p.type === 'strangler') g.freeVictim(s.id);
      }
    }
    if (any) g.audio.play('hit', null, 0.6, 0.8);
  }

  _throw(c) {
    const g = this.g;
    const e = this.eye(_m), f = this.forward(_f);
    const right = _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const sp = 17;
    g.throwProjectile(c.id, e.x + f.x * 0.5 + right.x * 0.15, e.y + f.y * 0.5 - 0.05, e.z + f.z * 0.5 + right.z * 0.15, f.x * sp + this.vel.x * 0.5, f.y * sp + 3.2, f.z * sp + this.vel.z * 0.5);
    this.sw++;
    c.count--;
    if (c.count <= 0) {
      this.inv[2] = null;
      this.switchTo(this.inv[0] ? 0 : 1);
    }
  }

  netState(now) {
    const ws = this.ws;
    const flags = (this.crouch ? F.crouch : 0) | (this.down ? F.down : 0) | (this.dead ? F.dead : 0) | (this.flash ? F.flash : 0) | (this.biledT > 0 ? F.biled : 0) |
      (this.revTarget ? F.reviving : 0) | (ws.useT >= 0 ? F.healing : 0) | (!this.onGround ? F.air : 0) | (this.bw ? F.bw : 0) | (this.walking ? F.walking : 0) |
      (Math.hypot(this.vel.x, this.vel.z) > 0.5 ? F.moving : 0) | (this.inFire ? F.fire : 0);
    return encodeSurv({
      t: now, x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch, weapon: this.activeWeaponId(), hp: this.hp, temp: this.temp, maxHp: this.maxHp,
      flags, shots: this.shots, sw: this.sw, shv: this.shv, rev: this.revTarget || '', downHp: this.downHp,
      items: (this.inv[3] ? this.inv[3].id[0] : '-') + (this.inv[4] ? this.inv[4].id[0] : '-'), vx: this.vel.x, vz: this.vel.z, downCount: this.downCount,
    });
  }

  vmState() {
    const ws = this.ws;
    const c = this.down && this.downWeapon ? this.downWeapon : this.cur;
    const w = c ? WEAPONS[c.id] : null;
    return {
      move: Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 6) * (this.onGround ? 1 : 0.2),
      lookX: this.lastLook.x, lookY: this.lastLook.y, air: !this.onGround, down: this.down,
      reloadP: ws.reload >= 0 && w ? (w.shell ? ws.reload / w.reload : ws.reload / w.reload) : -1, shell: w && w.shell,
      switchP: ws.switchT, swingP: ws.swingT, shoveP: ws.shoveT, useP: ws.useT, arm: ws.arm, pump: ws.pump, saw: !!ws.saw && this.g.input.isDown('Mouse0'),
      scoped: this.scoped, hide: this.dead || (this.pinned && this.pinned.state !== 'pull'),
    };
  }
}

const PIN_SKIP = new Set(['pin', 'pull', 'choke', 'carry', 'pummel']);
