import * as THREE from 'three';
import { ITEM_POOLS } from './data.js';
import { planeUV, mat, G } from '../models/kit.js';

const CAR_COLORS = [0x7a1e1e, 0x1e3a6a, 0x2a2a2a, 0xd8d8d0, 0x4a5a3a, 0x8a7a5a, 0x5a2a5a, 0x9a9a9a, 0x1a4a4a, 0xa86a1a];

function path(B, x0, z0, x1, z1, w = 6, key = 'dirt') {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const rot = Math.atan2(x1 - x0, z1 - z0);
  B.add(planeUV(w, len + w * 0.5, 6), key, (x0 + x1) / 2, 0.012, (z0 + z1) / 2, -Math.PI / 2, rot, 0, 'YXZ');
}

function car(B, R, x, z, rot, wreckChance = 0.25) {
  const wrecked = R() < wreckChance;
  B.prop('car', x, z, rot, CAR_COLORS[Math.floor(R() * CAR_COLORS.length)], wrecked);
}

function scatter(B, R, x, z, pool, y = 0.02) {
  const list = ITEM_POOLS[pool];
  B.item(list[Math.floor(R() * list.length)], x, y, z, R() * 6);
}

function lights(B, x, y, z, color = 0xd8e4ff, i = 30, d = 30) {
  B.prop('pole', x, z, 0);
  B.light(x, y, z, color, i, d, 0, true);
}

