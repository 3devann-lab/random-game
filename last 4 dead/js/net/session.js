import { roomCode } from '../core/util.js';

export class Session {
  constructor(adapter, mode) {
    this.a = adapter;
    this.mode = mode;
    this.uid = null;
    this.code = null;
    this.players = new Map();
    this.hostId = null;
    this.h = {};
    this.subs = [];
    this.odc = [];
    this.botOdc = new Map();
    this.joinTime = 0;
    this.profile = { name: 'Survivor', cls: 'assault' };
    this.lobbyMeta = null;
    this.lobbyT = null;
  }

  async connect() {
    this.uid = await this.a.init();
    return this.uid;
  }

  get solo() {
    return this.mode === 'solo';
  }

  get isHost() {
    return this.solo || this.hostId === this.uid;
  }

  get connected() {
    return this.solo || this.a.connected;
  }

  on(evt, fn) {
    this.h[evt] = fn;
  }

  emit(evt, ...args) {
    const f = this.h[evt];
    if (f) {
      try {
        f(...args);
      } catch (e) {
        console.error('session handler', evt, e);
      }
    }
  }

  path(p) {
    return 'rooms/' + this.code + (p ? '/' + p : '');
  }

  now() {
    return this.a.serverTime();
  }

  startSolo(profile) {
    this.profile = profile;
    this.code = null;
    this.hostId = this.uid;
    this.players.set(this.uid, { n: profile.name, c: profile.cls, j: Date.now(), rd: 1 });
  }

  async createRoom(meta, profile) {
    let code = null;
    for (let i = 0; i < 6; i++) {
      code = roomCode();
      const ex = await this.a.get('rooms/' + code + '/game');
      if (!ex) break;
    }
    this.code = code;
    this.lobbyMeta = meta;
    await this.a.set(this.path('game'), { phase: 'lobby', map: meta.map, diff: meta.diff, round: 0, seed: 0, name: meta.name || 'Room', pub: meta.pub ? 1 : 0 });
    await this.join(code, profile, true);
    return code;
  }

  async join(code, profile, creating = false) {
    this.code = code.toUpperCase().trim();
    this.profile = profile;
    if (!creating) {
      const game = await this.a.get(this.path('game'));
      if (!game) throw new Error('No room with code ' + this.code);
      const players = (await this.a.get(this.path('players'))) || {};
      const humans = Object.values(players).filter((p) => !p.bot).length;
      if (humans >= 4) throw new Error('That room is full (4 players)');
      this.lobbyMeta = { map: game.map, diff: game.diff, name: game.name, pub: game.pub };
    }
    const meP = this.path('players/' + this.uid);
    await this.a.set(meP, { n: profile.name, c: profile.cls, j: this.a.serverTimestamp(), rd: 0 });
    this.odc.push(this.a.onDisconnect(meP, 'remove'));
    this.joinTime = this.a.serverTime();
    const a = this.a;
    this.subs.push(a.onChild(this.path('players'), {
      added: (k, v) => this._pl(k, v),
      changed: (k, v) => this._pl(k, v),
      removed: (k) => this._plRemove(k),
    }));
    this.subs.push(a.onValue(this.path('game'), (v) => v && this.emit('game', v)));
    this.subs.push(a.onValue(this.path('world/z'), (v) => { if (v && !this.isHost) this.emit('world', v); }));
    this.subs.push(a.onChild(this.path('ev'), { added: (k, v) => this._ev(k, v) }));
    this.subs.push(a.onChild(this.path('inbox/' + this.uid), {
      added: (k, v) => {
        a.remove(this.path('inbox/' + this.uid + '/' + k));
        if (v && v.ts && v.ts < this.joinTime - 5000) return;
        this.emit('inbox', this.uid, v);
      },
    }));
    this.subs.push(a.onChild(this.path('hits'), {
      added: (k, v) => {
        if (!this.isHost) return;
        a.remove(this.path('hits/' + k));
        this.emit('hit', v);
      },
    }));
    this.subs.push(a.onChild(this.path('world/taken'), { added: (k, v) => this.emit('taken', k, v) }));
    this.subs.push(a.onChild(this.path('world/drops'), { added: (k, v) => this.emit('drop', k, v), removed: (k) => this.emit('dropRemoved', k) }));
    this.subs.push(a.onChild(this.path('chat'), {
      added: (k, v) => {
        if (!v || (v.t && v.t < this.joinTime - 120000)) return;
        this.emit('chat', v);
      },
    }));
    this.lobbyT = setInterval(() => this._lobbyBeat(), 10000);
  }

