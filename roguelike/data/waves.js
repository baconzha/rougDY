// data/waves.js —— [冻结 FROZEN v0.3]（12-19 冻结 / 12-22 新增 CHEST_RULES）—— 策划（GD）唯一可写，程序只读消费
// 冻结：2026-12-19 用户审核通过，数值与字段结构锁定。改数值 → 记入 docs/GD-04-卡池权重与保底规则.md「变更记录」并升 v0.x；
//   改字段 → 走分工案 3.3 变更单（D6 结构 freeze 后需 P1 评估影响面）。
// 来源：A-开发计划-选型版.md 3.6 波次 / 2.1 一局 3 分钟节奏 / 3.5 精英与 Boss
// 口径：
//   1) 每个 band 的时间区间为左闭右开 [startSec, endSec)，单位秒，一局总长 180 秒 + Boss 战。
//   2) spawnRate 单位「只/秒」；maxAlive 为同屏上限，达到上限跳过本次刷怪、不排队（3.6）。
//   3) hpScale 只是波次系数，实际 HP = 敌人 hp × (1 + 0.25 × 分钟数) × hpScale（3.6）。
//   4) pool 为刷怪权重，同一 band 内按权重归一化抽取；[待确认] 文档只给「新增」不给权重，本批为假设。
// 标注 [文档] = 文档明确给出；[待确认] = 文档未给，本批为假设值。

module.exports = [
  {
    id: 'w1',
    startSec: 0, // [文档] 3.6 0:00–0:30
    endSec: 30,
    spawnRate: 1.2, // [文档] 1.2 /s
    maxAlive: 40, // [文档] 同屏上限 40
    hpScale: 1.0, // [文档] HP 系数 1.00
    newEnemies: [], // [文档] 无新增（爬虫为开局即有）
    pool: [
      { enemy: 'crawler', weight: 100 } // [文档] 只有爬虫
    ],
    events: []
  },
  {
    id: 'w2',
    startSec: 30, // [文档] 3.6 0:30–1:00
    endSec: 60,
    spawnRate: 2.0, // [文档]
    maxAlive: 70, // [文档]
    hpScale: 1.15, // [文档]
    newEnemies: ['flyer'], // [文档] 新增飞掠者
    pool: [
      { enemy: 'crawler', weight: 75 }, // [待确认] 权重假设
      { enemy: 'flyer', weight: 25 } // [待确认] 权重假设
    ],
    events: [
      // [文档] 3.5 第一只精英「虚空守卫」0:30，掉宝箱
      { at: 30, type: 'spawn_elite', enemy: 'guardian', count: 1, dropChest: true }
    ]
  },
  {
    id: 'w3',
    startSec: 60, // [文档] 3.6 1:00–1:30
    endSec: 90,
    spawnRate: 2.8, // [文档]
    maxAlive: 100, // [文档]
    hpScale: 1.35, // [文档]
    newEnemies: ['turret'], // [文档] 新增孢子炮台
    pool: [
      { enemy: 'crawler', weight: 55 }, // [待确认] 权重假设
      { enemy: 'flyer', weight: 30 }, // [待确认] 权重假设
      { enemy: 'turret', weight: 15 } // [待确认] 权重假设
    ],
    events: [
      // [文档] 2.1 / 3.4 1:00 宝箱必掉「当前武器核心」
      { at: 60, type: 'chest', reward: 'current_weapon_core' }
    ]
  },
  {
    id: 'w4',
    startSec: 90, // [文档] 3.6 1:30–2:00
    endSec: 120,
    spawnRate: 3.5, // [文档]
    maxAlive: 130, // [文档]
    hpScale: 1.55, // [文档]
    newEnemies: ['heavy'], // [文档] 新增重甲虫
    pool: [
      { enemy: 'crawler', weight: 45 }, // [待确认] 权重假设
      { enemy: 'flyer', weight: 25 }, // [待确认]
      { enemy: 'heavy', weight: 20 }, // [待确认]
      { enemy: 'turret', weight: 10 } // [待确认]
    ],
    events: [
      // [文档] 3.5 精英 1:30
      { at: 90, type: 'spawn_elite', enemy: 'guardian', count: 1, dropChest: true }
    ]
  },
  {
    id: 'w5',
    startSec: 120, // [文档] 3.6 2:00–2:30
    endSec: 150,
    spawnRate: 4.0, // [文档]
    maxAlive: 160, // [文档]
    hpScale: 1.8, // [文档]
    newEnemies: [], // [文档] 本节无新增怪种，新增的是「精英潮」
    pool: [
      { enemy: 'crawler', weight: 35 }, // [待确认] 权重假设
      { enemy: 'flyer', weight: 30 }, // [待确认]
      { enemy: 'heavy', weight: 20 }, // [待确认]
      { enemy: 'turret', weight: 15 } // [待确认]
    ],
    events: [
      // [文档] 3.6 精英潮（2 只）
      { at: 120, type: 'spawn_elite', enemy: 'guardian', count: 2, dropChest: true }
    ]
  },
  {
    id: 'w6',
    startSec: 150, // [文档] 3.6 2:30–3:00
    endSec: 180,
    spawnRate: 4.5, // [文档]
    maxAlive: 180, // [文档]
    hpScale: 2.0, // [文档]
    newEnemies: [],
    pool: [
      { enemy: 'crawler', weight: 30 }, // [待确认] 权重假设
      { enemy: 'flyer', weight: 30 }, // [待确认]
      { enemy: 'heavy', weight: 25 }, // [待确认]
      { enemy: 'turret', weight: 15 } // [待确认]
    ],
    events: [
      // [文档] 3.6 本节停止精英；2.1 2:30 Boss 预警（屏幕震动 + 红边）
      { at: 150, type: 'boss_warning' }
    ]
  },
  {
    id: 'wboss',
    startSec: 180, // [文档] 3.6 「3:00 停止小怪 → Boss 战」
    endSec: 210, // [待确认] 只用于覆盖 Boss 战时长；3:00 后不再有时长表条目
    spawnRate: 0, // [文档] 停止小怪
    maxAlive: 0, // [文档] 只留 Boss
    hpScale: null, // Boss 不套波次系数，HP 固定 1200（3.5）
    newEnemies: ['boss'],
    pool: [],
    events: [
      // [文档] 3.6 清掉场上小怪，只留 Boss
      { at: 180, type: 'spawn_boss', enemy: 'boss', clearMinions: true }
    ]
  }
];

