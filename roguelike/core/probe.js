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
    shield: 0,
    shieldMax: 0,
    dashCd: 0,
    invincible: 0,
    dashing: false
  },
  combat: {
    spawned: 0,
    aliveEnemies: 0,
    kills: 0,
    bullets: 0,
    bulletsFired: 0,
    damageDealt: 0,
    damageNumbers: 0,
    damageNumbersPeak: 0,
    lastDamage: 0,
    lastCrit: false,
    firstKillAt: null,
    nearestDistance: null
  },
  exp: {
    gems: 0,
    collected: 0,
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
    cardCenters: []
  },
  stats: {
    dmgPct: 0,
    fireRatePct: 0,
    critChance: 0,
    pierce: 0,
    projectiles: 0,
    moveSpeedPct: 0,
    maxHpAdd: 0,
    pickupRadiusPct: 0,
    regenPerSec: 0,
    shieldAdd: 0,
    frostChance: 0,
    explosiveChance: 0,
    weaponLevel: 0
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
