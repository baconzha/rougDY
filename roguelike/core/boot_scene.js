'use strict';

// CD-01 临时占位画面：只验证渲染通路与探针，正式场景后续交给 ui/（P2）

function render(ctx, viewport, state, alpha) {
  const w = viewport.width;
  const h = viewport.height;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05030F';
  ctx.fillRect(0, 0, viewport.canvasWidth, viewport.canvasHeight);
  ctx.setTransform(viewport.scale, 0, 0, viewport.scale, viewport.offsetX, viewport.offsetY);

  // 80px 网格，和后续空间网格同尺度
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

  // 呼吸方块：尺寸随 tick 变化，截图对比即可证明逻辑在推进
  const phase = (state.tick % 120) / 120;
  const size = 80 + Math.sin(phase * Math.PI * 2) * 30;
  ctx.fillStyle = '#00E5FF';
  ctx.fillRect(w / 2 - size / 2, h / 2 - size / 2, size, size);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF3D9A';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('ROGUELIKE', w / 2, 300);

  ctx.fillStyle = '#E8F6FF';
  ctx.font = '32px sans-serif';
  ctx.fillText('BOOT OK', w / 2, 360);
  ctx.fillText('tick ' + state.tick, w / 2, 420);
  ctx.fillText('fps ' + state.fps, w / 2, 470);
  ctx.fillText('scene ' + state.scene, w / 2, 520);

  ctx.font = '26px sans-serif';
  ctx.fillStyle = 'rgba(232, 246, 255, 0.6)';
  ctx.fillText('fixed 1/60 · alpha ' + alpha.toFixed(2), w / 2, h - 120);
  ctx.textAlign = 'left';
}

module.exports = {
  render: render
};
