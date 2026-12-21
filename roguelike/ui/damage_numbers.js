'use strict';

// 伤害数字：系统字体渲染，不使用图集数字；普通 / 暴击两套样式按 art_style 20.4
// 只读 __RG.entities.damageNumbers 快照（含 life / lifeMax）

const theme = require('./theme');

const COLORS = theme.COLORS;

function render(ctx, viewport, RG) {
  const list = RG.entities && RG.entities.damageNumbers;
  if (!list || list.length === 0) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < list.length; i++) {
    const number = list[i];
    const lifeMax = number.lifeMax || 1;
    const alpha = Math.max(0, Math.min(1, number.life / lifeMax));
    if (alpha <= 0) continue;

    const size = number.crit ? 40 : 30;
    ctx.globalAlpha = alpha;
    ctx.font = theme.font('bold', size);

    if (number.crit) {
      // 暴击：品红外发光 → 深品红描边 → 亮品红填充（三层，符合发光上限）
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 46, 154, 0.28)';
      ctx.lineWidth = 10;
      ctx.strokeText(String(number.value), number.x, number.y);
      ctx.strokeStyle = COLORS.MAG_DEEP;
      ctx.lineWidth = 4;
      ctx.strokeText(String(number.value), number.x, number.y);
      ctx.fillStyle = COLORS.MAG_LIGHT;
      ctx.fillText(String(number.value), number.x, number.y);
    } else {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = COLORS.OUTLINE;
      ctx.lineWidth = 4;
      ctx.strokeText(String(number.value), number.x, number.y);
      ctx.fillStyle = COLORS.TEXT;
      ctx.fillText(String(number.value), number.x, number.y);
    }
  }

  ctx.restore();
}

module.exports = {
  render: render
};
