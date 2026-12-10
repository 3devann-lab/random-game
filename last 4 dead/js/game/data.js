export const SLOT_NAMES = ['Primary', 'Secondary', 'Throwable', 'Health', 'Pills'];

export const WEAPONS = {
  pistol: { name: 'Pistol', slot: 1, type: 'pistol', dmg: 36, rate: 0.13, auto: false, mag: 15, reserve: Infinity, reload: 1.5, spread: 1.1, recoil: 0.9, range: 80, head: 4, pen: 1, sound: 'pistol' },
  pistols: { name: 'Dual Pistols', slot: 1, type: 'pistol', dmg: 36, rate: 0.085, auto: false, mag: 30, reserve: Infinity, reload: 2.2, spread: 1.8, recoil: 0.8, range: 80, head: 4, pen: 1, sound: 'pistol' },
  magnum: { name: 'Magnum', slot: 1, type: 'pistol', dmg: 80, rate: 0.3, auto: false, mag: 8, reserve: Infinity, reload: 1.9, spread: 0.8, recoil: 2.6, range: 90, head: 4, pen: 3, sound: 'magnum' },
  smg: { name: 'SMG', slot: 0, type: 'smg', tier: 1, dmg: 20, rate: 0.066, auto: true, mag: 50, reserve: 650, reload: 2.1, spread: 2.2, recoil: 0.5, range: 60, head: 4, pen: 1, sound: 'smg' },
  smg_silenced: { name: 'Silenced SMG', slot: 0, type: 'smg', tier: 1, dmg: 25, rate: 0.072, auto: true, mag: 50, reserve: 650, reload: 2.3, spread: 2.0, recoil: 0.45, range: 60, head: 4, pen: 1, sound: 'smg_silenced', quiet: true },
  pump: { name: 'Pump Shotgun', slot: 0, type: 'shotgun', tier: 1, dmg: 25, pellets: 10, rate: 0.85, auto: false, mag: 8, reserve: 72, reload: 0.45, shell: true, spread: 6, recoil: 3.4, range: 35, head: 2, pen: 1, sound: 'shotgun', pump: true },
  chrome: { name: 'Chrome Shotgun', slot: 0, type: 'shotgun', tier: 1, dmg: 31, pellets: 8, rate: 0.85, auto: false, mag: 8, reserve: 72, reload: 0.45, shell: true, spread: 4.6, recoil: 3.4, range: 38, head: 2, pen: 1, sound: 'shotgun', pump: true },
  auto: { name: 'Auto Shotgun', slot: 0, type: 'shotgun', tier: 2, dmg: 23, pellets: 11, rate: 0.24, auto: true, mag: 10, reserve: 90, reload: 0.4, shell: true, spread: 7, recoil: 2.6, range: 35, head: 2, pen: 1, sound: 'shotgun' },
  combat: { name: 'Combat Shotgun', slot: 0, type: 'shotgun', tier: 2, dmg: 28, pellets: 9, rate: 0.27, auto: true, mag: 10, reserve: 90, reload: 0.4, shell: true, spread: 5, recoil: 2.8, range: 38, head: 2, pen: 1, sound: 'shotgun' },
  rifle: { name: 'Assault Rifle', slot: 0, type: 'rifle', tier: 2, dmg: 33, rate: 0.0875, auto: true, mag: 50, reserve: 360, reload: 2.2, spread: 1.0, recoil: 0.7, range: 100, head: 4, pen: 2, sound: 'rifle' },
  ak: { name: 'AK Rifle', slot: 0, type: 'rifle', tier: 2, dmg: 58, rate: 0.13, auto: true, mag: 40, reserve: 360, reload: 2.4, spread: 1.4, recoil: 1.4, range: 100, head: 4, pen: 2, sound: 'ak' },
  desert: { name: 'Desert Rifle', slot: 0, type: 'rifle', tier: 2, dmg: 44, rate: 0.36, burst: 3, burstRate: 0.07, auto: true, mag: 60, reserve: 360, reload: 3.0, spread: 0.85, recoil: 0.8, range: 100, head: 4, pen: 2, sound: 'rifle' },
  hunting: { name: 'Hunting Rifle', slot: 0, type: 'sniper', tier: 2, dmg: 90, rate: 0.25, auto: false, mag: 15, reserve: 150, reload: 3.0, spread: 0.35, hipSpread: 2.2, scope: true, recoil: 2.2, range: 160, head: 4, pen: 4, sound: 'sniper' },
  sniper: { name: 'Sniper Rifle', slot: 0, type: 'sniper', tier: 2, dmg: 90, rate: 0.27, auto: false, mag: 30, reserve: 180, reload: 3.0, spread: 0.4, hipSpread: 2.4, scope: true, recoil: 2.0, range: 160, head: 4, pen: 4, sound: 'sniper' },
  glauncher: { name: 'Grenade Launcher', slot: 0, type: 'launcher', tier: 3, dmg: 420, radius: 4.8, rate: 0.6, auto: false, mag: 1, reserve: 30, reload: 2.5, spread: 0.5, recoil: 3, speed: 42, sound: 'glauncher' },
  lmg: { name: 'M60 Machine Gun', slot: 0, type: 'rifle', tier: 3, dmg: 50, rate: 0.075, auto: true, mag: 150, reserve: 0, reload: 3.5, spread: 2.0, recoil: 0.9, range: 100, head: 4, pen: 3, sound: 'lmg', noRefill: true },
  axe: { name: 'Fire Axe', slot: 1, type: 'melee', dmg: 160, rate: 0.95, range: 2.0, arc: 70, sound: 'swing', hit: 'hit' },
  machete: { name: 'Machete', slot: 1, type: 'melee', dmg: 140, rate: 0.72, range: 1.85, arc: 65, sound: 'swing', hit: 'hit' },
  bat: { name: 'Baseball Bat', slot: 1, type: 'melee', dmg: 120, rate: 0.85, range: 2.05, arc: 78, knock: 1.6, sound: 'swing', hit: 'hit' },
  crowbar: { name: 'Crowbar', slot: 1, type: 'melee', dmg: 115, rate: 0.78, range: 1.85, arc: 65, sound: 'swing', hit: 'hit' },
  katana: { name: 'Katana', slot: 1, type: 'melee', dmg: 165, rate: 0.68, range: 2.05, arc: 70, sound: 'swing', hit: 'hit' },
  pan: { name: 'Frying Pan', slot: 1, type: 'melee', dmg: 100, rate: 0.8, range: 1.75, arc: 70, knock: 1.3, sound: 'swing', hit: 'clang' },
  chainsaw: { name: 'Chainsaw', slot: 1, type: 'chainsaw', dps: 420, fuel: 30, range: 1.95, arc: 60 },
  pipebomb: { name: 'Pipe Bomb', slot: 2, type: 'throw', fuse: 6, radius: 6.5, dmg: 600 },
  molotov: { name: 'Molotov', slot: 2, type: 'throw', radius: 4.2, duration: 15 },
  bilejar: { name: 'Bile Jar', slot: 2, type: 'throw', duration: 18 },
  medkit: { name: 'First Aid Kit', slot: 3, type: 'heal', time: 5 },
  defib: { name: 'Defibrillator', slot: 3, type: 'defib', time: 1.6 },
  pills: { name: 'Pain Pills', slot: 4, type: 'pills', temp: 50 },
  adrenaline: { name: 'Adrenaline', slot: 4, type: 'pills', temp: 25, boost: 15 },
};

