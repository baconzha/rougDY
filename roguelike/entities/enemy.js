'use strict';

const tuning = require('../core/tuning');

// 虚空爬虫：朝玩家直线移动，不做绕行；到达接触距离后停住，避免与玩家重叠

let nextId = 1;

function createEnemy(options) {
  const type = options.type || 'crawler';
  const config = tuning.enemy[type];
  const maxHp = options.hp || config.hp;

  const state = {
    id: nextId++,
    type: type,
    x: options.x,
    y: options.y,
    radius: config.radius,
    speed: config.speed,
    contactDamage: config.contactDamage,
    hp: maxHp,
    maxHp: maxHp,
    dead: false,
    hitFlash: 0,
    facingX: 0,
    facingY: 0
  };

  function update(dt, targetX, targetY) {
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);

    const dx = targetX - state.x;
    const dy = targetY - state.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > 0.0001) {
      state.facingX = dx / distance;
      state.facingY = dy / distance;
    }

    const stopDistance = state.radius + tuning.player.radius;
    if (distance > stopDistance) {
      const step = Math.min(state.speed * dt, distance - stopDistance);
      state.x += state.facingX * step;
      state.y += state.facingY * step;
    }
  }

  function takeDamage(amount) {
    if (state.dead) return false;
    state.hp = Math.max(0, state.hp - amount);
    state.hitFlash = 0.12;
    if (state.hp === 0) {
      state.dead = true;
      return true;
    }
    return false;
  }

  return {
    state: state,
    update: update,
    takeDamage: takeDamage
  };
}

module.exports = {
  createEnemy: createEnemy
};
