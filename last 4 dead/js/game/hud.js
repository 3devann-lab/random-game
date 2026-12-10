import { WEAPONS, CLASSES, INFECTED } from './data.js';
import { escapeHtml, fmtTime } from '../core/util.js';

const $ = (s) => document.querySelector(s);
const SHORT = { smg: 'SMG', smg_silenced: 'S-SMG', pump: 'PUMP', chrome: 'CHROME', auto: 'AUTO', combat: 'COMBAT', rifle: 'RIFLE', ak: 'AK', desert: 'DESERT', hunting: 'HUNTING', sniper: 'SNIPER', glauncher: 'GL', lmg: 'M60', pistol: 'PISTOL', pistols: 'DUAL', magnum: 'MAGNUM', axe: 'AXE', machete: 'MACHETE', bat: 'BAT', crowbar: 'CROWBAR', katana: 'KATANA', pan: 'PAN', chainsaw: 'SAW', pipebomb: 'PIPE', molotov: 'MOLOTOV', bilejar: 'BILE', medkit: 'MEDKIT', defib: 'DEFIB', pills: 'PILLS', adrenaline: 'ADREN' };

export class Hud {
  constructor() {
    this.el = {
      hud: $('#hud'), cross: $('#crosshair'), hit: $('#hitmarker'), dirs: $('#dmgdirs'), obj: $('#objective'), ann: $('#announce'),
      boss: $('#bossbar'), bossFill: $('#bossbar .fill'), bossLabel: $('#bossbar .label'), team: $('#team'), meName: $('#me .name'), meCls: $('#me .cls'), meBw: $('#me .bw'),
      meNum: $('#me .num'), mePerm: $('#me .perm'), meTemp: $('#me .temp'), wName: $('#weapon .name'), wMag: $('#weapon .mag'), wRes: $('#weapon .res'),
      wSlots: $('#weapon .slots'), prompt: $('#prompt'), prog: $('#progress'), progLabel: $('#progress .label'), progFill: $('#progress .fill'),
      downed: $('#downed'), downedFill: $('#downed .fill'), pin: $('#pinmsg'), spec: $('#spectate'), feed: $('#feed'), toasts: $('#toasts'), net: $('#netinfo'),
      score: $('#scoreboard'), lowhp: $('#fx-lowhp'), hurt: $('#fx-hurt'), bile: $('#fx-bile'), fire: $('#fx-fire'), pinned: $('#fx-pinned'), scope: $('#fx-scope'),
    };
    this.hurtA = 0;
    this.hitT = 0;
    this.annT = 0;
    this.cache = {};
    this.canvas = $('#c');
  }

  show(v) {
    this.el.hud.classList.toggle('hidden', !v);
    if (!v) {
      for (const k of ['lowhp', 'hurt', 'bile', 'fire', 'pinned']) this.el[k].style.opacity = 0;
      this.el.scope.style.display = 'none';
      this.canvas.style.filter = '';
    }
  }

  _set(key, el, html) {
    if (this.cache[key] === html) return;
    this.cache[key] = html;
    el.innerHTML = html;
  }

  toast(text, kind = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.textContent = text;
    const wrap = document.createElement('div');
    wrap.appendChild(d);
    this.el.toasts.appendChild(wrap);
    setTimeout(() => wrap.remove(), 3000);
    while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
  }

  feed(html, cls = 'sys') {
    const d = document.createElement('div');
    d.className = 'line ' + cls;
    d.innerHTML = html;
    this.el.feed.appendChild(d);
    setTimeout(() => d.remove(), 9000);
    while (this.el.feed.children.length > 7) this.el.feed.firstChild.remove();
  }

  announce(big, small = '', dur = 3.5) {
    this.el.ann.querySelector('.big').textContent = big;
    this.el.ann.querySelector('.small').textContent = small;
    this.el.ann.style.opacity = 1;
    this.annT = dur;
  }

  hitmarker(kill) {
    this.el.hit.classList.toggle('kill', !!kill);
    this.hitT = 0.18;
  }

  flashDamage(k) {
    this.hurtA = Math.min(1, this.hurtA + 0.35 + k * 0.5);
  }

