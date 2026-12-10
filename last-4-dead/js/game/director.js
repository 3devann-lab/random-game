import { rand, randInt, pick } from '../core/util.js';
import { SPECIAL_TYPES } from './data.js';

export class Director {
  constructor(game) {
    this.g = game;
    const d = game.diff;
    this.mobT = rand(55, 85);
    this.spec = {};
    for (const t of SPECIAL_TYPES) this.spec[t] = rand(18, 50);
    this.bruteAt = rand(0.35, 0.7);
    this.bruteDone = false;
    this.weeperDone = false;
    this.wanderT = 1;
    this.relax = 0;
    this.progress = 0;
    this.mobQueue = [];
    this.finaleWave = 0;
    this.finaleBrutes = [0.45, 0.85];
    this.cleanupT = 2;
    void d;
  }

  lead() {
    let best = null, bd = Infinity;
    for (const s of this.g.survivors) {
      if (s.dead) continue;
      if (!best) best = s;
      const d = this.g.world.nav.dist(this.g.world.goalField, s.x, s.z);
      if (d < bd) { bd = d; best = s; }
    }
    if (!isFinite(bd)) bd = this.lastLeadD || this.g.world.startDist;
    else this.lastLeadD = bd;
    return { s: best, d: bd };
  }

  visible(x, z) {
    const C = this.g.world.collision;
    for (const s of this.g.survivors) {
      if (s.dead) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < 14) return true;
      if (d < 70 && C.los(s.x, s.y + 1.6, s.z, x, 1.3, z, 'sight')) return true;
    }
    return false;
  }

  findSpawn(minD, maxD, mode = 'any') {
    const w = this.g.world, nav = w.nav, F = this.g.fieldSurv;
    if (!F) return null;
    const lead = this.lead();
    const safe = w.def.safe;
    for (let i = 0; i < 50; i++) {
      const c = nav.randomWalkable();
      const d = F[c];
      if (!isFinite(d) || d < minD || d > maxD) continue;
      const x = nav.cx(c), z = nav.cz(c);
      if (safe && x > safe[0] && x < safe[2] && z > safe[1] && z < safe[3]) continue;
      const gd = w.goalField[c];
      if (mode === 'ahead' && !(gd < lead.d - 10)) continue;
      if (mode === 'behind' && !(gd > lead.d + 8)) continue;
      if (this.visible(x, z)) continue;
      return { x, z };
    }
    return null;
  }

  update(dt) {
    const g = this.g;
    if (!g.fieldSurv) return;
    const alive = g.survivors.filter((s) => !s.dead);
    if (!alive.length) return;
    const lead = this.lead();
    this.progress = g.world.progressAt(lead.s.x, lead.s.z);
    const Z = g.zombies;
    const diff = g.diff;

    if (!this.weeperDone) {
      this.weeperDone = true;
      if (Math.random() < 0.7) {
        const spots = g.world.def.weeperSpots.filter(([x, z]) => g.world.progressAt(x, z) > this.progress + 0.12);
        if (spots.length) {
          const [x, z] = pick(spots);
          Z.spawn('weeper', x, z, { yaw: Math.random() * 6.28 });
        }
      }
    }

    for (let i = this.mobQueue.length - 1; i >= 0; i--) {
      const q = this.mobQueue[i];
      q.t -= dt;
      if (q.t > 0) continue;
      q.t = 0.25;
      const n = Math.min(4, q.left);
      for (let k = 0; k < n; k++) {
        if (Z.countType('common') >= 85) break;
        Z.spawn('common', q.x + rand(-2.5, 2.5), q.z + rand(-2.5, 2.5), { alert: true });
      }
      q.left -= n;
      if (q.left <= 0) this.mobQueue.splice(i, 1);
    }

    this.cleanupT -= dt;
    if (this.cleanupT <= 0) {
      this.cleanupT = 2;
      for (const r of [...Z.list]) {
        if (r.type !== 'common' || r.state === 'dead') continue;
        let near = 1e9;
        for (const s of alive) near = Math.min(near, Math.hypot(s.x - r.x, s.z - r.z));
        if (near > 85 && !this.visible(r.x, r.z)) Z.remove(r);
      }
    }

    if (g.phase === 'playing') {
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = 1.5;
        let idle = 0;
        for (const r of Z.list) if (r.type === 'common' && !r.alerted && r.state !== 'dead') idle++;
        if (idle < diff.wanderers) {
          const sp = this.findSpawn(30, 95, Math.random() < 0.8 ? 'ahead' : 'any');
          if (sp) {
            const n = randInt(2, 5);
            for (let k = 0; k < n; k++) Z.spawn('common', sp.x + rand(-3, 3), sp.z + rand(-3, 3), { yaw: Math.random() * 6.28 });
          }
        }
      }
      if (this.relax > 0) this.relax -= dt;
      else this.mobT -= dt;
      if (this.mobT <= 0) {
        this.mob(randInt(diff.horde[0], diff.horde[1]));
        this.mobT = rand(diff.hordeCd[0], diff.hordeCd[1]);
        this.relax = 0;
      }
      if (!this.bruteDone && this.progress > this.bruteAt) {
        const sp = this.findSpawn(30, 60, 'ahead') || this.findSpawn(25, 70);
        if (sp) {
          this.bruteDone = true;
          this.spawnBrute(sp);
        }
      }
    }

    if (g.phase === 'finale' || g.phase === 'escape') {
      this.mobT -= dt;
      if (this.mobT <= 0) {
        this.mob(randInt(diff.horde[1], diff.horde[1] + 8));
        this.mobT = g.phase === 'escape' ? rand(14, 20) : rand(20, 30);
      }
      const f = g.finaleFrac();
      while (this.finaleBrutes.length && f >= this.finaleBrutes[0]) {
        this.finaleBrutes.shift();
        const sp = this.findSpawn(25, 60) || this.findSpawn(20, 80);
        if (sp) this.spawnBrute(sp);
      }
    }

    const busy = Z.countType('brute') > 0;
    let specials = 0;
    for (const t of SPECIAL_TYPES) specials += Z.countType(t);
    const rate = g.phase === 'playing' ? 1 : 1.6;
    for (const t of SPECIAL_TYPES) {
      this.spec[t] -= dt * rate * (busy ? 0.4 : 1);
      if (this.spec[t] > 0) continue;
      if (specials >= diff.specialMax || Z.countType(t) > 0) {
        this.spec[t] = rand(4, 8);
        continue;
      }
      const sp = this.findSpawn(22, 55, Math.random() < 0.6 ? 'ahead' : 'any');
      if (sp) {
        Z.spawn(t, sp.x, sp.z, { alert: true });
        specials++;
        this.spec[t] = rand(diff.specialCd[0], diff.specialCd[1]);
      } else this.spec[t] = 3;
    }
  }

  mob(size) {
    const g = this.g;
    g.netEvent({ k: 'horde' });
    const groups = Math.random() < 0.5 ? 1 : 2;
    for (let i = 0; i < groups; i++) {
      const sp = this.findSpawn(30, 75, i === 0 ? 'any' : 'behind') || this.findSpawn(25, 90);
      if (sp) this.mobQueue.push({ x: sp.x, z: sp.z, left: Math.ceil(size / groups), t: i * 1.5 });
    }
  }

  spawnBrute(sp) {
    const r = this.g.zombies.spawn('brute', sp.x, sp.z, { alert: true });
    this.g.netEvent({ k: 'brute' });
    return r;
  }

  noteDamage(amount) {
    this.intensity = (this.intensity || 0) + amount / 100;
    if (this.intensity > 1) {
      this.relax = 25;
      this.intensity = 0;
    }
  }
}
