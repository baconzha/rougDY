'use strict';

// CD-04 只读复核：app 级端到端探针（mock tt / canvas / rAF，驱动真实 app.js 装配）
// 只做仿真，不修改仓库文件

const ROOT = process.env.RG_ROOT || '/tmp/rg-cd04/roguelike';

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
  now += 1000 / 60;
  frameCount += 1;
  cb(now);
}
function frames(n) { for (let i = 0; i < n; i++) frame(); }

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
const VIEW = { scale: 1.5, offsetX: 0, offsetY: 210 };
function toClient(lx, ly) { return { clientX: lx * VIEW.scale + VIEW.offsetX, clientY: ly * VIEW.scale + VIEW.offsetY }; }
function tapLogical(lx, ly, id) {
  const p = toClient(lx, ly);
  handlers.touchstart({
    changedTouches: [{ clientX: p.clientX, clientY: p.clientY, identifier: id === undefined ? 1 : id }],
    touches: []
  });
}

// ================= 阶段 1：真实数值，测量首次升级时间 =================
(function phaseReal() {
  raf.length = 0;
  Object.keys(handlers).forEach(function (k) { delete handlers[k]; });
  now = 0; frameCount = 0;
  const app = createApp();
  app.start();
  frames(1);

  const boot = {
    scene: probe.scene,
    playerPos: [probe.player.x, probe.player.y],
    expToNext: probe.upgrade.expToNext,
    level: probe.upgrade.level,
    active: probe.upgrade.active,
    cardCenters: probe.upgrade.cardCenters.length,
    nearestGem: [probe.exp.nearestX, probe.exp.nearestY],
    drawCalls: drawCalls.count
  };
  rec('E01', '真实数值启动：Lv1 / 8 经验 / 未弹窗 / cardCenters 为空 / 无宝石', boot.scene === 'combat' &&
    boot.expToNext === 8 && boot.level === 1 && boot.active === false && boot.cardCenters === 0 &&
    boot.nearestGem[0] === null && boot.drawCalls > 0, boot);

  let framesToFirstGem = -1;
  let framesToFirstLevel = -1;
  let firstUpgradeAt = null;
  let maxGems = 0;
  const limit = 9000; // 150s 模拟
  for (let i = 0; i < limit; i++) {
    if (probe.upgrade.active) { framesToFirstLevel = i; firstUpgradeAt = probe.upgrade.firstUpgradeAt; break; }
    if (probe.exp.gems > 0 && probe.exp.nearestX !== null) steerTo(probe.exp.nearestX, probe.exp.nearestY);
    else releaseAll();
    frame();
    if (framesToFirstGem < 0 && probe.exp.gems > 0) framesToFirstGem = i;
    if (probe.exp.gems > maxGems) maxGems = probe.exp.gems;
  }
  releaseAll();
  rec('E02', '真实数值下自动战斗击杀→掉宝石→按探针 nearest 坐标寻路拾取→首次升级弹窗',
    framesToFirstLevel > 0 && probe.upgrade.active === true && probe.upgrade.offered.length === 3,
    { framesToFirstGem: framesToFirstGem, framesToFirstLevel: framesToFirstLevel,
      secondsToFirstUpgrade: +(framesToFirstLevel / 60).toFixed(2),
      firstUpgradeAt: firstUpgradeAt, level: probe.upgrade.level,
      exp: probe.upgrade.exp, expToNext: probe.upgrade.expToNext,
      totalExp: probe.upgrade.totalExp, collected: probe.exp.collected, maxGemsAlive: maxGems,
      offered: probe.upgrade.offered, rarities: probe.upgrade.offeredRarities,
      sceneCardCenters: probe.upgrade.cardCenters.length });
})();