export const ITEM_POOLS = {
  tier1: ['smg', 'smg_silenced', 'pump', 'chrome'],
  tier2: ['rifle', 'ak', 'desert', 'auto', 'combat', 'hunting', 'sniper'],
  special: ['glauncher', 'lmg'],
  melee: ['axe', 'machete', 'bat', 'crowbar', 'katana', 'pan', 'chainsaw'],
  sidearm: ['pistol', 'magnum'],
  throw: ['pipebomb', 'molotov', 'bilejar'],
  health: ['medkit', 'medkit', 'medkit', 'defib'],
  pills: ['pills', 'pills', 'adrenaline'],
};

export const CLASSES = {
  medic: {
    name: 'Medic', char: 'Rosa', color: '#2fc4b4', hp: 100, speed: 1,
    blurb: 'Field paramedic. Keeps the team on its feet.',
    perks: ['Heals 40% faster and restores more health', 'Revives teammates 30% faster', 'Starts with a First Aid Kit and Pain Pills'],
    start: { primary: 'smg', secondary: 'pistol', health: 'medkit', pills: 'pills' },
    healSpeed: 1.4, healMult: 1.25, reviveSpeed: 1.3,
  },
  assault: {
    name: 'Assault', char: 'Dex', color: '#f08a2a', hp: 110, speed: 1,
    blurb: 'Construction foreman. Lives behind the trigger.',
    perks: ['+15% damage with rifles, SMGs and shotguns', '+50% reserve ammo', '110 max health, faster weapon swaps'],
    start: { primary: 'smg', secondary: 'pistol' },
    gunDmg: 1.15, ammoMult: 1.5, swapSpeed: 1.6,
  },
  demo: {
    name: 'Demolitions', char: 'Kenji', color: '#4a8ef0', hp: 100, speed: 1,
    blurb: 'Mechanic with a talent for making things go boom.',
    perks: ['Carries 2 throwables at once', '+40% explosive and fire radius/damage', 'Immune to his own fire and explosions'],
    start: { primary: 'pump', secondary: 'pistol', throwable: 'pipebomb', throwCount: 2 },
    explosive: 1.4, throwCap: 2,
  },
  scout: {
    name: 'Scout', char: 'Jules', color: '#f0504a', hp: 90, speed: 1.12,
    blurb: 'Bike courier. Fast hands, faster feet.',
    perks: ['+12% movement speed', '+30% reload speed', '+50% headshot damage'],
    start: { primary: 'smg_silenced', secondary: 'magnum' },
    reloadSpeed: 1.3, headMult: 1.5,
  },
  brawler: {
    name: 'Brawler', char: 'Bruno', color: '#c8c8c8', hp: 150, speed: 0.97,
    blurb: 'Nightclub bouncer. Prefers things up close.',
    perks: ['150 max health', '+35% melee damage, shoves never tire', 'Takes 20% less damage from common infected'],
    start: { primary: 'pump', secondary: 'axe' },
    meleeMult: 1.35, shoveNoFatigue: true, commonResist: 0.8,
  },
};
export const CLASS_IDS = Object.keys(CLASSES);

