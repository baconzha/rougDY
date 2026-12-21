'use strict';

// 三选一面板：替换 core/levelup_scene.js 的占位实现；196×300 卡框三态（common/rare/epic）
// 只读 __RG.upgrade 快照（offered / offeredRarities / levels / active），不持有游戏状态
// 文案与数值来自 data/upgrades.js，业务层不出现卡池魔法数值

const theme = require('./theme');
const layout = require('./layout');
const assets = require('./assets');
const cards = require('../data/upgrades');

const COLORS = theme.COLORS;
const CARD = layout.CARDS;
const INNER = layout.CARD_LAYOUT;

const RARITY_COLORS = {
  common: '#8C7BA6',
  rare: COLORS.NEON_CYAN,
  epic: COLORS.NEON_MAG,
  evolution: '#FFD24A'
};

const RARITY_NAMES = {
  common: '普通',
  rare: '稀有',
  epic: '史诗',
  evolution: '进化'
};

function cardById(id) {
  for (let i = 0; i < cards.length; i++) {
    if (cards[i].id === id) return cards[i];
  }
  return null;
}

function cardCenters() {
  return layout.cardCenters();
}

function hitTest(x, y, count) {
  const total = Math.min(count === undefined ? CARD.count : count, CARD.count);
  for (let i = 0; i < total; i++) {
    const rect = layout.cardRect(i);
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
      return i;
    }
  }
  return -1;
}

function drawFrame(ctx, rect, rarity) {
  const color = RARITY_COLORS[rarity] || RARITY_COLORS.common;
  const name = 'ui_card_' + (RARITY_COLORS[rarity] ? rarity : 'common');
  if (assets.drawFrame(ctx, name, rect.x - INNER.bleed, rect.y - INNER.bleed)) return;

  theme.fillPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
    fill: COLORS.PANEL,
    stroke: color,
    lineWidth: rarity === 'common' ? 1 : 2,
    radius: 12
  });
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const lines = [];
  let line = '';
  for (let i = 0; i < text.length; i++) {
    const next = line + text.charAt(i);
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = text.charAt(i);
      if (lines.length >= maxLines) break;
    } else {
      line = next;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  return lines;
}

function drawCard(ctx, rect, card, rarity, level) {
  drawFrame(ctx, rect, rarity);
  const color = RARITY_COLORS[rarity] || RARITY_COLORS.common;
  const innerWidth = rect.w - INNER.padding * 2;
  const centerX = rect.x + rect.w / 2;

  // 图集卡框里的标题/说明是占位形状，先盖掉再写真实文案，避免双线重叠
  ctx.fillStyle = 'rgba(23, 11, 42, 0.96)';
  ctx.fillRect(rect.x + 12, rect.y + 154, rect.w - 24, 98);

  // 图标区 96×96 @ y48：图集未提供升级图标，先画可替换的占位底 + 首字
  const iconX = centerX - INNER.iconSize / 2;
  const iconY = rect.y + INNER.iconTop;
  theme.fillPanel(ctx, iconX, iconY, INNER.iconSize, INNER.iconSize, {
    fill: COLORS.PANEL_2,
    stroke: color,
    lineWidth: 1,
    radius: 10
  });
  theme.drawText(ctx, card.name.charAt(0), centerX, iconY + INNER.iconSize / 2 + 17, {
    size: 48,
    color: color
  });

  // 稀有度 + 等级
  theme.drawText(ctx, RARITY_NAMES[rarity] || '', rect.x + INNER.padding, rect.y + 32, {
    size: 16,
    align: 'left',
    color: color,
    outlineWidth: 3
  });
  theme.drawText(ctx, 'Lv ' + level + '/' + card.maxStack, rect.x + rect.w - INNER.padding,
    rect.y + 32, {
      size: 16,
      align: 'right',
      color: COLORS.TEXT_2,
      outlineWidth: 3
    });

  // 标题 26px
  theme.drawText(ctx, card.name, rect.x + INNER.padding, rect.y + INNER.titleBaseline, {
    size: 26,
    align: 'left',
    color: COLORS.TEXT
  });

  // 说明 18px，最多两行
  ctx.font = theme.font('normal', 18);
  ctx.textAlign = 'left';
  const lines = wrapLines(ctx, card.desc, innerWidth, INNER.descMaxLines);
  for (let i = 0; i < lines.length; i++) {
    theme.drawText(ctx, lines[i], rect.x + INNER.padding,
      rect.y + INNER.descBaseline + i * INNER.descLineHeight, {
        size: 18,
        weight: 'normal',
        align: 'left',
        color: COLORS.TEXT_2,
        outlineWidth: 3
      });
  }

  // 底部稀有度条 148×8
  const bar = INNER.rarityBar;
  const barX = rect.x + (rect.w - bar.w) / 2;
  const barY = rect.y + bar.y;
  ctx.fillStyle = COLORS.PANEL_2;
  ctx.fillRect(barX, barY, bar.w, bar.h);
  ctx.fillStyle = color;
  ctx.fillRect(barX, barY, bar.w, bar.h);
}

function render(ctx, viewport, RG) {
  const upgrade = RG.upgrade;
  if (!upgrade || !upgrade.active) return;

  ctx.fillStyle = 'rgba(18, 10, 32, 0.8)';
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  theme.drawText(ctx, '升级 Lv ' + upgrade.level, viewport.width / 2, 408, {
    size: 32,
    color: COLORS.TEXT,
    glow: true
  });
  theme.drawText(ctx, '选择一张强化', viewport.width / 2, 442, {
    size: 18,
    weight: 'normal',
    color: COLORS.TEXT_2,
    outlineWidth: 3
  });

  const levels = upgrade.levels || {};
  const offered = upgrade.offered || [];
  for (let i = 0; i < offered.length && i < CARD.count; i++) {
    const card = cardById(offered[i]);
    if (!card) continue;
    const rarity = (upgrade.offeredRarities && upgrade.offeredRarities[i]) || card.rarity;
    drawCard(ctx, layout.cardRect(i), card, rarity, levels[card.id] || 0);
  }
}

module.exports = {
  cardCenters: cardCenters,
  hitTest: hitTest,
  render: render
};
