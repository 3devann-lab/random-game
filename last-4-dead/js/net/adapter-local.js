import { shortId } from '../core/util.js';

const clone = (v) => (v === undefined || v === null ? null : JSON.parse(JSON.stringify(v)));
let keyCounter = 0;

function pushKey() {
  keyCounter = (keyCounter + 1) % 1296;
  return Date.now().toString(36).padStart(9, '0') + keyCounter.toString(36).padStart(2, '0') + shortId(5);
}

function split(p) {
  return p.split('/').filter(Boolean);
}

function related(a, b) {
  return a === b || a.startsWith(b + '/') || b.startsWith(a + '/') || a === '' || b === '';
}

export class LocalAdapter {
  constructor(mode = 'solo') {
    this.mode = mode;
    this.tree = {};
    this.listeners = new Set();
    this.uid = 'u' + shortId(10);
    this.myOdc = [];
    this.peers = new Map();
    this.connected = true;
  }

  async init() {
    if (this.mode === 'tabs' && typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel('lastevac-local-v1');
      this.bc.onmessage = (e) => this._msg(e.data);
      this._post({ k: 'hello' });
      await new Promise((r) => setTimeout(r, 300));
      this.hb = setInterval(() => {
        this._post({ k: 'hb', odc: this.myOdc });
        const now = Date.now();
        for (const [id, p] of this.peers) {
          if (now - p.t > 3500) {
            this._runOdc(p.odc);
            this.peers.delete(id);
          }
        }
      }, 1000);
      window.addEventListener('pagehide', () => this._post({ k: 'bye', odc: this.myOdc }));
    }
    return this.uid;
  }

  _post(m) {
    if (!this.bc) return;
    m.from = this.uid;
    try { this.bc.postMessage(m); } catch (e) {}
  }

  _msg(m) {
    if (!m || m.from === this.uid) return;
    const p = this.peers.get(m.from) || { t: Date.now(), odc: [] };
    p.t = Date.now();
    this.peers.set(m.from, p);
    if (m.k === 'hello') this._post({ k: 'state', to: m.from, tree: this.tree });
    else if (m.k === 'state') {
      if (m.to === this.uid && !this.gotState) {
        this.gotState = true;
        this.tree = m.tree || {};
        this._notify('');
      }
    } else if (m.k === 'op') this._apply(m.path, m.value, false);
    else if (m.k === 'hb') p.odc = m.odc || [];
    else if (m.k === 'bye') {
      this._runOdc(m.odc || []);
      this.peers.delete(m.from);
    }
  }

  _runOdc(list) {
    for (const o of list) this._apply(o.path, o.kind === 'remove' ? null : o.value, false);
  }

  _get(path) {
    let n = this.tree;
    for (const k of split(path)) {
      if (n === null || typeof n !== 'object') return null;
      n = n[k];
      if (n === undefined) return null;
    }
    return n === undefined ? null : n;
  }

  _setRaw(path, value) {
    const ks = split(path);
    if (!ks.length) {
      this.tree = value && typeof value === 'object' ? value : {};
      return;
    }
    let n = this.tree;
    const stack = [];
    for (let i = 0; i < ks.length - 1; i++) {
      if (n[ks[i]] === undefined || n[ks[i]] === null || typeof n[ks[i]] !== 'object') {
        if (value === null) return;
        n[ks[i]] = {};
      }
      stack.push([n, ks[i]]);
      n = n[ks[i]];
    }
    const last = ks[ks.length - 1];
    if (value === null) delete n[last];
    else n[last] = value;
    for (let i = stack.length - 1; i >= 0; i--) {
      const [parent, key] = stack[i];
      if (parent[key] && typeof parent[key] === 'object' && Object.keys(parent[key]).length === 0) delete parent[key];
      else break;
    }
  }

  _apply(path, value, broadcast) {
    const before = [];
    for (const l of this.listeners) if (related(l.path, path)) before.push(l);
    this._setRaw(path, clone(value));
    if (broadcast) this._post({ k: 'op', path, value });
    for (const l of before) this._fire(l);
  }

  _notify(path) {
    for (const l of this.listeners) if (related(l.path, path)) this._fire(l);
  }

  _fire(l) {
    const v = this._get(l.path);
    if (l.kind === 'value') {
      const j = JSON.stringify(v);
      if (j === l.last) return;
      l.last = j;
      const c = clone(v);
      queueMicrotask(() => l.alive && l.cb(c));
    } else {
      const obj = v && typeof v === 'object' ? v : {};
      const prev = l.prev;
      const next = new Map();
      for (const k of Object.keys(obj).sort()) next.set(k, JSON.stringify(obj[k]));
      for (const [k, j] of next) {
        if (!prev.has(k)) { const c = clone(obj[k]); queueMicrotask(() => l.alive && l.h.added && l.h.added(k, c)); }
        else if (prev.get(k) !== j) { const c = clone(obj[k]); queueMicrotask(() => l.alive && l.h.changed && l.h.changed(k, c)); }
      }
      for (const [k, j] of prev) if (!next.has(k)) queueMicrotask(() => l.alive && l.h.removed && l.h.removed(k, JSON.parse(j)));
      l.prev = next;
    }
  }

  serverTime() { return Date.now(); }
  serverTimestamp() { return Date.now(); }

  async set(path, value) { this._apply(path, value, true); }
  async update(path, obj) { for (const k of Object.keys(obj)) this._apply(path + '/' + k, obj[k], true); }
  async remove(path) { this._apply(path, null, true); }
  push(path, value) {
    const k = pushKey();
    this._apply(path + '/' + k, value, true);
    return k;
  }
  async get(path) { return clone(this._get(path)); }

  onValue(path, cb) {
    const l = { kind: 'value', path, cb, last: undefined, alive: true };
    this.listeners.add(l);
    this._fire(l);
    if (l.last === undefined) queueMicrotask(() => l.alive && cb(null));
    return () => { l.alive = false; this.listeners.delete(l); };
  }

  onChild(path, h) {
    const l = { kind: 'child', path, h, prev: new Map(), alive: true };
    this.listeners.add(l);
    this._fire(l);
    return () => { l.alive = false; this.listeners.delete(l); };
  }

  onDisconnect(path, kind, value) {
    const o = { path, kind, value };
    this.myOdc.push(o);
    return { cancel: () => { this.myOdc = this.myOdc.filter((x) => x !== o); } };
  }

  async claim(path, value) {
    if (this._get(path) !== null) return false;
    this._apply(path, value, true);
    return true;
  }

  async query(path, child, n) {
    const v = this._get(path) || {};
    return Object.keys(v).map((key) => ({ key, val: clone(v[key]) })).sort((a, b) => ((a.val && a.val[child]) || 0) - ((b.val && b.val[child]) || 0)).slice(-n);
  }

  destroy() {
    if (this.hb) clearInterval(this.hb);
    if (this.bc) {
      this._post({ k: 'bye', odc: this.myOdc });
      this.bc.close();
    }
    for (const l of this.listeners) l.alive = false;
    this.listeners.clear();
  }
}
