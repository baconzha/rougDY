'use strict';

// 应用装配：画布、输入、世界、经验成长与主循环；game.js 只负责创建和启动

const platform = require('../platform/tt');
const probe = require('./probe');
const screen = require('./screen');
const tuning = require('./tuning');
const tables = require('./tables');
const createLoop = require('./loop').createLoop;
const createInput = require('./input').createInput;
const createStats = require('../systems/stats').createStats;
const createPlayer = require('../entities/player').createPlayer;
const createCombat = require('../systems/combat').createCombat;
const createWeapons = require('../systems/weapons').createWeapons;
const createUpgrade = require('../systems/upgrade').createUpgrade;
const createSpawner = require('../systems/spawn').createSpawner;
const combatScene = require('./combat_scene');
const levelupScene = require('./levelup_scene');

function createApp() {
  const RG = probe.state;
  const systemInfo = platform.getSystemInfo();
  const canvas = platform.createCanvas();

  canvas.width = systemInfo.windowWidth;
  canvas.height = systemInfo.windowHeight;

  const ctx = canvas.getContext('2d');
  const viewport = screen.createViewport(canvas);
  const character = tables.character('aira');
  const stats = createStats();
  const player = createPlayer({
    width: viewport.width,
    height: viewport.height,
    stats: stats,
    characterId: character.id
  });
  const weapons = createWeapons({ stats: stats, characterId: character.id });
  const input = createInput({
    toLogical: function (clientX, clientY) {
      return screen.toLogical(viewport, clientX, clientY);
    },
    dashButton: tuning.dashButton
  });
  const upgrade = createUpgrade({
    player: player,
    stats: stats,
    characterId: character.id,
    weapons: weapons,
    onOpen: function () {
      input.reset(); // 三选一期间不接受摇杆输入
    }
  });
  const combat = createCombat({
    player: player,
    stats: stats,
    characterId: character.id,
    weapons: weapons,
    onKill: function (x, y, exp) {
      upgrade.dropExp(x, y, exp);
    },
    // 精英死亡掉宝箱由波次层处理（走同一个 openChest）
    onEnemyKilled: function (enemy) {
      if (spawner) spawner.notifyKill(enemy);
    }
  });
  const spawner = createSpawner({
    combat: combat,
    player: player,
    width: viewport.width,
    height: viewport.height,
    upgrade: upgrade,
    weapons: weapons
  });
  const world = {
    player: player.state,
    joystick: input.getJoystick(),
    combat: combat.state,
    upgrade: upgrade.state,
    weapons: weapons,
    stats: stats
  };

  // 调试切换武器：1/2/3 对应 data/weapons.js 顺序；正式获取/切换按 4.3 后续接
  const weaponKeys = {};
  for (let i = 0; i < tables.weaponList.length; i++) {
    weaponKeys[String(i + 1)] = tables.weaponList[i].id;
  }

  // 实体快照：对象池复用，避免每帧 new 一堆对象
  function syncList(target, source, copy) {
    for (let i = 0; i < source.length; i++) {
      let item = target[i];
      if (!item) {
        item = {};
        target[i] = item;
      }
      copy(source[i], item);
    }
    target.length = source.length;
  }

  function syncEntities() {
    syncList(RG.entities.enemies, combat.state.enemies, function (enemy, out) {
      out.id = enemy.state.id;
      out.x = enemy.state.x;
      out.y = enemy.state.y;
      out.hp = enemy.state.hp;
      out.maxHp = enemy.state.maxHp;
      out.radius = enemy.state.radius;
      out.slow = enemy.state.slowTimer > 0;
    });
    syncList(RG.entities.bullets, combat.state.bullets, function (bullet, out) {
      out.x = bullet.x;
      out.y = bullet.y;
      out.dirX = bullet.dirX;
      out.dirY = bullet.dirY;
    });
    syncList(RG.entities.gems, upgrade.state.gems, function (gem, out) {
      out.x = gem.x;
      out.y = gem.y;
      out.value = gem.value;
    });
    syncList(RG.entities.damageNumbers, combat.state.damageNumbers, function (number, out) {
      out.x = number.x;
      out.y = number.y;
      out.value = number.value;
      out.crit = number.crit;
    });
  }

  let upgradeVersion = -1;

  function copyStats(target, source) {
    target.size = source.size;
    target.created = source.created;
    target.active = source.active;
    target.acquires = source.acquires;
    target.releases = source.releases;
    target.exhausted = source.exhausted;
    target.peak = source.peak;
  }

  function syncPerfStats() {
    copyStats(RG.pools.enemies, combat.state.pools.enemies);
    copyStats(RG.pools.bullets, combat.state.pools.bullets);
    copyStats(RG.pools.gems, upgrade.state.pools.gems);
    copyStats(RG.pools.damageNumbers, combat.state.pools.damageNumbers);

    const grid = combat.state.grid;
    RG.grid.cellSize = grid.cellSize;
    RG.grid.cols = grid.cols;
    RG.grid.rows = grid.rows;
    RG.grid.inserted = grid.inserted;
    RG.grid.queries = grid.queries;
    RG.grid.candidates = grid.candidates;
    RG.grid.lastCandidates = grid.lastCandidates;
    RG.grid.maxCandidates = grid.maxCandidates;
  }

  function syncProbe() {
    const state = player.state;
    RG.player.x = state.x;
    RG.player.y = state.y;
    RG.player.moveX = state.moveX;
    RG.player.moveY = state.moveY;
    RG.player.dashCd = state.dashCd;
    RG.player.dashCdMax = state.dashCdMax;
    RG.player.invincible = state.invincible;
    RG.player.dashing = state.dashing;
    RG.player.hp = state.hp;
    RG.player.maxHp = state.maxHp;
    RG.player.coins = state.coins || 0;
    RG.player.shield = state.shield;
    RG.player.shieldMax = state.shieldMax;

    const waves = spawner.state;
    RG.waves.elapsed = waves.elapsed;
    RG.waves.bandId = waves.bandId;
    RG.waves.spawned = waves.spawned;
    RG.waves.elites = waves.elites;
    RG.waves.chestOpened = waves.chestOpened;
    RG.waves.chestType = waves.lastChest ? waves.lastChest.type : null;
    RG.waves.chestWeapon = waves.lastChest && waves.lastChest.weapon ? waves.lastChest.weapon : null;
    RG.waves.bossWarning = waves.bossWarning;

    let boss = null;
    for (let i = 0; i < combat.state.enemies.length; i++) {
      if (combat.state.enemies[i].state.type === 'boss') {
        boss = combat.state.enemies[i];
        break;
      }
    }
    RG.boss.warning = waves.bossWarning;
    RG.boss.alive = !!boss;
    if (boss) {
      RG.boss.hp = boss.state.hp;
      RG.boss.maxHp = boss.state.maxHp;
      RG.boss.pct = boss.state.maxHp > 0 ? boss.state.hp / boss.state.maxHp : 0;
      RG.boss.phase = boss.state.phase + 1;
      RG.boss.frozen = boss.state.phaseFreeze > 0;
      RG.boss.charge = boss.state.charge ? boss.state.charge.stage : 'idle';
      RG.boss.x = boss.state.x;
      RG.boss.y = boss.state.y;
    } else {
      RG.boss.hp = 0;
      RG.boss.maxHp = 0;
      RG.boss.pct = 0;
      RG.boss.phase = 0;
      RG.boss.frozen = false;
      RG.boss.charge = 'idle';
      RG.boss.x = 0;
      RG.boss.y = 0;
    }

    const joystick = input.getJoystick();
    RG.input.joystickActive = joystick.active;
    RG.input.dirX = joystick.dirX;
    RG.input.dirY = joystick.dirY;
    RG.input.strength = joystick.strength;

    RG.combat.aliveEnemies = combat.state.enemies.length;
    RG.combat.spawned = combat.state.spawned;
    RG.combat.kills = combat.state.kills;
    RG.combat.bullets = combat.state.bullets.length;
    RG.combat.foeBullets = combat.state.foeBullets.length;
    RG.combat.aoes = combat.state.aoes.length;
    RG.combat.bulletsFired = combat.state.bulletsFired;
    RG.combat.damageDealt = combat.state.damageDealt;
    RG.combat.damageRaw = combat.state.damageRaw;
    RG.combat.damageNumbers = combat.state.damageNumbers.length;
    RG.combat.damageNumbersPeak = combat.state.damageNumbersPeak;
    RG.combat.lastDamage = combat.state.lastDamage;
    RG.combat.lastCrit = combat.state.lastCrit;
    RG.combat.firstKillAt = combat.state.firstKillAt;
    RG.combat.nearestDistance = combat.nearestDistance();
    RG.combat.bulletRange = combat.state.bulletRange;
    RG.combat.weaponRange = combat.state.weaponRange;

    const upgradeState = upgrade.state;
    RG.upgrade.active = upgradeState.active;
    RG.upgrade.level = upgradeState.level;
    RG.upgrade.exp = upgradeState.exp;
    RG.upgrade.expToNext = upgradeState.expToNext;
    RG.upgrade.totalExp = upgradeState.totalExp;
    RG.upgrade.draws = upgradeState.draws;
    RG.upgrade.pityCounter = upgradeState.pityCounter;
    RG.upgrade.lastChoice = upgradeState.lastChoice;
    RG.upgrade.firstUpgradeAt = upgradeState.firstUpgradeAt;
    RG.upgrade.elapsed = upgradeState.elapsed;
    // 三选一候选只在版本变化时更新数组内容，稳态不产生新数组
    if (upgradeVersion !== upgradeState.version) {
      upgradeVersion = upgradeState.version;
      const offered = RG.upgrade.offered;
      const rarities = RG.upgrade.offeredRarities;
      offered.length = 0;
      rarities.length = 0;
      for (let i = 0; i < upgradeState.offered.length; i++) {
        offered.push(upgradeState.offered[i].id);
        rarities.push(upgradeState.offered[i].rarity);
      }
      const maxed = RG.upgrade.maxedCards;
      maxed.length = 0;
      for (let i = 0; i < upgradeState.maxed.length; i++) maxed.push(upgradeState.maxed[i]);
      const cores = RG.upgrade.cores;
      cores.length = 0;
      for (let i = 0; i < upgradeState.cores.length; i++) cores.push(upgradeState.cores[i]);
      const centers = RG.upgrade.cardCenters;
      centers.length = 0;
      if (upgradeState.active) {
        const list = levelupScene.cardCenters();
        for (let i = 0; i < list.length; i++) centers.push(list[i]);
      }
    }

    RG.exp.gems = upgradeState.gems.length;
    RG.exp.collected = upgradeState.gemsCollected;
    RG.exp.merged = upgradeState.gemsMerged;
    let nearestSq = Infinity;
    RG.exp.nearestX = null;
    RG.exp.nearestY = null;
    for (let i = 0; i < upgradeState.gems.length; i++) {
      const gem = upgradeState.gems[i];
      const gx = gem.x - state.x;
      const gy = gem.y - state.y;
      const sq = gx * gx + gy * gy;
      if (sq < nearestSq) {
        nearestSq = sq;
        RG.exp.nearestX = gem.x;
        RG.exp.nearestY = gem.y;
      }
    }

    for (const key in RG.stats) {
      if (Object.prototype.hasOwnProperty.call(stats.values, key)) {
        RG.stats[key] = stats.values[key];
      }
    }

    const attack = combat.weapons.getAttack();
    RG.weapon.id = attack.id;
    RG.weapon.name = attack.name;
    RG.weapon.mode = attack.mode;
    RG.weapon.level = attack.level;
    RG.weapon.damage = Math.round(attack.damage * 100) / 100;
    RG.weapon.interval = Math.round(attack.interval * 10000) / 10000;
    RG.weapon.count = attack.count;
    RG.weapon.range = combat.state.weaponRange;
    RG.weapon.pierce = attack.pierce;
    RG.weapon.radius = attack.radius;
    RG.weapon.chain = attack.chain;
    RG.weapon.spreadDeg = attack.spreadDeg;
    RG.weapon.maxLevel = attack.maxLevel;
    RG.weapon.cooldown = Math.round(combat.state.cooldown * 1000) / 1000;
    RG.weapon.cooldownPct = Math.round(combat.state.cooldownPct * 1000) / 1000;
    RG.weapon.speedCapped = weapons.state.speedCapped;
    RG.weapon.evolved = attack.evolved === true;
    // UI 用：持有核心且未进化 / 再满足 Lv5 可进化
    RG.weapon.coreReady = upgrade.coreReady();
    RG.weapon.canEvolve = upgrade.canEvolve();
    for (const id in weapons.state.levels) {
      RG.weapon.levels[id] = weapons.state.levels[id];
    }

    syncEntities();
    syncPerfStats();
  }

  const nowMs = (typeof globalThis.performance === 'object' && globalThis.performance &&
    typeof globalThis.performance.now === 'function')
    ? function () { return globalThis.performance.now(); }
    : function () { return Date.now(); };

  function update(step) {
    // 三选一期间世界与 tick 一起冻结，只保留渲染
    if (upgrade.state.active) return;

    const started = nowMs();
    RG.tick += 1;
    const move = input.getMove();
    player.update(step, move.x, move.y, input.consumeDash());
    spawner.update(step);
    combat.update(step);
    upgrade.update(step);
    syncProbe();
    const cost = nowMs() - started;
    RG.perf.updateMs = cost;
    if (cost > RG.perf.maxUpdateMs) RG.perf.maxUpdateMs = cost;
  }

  function render(alpha, fps) {
    RG.fps = fps;
    combatScene.render(ctx, viewport, RG, world, alpha);
    if (upgrade.state.active) {
      levelupScene.render(ctx, viewport, upgrade.state, stats, alpha);
    }
  }

  const loop = createLoop({
    update: update,
    render: render,
    requestFrame: platform.requestFrame
  });

  // 三选一期间触摸只用于选卡，其余时间交给输入层
  platform.onTouchStart(function (event) {
    if (!upgrade.state.active) {
      input.handleTouchStart(event);
      return;
    }
    const touches = event.changedTouches || event.touches || [];
    if (touches.length === 0) return;
    const point = screen.toLogical(viewport, touches[0].clientX, touches[0].clientY);
    const index = levelupScene.hitTest(point.x, point.y);
    if (index >= 0) {
      upgrade.choose(index);
      combat.refreshWeapon(); // 进化选卡当帧刷新射程/半径，HUD 不滞后
      syncProbe(); // 立刻同步：连锁升级时 __RG 要指向当前这一面
    }
  });
  platform.onTouchMove(function (event) {
    if (upgrade.state.active) return;
    input.handleTouchMove(event);
  });
  platform.onTouchEnd(function (event) {
    if (upgrade.state.active) return;
    input.handleTouchEnd(event);
  });
  platform.onTouchCancel(function (event) {
    if (upgrade.state.active) return;
    input.handleTouchEnd(event);
  });
  // 三选一期间键盘拦截；1/2/3 只在 __RG.debug.weaponSwitch 打开时作为调试切换
  platform.onKeyDown(function (event) {
    if (upgrade.state.active) return;
    const key = String(event.key || '');
    if (weaponKeys[key]) {
      if (RG.debug && RG.debug.weaponSwitch === true) combat.setWeapon(weaponKeys[key]);
      return;
    }
    input.handleKeyDown(event);
  });
  platform.onKeyUp(function (event) {
    if (upgrade.state.active) return;
    input.handleKeyUp(event);
  });

  platform.onHide(function () {
    if (loop.isPaused()) return;
    input.reset(); // 切后台取消所有触摸，回来角色不会自己走
    loop.pause();
    RG.paused = true;
    syncProbe();
    probe.mark('app_hide', { tick: RG.tick });
  });

  platform.onShow(function () {
    if (!loop.isPaused()) return;
    loop.resume();
    RG.paused = false;
    probe.mark('app_show', { tick: RG.tick });
  });

  RG.scene = 'combat';
  syncProbe();
  probe.mark('boot', {
    screen: [systemInfo.windowWidth, systemInfo.windowHeight],
    canvas: [canvas.width, canvas.height],
    design: [viewport.width, viewport.height]
  });

  return {
    start: function () {
      loop.start();
    },
    loop: loop
  };
}

module.exports = {
  createApp: createApp
};
