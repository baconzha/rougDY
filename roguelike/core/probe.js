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
