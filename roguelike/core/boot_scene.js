'use strict';

const tuning = require('./tuning');

// CD-02 临时占位画面：网格 + 玩家占位 + 摇杆 + 冲刺按钮，正式场景交给 ui/（P2）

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

function drawPlayer(ctx, player) {
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius + 6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 229, 255, 0.18)';
  ctx.fill();

  if (player.invincible > 0) {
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
  const ratio = Math.max(0, Math.min(1, player.dashCd / tuning.dash.cooldown));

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

function drawHud(ctx, w, h, state, player, alpha) {
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF3D9A';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('ROGUELIKE', w / 2, 120);

  ctx.fillStyle = '#E8F6FF';
  ctx.font = '24px sans-serif';
  ctx.fillText('tick ' + state.tick + '   fps ' + state.fps, w / 2, 170);
  ctx.fillText(
    'pos ' + Math.round(player.x) + ',' + Math.round(player.y) +
    '   dash ' + player.dashCd.toFixed(2) + '   inv ' + player.invincible.toFixed(2),
    w / 2, 205
  );
  ctx.fillText('WASD / 方向键移动 · 空格冲刺', w / 2, 250);

  ctx.fillStyle = 'rgba(232, 246, 255, 0.5)';
  ctx.font = '20px sans-serif';
  ctx.fillText('fixed 1/60 · alpha ' + alpha.toFixed(2), w / 2, h - 40);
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
  drawPlayer(ctx, world.player);
  drawDashButton(ctx, world.player);
  drawHud(ctx, w, h, state, world.player, alpha);
}

module.exports = {
  render: render
};