export const MAPS = {
  downtown: {
    id: 'downtown',
    name: 'Downtown',
    desc: 'Fight up a dead avenue to the hospital helipad and radio the evac chopper.',
    vehicle: 'heli',
    env: { fog: 0x141a26, density: 0.028, zenith: 0x04060c, mid: 0x111824, moon: [0.4, 0.75, -0.55], moonColor: 0x9ab2e8, moonI: 0.75, hemiSky: 0x4a5878, hemiGround: 0x221c16, hemiI: 1.15, stars: true, exposure: 1.45 },
    bounds: [-45, -215, 45, 18],
    spawns: [{ x: -2, z: 8.5, yaw: 0 }, { x: 2, z: 8.5, yaw: 0 }, { x: -2, z: 4.5, yaw: 0 }, { x: 2, z: 4.5, yaw: 0 }],
    safe: [-10, -4, 10, 18],
    goal: { x: 0, z: -183 },
    finale: { radio: { x: 12, y: 1.15, z: -166 }, duration: 160, board: { x: 0, z: -183, r: 7.5 }, path: [[70, 45, -260], [10, 18, -190], [0, 0.32, -183]] },
    weeperSpots: [[-26, -24], [30, -66], [34, -128], [-38, -179]],
    build(B, R) {
      B.ground(-45, -215, 45, 18, 'asphalt', 8);
      B.road(-8, -145, 8, 0, 'z');
      B.road(-45, -74, -8, -58, 'x');
      B.road(8, -74, 45, -58, 'x');
      for (const [x, z0, z1] of [[-9, -58, -1], [-9, -145, -74], [9, -58, -1], [9, -96, -74], [9, -145, -134]]) B.box(x, 0, (z0 + z1) / 2, 2, 0.15, z1 - z0, 'sidewalk', { uv: 3 });
      B.box(-8, 0, 6, 4, 12, 12, 'brick', { uv: 3 });
      B.box(8, 0, 6, 4, 12, 12, 'brick', { uv: 3 });
      B.box(0, 0, 15, 20, 12, 6, 'brick', { uv: 3 });
      B.box(0, 3.2, 6, 12, 8.8, 12, 'brick', { uv: 3 });
      B.box(-3.65, 0, 0.2, 4.7, 3.2, 0.4, 'brick');
      B.box(3.65, 0, 0.2, 4.7, 3.2, 0.4, 'brick');
      B.box(0, 2.4, 0.2, 2.6, 0.8, 0.4, 'brick');
      B.ground(-6, 0.4, 6, 12, 'tile', 3, 0.02);
      B.box(-1.9, 0, -0.55, 0.08, 2.3, 1.1, 'metal', { col: false });
      B.table(0, 9.5, 0, ['smg', 'smg_silenced', 'pump', 'chrome']);
      B.prop('table', -4.6, 6, Math.PI / 2, 2.0, 0.8);
      for (let i = 0; i < 4; i++) B.item('medkit', -4.6, 0.88, 5.25 + i * 0.5, Math.PI / 2);
      B.ammo(4.4, 10);
      B.box(4.6, 0, 4.5, 0.9, 0.45, 2.0, 'dark');
      B.box(4.6, 0, 7.0, 0.9, 0.45, 2.0, 'dark');
      scatter(B, R, 3.5, 2.0, 'melee', 0.02);
      B.light(0, 2.95, 6, 0xffc890, 9, 12, 0, true);
      B.text('SAFE HOUSE', 0, 2.8, -0.02, Math.PI, 3, 0.75, '#d8d0c0', { drip: false });
      B.text('THEY HEAR YOU', -5.97, 1.8, 6, Math.PI / 2, 4, 1);

      B.building(-45, -22, -10, 0, 16, 0, { awning: ['e', 0x7a2a2a] });
      B.building(-45, -58, -10, -26, 24, 1);
      B.building(-40, -100, -10, -74, 20, 2);
      B.building(-40, -130, -10, -104, 14, 3);
      B.building(-45, -145, -10, -130, 18, 4);
      B.box(-35, 0, -102, 10, 4, 4, 'brick');
      B.building(10, -20, 45, 0, 12, 3);
      B.building(10, -58, 45, -24, 20, 5);
      B.building(24, -96, 45, -74, 14, 1);
      B.building(40, -134, 45, -96, 10, 0, { clutter: false });
      B.building(10, -145, 45, -134, 15, 2);
      B.box(17, 0, -95, 14, 2.2, 0.4, 'concrete');

      B.box(18, 0, -94, 12, 4.6, 0.4, 'plaster');
      B.box(18, 0, -76.2, 12, 4.6, 0.4, 'plaster');
      B.box(23.8, 0, -85, 0.4, 4.6, 18, 'plaster');
      B.box(18, 4.6, -85, 12.4, 0.4, 18.4, 'concrete');
      B.box(12.2, 0, -88, 0.5, 4.6, 0.5, 'concrete');
      B.box(12.2, 0, -82, 0.5, 4.6, 0.5, 'concrete');
      B.ground(12, -94, 24, -76, 'tile', 3, 0.02);
      B.box(16.5, 0, -85, 0.8, 1.0, 7, 'wood');
      B.box(22.5, 0, -90, 1.0, 2.2, 5, 'wood');
      B.box(22.5, 0, -80, 1.0, 2.2, 4, 'wood');
      B.item('rifle', 16.5, 1.02, -87, 0.1, { infinite: true });
      B.item('auto', 16.5, 1.02, -85, -0.1, { infinite: true });
      B.item('hunting', 16.5, 1.02, -83, 0.05, { infinite: true });
      B.ammo(20, -92.5);
      B.item('medkit', 22.0, 2.22, -91, 0);
      B.item('medkit', 22.0, 2.22, -89.5, 0);
      B.item('pills', 22.0, 2.22, -81, 0);
      B.item('pills', 22.0, 2.22, -79.5, 0);
      scatter(B, R, 19, -78, 'throw');
      B.light(18, 4.3, -85, 0xd8ecff, 10, 12, 1, true);
      B.text('SUPPLY', 12.0, 3.9, -85, -Math.PI / 2, 3.5, 0.9, '#e8c020', { drip: false, emissive: 0x806010 });

      for (const z of [-6, -22, -38, -54, -86, -102, -118, -134]) {
        B.lamp(-9.4, z, -Math.PI / 2, R() > 0.2);
        if (z > -96 || z < -132) B.lamp(9.4, z - 8, Math.PI / 2, R() > 0.25);
      }
      for (let z = -8; z > -140; z -= 7) {
        if (z < -100 && z > -124) continue;
        if (z < -56 && z > -76) continue;
        if (R() < 0.6) car(B, R, -6.4, z + R() * 2, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.15);
        if (R() < 0.55 && !(z < -94 && z > -136)) car(B, R, 6.4, z + R() * 2, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.15);
      }
      for (let i = 0; i < 6; i++) car(B, R, -4 + R() * 8, -14 - i * 15 - R() * 5, R() * 6, 0.5);
      B.prop('bus', 3, -45, 1.2, 0xd8a818);
      car(B, R, -5.5, -46, 0.7, 1);
      B.prop('dumpster', -11.4, -20, Math.PI / 2);
      B.prop('dumpster', 11.4, -22.5, -Math.PI / 2);
      B.prop('barrel', -12, -24.5, 0, true);
      B.prop('barrel', 12, -61, 0, true);
      B.prop('crates', -20, -23.5, 0.3);
      B.item('pills', -6.4, 1.0, -30.5, 0);
      scatter(B, R, -12.6, -21.2, 'throw');
      scatter(B, R, -30, -24, 'melee');
      B.text('EVAC AT HOSPITAL', -10.02, 3.5, -40, -Math.PI / 2, 6, 1.4);
      B.text('NO WAY OUT', 10.02, 2.6, -10, Math.PI / 2, 4, 1);

      B.prop('sandbags', -2.5, -66, Math.PI / 2, 11);
      B.prop('police', -5, -62.5, 0.3);
      B.prop('police', 6.2, -70.5, 2.3);
      B.prop('van', -30, -66, Math.PI / 2 + 0.2);
      B.prop('sawhorse', 2.5, -60, 0.2);
      B.prop('car', 20, -64, 0.9, 0x2a2a2a, true);
      B.fire(20, 1.0, -64, 0.9);
      for (const side of [-1, 1]) {
        B.prop('chainlink', side * 43, -66, 0, 16, 2.6);
        B.prop('sawhorse', side * 40, -61, Math.PI / 2);
        car(B, R, side * 39.5, -69.5, Math.PI / 2 + 0.3, 0.6);
      }
      B.prop('chainlink', -43, -102, 0, 4, 2.6);
      B.text('QUARANTINE', -13, 2.2, -73.9, 0, 5, 1.2, '#c8c8b8', { drip: false });

      B.prop('semi', 0, -112, Math.PI / 2);
      for (let x = 14; x <= 36; x += 5.5)
        for (const z of [-101, -109, -119, -127]) {
          if (R() < 0.6) car(B, R, x + (R() - 0.5), z + (R() - 0.5), (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.3, 0.3);
        }
      for (let x = 11.2; x <= 39; x += 5.5) for (const z of [-105, -123]) B.box(x, 0.012, z, 0.12, 0.004, 5, 'sidewalk', { col: false, uv: 1 });
      B.lamp(25, -105, 0, true);
      B.lamp(25, -126, Math.PI, true);
      B.explosive('propane', 15.5, -130.5);
      B.explosive('propane', 16.3, -130.9);
      B.explosive('gascan', 35, -99);
      B.explosive('gascan', 35.6, -99.4);
      B.prop('police', 30, -113, 0.2);
      scatter(B, R, 31.5, -110, 'tier2');
      scatter(B, R, 20, -131, 'pills');
      scatter(B, R, 37, -131, 'throw');
      if (R() < 0.4) B.item('defib', 38, 0.02, -114, 0);

      B.ground(-30, -205, 30, -145, 'concrete', 6, 0.005);
      B.building(-45, -215, 45, -205, 28, 5, { clutter: false });
      B.text('HOSPITAL', 0, 18, -204.85, 0, 16, 3.2, '#ff3030', { drip: false, emissive: 0xff2010, font: 'bold 90px Arial Black, Arial, sans-serif' });
      B.building(-45, -205, -30, -182, 16, 0);
      B.building(-45, -176, -30, -145, 20, 3);
      B.building(30, -205, 45, -168, 18, 4);
      B.building(30, -162, 45, -145, 14, 1);
      B.prop('helipad', 0, -183, 0);
      for (const [x, z, rot, len] of [[-14, -150, 0, 8], [14, -150, 0, 8], [-26, -168, 0, 10], [26, -186, 0, 10], [-12, -200, Math.PI / 2, 8], [12, -200, Math.PI / 2, 8], [-7, -170, Math.PI / 2, 5]])
        B.prop('sandbags', x, z, rot, len);
      B.prop('tent', -20, -158, 0);
      B.prop('tent', -20, -193, 0);
      B.prop('tent', 20, -194, 0);
      B.prop('van', 21, -152, 0.15, 0x4a5434, 0x3a4228, false);
      B.prop('radio', 12, -166, -Math.PI / 2);
      B.table(-8, -160, 0, ['ak', 'desert', 'combat', 'sniper']);
      B.prop('table', -13, -166, Math.PI / 2, 2.0, 0.8);
      for (let i = 0; i < 4; i++) B.item('medkit', -13, 0.88, -166.75 + i * 0.5, Math.PI / 2);
      B.ammo(8, -157);
      B.ammo(-15, -197);
      B.prop('crate', -4, -197, 0.2);
      scatter(B, R, -4, -197, 'special', 1.02);
      B.item('pipebomb', 6, 0.02, -197.5, 0);
      B.item('molotov', -6, 0.02, -172, 0);
      B.item('molotov', 9.5, 0.02, -160.5, 0);
      B.explosive('propane', 7.5, -176);
      B.explosive('propane', -7.5, -189.5);
      B.explosive('gascan', -8, -176.5);
      B.explosive('gascan', 8, -190);
      B.explosive('gascan', 24, -170);
      for (const [x, z] of [[-27, -148], [27, -148], [-27, -202], [27, -202]]) lights(B, x, 8.6, z);
      B.prop('barrel', -3, -149, 0, true);
      B.prop('barrel', 16, -178, 0, true);
      B.prop('crates', -40, -178, 0);
      B.prop('dumpster', 40, -164, 0);
      B.bounds(-45, -215, 45, 18);
    },
  },

  farm: {
    id: 'farm',
    name: 'Farmlands',
    desc: 'Cut through cornfields and a haunted barn at dusk to reach the lake dock and signal a boat.',
    vehicle: 'boat',
    env: { fog: 0x3e3846, density: 0.022, zenith: 0x161428, mid: 0x5e4248, moon: [-0.65, 0.12, -0.75], moonTint: 0xff9a5a, moonColor: 0xe09a72, moonI: 1.1, hemiSky: 0x6a6078, hemiGround: 0x30281c, hemiI: 1.05, stars: false, exposure: 1.3 },
    bounds: [-50, -265, 50, 20],
    spawns: [{ x: -2, z: 7, yaw: 0 }, { x: 2, z: 7, yaw: 0 }, { x: -2, z: 4, yaw: 0 }, { x: 2, z: 4, yaw: 0 }],
    safe: [-8, -3, 8, 12],
    goal: { x: -5, z: -221 },
    finale: { radio: { x: 13, y: 1.15, z: -196 }, duration: 150, board: { x: -5, z: -221, r: 5 }, path: [[55, -0.3, -258], [10, -0.3, -238], [-5, -0.3, -231]] },
    weeperSpots: [[-22, -60], [30, -112], [36, -165], [-21, -166]],
    build(B, R) {
      B.ground(-50, -265, 50, 20, 'grass', 6);
      path(B, 0, 10, 0, -90, 6);
      path(B, 0, -90, 25, -90, 6);
      path(B, 25, -90, 25, -150, 6);
      path(B, 25, -150, -5, -188, 6);
      path(B, -5, -188, -5, -203, 6);
      const segs = [[0, 10, 0, -90], [0, -90, 25, -90], [25, -90, 25, -150], [25, -150, -5, -188], [-5, -188, -5, -203]];
      const nearPath = (x, z, m) => segs.some(([ax, az, bx, bz]) => {
        const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
        return Math.hypot(x - ax - dx * t, z - az - dz * t) < m;
      });
      B.box(0, 0, 10, 12, 3.4, 0.3, 'redwood');
      B.box(-6, 0, 5, 0.3, 3.4, 10, 'redwood');
      B.box(6, 0, 5, 0.3, 3.4, 10, 'redwood');
      B.box(-4, 0, 0, 4, 3.4, 0.3, 'redwood');
      B.box(4, 0, 0, 4, 3.4, 0.3, 'redwood');
      B.box(0, 2.6, 0, 4, 0.8, 0.3, 'redwood');
      B.box(0, 3.4, 5, 12.6, 0.3, 10.6, 'corrugated');
      B.ground(-6, 0, 6, 10, 'wood', 3, 0.02);
      B.table(0, 8.6, 0, ['smg', 'smg_silenced', 'pump', 'chrome']);
      B.prop('table', -4.8, 5, Math.PI / 2, 2.0, 0.8);
      for (let i = 0; i < 4; i++) B.item('medkit', -4.8, 0.88, 4.25 + i * 0.5, Math.PI / 2);
      B.ammo(4.4, 8.6);
      scatter(B, R, 4.5, 3, 'melee');
      B.prop('tires', 4.6, 5.5, 0);
      B.light(0, 3.0, 5, 0xffb870, 9, 12, 2, true);
      B.gable(-18, 3, 10, 8, 4.5, 3, 0, 'plaster', 'roof');
      B.box(-18, 0, -1.6, 10, 0.3, 1.6, 'wood');
      B.light(-15, 2, -1.2, 0xffa860, 8, 10, 2, true);
      B.prop('silo', 16, -6, 0);
      B.prop('watertower', -24, -28, 0);
      B.prop('tractor', 9, -24, 0.4);
      B.gable(-12, -16, 3, 2.5, 1.8, 1.2, 0.3, 'wood', 'roof');
      for (let i = 0; i < 10; i++) B.prop('hay', -16 + R() * 34, -14 - R() * 16, R() * 3, R() < 0.4);
      for (const [x, z0, z1] of [[-5, -30, -6], [5, -30, -8]]) B.prop('fence', x, (z0 + z1) / 2, 0, z1 - z0, 1.2);
      B.prop('fence', -20, -32, Math.PI / 2, 26, 1.2);
      B.prop('fence', 22, -32, Math.PI / 2, 26, 1.2);
      B.corn(-44, -88, -5, -34);
      B.corn(5, -86, 44, -34);
      B.corn(-44, -125, 12, -95);
      B.prop('car', -1.5, -62, 0.3, 0x5a4a3a, true);
      B.prop('hay', 3, -75, 0.4, true);
      B.item('pills', -1.0, 1.0, -62.5, 0);
      scatter(B, R, 2.5, -45, 'throw');
      B.prop('pole', 4, -40, 0);
      B.prop('pole', 4, -80, 0);
      B.light(4, 7.5, -40, 0xffd8a0, 16, 18, 1, true);

      const bx0 = 16, bx1 = 34, bz0 = -118, bz1 = -92;
      B.box(bx0, 0, (bz0 + bz1) / 2, 0.4, 6, bz1 - bz0, 'redwood');
      B.box(bx1, 0, (bz0 + bz1) / 2, 0.4, 6, bz1 - bz0, 'redwood');
      for (const z of [bz0, bz1]) {
        B.box(19, 0, z, 6, 6, 0.4, 'redwood');
        B.box(31, 0, z, 6, 6, 0.4, 'redwood');
        B.box(25, 4.6, z, 6, 1.4, 0.4, 'redwood');
      }
      const slope = Math.hypot(9, 3.5), ang = Math.atan2(3.5, 9);
      B.add(new THREE.BoxGeometry(slope + 0.6, 0.2, 27), 'roof', 20.5, 7.75, -105, 0, 0, ang);
      B.add(new THREE.BoxGeometry(slope + 0.6, 0.2, 27), 'roof', 29.5, 7.75, -105, 0, 0, -ang);
      for (const z of [bz0, bz1]) {
        const tri = new THREE.Shape();
        tri.moveTo(-9, 0); tri.lineTo(9, 0); tri.lineTo(0, 3.5); tri.lineTo(-9, 0);
        B.add(new THREE.ShapeGeometry(tri), 'redwood', 25, 6, z, 0, z === bz0 ? Math.PI : 0, 0);
      }
      B.ground(bx0, bz0, bx1, bz1, 'dirt', 4, 0.02);
      for (const z of [-96.5, -101.5, -106.4, -111.5]) B.prop('hay', 18.6, z, Math.PI / 2);
      for (const z of [-96, -100, -104, -108]) B.prop('hay', 32, z, Math.PI / 2);
      B.prop('hay', 19.2, -101.5, 0.2, true);
      B.item('hunting', 18.6, 0.77, -96.5, 0.2, { infinite: true });
      B.item('auto', 18.6, 0.77, -106.4, -0.2, { infinite: true });
      B.item('chainsaw', 31.8, 0.77, -100, 0);
      B.ammo(28, -114);
      B.item('pills', 32, 0.77, -108, 0);
      B.item('molotov', 31.8, 0.77, -104, 0);
      B.light(25, 5.4, -105, 0xffb060, 9, 14, 2, true);
      B.text('TURN BACK', 16.25, 2.4, -100, -Math.PI / 2, 4, 1);
      B.prop('fence', 8, -93, Math.PI / 2, 15, 1.2);
      B.prop('fence', 42, -93, Math.PI / 2, 15, 1.2);

      let placed = 0;
      for (let i = 0; i < 260 && placed < 150; i++) {
        const x = -48 + R() * 96, z = -125 - R() * 70;
        if (nearPath(x, z, 5) || (Math.abs(x + 20) < 5 && Math.abs(z + 162) < 5)) continue;
        B.prop('tree', x, z, R() * 6, 0.9 + R() * 0.8, R() < 0.5 ? 'pine' : R() < 0.6 ? 'leafy' : 'dead');
        placed++;
      }
      B.rocks(-45, -190, 45, -125, 14);
      B.gable(-20, -162, 6, 5, 3, 2, 0.2, 'wood', 'roof');
      B.table(-18, -157.5, 0.2, ['medkit', 'pills', 'pipebomb'], false);
      B.light(-18, 2.5, -158, 0xffb060, 8, 10, 2, true);
      B.prop('car', 6, -168, 0.9, 0x2a3a5a, false);
      scatter(B, R, 7, -165, 'tier2');
      B.prop('barrel', 22, -140, 0, true);
      B.item('pills', 21, 0.02, -141.5, 0);

      B.water(-50, -265, 50, -203);
      B.ground(-50, -203, 50, -196, 'dirt', 5, 0.008);
      B.invisible(-50, -265, -7, -203.2, 6);
      B.invisible(-3, -265, 50, -203.2, 6);
      B.invisible(-7, -265, -3, -226.3, 6);
      B.prop('dock', -5, -214.6, 0, 23, 4);
      B.box(-5, 0, -201.9, 4, 0.33, 0.8, 'wood', { nav: false });
      B.box(-5, 0, -202.7, 4, 0.66, 0.8, 'wood', { nav: false });
      B.box(11, 0, -200, 10, 3.6, 0.3, 'wood');
      B.box(11, 0, -192, 10, 3.6, 0.3, 'wood');
      B.box(16, 0, -196, 0.3, 3.6, 8, 'wood');
      B.box(11, 3.6, -196, 10.6, 0.25, 8.6, 'corrugated');
      B.prop('radio', 13, -196, -Math.PI / 2);
      B.ammo(9, -193.2);
      B.table(9, -198.8, 0, ['rifle', 'combat', 'sniper', 'ak']);
      B.item('medkit', 14.8, 0.02, -193.5, 0);
      B.item('medkit', 14.8, 0.02, -194.2, 0);
      B.item('medkit', 14.8, 0.02, -194.9, 0);
      B.item('molotov', 6.5, 0.02, -197, 0);
      scatter(B, R, 3, -198, 'special');
      B.light(11, 3.2, -196, 0xffd0a0, 10, 14, 0, true);
      B.explosive('propane', 3.5, -201);
      B.explosive('gascan', -10, -200);
      B.explosive('gascan', -11, -199);
      B.explosive('propane', 20, -199);
      for (const x of [-30, -15, 25, 40]) B.lamp(x, -197.5, 0, true);
      B.prop('sandbags', -12, -198, Math.PI / 2, 6);
      B.prop('crates', 22, -195, 0.5);
      B.trees(-50, -196, -20, -186, 12, ['pine', 'leafy']);
      B.trees(28, -196, 50, -186, 10, ['pine', 'dead']);
      B.trees(-50, -30, -30, 18, 14, ['leafy', 'pine']);
      B.trees(30, -30, 50, 18, 12, ['leafy', 'dead']);
      B.bounds(-50, -265, 50, 20);
    },
  },

  highway: {
    id: 'highway',
    name: 'Interstate',
    desc: 'A rain-soaked highway jammed with wrecks. Push north to the military checkpoint and call in an armored truck.',
    vehicle: 'truck',
    env: { fog: 0x181d23, density: 0.03, zenith: 0x070809, mid: 0x161b20, moon: null, moonColor: 0x7a8aa0, moonI: 0.55, hemiSky: 0x4a5462, hemiGround: 0x1c1c1c, hemiI: 1.1, stars: false, rain: true, exposure: 1.5 },
    bounds: [-32, -285, 40, 16],
    spawns: [{ x: 27, z: 6.5, yaw: Math.PI / 2 }, { x: 31, z: 6.5, yaw: Math.PI / 2 }, { x: 27, z: 3, yaw: Math.PI / 2 }, { x: 31, z: 3, yaw: Math.PI / 2 }],
    safe: [20, -4, 36, 12],
    goal: { x: 0, z: -222 },
    finale: { radio: { x: 9, y: 1.15, z: -212 }, duration: 155, board: { x: 0, z: -221, r: 6.5 }, path: [[0, 0, -285], [0, 0, -232]] },
    weeperSpots: [[24, -112], [-22, -60], [30, -160], [-20, -200]],
    build(B, R) {
      B.ground(-32, -285, 40, 16, 'dirt', 6);
      B.ground(-14, -285, 14, 16, 'asphalt', 8, 0.005);
      B.road(-11, -285, -1, 16, 'z');
      B.road(1, -285, 11, 16, 'z');
      for (let z = 12; z > -200; z -= 6.2) if (Math.floor((z + 300) / 31) % 4 !== 0) B.prop('barrier', 0, z, 0, 3);
      for (const side of [-1, 1]) {
        for (let z = 14; z > -195; z -= 8) {
          if (side > 0 && z < 10 && z > -22) continue;
          if (side > 0 && z < -133 && z > -178) continue;
          B.box(side * 14.6, 0.35, z - 4, 0.12, 0.35, 7.8, 'metal', { uv: 2 });
          B.box(side * 14.6, 0, z - 4, 0.15, 0.7, 0.15, 'metal', { col: false });
        }
      }

      B.ground(14, -22, 36, 12, 'concrete', 5, 0.008);
      B.box(28, 0, 10, 12, 3.4, 0.3, 'plaster');
      B.box(34, 0, 4, 0.3, 3.4, 12, 'plaster');
      B.box(28, 0, -2, 12, 3.4, 0.3, 'plaster');
      B.box(22, 0, 7.5, 0.3, 3.4, 5, 'plaster');
      B.box(22, 0, -0.25, 0.3, 3.4, 3.5, 'plaster');
      B.box(22, 2.6, 3.5, 0.3, 0.8, 3, 'plaster');
      B.box(28, 3.4, 4, 12.6, 0.3, 12.6, 'concrete');
      B.ground(22, -2, 34, 10, 'tile', 3, 0.02);
      B.box(27, 0, 0.4, 5, 1.0, 0.8, 'wood');
      B.box(33.3, 0, 4, 0.8, 2.0, 7, 'metal');
      B.box(25, 0, 9.2, 4, 2.0, 0.8, 'metal');
      B.item('smg', 25.5, 1.02, 0.4, 0, { infinite: true });
      B.item('smg_silenced', 26.7, 1.02, 0.4, 0, { infinite: true });
      B.item('pump', 27.9, 1.02, 0.4, 0, { infinite: true });
      B.item('chrome', 29.1, 1.02, 0.4, 0, { infinite: true });
      for (let i = 0; i < 4; i++) B.item('medkit', 33.2, 2.02, 1.4 + i * 0.6, Math.PI / 2);
      B.ammo(23.2, 6.5);
      scatter(B, R, 30.5, 9, 'melee');
      B.light(28, 3.1, 4, 0xe8f0ff, 9, 12, 1, true);
      B.text('GAS  FOOD', 21.84, 3.1, 3.5, -Math.PI / 2, 4, 0.8, '#e8e8e0', { drip: false, emissive: 0x606060 });
      B.box(21.5, 4.6, -10, 13, 0.4, 12, 'concrete');
      for (const [x, z] of [[16, -15], [27, -15], [16, -5], [27, -5]]) B.box(x, 0, z, 0.4, 4.6, 0.4, 'concrete');
      for (const z of [-12.5, -7.5]) {
        B.box(21.5, 0, z, 0.7, 1.6, 1.1, 'metal');
        B.box(21.5, 1.0, z - 0.56, 0.4, 0.3, 0.02, 'dark', { col: false });
      }
      B.light(18.5, 4.2, -10, 0xe8f0ff, 14, 16, 0, true);
      B.light(25, 4.2, -10, 0xe8f0ff, 14, 16, 1, true);
      B.prop('car', 18.4, -12, 0, 0x8a2a2a, false);
      B.explosive('propane', 24.5, -2.8);
      B.explosive('propane', 25.2, -2.9);
      B.explosive('gascan', 21.8, -14.2);
      B.prop('sign', 18, -21, Math.PI, 'EVAC NORTH', '#f0f0e8', '#1a5a2a');

      const lanes = [-8.5, -3.5, 3.5, 8.5];
      for (let z = 4; z > -140; z -= 6.5) {
        for (const lx of lanes) {
          if (R() < 0.55) {
            const rot = (lx < 0 ? Math.PI : 0) + (R() - 0.5) * 0.5;
            const pick = R();
            if (pick < 0.05) B.prop('police', lx, z, rot);
            else if (pick < 0.08) B.prop('van', lx, z, rot);
            else car(B, R, lx + (R() - 0.5) * 0.8, z + (R() - 0.5) * 2, rot, 0.3);
          }
        }
        z -= R() * 2;
      }
      B.prop('bus', -5.5, -60, Math.PI + 0.25, 0xe8e8e8);
      B.prop('semi', 6, -92, 0.55);
      B.prop('van', 9, -32, 0.2, 0xe8e8e8, 0xb01818, true);
      for (let i = 0; i < 6; i++) B.item(R() < 0.5 ? 'pills' : ITEM_POOLS.throw[Math.floor(R() * 3)], R() < 0.5 ? -1.6 : 1.6, 0.02, -20 - i * 18, 0);

      B.box(4, 6.5, -110, 72, 1.0, 12, 'concrete', { uv: 4 });
      B.box(4, 7.5, -104.2, 72, 1.0, 0.3, 'concrete');
      B.box(4, 7.5, -115.8, 72, 1.0, 0.3, 'concrete');
      for (const x of [-16, 16, 30]) B.box(x, 0, -110, 1.4, 6.5, 1.4, 'concrete');
      B.box(0, 0, -110, 1.0, 6.5, 1.4, 'concrete');
      B.text('EVAC NORTH 2 MI', 16.72, 3, -110, Math.PI / 2, 4, 1);
      B.prop('tent', 22, -106, 0);
      B.prop('tent', 22, -116, 0.1);
      B.prop('barrel', 19, -110, 0, true);
      B.prop('sandbags', 27, -104, Math.PI / 2, 6);
      B.table(24.5, -111, Math.PI / 2, ['rifle', 'auto', 'hunting']);
      B.ammo(18, -114);
      B.item('medkit', 19, 0.02, -106, 0);
      B.item('medkit', 19.6, 0.02, -106.4, 0);
      scatter(B, R, 26, -114, 'throw');
      if (R() < 0.5) B.item('defib', 26.5, 0.02, -108.5, 0);
      B.explosive('propane', 20.5, -103.5);

      B.prop('semi', -4, -150, 1.35);
      B.prop('semi', 7, -156, 1.75);
      B.prop('bus', -9, -162, 0.3, 0x2a5a8a);
      car(B, R, 11, -147, 1.1, 0.8);
      car(B, R, -11.5, -146, 2.2, 0.8);
      car(B, R, 3, -144, 0.6, 1);
      B.fire(3, 1.0, -144, 0.8);
      B.invisible(-32, -153, -14, -149, 8);
      B.invisible(-14.6, -159, 14.6, -157.5, 8);
      car(B, R, -13.2, -152, 0.15, 1);
      B.trees(-32, -175, -16, -130, 26, ['pine', 'dead'], 1.0, 1.5);
      B.rocks(-30, -175, -16, -130, 6);
      B.ground(14, -178, 38, -132, 'dirt', 4, 0.01);
      B.prop('container', 20, -140, 0.1, 0x8a2a1a);
      B.prop('container', 32, -146, Math.PI / 2, 0x2a4a6a);
      B.prop('container', 22, -158, 0, 0x4a6a2a);
      B.prop('container', 34, -166, 0.3, 0x8a6a1a);
      for (let i = 0; i < 4; i++) B.add(G.cyl(0.9, 0.9, 2.4, 12, true), mat(0x8a8780, { map: 'concrete', side: 'double' }), 28, 0.9, -152 - i * 2.6, 0, 0, Math.PI / 2);
      B.box(28, 0, -155.9, 2.4, 1.8, 10.4, 'concrete', { mesh: false });
      B.prop('crates', 16.5, -168, 0.4);
      B.prop('sawhorse', 26, -172, 0.1);
      B.prop('tires', 31, -156, 0);
      B.box(37, 0, -155, 2, 6, 45, 'concrete');
      B.lamp(26, -150, Math.PI / 2, true);
      B.item('pills', 20.5, 0.02, -149, 0);
      scatter(B, R, 33, -159, 'tier2', 0.02);
      B.explosive('gascan', 24, -165);
      B.explosive('propane', 30, -142);

      for (let z = -180; z > -196; z -= 7) for (const lx of lanes) if (R() < 0.3) car(B, R, lx, z, (lx < 0 ? Math.PI : 0) + (R() - 0.5) * 0.6, 0.6);
      B.prop('van', -6, -190, 2.8, 0x4a5434, 0x3a4228, false);
      B.ground(-20, -240, 24, -196, 'concrete', 6, 0.006);
      for (const [x0, x1] of [[-20, -3.2], [3.2, 24]]) for (let x = x0 + 1.5; x < x1; x += 3.1) B.prop('barrier', x, -200, Math.PI / 2, 3);
      B.prop('sandbags', -6, -203, 0, 4);
      B.prop('sandbags', 6, -203, 0, 4);
      for (const x of [-12, 12]) {
        for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) B.box(x + dx, 0, -206 + dz, 0.25, 4, 0.25, 'metal');
        B.box(x, 4, -206, 3.2, 0.25, 3.2, 'wood');
        B.box(x, 4.25, -207.5, 3.2, 1.0, 0.1, 'wood');
        B.light(x, 4.8, -206, 0xe8f0ff, 22, 24, 0, true);
      }
      B.prop('container', -17, -214, 0, 0x4a5a3a);
      B.prop('container', -17, -226, 0, 0x4a5a3a);
      B.prop('container', 20, -228, 0, 0x5a5a4a);
      B.prop('tent', -8, -230, Math.PI / 2);
      B.prop('tent', 12, -226, 0);
      B.prop('radio', 9, -212, -Math.PI / 2);
      B.table(-8, -212, 0, ['ak', 'desert', 'combat', 'sniper']);
      B.prop('table', 14, -216, Math.PI / 2, 2.0, 0.8);
      for (let i = 0; i < 4; i++) B.item('medkit', 14, 0.88, -216.75 + i * 0.5, Math.PI / 2);
      B.ammo(-12, -219);
      B.ammo(16, -210);
      B.prop('crate', 4, -229, 0);
      scatter(B, R, 4, -229, 'special', 1.02);
      B.item('pipebomb', -4, 0.02, -228, 0);
      B.item('molotov', 6, 0.02, -207, 0);
      B.explosive('propane', -6.5, -216);
      B.explosive('propane', 6.5, -226);
      B.explosive('gascan', -3, -208);
      B.explosive('gascan', 18, -220);
      for (const [x, z] of [[-18, -202], [22, -202], [-18, -236], [22, -236]]) lights(B, x, 8.6, z);
      B.prop('barrel', 10, -240, 0, true);
      B.trees(-32, 16, -16, -128, 40, ['pine', 'dead', 'leafy'], 1.0, 1.6);
      B.trees(16, -24, 40, -98, 22, ['pine', 'dead'], 1.0, 1.5);
      B.trees(-32, -195, -21, -285, 22, ['pine', 'dead']);
      B.trees(26, -240, 40, -285, 14, ['pine', 'dead']);
      B.bounds(-32, -285, 40, 16);
    },
  },
};

export const MAP_IDS = Object.keys(MAPS);
