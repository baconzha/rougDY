'use strict';

const tuning = require('../core/tuning');
const tables = require('../core/tables');

// 虚空爬虫：朝玩家直线移动，不做绕行；到达接触距离后停住，避免与玩家重叠
// 数值全部来自 data/enemies.js；对象由对象池复用，reset 负责还原状态

let nextId = 1;

function createEnemy() {
  const state = {
    id: 0,
    type: 'crawler',
    x: 0,
    y: 0,
    radius: 0,
    speed: 0,
    contactDamage: 0,
    exp: 0,
    coin: 0,
    hp: 0,
    maxHp: 0,
    dead: true,
    hitFlash: 0,
    slowTimer: 0,
    slowFactor: 1,
    effectTick: -1,
    facingX: 0,
    facingY: 0,
    isBoss: false,
    phase: 0,
    phaseFreeze: 0,
    phaseFreezeDuration: 0,
    phases: null
  };

  function reset(x, y, type) {
    const id = type || 'crawler';
    const def = tables.enemy(id);
    state.id = nextId++;
    state.type = id;
    state.x = x;
    state.y = y;
    state.radius = def.radius;
    state.speed = def.speed;
    state.contactDamage = def.contactDmg;
    state.exp = def.exp;
    state.coin = def.coin;
    state.hp = def.hp;
    state.maxHp = def.hp;
    state.dead = false;
    state.hitFlash = 0;
    state.slowTimer = 0;
    state.slowFactor = 1;
    state.effectTick = -1;
    state.facingX = 0;
    state.facingY = 0;
    state.isBoss = def.kind === 'boss';
    state.phase = 0;
    state.phaseFreeze = 0;
    state.phaseFreezeDuration = def.phaseSwitchFreeze || 0;
    state.phases = def.phases || null;
    if (state.isBoss && state.phases && state.phases.length > 0) {
      state.speed = state.phases[0].speed;
    }
  }

  function update(dt, targetX, targetY, targetRadius) {
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);
    if (state.slowTimer > 0) {
      state.slowTimer = Math.max(0, state.slowTimer - dt);
      if (state.slowTimer === 0) state.slowFactor = 1;
    }
    // 阶段切换停帧：0.5 秒内不移动、不转向
    if (state.phaseFreeze > 0) {
      state.phaseFreeze = Math.max(0, state.phaseFreeze - dt);
      return;
    }

    const dx = targetX - state.x;
    const dy = targetY - state.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > tuning.epsilon) {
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
    // Boss 按 HP 比例切阶段（阈值读 data/enemies.js 的 phases.hpMax/hpMin），切阶段停帧
    if (state.isBoss && state.phases) {
      const ratio = state.hp / state.maxHp;
      for (let i = state.phases.length - 1; i >= 0; i--) {
        const phase = state.phases[i];
        if (ratio <= phase.hpMax && ratio > phase.hpMin) {
          if (i > state.phase) {
            state.phase = i;
            state.speed = phase.speed;
            state.phaseFreeze = state.phaseFreezeDuration;
          }
          break;
        }
      }
    }
    return false;
  }

  reset(0, 0, 'crawler');
  state.dead = true;

  return {
    state: state,
    reset: reset,
    update: update,
    takeDamage: takeDamage,
    applySlow: applySlow
  };
}

module.exports = {
  createEnemy: createEnemy
};
