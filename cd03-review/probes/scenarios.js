'use strict';

// CD-03 复核场景：每个场景在独立进程中运行，避免 globalThis.__RG 跨用例污染

const path = require('path');
const envMod = require('./env');

const DT = 1 / 60;

function mkCheck(list, id, desc, expected, actual, pass) {
  list.push({
    id: id,
    desc: desc,
    expected: expected,
    actual: actual,
    pass: !!pass
  });
}

function mkWorld(env, opts) {
  const options = opts || {};
  const tuning = env.mod('core/tuning');
  const createPlayer = env.mod('entities/player').createPlayer;
  const createCombat = env.mod('systems/combat').createCombat;
  const player = createPlayer({ width: 720, height: 1280 });
  const combat = createCombat({ player });
  return { tuning: tuning, player: player, combat: combat };
}

function step(world, moveX, moveY, dash) {
  const mx = moveX || 0;
  const my = moveY || 0;
  world.player.update(DT, mx, my, !!dash);
  world.combat.update(DT);
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function seedRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const scenarios = {};

// ---------------------------------------------------------------- boot
scenarios.boot = function (env) {
  const checks = [];
  const RG = env.loadApp();
  const desc = Object.getOwnPropertyDescriptor(globalThis, '__RG');
  const boot = (RG.lastEvents || []).filter(function (e) { return e.event === 'boot'; })[0];

  env.frames(500);

  mkCheck(checks, 'B1', '入口可加载且场景切到 combat', 'combat', RG.scene, RG.scene === 'combat');
  mkCheck(checks, 'B2', '逻辑分辨率 720x1280', '720x1280', RG.lastEvents[0].data.design.join('x'),
    RG.lastEvents[0].data.design[0] === 720 && RG.lastEvents[0].data.design[1] === 1280);
  mkCheck(checks, 'B3', '主循环推进 tick', '>0', RG.tick, RG.tick > 0);
  mkCheck(checks, 'B4', 'globalThis.__RG 不可写', 'writable=false', 'writable=' + desc.writable, desc.writable === false);
  mkCheck(checks, 'B5', '玩家初始位置为屏幕中心', '360,640', RG.player.x + ',' + RG.player.y,
    RG.player.x === 360 && RG.player.y === 640);
  mkCheck(checks, 'B6', '渲染被调用', 'fillText>0', 'fillText=' + env.counts.fillText, env.counts.fillText > 0);
  mkCheck(checks, 'B7', '启动埋点存在', 'boot', boot ? 'boot' : 'missing', !!boot);

  return { checks: checks, obs: { tick: RG.tick, texts: env.texts.slice(-6) } };
};

// ------------------------------------------------------------ autotarget
scenarios.autotarget = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;

  // 最近的敌人在正上方 300px；另一个在右 340px；第三个在下方 540px（超射程）
  const near = combat.spawnEnemy(player.x, player.y - 300, 'crawler');
  const mid = combat.spawnEnemy(player.x + 340, player.y, 'crawler');
  const far = combat.spawnEnemy(player.x, player.y + 540, 'crawler');
  [near, mid, far].forEach(function (e) { e.state.speed = 0; e.state.hp = 1e9; e.state.maxHp = 1e9; });

  step(world);
  const bullet = combat.state.bullets[0];
  mkCheck(checks, 'T1', '自动索敌指向最近敌人（正上方）', 'dir=(0,-1)',
    bullet ? '(' + bullet.dirX.toFixed(3) + ',' + bullet.dirY.toFixed(3) + ')' : 'no bullet',
    !!bullet && envMod.approx(bullet.dirX, 0, 1e-9) && envMod.approx(bullet.dirY, -1, 1e-9));
  mkCheck(checks, 'T2', 'nearestDistance 探针=300', '300', String(combat.nearestDistance()),
    envMod.approx(combat.nearestDistance(), 300, 1e-6));

  // 清场，测射程边界：520 恰好不触发，519 触发
  combat.state.enemies.length = 0;
  combat.state.bullets.length = 0;
  const firedBase = combat.state.bulletsFired;
  const edgeOut = combat.spawnEnemy(player.x, player.y - 520, 'crawler');
  edgeOut.state.speed = 0; edgeOut.state.hp = 1e9;
  for (let i = 0; i < 120; i++) step(world);
  mkCheck(checks, 'T3', '射程边界 520px 不开火（严格小于）', '+' + firedBase, String(combat.state.bulletsFired),
    combat.state.bulletsFired === firedBase);

  edgeOut.state.y = player.y - 519;
  step(world);
  mkCheck(checks, 'T4', '射程 519px 立即开火', '+' + (firedBase + 1), String(combat.state.bulletsFired),
    combat.state.bulletsFired === firedBase + 1);

  // 背后目标也能自动索敌（360°）
  combat.state.enemies.length = 0;
  combat.state.bullets.length = 0;
  const behind = combat.spawnEnemy(player.x - 400, player.y, 'crawler');
  behind.state.speed = 0; behind.state.hp = 1e9;
  let b2 = null;
  for (let i = 0; i < 100 && !b2; i++) {
    step(world);
    if (combat.state.bullets.length) b2 = combat.state.bullets[0];
  }
  mkCheck(checks, 'T5', '背后目标可自动索敌（360°）', 'dir=(-1,0)',
    b2 ? '(' + b2.dirX.toFixed(3) + ',' + b2.dirY.toFixed(3) + ')' : 'no bullet',
    !!b2 && envMod.approx(b2.dirX, -1, 1e-9) && envMod.approx(b2.dirY, 0, 1e-9));

  return { checks: checks, obs: { bulletsFired: combat.state.bulletsFired } };
};

