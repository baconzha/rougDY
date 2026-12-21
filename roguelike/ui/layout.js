'use strict';

// UI 几何：全部来自 assets/art_style.md 第 19.2 节 AD-04 HUD 线框与第 8.6 节卡片规格
// 只放容器坐标/尺寸，不放玩法数值；玩法数值仍读 data/*.js

const CORE_BAND = { top: 427, bottom: 860 };

const HUD = {
  hp: { x: 40, y: 108, w: 320, h: 28 },
  timer: { x: 380, y: 104, w: 148, h: 44 },
  pause: { x: 592, y: 96, w: 96, h: 96 },
  weapon: { x: 40, y: 156, slot: 44, gap: 8, count: 3 },
  xp: { x: 32, y: 1148, w: 656, h: 12 },
  tip: { x: 80, y: 300, w: 560, h: 72 },
  joystick: { x: 60, y: 940, w: 180, h: 180, radius: 60, knob: 26 },
  dash: { x: 592, y: 972, w: 96, h: 96 }
};

const CARDS = {
  x: 42,
  y: 480,
  w: 196,
  h: 300,
  gap: 24,
  count: 3
};

const CARD_LAYOUT = {
  iconTop: 48,
  iconSize: 96,
  titleBaseline: 178,
  descBaseline: 214,
  descLineHeight: 20,
  descMaxLines: 2,
  rarityBar: { w: 148, h: 8, y: 264 },
  padding: 16,
  bleed: 6
};

function rectRight(rect) {
  return rect.x + rect.w;
}

function rectBottom(rect) {
  return rect.y + rect.h;
}

function intersects(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// 两个轴上的包围盒间距（相交时为 0），用于验收「与数值条间距 ≥12px」
function gapBetween(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), 0);
  const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h), 0);
  return Math.max(dx, dy);
}

function cardRect(index) {
  return {
    x: CARDS.x + index * (CARDS.w + CARDS.gap),
    y: CARDS.y,
    w: CARDS.w,
    h: CARDS.h
  };
}

function cardCenters() {
  const centers = [];
  for (let i = 0; i < CARDS.count; i++) {
    const rect = cardRect(i);
    centers.push([rect.x + rect.w / 2, rect.y + rect.h / 2]);
  }
  return centers;
}

module.exports = {
  CORE_BAND: CORE_BAND,
  HUD: HUD,
  CARDS: CARDS,
  CARD_LAYOUT: CARD_LAYOUT,
  rectRight: rectRight,
  rectBottom: rectBottom,
  intersects: intersects,
  gapBetween: gapBetween,
  cardRect: cardRect,
  cardCenters: cardCenters
};
