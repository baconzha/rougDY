'use strict';

// atlas_ui_01 帧矩形：与 assets/sprites/atlas_ui_01.json / manifest.json 逐项一致
// 小游戏运行时不保证能 require JSON，这里只登记 UI 实际用到的帧，改图集时需同步本表

const IMAGE = 'assets/sprites/atlas_ui_01.png';

const FRAMES = {
  ui_panel_9s: { x: 810, y: 714, w: 96, h: 96, slice: 24 },
  ui_card_9s: { x: 814, y: 814, w: 80, h: 80, slice: 16 },
  ui_btn_9s: { x: 566, y: 914, w: 72, h: 72, slice: 20 },
  ui_btn_icon_normal: { x: 910, y: 714, w: 96, h: 96 },
  ui_btn_icon_pressed: { x: 2, y: 814, w: 96, h: 96 },
  ui_btn_icon_disabled: { x: 102, y: 814, w: 96, h: 96 },
  ui_icon_hp: { x: 642, y: 914, w: 48, h: 48 },
  ui_icon_xp: { x: 694, y: 914, w: 48, h: 48 },
  ui_icon_coin: { x: 746, y: 914, w: 48, h: 48 },
  ui_icon_pause: { x: 798, y: 914, w: 48, h: 48 },
  ui_icon_weapon: { x: 850, y: 914, w: 48, h: 48 },
  ui_card_common: { x: 2, y: 2, w: 208, h: 312 },
  ui_card_rare: { x: 214, y: 2, w: 208, h: 312 },
  ui_card_epic: { x: 426, y: 2, w: 208, h: 312 },
  ui_tip_9s: { x: 2, y: 914, w: 560, h: 72, slice: 24 }
};

module.exports = {
  IMAGE: IMAGE,
  FRAMES: FRAMES
};