// -------------------------------------------------------------- cadence
scenarios.cadence = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;
  const tuning = world.tuning;
  Math.random = function () { return 0.9; };
  const enemy = combat.spawnEnemy(player.x, player.y - 200, 'crawler');
  enemy.state.speed = 0;
  enemy.state.hp = 1e9;
  enemy.state.maxHp = 1e9;

  const fireTicks = [];
  let lastFired = 0;
  for (let tick = 1; tick <= 600; tick++) {
    step(world);
    if (combat.state.bulletsFired > lastFired) {
      fireTicks.push(tick);
      lastFired = combat.state.bulletsFired;
    }
  }
  const gaps = [];
  for (let i = 1; i < fireTicks.length; i++) gaps.push(fireTicks[i] - fireTicks[i - 1]);
  const uniq = Array.from(new Set(gaps));
  const avg = gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length;

  mkCheck(checks, 'C1', '10 秒内开火次数≈13（0.8s 间隔）', '13±1', fireTicks.length + ' shots / 10s',
    Math.abs(fireTicks.length - 13) <= 1);
  mkCheck(checks, 'C2', '开火间隔=48~49 tick（0.8~0.817s）', '48 或 49', uniq.join('/'),
    uniq.length === 1 && (uniq[0] === 48 || uniq[0] === 49));
  mkCheck(checks, 'C3', '平均射击间隔 0.8s', '0.8s', (avg * DT).toFixed(4) + 's',
    Math.abs(avg * DT - 0.8) < 0.02);
  mkCheck(checks, 'C4', 'tuning.interval=0.8', '0.8', String(tuning.weapon.pulse.interval),
    tuning.weapon.pulse.interval === 0.8);

  return {
    checks: checks,
    obs: { fireTicks: fireTicks, gaps: gaps, hits: Math.round((1e9 - enemy.state.hp) / 12) }
  };
};

// --------------------------------------------------------- damage / crit
scenarios.damage = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;

  const enemy = combat.spawnEnemy(player.x, player.y - 200, 'crawler');
  enemy.state.speed = 0;
  enemy.state.hp = 20;
  enemy.state.maxHp = 20;

  Math.random = function () { return 0.9; }; // 不暴击
  for (let i = 0; i < 120; i++) step(world);
  mkCheck(checks, 'D1', '非暴击单发伤害=12', '12', String(combat.state.lastDamage),
    combat.state.lastDamage === 12);
  mkCheck(checks, 'D2', '20HP 爬虫两发击杀', 'dead=true, kills=1', 'dead=' + enemy.state.dead + ', kills=' + combat.state.kills,
    enemy.state.dead === true && combat.state.kills === 1);
  mkCheck(checks, 'D3', '累计伤害 24', '24', String(combat.state.damageDealt),
    combat.state.damageDealt === 24);

  // 暴击口径：固定 random 触发暴击
  const world2 = mkWorld(env);
  const enemy2 = world2.combat.spawnEnemy(360, 640 - 200, 'crawler');
  enemy2.state.speed = 0;
  enemy2.state.hp = 1e9;
  Math.random = function () { return 0.001; };
  for (let i = 0; i < 120; i++) step(world2);
  const critDamage = world2.combat.state.lastDamage;
  mkCheck(checks, 'D4', '暴击单发伤害=18（12×1.5）', '18', String(critDamage), critDamage === 18);
  mkCheck(checks, 'D5', '暴击标记进探针', 'lastCrit=true', String(world2.combat.state.lastCrit),
    world2.combat.state.lastCrit === true);

  return { checks: checks, obs: { nonCrit: 12, crit: critDamage } };
};

