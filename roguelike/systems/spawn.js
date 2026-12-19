'use strict';

const tuning = require('../core/tuning');
const tables = require('../core/tables');

// CD-03 调试刷怪：只用于验证战斗闭环；正式波次表（data/waves.js）在 CD-08 接入

function createSpawner(options) {
  const combat = options.combat;
  const player = options.player;
  const width = options.width;
  const height = options.height;
  const config = tuning.spawn;
  const radius = tables.enemy('crawler').radius;

  let timer = 0;
  let spawned = 0;

  function pointAt(distance) {
    const angle = Math.random() * Math.PI * 2;
    let x = player.state.x + Math.cos(angle) * distance;
    let y = player.state.y + Math.sin(angle) * distance;
    x = Math.max(radius, Math.min(width - radius, x));
    y = Math.max(radius, Math.min(height - radius, y));
    return { x: x, y: y };
  }

  function spawnOne() {
    if (combat.state.enemies.length >= config.maxAlive) return;
    let point = null;
    for (let attempt = 0; attempt < config.retry; attempt++) {
      const distance = spawned === 0
        ? config.firstDistance
        : config.minDistance + Math.random() * (config.maxDistance - config.minDistance);
      point = pointAt(distance);
      const dx = point.x - player.state.x;
      const dy = point.y - player.state.y;
      // 夹到场地内后可能贴脸，重试，避免刷在玩家身上
      if (dx * dx + dy * dy > config.minPlayerDistance * config.minPlayerDistance) break;
    }
    combat.spawnEnemy(point.x, point.y, 'crawler');
    spawned += 1;
  }

  function update(dt) {
    timer -= dt;
    if (timer > 0) return;
    spawnOne();
    timer = config.interval;
  }

  return {
    update: update
  };
}

module.exports = {
  createSpawner: createSpawner
};
