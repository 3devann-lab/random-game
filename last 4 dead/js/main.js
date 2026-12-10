import * as THREE from 'three';
import { Engine } from './core/engine.js';
import { Input } from './core/input.js';
import { AudioSys } from './core/audio.js';
import { Hud } from './game/hud.js';
import { Game } from './game/game.js';
import { MAPS, MAP_IDS } from './game/maps.js';
import { CLASSES, CLASS_IDS, DIFFICULTY, DIFF_IDS, INFECTED, WEAPONS } from './game/data.js';
import { LocalAdapter } from './net/adapter-local.js';
import { createFirebaseAdapter } from './net/adapter-firebase.js';
import { Session } from './net/session.js';
import { firebaseConfig, firebaseReady } from './firebase-config.js';
import { store, cleanName, escapeHtml } from './core/util.js';
import { buildSurvivor, poseSurvivor, setSurvivorWeapon } from './models/survivors.js';
import { buildSpecial, poseSpecial, HordeRenderer, commonPose, SKINS, SHIRTS, PANTS } from './models/infected.js';
import { buildWeapon, WEAPON_MODEL_IDS } from './models/weapons.js';
import { buildVehicle } from './models/vehicles.js';
import { PROPS } from './models/props.js';
import { getTexture } from './core/textures.js';
import { Effects } from './core/particles.js';
import { mat, G, planeUV } from './models/kit.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);

class App {
  constructor() {
    this.canvas = $('#c');
    this.engine = new Engine(this.canvas);
    this.input = new Input(this.canvas);
    this.audio = new AudioSys();
    this.hud = new Hud();
    this.settings = Object.assign({ sens: 1, fov: 75, vol: 0.8, music: 0.5, quality: 'medium', invert: false, grain: true }, store.get('settings', {}));
    this.profile = { name: store.get('name', 'Survivor' + Math.floor(Math.random() * 900 + 100)), cls: store.get('cls', 'assault') };
    if (!CLASSES[this.profile.cls]) this.profile.cls = 'assault';
    this.setup = { map: store.get('map', 'downtown'), diff: store.get('diff', 'normal'), mode: 'solo' };
    if (!MAPS[this.setup.map]) this.setup.map = 'downtown';
    if (!DIFFICULTY[this.setup.diff]) this.setup.diff = 'normal';
    this.session = null;
    this.game = null;
    this.fbAdapter = null;
    this.chatOpen = false;
    this.screen = 'main';
    this.gallery = { cat: 0, idx: 0 };
    this.last = performance.now();
    this.applySettings();
    this.buildMenuScene();
    this.wireUI();
    this.input.onLockChange = (l) => this.onLockChange(l);
    window.__LE = this;
    this.step = (n = 1, dt = 1 / 60) => {
      for (let i = 0; i < n; i++) {
        if (this.game && this.game.loaded) this.game.update(dt);
        this.input.endFrame();
      }
    };
    window.addEventListener('error', (e) => this.showError(e.message));
    window.addEventListener('unhandledrejection', (e) => this.showError((e.reason && e.reason.message) || String(e.reason)));
    requestAnimationFrame((t) => this.loop(t));
    const auto = params.get('autostart');
    if (auto === 'solo') {
      if (params.get('map')) this.setup.map = params.get('map');
      if (params.get('diff')) this.setup.diff = params.get('diff');
      if (params.get('cls')) this.profile.cls = params.get('cls');
      this.startSolo();
    }
  }

  showError(msg) {
    const e = $('#errorbox');
    e.textContent = msg;
    e.classList.remove('hidden');
    clearTimeout(this._errT);
    this._errT = setTimeout(() => e.classList.add('hidden'), 6000);
  }

  applySettings() {
    const s = this.settings;
    this.input.sensitivity = s.sens;
    this.input.invertY = s.invert;
    this.audio.setVolumes({ master: s.vol, music: s.music });
    this.engine.setQuality(s.quality);
    $('#fx-grain').style.display = s.grain ? 'block' : 'none';
    if (!this._grainDone) {
      this._grainDone = true;
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const x = c.getContext('2d');
      const img = x.createImageData(256, 256);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      $('#fx-grain').style.backgroundImage = 'url(' + c.toDataURL() + ')';
    }
    store.set('settings', s);
  }

  show(screen) {
    this.screen = screen;
    for (const el of document.querySelectorAll('.screen')) el.classList.add('hidden');
    $('#screen-' + screen).classList.remove('hidden');
    if (this.menu) {
      const gal = screen === 'gallery';
      this.menu.lineup.visible = !gal;
      this.menu.brute.root.visible = !gal;
      this.menu.weeper.root.visible = !gal;
      this.menu.horde.setVisible(!gal);
      if (!gal) this.menu.galLight.intensity = 0;
      this.menu.galleryRoot.visible = screen === 'gallery';
      if (screen === 'gallery') this.showGalleryItem();
    }
  }