  _pl(k, v) {
    if (!v) return;
    const prev = this.players.get(k);
    this.players.set(k, v);
    if (v.s && k !== this.uid) this.emit('state', k, v.s, v);
    if (!prev || prev.n !== v.n || prev.c !== v.c || prev.rd !== v.rd || prev.j !== v.j || prev.st !== v.st || prev.bot !== v.bot) this.emit('roster', this.roster());
    this._elect();
  }

  _plRemove(k) {
    this.players.delete(k);
    this.emit('left', k);
    this.emit('roster', this.roster());
    this._elect();
  }

  roster() {
    const out = [];
    for (const [id, v] of this.players) out.push({ id, name: v.n, cls: v.c, ready: !!v.rd, joined: typeof v.j === 'number' ? v.j : 9e15, bot: !!v.bot, st: v.st || '', host: id === this.hostId });
    out.sort((a, b) => a.joined - b.joined || (a.id < b.id ? -1 : 1));
    return out;
  }

  humans() {
    return this.roster().filter((p) => !p.bot);
  }

  _elect() {
    const hs = [...this.players.entries()].filter(([, v]) => !v.bot).sort((a, b) => {
      const ja = typeof a[1].j === 'number' ? a[1].j : 9e15, jb = typeof b[1].j === 'number' ? b[1].j : 9e15;
      return ja - jb || (a[0] < b[0] ? -1 : 1);
    });
    const h = hs.length ? hs[0][0] : this.uid;
    if (h !== this.hostId) {
      const old = this.hostId;
      this.hostId = h;
      if (h === this.uid && old) this.a.remove(this.path('hits'));
      this.emit('host', h, old);
      if (h === this.uid) this._lobbyBeat();
    }
  }

  _ev(k, v) {
    if (!v || v.f === this.uid) return;
    if (v.ts && v.ts < this.joinTime - 3000) return;
    this.emit('event', v);
  }

  _lobbyBeat() {
    if (this.solo || !this.code || !this.isHost || !this.lobbyMeta) return;
    if (!this.lobbyMeta.pub) return;
    const humans = this.humans();
    this.a.set('lobbies/' + this.code, {
      name: String(this.lobbyMeta.name || 'Room').slice(0, 24), host: String(this.profile.name).slice(0, 16), map: this.lobbyMeta.map, diff: this.lobbyMeta.diff,
      state: this.lobbyMeta.state || 'lobby', count: humans.length, upd: this.a.serverTimestamp(),
    });
  }

  setLobbyMeta(m) {
    this.lobbyMeta = { ...(this.lobbyMeta || {}), ...m };
    this._lobbyBeat();
  }

  setProfile(p) {
    Object.assign(this.profile, p);
    if (this.solo || !this.code) return;
    const u = {};
    if (p.name !== undefined) u.n = p.name;
    if (p.cls !== undefined) u.c = p.cls;
    if (p.ready !== undefined) u.rd = p.ready ? 1 : 0;
    this.a.update(this.path('players/' + this.uid), u);
  }

  sendState(str) {
    if (this.solo || !this.code) return;
    this.a.set(this.path('players/' + this.uid + '/s'), str);
  }

  sendStats(str) {
    if (this.solo || !this.code) return;
    this.a.set(this.path('players/' + this.uid + '/st'), str);
  }

  setBot(id, data) {
    if (this.solo || !this.code) return;
    const p = this.path('players/' + id);
    this.a.set(p, data);
    if (!this.botOdc.has(id)) this.botOdc.set(id, this.a.onDisconnect(p, 'remove'));
  }