// ================= 阶段 2：加速触发，验证暂停/触摸路由/探针同步 =================
(function phasePatched() {
  raf.length = 0;
  Object.keys(handlers).forEach(function (k) { delete handlers[k]; });
  Object.keys(held).forEach(function (k) { delete held[k]; });
  now = 0; frameCount = 0;

  // 只加速触发面板：首级 1 经验、每级不递增、单宝石 5 经验（曲线本身在单元探针用真实值验证）
  tuning.exp.baseNeed = 1;
  tuning.exp.needPerLevel = 0;
  tuning.exp.gemValue = 5;
  tuning.spawn.interval = 0.6;

  const app = createApp();
  app.start();
  frames(1);

  // 走到宝石处直到弹窗
  let readyFrame = -1;
  for (let i = 0; i < 3000; i++) {
    if (probe.upgrade.active) { readyFrame = i; break; }
    if (probe.exp.nearestX !== null) steerTo(probe.exp.nearestX, probe.exp.nearestY);
    else releaseAll();
    frame();
  }
  releaseAll();
  rec('E03', '加速触发：一次拾取即弹三选一，offered 3 张且 cardCenters 3 个',
    readyFrame > 0 && probe.upgrade.offered.length === 3 && probe.upgrade.cardCenters.length === 3,
    { framesToPanel: readyFrame, offered: probe.upgrade.offered, rarities: probe.upgrade.offeredRarities,
      cardCenters: probe.upgrade.cardCenters, level: probe.upgrade.level, exp: probe.upgrade.exp });

  const before = {
    tick: probe.tick, kills: probe.combat.kills, gems: probe.exp.gems, collected: probe.exp.collected,
    player: [probe.player.x, probe.player.y], hp: probe.player.hp, enemies: probe.combat.aliveEnemies,
    joystick: probe.input.joystickActive, dashCd: probe.player.dashCd
  };
  const drawsBefore = drawCalls.count;
  frames(30);
  const after = {
    tick: probe.tick, kills: probe.combat.kills, gems: probe.exp.gems, collected: probe.exp.collected,
    player: [probe.player.x, probe.player.y], hp: probe.player.hp, enemies: probe.combat.aliveEnemies,
    joystick: probe.input.joystickActive, dashCd: probe.player.dashCd
  };
  rec('E04', '三选一期间 30 帧：tick / 击杀 / 宝石 / 玩家坐标 / 敌人全冻结，渲染仍在跑', readyFrame > 0 &&
    before.tick === after.tick && before.kills === after.kills && before.gems === after.gems &&
    before.collected === after.collected && before.player[0] === after.player[0] &&
    before.player[1] === after.player[1] && before.hp === after.hp &&
    drawCalls.count > drawsBefore,
    { before: before, after: after, drawCallsDuringPanel: drawCalls.count - drawsBefore });

  // 面板内：空白处点击、摇杆区、冲刺键都不应生效
  tapLogical(360, 200, 11); // 面板外的空白
  tapLogical(120, 1150, 12); // 卡牌区下方空白（原摇杆区）
  handlers.touchmove({ changedTouches: [{ clientX: 450, clientY: 1350, identifier: 12 }], touches: [] });
  frames(3);
  rec('E05', '面板内点空白不选卡、不激活摇杆', probe.upgrade.active === true &&
    probe.input.joystickActive === false, { active: probe.upgrade.active, joystick: probe.input.joystickActive });

  tapLogical(584, 1120, 13); // 冲刺按钮
  frames(3);
  rec('E06', '面板内点冲刺键不会被记录为冲刺请求（dashCd 仍 0）', probe.player.dashCd === 0,
    { dashCd: probe.player.dashCd, active: probe.upgrade.active });

  // 连续点第 1 张卡：加速配置下会连锁弹窗，用于验证探针同步是否滞后
  const stale = [];
  let taps = 0;
  for (let i = 0; i < 8; i++) {
    const snapshot = {
      probeLevel: probe.upgrade.level,
      probeOffered: probe.upgrade.offered.slice(),
      probeActive: probe.upgrade.active
    };
    const center = probe.upgrade.cardCenters[0] || [360, 540];
    tapLogical(center[0], center[1], 20 + i);
    taps += 1;
    frames(1);
    stale.push({ tap: taps, before: snapshot, afterLevel: probe.upgrade.level,
      afterOffered: probe.upgrade.offered.slice(), afterActive: probe.upgrade.active,
      statsDmgPct: probe.stats.dmgPct });
    if (!probe.upgrade.active) break;
  }
  const finalLevel = probe.upgrade.level;
  rec('E07', '点第 1 张卡生效：面板关闭后等级/统计同步（加速配置下连锁 5 层）',
    taps === 5 && finalLevel === 6 && probe.upgrade.active === false,
    { taps: taps, finalLevel: finalLevel, active: probe.upgrade.active,
      lastChoice: probe.upgrade.lastChoice, stats: probe.stats,
      playerMaxHp: probe.player.maxHp, shieldMax: probe.player.shieldMax });

  const lag = stale.filter(function (s) { return s.afterActive && s.afterLevel === s.before.probeLevel; });
  rec('E08', '探针同步缺陷：choose 后未 syncProbe，连锁弹窗期间 RG 仍显示上一等级/上一 offer',
    stale.length >= 2 && lag.length >= 2 &&
    JSON.stringify(stale[0].before.probeOffered) === JSON.stringify(stale[0].afterOffered),
    { panels: stale.length, stalePanels: lag.length,
      sample: { tap1Before: stale[0].before, tap1After: stale[0].afterOffered,
        tap1AfterLevel: stale[0].afterLevel, finalLevel: finalLevel } });

  // 恢复：再跑 1 帧，世界继续推进且没有补帧雪崩
  const tickBefore = probe.tick;
  const posBefore = [probe.player.x, probe.player.y];
  frames(1);
  rec('E09', '选卡后世界恢复：单帧只推进 1 tick（无补帧）、玩家不瞬移、cardCenters 清空',
    probe.tick === tickBefore + 1 && Math.abs(probe.player.x - posBefore[0]) < 5 &&
    Math.abs(probe.player.y - posBefore[1]) < 5 && probe.upgrade.cardCenters.length === 0,
    { tickBefore: tickBefore, tickAfter: probe.tick, posBefore: posBefore,
      posAfter: [probe.player.x, probe.player.y], dashCd: probe.player.dashCd,
      joystickActive: probe.input.joystickActive, cardCenters: probe.upgrade.cardCenters.length });

  rec('E10', '整轮仿真无未捕获 JS 异常（渲染桩记录 draw 调用）', errors.length === 0,
    { errors: errors, totalFrames: frameCount, drawCalls: drawCalls.count });
})();

console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
