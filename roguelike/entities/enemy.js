'use strict';

const tuning = require('../core/tuning');
const tables = require('../core/tables');

// 虚空爬虫：朝玩家直线移动，不做绕行；到达接触距离后停住，避免与玩家重叠
// 数值全部来自 data/enemies.js

let nextId = 1;

function createEnemy(options) {
  const type = options.type || 'crawler';
  const def = tables.enemy(type);
  const maxHp = options.hp || def.hp;

  const state = {
    id: nextId++,
    type: type,
    x: options.x,
    y: options.y,
    radius: def.radius,
    speed: def.speed,
    contactDamage: def.contactDmg,
    exp: def.exp,
    coin: def.coin,
    hp: maxHp,
    maxHp: maxHp,
    dead: false,
    hitFlash: 0,
    slowTimer: 0,
    slowFactor: 1,
    facingX: 0,
    facingY: 0
  };

  function update(dt, targetX, targetY, targetRadius) {
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);
    if (state.slowTimer > 0) {
      state.slowTimer = Math.max(0, state.slowTimer - dt);
      if (state.slowTimer === 0) state.slowFactor = 1;
    }

    const dx = targetX - state.x;
    const dy = targetY - state.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > 0.0001) {
      state.facingX = dx / distance;
      state.facingY = dy / distance;
    }

    const stopDistance = state.radius + (targetRadius || 0);
    if (distance > stopDistance) {
      const speed = state.speed * state.slowFactor;
      const step = Math.min(speed * dt, distance - stopDistance);
      state.x += state.facingX * step;
      state.y += state.facingY * step;
    }
  }

  // 冻结弹：减速取更强的一次，持续取更长
  function applySlow(factor, duration) {
    state.slowFactor = Math.min(state.slowFactor, 1 - factor);
    state.slowTimer = Math.max(state.slowTimer, duration);
  }

  function takeDamage(amount) {
    if (state.dead) return false;
    state.hp = Math.max(0, state.hp - amount);
    state.hitFlash = tuning.combat.enemyHitFlash;
    if (state.hp === 0) {
      state.dead = true;
      return true;
    }
    return false;
  }

  return {
    state: state,
    update: update,
    takeDamage: takeDamage,
    applySlow: applySlow
  };
}

module.exports = {
  createEnemy: createEnemy
};
