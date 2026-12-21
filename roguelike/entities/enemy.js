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
    phases: null,
    attackTimers: {},
    charge: null, // { stage: 'telegraph'|'dash', timer, dirX, dirY }
    actions: [] // 本 tick 待 combat 处理的 Boss 技能（radial/summon/aoe）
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
    state.attackTimers = {};
    state.charge = null;
    state.actions.length = 0;
    if (state.isBoss && state.phases && state.phases.length > 0) {
      state.speed = state.phases[0].speed;
      ensureTimers(state.phases[0]);
    }
  }

  // Boss 技能计时器：每个阶段按 data 的 interval 独立倒计时
  const ATTACK_KEYS = ['radial', 'charge', 'summon', 'aoe'];
  function ensureTimers(phase) {
    for (let i = 0; i < ATTACK_KEYS.length; i++) {
      const key = ATTACK_KEYS[i];
      if (phase[key] && state.attackTimers[key] === undefined) {
        state.attackTimers[key] = phase[key].interval;
      }
    }
  }

  function moveToward(dt, targetX, targetY, targetRadius, dirX, dirY) {
    const stopDistance = state.radius + (targetRadius || 0);
    const dx = targetX - state.x;
    const dy = targetY - state.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const speed = state.speed * state.slowFactor;
    const step = Math.min(speed * dt, Math.max(0, distance - stopDistance));
    state.x += dirX * step;
    state.y += dirY * step;
  }

  // Boss 行为：追击 + 按阶段释放径向弹幕/冲锋/召唤/地面 AOE
  // 本模块只负责动作与意图，子弹/小怪/AOE 实体由 combat 生成（实体不持有池）
  function bossBehavior(dt, targetX, targetY, targetRadius) {
    if (state.charge) {
      state.charge.timer -= dt;
      if (state.charge.stage === 'telegraph') {
        if (state.charge.timer <= 0) {
          state.charge.stage = 'dash';
          state.charge.timer = tuning.boss.chargeDuration;
        }
        return; // 预警期间站桩，给玩家躲避窗口
      }
      const step = tuning.boss.chargeSpeed * dt;
      state.x += state.charge.dirX * step;
      state.y += state.charge.dirY * step;
      if (state.charge.timer <= 0) state.charge = null;
      return;
    }

    const dx = targetX - state.x;
    const dy = targetY - state.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > tuning.epsilon) {
      state.facingX = dx / distance;
      state.facingY = dy / distance;
    }
    moveToward(dt, targetX, targetY, targetRadius, state.facingX, state.facingY);

    const phase = state.phases[state.phase];
    if (!phase) return;
    ensureTimers(phase);
    for (let i = 0; i < ATTACK_KEYS.length; i++) {
      const key = ATTACK_KEYS[i];
      const cfg = phase[key];
      if (!cfg) continue;
      state.attackTimers[key] -= dt;
      if (state.attackTimers[key] > 0) continue;
      state.attackTimers[key] = cfg.interval;
      if (key === 'radial') {
        state.actions.push({ type: 'radial', count: cfg.count });
      } else if (key === 'charge') {
        state.charge = {
          stage: 'telegraph',
          timer: cfg.telegraph,
          dirX: state.facingX,
          dirY: state.facingY
        };
        state.actions.push({ type: 'charge' });
      } else if (key === 'summon') {
        state.actions.push({ type: 'summon', count: cfg.count, enemy: cfg.enemy });
      } else if (key === 'aoe') {
        state.actions.push({ type: 'aoe', telegraph: cfg.telegraph });
      }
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

    if (state.isBoss && state.phases) {
      bossBehavior(dt, targetX, targetY, targetRadius);
      return;
    }

    moveToward(dt, targetX, targetY, targetRadius, state.facingX, state.facingY);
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
            state.attackTimers = {}; // 新阶段技能重新计时
            state.charge = null;
            ensureTimers(phase);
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
