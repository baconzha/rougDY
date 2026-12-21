'use strict';

const tuning = require('./tuning');

// CD-03 占位战斗画面：网格 + 玩家 + 爬虫血条 + 摇杆 + 冲刺按钮；正式场景交给 ui/（P2）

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

function drawDamageNumbers(ctx, numbers) {
  if (numbers.length === 0) return;
  ctx.textAlign = 'center';
  for (let i = 0; i < numbers.length; i++) {
    const number = numbers[i];
    ctx.globalAlpha = Math.max(0, Math.min(1, number.life / tuning.combat.damageNumber.life));
    ctx.fillStyle = number.crit ? '#FFD24A' : '#FFFFFF';
    ctx.font = number.crit ? 'bold 40px sans-serif' : 'bold 30px sans-serif';
    ctx.fillText(String(number.value), number.x, number.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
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

function drawJoystick(ctx, joystick) {
  if (!joystick.active) return;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, tuning.joystick.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(joystick.knobX, joystick.knobY, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.55)';
  ctx.fill();
}

function drawDashButton(ctx, player) {
  const button = tuning.dashButton;
  const ratio = Math.max(0, Math.min(1, player.dashCd / (player.dashCdMax || 1)));

  ctx.beginPath();
  ctx.arc(button.x, button.y, button.radius, 0, Math.PI * 2);
  ctx.fillStyle = ratio > 0 ? 'rgba(255, 61, 154, 0.12)' : 'rgba(255, 61, 154, 0.5)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 61, 154, 0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (ratio > 0) {
    ctx.beginPath();
    ctx.moveTo(button.x, button.y);
    ctx.arc(button.x, button.y, button.radius - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 61, 154, 0.28)';
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = ratio > 0 ? 'rgba(255, 255, 255, 0.55)' : '#FFD7EA';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(ratio > 0 ? player.dashCd.toFixed(1) : '冲刺', button.x, button.y + 11);
  ctx.textAlign = 'left';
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

function drawHud(ctx, w, h, state, world, alpha) {
  const player = world.player;
  const combat = world.combat;
  const upgrade = world.upgrade;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF3D9A';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('ROGUELIKE', w / 2, 120);

  ctx.fillStyle = '#E8F6FF';
  ctx.font = '24px sans-serif';
  ctx.fillText('tick ' + state.tick + '   fps ' + state.fps, w / 2, 170);
  ctx.fillText(
    'HP ' + Math.ceil(player.hp) + '/' + player.maxHp +
    '   护盾 ' + Math.ceil(player.shield) +
    '   击杀 ' + combat.kills +
    '   同屏 ' + combat.enemies.length,
    w / 2, 205
  );
  ctx.fillText(
    'Lv ' + upgrade.level +
    '   经验 ' + upgrade.exp + '/' + upgrade.expToNext +
    '   宝石 ' + upgrade.gems.length +
    '   伤害 ' + combat.lastDamage,
    w / 2, 240
  );
  ctx.fillText(
    '池 怪 ' + state.pools.enemies.active + '/' + state.pools.enemies.size +
    '   弹 ' + state.pools.bullets.active + '/' + state.pools.bullets.size +
    '   宝 ' + state.pools.gems.active + '/' + state.pools.gems.size,
    w / 2, 272
  );
  ctx.fillText(
    '网格 ' + state.grid.cellSize + 'px  插入 ' + state.grid.inserted +
    '  查询 ' + state.grid.queries + '  单帧 ' + state.perf.updateMs.toFixed(2) + 'ms',
    w / 2, 304
  );

  drawHealthBar(ctx, w / 2, 320, 360, player.hp / player.maxHp, '#00E5FF');
  drawHealthBar(ctx, w / 2, 332, 360, upgrade.exp / upgrade.expToNext, '#7CFF6B');

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 246, 255, 0.55)';
  ctx.font = '22px sans-serif';
  ctx.fillText(
    '武器 ' + (state.weapon.evolved ? '进化·' : '') + state.weapon.name + ' Lv' + state.weapon.level +
    '   伤害 ' + state.weapon.damage +
    '   ' + (state.weapon.mode === 'orbit' ? '半径 ' + state.weapon.radius : '射程 ' + state.weapon.range),
    w / 2, 372
  );
  ctx.fillText('WASD / 方向键移动 · 空格冲刺 · 自动索敌开火', w / 2, 404);

  ctx.fillStyle = 'rgba(232, 246, 255, 0.5)';
  ctx.font = '20px sans-serif';
  ctx.fillText('fixed 1/60 · alpha ' + alpha.toFixed(2), w / 2, h - 40);
  ctx.textAlign = 'left';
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

function drawBossBar(ctx, w, state) {
  const boss = state.boss;
  if (!boss || !boss.alive) return;
  const barW = w * 0.72;
  const x = (w - barW) / 2;
  const y = 300;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(x - 4, y - 4, barW + 8, 20);
  ctx.fillStyle = 'rgba(255, 78, 120, 0.9)';
  ctx.fillRect(x, y, barW * Math.max(0, Math.min(1, boss.pct || 0)), 12);
  ctx.strokeStyle = 'rgba(255, 210, 220, 0.8)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 4, y - 4, barW + 8, 20);
  ctx.fillStyle = 'rgba(255, 232, 238, 0.95)';
  ctx.font = '22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('虚空吞噬者  阶段 ' + boss.phase + (boss.frozen ? ' · 切换' : ''), w / 2, y - 12);
  ctx.textAlign = 'left';
}

function render(ctx, viewport, state, world, alpha) {
  const w = viewport.width;
  const h = viewport.height;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05030F';
  ctx.fillRect(0, 0, viewport.canvasWidth, viewport.canvasHeight);
  ctx.setTransform(viewport.scale, 0, 0, viewport.scale, viewport.offsetX, viewport.offsetY);

  drawGrid(ctx, w, h);
  drawJoystick(ctx, world.joystick);
  drawGems(ctx, world.upgrade.gems);
  drawEnemies(ctx, world.combat.enemies);
  drawBullets(ctx, world.combat.bullets);
  drawWeaponAura(ctx, world.player, state.weapon);
  drawPlayer(ctx, world.player);
  drawDamageNumbers(ctx, world.combat.damageNumbers);
  drawDashButton(ctx, world.player);
  drawBossBar(ctx, w, state);
  drawHud(ctx, w, h, state, world, alpha);
}

module.exports = {
  render: render
};
