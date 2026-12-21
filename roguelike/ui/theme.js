'use strict';

// UI 主题：色值与字体只按 assets/art_style.md 第 2 / 8.3 节取值，不改玩法数值

const COLORS = {
  BG_0: '#07040F',
  BG_1: '#0B0614',
  PANEL: '#170B2A',
  PANEL_2: '#221038',
  LINE: '#2E1B4D',
  MASK: '#120A20',
  NEON_CYAN: '#00E5FF',
  CYAN_LIGHT: '#7CF9FF',
  CYAN_DEEP: '#0091A8',
  NEON_MAG: '#FF2E9A',
  MAG_LIGHT: '#FF86C8',
  MAG_DEEP: '#B3125F',
  TEXT: '#F2FBFF',
  TEXT_2: '#A78FC9',
  DISABLED: '#5A4B70',
  OUTLINE: '#05020A',
  HP: '#FF3B4E',
  SHIELD: '#4D8BFF',
  XP: '#2BFFC6',
  GOLD: '#FFC53D',
  WARN: '#FF7A1A',
  HEAL: '#63FF8A',
  JOYSTICK_RING: '#3A2657'
};

// 系统字体：iOS PingFang / Android Roboto，不自绘、不嵌字库
function font(weight, size) {
  return (weight || 'normal') + ' ' + size + 'px sans-serif';
}

// 深底文字：2px 描边（lineWidth 4 即外侧 2px），可选低透明度外发光
function drawText(ctx, text, x, y, options) {
  const opts = options || {};
  const size = opts.size || 22;
  ctx.font = font(opts.weight || 'bold', size);
  ctx.textAlign = opts.align || 'center';
  ctx.textBaseline = opts.baseline || 'alphabetic';

  if (opts.glow) {
    ctx.save();
    ctx.globalAlpha = opts.glowAlpha === undefined ? 0.12 : opts.glowAlpha;
    ctx.strokeStyle = opts.color || COLORS.TEXT;
    ctx.lineWidth = size * 0.45;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
    ctx.restore();
  }

  if (opts.outline !== false) {
    ctx.strokeStyle = opts.outlineColor || COLORS.OUTLINE;
    ctx.lineWidth = opts.outlineWidth || 4;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }

  ctx.fillStyle = opts.color || COLORS.TEXT;
  ctx.fillText(text, x, y);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

// 图集未就绪时的兜底面板，保证 UI 不空白、不抛错
function fillPanel(ctx, x, y, w, h, options) {
  const opts = options || {};
  ctx.fillStyle = opts.fill || COLORS.PANEL;
  roundRectPath(ctx, x, y, w, h, opts.radius === undefined ? 8 : opts.radius);
  ctx.fill();
  ctx.strokeStyle = opts.stroke || COLORS.LINE;
  ctx.lineWidth = opts.lineWidth || 1;
  ctx.stroke();
}

module.exports = {
  COLORS: COLORS,
  font: font,
  drawText: drawText,
  roundRectPath: roundRectPath,
  fillPanel: fillPanel
};
