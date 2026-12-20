'use strict';

// CD-06 只读复核：app 级端到端探针（mock tt / canvas / rAF，驱动真实 core/app.js）
// 验证三武器切换、__RG.weapon 快照、三选一暂停与探针同步回归

const ROOT = process.env.RG_ROOT || '/tmp/rg-cd06/roguelike';

const handlers = {};
const drawCalls = { count: 0 };
const ctx = new Proxy({}, {
  get: function (t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return function () { return { width: 10 }; };
    const fn = function () { drawCalls.count += 1; };
    t[k] = fn;
    return fn;
  },
  set: function (t, k, v) { t[k] = v; return true; }
});
const canvas = { width: 1080, height: 2340, getContext: function () { return ctx; } };
const raf = [];
globalThis.requestAnimationFrame = function (cb) { raf.push(cb); return raf.length; };
globalThis.tt = {
  getSystemInfoSync: function () { return { windowWidth: 1080, windowHeight: 2340 }; },
  createCanvas: function () { return canvas; },
  onShow: function (h) { handlers.show = h; },
  onHide: function (h) { handlers.hide = h; },
  onTouchStart: function (h) { handlers.touchstart = h; },
  onTouchMove: function (h) { handlers.touchmove = h; },
  onTouchEnd: function (h) { handlers.touchend = h; },
  onTouchCancel: function (h) { handlers.touchcancel = h; },
  onKeyDown: function (h) { handlers.keydown = h; },
  onKeyUp: function (h) { handlers.keyup = h; }
};

const tuning = require(ROOT + '/core/tuning');
const tables = require(ROOT + '/core/tables');
const probe = require(ROOT + '/core/probe').state;
const createApp = require(ROOT + '/core/app').createApp;

const out = [];
function rec(id, name, pass, evidence) { out.push({ id: id, name: name, pass: !!pass, evidence: evidence }); }

const errors = [];
process.on('uncaughtException', function (e) { errors.push(String(e && e.stack || e)); });

let now = 0; let frameCount = 0;
function frame() {
  const cb = raf.shift();
  if (!cb) throw new Error('rAF queue empty');
  now += 1000 / 60; frameCount += 1; cb(now);
}
function frames(n) { for (let i = 0; i < n; i++) frame(); }
function key(k) { handlers.keydown({ key: k }); }
function deg(rad) { return rad * 180 / Math.PI; }
const held = {};
function press(k) { if (!held[k]) { held[k] = 1; handlers.keydown({ key: k }); } }
function release(k) { if (held[k]) { delete held[k]; handlers.keyup({ key: k }); } }
function releaseAll() { Object.keys(held).forEach(release); }
function steerTo(tx, ty) {
  const px = probe.player.x; const py = probe.player.y;
  const dx = tx - px; const dy = ty - py;
  if (dx > 6) { press('d'); release('a'); } else if (dx < -6) { press('a'); release('d'); } else { release('d'); release('a'); }
  if (dy > 6) { press('s'); release('w'); } else if (dy < -6) { press('w'); release('s'); } else { release('s'); release('w'); }
}
function toClient(lx, ly) { return { clientX: lx * 1.5, clientY: ly * 1.5 + 210 }; }
function tapLogical(lx, ly, id) {
  const p = toClient(lx, ly);
  handlers.touchstart({ changedTouches: [{ clientX: p.clientX, clientY: p.clientY, identifier: id || 1 }], touches: [] });
}
function weaponSnapshot() {
  const w = probe.weapon;
  return { id: w.id, name: w.name, mode: w.mode, level: w.level, damage: w.damage,
    interval: w.interval, count: w.count, range: w.range, pierce: w.pierce, radius: w.radius,
    levels: JSON.parse(JSON.stringify(w.levels)) };
}

