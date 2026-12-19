'use strict';

// CD-02/CD-03 临时数值集中地：GD-02 的 data/ 表落地后整体迁到 data/ 下，
// 业务代码只读这里，不再各自出现数字

module.exports = {
  player: {
    radius: 20,
    moveSpeed: 220, // px/s，以 720 逻辑宽为基准
    maxHp: 100, // 选型版 4.1
    hitInvincible: 0.5 // s，受击无敌帧
  },
  dash: {
    cooldown: 8, // s
    distance: 120, // px
    duration: 0.15, // s，冲刺位移时长
    invincible: 0.3 // s
  },
  joystick: {
    radius: 60,
    deadZone: 8
  },
  // 占位冲刺按钮几何：正式 UI 由 P2 的 ui/ 接管，这里只保证输入可命中
  dashButton: {
    x: 584,
    y: 1120,
    radius: 64
  },
  enemy: {
    // 虚空爬虫：直线追击，慢；HP 20 为 0 分钟基础值（选型版 3.6）
    crawler: {
      hp: 20,
      speed: 55, // px/s，选型版未给具体值，按「慢」取占位
      radius: 18,
      contactDamage: 8
    }
  },
  // 脉冲步枪（选型版 4.3）：单发、穿透 0；data/weapons.js 落地后迁移
  weapon: {
    pulse: {
      damage: 12,
      interval: 0.8, // s
      range: 520, // px
      bulletSpeed: 1200, // px/s，选型版未给具体值，按可读弹道取占位
      bulletRadius: 5,
      critChance: 0.05,
      critMultiplier: 1.5
    }
  },
  damageNumber: {
    cap: 30,
    life: 0.6, // s
    riseSpeed: 60 // px/s
  },
  // CD-03 调试刷怪：只用来验证战斗闭环，正式波次表（data/waves.js）后续替换
  spawn: {
    interval: 2.0, // s
    maxAlive: 12,
    firstDistance: 190, // px，第一只保证在射程内，便于 1 秒内击杀验收
    minDistance: 260,
    maxDistance: 380
  }
};
