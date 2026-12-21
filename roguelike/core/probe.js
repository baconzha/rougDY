'use strict';

// 只读运行时探针：globalThis.__RG 只暴露快照，不暴露任何可改状态的方法

const MAX_EVENTS = 50;

const state = {
  version: '0.1.0',
  scene: 'boot',
  tick: 0,
  fps: 0,
  paused: false,
  run: null,
  player: {
    x: 0,
    y: 0,
    moveX: 0,
    moveY: 0,
    hp: 0,
    maxHp: 0,
    coins: 0,
    shield: 0,
    shieldMax: 0,
    dashCd: 0,
    dashCdMax: 0,
    invincible: 0,
    dashing: false
  },
  combat: {
    spawned: 0,
    aliveEnemies: 0,
    kills: 0,
    bullets: 0,
    foeBullets: 0,
    aoes: 0,
    bulletsFired: 0,
    damageDealt: 0,
    damageRaw: 0,
    damageNumbers: 0,
    damageNumbersPeak: 0,
    lastDamage: 0,
    lastCrit: false,
    firstKillAt: null,
    nearestDistance: null,
    bulletRange: 0,
    weaponRange: 0
  },
  exp: {
    gems: 0,
    collected: 0,
    merged: 0,
    nearestX: null,
    nearestY: null
  },
  upgrade: {
    active: false,
    level: 1,
    exp: 0,
    expToNext: 0,
    totalExp: 0,
    draws: 0,
    pityCounter: 0,
    offered: [],
    offeredRarities: [],
    lastChoice: null,
    maxedCards: [],
    cores: [],
    firstUpgradeAt: null,
    elapsed: 0,
    cardCenters: []
  },
  stats: {
    dmgPct: 0,
    attackSpeedPct: 0,
    movePct: 0,
    pickupPct: 0,
    critRateAdd: 0,
    pierceAdd: 0,
    arcChainAdd: 0,
    shieldRegenDelay: 0,
    hpRegenPerSec: 0,
    slowChance: 0,
    slowPct: 0,
    slowDuration: 0,
    projectileAdd: 0,
    arcRadiusPct: 0,
    explosiveChance: 0,
    explosiveRadius: 0,
    explosiveDmgPct: 0
  },
  // 实体坐标快照：供 ui/ 只读渲染，对象池复用，不暴露控制方法
  entities: {
    enemies: [],
    bullets: [],
    gems: [],
    damageNumbers: []
  },
  // 对象池与空间网格统计（只读）
  pools: {
    enemies: { size: 0, created: 0, active: 0, acquires: 0, releases: 0, exhausted: 0, peak: 0 },
    bullets: { size: 0, created: 0, active: 0, acquires: 0, releases: 0, exhausted: 0, peak: 0 },
    gems: { size: 0, created: 0, active: 0, acquires: 0, releases: 0, exhausted: 0, peak: 0 },
    damageNumbers: { size: 0, created: 0, active: 0, acquires: 0, releases: 0, exhausted: 0, peak: 0 }
  },
  grid: {
    cellSize: 0,
    cols: 0,
    rows: 0,
    inserted: 0,
    queries: 0,
    candidates: 0,
    lastCandidates: 0,
    maxCandidates: 0
  },
  perf: {
    updateMs: 0,
    maxUpdateMs: 0
  },
  // 调试开关（默认全关）：console 里可直接改 __RG.debug.*，不作为玩家功能
  debug: {
    weaponSwitch: false
  },
  weapon: {
    id: '',
    name: '',
    mode: 'projectile',
    level: 1,
    damage: 0,
    interval: 0,
    count: 0,
    range: 0,
    pierce: 0,
    radius: 0,
    chain: 0,
    spreadDeg: 0,
    maxLevel: 5,
    cooldown: 0,
    cooldownPct: 0,
    speedCapped: false,
    evolved: false,
    coreReady: false, // 持有对应核心且未进化
    canEvolve: false, // coreReady + 武器 Lv5，UI 用
    levels: {}
  },
  waves: {
    elapsed: 0,
    bandId: '',
    spawned: 0,
    elites: 0,
    chestOpened: false,
    chestType: null,
    chestWeapon: null,
    bossWarning: false
  },
  boss: {
    alive: false,
    hp: 0,
    maxHp: 0,
    pct: 0,
    phase: 0,
    frozen: false,
    charge: 'idle', // idle | telegraph | dash（UI 预警用）
    warning: false,
    x: 0,
    y: 0
  },
  input: {
    joystickActive: false,
    dirX: 0,
    dirY: 0,
    strength: 0
  },
  lastEvents: [],
  ads: { placement: null, lastResult: null },
  save: null
};

function mark(event, data) {
  state.lastEvents.push(data ? { event: event, data: data } : { event: event });
  if (state.lastEvents.length > MAX_EVENTS) state.lastEvents.shift();
}

if (!globalThis.__RG) {
  Object.defineProperty(globalThis, '__RG', {
    value: state,
    writable: false,
    enumerable: true,
    configurable: false
  });
}

module.exports = {
  state: state,
  mark: mark
};
