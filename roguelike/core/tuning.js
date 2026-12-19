'use strict';

// CD-02/CD-03 临时数值集中地：GD-02 的 data/ 表落地后整体迁到 data/ 下，
// 业务代码只读这里，不再各自出现数字

module.exports = {
  player: {
    radius: 20,
    moveSpeed: 220, // px/s，以 720 逻辑宽为基准
    maxHp: 100, // 选型版 4.1
    hitInvincible: 0.5, // s，受击无敌帧
    shieldRegenDelay: 5 // s，护盾 5 秒未受伤回满（选型版 4.4）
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
    currentId: 'pulse',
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
  // CD-04 临时触发参数：选型版只给概率/范围，没给爆炸伤害，等 data/ 补
  proc: {
    explosiveRadius: 40, // 选型版 4.4
    explosiveDamage: 8, // 临时值
    frostSlow: 0.3, // 选型版 4.4：减速 30%
    frostDuration: 1, // s
    multishotSpread: 0.12 // rad，弹道分裂每发间隔角度（临时值）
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
  },
  // CD-04 经验与升级（选型版 4.7、3.3）：data/upgrades.js 未推送，先用临时表
  exp: {
    baseNeed: 8,
    needPerLevel: 5,
    gemValue: 1,
    gemRadius: 9,
    attractSpeed: 320, // px/s，吸附后的飞行速度
    pickupRadius: 80, // px，选型版 4.1 拾取半径
    collectPadding: 6 // px，贴到玩家半径内才算拾取
  },
  upgrade: {
    offerCount: 3,
    pityThreshold: 5, // 连续 5 次没出稀有及以上，下一次必出稀有
    rarityWeights: { common: 70, rare: 25, epic: 5 } // 选型版 4.4
  },
  // 临时卡池（18 张 = 4.4 的 15 张 + 3 张武器升级卡），字段与 data/upgrades.js 契约一致；
  // 主策推送升级表后整段迁到 data/upgrades.js，逻辑不改
  upgrades: [
    { id: 'power', name: '火力校准', desc: '伤害 +15%', rarity: 'common', weight: 100, maxStack: 5, apply: { dmgPct: 0.15 }, requireWeapon: null, isCore: false },
    { id: 'rapid', name: '射速超频', desc: '攻速 +12%', rarity: 'common', weight: 100, maxStack: 5, apply: { fireRatePct: 0.12 }, requireWeapon: null, isCore: false },
    { id: 'move', name: '推进器', desc: '移速 +8%', rarity: 'common', weight: 90, maxStack: 3, apply: { moveSpeedPct: 0.08 }, requireWeapon: null, isCore: false },
    { id: 'hp', name: '装甲板', desc: '最大 HP +20 并回复 20', rarity: 'common', weight: 90, maxStack: 5, apply: { maxHpAdd: 20 }, requireWeapon: null, isCore: false },
    { id: 'magnet', name: '拾取磁场', desc: '拾取半径 +25%', rarity: 'common', weight: 80, maxStack: 3, apply: { pickupRadiusPct: 0.25 }, requireWeapon: null, isCore: false },
    { id: 'weapon_pulse', name: '脉冲步枪强化', desc: '伤害 +15%', rarity: 'common', weight: 120, maxStack: 4, apply: { dmgPct: 0.15, weaponLevel: 1 }, requireWeapon: 'pulse', isCore: false },
    { id: 'crit', name: '暴击芯片', desc: '暴击率 +8%', rarity: 'rare', weight: 100, maxStack: 5, apply: { critChance: 0.08 }, requireWeapon: null, isCore: false },
    { id: 'pierce', name: '穿透模块', desc: '穿透 +1', rarity: 'rare', weight: 80, maxStack: 3, apply: { pierce: 1 }, requireWeapon: null, isCore: false },
    { id: 'shield', name: '护盾发生器', desc: '护盾 +15，5 秒未受伤回满', rarity: 'rare', weight: 60, maxStack: 3, apply: { shieldAdd: 15 }, requireWeapon: null, isCore: false },
    { id: 'regen', name: '纳米修复', desc: '每秒回 0.5 HP', rarity: 'rare', weight: 60, maxStack: 3, apply: { regenPerSec: 0.5 }, requireWeapon: null, isCore: false },
    { id: 'frost', name: '冻结弹', desc: '命中 10% 减速 30%，1 秒', rarity: 'rare', weight: 50, maxStack: 3, apply: { frostChance: 0.1 }, requireWeapon: null, isCore: false },
    { id: 'weapon_scatter', name: '散射炮强化', desc: '伤害 +15%', rarity: 'rare', weight: 80, maxStack: 4, apply: { dmgPct: 0.15, weaponLevel: 1 }, requireWeapon: 'scatter', isCore: false },
    { id: 'multishot', name: '弹道分裂', desc: '投射物 +1', rarity: 'epic', weight: 40, maxStack: 2, apply: { projectiles: 1 }, requireWeapon: null, isCore: false },
    { id: 'explosive', name: '爆炸弹', desc: '命中 15% 触发 40 范围伤害', rarity: 'epic', weight: 40, maxStack: 3, apply: { explosiveChance: 0.15 }, requireWeapon: null, isCore: false },
    { id: 'weapon_arc', name: '电弧环强化', desc: '伤害 +15%', rarity: 'epic', weight: 30, maxStack: 4, apply: { dmgPct: 0.15, weaponLevel: 1 }, requireWeapon: 'arc', isCore: false },
    { id: 'core_pulse', name: '超频芯片', desc: '解锁脉冲步枪进化', rarity: 'epic', weight: 30, maxStack: 1, apply: { core: 'pulse' }, requireWeapon: 'pulse', isCore: true },
    { id: 'core_scatter', name: '弹片扩容', desc: '解锁散射炮进化', rarity: 'epic', weight: 30, maxStack: 1, apply: { core: 'scatter' }, requireWeapon: 'scatter', isCore: true },
    { id: 'core_arc', name: '高压电容', desc: '解锁电弧环进化', rarity: 'epic', weight: 30, maxStack: 1, apply: { core: 'arc' }, requireWeapon: 'arc', isCore: true }
  ]
};
