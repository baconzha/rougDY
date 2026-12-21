'use strict';

// 战斗 HUD：只读 globalThis.__RG 快照，不持有任何游戏状态；触摸命中只提供几何查询
// 坐标与尺寸按 assets/art_style.md 19.2 / 8.5；条状组件用程序绘制（图集未出 ui_bar_* 整图）

const theme = require('./theme');
const layout = require('./layout');
const assets = require('./assets');
const weapons = require('../data/weapons');
const waveRules = require('../data/waves').WAVE_RULES;
const STEP = require('../core/loop').STEP;

const COLORS = theme.COLORS;
const HUD = layout.HUD;

function clamp01(value) {
  if (!(value > 0)) return 0;
  if (value > 1) return 1;
  return value;
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  return (minutes < 10 ? '0' : '') + minutes + ':' + (rest < 10 ? '0' : '') + rest;
}

function drawBar(ctx, rect, ratio, color, options) {
  const opts = options || {};
  ctx.fillStyle = COLORS.PANEL;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.fillStyle = color;
  ctx.fillRect(rect.x, rect.y, rect.w * clamp01(ratio), rect.h);
  ctx.strokeStyle = opts.stroke || COLORS.LINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
}

function drawHp(ctx, RG) {
  const rect = HUD.hp;
  const player = RG.player;
  const maxHp = player.maxHp || 1;
  drawBar(ctx, rect, player.hp / maxHp, COLORS.HP, { stroke: COLORS.MAG_DEEP });
  theme.drawText(ctx, Math.ceil(player.hp) + ' / ' + Math.ceil(maxHp), rect.x + rect.w - 10,
    rect.y + rect.h / 2 + 7, {
      size: 18,
      align: 'right',
      baseline: 'alphabetic',
      outlineWidth: 3
    });
}

function drawTimer(ctx, RG) {
  const rect = HUD.timer;
  if (!assets.drawNineSlice(ctx, 'ui_btn_9s', rect.x, rect.y, rect.w, rect.h)) {
    theme.fillPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
      fill: COLORS.PANEL,
      stroke: COLORS.CYAN_DEEP,
      radius: 6
    });
  }
  const elapsed = (RG.tick || 0) * STEP;
  const remaining = Math.max(0, waveRules.runLengthSec - elapsed);
  theme.drawText(ctx, formatClock(remaining), rect.x + rect.w / 2, rect.y + rect.h / 2 + 11, {
    size: 32,
    color: COLORS.TEXT
  });
}

function drawWeaponSlots(ctx, RG) {
  const weapon = RG.weapon || {};
  const levels = weapon.levels || {};
  const slot = HUD.weapon.slot;
  for (let i = 0; i < HUD.weapon.count && i < weapons.length; i++) {
    const def = weapons[i];
    const x = HUD.weapon.x + i * (slot + HUD.weapon.gap);
    const y = HUD.weapon.y;
    const owned = weapon.id === def.id || levels[def.id] > 0;
    const current = weapon.id === def.id;

    ctx.save();
    ctx.globalAlpha = current ? 1 : 0.6;
    if (!assets.drawNineSlice(ctx, 'ui_btn_9s', x, y, slot, slot)) {
      theme.fillPanel(ctx, x, y, slot, slot, {
        fill: COLORS.PANEL,
        stroke: current ? COLORS.NEON_CYAN : COLORS.LINE,
        radius: 6
      });
    }
    assets.drawFrame(ctx, 'ui_icon_weapon', x + 6, y + 6, slot - 12, slot - 12);

    if (owned) {
      const level = levels[def.id] || 1;
      theme.drawText(ctx, 'Lv' + level, x + slot - 3, y + slot - 3, {
        size: 12,
        align: 'right',
        color: current ? COLORS.CYAN_LIGHT : COLORS.TEXT_2,
        outlineWidth: 3
      });
    }
    ctx.restore();
  }
}