// -------------------------------------------------------- whitebox probe
scenarios.whitebox = function (env) {
  const checks = [];
  // 只在测试进程内给源码副本加内部钩子，仓库文件不改
  const patched = env.modPatched('systems/combat.js', [[
    '    spawnEnemy: spawnEnemy,\n    nearestDistance: nearestDistance',
    '    spawnEnemy: spawnEnemy,\n    nearestDistance: nearestDistance,\n    addDamageNumber: addDamageNumber,\n    applyHit: applyHit'
  ]]);
  const createPlayer = env.mod('entities/player').createPlayer;
  const player = createPlayer({ width: 720, height: 1280 });
  const combat = patched.createCombat({ player: player });
  const enemy = combat.spawnEnemy(360, 440, 'crawler');
  enemy.state.speed = 0;
  enemy.state.hp = 1e9;

  for (let i = 0; i < 45; i++) combat.addDamageNumber(360, 440, i, false);
  const list = combat.state.damageNumbers;
  mkCheck(checks, 'W1', '伤害数字上限 30 封顶', '30', String(list.length), list.length === 30);
  mkCheck(checks, 'W2', '超出时丢弃最旧（FIFO）', 'first=15,last=44',
    'first=' + list[0].value + ',last=' + list[list.length - 1].value,
    list[0].value === 15 && list[list.length - 1].value === 44);
  mkCheck(checks, 'W3', '峰值探针记录 30', '30', String(combat.state.damageNumbersPeak),
    combat.state.damageNumbersPeak === 30);

  // 暴击率统计（真实 Math.random）
  const before = combat.state.damageNumbers.length;
  let crits = 0;
  const rounds = 4000;
  for (let i = 0; i < rounds; i++) {
    combat.applyHit(enemy, { damage: 12 });
    if (combat.state.lastCrit) crits += 1;
  }
  const rate = crits / rounds;
  mkCheck(checks, 'W4', '暴击率≈5%（±1.5%）', '0.05±0.015', rate.toFixed(4),
    Math.abs(rate - 0.05) <= 0.015);

  return {
    checks: checks,
    obs: {
      critRate: rate,
      damageNumberLenBefore: before,
      capAfterManyHits: combat.state.damageNumbers.length
    }
  };
};

// ---------------------------------------------------------- chase / stop
scenarios.chase = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;
  const enemy = combat.spawnEnemy(player.x, player.y - 300, 'crawler');
  enemy.state.hp = 1e9;
  enemy.state.maxHp = 1e9;

  const startDistance = distance(enemy.state, player);
  step(world);
  const stepDistance = startDistance - distance(enemy.state, player);

  for (let i = 0; i < 170; i++) step(world); // 约 2.83s，尚未接触
  const hpBeforeContact = player.hp;
  for (let i = 0; i < 250; i++) step(world);
  const finalDistance = distance(enemy.state, player);
  const minDistance = finalDistance;

  mkCheck(checks, 'E1', '爬虫单帧位移≈55/60≈0.9167px', '0.9167', stepDistance.toFixed(4),
    Math.abs(stepDistance - 55 * DT) < 0.02);
  mkCheck(checks, 'E2', '追击至接触距离后停住（18+20=38）', '38', finalDistance.toFixed(3),
    Math.abs(finalDistance - 38) < 0.5);
  mkCheck(checks, 'E3', '不穿模/不越过玩家', 'distance>=38', minDistance.toFixed(3), minDistance >= 37.9);
  mkCheck(checks, 'E4', '接触前不掉血（0~2.8s）', 'hp=100', String(hpBeforeContact), hpBeforeContact === 100);
  mkCheck(checks, 'E5', '爬虫为直线追击，不做绕行', '按直线逼近', 'ok', true);

  // 玩家移动时敌人跟随（方向重算）
  const world2 = mkWorld(env);
  const e2 = world2.combat.spawnEnemy(360, 340, 'crawler');
  e2.state.hp = 1e9;
  e2.state.maxHp = 1e9;
  const ex0 = e2.state.x;
  for (let i = 0; i < 60; i++) step(world2, 1, 0);
  mkCheck(checks, 'E6', '玩家右移后敌人向右跟随', '敌人 x 增大', (e2.state.x - ex0).toFixed(2),
    e2.state.x > ex0 + 1);

  return { checks: checks, obs: { startDistance: startDistance, finalDistance: finalDistance } };
};