// ================= 阶段 1：真实数值，三武器切换 =================
(function phaseSwitch() {
  const app = createApp();
  app.start();
  frames(1);

  const boot = weaponSnapshot();
  rec('A01', '启动：__RG.weapon 为脉冲步枪 Lv1（12 / 0.8s / 1 发 / 520），三把武器等级均为 1',
    boot.id === 'pulse' && boot.level === 1 && boot.damage === 12 && boot.interval === 0.8 &&
    boot.count === 1 && boot.range === 520 && boot.levels.pulse === 1 &&
    boot.levels.scatter === 1 && boot.levels.arc === 1,
    { weapon: boot, entities: { enemies: probe.entities.enemies.length, bullets: probe.entities.bullets.length } });

  // 切散射
  frames(2);
  const firedBeforeScatter = probe.combat.bulletsFired;
  key('2');
  frames(1);
  let scatter = weaponSnapshot();
  const allAngles = probe.entities.bullets.map(function (b) {
    return +deg(Math.atan2(b.dirY, b.dirX)).toFixed(2);
  });
  const tri = allAngles.slice(Math.max(0, allAngles.length - 3)).sort(function (a, b) { return a - b; });
  const deltaFired = probe.combat.bulletsFired - firedBeforeScatter;
  rec('A02', '按 2 切散射：__RG.weapon 7 / 1.1s / 3 发 / 300，单次开火 3 发、扇形 30°',
    scatter.id === 'scatter' && scatter.damage === 7 && scatter.interval === 1.1 &&
    scatter.count === 3 && scatter.range === 300 && deltaFired === 3 &&
    tri.length === 3 && Math.abs(tri[1] - tri[0] - 15) < 0.5 && Math.abs(tri[2] - tri[1] - 15) < 0.5,
    { weapon: scatter, allBulletAngles: allAngles, scatterAngles: tri, bulletsFiredDelta: deltaFired,
      bulletsInProbe: probe.entities.bullets.length });

  // 切电弧
  frames(3);
  const damageBeforeArc = probe.combat.damageDealt;
  const firedBeforeArc = probe.combat.bulletsFired;
  key('3');
  frames(1);
  const arcStart = weaponSnapshot();
  let sawZeroBullets = false;
  for (let i = 0; i < 240; i++) {
    frame();
    if (probe.combat.bullets === 0) sawZeroBullets = true;
    if (probe.combat.damageDealt > damageBeforeArc) break;
  }
  frames(60);
  const arcEnd = weaponSnapshot();
  if (probe.combat.bullets === 0) sawZeroBullets = true;
  const arcDamageDelta = probe.combat.damageDealt - damageBeforeArc;
  const arcFiredDelta = probe.combat.bulletsFired - firedBeforeArc;
  rec('A03', '按 3 切电弧：mode=orbit、半径 90、count 0；不消耗子弹，周期对半径内结算',
    arcStart.id === 'arc' && arcStart.mode === 'orbit' && arcStart.radius === 90 &&
    arcStart.count === 0 && arcStart.damage === 7 && arcStart.interval === 0.5 &&
    arcFiredDelta === 0 && arcDamageDelta > 0 && sawZeroBullets,
    { weapon: arcStart, endWeapon: arcEnd, damageDelta: arcDamageDelta,
      bulletsFiredDelta: arcFiredDelta, sawZeroBullets: sawZeroBullets,
      lastDamage: probe.combat.lastDamage,
      weaponRangeProbe: probe.combat.weaponRange, bulletRangeProbe: probe.combat.bulletRange });

  // 切回脉冲
  key('1');
  frames(1);
  const back = weaponSnapshot();
  rec('A04', '按 1 切回脉冲，等级与派生值保持（切换不重置）', back.id === 'pulse' &&
    back.level === 1 && back.damage === 12 && back.range === 520,
    { weapon: back });

  // 长时间运行 + 实体快照一致性
  for (let i = 0; i < 240; i++) frame();
  const ent = {
    enemies: probe.entities.enemies.length, aliveEnemies: probe.combat.aliveEnemies,
    bullets: probe.entities.bullets.length, bulletCount: probe.combat.bullets,
    gems: probe.entities.gems.length, gemCount: probe.exp.gems,
    numbers: probe.entities.damageNumbers.length, numberCount: probe.combat.damageNumbers
  };
  rec('A05', '__RG.entities 与运行时实体数量一致（ui 可直接只读渲染），长跑无异常',
    ent.enemies === ent.aliveEnemies && ent.bullets === ent.bulletCount &&
    ent.gems === ent.gemCount && ent.numbers === ent.numberCount && errors.length === 0,
    { entities: ent, errors: errors, frames: frameCount,
      poolActive: { enemies: probe.pools.enemies.active, bullets: probe.pools.bullets.active },
      grid: { inserted: probe.grid.inserted, queries: probe.grid.queries } });

  const required = ['id', 'name', 'mode', 'level', 'damage', 'interval', 'count', 'range', 'pierce', 'radius'];
  const missing = required.filter(function (k) { return probe.weapon[k] === undefined; });
  const present = {};
  required.forEach(function (k) { present[k] = typeof probe.weapon[k]; });
  rec('A06', '__RG.weapon 字段足够 ui 只读渲染 HUD/光晕；缺 spreadDeg、maxLevel、冷却进度',
    missing.length === 0 && typeof probe.weapon.levels === 'object' &&
    Object.keys(probe.weapon.levels).length === 3,
    { types: present, levels: JSON.parse(JSON.stringify(probe.weapon.levels)),
      missingForUi: ['spreadDeg（散射扇形预览）', 'maxLevel（Lv x/5）', 'fireTimer/cooldown（冷却环）'] });
})();

