import * as THREE from 'three';
import { World } from './world.js';
import { MAPS, MAP_IDS } from './maps.js';
import { Effects } from '../core/particles.js';
import { Items } from './items.js';
import { Projectiles } from './projectiles.js';
import { Zombies } from './zombies.js';
import { Director } from './director.js';
import { Bots } from './bots.js';
import { Avatars, encodeSurv, decodeSurv, sampleBuffer, F } from './avatars.js';
import { Player } from './player.js';
import { ViewModel } from './viewmodel.js';
import { buildVehicle } from '../models/vehicles.js';
import { DIFFICULTY, CLASSES, INFECTED } from './data.js';
import { escapeHtml, rand, clamp } from '../core/util.js';
import { getTexture } from '../core/textures.js';

const STAT_KEYS = ['kills', 'specials', 'headshots', 'revives', 'dmgTaken', 'ff', 'heals'];

export class Game {
  constructor(app, session, profile) {
    this.app = app;
    this.engine = app.engine;
    this.input = app.input;
    this.audio = app.audio;
    this.hud = app.hud;
    this.settings = app.settings;
    this.session = session;
    this.myId = session.uid;
    this.profile = profile;
    this.survivors = [];
    this.survivorById = new Map();
    this.recCache = new Map();
    this.remote = new Map();
    this.noises = [];
    this.phase = 'none';
    this.round = -1;
    this.gameState = null;
    this.pendingHits = [];
    this.dmgBatch = new Map();
    this.timers = { hits: 0, state: 0, world: 0, bots: 0, stats: 0, field: 0, attr: 0, burn: 0, lose: 0 };
    this.takenIds = new Set();
    this.prevFlags = new Map();
    this.snapFrame = 0;
    this.pendingSnap = null;
    this.vm = new ViewModel(this.engine);
    this.vm.setClass(profile.cls);
    this.loaded = false;
    this.paused = false;
    this.musicT = 0;
    this.t = 0;
    this.beingRevivedBy = null;
    this.beingRevivedT = 0;
    this.camFollow = new THREE.Vector3();
    this._wire();
  }

  get isHost() {
    return this.session.isHost;
  }

  get roomCode() {
    return this.session.code;
  }

  _wire() {
    const S = this.session;
    S.on('game', (v) => this.onGameState(v));
    S.on('world', (str) => {
      if (this.isHost) return;
      if (this.zombies && this.loaded) this.zombies.applySnapshot(str);
      else this.pendingSnap = str;
    });
    S.on('state', (id, str, v) => this.onRemoteState(id, str, v));
    S.on('roster', (list) => this.onRoster(list));
    S.on('left', (id) => {
      const r = this.remote.get(id);
      if (r && !r.bot && this.loaded) this.hud.feed(escapeHtml(r.name) + ' left the game');
      this.remote.delete(id);
      if (this.avatars) this.avatars.remove(id);
    });
    S.on('host', (id, old) => {
      if (!this.loaded) return;
      if (id === this.myId && old) this.becomeHost();
      else if (old === this.myId && id !== this.myId) this.loseHost();
    });
    S.on('hit', (h) => this.onHit(h));
    S.on('event', (ev) => this.handleEvent(ev, false));
    S.on('inbox', (to, m) => this.handleInbox(to, m));
    S.on('taken', (id) => {
      this.takenIds.add(id);
      if (this.items) this.items.setTaken(id);
    });
    S.on('drop', (k, d) => this.items && this.items.addDrop(k, d));
    S.on('dropRemoved', (k) => this.items && this.items.removeDrop(k));
    S.on('chat', (m) => {
      this.hud.feed('<b>' + escapeHtml(m.n) + ':</b> ' + escapeHtml(m.m), 'chat');
      this.audio.play('chat');
      this.app.lobbyChat(m);
    });
  }

  onRemoteState(id, str, v) {
    if (this.isHost && v && v.bot) return;
    const st = decodeSurv(str);
    if (!st) return;
    let r = this.remote.get(id);
    if (!r) {
      r = { name: v.n || '?', cls: v.c || 'assault', bot: !!v.bot, buf: [], st: '' };
      this.remote.set(id, r);
    }
    r.name = v.n || r.name;
    r.cls = v.c || r.cls;
    r.bot = !!v.bot;
    r.st = v.st || r.st;
    st.rt = performance.now();
    r.buf.push(st);
    if (r.buf.length > 20) r.buf.shift();
  }

  onRoster(list) {
    for (const p of list) {
      if (p.id === this.myId) continue;
      const r = this.remote.get(p.id);
      if (r) {
        r.name = p.name;
        r.cls = p.cls;
        r.st = p.st;
        r.bot = p.bot;
      }
    }
    if (this.loaded && this.isHost) this.syncBots();
    this.app.onRoster(list);
  }

  onGameState(v) {
    this.gameState = v;
    if (v.phase === 'lobby') {
      if (this.loaded) this.unload();
      this.app.showLobby();
      return;
    }
    if (v.round !== this.round) this.loadRound(v);
    this.syncPhase(v);
  }

  setGameState(patch) {
    const v = { ...(this.gameState || {}), ...patch };
    this.gameState = v;
    this.session.setGame(v);
    this.syncPhase(v);
  }