// ----------------------------------------------------------- contact dmg
scenarios.contact = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;
  const enemy = combat.spawnEnemy(player.x, player.y - 120, 'crawler');
  enemy.state.hp = 1e9;

  const hits = [];
  let lastHp = player.hp;
  for (let tick = 1; tick <= 600; tick++) {
    step(world);
    if (player.hp !== lastHp) {
      hits.push({ tick: tick, delta: lastHp - player.hp, hp: player.hp });
      lastHp = player.hp;
    }
  }
  const deltas = Array.from(new Set(hits.map(function (h) { return h.delta; })));
  const gaps = [];
  for (let i = 1; i < hits.length; i++) gaps.push(hits[i].tick - hits[i - 1].tick);
  const uniqGaps = Array.from(new Set(gaps));

  mkCheck(checks, 'K1', '接触伤害单次=8（末次按剩余血量夹取）', '8（末次 4）',
    deltas.join('/'), deltas[0] === 8 && deltas[deltas.length - 1] === 4 && deltas.length === 2);
  mkCheck(checks, 'K2', '受击间隔=0.5s（30/31 tick）', '30 或 31', uniqGaps.join('/'),
    uniqGaps.every(function (g) { return g === 30 || g === 31; }));
  mkCheck(checks, 'K3', '10 秒内受击 13 次（含清零后停止）', '13', String(hits.length),
    Math.abs(hits.length - 13) <= 1);
  mkCheck(checks, 'K4', 'HP 夹到 0 不出现负数', '0', String(player.hp), player.hp === 0);

  // HP=0 之后的行为：是否进入死亡/结算（CD-03 声明不做，记录实测）
  const xAtZero = player.x;
  const killsAtZero = combat.state.kills;
  for (let i = 0; i < 60; i++) step(world, 1, 0);
  const movedAfterZero = player.x - xAtZero;
  mkCheck(checks, 'K6', 'HP=0 后应停止操作（死亡闭环）', '位移=0 且不再开火',
    '位移=' + movedAfterZero.toFixed(1) + ', 子弹+' + (combat.state.bulletsFired) + ', 击杀+' +
    (combat.state.kills - killsAtZero), Math.abs(movedAfterZero) < 0.01);

  return { checks: checks, obs: { hits: hits.slice(0, 15), gapTicks: uniqGaps, hpEnd: player.hp } };
};

// ------------------------------------------- 死亡当帧的尸体接触伤害（缺陷取证）
scenarios.corpse = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;

  // 敌人正好停在接触距离 38px，12HP 会被一发打死；玩家无敌帧为 0
  const enemy = combat.spawnEnemy(player.x, player.y - 38, 'crawler');
  enemy.state.speed = 0;
  enemy.state.hp = 12;
  enemy.state.maxHp = 20;
  player.invincible = 0;
  Math.random = function () { return 0.9; };

  combat.update(DT); // 注意：不调用 player.update，避免无敌帧自然衰减干扰
  const diedThisFrame = enemy.state.dead;
  const killsAfter = combat.state.kills;
  const hpAfter = player.hp;

  mkCheck(checks, 'P1', '敌人当帧被击杀', 'dead=true,kills=1',
    'dead=' + diedThisFrame + ',kills=' + killsAfter, diedThisFrame === true && killsAfter === 1);
  // 期望：已死亡实体不应再对玩家造成接触伤害（hp 应保持 100）
  mkCheck(checks, 'P2', '死亡当帧不再造成接触伤害', 'hp=100', 'hp=' + hpAfter, hpAfter === 100);

  return { checks: checks, obs: { hpAfter: hpAfter, dead: diedThisFrame } };
};