// ================= 阶段 2：加速触发，验证暂停与探针同步回归 =================
(function phaseUpgrade() {
  raf.length = 0;
  Object.keys(handlers).forEach(function (k) { delete handlers[k]; });
  Object.keys(held).forEach(function (k) { delete held[k]; });
  now = 0; frameCount = 0;

  // 只加速触发：首级 1 经验、不递增、普通怪 5 经验（曲线公式本身在 D/R 探针用真实值验证）
  tables.rules.levelCurve.base = 1;
  tables.rules.levelCurve.step = 0;
  tables.enemy('crawler').exp = 5;
  tuning.spawn.interval = 0.6;

  const app = createApp();
  app.start();
  frames(1);
  let panelFrame = -1;
  for (let i = 0; i < 3000; i++) {
    if (probe.upgrade.active) { panelFrame = i; break; }
    if (probe.exp.nearestX !== null) steerTo(probe.exp.nearestX, probe.exp.nearestY);
    else releaseAll();
    frame();
  }
  releaseAll();
  rec('A07', '加速触发三选一：面板开启且 cardCenters 3 个', panelFrame > 0 &&
    probe.upgrade.active === true && probe.upgrade.cardCenters.length === 3,
    { panelFrame: panelFrame, offered: probe.upgrade.offered.slice(), level: probe.upgrade.level,
      cardCenters: JSON.parse(JSON.stringify(probe.upgrade.cardCenters)) });

  const tick0 = probe.tick;
  const weapon0 = probe.weapon.id;
  key('2'); // 面板内切武器应被拦截
  frames(10);
  rec('A08', '三选一期间键盘切武器被拦截（按 2 无效），世界冻结', probe.weapon.id === weapon0 &&
    probe.tick === tick0, { weaponBefore: weapon0, weaponAfter: probe.weapon.id, tickFrozen: probe.tick === tick0 });

  // 逐面点第 1 张卡，验证 choose 后立即同步（CD-04-01 回归）
  const levels = [];
  let taps = 0;
  for (let i = 0; i < 8; i++) {
    const before = probe.upgrade.level;
    const center = probe.upgrade.cardCenters[0] || [360, 540];
    tapLogical(center[0], center[1], 30 + i);
    taps += 1;
    const afterTapLevel = probe.upgrade.level;
    frames(1);
    levels.push({ tap: taps, before: before, afterTap: afterTapLevel, afterFrame: probe.upgrade.level,
      active: probe.upgrade.active });
    if (!probe.upgrade.active) break;
  }
  const chainOk = levels.length >= 2 && levels[0].afterTap === levels[0].before + 1;
  rec('A09', '选卡后 __RG 立即同步（连锁面板每点一次等级 +1，不再滞后）', chainOk,
    { taps: taps, levels: levels, finalLevel: probe.upgrade.level });
  rec('A10', '整轮仿真无未捕获异常', errors.length === 0,
    { errors: errors, frames: frameCount, drawCalls: drawCalls.count });
})();

console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
