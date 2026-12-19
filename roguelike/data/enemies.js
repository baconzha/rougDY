// data/enemies.js —— [冻结 FROZEN v0.2] 策划（GD）唯一可写，程序只读消费
// 冻结：2026-12-19 用户审核通过，数值与字段结构锁定。改数值 → 记入 docs/GD-04-卡池权重与保底规则.md「变更记录」并升 v0.x；
//   改字段 → 走分工案 3.3 变更单（D6 结构 freeze 后需 P1 评估影响面）。
// 来源：A-开发计划-选型版.md 3.5 敌人与 Boss / 4.7 经验 / 4.6 金币 / 6.2（A 文档）基础 HP 与接触伤害
// 口径：
//   1) hp 是「基础 HP」，实际 HP = hp × (1 + 0.25 × 分钟数) × 波次系数（3.6，见 waves.js）。
//   2) exp / coin 为单只击杀产出；金币击杀记账、结算统一发放（3.2）。
//   3) kind 枚举：minion | elite | boss。
// 标注 [文档] = 文档明确给出；[待确认] = 文档未给，本批为假设值，需 GD 在 20 人测试前调。

module.exports = [
  {
    id: 'crawler',
    name: '虚空爬虫',
    kind: 'minion',
    desc: '直线追玩家，慢，基础经验',
    behavior: 'chase', // [文档] 3.5 直线追玩家
    hp: 20, // [文档] A 文档 6.2「敌人基础 HP：20」
    speed: 90, // [待确认] 3.5 未给速度，按玩家 220 的 41% 假设
    contactDmg: 8, // [文档] A 文档 6.2 敌人接触伤害 8
    radius: 14, // [待确认] 3.5 未给体型，按占位图 28×28 假设
    exp: 1, // [文档] 4.7
    coin: 1, // [文档] 4.6
    firstAppearSec: 0, // [文档] 3.5 0:00
    dropChest: false,
    ranged: null,
    abilities: []
  },
  {
    id: 'flyer',
    name: '飞掠者',
    kind: 'minion',
    desc: '快速冲刺，脆，制造紧张',
    behavior: 'charge', // [文档] 3.5 快速冲刺
    hp: 14, // [待确认] 3.5 只写「脆」，按 0.7 × 20 假设
    speed: 150, // [待确认] 3.5 未给速度，按玩家 220 的 68% 假设
    contactDmg: 8, // [文档] A 文档 6.2 敌人接触伤害 8
    radius: 12, // [待确认] 假设
    exp: 1, // [文档] 4.7 普通怪 1 XP
    coin: 1, // [文档] 4.6 普通怪 1 金币
    firstAppearSec: 30, // [文档] 3.5 0:30
    dropChest: false,
    ranged: null,
    abilities: [
      // [待确认] 3.5 未给冲刺参数，本批假设
      { type: 'dash', interval: 4, distance: 120, telegraph: 0.4 }
    ]
  },
  {
    id: 'heavy',
    name: '重甲虫',
    kind: 'minion',
    desc: '慢、厚、伤害高，需要走位',
    behavior: 'chase',
    hp: 60, // [待确认] 3.5 只写「厚」，按 3 × 20 假设
    speed: 60, // [待确认] 3.5 只写「慢」，按玩家 220 的 27% 假设
    contactDmg: 12, // [待确认] 3.5 只写「伤害高」，介于普通 8 与精英 15 之间
    radius: 22, // [待确认] 假设，需与普通怪有明显体型差（分工案 AD-06）
    exp: 2, // [待确认] 4.7 未单列重甲经验，按厚血怪 2 XP 假设
    coin: 2, // [待确认] 4.6 未单列，按 2 金币假设
    firstAppearSec: 90, // [文档] 3.5 1:30
    dropChest: false,
    ranged: null,
    abilities: []
  },
  {
    id: 'turret',
    name: '孢子炮台',
    kind: 'minion',
    desc: '停在 250 px 外发射慢弹，迫使移动',
    behavior: 'kite', // [文档] 3.5 停在 250 px 外
    hp: 25, // [待确认] 3.5 未给 HP，按 1.25 × 20 假设
    speed: 70, // [待确认] 3.5 未给移速，按走位保持距离假设
    contactDmg: 0, // [待确认] 3.5 未给接触伤害，按远程怪不接触假设
    radius: 18, // [待确认] 假设
    exp: 1, // [文档] 4.7 普通怪 1 XP
    coin: 1, // [文档] 4.6 普通怪 1 金币
    firstAppearSec: 60, // [文档] 3.5 1:00
    dropChest: false,
    keepDistance: 250, // [文档] 3.5 停在 250 px 外
    ranged: {
      projectileDmg: 6, // [文档] A 文档 6.2 远程弹伤害 6
      bulletSpeed: 150, // [待确认] 3.5 只写「慢弹」，假设
      interval: 2.0 // [待确认] 3.5 未给射速，假设
    },
    abilities: []
  },
  {
    id: 'guardian',
    name: '虚空守卫',
    kind: 'elite',
    desc: '径向弹幕 + 冲锋，掉宝箱',
    behavior: 'elite',
    hp: 200, // [待确认] 3.5 未给精英 HP，按 10 × 20 假设（约等于 1:30 时玩家 5 秒输出）
    speed: 85, // [待确认] 3.5 未给精英移速，假设
    contactDmg: 15, // [文档] A 文档 6.2 精英伤害 15
    radius: 30, // [待确认] 假设，需与普通怪有明确体型差
    exp: 8, // [文档] 4.7 精英 8 XP
    coin: 8, // [文档] 4.6 精英 8 金币
    firstAppearSec: 30, // [文档] 3.5 0:30 / 1:30 / 2:00
    dropChest: true, // [文档] 3.5 掉宝箱
    ranged: null,
    abilities: [
      // [待确认] 3.5 只写「径向弹幕 + 冲锋」，未给次数/间隔，本批假设
      { type: 'radial', interval: 3.5, count: 6 },
      { type: 'charge', interval: 8, telegraph: 0.6 }
    ]
  },
  {
    id: 'boss',
    name: '虚空吞噬者',
    kind: 'boss',
    desc: '三阶段：弹幕 / 冲锋 / 召唤',
    behavior: 'boss',
    hp: 1200, // [文档] 3.5 Boss 规格
    speed: 70, // [文档] 3.5 阶段 1–2 移速
    contactDmg: 20, // [文档] 3.5 接触伤害 20
    radius: 56, // [待确认] 3.5 未给体型，假设
    exp: 30, // [文档] 4.7 Boss 30 XP
    coin: 40, // [文档] 4.6 Boss 40 金币
    firstAppearSec: 180, // [文档] 3.5 / 3.6 3:00
    dropChest: false,
    ranged: null,
    abilities: [],
    phaseSwitchFreeze: 0.5, // [文档] 3.5 阶段切换 0.5 秒停帧 + 音效
    phases: [
      {
        id: 'p1',
        hpMax: 1.0,
        hpMin: 0.6, // [文档] 3.5 阶段 1：100–60%
        speed: 70, // [文档] 3.5
        radial: { interval: 4, count: 8 }, // [文档] 每 4 秒 8 发径向弹
        charge: { interval: 6, telegraph: 0.8 }, // [文档] 每 6 秒冲锋，0.8 秒预警
        summon: null,
        aoe: null
      },
      {
        id: 'p2',
        hpMax: 0.6,
        hpMin: 0.3, // [文档] 3.5 阶段 2：60–30%
        speed: 70, // [文档] 3.5 未改移速，沿用 70
        radial: { interval: 4, count: 12 }, // [文档] 径向弹变 12 发（间隔沿用 4 秒，[待确认]）
        charge: { interval: 6, telegraph: 0.8 }, // [待确认] 3.5 未写阶段 2 冲锋变化，沿用阶段 1
        summon: { interval: 10, count: 4, enemy: 'crawler' }, // [文档] 每 10 秒召唤 4 只爬虫
        aoe: null
      },
      {
        id: 'p3',
        hpMax: 0.3,
        hpMin: 0.0, // [文档] 3.5 阶段 3：<30%
        speed: 90, // [文档] 3.5 移速 90
        radial: { interval: 4, count: 12 }, // [待确认] 3.5 未写阶段 3 是否停弹幕，沿用 12 发
        charge: { interval: 4, telegraph: 0.8 }, // [文档] 冲锋每 4 秒
        summon: { interval: 10, count: 4, enemy: 'crawler' }, // [待确认] 3.5 未写阶段 3 是否继续召唤，沿用
        aoe: { interval: 8, telegraph: 1 } // [文档] A 文档 6.5 地面 AOE 每 8 秒；选型版只给 1 秒预警
      }
    ]
  }
];
