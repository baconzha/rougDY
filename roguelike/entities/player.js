'use strict';

const tuning = require('../core/tuning');
const createStats = require('../systems/stats').createStats;

function createPlayer(options) {
  const width = options.width;
  const height = options.height;
  const radius = tuning.player.radius;
  const stats = options.stats || createStats();

  const state = {
    x: width / 2,
    y: height / 2,
    radius: radius,
    moveX: 0,
    moveY: 0,
    facingX: 0,
    facingY: -1,
    hp: tuning.player.maxHp,
    maxHp: tuning.player.maxHp,
    shield: 0,
    shieldMax: 0,
    shieldTimer: 0,
    hurtFlash: 0,
    dashCd: 0,
    invincible: 0,
    dashing: false,
    dashLeft: 0,
    dashDirX: 0,
    dashDirY: 0
  };

  function clampToArena() {
    if (state.x < radius) state.x = radius;
    if (state.x > width - radius) state.x = width - radius;
    if (state.y < radius) state.y = radius;
    if (state.y > height - radius) state.y = height - radius;
  }

  function startDash(moveX, moveY) {
    if (state.dashCd > 0 || state.dashing) return false;
    let dirX = moveX;
    let dirY = moveY;
    const length = Math.sqrt(dirX * dirX + dirY * dirY);
    if (length < 0.000001) {
      // 没在移动时沿用上次移动方向（与瞄准解耦）
      dirX = state.facingX;
      dirY = state.facingY;
    } else {
      dirX /= length;
      dirY /= length;
    }
    state.dashDirX = dirX;
    state.dashDirY = dirY;
    state.dashing = true;
    state.dashLeft = tuning.dash.distance;
    state.dashCd = tuning.dash.cooldown;
    state.invincible = Math.max(state.invincible, tuning.dash.invincible);
    return true;
  }

  // 受击：无敌帧内直接忽略；先扣护盾再扣血；死亡结算留到 E1
  function takeDamage(amount) {
    if (state.invincible > 0 || state.hp <= 0) return false;
    let remain = amount;
    if (state.shield > 0) {
      const absorbed = Math.min(state.shield, remain);
      state.shield -= absorbed;
      remain -= absorbed;
    }
    if (remain > 0) state.hp = Math.max(0, state.hp - remain);
    state.invincible = Math.max(state.invincible, tuning.player.hitInvincible);
    state.hurtFlash = 0.15;
    state.shieldTimer = tuning.player.shieldRegenDelay;
    return true;
  }

  function addMaxHp(amount) {
    state.maxHp += amount;
    state.hp = Math.min(state.maxHp, state.hp + amount);
  }

  function addShield(amount) {
    state.shieldMax += amount;
    state.shield = state.shieldMax;
    state.shieldTimer = 0;
  }

  function update(dt, moveX, moveY, dashRequested) {
    if (state.dashCd > 0) state.dashCd = Math.max(0, state.dashCd - dt);
    if (state.invincible > 0) state.invincible = Math.max(0, state.invincible - dt);
    if (state.hurtFlash > 0) state.hurtFlash = Math.max(0, state.hurtFlash - dt);

    // 护盾：5 秒未受伤回满
    if (state.shieldTimer > 0) {
      state.shieldTimer = Math.max(0, state.shieldTimer - dt);
    } else if (state.shield < state.shieldMax) {
      state.shield = state.shieldMax;
    }

    // 纳米修复：每秒回血
    if (stats.values.regenPerSec > 0 && state.hp > 0 && state.hp < state.maxHp) {
      state.hp = Math.min(state.maxHp, state.hp + stats.values.regenPerSec * dt);
    }

    if (dashRequested) startDash(moveX, moveY);

    if (state.dashing) {
      const speed = tuning.dash.distance / tuning.dash.duration;
      const step = Math.min(speed * dt, state.dashLeft);
      state.x += state.dashDirX * step;
      state.y += state.dashDirY * step;
      state.dashLeft -= step;
      if (state.dashLeft <= 0.0001) {
        state.dashLeft = 0;
        state.dashing = false;
      }
    } else if (moveX !== 0 || moveY !== 0) {
      const length = Math.sqrt(moveX * moveX + moveY * moveY);
      state.facingX = moveX / length;
      state.facingY = moveY / length;
      const speed = tuning.player.moveSpeed * (1 + stats.values.moveSpeedPct);
      state.x += moveX * speed * dt;
      state.y += moveY * speed * dt;
    }

    state.moveX = moveX;
    state.moveY = moveY;
    clampToArena();
  }

  return {
    state: state,
    update: update,
    startDash: startDash,
    takeDamage: takeDamage,
    addMaxHp: addMaxHp,
    addShield: addShield
  };
}

module.exports = {
  createPlayer: createPlayer
};