function drawPause(ctx, RG) {
  const rect = HUD.pause;
  const paused = RG.paused === true;
  const frame = paused ? 'ui_btn_icon_pressed' : 'ui_btn_icon_normal';
  if (!assets.drawFrame(ctx, frame, rect.x, rect.y, rect.w, rect.h)) {
    theme.fillPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
      fill: COLORS.PANEL_2,
      stroke: COLORS.NEON_CYAN,
      radius: 12
    });
  }
  if (paused) {
    // 暂停中显示「继续」三角，避免新增文案
    ctx.beginPath();
    ctx.moveTo(rect.x + 36, rect.y + 28);
    ctx.lineTo(rect.x + 36, rect.y + 68);
    ctx.lineTo(rect.x + 68, rect.y + 48);
    ctx.closePath();
    ctx.fillStyle = COLORS.CYAN_LIGHT;
    ctx.fill();
  } else {
    assets.drawFrame(ctx, 'ui_icon_pause', rect.x + 16, rect.y + 16, 64, 64);
  }
}

function drawXp(ctx, RG) {
  const rect = HUD.xp;
  const upgrade = RG.upgrade || {};
  const need = upgrade.expToNext || 1;
  drawBar(ctx, rect, upgrade.exp / need, COLORS.XP, { stroke: COLORS.LINE });
  if (assets.isReady()) {
    assets.drawFrame(ctx, 'ui_icon_xp', rect.x - 2, rect.y - 18, 28, 28);
  }
}

function drawJoystick(ctx, RG) {
  const input = RG.input || {};
  if (!input.joystickActive) return;
  const radius = HUD.joystick.radius;
  const knob = HUD.joystick.knob;

  ctx.beginPath();
  ctx.arc(input.originX, input.originY, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18, 10, 32, 0.35)';
  ctx.fill();
  ctx.strokeStyle = COLORS.JOYSTICK_RING;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(input.knobX, input.knobY, knob, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(34, 16, 56, 0.85)';
  ctx.fill();
  ctx.strokeStyle = COLORS.NEON_CYAN;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawDash(ctx, RG) {
  const rect = HUD.dash;
  const player = RG.player || {};
  const max = player.dashCdMax || 0;
  const ratio = max > 0 ? clamp01(player.dashCd / max) : 0;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const radius = rect.w / 2;

  theme.fillPanel(ctx, rect.x, rect.y, rect.w, rect.h, {
    fill: 'rgba(34, 16, 56, 0.6)',
    stroke: COLORS.NEON_MAG,
    radius: radius
  });

  if (ratio > 0) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.closePath();
    ctx.fillStyle = 'rgba(90, 75, 112, 0.55)';
    ctx.fill();

    // 冷却环外扩 6px，弧长 = 剩余冷却比例
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.strokeStyle = COLORS.DISABLED;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  theme.drawText(ctx, ratio > 0 ? player.dashCd.toFixed(1) : '冲刺', cx, cy + 8, {
    size: ratio > 0 ? 26 : 22,
    color: ratio > 0 ? COLORS.DISABLED : COLORS.MAG_LIGHT
  });
}

function render(ctx, viewport, RG) {
  assets.load();

  if (RG.paused === true) {
    ctx.fillStyle = 'rgba(18, 10, 32, 0.8)';
    ctx.fillRect(0, 0, viewport.width, viewport.height);
  }

  ctx.save();
  if (RG.upgrade && RG.upgrade.active) ctx.globalAlpha = 0.4;
  drawXp(ctx, RG);
  drawHp(ctx, RG);
  drawTimer(ctx, RG);
  drawWeaponSlots(ctx, RG);
  drawPause(ctx, RG);
  drawJoystick(ctx, RG);
  drawDash(ctx, RG);
  ctx.restore();
}

function hitTestPause(x, y) {
  const rect = HUD.pause;
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

module.exports = {
  render: render,
  hitTestPause: hitTestPause
};
