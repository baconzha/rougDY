'use strict';

const tuning = require('../core/tuning');
const createEnemy = require('../entities/enemy').createEnemy;

// 战斗编排：敌人追击、接触伤害；自动攻击与伤害数字在后续提交补齐

function createCombat(options) {
  const player = options.player;

  const state = {
    enemies: [],
    kills: 0,
    spawned: 0,
    damageDealt: 0
  };

  function spawnEnemy(x, y, type) {
    const enemy = createEnemy({ x: x, y: y, type: type });
    state.enemies.push(enemy);
    state.spawned += 1;
    return enemy;
  }

  function removeDeadEnemies() {
    const list = state.enemies;
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].state.dead) continue;
      list.splice(i, 1);
      state.kills += 1;
    }
  }

  function updateEnemies(dt) {
    const list = state.enemies;
    const playerState = player.state;
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      enemy.update(dt, playerState.x, playerState.y);

      const dx = enemy.state.x - playerState.x;
      const dy = enemy.state.y - playerState.y;
      const contactDistance = enemy.state.radius + playerState.radius + 1;
      if (dx * dx + dy * dy <= contactDistance * contactDistance) {
        // 无敌帧内 takeDamage 返回 false，不会连续掉血
        player.takeDamage(enemy.state.contactDamage);
      }
    }
  }

  function update(dt) {
    updateEnemies(dt);
    removeDeadEnemies();
  }

  return {
    state: state,
    update: update,
    spawnEnemy: spawnEnemy
  };
}

module.exports = {
  createCombat: createCombat
};
