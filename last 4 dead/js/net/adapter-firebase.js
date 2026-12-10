export const FIREBASE_SDK_VERSION = '13.5.0';

export async function createFirebaseAdapter(config) {
  const base = 'https://www.gstatic.com/firebasejs/' + FIREBASE_SDK_VERSION + '/';
  const [appM, authM, dbM] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js')]);
  return new FirebaseAdapter(config, appM, authM, dbM);
}

class FirebaseAdapter {
  constructor(config, appM, authM, dbM) {
    this.A = authM;
    this.D = dbM;
    const existing = appM.getApps().find((a) => a.name === 'lastevac');
    this.app = existing || appM.initializeApp(config, 'lastevac');
    this.auth = authM.getAuth(this.app);
    this.db = dbM.getDatabase(this.app);
    this.offset = 0;
    this.connected = false;
  }

  async init() {
    await this.A.signInAnonymously(this.auth);
    const user = await new Promise((res, rej) => {
      const un = this.A.onAuthStateChanged(this.auth, (u) => {
        if (u) {
          un();
          res(u);
        }
      }, rej);
    });
    this.uid = user.uid;
    this.D.onValue(this.ref('.info/serverTimeOffset'), (s) => { this.offset = s.val() || 0; });
    this.D.onValue(this.ref('.info/connected'), (s) => { this.connected = !!s.val(); });
    return this.uid;
  }

  ref(p) {
    return this.D.ref(this.db, p);
  }

  serverTime() {
    return Date.now() + this.offset;
  }

  serverTimestamp() {
    return this.D.serverTimestamp();
  }

  set(p, v) {
    return this.D.set(this.ref(p), v).catch((e) => console.warn('set failed', p, e.message));
  }

  update(p, v) {
    return this.D.update(this.ref(p), v).catch((e) => console.warn('update failed', p, e.message));
  }

  remove(p) {
    return this.D.remove(this.ref(p)).catch((e) => console.warn('remove failed', p, e.message));
  }

  push(p, v) {
    const r = this.D.push(this.ref(p));
    this.D.set(r, v).catch((e) => console.warn('push failed', p, e.message));
    return r.key;
  }

  async get(p) {
    const s = await this.D.get(this.ref(p));
    return s.val();
  }

  onValue(p, cb) {
    return this.D.onValue(this.ref(p), (s) => cb(s.val()), (e) => console.warn('listen failed', p, e.message));
  }

  onChild(p, h) {
    const r = this.ref(p);
    const err = (e) => console.warn('listen failed', p, e.message);
    const uns = [];
    if (h.added) uns.push(this.D.onChildAdded(r, (s) => h.added(s.key, s.val()), err));
    if (h.changed) uns.push(this.D.onChildChanged(r, (s) => h.changed(s.key, s.val()), err));
    if (h.removed) uns.push(this.D.onChildRemoved(r, (s) => h.removed(s.key, s.val()), err));
    return () => uns.forEach((u) => u());
  }

  onDisconnect(p, kind, value) {
    const od = this.D.onDisconnect(this.ref(p));
    if (kind === 'remove') od.remove();
    else if (kind === 'set') od.set(value);
    else od.update(value);
    return { cancel: () => od.cancel() };
  }

  async claim(p, v) {
    try {
      const res = await this.D.runTransaction(this.ref(p), (cur) => (cur === null ? v : undefined));
      return res.committed && res.snapshot.val() === v;
    } catch (e) {
      return false;
    }
  }

  async query(p, child, n) {
    const q = this.D.query(this.ref(p), this.D.orderByChild(child), this.D.limitToLast(n));
    const s = await this.D.get(q);
    const out = [];
    s.forEach((c) => {
      out.push({ key: c.key, val: c.val() });
    });
    return out;
  }

  destroy() {}
}
