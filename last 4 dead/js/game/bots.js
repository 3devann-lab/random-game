import { CLASSES, WEAPONS, CLASS_IDS, SURVIVOR } from './data.js';
import { rand, approachAngle, angleDiff, clamp } from '../core/util.js';

const _d = { x: 0, z: 0 };
const _v = { x: 0, y: 0, z: 0 };

export class Bots {
  constructor(game) {
    this.g = game;
    this.list = [];
    this.field = null;
    this.fT = 0;
    this._hits = [];
  }

  make(cls, x, z, yaw) {
    const C = CLASSES[cls];
    const st = C.start;
    const w = WEAPONS[st.primary || 'smg'];
    return {
      id: 'bot_' + cls, isBot: true, cls, name: C.char, x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0,
      hp: C.hp, maxHp: C.hp, temp: 0, down: false, downHp: 0, downCount: 0, dead: false, deadT: 0,
      primary: st.primary || 'smg', secondary: st.secondary || 'pistol', weapon: st.primary || 'smg', mag: w.mag, reload: 0, cd: 0,
      inv: { health: st.health || null, pills: st.pills || null }, shots: 0, sw: 0, shv: 0, flash: true, crouch: false,
      revT: 0, revTarget: null, healT: 0, target: null, think: 0, biledT: 0, shoveCd: 0, kills: 0, specials: 0,
      moving: false, stuckT: 0, hzT: 0, acidT: 0, onGround: true, tempT: 0, lastX: x, lastZ: z, task: null, dmgTaken: 0, swingT: 0,
    };
  }

  sync(humanClasses, spawnAt) {
    for (const b of [...this.list]) {
      if (humanClasses.includes(b.cls)) {
        this.list.splice(this.list.indexOf(b), 1);
        this.g.onBotRemoved(b);
      }
    }
    const want = Math.max(0, 4 - humanClasses.length);
    while (this.list.length > want) this.g.onBotRemoved(this.list.pop());
    const free = CLASS_IDS.filter((c) => !humanClasses.includes(c) && !this.list.some((b) => b.cls === c));
    for (const c of free) {
      if (this.list.length >= want) break;
      const p = spawnAt(this.list.length + humanClasses.length);
      this.list.push(this.make(c, p.x, p.z, p.yaw || 0));
    }
  }

  get(id) {
    return this.list.find((b) => b.id === id) || null;
  }

  damage(b, amt, info = {}) {
    if (b.dead) return;
    if (info.common) amt *= CLASSES[b.cls].commonResist || 1;
    b.dmgTaken += amt;
    if (b.down) {
      b.downHp -= amt;
      if (b.downHp <= 0) this.die(b);
      return;
    }
    const t = Math.min(b.temp, amt);
    b.temp -= t;
    amt -= t;
    b.hp -= amt;
    if (b.hp + b.temp <= 0) {
      if (b.downCount >= 2) this.die(b);
      else {
        b.down = true;
        b.downHp = 300;
        b.downCount++;
        b.hp = 0;
        b.temp = 0;
        b.weapon = b.secondary === 'magnum' ? 'magnum' : 'pistol';
        this.g.announceDown(b);
      }
    }
  }

  die(b) {
    b.dead = true;
    b.down = false;
    b.deadT = 0;
    b.hp = 0;
    b.temp = 0;
    this.g.announceDeath(b);
  }

  revive(b) {
    if (!b.down || b.dead) return;
    b.down = false;
    b.hp = 1;
    b.temp = 29;
    b.weapon = b.primary;
  }

  heal(b, mult = 1) {
    if (b.dead || b.down) return;
    b.hp = Math.min(b.maxHp, b.hp + (b.maxHp - b.hp) * 0.8 * mult);
    b.temp = 0;
    b.downCount = 0;
  }

  respawn(b, x, y, z, hp = 50) {
    b.dead = false;
    b.down = false;
    b.x = x; b.y = y; b.z = z;
    b.vx = b.vy = b.vz = 0;
    b.hp = hp;
    b.temp = 0;
    b.downCount = 0;
    b.weapon = b.primary;
  }

