'use strict';

// CD-04 三选一占位面板：几何与绘制都先放这里，正式 UI 由 P2 的 ui/ 接管
// 只读 world.upgrade 的快照，不持有任何游戏状态

const CARD_WIDTH = 600;
const CARD_HEIGHT = 180;
const CARD_GAP = 30;
const CARD_TOP = 450;
const CARD_CENTER_X = 360;

const RARITY_COLORS = { common: '#9AA7B8', rare: '#4DA3FF', epic: '#C46BFF' };
const RARITY_NAMES = { common: '普通', rare: '稀有', epic: '史诗' };

function cardCenters() {
  const centers = [];
  for (let i = 0; i < 3; i++) {
    centers.push([CARD_CENTER_X, CARD_TOP + CARD_HEIGHT / 2 + i * (CARD_HEIGHT + CARD_GAP)]);
  }
  return centers;
}

function hitTest(x, y) {
  const centers = cardCenters();
  for (let i = 0; i < centers.length; i++) {
    const cx = centers[i][0];
    const cy = centers[i][1];
    if (x >= cx - CARD_WIDTH / 2 && x <= cx + CARD_WIDTH / 2 &&
        y >= cy - CARD_HEIGHT / 2 && y <= cy + CARD_HEIGHT / 2) {
      return i;
    }
  }
  return -1;
}

function drawCard(ctx, card, centerY, levels, alpha) {
  const left = CARD_CENTER_X - CARD_WIDTH / 2;
  const top = centerY - CARD_HEIGHT / 2;
  const color = RARITY_COLORS[card.rarity] || RARITY_COLORS.common;

  ctx.globalAlpha = 0.92;
  ctx.fillStyle = 'rgba(10, 8, 24, 0.94)';
  ctx.fillRect(left, top, CARD_WIDTH, CARD_HEIGHT);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.strokeRect(left, top, CARD_WIDTH, CARD_HEIGHT);

  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(RARITY_NAMES[card.rarity] || '', left + 24, top + 38);

  ctx.fillStyle = '#E8F6FF';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(card.name, left + 24, top + 86);

  ctx.fillStyle = 'rgba(232, 246, 255, 0.75)';
  ctx.font = '24px sans-serif';
  ctx.fillText(card.desc, left + 24, top + 126);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(232, 246, 255, 0.6)';
  ctx.font = '22px sans-serif';
  ctx.fillText('Lv ' + (levels[card.id] || 0) + '/' + card.maxStack, left + CARD_WIDTH - 24, top + 38);
  ctx.textAlign = 'left';
}

function render(ctx, viewport, upgrade, stats, alpha) {
  const w = viewport.width;
  const h = viewport.height;

  ctx.fillStyle = 'rgba(5, 3, 15, 0.72)';
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF3D9A';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('升级 Lv ' + upgrade.level, w / 2, 390);

  ctx.fillStyle = 'rgba(232, 246, 255, 0.7)';
  ctx.font = '24px sans-serif';
  ctx.fillText('选择一张强化 · 点击卡牌', w / 2, 434);

  const centers = cardCenters();
  for (let i = 0; i < upgrade.offered.length && i < centers.length; i++) {
    drawCard(ctx, upgrade.offered[i], centers[i][1], upgrade.levels, alpha);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 246, 255, 0.45)';
  ctx.font = '20px sans-serif';
  ctx.fillText('伤害 +' + Math.round(stats.values.dmgPct * 100) + '%  攻速 +' +
    Math.round(stats.values.fireRatePct * 100) + '%  移速 +' +
    Math.round(stats.values.moveSpeedPct * 100) + '%', w / 2, h - 150);
  ctx.textAlign = 'left';
}

module.exports = {
  cardCenters: cardCenters,
  hitTest: hitTest,
  render: render
};