  wireUI() {
    const name = $('#in-name');
    name.value = this.profile.name;
    name.addEventListener('input', () => {
      this.profile.name = cleanName(name.value) || 'Survivor';
      store.set('name', this.profile.name);
    });
    this.renderClasses();
    $('#btn-solo').onclick = () => { this.click(); this.openSetup('solo'); };
    $('#btn-host').onclick = () => { this.click(); this.openSetup('host'); };
    $('#btn-localtest').onclick = () => { this.click(); this.openSetup('local'); };
    $('#btn-join').onclick = () => { this.click(); this.joinRoom($('#in-code').value); };
    $('#in-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.joinRoom($('#in-code').value); });
    $('#btn-browse').onclick = () => { this.click(); this.openBrowse(); };
    $('#btn-refresh').onclick = () => this.openBrowse();
    $('#btn-gallery').onclick = () => { this.click(); this.show('gallery'); };
    $('#btn-settings').onclick = () => { this.click(); this.openSettings(); };
    $('#btn-controls').onclick = () => { this.click(); this.show('controls'); };
    for (const b of document.querySelectorAll('.back')) b.onclick = () => { this.click(); this.back(); };
    $('#gal-prev').onclick = () => { this.gallery.idx--; this.showGalleryItem(); };
    $('#gal-next').onclick = () => { this.gallery.idx++; this.showGalleryItem(); };
    $('#gal-cat').onclick = () => { this.gallery.cat = (this.gallery.cat + 1) % 4; this.gallery.idx = 0; this.showGalleryItem(); };
    $('#btn-setup-go').onclick = () => { this.click(); this.setupGo(); };
    $('#btn-start').onclick = () => { this.click(); this.startRound(this.setup.map, this.setup.diff); };
    $('#btn-ready').onclick = () => {
      this.ready = !this.ready;
      $('#btn-ready').textContent = this.ready ? 'Not Ready' : 'Ready';
      if (this.session) this.session.setProfile({ ready: this.ready });
    };
    $('#btn-leave').onclick = () => { this.click(); this.leave(); };
    $('#lobby-map').onchange = (e) => this.lobbyChange({ map: e.target.value });
    $('#lobby-diff').onchange = (e) => this.lobbyChange({ diff: e.target.value });
    $('#lobby-chatin').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.value.trim() && this.session) {
        this.session.chat(e.target.value.trim());
        e.target.value = '';
      }
    });
    $('#btn-resume').onclick = () => this.resume();
    $('#btn-pause-settings').onclick = () => { this.leaveToMenuSettings = true; $('#pause').classList.add('hidden'); $('#menu').classList.remove('hidden'); this.openSettings(); };
    $('#btn-restart').onclick = () => { $('#pause').classList.add('hidden'); this.game && this.game.restart(false); };
    $('#btn-quit').onclick = () => this.leave();
    $('#btn-next').onclick = () => this.game && this.game.restart(true);
    $('#btn-retry').onclick = () => this.game && this.game.restart(false);
    $('#btn-end-lobby').onclick = () => this.backToLobby();
    $('#btn-end-quit').onclick = () => this.leave();
    $('#clicktoplay').onclick = () => this.resume();
    const chat = $('#chatin');
    chat.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        if (chat.value.trim() && this.session) this.session.chat(chat.value.trim());
        this.closeChat();
      } else if (e.key === 'Escape') this.closeChat();
      e.stopPropagation();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.game || !this.game.loaded || this.chatOpen) return;
      if ((e.code === 'KeyT' || e.code === 'Enter') && this.input.locked) {
        e.preventDefault();
        this.openChat();
      }
    });
    this.renderSetupBits();
    this.updateFbStatus();
  }

  click() {
    this.audio.resume();
    this.audio.play('ui');
  }

  back() {
    if (this.leaveToMenuSettings && this.game && this.game.loaded) {
      this.leaveToMenuSettings = false;
      $('#menu').classList.add('hidden');
      $('#pause').classList.remove('hidden');
      return;
    }
    this.show('main');
  }

  updateFbStatus() {
    const el = $('#fb-status');
    if (firebaseReady()) el.innerHTML = 'Online play: <b>Firebase configured</b> (project ' + escapeHtml(firebaseConfig.projectId) + ')';
    else el.innerHTML = 'Online play needs a free Firebase project. Follow <b>setup.md</b> and paste your config into <b>js/firebase-config.js</b>.<br>Until then you can play solo with bots, or try multiplayer in two tabs with <b>Local 2-Tab Test</b>.';
  }

  renderClasses() {
    const wrap = $('#classes');
    wrap.innerHTML = '';
    for (const id of CLASS_IDS) {
      const c = CLASSES[id];
      const d = document.createElement('div');
      d.className = 'cls-card' + (id === this.profile.cls ? ' on' : '');
      d.style.setProperty('--c', c.color);
      d.innerHTML = '<span class="n">' + c.name.toUpperCase() + '</span><span class="c">' + c.char + ', ' + c.hp + ' HP</span><ul>' + c.perks.map((p) => '<li>' + p + '</li>').join('') + '</ul>';
      d.onclick = () => {
        this.profile.cls = id;
        store.set('cls', id);
        this.click();
        this.renderClasses();
        if (this.session && this.session.code) this.session.setProfile({ cls: id });
        if (this.game) this.game.profile.cls = id;
      };
      wrap.appendChild(d);
    }
  }

  renderSetupBits() {
    const maps = $('#maps');
    maps.innerHTML = '';
    for (const id of MAP_IDS) {
      const m = MAPS[id];
      const d = document.createElement('div');
      d.className = 'map-card' + (id === this.setup.map ? ' on' : '');
      d.innerHTML = '<div class="n">' + m.name.toUpperCase() + '</div><div class="d">' + m.desc + '</div>';
      d.onclick = () => { this.setup.map = id; store.set('map', id); this.renderSetupBits(); };
      maps.appendChild(d);
    }
    const diffs = $('#diffs');
    diffs.innerHTML = '';
    for (const id of DIFF_IDS) {
      const b = document.createElement('button');
      b.textContent = DIFFICULTY[id].name;
      b.className = id === this.setup.diff ? 'on' : '';
      b.onclick = () => { this.setup.diff = id; store.set('diff', id); this.renderSetupBits(); };
      diffs.appendChild(b);
    }
    const lm = $('#lobby-map'), ld = $('#lobby-diff');
    lm.innerHTML = MAP_IDS.map((id) => '<option value="' + id + '"' + (id === this.setup.map ? ' selected' : '') + '>' + MAPS[id].name + '</option>').join('');
    ld.innerHTML = DIFF_IDS.map((id) => '<option value="' + id + '"' + (id === this.setup.diff ? ' selected' : '') + '>' + DIFFICULTY[id].name + '</option>').join('');
  }

  openSetup(mode) {
    if (mode === 'host' && !firebaseReady()) {
      this.showError('Firebase is not configured yet. Follow setup.md, or use Local 2-Tab Test.');
      return;
    }
    this.setup.mode = mode;
    $('#setup-title').textContent = mode === 'solo' ? 'Solo Game (bots fill the team)' : mode === 'host' ? 'Host Online Game' : 'Local 2-Tab Test: host here, join from another tab';
    $('#row-roomname').classList.toggle('hidden', mode === 'solo');
    $('#row-public').classList.toggle('hidden', mode !== 'host');
    $('#in-room').value = store.get('room', this.profile.name + "'s room");
    $('#btn-setup-go').textContent = mode === 'solo' ? 'Start' : 'Create Room';
    this.renderSetupBits();
    this.show('setup');
  }

  async setupGo() {
    if (this.setup.mode === 'solo') return this.startSolo();
    store.set('room', $('#in-room').value);
    return this.hostRoom(this.setup.mode === 'local');
  }

  openSettings() {
    const s = this.settings;
    const bind = (id, key, fmt) => {
      const el = $(id);
      el.value = s[key];
      const v = $(id + '-v');
      if (v) v.textContent = fmt(s[key]);
      el.oninput = () => {
        s[key] = parseFloat(el.value);
        if (v) v.textContent = fmt(s[key]);
        this.applySettings();
      };
    };
    bind('#set-sens', 'sens', (x) => x.toFixed(2));
    bind('#set-fov', 'fov', (x) => x + '°');
    bind('#set-vol', 'vol', (x) => Math.round(x * 100) + '%');
    bind('#set-music', 'music', (x) => Math.round(x * 100) + '%');
    $('#set-invert').checked = s.invert;
    $('#set-invert').onchange = (e) => { s.invert = e.target.checked; this.applySettings(); };
    $('#set-grain').checked = s.grain;
    $('#set-grain').onchange = (e) => { s.grain = e.target.checked; this.applySettings(); };
    const q = $('#set-quality');
    q.innerHTML = '';
    for (const id of ['low', 'medium', 'high']) {
      const b = document.createElement('button');
      b.textContent = id[0].toUpperCase() + id.slice(1);
      b.className = s.quality === id ? 'on' : '';
      b.onclick = () => { s.quality = id; this.applySettings(); this.openSettings(); };
      q.appendChild(b);
    }
    this.show('settings');
  }

  async ensureOnline(local) {
    if (local) {
      const a = new LocalAdapter('tabs');
      const s = new Session(a, 'tabs');
      await s.connect();
      return s;
    }
    if (!firebaseReady()) throw new Error('Firebase is not configured. Follow setup.md first.');
    if (!this.fbAdapter) {
      this.showLoading('Connecting to Firebase');
      try {
        this.fbAdapter = await createFirebaseAdapter(firebaseConfig);
        await this.fbAdapter.init();
      } catch (e) {
        this.fbAdapter = null;
        this.hideLoading();
        throw new Error('Could not connect to Firebase: ' + e.message + '. Check js/firebase-config.js and that Anonymous sign-in is enabled.');
      }
      this.hideLoading();
    }
    const s = new Session(this.fbAdapter, 'online');
    s.uid = this.fbAdapter.uid;
    return s;
  }

  newGame(session) {
    if (this.game) this.game.unload();
    this.session = session;
    this.game = new Game(this, session, { name: this.profile.name, cls: this.profile.cls });
  }

  async startSolo() {
    this.audio.resume();
    const s = new Session(new LocalAdapter('solo'), 'solo');
    await s.connect();
    s.startSolo({ name: this.profile.name, cls: this.profile.cls });
    this.newGame(s);
    this.startRound(this.setup.map, this.setup.diff);
  }

  async hostRoom(local) {
    this.audio.resume();
    try {
      const s = await this.ensureOnline(local);
      this.showLoading('Creating room');
      this.newGame(s);
      const code = await s.createRoom({ map: this.setup.map, diff: this.setup.diff, name: $('#in-room').value || 'Room', pub: local ? 0 : $('#in-public').checked ? 1 : 0 }, { name: this.profile.name, cls: this.profile.cls });
      this.hideLoading();
      this.ready = true;
      s.setProfile({ ready: true });
      $('#lobby-code').textContent = code;
      this.showLobby();
    } catch (e) {
      this.hideLoading();
      this.showError(e.message);
    }
  }

  async joinRoom(code) {
    code = String(code || '').toUpperCase().trim();
    if (code.length < 4) return this.showError('Enter the 5-letter room code');
    this.audio.resume();
    const local = !firebaseReady();
    try {
      const s = await this.ensureOnline(local);
      this.showLoading('Joining ' + code);
      this.newGame(s);
      await s.join(code, { name: this.profile.name, cls: this.profile.cls });
      this.hideLoading();
      this.ready = false;
      $('#btn-ready').textContent = 'Ready';
      $('#lobby-code').textContent = s.code;
    } catch (e) {
      this.hideLoading();
      if (this.game) this.game.unload();
      this.game = null;
      this.session = null;
      this.showError(e.message + (local ? ' (Firebase is not configured, so Join only works with Local 2-Tab Test rooms.)' : ''));
    }
  }

  async openBrowse() {
    if (!firebaseReady()) return this.showError('Browsing online games needs Firebase. See setup.md.');
    this.show('browse');
    const list = $('#browse-list');
    list.innerHTML = '<div class="hint">Looking for games...</div>';
    try {
      const s = await this.ensureOnline(false);
      const rows = await s.listLobbies();
      list.innerHTML = '';
      if (!rows.length) list.innerHTML = '<div class="hint">No open games right now. Host one and share the code.</div>';
      for (const r of rows) {
        const d = document.createElement('div');
        d.className = 'room';
        d.innerHTML = '<div><div>' + escapeHtml(r.name) + '</div><div class="meta">' + escapeHtml(r.host) + ' | ' + (MAPS[r.map] ? MAPS[r.map].name : r.map) + ' | ' + (DIFFICULTY[r.diff] ? DIFFICULTY[r.diff].name : '') + ' | ' + r.count + '/4 | ' + (r.state === 'playing' ? 'In progress' : 'In lobby') + '</div></div>';
        const b = document.createElement('button');
        b.textContent = 'Join';
        b.disabled = r.count >= 4;
        b.onclick = () => this.joinRoom(r.code);
        d.appendChild(b);
        list.appendChild(d);
      }
    } catch (e) {
      list.innerHTML = '<div class="hint">' + escapeHtml(e.message) + '</div>';
    }
  }

  showLobby() {
    this.hideEnd();
    this.hud.show(false);
    this.input.unlock();
    $('#pause').classList.add('hidden');
    $('#clicktoplay').classList.add('hidden');
    $('#menu').classList.remove('hidden');
    this.show('lobby');
    if (this.game && this.game.gameState) {
      this.setup.map = this.game.gameState.map || this.setup.map;
      this.setup.diff = this.game.gameState.diff || this.setup.diff;
      this.renderSetupBits();
    }
    if (this.session) this.onRoster(this.session.roster());
  }

  onRoster(list) {
    if (this.screen !== 'lobby' || !this.session) return;
    const host = this.session.isHost;
    let html = '';
    for (const p of list) {
      if (p.bot) continue;
      const c = CLASSES[p.cls] || CLASSES.assault;
      html += '<div class="lp" style="--c:' + c.color + '"><span>' + escapeHtml(p.name) + (p.id === this.session.hostId ? '<span class="host">HOST</span>' : '') + '</span><span>' + c.name + ' <span class="r' + (p.ready ? '' : ' no') + '">' + (p.ready ? 'READY' : 'not ready') + '</span></span></div>';
    }
    const humans = list.filter((p) => !p.bot).length;
    for (let i = humans; i < 4; i++) html += '<div class="lp" style="--c:#444"><span style="color:#777">Empty slot (bot)</span></div>';
    $('#lobby-players').innerHTML = html;
    $('#lobby-host').classList.toggle('hidden', !host);
    $('#btn-start').classList.toggle('hidden', !host);
    $('#btn-ready').classList.toggle('hidden', host);
    $('#lobby-wait').textContent = host ? 'You are the host. Start whenever you like; empty slots become bots.' : 'Waiting for the host to start. Pick your class on the main screen before joining, or click a class below.';
    if (!this._lobbyCls) {
      this._lobbyCls = true;
      const wrap = document.createElement('div');
      wrap.className = 'seg';
      wrap.id = 'lobby-classes';
      $('#lobby-host').after(wrap);
    }
    const lc = $('#lobby-classes');
    lc.innerHTML = '';
    for (const id of CLASS_IDS) {
      const b = document.createElement('button');
      b.textContent = CLASSES[id].name;
      b.className = id === this.profile.cls ? 'on' : '';
      b.onclick = () => {
        this.profile.cls = id;
        store.set('cls', id);
        this.session.setProfile({ cls: id });
        if (this.game) this.game.profile.cls = id;
        this.renderClasses();
        this.onRoster(this.session.roster());
      };
      lc.appendChild(b);
    }
  }

  lobbyChat(m) {
    const log = $('#lobby-chat .log');
    const d = document.createElement('div');
    d.innerHTML = '<b>' + escapeHtml(m.n) + ':</b> ' + escapeHtml(m.m);
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }

  lobbyChange(patch) {
    if (!this.session || !this.session.isHost) return;
    Object.assign(this.setup, patch);
    const v = { ...(this.game.gameState || {}), phase: 'lobby', map: this.setup.map, diff: this.setup.diff };
    this.session.setGame(v);
  }

  async startRound(map, diff) {
    if (!this.game) return;
    const S = this.session;
    const prev = this.game.gameState || {};
    const v = { phase: 'playing', map, diff, seed: Math.floor(Math.random() * 1e9), round: (prev.round || 0) + 1, t0: S.now(), name: prev.name || 'Room', pub: prev.pub || 0 };
    this.hideEnd();
    if (S.solo) this.game.onGameState(v);
    else {
      await S.resetWorld();
      S.setGame(v);
    }
  }

  backToLobby() {
    if (!this.session || !this.session.isHost || this.session.solo) return this.leave();
    const v = { ...(this.game.gameState || {}), phase: 'lobby' };
    this.session.setGame(v);
  }

  onRoundLoaded(game) {
    this.hideLoading();
    this.hideEnd();
    $('#menu').classList.add('hidden');
    $('#pause').classList.add('hidden');
    this.hud.show(true);
    if (!this.input.locked && !params.get('autostart')) $('#clicktoplay').classList.remove('hidden');
  }

  showLoading(text) {
    $('#loading-text').textContent = text;
    $('#loading').classList.remove('hidden');
  }

  hideLoading() {
    $('#loading').classList.add('hidden');
  }

  resume() {
    this.audio.resume();
    $('#pause').classList.add('hidden');
    $('#clicktoplay').classList.add('hidden');
    if (this.game) this.game.paused = false;
    this.input.lock();
  }

  onLockChange(locked) {
    const g = this.game;
    if (!g || !g.loaded) return;
    if (locked) {
      $('#pause').classList.add('hidden');
      $('#clicktoplay').classList.add('hidden');
      g.paused = false;
      return;
    }
    if (this.chatOpen) return;
    if (!$('#endscreen').classList.contains('hidden')) return;
    g.paused = true;
    $('#pause-room').textContent = this.session && this.session.code ? 'Room code: ' + this.session.code + (this.session.solo ? '' : ' (the game keeps running while paused online)') : 'Solo game paused';
    for (const b of document.querySelectorAll('#pause .hostonly')) b.classList.toggle('hidden', !this.session.isHost);
    $('#pause').classList.remove('hidden');
  }

  openChat() {
    this.chatOpen = true;
    $('#chatbox').classList.remove('hidden');
    const c = $('#chatin');
    c.value = '';
    setTimeout(() => c.focus(), 0);
  }

  closeChat() {
    this.chatOpen = false;
    $('#chatbox').classList.add('hidden');
    $('#chatin').blur();
    if (this.game && this.game.loaded && !this.input.locked) this.input.lock();
  }

  showEnd(win, v) {
    const g = this.game;
    this.input.unlock();
    $('#pause').classList.add('hidden');
    $('#clicktoplay').classList.add('hidden');
    $('#endscreen').classList.remove('hidden');
    const t = $('#end-title');
    t.textContent = win ? 'RESCUED' : 'MISSION FAILED';
    t.className = win ? 'win' : 'lose';
    const esc = (v && v.esc) || [];
    $('#end-sub').textContent = win ? g.mapName() + ' cleared on ' + g.diffName() + '. ' + esc.length + ' survivor' + (esc.length === 1 ? '' : 's') + ' made it out.' : 'The whole team went down on ' + g.mapName() + '.';
    let rows = '';
    for (const s of g.survivors) {
      const st = g.statsOf(s.id);
      const status = win ? (esc.includes(s.id) ? 'Escaped' : s.dead ? 'Dead' : 'Left behind') : s.dead ? 'Dead' : 'Down';
      rows += '<tr><td style="color:' + CLASSES[s.cls].color + '">' + escapeHtml(s.name) + (s.isBot ? ' (bot)' : '') + '</td><td>' + (st.kills || 0) + '</td><td>' + (st.specials || 0) + '</td><td>' + (st.headshots || 0) + '</td><td>' + (st.revives || 0) + '</td><td>' + Math.round(st.dmgTaken || 0) + '</td><td>' + status + '</td></tr>';
    }
    $('#end-stats').innerHTML = '<table><tr><th>SURVIVOR</th><th>KILLS</th><th>SPECIALS</th><th>HEADSHOTS</th><th>REVIVES</th><th>DAMAGE TAKEN</th><th>STATUS</th></tr>' + rows + '</table>';
    const host = this.session.isHost;
    for (const b of document.querySelectorAll('#endscreen .hostonly')) b.classList.toggle('hidden', !host);
    $('#btn-end-lobby').classList.toggle('hidden', !host || this.session.solo);
    $('#end-wait').textContent = host ? '' : 'Waiting for the host to pick the next map...';
  }

  hideEnd() {
    $('#endscreen').classList.add('hidden');
  }

  async leave() {
    this.hideEnd();
    $('#pause').classList.add('hidden');
    $('#clicktoplay').classList.add('hidden');
    this.input.unlock();
    if (this.game) this.game.unload();
    this.game = null;
    if (this.session) {
      try { await this.session.leave(); } catch (e) {}
      if (this.session.mode !== 'online') this.session.a.destroy();
    }
    this.session = null;
    this.hud.show(false);
    this.audio.setMusic('none');
    $('#menu').classList.remove('hidden');
    this.show('main');
  }

  buildMenuScene() {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c0f16, 0.055);
    scene.background = new THREE.Color(0x0c0f16);
    const cam = new THREE.PerspectiveCamera(42, 1, 0.05, 120);
    const hemi = new THREE.HemisphereLight(0x46506a, 0x16120e, 0.9);
    scene.add(hemi);
    const moon = new THREE.DirectionalLight(0x8aa0d8, 0.6);
    moon.position.set(-4, 8, -6);
    scene.add(moon);
    const fire = new THREE.PointLight(0xff8a3a, 30, 14, 1.6);
    fire.position.set(-2.6, 1.6, 1.2);
    scene.add(fire);
    const key = new THREE.SpotLight(0xfff0dc, 60, 20, 0.35, 0.5, 1.5);
    key.position.set(1.5, 5, 6);
    scene.add(key);
    scene.add(key.target);
    const ground = new THREE.Mesh(planeUV(80, 80, 6), mat(0xbbbbbb, { map: 'asphalt' }));
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const effects = new Effects(scene, 1);
    const add = (name, x, z, rot, ...args) => {
      const p = PROPS[name](...args);
      p.g.position.set(x, 0, z);
      p.g.rotation.y = rot;
      scene.add(p.g);
      return p.g;
    };
    add('barrel', -2.6, 1.2, 0, true);
    add('car', 3.6, -1.6, 0.5, 0x2a3a5a, true);
    add('lamp', -5.5, -3, 0.6);
    add('sandbags', -1, -2.6, Math.PI / 2, 4);
    add('crates', 5.2, 2.2, 0.4);
    add('police', -7, -7, 1.1);
    const lineup = new THREE.Group();
    scene.add(lineup);
    const rigs = {};
    CLASS_IDS.forEach((id, i) => {
      const r = buildSurvivor(id);
      r.root.position.set(-2.4 + i * 1.2, 0, 0);
      r.root.rotation.y = Math.PI;
      setSurvivorWeapon(r, CLASSES[id].start.primary || 'smg');
      lineup.add(r.root);
      rigs[id] = r;
    });
    const horde = new HordeRenderer(scene, 24);
    const zs = [];
    for (let i = 0; i < 14; i++) zs.push({ x: -8 + Math.random() * 16, y: 0, z: -9 - Math.random() * 10, yaw: Math.random() * 6, phase: Math.random() * 6, run: 0.25, state: i % 3 ? 'wander' : 'idle', variant: i * 7, scale: 0.95 + Math.random() * 0.1, skin: SKINS[i % SKINS.length], shirt: SHIRTS[i % SHIRTS.length], pants: PANTS[i % PANTS.length], sleeveless: i % 4 === 0 });
    const brute = buildSpecial('brute');
    brute.root.position.set(4, 0, -16);
    brute.root.rotation.y = 0.4;
    scene.add(brute.root);
    const weeper = buildSpecial('weeper');
    weeper.root.position.set(6.5, 0, -4.5);
    weeper.root.rotation.y = -0.8;
    scene.add(weeper.root);
    const galLight = new THREE.DirectionalLight(0xfff4e8, 0);
    galLight.position.set(3, 6, 8);
    scene.add(galLight);
    const galleryRoot = new THREE.Group();
    galleryRoot.visible = false;
    scene.add(galleryRoot);
    this.menu = { scene, cam, rigs, lineup, horde, zs, brute, weeper, fire, key, effects, galleryRoot, galLight, t: 0, ang: 0 };
  }

  galleryItems() {
    const cats = [
      ['Survivors', CLASS_IDS.map((id) => ({ kind: 'surv', id, name: CLASSES[id].char + ' (' + CLASSES[id].name + ')', desc: CLASSES[id].blurb + ' ' + CLASSES[id].perks.join('. ') + '.' }))],
      ['Infected', Object.keys(INFECTED).map((id) => ({ kind: 'inf', id, name: INFECTED[id].name, desc: INFECTED[id].desc || 'The horde. Fast, relentless, and dead from one good headshot.' }))],
      ['Weapons and items', WEAPON_MODEL_IDS.map((id) => ({ kind: 'wpn', id, name: WEAPONS[id] ? WEAPONS[id].name : id, desc: this.weaponDesc(id) }))],
      ['Vehicles and props', [['heli', 'Rescue Helicopter'], ['boat', 'Rescue Boat'], ['truck', 'Armored Truck']].map(([id, n]) => ({ kind: 'veh', id, name: n, desc: 'Arrives at the end of a finale. Get everyone aboard.' })).concat(['car', 'police', 'bus', 'semi', 'tractor', 'propane', 'gascan', 'ammo'].map((id) => ({ kind: 'prop', id, name: id[0].toUpperCase() + id.slice(1), desc: id === 'propane' ? 'Shoot it to blow it up.' : id === 'gascan' ? 'Shoot it to start a fire.' : id === 'ammo' ? 'Refills your primary weapon.' : 'Scenery from the maps.' })))],
    ];
    return cats;
  }

  weaponDesc(id) {
    const w = WEAPONS[id];
    if (!w) return '';
    if (w.type === 'melee') return 'Melee. ' + w.dmg + ' damage per swing, kills common infected in one hit.';
    if (w.type === 'chainsaw') return 'Melee. Shreds everything in front of you until the fuel runs out.';
    if (w.type === 'throw') return id === 'pipebomb' ? 'Beeps to lure the horde, then explodes.' : id === 'molotov' ? 'Sets an area on fire for 15 seconds.' : 'Splash infected bile somewhere and the horde attacks that spot.';
    if (w.type === 'heal') return 'Heals 80% of missing health. Use on yourself or a teammate.';
    if (w.type === 'defib') return 'Brings a dead teammate back to life.';
    if (w.type === 'pills') return id === 'pills' ? '+50 temporary health that slowly fades.' : '+25 temporary health and a burst of speed.';
    return (w.pellets ? w.dmg + ' x ' + w.pellets + ' pellets' : w.dmg + ' damage') + ', ' + (w.mag || '') + ' round magazine' + (w.reserve === Infinity ? ', unlimited ammo' : w.reserve ? ', ' + w.reserve + ' reserve' : ', cannot be refilled') + '.';
  }

  showGalleryItem() {
    const M = this.menu;
    const cats = this.galleryItems();
    const [cname, items] = cats[this.gallery.cat];
    const n = items.length;
    this.gallery.idx = ((this.gallery.idx % n) + n) % n;
    const it = items[this.gallery.idx];
    $('#gal-cat').textContent = 'Category: ' + cname;
    $('#gal-name').textContent = it.name + '  (' + (this.gallery.idx + 1) + '/' + n + ')';
    $('#gal-desc').textContent = it.desc;
    while (M.galleryRoot.children.length) M.galleryRoot.remove(M.galleryRoot.children[0]);
    let obj = null, size = 2;
    M.galRig = null;
    if (it.kind === 'surv') {
      const r = buildSurvivor(it.id);
      setSurvivorWeapon(r, CLASSES[it.id].start.primary || 'smg');
      obj = r.root;
      M.galRig = { r, kind: 'surv' };
      size = 2.2;
    } else if (it.kind === 'inf') {
      if (it.id === 'common') {
        const hz = new HordeRenderer(M.galleryRoot, 1);
        M.galRig = { kind: 'common', hz, z: { x: 0, y: 0, z: 0, yaw: 0, phase: 0, run: 0.8, state: 'chase', variant: 3, scale: 1, skin: SKINS[0], shirt: SHIRTS[1], pants: PANTS[0] } };
        size = 2.2;
      } else {
        const r = buildSpecial(it.id);
        obj = r.root;
        M.galRig = { r, kind: 'inf', id: it.id };
        size = INFECTED[it.id].height * 1.25 + 0.6;
      }
    } else if (it.kind === 'wpn') {
      obj = new THREE.Group();
      const w = buildWeapon(it.id);
      w.rotation.y = Math.PI / 2;
      w.scale.setScalar(2.2);
      obj.add(w);
      obj.position.y = 1.0;
      size = 1.6;
    } else if (it.kind === 'veh') {
      const v = buildVehicle(it.id);
      obj = v.group;
      M.galRig = { kind: 'veh', v };
      size = 13;
    } else if (it.kind === 'prop') {
      obj = PROPS[it.id]().g;
      size = it.id === 'semi' || it.id === 'bus' ? 14 : it.id === 'propane' || it.id === 'gascan' ? 1.4 : 5;
    }
    if (obj) M.galleryRoot.add(obj);
    M.galSize = size;
  }

  menuUpdate(dt) {
    const M = this.menu;
    M.t += dt;
    const w = window.innerWidth, h = window.innerHeight;
    if (M.cam.aspect !== w / h) {
      M.cam.aspect = w / h;
      M.cam.updateProjectionMatrix();
      M.effects.setScale(h * 0.5 * M.cam.projectionMatrix.elements[5] * this.engine.pixelRatio());
    }
    M.fire.intensity = 26 + Math.sin(M.t * 13) * 4 + Math.sin(M.t * 29) * 3;
    M.effects.fire(-2.6, 0.88, 1.2, 0.28, dt, 1.5);
    M.effects.update(dt, M.cam.position);
    if (this.screen === 'gallery') {
      const s = M.galSize || 2;
      M.ang += dt * 0.5;
      M.galleryRoot.rotation.y = M.ang;
      M.cam.position.set(-s * 0.62, s * 0.62, s * 1.75);
      M.cam.lookAt(-s * 0.5, s * 0.42, 0);
      M.galLight.intensity = 2.2;
      M.key.position.set(2, s * 2, s * 2);
      M.key.target.position.set(0, s * 0.3, 0);
      const g = M.galRig;
      if (g && g.kind === 'surv') poseSurvivor(g.r, { state: 'normal', move: 0.6, phase: M.t * 6, pitch: 0, weapon: g.r.weaponId }, M.t);
      if (g && g.kind === 'inf') poseSpecial(g.r, g.id, { state: g.id === 'weeper' ? 'idle' : g.id === 'leaper' ? 'stalk' : 'chase', run: 0.6, phase: M.t * 6, anger: (Math.sin(M.t) + 1) / 2 }, M.t);
      if (g && g.kind === 'common') {
        g.z.phase = M.t * 7;
        g.hz.begin();
        g.hz.draw(g.z, commonPose(g.z, M.t));
        g.hz.end();
      }
      if (g && g.kind === 'veh') g.v.update(dt, M.t);
    } else {
      M.ang += dt * 0.08;
      M.cam.position.set(Math.sin(M.ang * 0.6) * 0.6 + 1.0, 1.8, 8.5);
      M.cam.lookAt(-2.2, 1.15, 0);
      const sel = this.profile.cls;
      CLASS_IDS.forEach((id, i) => {
        const rig = M.rigs[id];
        const on = id === sel;
        const tz = on ? 1.0 : 0;
        rig.root.position.z += (tz - rig.root.position.z) * Math.min(1, dt * 6);
        poseSurvivor(rig, { state: 'normal', move: 0, phase: 0, pitch: on ? 0.05 : -0.25 + Math.sin(M.t + i) * 0.05, weapon: rig.weaponId }, M.t);
        rig.torso.rotation.y = Math.sin(M.t * 0.7 + i) * 0.08;
      });
      const sr = M.rigs[sel];
      M.key.position.set(sr.root.position.x + 1.5, 5, 6);
      M.key.target.position.copy(sr.root.position);
      M.horde.begin();
      for (const z of M.zs) {
        if (z.state === 'wander') {
          z.x += Math.sin(z.yaw) * -0.4 * dt;
          z.z += Math.cos(z.yaw) * -0.4 * dt;
          z.phase += dt * 1.3;
          if (Math.random() < dt * 0.1) z.yaw += (Math.random() - 0.5) * 2;
          if (z.z > -7) z.yaw = Math.PI;
        }
        M.horde.draw(z, commonPose(z, M.t));
      }
      M.horde.end();
      poseSpecial(M.brute, 'brute', { state: 'chase', run: 0, phase: 0 }, M.t);
      poseSpecial(M.weeper, 'weeper', { state: 'idle', anger: 0.15 }, M.t);
    }
    const r = this.engine.renderer;
    r.clear();
    r.render(M.scene, M.cam);
  }

  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    try {
      if (this.game && this.game.loaded) {
        this.game.update(dt);
        this.engine.render(!this.game.player.dead);
      } else this.menuUpdate(dt);
    } catch (e) {
      console.error(e);
      if (!this._loopErr) {
        this._loopErr = true;
        this.showError('Error: ' + e.message);
        setTimeout(() => (this._loopErr = false), 4000);
      }
    }
    this.input.endFrame();
  }
}

new App();