  update(dt) {
    const g = this.g;
    if (!this.list.length) return;
    const humans = g.survivors.filter((s) => !s.isBot && !s.dead);
    this.fT -= dt;
    if (this.fT <= 0 && humans.length) {
      this.fT = 0.5;
      if (!this.field) this.field = g.world.nav.newField();
      g.world.nav.compute(this.field, humans.filter((h) => !h.down).length ? humans.filter((h) => !h.down) : humans);
    }
    for (const b of this.list) this._bot(b, dt, humans);
  }

  _bot(b, dt, humans) {
    const g = this.g, Z = g.zombies, C = g.world.collision;
    const cls = CLASSES[b.cls];
    if (b.dead) {
      b.deadT += dt;
      if (b.deadT > 40) {
        const p = g.respawnPoint();
        if (p) this.respawn(b, p.x, p.y, p.z);
      }
      return;
    }
    b.biledT = Math.max(0, b.biledT - dt);
    if (b.temp > 0) {
      b.tempT += dt;
      if (b.tempT > 3) { b.tempT = 0; b.temp = Math.max(0, b.temp - 1); }
    }
    b.cd -= dt;
    b.shoveCd -= dt;
    b.swingT = Math.max(0, b.swingT - dt);
    if (b.reload > 0) {
      b.reload -= dt;
      if (b.reload <= 0) b.mag = WEAPONS[b.weapon].mag;
    }
    const pinner = Z.pinnerOf(b.id);
    b.pinned = !!pinner;
    if (b.down && !pinner) {
      b.downHp -= dt;
      if (b.downHp <= 0) return this.die(b);
    }
    let wx = 0, wz = 0;
    const speed = SURVIVOR.run * (cls.speed || 1) * (b.hp + b.temp < 40 && !b.down ? 0.85 : 1);
    if (pinner) {
      if (pinner.state === 'pull') {
        const dx = pinner.x - b.x, dz = pinner.z - b.z, d = Math.hypot(dx, dz) || 1;
        wx = (dx / d) * 3.4;
        wz = (dz / d) * 3.4;
      } else if (pinner.state === 'carry' || pinner.state === 'pummel') {
        const f = pinner.state === 'carry' ? 0.8 : 1.1;
        b.x = pinner.x - Math.sin(pinner.yaw) * f;
        b.z = pinner.z - Math.cos(pinner.yaw) * f;
        b.y = pinner.y;
        b.vx = b.vz = 0;
        return;
      } else {
        b.vx = b.vz = 0;
        this._phys(b, 0, 0, dt);
        return;
      }
      this._phys(b, wx, wz, dt);
      return;
    }
    b.think -= dt;
    if (b.think <= 0) {
      b.think = 0.25 + Math.random() * 0.1;
      this._pickTarget(b);
      this._pickTask(b, humans);
    }
    const tgt = b.target ? Z.byId.get(b.target) : null;
    if (tgt && tgt.state !== 'dead') {
      const ex = b.x, ey = b.y + (b.down ? 0.7 : 1.55), ez = b.z;
      const tx = tgt.type === 'common' && Math.random() < 0.5 ? tgt.hx : tgt.bx, ty = tgt.type === 'common' ? tgt.hy - 0.15 : tgt.by, tz = tgt.bz;
      const dy = ty - ey, dh = Math.hypot(tx - ex, tz - ez);
      const yawT = Math.atan2(-(tx - ex), -(tz - ez));
      b.yaw = approachAngle(b.yaw, yawT, dt * 8);
      b.pitch += (Math.atan2(dy, dh) - b.pitch) * Math.min(1, dt * 8);
      const err = Math.abs(angleDiff(b.yaw, yawT));
      const d3 = Math.hypot(dh, dy);
      if (!b.down && tgt.type === 'common' && d3 < 1.5 && b.shoveCd <= 0 && err < 0.6) {
        b.shoveCd = 0.8;
        b.shv++;
        Z.applyHit({ z: tgt.id, sv: 1, by: b.id, kx: (tgt.x - b.x) / (dh || 1), kz: (tgt.z - b.z) / (dh || 1) });
      } else if (err < 0.14 && b.cd <= 0 && b.reload <= 0) this._fire(b, tgt, d3, dh);
    }
    if (b.down) {
      this._phys(b, 0, 0, dt);
      return;
    }
    for (const s of g.survivors) {
      if (s.id === b.id || s.dead) continue;
      if (Math.hypot(s.x - b.x, s.z - b.z) < 2.2) {
        const p = Z.pinnerOf(s.id);
        if (p && (p.type === 'leaper') && b.shoveCd <= 0) {
          b.shoveCd = 0.8;
          b.shv++;
          Z.applyHit({ z: p.id, sv: 1, by: b.id, kx: (p.x - b.x), kz: (p.z - b.z) });
        } else if (p && p.type === 'strangler' && b.shoveCd <= 0) {
          b.shoveCd = 0.8;
          b.shv++;
          Z.freeVictim(s.id);
        }
      }
    }
    const hz = g.proj.hazardAt(b.x, b.y, b.z);
    const task = b.task;
    let goal = null, stop = 1.0;
    if (hz.fire || hz.acid) {
      const a = hz.fire || hz.acid;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      wx = (dx / d) * speed;
      wz = (dz / d) * speed;
      b.hzT -= dt;
      if (b.hzT <= 0) {
        b.hzT = 0.5;
        if (hz.fire) this.damage(b, 3 * g.diff.specialMult + 2);
        if (hz.acid) { b.acidT += 0.5; this.damage(b, Math.min(6, 1 + b.acidT * 2)); }
      }
    } else {
      b.acidT = 0;
      if (task && task.kind === 'revive') { goal = task.s; stop = 1.7; }
      else if (task && task.kind === 'item') { goal = task.it; stop = 1.25; }
      else if (task && task.kind === 'heal') { goal = task.s; stop = 1.7; }
      if (goal) {
        const dx = goal.x - b.x, dz = goal.z - b.z, d = Math.hypot(dx, dz);
        if (d > stop) {
          if (d < 10 || !this.field) { wx = (dx / d) * speed; wz = (dz / d) * speed; }
          else if (g.world.nav.dir(this.field, b.x, b.z, _d)) { wx = _d.x * speed; wz = _d.z * speed; }
          b.revT = 0;
        } else {
          if (task.kind === 'revive') {
            b.revT += dt * (cls.reviveSpeed || 1);
            b.crouch = true;
            if (b.revT >= 4) {
              b.revT = 0;
              g.reviveSurvivor(task.s.id, b.id);
              b.task = null;
            }
          } else if (task.kind === 'heal') {
            b.healT += dt * (cls.healSpeed || 1);
            if (b.healT >= 5) {
              b.healT = 0;
              b.inv.health = null;
              g.healSurvivor(task.s.id, cls.healMult || 1, b.id);
              b.task = null;
            }
          } else if (task.kind === 'item') {
            g.claimItem(task.it).then((ok) => { if (ok) b.inv.health = 'medkit'; });
            b.task = null;
          }
        }
      } else if (task && task.kind === 'selfheal') {
        b.healT += dt * (cls.healSpeed || 1);
        if (b.healT >= 5) {
          b.healT = 0;
          b.inv.health = null;
          this.heal(b, cls.healMult || 1);
          b.task = null;
          g.audio.play('heal', b);
        }
      } else {
        const leader = this._leader(b, humans);
        if (leader) {
          const dx = leader.x - b.x, dz = leader.z - b.z, d = Math.hypot(dx, dz);
          if (d > 55 && !humans.some((h) => C.los(h.x, h.y + 1.6, h.z, b.x, b.y + 1, b.z, 'sight'))) {
            const p = g.respawnPoint(leader);
            if (p) { b.x = p.x; b.y = p.y; b.z = p.z; }
          } else if (d > 4.5) {
            const sp = d > 12 ? speed : speed * 0.75;
            if (d < 9 && C.los(b.x, b.y + 1, b.z, leader.x, leader.y + 1, leader.z, 'solid')) { wx = (dx / d) * sp; wz = (dz / d) * sp; }
            else if (this.field && g.world.nav.dir(this.field, b.x, b.z, _d)) { wx = _d.x * sp; wz = _d.z * sp; }
            else { wx = (dx / d) * sp; wz = (dz / d) * sp; }
          } else if (d < 1.8) {
            wx = -(dx / (d || 1)) * 2;
            wz = -(dz / (d || 1)) * 2;
          }
        }
      }
      for (const o of g.survivors) {
        if (o.id === b.id || o.dead || (task && task.s && o.id === task.s.id)) continue;
        const dx = b.x - o.x, dz = b.z - o.z, d2 = dx * dx + dz * dz;
        if (d2 < 1.2 && d2 > 1e-4) { const d = Math.sqrt(d2); wx += (dx / d) * 2; wz += (dz / d) * 2; }
      }
    }
    if (task && task.kind !== 'revive') b.crouch = false;
    if (!task) b.crouch = false;
    if (b.inv.pills && b.hp + b.temp < 45) {
      if (b.inv.pills === 'adrenaline') b.temp = Math.min(b.maxHp - b.hp, b.temp + 25);
      else b.temp = Math.min(b.maxHp - b.hp, b.temp + 50);
      b.inv.pills = null;
      g.audio.play('pills', b);
    }
    if (!tgt && Math.hypot(wx, wz) > 0.5) b.yaw = approachAngle(b.yaw, Math.atan2(-wx, -wz), dt * 6);
    if (!tgt) b.pitch *= 0.9;
    this._phys(b, wx, wz, dt);
  }