  loadRound(v) {
    this.unload();
    this.app.showLoading('Loading ' + (MAPS[v.map] ? MAPS[v.map].name : v.map));
    if (this.round !== -1 && v.round !== this.round) this.takenIds = new Set();
    this.round = v.round;
    this.mapId = v.map;
    this.def = MAPS[v.map];
    this.diffId = v.diff;
    this.diff = DIFFICULTY[v.diff] || DIFFICULTY.normal;
    this.seed = v.seed;
    const E = this.engine;
    E.scene = new THREE.Scene();
    E.scene.add(E.camera);
    const q = this.settings.quality;
    this.world = new World(E, this.def, v.seed);
    this.world.build(q);
    this.effects = new Effects(E.scene, q === 'low' ? 0.5 : q === 'high' ? 1.2 : 1);
    this.effects.collision = this.world.collision;
    this.effects.setScale(E.pixelScale());
    E.onResize = () => this.effects && this.effects.setScale(E.pixelScale());
    if (this.def.env.rain) this.effects.setRain(true, E.scene);
    this.items = new Items(this);
    this.items.load(this.world.items);
    this.items.loadProps(this.world.explosives);
    this.proj = new Projectiles(this);
    this.zombies = new Zombies(this);
    this.avatars = new Avatars(this);
    this.bots = new Bots(this);
    const idx = Math.max(0, this.session.humans().findIndex((h) => h.id === this.myId));
    const sp = this.def.spawns[idx % this.def.spawns.length];
    this.player = new Player(this, this.myId, this.profile.name, this.profile.cls);
    this.player.spawnAt(sp.x, this.world.collision.groundAt(sp.x, sp.z, 2, 0.2), sp.z, sp.yaw);
    this.player.stats = this.statsCarry || this.player.stats;
    this.vm.setClass(this.profile.cls);
    this.director = this.isHost ? new Director(this) : null;
    this.phase = v.phase;
    this.vehicle = null;
    this.vehicleArrived = false;
    this.lateJoin = !!(v.t0 && this.session.now() - v.t0 > 20000);
    this._setupLights();
    this.fieldSurv = this.world.nav.newField();
    this.fieldAttr = null;
    this.attrs = [];
    this.timers.field = 0;
    this.collectSurvivors();
    this.world.nav.compute(this.fieldSurv, this.survivors.filter((s) => !s.dead));
    if (this.isHost) this.syncBots();
    this.ambient = this.audio.loop(this.def.env.rain ? 'rain' : 'wind', null, this.def.env.rain ? 0.35 : 0.25);
    this.audio.setMusic('calm');
    this.loaded = true;
    if (this.pendingSnap && !this.isHost) this.zombies.applySnapshot(this.pendingSnap);
    this.pendingSnap = null;
    for (const id of this.takenIds) this.items.setTaken(id);
    this.app.onRoundLoaded(this);
    this.hud.announce(this.def.name.toUpperCase(), this.def.desc, 5);
  }