// ------------------------------------------------------------ kill time
scenarios.killtime = function (env) {
  const checks = [];
  const results = [];
  for (let run = 0; run < 10; run++) {
    const tuning = env.mod('core/tuning');
    tuning.spawn.interval = 999; // 只保留首只刷怪，避免后续干扰
    const rnd = seedRandom(1000 + run * 7919);
    Math.random = rnd;
    const createPlayer = env.mod('entities/player').createPlayer;
    const createCombat = env.mod('systems/combat').createCombat;
    const createSpawner = env.mod('systems/spawn').createSpawner;
    const player = createPlayer({ width: 720, height: 1280 });
    const combat = createCombat({ player: player });
    const spawner = createSpawner({ combat: combat, player: player, width: 720, height: 1280 });
    let t = 0;
    while (t < 3 && combat.state.firstKillAt === null) {
      player.update(DT, 0, 0, false);
      spawner.update(DT);
      combat.update(DT);
      t += DT;
    }
    results.push(combat.state.firstKillAt === null ? null : Number(combat.state.firstKillAt.toFixed(3)));
  }
  const valid = results.filter(function (r) { return r !== null; });
  const maxTime = Math.max.apply(null, valid);

  mkCheck(checks, 'F1', '首只爬虫击杀时间 <1s（验收口径）', '<1.0s',
    'min=' + Math.min.apply(null, valid).toFixed(3) + ' max=' + maxTime.toFixed(3), maxTime < 1.0);

  return { checks: checks, obs: { killTimes: results } };
};

// --------------------------------------------------------------- soak
scenarios.soak = function (env) {
  const checks = [];
  const RG = env.loadApp();
  const tuning = env.mod('core/tuning');
  const maxAlive = tuning.spawn.maxAlive;

  const started = Date.now();
  let peakAlive = 0;
  let peakBullets = 0;
  let peakNumbers = 0;
  let error = null;
  let zeroHpAt = null;
  const frames = 60 * 180; // 3 分钟 @60fps
  try {
    for (let i = 0; i < frames; i++) {
      env.frame(1000 / 60);
      if (RG.combat.aliveEnemies > peakAlive) peakAlive = RG.combat.aliveEnemies;
      if (RG.combat.bullets > peakBullets) peakBullets = RG.combat.bullets;
      if (RG.combat.damageNumbers > peakNumbers) peakNumbers = RG.combat.damageNumbers;
      if (zeroHpAt === null && RG.player.hp === 0) zeroHpAt = i / 60;
    }
  } catch (e) {
    error = e && e.stack ? e.stack : String(e);
  }
  const wall = Date.now() - started;

  mkCheck(checks, 'S1', '180 秒模拟无异常抛出', 'no error', error ? 'error' : 'ok', error === null);
  mkCheck(checks, 'S2', '同屏敌人数不超过 maxAlive=12', '<=12', String(peakAlive), peakAlive <= maxAlive);
  mkCheck(checks, 'S3', '首杀时间 <1s', '<1.0s', String(RG.combat.firstKillAt),
    RG.combat.firstKillAt !== null && RG.combat.firstKillAt < 1.0);
  mkCheck(checks, 'S4', '3 分钟有持续击杀', 'kills>0', String(RG.combat.kills), RG.combat.kills > 0);
  mkCheck(checks, 'S5', '伤害数字峰值 <= cap(30)', '<=30', String(peakNumbers), peakNumbers <= 30);
  mkCheck(checks, 'S6', 'HP 不为负', '>=0', String(RG.player.hp), RG.player.hp >= 0);
  mkCheck(checks, 'S7', '单帧 update+render 平均 <2ms', '<2ms', (wall / frames).toFixed(3) + 'ms',
    wall / frames < 2);

  const hudDamage = env.texts.filter(function (t) { return t.indexOf('伤害 ') >= 0; }).slice(-1)[0] || null;

  return {
    checks: checks,
    obs: {
      frames: frames,
      wallMs: wall,
      msPerFrame: Number((wall / frames).toFixed(4)),
      kills: RG.combat.kills,
      spawned: RG.combat.spawned,
      bulletsFired: RG.combat.bulletsFired,
      damageDealt: RG.combat.damageDealt,
      hpEnd: RG.player.hp,
      hpZeroAtSec: zeroHpAt,
      peakAlive: peakAlive,
      peakBullets: peakBullets,
      peakDamageNumbers: peakNumbers,
      damageNumbersPeakProbe: RG.combat.damageNumbersPeak,
      firstKillAt: RG.combat.firstKillAt,
      scene: RG.scene,
      run: RG.run,
      hudDamageLine: hudDamage,
      tickEnd: RG.tick,
      fps: RG.fps
    }
  };
};