// 只读常量区：刷怪几何、HP 公式、Boss 清场规则。属性挂载不改变数组契约。
module.exports.WAVE_RULES = {
  spawn: {
    offscreenMargin: 60, // [文档] 3.6 屏幕外 60 px 刷怪
    minDistanceFromPlayer: 150, // [文档] 3.6 不能刷在玩家 150 px 内
    skipWhenAtCap: true // [文档] 3.6 同屏达上限跳过本次刷怪，不排队
  },
  hp: {
    basePerMinute: 0.25 // [文档] 3.6 HP = 基础 HP × (1 + 0.25 × 分钟数) × 波次系数
  },
  boss: {
    clearMinionsAtSpawn: true // [文档] 3.6 3:00 清场只留 Boss
  },
  runLengthSec: 180 // [文档] D1 单地图 3 分钟
};

// v0.3 新增：宝箱规则（GD-04 6.6）。精英宝箱与 1:00 宝箱共用同一 openChest 流程。
// 奖励类型与 40 金币兜底一律读表，业务代码不得写死。
module.exports.CHEST_RULES = {
  openChest: {
    shared: true, // 只有一个入口 openChest(source: 'elite' | 'wave_chest')
    pauseOnOpen: false // 不暂停，宝箱掉在原地、拾取即开
  },
  elite: {
    dropFrom: 'spawn_elite', // 由 waves 事件的 dropChest: true 触发
    perElite: 1, // 每只精英 1 个（2:00 精英潮 2 只 = 2 个）
    reward: 'random_unowned_core', // 随机 1 张未拥有的核心
    coinFallback: 40 // 三个核心全部已拥有/已进化时转 40 金币（与 Boss 金币对齐）
  },
  waveChest: {
    dropFrom: 'chest_event', // waves.w3 的 {type:'chest'} 事件
    reward: 'current_weapon_core', // 必掉当前武器核心
    rewardWhenEvolved: 'random_unowned_core', // 已进化/已持有 → 随机未拥有核心（3.4）
    coinFallback: 40 // 无核心可掉 → 40 金币
  }
};