  _setupLights() {
    const E = this.engine, q = this.settings.quality;
    const fl = new THREE.SpotLight(0xfff1dc, 0, 46, 0.44, 0.5, 1.5);
    fl.position.set(0.22, -0.15, 0.1);
    const tgt = new THREE.Object3D();
    tgt.position.set(0.05, -0.1, -10);
    E.camera.add(fl);
    E.camera.add(tgt);
    fl.target = tgt;
    if (q === 'high') {
      fl.castShadow = true;
      fl.shadow.mapSize.set(1024, 1024);
      fl.shadow.camera.near = 0.3;
      fl.shadow.camera.far = 40;
      fl.shadow.bias = -0.0004;
    }
    if (this.flash) {
      E.camera.remove(this.flash);
      E.camera.remove(this.flash.target);
    }
    this.flash = fl;
    this.spots = [];
    const n = q === 'low' ? 0 : q === 'high' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const s = new THREE.SpotLight(0xfff1dc, 0, 32, 0.42, 0.5, 1.6);
      E.scene.add(s);
      E.scene.add(s.target);
      this.spots.push(s);
    }
  }

  unload() {
    if (!this.loaded) return;
    this.loaded = false;
    this.statsCarry = this.player ? this.player.stats : null;
    if (this.ambient) this.ambient.stop(0.3);
    if (this.vehicleSnd) this.vehicleSnd.stop(0.3);
    if (this.player && this.player.ws.saw) this.player.ws.saw.stop(0.1);
    this.audio.stopAllLoops();
    if (this.zombies) this.zombies.clear();
    if (this.proj) this.proj.clear();
    if (this.avatars) this.avatars.clear();
    if (this.world) this.world.dispose();
    this.world = this.items = this.proj = this.zombies = this.avatars = this.bots = this.director = this.effects = null;
    this.player = null;
    this.survivors = [];
    this.survivorById = new Map();
    this.prevFlags.clear();
  }

  becomeHost() {
    this.hud.toast('You are now the host', 'good');
    this.director = new Director(this);
    this.director.weeperDone = true;
    this.director.bruteDone = true;
    this.zombies.becomeHost();
    this.bots = new Bots(this);
    for (const [id, r] of this.remote) if (r.bot) { this.remote.delete(id); this.avatars.remove(id); }
    this.syncBots();
    if (this.gameState) this.setGameState({});
  }

  loseHost() {
    for (const b of this.bots.list) this.session.removeBot(b.id);
    this.bots = new Bots(this);
    this.director = null;
  }

  syncBots() {
    if (!this.bots || !this.def) return;
    const humans = this.session.solo ? [this.profile.cls] : this.session.humans().map((h) => h.cls);
    const mid = this.phase !== 'playing' || this.lateJoin || this.t > 15;
    this.bots.sync(humans, (i) => {
      if (mid) {
        const p = this.respawnPoint();
        if (p) return { x: p.x, z: p.z, yaw: 0 };
      }
      return this.def.spawns[i % this.def.spawns.length];
    });
    for (const b of this.bots.list) {
      if (!b.registered) {
        b.registered = true;
        b.y = this.world.collision.groundAt(b.x, b.z, 2, 0.2);
        this.session.setBot(b.id, { n: b.name, c: b.cls, j: 0, bot: 1, s: this.botState(b) });
      }
    }
  }

  onBotRemoved(b) {
    this.session.removeBot(b.id);
    if (this.avatars) this.avatars.remove(b.id);
  }

  botState(b) {
    const flags = (b.crouch ? F.crouch : 0) | (b.down ? F.down : 0) | (b.dead ? F.dead : 0) | (b.flash ? F.flash : 0) | (b.biledT > 0 ? F.biled : 0) | (b.task && b.task.kind === 'revive' && b.revT > 0 ? F.reviving : 0) | (b.downCount >= 2 ? F.bw : 0) | (b.moving ? F.moving : 0);
    return encodeSurv({ t: this.session.now(), x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, weapon: b.dead ? '' : b.weapon, hp: b.hp, temp: b.temp, maxHp: b.maxHp, flags, shots: b.shots, sw: b.sw, shv: b.shv, rev: b.task && b.task.kind === 'revive' && b.revT > 0 ? b.task.s.id : '', downHp: b.downHp, items: (b.inv.health ? 'm' : '-') + (b.inv.pills ? b.inv.pills[0] : '-'), vx: b.vx, vz: b.vz, downCount: b.downCount });
  }

  _rec(id) {
    let s = this.recCache.get(id);
    if (!s) this.recCache.set(id, (s = { id }));
    return s;
  }

  collectSurvivors() {
    const list = [];
    const p = this.player;
    if (p) {
      const s = this._rec(p.id);
      Object.assign(s, {
        id: p.id, name: p.name, cls: p.cls, isLocal: true, isBot: false, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, vx: p.vel.x, vz: p.vel.z,
        hp: p.hp, temp: p.temp, maxHp: p.maxHp, down: p.down, dead: p.dead, downHp: p.downHp, crouch: p.crouch, flash: p.flash, biled: p.biledT > 0, air: !p.onGround,
        moving: Math.hypot(p.vel.x, p.vel.z) > 0.5, walking: p.walking, reviving: !!p.revTarget, healing: p.ws.useT >= 0, bw: p.bw, weapon: p.activeWeaponId(),
        shots: p.shots, sw: p.sw, shv: p.shv, rev: p.revTarget, items: (p.inv[3] ? p.inv[3].id[0] : '-') + (p.inv[4] ? p.inv[4].id[0] : '-'), downCount: p.downCount,
      });
      list.push(s);
    }
    if (this.isHost && this.bots) {
      for (const b of this.bots.list) {
        const s = this._rec(b.id);
        Object.assign(s, {
          id: b.id, name: b.name, cls: b.cls, isLocal: false, isBot: true, x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, vx: b.vx, vz: b.vz, hp: b.hp, temp: b.temp, maxHp: b.maxHp,
          down: b.down, dead: b.dead, downHp: b.downHp, crouch: b.crouch, flash: b.flash, biled: b.biledT > 0, air: !b.onGround, moving: b.moving, walking: false,
          reviving: !!(b.task && b.task.kind === 'revive' && b.revT > 0), healing: !!(b.task && (b.task.kind === 'selfheal' || b.task.kind === 'heal') && b.healT > 0),
          bw: b.downCount >= 2, weapon: b.dead ? null : b.weapon, shots: b.shots, sw: b.sw, shv: b.shv, rev: b.task && b.task.kind === 'revive' && b.revT > 0 ? b.task.s.id : '',
          items: (b.inv.health ? 'm' : '-') + (b.inv.pills ? b.inv.pills[0] : '-'), downCount: b.downCount,
        });
        list.push(s);
      }
    }
    const now = performance.now();
    for (const [id, r] of this.remote) {
      if (id === this.myId || (this.isHost && r.bot)) continue;
      const st = sampleBuffer(r.buf, now, 110);
      if (!st) continue;
      const s = this._rec(id);
      const fl = st.flags;
      Object.assign(s, {
        id, name: r.name, cls: r.cls, isLocal: false, isBot: r.bot, x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch, vx: st.vx, vz: st.vz, hp: st.hp, temp: st.temp, maxHp: st.maxHp,
        down: !!(fl & F.down), dead: !!(fl & F.dead), downHp: st.downHp, crouch: !!(fl & F.crouch), flash: !!(fl & F.flash), biled: !!(fl & F.biled), air: !!(fl & F.air),
        moving: !!(fl & F.moving), walking: !!(fl & F.walking), reviving: !!(fl & F.reviving), healing: !!(fl & F.healing), bw: !!(fl & F.bw), weapon: st.weapon || null,
        shots: st.shots, sw: st.sw, shv: st.shv, rev: st.rev, items: st.items, downCount: st.downCount,
      });
      list.push(s);
    }
    for (const s of list) {
      s.pinned = this.zombies ? !!this.zombies.pinnerOf(s.id) : false;
      const pf = this.prevFlags.get(s.id);
      const nf = (s.down ? 1 : 0) | (s.dead ? 2 : 0);
      if (pf !== undefined && pf !== nf && this.loaded) {
        if (s.dead && !(pf & 2)) this.hud.feed('<b>' + escapeHtml(s.name) + '</b> died');
        else if (s.down && !(pf & 1)) this.hud.feed('<b>' + escapeHtml(s.name) + '</b> is down!');
        else if (!s.down && !s.dead && pf & 1) this.hud.feed('<b>' + escapeHtml(s.name) + '</b> is back up');
      }
      this.prevFlags.set(s.id, nf);
    }
    this.survivors = list;
    this.survivorById = new Map(list.map((s) => [s.id, s]));
  }

  statsOf(id) {
    if (this.player && id === this.myId) return this.player.stats;
    if (this.isHost && this.bots) {
      const b = this.bots.get(id);
      if (b) return { kills: b.kills, specials: b.specials, dmgTaken: b.dmgTaken, revives: 0, headshots: 0 };
    }
    const r = this.remote.get(id);
    if (!r || !r.st) return {};
    const a = r.st.split(',').map(Number);
    const o = {};
    STAT_KEYS.forEach((k, i) => (o[k] = a[i] || 0));
    return o;
  }

  addNoise(x, z, r, by) {
    this.noises.push({ x, z, r, by, t: 0.3 });
  }

  attract(r) {
    if (!this.attrs.length) return null;
    let best = null, bd = Infinity;
    for (const a of this.attrs) {
      const range = a.kind === 'pipe' ? 45 : 32;
      const d = Math.hypot(a.x - r.x, a.z - r.z);
      if (d < range && d < bd) { bd = d; best = a; }
    }
    if (!best) return null;
    return { x: best.x, z: best.z, field: this.fieldAttr, ref: best.ref };
  }

  attractStill(a) {
    return this.attrs.some((x) => x.ref === a.ref);
  }

  explosiveMult(by) {
    if (by === this.myId) return this.player && this.player.cls === 'demo' ? 1.4 : 1;
    const s = this.survivorById.get(by);
    return s && s.cls === 'demo' ? 1.4 : 1;
  }

  shakeFrom(x, y, z, r) {
    if (!this.player) return;
    const d = Math.hypot(this.player.pos.x - x, this.player.pos.z - z);
    if (d < r * 4) this.player.shake = Math.min(1.2, this.player.shake + (1 - d / (r * 4)) * 0.9);
  }

  onExplosion(x, y, z, r, dmg, by, kind) {
    if (this.isHost) {
      this.zombies.explosion(x, y, z, r, dmg, by);
      for (const b of this.bots.list) {
        const d = Math.hypot(b.x - x, b.y + 1 - y, b.z - z);
        if (d < r && kind === 'propane') this.bots.damage(b, 30 * (1 - d / r));
      }
    }
    const p = this.player;
    if (!p || p.dead) return;
    const d = Math.hypot(p.pos.x - x, p.pos.y + 1 - y, p.pos.z - z);
    if (d > r) return;
    let k = 0;
    if (kind === 'propane') k = 40;
    else if (kind === 'grenade') k = by === this.myId ? (p.cls === 'demo' ? 0 : 25) : 25 * this.diff.ff * 3;
    else if (kind === 'pipebomb') k = by === this.myId && p.cls === 'demo' ? 0 : 6 * this.diff.ff * 3;
    if (k > 0) p.damage(k * (1 - d / r), { x, z });
  }

  rockHit(p) {
    const pl = this.player;
    if (pl && !pl.dead && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < 1.0 && p.y > pl.pos.y - 0.3 && p.y < pl.pos.y + 2.1) {
      const n = Math.hypot(p.vx, p.vz) || 1;
      pl.fling((p.vx / n) * 6, 4, (p.vz / n) * 6, 24 * this.diff.specialMult);
      return true;
    }
    if (this.isHost) {
      for (const b of this.bots.list) {
        if (b.dead) continue;
        if (Math.hypot(b.x - p.x, b.z - p.z) < 1.0 && p.y > b.y - 0.3 && p.y < b.y + 2.1) {
          this.bots.damage(b, 24 * this.diff.specialMult);
          return true;
        }
      }
    }
    for (const s of this.survivors) {
      if (s.isLocal || s.isBot || s.dead) continue;
      if (Math.hypot(s.x - p.x, s.z - p.z) < 1.0 && p.y > s.y - 0.3 && p.y < s.y + 2.1) return true;
    }
    return false;
  }

  traceShot(ox, oy, oz, dx, dy, dz, range, pen) {
    const wall = this.world.collision.raycast(ox, oy, oz, dx, dy, dz, range, 'shoot', true);
    let maxT = wall ? wall.t : range;
    const prop = this.items.propRay(ox, oy, oz, dx, dy, dz, maxT);
    if (prop) maxT = Math.min(maxT, prop.t);
    const mate = this.avatars.rayTest(ox, oy, oz, dx, dy, dz, maxT);
    if (mate) maxT = Math.min(maxT, mate.t);
    const hits = this.zombies.raycast(ox, oy, oz, dx, dy, dz, maxT, this._zh || (this._zh = []));
    const zs = [];
    let stop = maxT;
    for (const h of hits) {
      zs.push(h);
      if (zs.length >= pen || h.r.type !== 'common') {
        stop = h.t;
        break;
      }
    }
    const wallUsed = wall && stop >= wall.t - 0.01;
    return { zombies: zs, wall, wallUsed, stop, prop: prop && stop >= prop.t - 0.01 ? prop : null, mate: mate && stop >= mate.t - 0.01 ? mate : null };
  }

  hitZombie(r, dmg, info) {
    const E = this.effects;
    if (dmg > 0) {
      E.bloodSpray(info.x ?? r.bx, info.y ?? r.by, info.z ?? r.bz, info.kx || 0, 0.15, info.kz || 0, info.hd ? 1.3 : Math.min(1.5, dmg / 40));
      this.audio.play(info.hd ? 'headshot' : 'hit', { x: r.bx, y: r.by, z: r.bz }, 0.7);
    }
    const flags = (info.hd ? 1 : 0) | (info.sv ? 2 : 0) | (info.f ? 4 : 0) | (info.melee ? 8 : 0);
    let killed = false;
    if (this.isHost) {
      this.zombies.applyHit({ z: r.id, d: dmg, hd: info.hd, sv: info.sv, f: info.f, by: this.myId, kx: info.kx, kz: info.kz, f2: info.f2 });
      killed = r.state === 'dead';
    } else {
      if (dmg > 0) killed = this.zombies.predictHit(r, dmg);
      this.pendingHits.push([r.id, Math.round(dmg * 10) / 10, flags, +(info.kx || 0).toFixed(2), +(info.kz || 0).toFixed(2), info.f2 || 1]);
    }
    if (killed && info.hd && r.type === 'common') E.gib(r.hx, r.hy, r.hz);
    return killed;
  }

  onHit(h) {
    if (!this.loaded || !h) return;
    if (h.k === 'inbox') return this.handleInbox(h.to, h.m);
    if (h.k === 'finale') return this.startFinale();
    if (h.k === 'free') return this.zombies.freeVictim(h.s);
    if (!h.l) return;
    for (const [z, d, fl, kx, kz, f2] of h.l) this.zombies.applyHit({ z, d, hd: fl & 1, sv: fl & 2 ? 1 : 0, f: fl & 4 ? 1 : 0, by: h.by, kx, kz, f2, remote: true });
  }

  onKill(r, by) {
    if (!by) return;
    const special = r.type !== 'common';
    if (by === this.myId) {
      this.player.stats.kills++;
      if (special) this.player.stats.specials++;
    } else if (this.bots && this.bots.get(by)) {
      const b = this.bots.get(by);
      b.kills++;
      if (special) b.specials++;
    } else if (!this.session.solo) this.session.sendEvent({ k: 'kill', by, t: r.type, c: 1 });
    if (special) this.netEvent({ k: 'killfeed', by, t: r.type });
  }

  freeVictim(sid) {
    if (this.isHost) this.zombies.freeVictim(sid);
    else this.session.sendHit({ k: 'free', s: sid });
  }

  netEvent(ev) {
    this.handleEvent(ev, true);
    this.session.sendEvent(ev);
  }

  handleEvent(ev, local) {
    if (!this.loaded) return;
    const A = this.audio, E = this.effects;
    switch (ev.k) {
      case 'throw':
        this.proj.spawn(ev.p, ev.x, ev.y, ev.z, ev.vx, ev.vy, ev.vz, ev.by);
        break;
      case 'prop':
        this.detonateProp(ev.id, ev.by);
        break;
      case 'vomit':
        A.play('vomit', ev);
        for (let i = 0; i < 6; i++) setTimeout(() => this.effects && this.effects.vomit(ev.x, ev.y, ev.z, ev.dx, 0.05, ev.dz), i * 120);
        break;
      case 'pop':
        A.play('splat', ev, 1.2);
        E.splash(ev.x, ev.y, ev.z, 0x7a8a1a, 40, 6);
        E.smokeCloud(ev.x, ev.y, ev.z, 0x6a7a2a, 18, 2);
        if (this.isHost) {
          for (const s of this.survivors) {
            if (s.dead) continue;
            const d = Math.hypot(s.x - ev.x, s.z - ev.z);
            if (d < 3.8) {
              this.bileSurvivor(s.id);
              const n = d || 1;
              this.flingSurvivor(s.id, ((s.x - ev.x) / n) * 4, 2, ((s.z - ev.z) / n) * 4, 0);
            }
          }
        }
        break;
      case 'area':
        this.proj.addArea(ev.a, ev.x, ev.y, ev.z, ev.r, ev.d, 'z');
        break;
      case 'smoke':
        E.smokeCloud(ev.x, ev.y, ev.z, 0x5a5650, 30, 3);
        A.play('strangler', ev, 0.6);
        break;
      case 'scream':
        A.play('weeper_scream', ev);
        this.hud.announce('SHE IS AWAKE', 'The Weeper is coming for someone', 3);
        break;
      case 'horde':
        A.play('horde', null, 1);
        this.hud.announce('THE HORDE IS COMING', '', 3);
        this.musicMode('horde', 35);
        break;
      case 'brute':
        A.play('brute_roar', null, 1);
        this.hud.announce('A BRUTE IS NEAR', 'Use fire and keep moving', 4);
        break;
      case 'kill':
        if (ev.by === this.myId && this.player && !this.isHost) {
          this.player.stats.kills++;
          if (ev.t !== 'common') this.player.stats.specials++;
        }
        break;
      case 'killfeed': {
        const s = this.survivorById.get(ev.by);
        const name = s ? s.name : 'Someone';
        this.hud.feed('<b>' + escapeHtml(name) + '</b> killed the ' + INFECTED[ev.t].name);
        break;
      }
      case 'msg':
        this.hud.feed(escapeHtml(ev.m));
        break;
    }
  }

  handleInbox(to, m) {
    if (!this.loaded || !m) return;
    if (to === this.myId) {
      const p = this.player;
      if (!p) return;
      switch (m.t) {
        case 'dmg': p.damage(m.a, { x: m.x, z: m.z, common: !!m.c, ff: !!m.ff }); break;
        case 'revive': p.revive(); break;
        case 'heal': p.heal(m.m || 1); this.hud.toast('You were healed', 'good'); break;
        case 'defib': if (p.dead) p.respawn(true); break;
        case 'fling': p.fling(m.vx, m.vy, m.vz, m.d || 0); break;
        case 'bile': p.bile(); break;
        case 'give':
          if (!p.inv[4]) {
            p.inv[4] = { id: m.i };
            this.hud.toast('A teammate gave you ' + (m.i === 'pills' ? 'Pain Pills' : 'Adrenaline'), 'good');
          }
          break;
      }
      return;
    }
    if (!this.isHost) return;
    const b = this.bots.get(to);
    if (!b) return;
    switch (m.t) {
      case 'dmg': this.bots.damage(b, m.a, { common: !!m.c }); break;
      case 'revive': this.bots.revive(b); break;
      case 'heal': this.bots.heal(b, m.m || 1); break;
      case 'defib': if (b.dead) this.bots.respawn(b, b.x, b.y, b.z); break;
      case 'fling': b.vx = m.vx; b.vy = m.vy; b.vz = m.vz; this.bots.damage(b, m.d || 0); break;
      case 'bile': b.biledT = 15; break;
      case 'give': if (!b.inv.pills) b.inv.pills = m.i; break;
    }
  }

  sendInbox(to, m) {
    this.session.sendInbox(to, m);
  }

  damageSurvivor(sid, amt, info = {}) {
    if (sid === this.myId) return this.player && this.player.damage(amt, info);
    const b = this.bots && this.bots.get(sid);
    if (b) return this.bots.damage(b, amt, info);
    const cur = this.dmgBatch.get(sid);
    if (cur) {
      cur.a += amt;
      cur.x = info.x;
      cur.z = info.z;
    } else this.dmgBatch.set(sid, { t: 'dmg', a: amt, x: info.x, z: info.z, c: info.common ? 1 : 0 });
  }

  flingSurvivor(sid, vx, vy, vz, dmg) {
    if (sid === this.myId) return this.player.fling(vx, vy, vz, dmg);
    const b = this.bots && this.bots.get(sid);
    if (b) {
      b.vx = vx; b.vy = vy; b.vz = vz;
      b.onGround = false;
      return this.bots.damage(b, dmg);
    }
    this.sendInbox(sid, { t: 'fling', vx, vy, vz, d: dmg });
  }

  bileSurvivor(sid) {
    if (sid === this.myId) return this.player.bile();
    const b = this.bots && this.bots.get(sid);
    if (b) { b.biledT = 15; return; }
    this.sendInbox(sid, { t: 'bile' });
  }

  reviveSurvivor(sid, by) {
    if (sid === this.myId) return this.player.revive();
    this.sendInbox(sid, { t: 'revive', by });
  }

  healSurvivor(sid, mult, by) {
    if (sid === this.myId) return this.player.heal(mult);
    this.sendInbox(sid, { t: 'heal', m: mult, by });
  }

  defibSurvivor(sid, by) {
    this.sendInbox(sid, { t: 'defib', by });
  }

  friendlyFire(sid, amt) {
    if (amt <= 0) return;
    this.sendInbox(sid, { t: 'dmg', a: amt, ff: 1 });
  }

  announceDown(o) {
    if (o === this.player) this.hud.announce('YOU ARE DOWN', 'Keep shooting until a teammate revives you', 3);
  }

  announceDeath(o) {
    if (o === this.player) this.hud.announce('YOU DIED', 'You will rejoin your team shortly', 4);
  }

  claimItem(it) {
    if (it.drop) {
      this.items.removeDrop(it.key);
      return this.session.takeDrop(it.key);
    }
    this.items.setTaken(it.id);
    return this.session.claim(it.id).then((ok) => ok);
  }

  dropItem(d) {
    const k = this.session.pushDrop(d);
    if (!this.session.solo) this.items.addDrop(k, d);
  }

  throwProjectile(kind, x, y, z, vx, vy, vz) {
    this.netEvent({ k: 'throw', p: kind, x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3), vx: +vx.toFixed(3), vy: +vy.toFixed(3), vz: +vz.toFixed(3), by: this.myId });
  }

  shootProp(id) {
    const p = this.items.props.get(id);
    if (!p || !p.alive) return;
    this.netEvent({ k: 'prop', id, by: this.myId });
  }

  detonateProp(id, by) {
    const p = this.items.removeProp(id);
    if (!p) return;
    const gy = this.world.collision.groundAt(p.x, p.z, p.y + 0.5, 0.1);
    if (p.type === 'propane') this.proj.explode(p.x, p.y + 0.4, p.z, 5.5, 380, by, 'propane');
    else {
      this.audio.play('ignite', p);
      this.effects.explosion(p.x, p.y + 0.3, p.z, 0.5);
      this.proj.addArea('fire', p.x, gy, p.z, 4.5, 14, by);
    }
  }

  requestFinale() {
    if (this.phase !== 'playing') return;
    if (this.isHost) this.startFinale();
    else this.session.sendHit({ k: 'finale' });
  }

  startFinale() {
    if (this.phase !== 'playing') return;
    const dur = this.def.finale.duration;
    this.setGameState({ phase: 'finale', fEnd: this.session.now() + dur * 1000 });
    if (this.director) {
      this.director.mobT = 7;
      this.director.finaleBrutes = [0.42, 0.82];
    }
  }

  get finaleLeft() {
    const v = this.gameState;
    if (!v || !v.fEnd) return 0;
    return Math.max(0, (v.fEnd - this.session.now()) / 1000);
  }

  finaleFrac() {
    return 1 - this.finaleLeft / this.def.finale.duration;
  }

  syncPhase(v) {
    if (!this.loaded) return;
    const prev = this.phase;
    this.phase = v.phase;
    if (prev === v.phase) return;
    const A = this.audio;
    if (v.phase === 'finale') {
      A.play('rescue_radio');
      this.hud.announce('RESCUE IS ON THE WAY', 'Hold out for ' + Math.round(this.def.finale.duration / 60 * 10) / 10 + ' minutes', 5);
      this.musicMode('finale', 99999);
      this.hud.feed('Radio: "We hear you. Hold your position, we are coming."');
    } else if (v.phase === 'escape') {
      this.hud.announce('RESCUE INCOMING', 'Get ready to run for it', 4);
      this.spawnVehicle();
    } else if (v.phase === 'won') {
      if (!this.vehicle) this.spawnVehicle();
      A.setMusic('victory');
      this.app.showEnd(true, v);
    } else if (v.phase === 'lost') {
      A.setMusic('defeat');
      this.app.showEnd(false, v);
    } else if (v.phase === 'playing' && (prev === 'won' || prev === 'lost')) this.app.hideEnd();
  }

  spawnVehicle() {
    if (this.vehicle) return;
    this.vehicle = buildVehicle(this.def.vehicle);
    this.engine.scene.add(this.vehicle.group);
    this.vehicleSnd = this.audio.loop(this.def.vehicle === 'heli' ? 'heli' : 'engine', { x: 0, y: 0, z: 0 }, 1.2);
    const b = this.def.finale.board;
    const ring = new THREE.Mesh(new THREE.RingGeometry(b.r - 0.25, b.r, 48), new THREE.MeshBasicMaterial({ color: 0x40ff70, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(b.x, this.world.collision.groundAt(b.x, b.z, 3, 0.2) + 0.05, b.z);
    this.engine.scene.add(ring);
    this.boardRing = ring;
  }

  _vehicleUpdate(dt) {
    if (!this.vehicle) return;
    const v = this.gameState;
    const path = this.def.finale.path;
    const T = 14000;
    let k = v && v.vArrive ? clamp(1 - (v.vArrive - this.session.now()) / T, 0, 1) : 1;
    if (this.phase === 'won') k = 1;
    const e = 1 - Math.pow(1 - k, 2.2);
    let total = 0;
    const segs = [];
    for (let i = 1; i < path.length; i++) {
      const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);
      segs.push(l);
      total += l;
    }
    let d = e * total, i = 0;
    while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const a = path[i], b = path[i + 1], f = Math.min(1, d / segs[i]);
    const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, z = a[2] + (b[2] - a[2]) * f;
    const g = this.vehicle.group;
    g.position.set(x, y, z);
    const heading = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
    if (k < 0.999) g.rotation.y = heading;
    this.vehicle.update(dt, this.t);
    if (this.vehicleSnd) this.vehicleSnd.setPos({ x, y, z });
    this.vehicleArrived = k >= 0.999;
    if (this.boardRing) this.boardRing.material.opacity = this.vehicleArrived ? 0.5 + Math.sin(this.t * 4) * 0.25 : 0;
    if (this.vehicleArrived && !this._arrivedOnce) {
      this._arrivedOnce = true;
      this.hud.announce('RESCUE IS HERE', 'Everyone get to the ' + (this.def.vehicle === 'heli' ? 'helicopter' : this.def.vehicle === 'boat' ? 'boat' : 'truck') + '!', 5);
    }
  }

  _hostPhase(dt) {
    const v = this.gameState || {};
    const now = this.session.now();
    if (this.phase === 'finale' && v.fEnd && now >= v.fEnd) this.setGameState({ phase: 'escape', vArrive: now + 14000 });
    const S = this.survivors;
    if (!S.length) return;
    if (this.phase === 'playing' || this.phase === 'finale' || this.phase === 'escape') {
      const allDown = S.every((s) => s.dead || s.down);
      this.timers.lose = allDown ? this.timers.lose + dt : 0;
      if (this.timers.lose > 2) {
        this.setGameState({ phase: 'lost' });
        return;
      }
    }
    if (this.phase === 'escape' && this.vehicleArrived) {
      const b = this.def.finale.board;
      const standing = S.filter((s) => !s.dead && !s.down);
      const inZone = standing.filter((s) => Math.hypot(s.x - b.x, s.z - b.z) < b.r);
      if (standing.length && inZone.length === standing.length) this.setGameState({ phase: 'won', esc: inZone.map((s) => s.id) });
    }
  }

  respawnPoint(near) {
    const W = this.world;
    let best = near || null;
    if (!best) {
      let bp = -1;
      for (const s of this.survivors) {
        if (s.dead || s.down || s.isLocal) continue;
        const p = W.progressAt(s.x, s.z);
        if (p > bp) { bp = p; best = s; }
      }
    }
    if (!best) {
      const sp = this.def.spawns[0];
      return { x: sp.x, y: W.collision.groundAt(sp.x, sp.z, 2, 0.2), z: sp.z };
    }
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2, d = 1.5 + Math.random() * 3.5;
      const x = best.x + Math.cos(a) * d, z = best.z + Math.sin(a) * d;
      if (W.nav.isFree(x, z) && W.collision.los(best.x, best.y + 1, best.z, x, best.y + 1, z, 'solid')) return { x, y: W.collision.groundAt(x, z, best.y + 1.5, 0.3), z };
    }
    return { x: best.x, y: best.y, z: best.z };
  }

  spectateTarget() {
    const alive = this.survivors.filter((s) => !s.isLocal && !s.dead);
    if (!alive.length) return null;
    return alive[(this.player ? this.player.spectate : 0) % alive.length];
  }

  musicMode(mode, dur) {
    this.audio.setMusic(mode);
    this.musicT = dur;
    this.musicBase = mode;
  }

  _music(dt) {
    const brute = this.zombies.list.some((r) => r.type === 'brute' && r.state !== 'dead');
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (brute) return this.audio.setMusic('brute');
    if (this.phase === 'finale' || this.phase === 'escape') return this.audio.setMusic('finale');
    this.musicT -= dt;
    if (this.musicT > 0 && this.musicBase === 'horde') return this.audio.setMusic('horde');
    this.audio.setMusic('calm');
  }

  mapName() {
    return this.def ? this.def.name : '';
  }

  diffName() {
    return this.diff ? this.diff.name : '';
  }

  netLabel() {
    const S = this.session;
    if (S.solo) return 'SOLO';
    const n = S.humans().length;
    return (S.mode === 'tabs' ? 'LOCAL ' : '') + 'ROOM ' + S.code + ' | ' + n + ' player' + (n === 1 ? '' : 's') + (this.isHost ? ' | HOST' : '') + (S.connected ? '' : ' | RECONNECTING');
  }

  _cameraAndLights(dt) {
    const E = this.engine, cam = E.camera, p = this.player;
    if (p.dead) {
      const t = this.spectateTarget();
      const tx = t ? t.x : p.pos.x, ty = t ? t.y : p.pos.y, tz = t ? t.z : p.pos.z;
      const yaw = t ? t.yaw : p.yaw;
      const want = new THREE.Vector3(tx + Math.sin(yaw) * 3.2, ty + 2.4, tz + Math.cos(yaw) * 3.2);
      const hit = this.world.collision.raycast(tx, ty + 1.8, tz, Math.sin(yaw), 0.15, Math.cos(yaw), 3.2, 'solid', false);
      if (hit) want.set(tx + Math.sin(yaw) * (hit.t - 0.3), ty + 2.2, tz + Math.cos(yaw) * (hit.t - 0.3));
      this.camFollow.lerp(want, Math.min(1, dt * 5));
      cam.position.copy(this.camFollow);
      cam.lookAt(tx, ty + 1.3, tz);
    } else {
      const sh = p.shake;
      cam.position.set(p.pos.x + (Math.random() - 0.5) * sh * 0.06, p.pos.y + p.eyeH + (Math.random() - 0.5) * sh * 0.06, p.pos.z);
      const pinRoll = p.pinned ? Math.sin(this.t * 9) * 0.08 : 0;
      cam.rotation.set(p.pitch + p.punch + (p.pinned && p.pinned.state === 'pin' ? 0.6 : 0), p.yaw, (Math.random() - 0.5) * sh * 0.03 + pinRoll + (p.down ? 0.12 : 0));
      this.camFollow.copy(cam.position);
    }
    E.setFov(p.scoped ? 24 : this.settings.fov);
    this.flash.intensity = p.flash && !p.dead ? 120 : 0;
    const others = this.survivors.filter((s) => !s.isLocal && s.flash && !s.dead).sort((a, b) => Math.hypot(a.x - cam.position.x, a.z - cam.position.z) - Math.hypot(b.x - cam.position.x, b.z - cam.position.z));
    for (let i = 0; i < this.spots.length; i++) {
      const sp = this.spots[i], s = others[i];
      if (!s) { sp.intensity = 0; continue; }
      const ey = s.y + (s.down ? 0.7 : s.crouch ? 1.05 : 1.5);
      sp.position.set(s.x, ey, s.z);
      const cp = Math.cos(s.pitch);
      sp.target.position.set(s.x - Math.sin(s.yaw) * cp * 10, ey + Math.sin(s.pitch) * 10, s.z - Math.cos(s.yaw) * cp * 10);
      sp.intensity = 55;
    }
  }

  update(dt) {
    if (!this.loaded) return;
    this.t += dt;
    const p = this.player, S = this.session, now = S.now();
    const solo = S.solo;
    const freeze = this.paused && solo;
    if (!freeze) {
      if (!this.app.chatOpen) p.update(dt, this.input);
      else this.input.consumeMouse();
      if (this.lateJoin) {
        this.lateJoin = false;
        const r = this.respawnPoint();
        if (r && Math.hypot(r.x - p.pos.x, r.z - p.pos.z) > 25) p.spawnAt(r.x, r.y, r.z, p.yaw);
      }
    }
    this.collectSurvivors();
    if (!freeze) {
      if (this.isHost) {
        this.timers.field -= dt;
        if (this.timers.field <= 0) {
          this.timers.field = 0.3;
          this.world.nav.compute(this.fieldSurv, this.survivors.filter((s) => !s.dead));
        }
        this.timers.attr -= dt;
        if (this.timers.attr <= 0) {
          this.timers.attr = 0.5;
          const list = this.proj.attractors().map((a) => ({ ...a, ref: a.kind + ':' + Math.round(a.x * 10) + ':' + Math.round(a.z * 10) }));
          for (const s of this.survivors) if (s.biled && !s.dead) list.push({ x: s.x, z: s.z, kind: 'bile', ref: 'b:' + s.id });
          this.attrs = list.filter((a) => a.kind !== 'bile' || !a.ref.startsWith('b:'));
          if (this.attrs.length) {
            if (!this.fieldAttr) this.fieldAttr = this.world.nav.newField();
            this.world.nav.compute(this.fieldAttr, this.attrs);
          }
        }
        this.timers.burn -= dt;
        if (this.timers.burn <= 0) {
          this.timers.burn = 0.5;
          for (const a of this.proj.areas) if (a.kind === 'fire') this.zombies.burnArea(a.x, a.z, a.r, a.by);
        }
        if (this.director && this.phase !== 'won' && this.phase !== 'lost') this.director.update(dt);
        this.zombies.simulate(dt);
        this.bots.update(dt);
        this._hostPhase(dt);
      } else this.zombies.interpolate(dt);
      this.proj.update(dt);
    }
    if (this.phase === 'escape' || this.phase === 'won') this._vehicleUpdate(dt);
    this.avatars.update(dt, this.t);
    this.zombies.render(dt, this.t);
    this.items.update(dt, p.interact && p.interact.kind === 'item' ? p.interact.it : null);
    this._cameraAndLights(dt);
    this.world.update(dt, this.engine.camera, this.effects);
    this.effects.update(dt, this.engine.camera.position);
    this.vm.setWeapon(p.dead ? null : p.activeWeaponId());
    this.vm.update(dt, p.vmState());
    for (let i = this.noises.length - 1; i >= 0; i--) {
      this.noises[i].t -= dt;
      if (this.noises[i].t <= 0) this.noises.splice(i, 1);
    }
    const reviver = this.survivors.find((s) => !s.isLocal && s.rev === this.myId && s.reviving);
    if (reviver && p.down) {
      if (this.beingRevivedBy !== reviver.name) { this.beingRevivedBy = reviver.name; this.beingRevivedT = 0; }
      this.beingRevivedT += dt;
    } else this.beingRevivedBy = null;
    this._music(dt);
    const cam = this.engine.camera;
    const fx = -Math.sin(cam.rotation.y), fz = -Math.cos(cam.rotation.y);
    this.audio.setListener(cam.position.x, cam.position.y, cam.position.z, fx, 0, fz);
    if (this.ambient && this.def.env.rain) this.ambient.setVol(0.35);
    this.hud.update(this, dt);
    this.hud.scoreboard(this.input.isDown('Tab') && !this.app.chatOpen, this);
    if (!solo) this._net(dt, now);
  }

  _net(dt, now) {
    const S = this.session, T = this.timers;
    const others = S.humans().length > 1;
    T.state -= dt;
    if (T.state <= 0) {
      T.state = others ? 1 / 14 : 1;
      S.sendState(this.player.netState(now));
    }
    T.hits -= dt;
    if (T.hits <= 0) {
      T.hits = 0.08;
      if (this.pendingHits.length) {
        S.sendHit({ by: this.myId, l: this.pendingHits });
        this.pendingHits = [];
      }
      if (this.dmgBatch.size) {
        for (const [sid, m] of this.dmgBatch) {
          m.a = Math.round(m.a * 10) / 10;
          S.sendInbox(sid, m);
        }
        this.dmgBatch.clear();
      }
    }
    T.stats -= dt;
    if (T.stats <= 0) {
      T.stats = 3;
      const st = this.player.stats;
      S.sendStats(STAT_KEYS.map((k) => Math.round(st[k] || 0)).join(','));
      if (this.isHost) for (const b of this.bots.list) S.a.set(S.path('players/' + b.id + '/st'), [b.kills, b.specials, 0, 0, Math.round(b.dmgTaken), 0, 0].join(','));
    }
    if (!this.isHost) return;
    T.world -= dt;
    if (T.world <= 0) {
      T.world = others ? 0.1 : 1;
      this.snapFrame++;
      S.publishWorld(this.zombies.encode(this.snapFrame % 10 === 0 || !others));
    }
    T.bots -= dt;
    if (T.bots <= 0) {
      T.bots = others ? 0.1 : 1;
      for (const b of this.bots.list) S.setBotState(b.id, this.botState(b));
    }
  }

  restart(nextMap) {
    if (!this.isHost) return;
    const v = this.gameState || {};
    let map = v.map;
    if (nextMap) map = MAP_IDS[(MAP_IDS.indexOf(v.map) + 1) % MAP_IDS.length];
    this.app.startRound(map, v.diff);
  }
}