  damageDir(angle) {
    const d = document.createElement('div');
    d.className = 'dmgdir';
    d.style.transform = 'rotate(' + angle + 'rad)';
    this.el.dirs.appendChild(d);
    d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200, easing: 'ease-in' }).onfinish = () => d.remove();
  }

  update(g, dt) {
    const p = g.player, el = this.el;
    if (!p) return;
    this.hitT -= dt;
    el.hit.style.opacity = this.hitT > 0 ? 1 : 0;
    this.hurtA = Math.max(0, this.hurtA - dt * 1.6);
    el.hurt.style.opacity = this.hurtA;
    if (this.annT > 0) {
      this.annT -= dt;
      if (this.annT <= 0) el.ann.style.opacity = 0;
    }
    const hp = p.hp + p.temp;
    el.lowhp.style.opacity = !p.dead && !p.down && hp < 30 ? 0.4 + 0.3 * Math.sin(performance.now() / 180) : p.down ? 0.7 : 0;
    el.bile.style.opacity = p.biledT > 0 ? Math.min(0.9, p.biledT / 4) : 0;
    el.fire.style.opacity = p.inFire ? 1 : 0;
    el.pinned.style.opacity = p.pinned ? 1 : 0;
    el.scope.style.display = p.scoped ? 'block' : 'none';
    const filt = p.bw && !p.dead ? 'grayscale(0.88) contrast(1.15)' : p.dead ? 'grayscale(0.6) brightness(0.8)' : '';
    if (this.canvas.style.filter !== filt) this.canvas.style.filter = filt;

    const c = p.down && p.downWeapon ? p.downWeapon : p.cur;
    const w = c ? WEAPONS[c.id] : null;
    const moving = Math.hypot(p.vel.x, p.vel.z) > 1;
    const gap = p.scoped ? 0 : 5 + p.recoil * 6 + (moving ? 6 : 0) + (p.onGround ? 0 : 10) + (w && w.pellets ? 10 : 0) - (p.crouch && !moving ? 2 : 0);
    const cr = el.cross.children;
    cr[0].style.top = -(gap + 9) + 'px';
    cr[1].style.top = gap + 'px';
    cr[2].style.left = -(gap + 9) + 'px';
    cr[3].style.left = gap + 'px';
    el.cross.style.display = p.dead || p.scoped ? 'none' : 'block';

    const C = CLASSES[p.cls];
    this._set('mename', el.meName, escapeHtml(p.name));
    if (this.cache.mecls !== p.cls) {
      this.cache.mecls = p.cls;
      el.meCls.textContent = C.name.toUpperCase();
      el.meCls.style.color = C.color;
    }
    el.meBw.classList.toggle('hidden', !p.bw || p.dead);
    const num = p.dead ? 0 : p.down ? Math.ceil(p.downHp) : Math.ceil(hp);
    if (this.cache.menum !== num) {
      this.cache.menum = num;
      el.meNum.textContent = num;
    }
    const permW = p.down ? (p.downHp / 300) * 100 : (Math.max(0, p.hp) / p.maxHp) * 100;
    el.mePerm.style.width = permW + '%';
    el.mePerm.style.background = p.down ? '#c02010' : hp > 39 ? '#5ad85a' : hp > 19 ? '#e8c030' : '#e04030';
    el.meTemp.style.left = permW + '%';
    el.meTemp.style.width = p.down ? '0%' : (p.temp / p.maxHp) * 100 + '%';

    let wname = w ? w.name : '', mag = '', res = '';
    if (w && w.mag) {
      mag = c.mag;
      res = c.reserve === Infinity ? '/ ∞' : '/ ' + c.reserve;
      if (p.ws.reload >= 0) wname += ' (reloading)';
    } else if (w && w.type === 'chainsaw') {
      mag = Math.ceil(c.fuel);
      res = 'fuel';
    } else if (w && w.type === 'throw') {
      mag = c.count;
      res = '';
    }
    this._set('wname', el.wName, escapeHtml(wname));
    this._set('wmag', el.wMag, String(mag));
    this._set('wres', el.wRes, res);
    let slots = '';
    for (let i = 0; i < 5; i++) {
      const s = p.inv[i];
      const label = s ? SHORT[s.id] + (s.count > 1 ? ' x' + s.count : '') : '-';
      slots += '<div class="slot' + (i === p.slot ? ' on' : '') + '"><b>' + (i + 1) + '</b>' + label + '</div>';
    }
    this._set('slots', el.wSlots, slots);

    let team = '';
    for (const s of g.survivors) {
      if (s.isLocal) continue;
      const cc = CLASSES[s.cls];
      const pin = g.zombies.pinnerOf(s.id);
      const st = s.dead ? '<span class="st dead">DEAD</span>' : s.down ? '<span class="st down">DOWN ' + Math.ceil(s.downHp || 0) + '</span>' : pin ? '<span class="st pin">PINNED</span>' : s.bw ? '<span class="st bw">LAST LIFE</span>' : '';
      const php = s.dead ? 0 : s.down ? (s.downHp / 300) * 100 : (s.hp / s.maxHp) * 100;
      const tw = s.dead || s.down ? 0 : (s.temp / s.maxHp) * 100;
      const col = s.down ? '#c02010' : s.hp + s.temp > 39 ? '#5ad85a' : s.hp + s.temp > 19 ? '#e8c030' : '#e04030';
      const items = s.items || '--';
      const it = (items[0] === 'm' ? 'MEDKIT ' : items[0] === 'd' ? 'DEFIB ' : '') + (items[1] === 'p' ? 'PILLS' : items[1] === 'a' ? 'ADREN' : '');
      team += '<div class="mate" style="border-left-color:' + cc.color + '"><div class="top"><span>' + escapeHtml(s.name) + (s.isBot ? ' <small style="color:#888">BOT</small>' : '') + '</span>' + st + '</div>' +
        '<div class="bar"><div class="p" style="width:' + php.toFixed(0) + '%;background:' + col + '"></div><div class="t" style="left:' + php.toFixed(0) + '%;width:' + tw.toFixed(0) + '%"></div></div>' +
        '<div class="items">' + it + '</div></div>';
    }
    this._set('team', el.team, team);

    let prompt = '';
    if (!p.dead && !p.down && p.interact) prompt = p.interact.text;
    this._set('prompt', el.prompt, escapeHtml(prompt));
    let prog = -1, plabel = '';
    if (p.revTarget) { prog = p.revT / 4; plabel = 'Reviving'; }
    else if (p.ws.useT >= 0 && w) { prog = p.ws.useT / w.time; plabel = p.ws.useKind === 'self' ? 'Healing yourself' : p.ws.useKind === 'defib' ? 'Charging defibrillator' : 'Healing teammate'; }
    else if (g.beingRevivedBy) { prog = g.beingRevivedT / 4; plabel = 'Being revived by ' + g.beingRevivedBy; }
    el.prog.classList.toggle('hidden', prog < 0);
    if (prog >= 0) {
      this._set('plabel', el.progLabel, plabel);
      el.progFill.style.width = Math.min(100, prog * 100) + '%';
    }
    el.downed.classList.toggle('hidden', !p.down || !!p.pinned);
    if (p.down) el.downedFill.style.width = (p.downHp / 300) * 100 + '%';
    let pinText = '';
    if (p.pinned) {
      const n = INFECTED[p.pinned.type].name;
      pinText = p.pinned.type === 'strangler' ? 'A ' + n + ' has you! A teammate can shove you free.' : p.pinned.type === 'leaper' ? 'Pinned by a ' + n + '! Teammates must shove or shoot it.' : 'A ' + n + ' grabbed you! Teammates must kill it.';
    }
    el.pin.classList.toggle('hidden', !pinText);
    this._set('pin', el.pin, pinText);
    let spec = '';
    if (p.dead) {
      const tgt = g.spectateTarget();
      spec = 'You are dead. Rejoining in ' + Math.max(0, Math.ceil(p.respawnT)) + 's' + (tgt ? '<br><small>Spectating ' + escapeHtml(tgt.name) + ' (click to switch). A defibrillator brings you back sooner.</small>' : '');
    }
    el.spec.classList.toggle('hidden', !spec);
    this._set('spec', el.spec, spec);

    let obj = '';
    if (g.phase === 'playing') obj = 'Reach the radio at the end of the area and call for rescue';
    else if (g.phase === 'finale') obj = 'Survive until rescue arrives: ' + fmtTime(g.finaleLeft);
    else if (g.phase === 'escape') obj = g.vehicleArrived ? 'Get to the rescue vehicle!' : 'Rescue is on the way, hold on!';
    else if (g.phase === 'won') obj = 'Rescued';
    else if (g.phase === 'lost') obj = 'Everyone is down';
    this._set('obj', el.obj, obj);

    const boss = g.zombies.list.find((r) => r.type === 'brute' && r.state !== 'dead');
    el.boss.classList.toggle('hidden', !boss);
    if (boss) el.bossFill.style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
    const net = g.netLabel();
    this._set('net', el.net, net);
  }

  scoreboard(show, g) {
    this.el.score.classList.toggle('hidden', !show);
    if (!show) return;
    let rows = '';
    for (const s of g.survivors) {
      const st = g.statsOf(s.id);
      rows += '<tr><td style="color:' + CLASSES[s.cls].color + '">' + escapeHtml(s.name) + (s.isBot ? ' (bot)' : '') + '</td><td>' + CLASSES[s.cls].name + '</td><td>' + (st.kills || 0) + '</td><td>' + (st.specials || 0) + '</td><td>' + (st.headshots || 0) + '</td><td>' + (st.revives || 0) + '</td><td>' + Math.round(st.dmgTaken || 0) + '</td><td>' + (s.dead ? 'Dead' : s.down ? 'Down' : 'Alive') + '</td></tr>';
    }
    const html = '<table><tr><th>SURVIVOR</th><th>CLASS</th><th>KILLS</th><th>SPECIALS</th><th>HEADSHOTS</th><th>REVIVES</th><th>DAMAGE TAKEN</th><th></th></tr>' + rows + '</table><div class="hint" style="margin-top:8px">' + escapeHtml(g.mapName()) + ' | ' + g.diffName() + (g.roomCode ? ' | Room ' + g.roomCode : '') + '</div>';
    this._set('score', this.el.score, html);
  }
}
