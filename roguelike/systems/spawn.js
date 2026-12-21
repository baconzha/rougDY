'use strict';

const tables = require('../core/tables');

// 正式波次：按 data/waves.js 的 7 个 band 时间轴刷怪，处理精英 / 宝箱 / Boss 事件
// 出生点固定在屏幕外 60px（WAVE_RULES.spawn），且与玩家保持最小距离

function createSpawner(options) {
  const combat = options.combat;
  const player = options.player;
  const width = options.width;
  const height = options.height;
  const upgrade = options.upgrade || null;
  const weapons = options.weapons || null;
  const rng = options.rng || Math.random;
  const bands = tables.waves;
  const rules = tables.waveRules;
  const chestRules = tables.chestRules;
  const spawnRules = rules.spawn;
  const coreIds = ['pulse', 'scatter', 'arc'];

  // 事件按时间展平排序（表内本身有序，避免依赖顺序）
  const events = [];
  for (let i = 0; i < bands.length; i++) {
    for (let j = 0; j < bands[i].events.length; j++) {
      const event = bands[i].events[j];
      events.push({
        at: event.at,
        type: event.type,
        enemy: event.enemy || '',
        count: event.count || 0,
        clearMinions: event.clearMinions === true
      });
    }
  }
  events.sort(function (a, b) { return a.at - b.at; });

  const state = {
    elapsed: 0,
    bandIndex: -1,
    bandId: '',
    spawned: 0,
    byType: {},
    elites: 0,
    eventIndex: 0,
    chestOpened: false,
    eliteChests: 0, // 精英死亡掉的宝箱数
    lastChest: null, // { type: 'core', weapon } | { type: 'coins', amount }
    bossWarning: false,
    bossSpawned: false
  };

  let spawnAccum = 0;

  function bandAt(t) {
    let index = -1;
    for (let i = 0; i < bands.length; i++) {
      if (t >= bands[i].startSec) index = i;
    }
    return index;
  }

  // 屏幕外 60px 的四条边随机取点
  function offscreenPoint() {
    const margin = spawnRules.offscreenMargin;
    const edge = Math.floor(rng() * 4);
    if (edge === 0) return { x: -margin, y: rng() * height };
    if (edge === 1) return { x: width + margin, y: rng() * height };
    if (edge === 2) return { x: rng() * width, y: -margin };
    return { x: rng() * width, y: height + margin };
  }

  // 与玩家保持 WAVE_RULES.spawn.minDistanceFromPlayer，重试 5 次仍贴脸则放弃本次
  function spawnPoint() {
    const minSq = spawnRules.minDistanceFromPlayer * spawnRules.minDistanceFromPlayer;
    for (let attempt = 0; attempt < 5; attempt++) {
      const point = offscreenPoint();
      const dx = point.x - player.state.x;
      const dy = point.y - player.state.y;
      if (dx * dx + dy * dy >= minSq) return point;
    }
    return null;
  }

  function spawnAt(type) {
    const point = spawnPoint();
    if (!point) return null;
    const enemy = combat.spawnEnemy(point.x, point.y, type);
    if (!enemy) return null;
    state.spawned += 1;
    state.byType[type] = (state.byType[type] || 0) + 1;
    return enemy;
  }

  function pickEnemy(pool) {
    let total = 0;
    for (let i = 0; i < pool.length; i++) total += pool[i].weight;
    let roll = rng() * total;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) return pool[i].enemy;
    }
    return pool[pool.length - 1].enemy;
  }

  // 宝箱：按 CHEST_RULES 分两种来源，奖励与兜底金币都读表
  //   wave_chest（1:00 事件）：必掉当前武器核心 → 已持有/已进化则随机未拥有
  //   elite（精英死亡）：直接随机未拥有核心
  //   三个核心都没有（或规则指定）→ 转表里的 coinFallback 金币
  function openChest(source) {
    const rules = source === 'elite' ? chestRules.elite : chestRules.waveChest;
    const kind = source === 'elite' ? 'elite' : 'wave';
    state.chestOpened = true;
    const held = upgrade ? upgrade.state.cores : [];
    const current = weapons ? weapons.state.currentId : null;
    const evolved = function (id) { return weapons ? weapons.isEvolved(id) : false; };
    let target = null;
    if (kind === 'wave' && current && !evolved(current) && held.indexOf(current) < 0) {
      target = current;
    } else {
      const unowned = [];
      for (let i = 0; i < coreIds.length; i++) {
        if (held.indexOf(coreIds[i]) < 0 && !evolved(coreIds[i])) unowned.push(coreIds[i]);
      }
      if (unowned.length > 0) target = unowned[Math.floor(rng() * unowned.length)];
    }
    if (target && upgrade) {
      upgrade.state.cores.push(target);
      state.lastChest = { type: 'core', weapon: target, source: kind };
    } else {
      const coins = rules.coinFallback;
      player.state.coins = (player.state.coins || 0) + coins;
      state.lastChest = { type: 'coins', amount: coins, source: kind };
    }
    return state.lastChest;
  }

  // 精英死亡掉宝箱：每只精英按 CHEST_RULES.elite.perElite 开箱，与 1:00 宝箱同一入口
  function notifyKill(enemy) {
    const def = tables.enemy(enemy.state.type);
    if (!def || !def.dropChest) return null;
    const count = chestRules.elite.perElite;
    let chest = null;
    for (let i = 0; i < count; i++) {
      state.eliteChests += 1;
      chest = openChest('elite');
    }
    return chest;
  }

  function fireEvent(event) {
    if (event.type === 'spawn_elite') {
      for (let i = 0; i < event.count; i++) {
        if (spawnAt(event.enemy)) state.elites += 1;
      }
      return;
    }
    if (event.type === 'chest') {
      openChest('wave_chest');
      return;
    }
    if (event.type === 'boss_warning') {
      state.bossWarning = true;
      return;
    }
    if (event.type === 'spawn_boss') {
      if (event.clearMinions && rules.boss.clearMinionsAtSpawn) combat.clearMinions();
      spawnAt(event.enemy); // Boss HP 固定 1200，不套波次系数
      state.bossSpawned = true;
      state.bossWarning = false;
    }
  }

  function update(dt) {
    state.elapsed += dt;

    const index = bandAt(state.elapsed);
    if (index !== state.bandIndex) {
      state.bandIndex = index;
      state.bandId = index >= 0 ? bands[index].id : '';
      spawnAccum = 0;
    }

    while (state.eventIndex < events.length && state.elapsed >= events[state.eventIndex].at) {
      fireEvent(events[state.eventIndex]);
      state.eventIndex += 1;
    }

    const band = index >= 0 ? bands[index] : null;
    if (!band || band.spawnRate <= 0) {
      spawnAccum = 0;
      return;
    }
    // 同屏达上限：跳过本次刷怪、不排队
    if (combat.state.enemies.length >= band.maxAlive) {
      spawnAccum = 0;
      return;
    }
    spawnAccum += band.spawnRate * dt;
    while (spawnAccum >= 1) {
      if (combat.state.enemies.length >= band.maxAlive) {
        spawnAccum = 0;
        break;
      }
      if (!spawnAt(pickEnemy(band.pool))) break; // 池满：下帧再试
      spawnAccum -= 1;
    }
  }

  return {
    state: state,
    update: update,
    openChest: openChest,
    notifyKill: notifyKill
  };
}

module.exports = {
  createSpawner: createSpawner
};