  _phys(b, wx, wz, dt) {
    const a = Math.min(1, dt * (b.onGround ? 10 : 1.5));
    b.vx += (wx - b.vx) * a;
    b.vz += (wz - b.vz) * a;
    _v.x = b.vx; _v.y = b.vy - SURVIVOR.gravity * dt; _v.z = b.vz;
    const res = this.g.world.collision.move(b, _v, dt, SURVIVOR.radius, b.down ? 0.8 : 1.8, 0.45);
    b.vy = _v.y;
    b.onGround = res.onGround;
    b.moving = Math.hypot(b.vx, b.vz) > 0.5;
  }

  _leader(b, humans) {
    let best = null, bd = Infinity;
    for (const h of humans) {
      const d = Math.hypot(h.x - b.x, h.z - b.z) + (h.down ? 15 : 0);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  _pickTarget(b) {
    const g = this.g, Z = g.zombies, C = g.world.collision;
    const ex = b.x, ey = b.y + 1.5, ez = b.z;
    let best = null, bs = -Infinity;
    for (const s of g.survivors) {
      if (s.dead) continue;
      const p = Z.pinnerOf(s.id);
      if (p && Math.hypot(p.x - b.x, p.z - b.z) < 30 && C.los(ex, ey, ez, p.bx, p.by, p.bz, 'shoot')) {
        b.target = p.id;
        return;
      }
    }
    for (const r of Z.list) {
      if (r.state === 'dead') continue;
      if (r.type === 'weeper' && r.state === 'idle') continue;
      const d = Math.hypot(r.x - b.x, r.z - b.z);
      if (d > (r.type === 'common' ? 22 : 32)) continue;
      if (r.type === 'common' && !r.alerted && d > 9) continue;
      let score = -d;
      if (r.type !== 'common') score += 12;
      if (r.state === 'attack') score += 6;
      if (score > bs && C.los(ex, ey, ez, r.bx, r.by, r.bz, 'shoot')) {
        bs = score;
        best = r;
      }
    }
    b.target = best ? best.id : null;
  }

  _pickTask(b, humans) {
    const g = this.g, Z = g.zombies;
    const danger = Z.list.some((r) => r.state !== 'dead' && r.alerted && Math.hypot(r.x - b.x, r.z - b.z) < 6);
    if (b.task && b.task.kind === 'revive' && (!b.task.s.down || b.task.s.dead)) b.task = null;
    if (b.task && b.task.kind === 'heal' && (b.task.s.hp > 55 || b.task.s.down || b.task.s.dead)) b.task = null;
    if (b.task && b.task.kind === 'item' && b.task.it.taken) b.task = null;
    if (b.task) {
      b.taskT = (b.taskT || 0) + 0.3;
      if (b.taskT > 8) {
        if (b.task.kind === 'item') (b.skip || (b.skip = new Set())).add(b.task.it.id);
        b.task = null;
        b.taskT = 0;
      }
      return;
    }
    b.taskT = 0;
    const claimed = (s) => this.list.some((o) => o !== b && o.task && o.task.s && o.task.s.id === s.id);
    for (const s of g.survivors) {
      if (s.id === b.id || !s.down || s.dead || s.pinned || claimed(s)) continue;
      if (Math.hypot(s.x - b.x, s.z - b.z) < 28 && !danger) { b.task = { kind: 'revive', s }; return; }
    }
    if (b.inv.health === 'medkit' && b.hp < 40 && !danger && !Z.list.some((r) => r.state !== 'dead' && r.alerted && Math.hypot(r.x - b.x, r.z - b.z) < 12)) {
      b.task = { kind: 'selfheal' };
      b.healT = 0;
      return;
    }
    if (b.inv.health === 'medkit' && !danger) {
      for (const h of humans) {
        if (!h.down && h.hp < 30 && h.hp > 0 && !claimed(h) && Math.hypot(h.x - b.x, h.z - b.z) < 12) { b.task = { kind: 'heal', s: h }; b.healT = 0; return; }
      }
    }
    if (!b.inv.health && !danger) {
      for (const it of g.items.items.values()) {
        if (it.taken || it.type !== 'medkit' || (b.skip && b.skip.has(it.id))) continue;
        if (Math.hypot(it.x - b.x, it.z - b.z) < 8 && Math.abs(it.y - b.y) < 1.5) { b.task = { kind: 'item', it }; return; }
      }
    }
  }

  _fire(b, tgt, d3, dh) {
    const g = this.g;
    const w = WEAPONS[b.weapon] || WEAPONS.pistol;
    if (w.type === 'melee' || w.type === 'chainsaw') return;
    b.cd = (w.burst ? w.burstRate * 1.5 : w.rate) * 1.2;
    b.mag--;
    if (b.mag <= 0) {
      b.reload = w.reload * 1.1;
      g.audio.play('reload', b, 0.6);
    }
    b.shots++;
    g.audio.play(w.sound, b, 0.85);
    g.addNoise(b.x, b.z, w.quiet ? 10 : 30, b.id);
    const pChance = clamp(1.05 - d3 / 38, 0.35, 0.92);
    if (Math.random() > pChance) return;
    let dmg = w.dmg * (w.pellets || 1);
    if (w.pellets) dmg *= d3 < 7 ? 0.85 : d3 < 14 ? 0.5 : 0.2;
    const head = tgt.type === 'common' ? Math.random() < 0.3 : Math.random() < 0.12;
    if (head) dmg *= w.head || 1;
    const n = dh || 1;
    g.zombies.applyHit({ z: tgt.id, d: dmg, by: b.id, hd: head ? 1 : 0, kx: (tgt.x - b.x) / n, kz: (tgt.z - b.z) / n });
    g.effects.bloodSpray(tgt.bx, tgt.by, tgt.bz, (tgt.x - b.x) / n, 0.1, (tgt.z - b.z) / n, head ? 1.2 : 0.6);
  }
}