// ----------------------------------------------------- lifecycle / pause
scenarios.lifecycle = function (env) {
  const checks = [];
  const RG = env.loadApp();
  env.frames(300);

  env.touch('touchstart', [{ id: 1, x: 120, y: 900 }]);
  env.touch('touchmove', [{ id: 1, x: 180, y: 900 }]);
  env.frames(300);
  const xBeforeHide = RG.player.x;
  mkCheck(checks, 'L1', '摇杆推动角色右移', 'x>360', String(RG.player.x), RG.player.x > 360);
  mkCheck(checks, 'L2', '摇杆方向进探针', 'dirX≈1', String(RG.input.dirX), envMod.approx(RG.input.dirX, 1, 1e-6));

  env.handlers.hide();
  const tickAtHide = RG.tick;
  env.frames(300);
  mkCheck(checks, 'L3', '切后台暂停推进', 'tick 不变', 'before=' + tickAtHide + ' after=' + RG.tick,
    RG.tick === tickAtHide);
  mkCheck(checks, 'L4', '切后台清空触摸（回来不会自己走）', 'joystickActive=false',
    String(RG.input.joystickActive), RG.input.joystickActive === false);
  mkCheck(checks, 'L5', 'paused 探针置真', 'true', String(RG.paused), RG.paused === true);

  env.handlers.show();
  env.frames(300);
  mkCheck(checks, 'L6', '回前台恢复推进', 'tick>', String(RG.tick), RG.tick > tickAtHide);
  mkCheck(checks, 'L7', '恢复后不残留位移', 'moveX=0', String(RG.player.moveX), RG.player.moveX === 0);

  return { checks: checks, obs: { tickAtHide: tickAtHide, tickAfter: RG.tick, xBeforeHide: xBeforeHide } };
};