export const DIFFICULTY = {
  easy: { name: 'Easy', commonDmg: 1, specialMult: 0.5, horde: [10, 16], wanderers: 14, specialMax: 2, specialCd: [40, 60], ff: 0, bruteHp: 3000, weeperIncap: false, hordeCd: [120, 180] },
  normal: { name: 'Normal', commonDmg: 2, specialMult: 1, horde: [15, 24], wanderers: 20, specialMax: 3, specialCd: [26, 42], ff: 0.1, bruteHp: 4000, weeperIncap: true, hordeCd: [95, 150] },
  advanced: { name: 'Advanced', commonDmg: 5, specialMult: 1.5, horde: [20, 30], wanderers: 26, specialMax: 4, specialCd: [20, 34], ff: 0.3, bruteHp: 6000, weeperIncap: true, hordeCd: [80, 130] },
  expert: { name: 'Expert', commonDmg: 15, specialMult: 2, horde: [25, 34], wanderers: 30, specialMax: 4, specialCd: [16, 28], ff: 0.6, bruteHp: 8000, weeperIncap: true, hordeCd: [70, 110] },
};
export const DIFF_IDS = Object.keys(DIFFICULTY);

export const INFECTED = {
  common: { name: 'Infected', hp: 50, speed: 6.4, r: 0.3, headR: 0.16, bodyR: 0.27, height: 1.75 },
  leaper: { name: 'Leaper', hp: 250, speed: 6.8, r: 0.35, headR: 0.17, bodyR: 0.3, height: 1.3, special: true, desc: 'Stalks from the shadows, then pounces and pins a survivor. Shove it off or shoot it.' },
  spewer: { name: 'Spewer', hp: 50, speed: 3.6, r: 0.5, headR: 0.15, bodyR: 0.5, height: 1.7, special: true, desc: 'Vomits bile that blinds survivors and draws the horde. Bursts when killed, so keep your distance.' },
  strangler: { name: 'Strangler', hp: 250, speed: 5.0, r: 0.35, headR: 0.17, bodyR: 0.3, height: 2.0, special: true, desc: 'Lashes a tendril from up to 25 m away and drags its victim in. Kill it or shove the victim free.' },
  rammer: { name: 'Rammer', hp: 600, speed: 5.4, r: 0.45, headR: 0.19, bodyR: 0.42, height: 2.0, special: true, desc: 'Charges in a straight line, grabs a survivor and slams them into the ground. Side-step the charge.' },
  corroder: { name: 'Corroder', hp: 100, speed: 5.6, r: 0.35, headR: 0.15, bodyR: 0.32, height: 1.6, special: true, desc: 'Lobs globs of acid that spread into burning pools. Move out of the green.' },
  brute: { name: 'Brute', hp: 4000, speed: 6.0, r: 0.8, headR: 0.32, bodyR: 0.8, height: 2.9, special: true, boss: true, desc: 'A towering juggernaut that punches survivors across the street and hurls slabs of concrete. Fire works wonders.' },
  weeper: { name: 'Weeper', hp: 1000, speed: 9.5, r: 0.35, headR: 0.16, bodyR: 0.3, height: 1.7, special: true, desc: 'Sits sobbing in the dark. Light, noise or getting close will enrage her, and she will tear apart whoever startled her.' },
};
export const SPECIAL_TYPES = ['leaper', 'spewer', 'strangler', 'rammer', 'corroder'];
export const TYPE_CODES = ['common', 'leaper', 'spewer', 'strangler', 'rammer', 'corroder', 'brute', 'weeper'];

export const SURVIVOR = { radius: 0.34, height: 1.8, crouchHeight: 1.15, eye: 1.62, crouchEye: 1.05, run: 6.0, walk: 2.6, crouchSpeed: 2.2, jump: 5.7, gravity: 18 };
