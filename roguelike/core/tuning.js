'use strict';

// 非数据表常量：输入/占位 UI 几何、弹道表现、调试刷怪与视觉时长
// 角色、武器、敌人、升级、经验曲线等冻结数值全部读 data/*.js（经 core/tables.js），不在这里

module.exports = {
  // CD-05 对象池容量：启动即分配，运行期只复用；池满时跳过生成不崩
  pool: {
    enemies: 256,
    bullets: 512,
    gems: 256,
    damageNumbers: 40
  },
  // CD-05 空间网格：选型版 13 节 80px
  grid: {
    cellSize: 80
  },
  // 浮点比较统一容差：方向归一化 / 距离换算
  epsilon: 0.000001,
  player: {
    radius: 20 // px，data/characters.js 未给体型，占位
  },
  joystick: {
    radius: 60,
    deadZone: 8
  },
  // 链击最大距离：临时值 200px，避免链到视野外，待主策确认
  chainMaxDistance: 200,
  // 占位冲刺按钮几何：正式 UI 由 P2 的 ui/ 接管，这里只保证输入可命中
  dashButton: {
    x: 584,
    y: 1120,
    radius: 64
  },
  dash: {
    duration: 0.15 // s，冲刺位移时长（data 只给了距离/冷却/无敌）
  },
  projectile: {
    // data/weapons.js 没给弹速与弹体半径，先按可读弹道取占位
    speed: 1200, // px/s
    radius: 5, // px
    muzzleOffset: 6, // px，枪口相对玩家半径的外推距离
    multishotSpread: 0.12 // rad，弹道分裂每发间隔角度
  },
  combat: {
    contactPadding: 1, // px，接触判定容差
    enemyHitFlash: 0.12, // s
    playerHurtFlash: 0.15, // s
    damageNumber: {
      cap: 30,
      life: 0.6, // s
      riseSpeed: 60 // px/s
    }
  },
  exp: {
    gemRadius: 9, // px，宝石占位尺寸
    attractSpeed: 320, // px/s，吸附后的飞行速度（data 未给）
    collectPadding: 6 // px，贴到玩家半径内才算拾取
  },
  // CD-03 调试刷怪：只用于验证战斗闭环，正式波次表（data/waves.js）在 CD-08 接入
  spawn: {
    interval: 2.0, // s
    maxAlive: 12,
    firstDistance: 190, // px，第一只保证在射程内，便于 1 秒内击杀验收
    minDistance: 260,
    maxDistance: 380,
    minPlayerDistance: 120, // px，夹到场地内后距玩家不足则重试
    retry: 5 // 次，刷怪点重试上限
  }
};