  setBotState(id, s) {
    if (this.solo || !this.code) return;
    this.a.set(this.path('players/' + id + '/s'), s);
  }

  removeBot(id) {
    if (this.solo || !this.code) return;
    const o = this.botOdc.get(id);
    if (o) o.cancel();
    this.botOdc.delete(id);
    this.a.remove(this.path('players/' + id));
  }

  setGame(obj) {
    if (this.solo || !this.code) return;
    this.a.set(this.path('game'), obj);
    if (obj.phase) this.setLobbyMeta({ state: obj.phase === 'lobby' ? 'lobby' : 'playing', map: obj.map, diff: obj.diff });
  }

  async resetWorld() {
    if (this.solo || !this.code) return;
    await this.a.remove(this.path('world'));
    await this.a.remove(this.path('ev'));
  }

  publishWorld(str) {
    if (this.solo || !this.code) return;
    this.a.set(this.path('world/z'), str);
  }

  sendHit(h) {
    if (this.isHost) return this.emit('hit', h);
    this.a.push(this.path('hits'), h);
  }

  sendEvent(ev) {
    if (this.solo || !this.code) return;
    ev.f = this.uid;
    ev.ts = this.a.serverTime();
    const k = this.a.push(this.path('ev'), ev);
    setTimeout(() => this.a.remove(this.path('ev/' + k)), 5000);
  }

  sendInbox(to, msg) {
    msg.ts = this.now();
    if (to === this.uid) return this.emit('inbox', to, msg);
    const p = this.players.get(to);
    const isBot = (p && p.bot) || to.startsWith('bot_');
    if (isBot) {
      if (this.isHost) return this.emit('inbox', to, msg);
      return this.sendHit({ k: 'inbox', to, m: msg });
    }
    if (this.solo) return;
    this.a.push(this.path('inbox/' + to), msg);
  }

  async claim(id) {
    if (this.solo) return true;
    return this.a.claim(this.path('world/taken/' + id), this.uid);
  }

  pushDrop(d) {
    if (this.solo) {
      const k = 'L' + Math.random().toString(36).slice(2, 10);
      setTimeout(() => this.emit('drop', k, d), 0);
      return k;
    }
    return this.a.push(this.path('world/drops'), d);
  }

  async takeDrop(key) {
    if (this.solo) {
      this.emit('dropRemoved', key);
      return true;
    }
    const ok = await this.a.claim(this.path('world/dropclaim/' + key), this.uid);
    if (ok) this.a.remove(this.path('world/drops/' + key));
    return ok;
  }

  chat(text) {
    const msg = { n: this.profile.name, m: String(text).slice(0, 120), t: this.now() };
    if (this.solo || !this.code) return this.emit('chat', msg);
    const k = this.a.push(this.path('chat'), msg);
    setTimeout(() => this.a.remove(this.path('chat/' + k)), 90000);
  }

  async listLobbies() {
    const rows = await this.a.query('lobbies', 'upd', 30);
    const now = this.a.serverTime();
    const out = [];
    for (const r of rows) {
      const v = r.val;
      if (!v || typeof v.upd !== 'number') continue;
      if (now - v.upd < 45000) out.push({ code: r.key, ...v });
      else if (now - v.upd > 600000) this.a.remove('lobbies/' + r.key);
    }
    return out.reverse();
  }

  async leave() {
    if (this.lobbyT) clearInterval(this.lobbyT);
    this.lobbyT = null;
    for (const u of this.subs) {
      try { u(); } catch (e) {}
    }
    this.subs = [];
    if (this.solo || !this.code) return;
    const wasHost = this.isHost;
    const others = this.humans().filter((p) => p.id !== this.uid).length;
    for (const o of this.odc) o.cancel();
    this.odc = [];
    for (const id of [...this.botOdc.keys()]) this.removeBot(id);
    await this.a.remove(this.path('players/' + this.uid));
    if (wasHost && others === 0) {
      await this.a.remove('lobbies/' + this.code);
      await this.a.remove(this.path());
    } else if (wasHost) this.a.remove('lobbies/' + this.code);
    this.players.clear();
    this.code = null;
    this.hostId = null;
  }
}
