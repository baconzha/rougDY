'use strict';

// 教程提示条：单行、最长 3 秒、同一时间只有一条（AD-04 19.3）
// 提示层没有命中检测，app.js 也不给它路由触摸，等价于 pointer-events:none
// 文案取 GD-03 原文；仅首局显示（RG.tutorial.show 由 systems/tutorial.js 维护）

const theme = require('./theme');
const layout = require('./layout');
const assets = require('./assets');
const STEP = require('../core/loop').STEP;

const COLORS = theme.COLORS;
const TIP = layout.HUD.tip;

const TIPS = [
  { start: 0.5, end: 3.5, text: '按住屏幕拖动移动' },
  { start: 4.5, end: 7.5, text: '自动攻击，靠近敌人' },
  { start: 8.5, end: 11.5, text: '选一个，马上变强' }
];

const FADE = 0.2;

function activeTip(tick) {
  const elapsed = tick * STEP;
  for (let i = 0; i < TIPS.length; i++) {
    if (elapsed >= TIPS[i].start && elapsed <= TIPS[i].end) return TIPS[i];
  }
  return null;
}

function alphaOf(tip, tick) {
  const elapsed = tick * STEP;
  const inRatio = Math.min(1, (elapsed - tip.start) / FADE);
  const outRatio = Math.min(1, (tip.end - elapsed) / FADE);
  return Math.max(0, Math.min(1, Math.min(inRatio, outRatio)));
}

function render(ctx, viewport, RG) {
  if (RG.upgrade && RG.upgrade.active) return;
  if (!RG.tutorial || RG.tutorial.show !== true) return;
  const tip = activeTip(RG.tick || 0);
  if (!tip) return;

  ctx.save();
  ctx.globalAlpha = alphaOf(tip, RG.tick || 0);
  if (!assets.drawNineSlice(ctx, 'ui_tip_9s', TIP.x, TIP.y, TIP.w, TIP.h)) {
    theme.fillPanel(ctx, TIP.x, TIP.y, TIP.w, TIP.h, {
      fill: COLORS.PANEL,
      stroke: COLORS.NEON_CYAN,
      radius: 10
    });
    ctx.fillStyle = COLORS.NEON_CYAN;
    ctx.fillRect(TIP.x + 4, TIP.y + 12, 4, TIP.h - 24);
  } else {
    // 图集里的文字条是占位形状：整片盖成同一底色，再补回顶部高光与左侧强调条
    ctx.fillStyle = 'rgba(22, 11, 42, 0.96)';
    ctx.fillRect(TIP.x + 2, TIP.y + 2, TIP.w - 4, TIP.h - 4);
    ctx.fillStyle = 'rgba(124, 249, 255, 0.7)';
    ctx.fillRect(TIP.x + 24, TIP.y + 2, TIP.w - 48, 1);
    ctx.fillStyle = COLORS.NEON_CYAN;
    ctx.fillRect(TIP.x + 8, TIP.y + 12, 4, TIP.h - 24);
  }
  theme.drawText(ctx, tip.text, TIP.x + TIP.w / 2, TIP.y + TIP.h / 2 + 8, {
    size: 22,
    weight: 'bold',
    color: COLORS.TEXT
  });
  ctx.restore();
}

module.exports = {
  TIPS: TIPS,
  activeTip: activeTip,
  render: render,
  rect: TIP
};