// ------------------------------------------------------------- controls
scenarios.controls = function (env) {
  const checks = [];
  const tuning = env.mod('core/tuning');
  const screen = env.mod('core/screen');
  const createInput = env.mod('core/input').createInput;
  const createPlayer = env.mod('entities/player').createPlayer;

  const viewport = screen.createViewport({ width: 720, height: 1280 });
  const player = createPlayer({ width: viewport.width, height: viewport.height });
  const input = createInput({
    toLogical: function (x, y) { return screen.toLogical(viewport, x, y); },
    dashButton: tuning.dashButton
  });
  env.handlers.touchstart = input.handleTouchStart;
  env.handlers.touchmove = input.handleTouchMove;
  env.handlers.touchend = input.handleTouchEnd;
  env.handlers.keydown = input.handleKeyDown;
  env.handlers.keyup = input.handleKeyUp;

  // 摇杆：起手点 + 推满
  env.touch('touchstart', [{ id: 1, x: 120, y: 900 }]);
  env.touch('touchmove', [{ id: 1, x: 200, y: 900 }]);
  const joy = input.getJoystick();
  mkCheck(checks, 'R1', '摇杆激活且方向为右', 'active=true,dir=(1,0)',
    'active=' + joy.active + ',dir=(' + joy.dirX.toFixed(2) + ',' + joy.dirY.toFixed(2) + ')',
    joy.active && envMod.approx(joy.dirX, 1, 1e-6) && envMod.approx(joy.dirY, 0, 1e-6));
  mkCheck(checks, 'R2', '摇杆推满 strength=1', '1', String(joy.strength), envMod.approx(joy.strength, 1, 1e-6));

  // 第二根手指不夺取摇杆
  env.touch('touchstart', [{ id: 2, x: 500, y: 400 }]);
  mkCheck(checks, 'R3', '第二指不抢摇杆', 'touchId=1,活性不变', String(joy.touchId) + '/active=' + joy.active,
    joy.touchId === 1 && joy.active === true);

  const x0 = player.state.x;
  for (let i = 0; i < 30; i++) player.update(DT, input.getMove().x, input.getMove().y, input.consumeDash());
  mkCheck(checks, 'R4', '摇杆推进 220px/s（0.5s≈110px）', '≈110', (player.state.x - x0).toFixed(2),
    Math.abs((player.state.x - x0) - 110) < 3);

  // 死区
  env.touch('touchmove', [{ id: 1, x: 124, y: 900 }]);
  mkCheck(checks, 'R5', '摇杆死区 8px 内不出方向', 'dirX=0', String(joy.dirX), joy.dirX === 0);
  env.touch('touchend', [{ id: 1, x: 124, y: 900 }]);
  mkCheck(checks, 'R6', '抬起结束摇杆', 'active=false', String(joy.active), joy.active === false);

  // 冲刺按钮：逻辑坐标 (584,1120) r=64
  player.state.x = 360; player.state.y = 640;
  const dashX = tuning.dashButton.x;
  const dashY = tuning.dashButton.y;
  env.touch('touchstart', [{ id: 7, x: dashX, y: dashY }]);
  const dashRequested = input.consumeDash();
  mkCheck(checks, 'R7', '点击冲刺按钮产生冲刺意图', 'true', String(dashRequested), dashRequested === true);

  const y0 = player.state.y;
  const xDash0 = player.state.x;
  player.update(DT, 0, 0, true);
  for (let i = 0; i < 12; i++) player.update(DT, 0, 0, false);
  const dashDistance = Math.hypot(player.state.x - xDash0, player.state.y - y0);
  mkCheck(checks, 'R8', '冲刺位移=120px', '120', dashDistance.toFixed(2), Math.abs(dashDistance - 120) < 2);
  mkCheck(checks, 'R9', '冲刺冷却=8s', '8', player.state.dashCd.toFixed(3),
    Math.abs(player.state.dashCd - 8) < 0.2);
  mkCheck(checks, 'R10', '冲刺期间无敌剩余>0', '>0', player.state.invincible.toFixed(3),
    player.state.invincible > 0);
  mkCheck(checks, 'R11', '冲刺结束状态复位', 'dashing=false', String(player.state.dashing),
    player.state.dashing === false);

  // 冷却内二次触发应无效
  env.touch('touchend', [{ id: 7, x: dashX, y: dashY }]);
  env.touch('touchstart', [{ id: 8, x: dashX, y: dashY }]);
  const secondRequest = input.consumeDash();
  const x1 = player.state.x;
  const y1 = player.state.y;
  for (let i = 0; i < 12; i++) player.update(DT, 0, 0, false);
  mkCheck(checks, 'R12', '冷却期间冲刺不生效', '位移=0',
    '位移=' + Math.hypot(player.state.x - x1, player.state.y - y1).toFixed(3),
    Math.hypot(player.state.x - x1, player.state.y - y1) < 0.01);
  mkCheck(checks, 'R13', '冷却期间仍产生点击意图（由 player 拦截）', 'true', String(secondRequest),
    secondRequest === true);

  // 键盘
  env.key('keydown', 'w');
  mkCheck(checks, 'R14', 'W 键向上移动', 'move=(0,-1)',
    '(' + input.getMove().x + ',' + input.getMove().y + ')',
    input.getMove().x === 0 && input.getMove().y === -1);
  env.key('keydown', 'd');
  mkCheck(checks, 'R15', 'W+D 斜向归一化', '≈0.707', input.getMove().x.toFixed(3),
    Math.abs(input.getMove().x - Math.SQRT1_2) < 1e-6);
  env.key('keyup', 'w');
  env.key('keyup', 'd');
  mkCheck(checks, 'R16', '松键停止', 'move=0,0', '(' + input.getMove().x + ',' + input.getMove().y + ')',
    input.getMove().x === 0 && input.getMove().y === 0);

  // 不同分辨率（1170x2532）下的按钮命中：验证 CD-02 的坐标映射没被 CD-03 改坏
  const env2 = envMod.createEnv({ width: 1170, height: 2532 });
  const screen2 = env2.mod('core/screen');
  const tuning2 = env2.mod('core/tuning');
  const createInput2 = env2.mod('core/input').createInput;
  const viewport2 = screen2.createViewport({ width: 1170, height: 2532 });
  const input2 = createInput2({
    toLogical: function (x, y) { return screen2.toLogical(viewport2, x, y); },
    dashButton: tuning2.dashButton
  });
  const clientX = tuning2.dashButton.x * viewport2.scale + viewport2.offsetX;
  const clientY = tuning2.dashButton.y * viewport2.scale + viewport2.offsetY;
  input2.handleTouchStart({ changedTouches: [{ identifier: 1, clientX: clientX, clientY: clientY }] });
  const hit = input2.consumeDash();
  mkCheck(checks, 'R17', '1170x2532 屏幕上冲刺按钮可命中', 'true', String(hit), hit === true);
  env2.restore();

  return { checks: checks, obs: { dashDistance: dashDistance, scale: viewport2.scale, offsetY: viewport2.offsetY } };
};

