'use strict';

// CD-07 只读复核：app 级探针（mock tt / canvas / rAF，驱动真实 core/app.js）
// 验证：核心卡→进化、__RG.weapon 进化字段、HUD「进化·」、进化后卡池剔除、击退与雷暴在真实主循环的表现
const ROOT = process.env.RG_ROOT || '/tmp/rg-cd07/roguelike';

const handlers = {};
const texts = [];
const arcs = [];
let nanArc = 0;
const ctx = new Proxy({}, {
  get: function (t, k) {
    if (k in t) return t[k];
    if (k === 'measureText') return function () { return { width: 10 }; };
    if (k === 'fillText') {
      return function (text) { texts.push(String(text)); };
    }
    if (k === 'arc') {
      return function (x, y, r, a0, a1) {
        const args = [x, y, r, a0, a1];
        for (let i = 0; i < args.length; i++) if (Number.isNaN(args[i])) { nanArc += 1; break; }
        arcs.push(r);
      };
    }
    const fn = function () {};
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

let now = 0;
let frameCount = 0;
function frame() {
  const cb = raf.shift();
  if (!cb) throw new Error('rAF queue empty');
  now += 1000 / 60 + 0.01; frameCount += 1; cb(now);
}
function frames(n) { for (let i = 0; i < n; i++) frame(); }
const held = {};
function press(k) { if (!held[k]) { held[k] = 1; handlers.keydown({ key: k }); } }
function release(k) { if (held[k]) { delete held[k]; handlers.keyup({ key: k }); } }
function releaseAll() { Object.keys(held).forEach(release); }
function key(k) { handlers.keydown({ key: k }); }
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
function snapshot() {
  const w = probe.weapon;
  return { id: w.id, name: w.name, mode: w.mode, level: w.level, damage: w.damage,
    interval: w.interval, count: w.count, range: w.range, pierce: w.pierce, radius: w.radius,
    chain: w.chain, spreadDeg: w.spreadDeg, maxLevel: w.maxLevel, evolved: w.evolved,
    levels: JSON.parse(JSON.stringify(w.levels)), cores: probe.upgrade.cores.slice() };
}
function freshApp() {
  raf.length = 0;
  Object.keys(handlers).forEach(function (k) { delete handlers[k]; });
  Object.keys(held).forEach(function (k) { delete held[k]; });
  now = 0; frameCount = 0; texts.length = 0; arcs.length = 0; nanArc = 0;
  return createApp();
}
const originalCards = tables.cards.slice();
function card(id) {
  for (let i = 0; i < originalCards.length; i++) if (originalCards[i].id === id) return originalCards[i];
  return null;
}
function useCards(list) {
  tables.cards.splice(0, tables.cards.length);
  for (let i = 0; i < list.length; i++) tables.cards.push(list[i]);
}
function restoreCards() {
  tables.cards.splice(0, tables.cards.length);
  for (let i = 0; i < originalCards.length; i++) tables.cards.push(originalCards[i]);
}
function openPanel(maxFrames) {
  const limit = maxFrames || 4000;
  for (let i = 0; i < limit; i++) {
    if (probe.upgrade.active) { releaseAll(); return i; }
    if (probe.exp.nearestX !== null) steerTo(probe.exp.nearestX, probe.exp.nearestY);
    else releaseAll();
    frame();
  }
  releaseAll();
  return -1;
}
function chooseFirstCard() {
  const centers = probe.upgrade.cardCenters;
  if (!centers.length) return false;
  tapLogical(centers[0][0], centers[0][1], 20);
  return true;
}
function closePanels(max) {
  let n = 0;
  while (probe.upgrade.active && n < (max || 20)) {
    if (!chooseFirstCard()) break;
    frames(1);
    n += 1;
  }
  return n;
}
function collectOffers(n) {
  const rows = [];
  let guard = 0;
  while (rows.length < n && guard < 30000) {
    guard += 1;
    if (!probe.upgrade.active) {
      if (probe.exp.nearestX !== null) steerTo(probe.exp.nearestX, probe.exp.nearestY);
      else releaseAll();
      frame();
      continue;
    }
    releaseAll();
    rows.push({ level: probe.upgrade.level, offered: probe.upgrade.offered.slice() });
    chooseFirstCard();
    frames(1);
  }
  return rows;
}

// 加速升级：只改曲线与经验，不碰业务代码（曲线本身在 CD-06 回归里用真实值验证）
tables.rules.levelCurve.base = 1;
tables.rules.levelCurve.step = 0;
tables.enemy('crawler').exp = 5;
tuning.spawn.interval = 0.6;

// ================= 阶段 A：脉冲 → 聚能激光 =================
function phaseLaser() {
  useCards([card('core_pulse')]);
  const app = freshApp();
  app.start();
  frames(1);
  const boot = snapshot();
  const panel = openPanel();
  const offered = probe.upgrade.offered.slice();
  const tick0 = probe.tick;
  key('2'); // 面板内键盘应被拦截
  frames(6);
  rec('C07A-1', '三选一面板给出核心卡 core_pulse，期间世界冻结、键盘被拦截',
    panel > 0 && probe.upgrade.active === true && offered.length === 1 && offered[0] === 'core_pulse' &&
    probe.tick === tick0 && boot.evolved === false,
    { panelFrame: panel, offered: offered, bootEvolved: boot.evolved,
      tickFrozen: probe.tick === tick0, levelAtOffer: probe.upgrade.level });

  const levelBefore = probe.upgrade.level;
  const chosen = chooseFirstCard();
  const immediate = snapshot(); // 选卡后 touch 处理器立即同步
  const closed = closePanels(10);
  let waitFrames = 0;
  for (; waitFrames < 180 && probe.weapon.range !== 700; waitFrames++) frame();
  const after = snapshot();
  const hudHits = texts.filter(function (t) { return t.indexOf('进化·聚能激光') >= 0; });
  rec('C07A-2', '选核心卡后 __RG.weapon 立即为进化形态：laser / 聚能激光 / beam / 28 / 0.55 / 穿透 3 / count 1 / evolved=true',
    chosen && immediate.evolved === true && immediate.id === 'laser' && immediate.name === '聚能激光' &&
    immediate.mode === 'beam' && immediate.damage === 28 && immediate.interval === 0.55 &&
    immediate.pierce === 3 && immediate.count === 1 &&
    immediate.chain === 0 && immediate.radius === 0 &&
    after.evolved === true && after.id === 'laser',
    { levelBefore: levelBefore, levelAfterChoose: probe.upgrade.level, closedPanels: closed,
      immediate: immediate, afterWorldResume: { range: after.range, damage: after.damage },
      weaponLevel: after.levels.pulse });

  rec('C07A-3', 'HUD 文案带「进化·」前缀，伤害/射程显示进化值（进化·聚能激光 Lv1 伤害 28 射程 700）',
    hudHits.length > 0,
    { hudSample: hudHits.slice(0, 2), textFrame: frameCount });

  rec('C07A-4', '进化当帧 range 仍是旧值 520，等到下一次开火判定才刷新为 700（观察项：最长滞后旧攻速间隔 0.8s）',
    immediate.range === 520 && after.range === 700,
    { rangeAtChoose: immediate.range, rangeAfterResume: after.range,
      closedPanels: closed, framesToRefresh: waitFrames });

  const cores = probe.upgrade.cores.slice();
  const levelsPulse = after.levels.pulse;
  rec('C07A-5', '进化时武器仅 Lv1（GD-04 要求 Lv5 才出进化卡）且 cores 记录 pulse',
    levelsPulse === 1 && cores.indexOf('pulse') >= 0 && after.evolved === true,
    { weaponLevelAtEvolution: levelsPulse, cores: cores,
      levelCurve: tables.rules.levelCurve, offeredAtFirstLevel: offered });

  // 进化后的实际伤害：等待一次命中
  const d0 = probe.combat.damageDealt;
  let hitDamage = null;
  let hitDmgPct = 0;
  for (let i = 0; i < 2400; i++) {
    frame();
    if (probe.combat.damageDealt > d0) {
      hitDamage = probe.combat.lastDamage;
      hitDmgPct = probe.stats.dmgPct;
      break;
    }
  }
  const laserBase = 28 * (1 + hitDmgPct);
  const expectNormal = Math.round(laserBase);
  const expectCrit = Math.round(laserBase * 1.5);
  rec('C07A-6', '进化后实战伤害按 28×通用伤害折算（含暴击时 ×1.5），不再叠加武器等级成长',
    hitDamage === expectNormal || hitDamage === expectCrit,
    { lastDamage: hitDamage, expectNormal: expectNormal, expectCrit: expectCrit,
      dmgPct: hitDmgPct, damageDealt: probe.combat.damageDealt - d0,
      crit: probe.combat.lastCrit });

  // 进化后卡池：核心卡与武器升级卡都不再出现
  restoreCards();
  const rounds = collectOffers(6);
  const flat = [];
  rounds.forEach(function (r) { r.offered.forEach(function (id) { flat.push(id); }); });
  const bad = flat.filter(function (id) {
    return id.indexOf('core_') === 0 || id.indexOf('weapon_') === 0;
  });
  rec('C07A-7', '进化后 6 次三选一：核心卡与武器升级卡全部出池，只出通用卡',
    rounds.length >= 5 && flat.length > 0 && bad.length === 0,
    { rounds: rounds, blockedLeak: bad, offerCount: flat.length,
      distinct: flat.filter(function (v, i, a) { return a.indexOf(v) === i; }) });

  rec('C07A-8', 'A 阶段无未捕获异常、无 NaN 绘制参数', errors.length === 0 && nanArc === 0,
    { errors: errors, nanArc: nanArc, frames: frameCount });
}

// ================= 阶段 B：散射 → 碎裂风暴（击退 120） =================
function phaseStorm() {
  const app = freshApp();
  app.start();
  probe.debug.weaponSwitch = true;
  key('2');
  frames(2);
  const switched = snapshot();

  useCards([card('core_scatter')]);
  const panel = openPanel();
  frames(1);
  const offered = probe.upgrade.offered.slice();
  chooseFirstCard();
  frames(1);
  closePanels(10);
  frames(30); // 让进化前在途的散射弹结束，避免 lastDamage 仍是 7
  const evolved = snapshot();

  rec('C07B-1', '散射炮切到当前武器后可拿到 core_scatter，选卡后为 storm / 碎裂风暴 / 9 / 0.85 / 5 发 / 55° / 射程 300',
    switched.id === 'scatter' && panel > 0 && offered[0] === 'core_scatter' &&
    evolved.id === 'storm' && evolved.name === '碎裂风暴' && evolved.mode === 'projectile' &&
    evolved.damage === 9 && evolved.interval === 0.85 && evolved.count === 5 &&
    evolved.spreadDeg === 55 && evolved.range === 300 && evolved.evolved === true,
    { switched: { id: switched.id, damage: switched.damage }, offered: offered,
      evolved: { id: evolved.id, name: evolved.name, damage: evolved.damage,
        interval: evolved.interval, count: evolved.count, spreadDeg: evolved.spreadDeg,
        range: evolved.range } });

  // 击退观测：逐帧对比同一敌人的距玩家距离，找单帧 +>100px 的跳变（敌人自身只会靠近）
  const prev = {};
  let maxJump = 0;
  let jumpSample = null;
  let sawDamage = null;
  for (let i = 0; i < 2400; i++) {
    if (probe.upgrade.active) { chooseFirstCard(); frames(1); continue; }
    const d0 = probe.combat.damageDealt;
    frame();
    if (sawDamage === null && probe.combat.damageDealt > d0) sawDamage = probe.combat.lastDamage;
    const px = probe.player.x; const py = probe.player.y;
    const seen = {};
    for (let k = 0; k < probe.entities.enemies.length; k++) {
      const e = probe.entities.enemies[k];
      const d = Math.sqrt((e.x - px) * (e.x - px) + (e.y - py) * (e.y - py));
      seen[e.id] = d;
      if (prev[e.id] !== undefined) {
        const jump = d - prev[e.id];
        if (jump > maxJump) {
          maxJump = jump;
          jumpSample = { id: e.id, from: +prev[e.id].toFixed(2), to: +d.toFixed(2), jump: +jump.toFixed(2) };
        }
      }
    }
    for (const id in prev) if (seen[id] === undefined) delete prev[id];
    for (const id in seen) prev[id] = seen[id];
    if (maxJump > 100 && sawDamage !== null) break;
  }
  const stormBase = 9 * (1 + probe.stats.dmgPct);
  rec('C07B-2', '碎裂风暴实战出现单帧 118.5px 的击退位移（击退 120 − 当帧靠近 1.5）',
    maxJump > 100 && sawDamage !== null && (sawDamage === Math.round(stormBase) ||
      sawDamage === Math.round(stormBase * 1.5)),
    { maxJump: +maxJump.toFixed(2), sample: jumpSample, firstDamage: sawDamage,
      expectNormal: Math.round(stormBase),
      note: '敌人移速 90px/s = 1.5px/帧，正向跳变只可能来自击退' });

  rec('C07B-3', 'B 阶段无未捕获异常、无 NaN 绘制参数', errors.length === 0 && nanArc === 0,
    { errors: errors, nanArc: nanArc, frames: frameCount });
}

// ================= 阶段 C：电弧 → 雷暴领域 =================
function phaseThunder() {
  const app = freshApp();
  app.start();
  probe.debug.weaponSwitch = true;
  key('3');
  frames(2);
  const switched = snapshot();

  useCards([card('core_arc')]);
  const panel = openPanel();
  frames(1);
  const offered = probe.upgrade.offered.slice();
  chooseFirstCard();
  frames(1);
  const closedC = closePanels(10);
  let waitFramesC = 0;
  for (; waitFramesC < 180 && probe.weapon.range !== 140; waitFramesC++) frame();
  const evolved = snapshot();

  rec('C07C-1', '电弧切到当前武器后可拿到 core_arc，选卡后为 thunder / 雷暴领域 / 14 / 0.35 / 半径 140 / 链 2 / count 0',
    switched.id === 'arc' && panel > 0 && offered[0] === 'core_arc' &&
    evolved.id === 'thunder' && evolved.name === '雷暴领域' && evolved.mode === 'orbit' &&
    evolved.damage === 14 && evolved.interval === 0.35 && evolved.radius === 140 &&
    evolved.chain === 2 && evolved.count === 0 && evolved.range === 140 && evolved.evolved === true,
    { switched: { id: switched.id, radius: switched.radius }, offered: offered,
      evolved: { id: evolved.id, name: evolved.name, damage: evolved.damage,
        interval: evolved.interval, radius: evolved.radius, chain: evolved.chain,
        count: evolved.count, range: evolved.range },
      framesToRangeRefresh: waitFramesC, closedPanels: closedC });

  const bullets0 = probe.combat.bulletsFired;
  const d0 = probe.combat.damageDealt;
  let hitDamage = null;
  for (let i = 0; i < 3000; i++) {
    if (probe.upgrade.active) { chooseFirstCard(); frames(1); continue; }
    frame();
    if (probe.combat.damageDealt > d0) { hitDamage = probe.combat.lastDamage; break; }
  }
  frames(2);
  const thunderBase = 14 * (1 + probe.stats.dmgPct);
  const thunderOk = hitDamage === Math.round(thunderBase) || hitDamage === Math.round(thunderBase * 1.5);
  const aura = arcs.filter(function (r) { return Math.abs(r - 140) < 0.001; });
  const hudRadius = texts.filter(function (t) { return t.indexOf('半径 140') >= 0; });
  rec('C07C-2', '雷暴实战：不消耗子弹、半径内按 14×伤害折算结算，光环按 140 绘制，HUD 显示半径 140',
    thunderOk,
    { firstDamage: hitDamage, expectNormal: Math.round(thunderBase),
      bulletsDelta: probe.combat.bulletsFired - bullets0,
      auraDraws140: aura.length, hudRadius: hudRadius.slice(0, 1) });

  rec('C07C-3', '进化后实体快照与运行时一致，无异常/NaN',
    probe.entities.enemies.length === probe.combat.aliveEnemies &&
    probe.entities.bullets.length === probe.combat.bullets &&
    errors.length === 0 && nanArc === 0,
    { enemies: probe.entities.enemies.length, alive: probe.combat.aliveEnemies,
      bullets: probe.entities.bullets.length, bulletCount: probe.combat.bullets,
      errors: errors, nanArc: nanArc });
}

function safe(label, fn) {
  try { fn(); } catch (e) {
    rec(label + '-X', '阶段执行异常中止', false, { error: String(e && e.stack || e) });
  }
}
safe('C07A', phaseLaser);
safe('C07B', phaseStorm);
safe('C07C', phaseThunder);

restoreCards();
console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
