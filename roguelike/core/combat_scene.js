'use strict';

const tuning = require('./tuning');

// CD-03 战斗场景：网格 + 玩家 + 爬虫血条；HUD / 摇杆 / 冲刺 / 伤害数字交给 ui/（P2）

function drawGrid(ctx, w, h) {
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 80) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 0; y <= h; y += 80) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();
}

function drawHealthBar(ctx, x, y, width, ratio, fill) {
  ctx.fillStyle = 'rgba(5, 3, 15, 0.75)';
  ctx.fillRect(x - width / 2, y, width, 6);
  ctx.fillStyle = fill;
  ctx.fillRect(x - width / 2, y, width * Math.max(0, Math.min(1, ratio)), 6);
}

function drawEnemies(ctx, enemies) {
  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i].state;
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    ctx.fillStyle = enemy.hitFlash > 0 ? '#FFFFFF' : '#FF5C7A';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 92, 122, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawHealthBar(ctx, enemy.x, enemy.y - enemy.radius - 14, 40, enemy.hp / enemy.maxHp, '#FF5C7A');
  }
}

function drawBullets(ctx, bullets) {
  if (bullets.length === 0) return;
  ctx.strokeStyle = '#FFE45C';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < bullets.length; i++) {
    const bullet = bullets[i];
    ctx.moveTo(bullet.x, bullet.y);
    ctx.lineTo(bullet.x - bullet.dirX * 18, bullet.y - bullet.dirY * 18);
  }
  ctx.stroke();
}

function drawPlayer(ctx, player) {
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.18)';
  ctx.fill();

  if (player.hurtFlash > 0) {
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 14, 0, Math.PI * 2);
    ctx.strokeStyle = '#FF5C7A';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else if (player.invincible > 0) {
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 14, 0, Math.PI * 2);
    ctx.strokeStyle = '#FF3D9A';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = '#00E5FF';
  ctx.fill();

  // 朝向缺口
  ctx.beginPath();
  ctx.arc(player.x + player.facingX * 8, player.y + player.facingY * 8, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#05030F';
  ctx.fill();
}

function drawGems(ctx, gems) {
  if (gems.length === 0) return;
  ctx.fillStyle = '#7CFF6B';
  for (let i = 0; i < gems.length; i++) {
    const gem = gems[i];
    const r = tuning.exp.gemRadius;
    ctx.beginPath();
    ctx.moveTo(gem.x, gem.y - r);
    ctx.lineTo(gem.x + r, gem.y);
    ctx.lineTo(gem.x, gem.y + r);
    ctx.lineTo(gem.x - r, gem.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWeaponAura(ctx, player, weapon) {
  if (weapon.mode !== 'orbit' || weapon.radius <= 0) return;
  ctx.beginPath();
  ctx.arc(player.x, player.y, weapon.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(124, 255, 107, 0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(124, 255, 107, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function render(ctx, viewport, state, world, alpha) {
  const w = viewport.width;
  const h = viewport.height;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05030F';
  ctx.fillRect(0, 0, viewport.canvasWidth, viewport.canvasHeight);
  ctx.setTransform(viewport.scale, 0, 0, viewport.scale, viewport.offsetX, viewport.offsetY);

  drawGrid(ctx, w, h);
  drawGems(ctx, world.upgrade.gems);
  drawEnemies(ctx, world.combat.enemies);
  drawBullets(ctx, world.combat.bullets);
  drawWeaponAura(ctx, world.player, state.weapon);
  drawPlayer(ctx, world.player);
}

module.exports = {
  render: render
};