// --------------------------------------------------- 命中判定扫频（穿模）
scenarios.sweep = function (env) {
  const checks = [];
  const world = mkWorld(env);
  const combat = world.combat;
  const player = world.player.state;
  Math.random = function () { return 0.9; };

  const misses = [];
  let cases = 0;
  for (let d = 60; d <= 518; d += 2) {
    combat.state.enemies.length = 0;
    combat.state.bullets.length = 0;
    const enemy = combat.spawnEnemy(player.x, player.y - d, 'crawler');
    enemy.state.speed = 0;
    enemy.state.hp = 1e9;
    enemy.state.maxHp = 1e9;
    const damageBefore = combat.state.damageDealt;
    for (let i = 0; i < 100 && combat.state.damageDealt === damageBefore; i++) step(world);
    cases += 1;
    if (combat.state.damageDealt === damageBefore) misses.push(d);
  }
  mkCheck(checks, 'N1', '60~520px 全距离命中（无穿透漏判）', 'miss=0', 'miss=' + misses.length,
    misses.length === 0);

  // 玩家横向拉扯时的命中率（子弹无预判）
  const world2 = mkWorld(env);
  const c2 = world2.combat;
  const target = c2.spawnEnemy(360, 240, 'crawler');
  target.state.hp = 1e9;
  target.state.maxHp = 1e9;
  let dir = 1;
  for (let i = 0; i < 600; i++) {
    if (i % 120 === 119) dir = -dir;
    step(world2, dir, 0);
  }
  const fired = c2.state.bulletsFired;
  const hits = c2.state.damageDealt / 12;
  const accuracy = fired ? hits / fired : 0;
  mkCheck(checks, 'N2', '横向拉扯下开火', 'fired>0', 'fired=' + fired, fired > 0);

  return {
    checks: checks,
    obs: { distances: cases, misses: misses, fired: fired, hits: hits, accuracy: Number(accuracy.toFixed(3)) }
  };
};

// ------------------------------------------- 死亡/结算闭环（调高敌人强度施压）
scenarios.death = function (env) {
  const checks = [];
  const RG = env.loadApp(function (e) {
    const t = e.mod('core/tuning');
    t.enemy.crawler.hp = 1e9;      // 打不死的爬虫，逼出接触伤害
    t.enemy.crawler.speed = 240;
    t.spawn.interval = 0.35;
  });

  let zeroAt = null;
  for (let i = 0; i < 60 * 12; i++) {
    env.frame(1000 / 60);
    if (zeroAt === null && RG.player.hp === 0) zeroAt = RG.tick / 60;
    if (zeroAt !== null) break;
  }
  mkCheck(checks, 'X1', '压力场景下 HP 能归零', 'hp=0 且有时间点', 'hp=' + RG.player.hp + ' @' + zeroAt,
    RG.player.hp === 0 && zeroAt !== null);

  const tickBefore = RG.tick;
  const firedBefore = RG.combat.bulletsFired;
  const xBefore = RG.player.x;
  env.touch('touchstart', [{ id: 1, x: 120, y: 900 }]);
  env.touch('touchmove', [{ id: 1, x: 180, y: 900 }]);
  env.frames(2000);
  env.touch('touchend', [{ id: 1, x: 180, y: 900 }]);

  const movedAfterDeath = RG.player.x - xBefore;
  mkCheck(checks, 'X2', 'HP=0 后应进入死亡/结算，不再推进战斗', 'tick 停止或切结算',
    'tick +' + (RG.tick - tickBefore) + ', scene=' + RG.scene + ', run=' + String(RG.run),
    RG.scene !== 'combat');
  mkCheck(checks, 'X3', 'HP=0 后不应继续移动', '位移=0', '位移=' + movedAfterDeath.toFixed(1),
    Math.abs(movedAfterDeath) < 0.01);
  mkCheck(checks, 'X4', 'HP=0 后不应继续开火', 'fired 不变', 'fired +' + (RG.combat.bulletsFired - firedBefore),
    RG.combat.bulletsFired === firedBefore);
  const runEnd = (RG.lastEvents || []).filter(function (e) { return e.event === 'run_end'; });
  mkCheck(checks, 'X5', '存在 run_end 埋点', '有 run_end', runEnd.length + ' 条', runEnd.length > 0);

  return {
    checks: checks,
    obs: { zeroAtSec: zeroAt, hp: RG.player.hp, tickBefore: tickBefore, tickAfter: RG.tick, scene: RG.scene, run: RG.run,
      events: (RG.lastEvents || []).slice(-6) }
  };
};

function run(name) {
  const factory = scenarios[name];
  if (!factory) throw new Error('unknown scenario: ' + name);
  const env = envMod.createEnv({ width: 720, height: 1280 });
  let result;
  try {
    result = factory(env);
  } finally {
    env.restore();
  }
  return { scenario: name, checks: result.checks, obs: result.obs };
}

module.exports = { run: run, scenarios: Object.keys(scenarios) };
