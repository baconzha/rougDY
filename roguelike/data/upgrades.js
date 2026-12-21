// data/upgrades.js —— [冻结 FROZEN v0.5]（12-19 冻结 / 12-20 措辞 / 12-21 叠层字段 / 12-22 进化卡注释）—— 策划（GD）唯一可写，程序只读消费
// 冻结：数值与字段结构锁定。改数值 → 记入 docs/GD-04-卡池权重与保底规则.md「变更记录」并升 v0.x；
//   改字段 → 走分工案 3.3 变更单（D6 结构 freeze 后需 P1 评估影响面）。
// 来源：A-开发计划-选型版.md 3.3 三选一 / 3.4 武器与进化 / 4.3 武器升级 / 4.4 升级池 / 4.7 经验与等级
// v0.2 变更（用户已拍板 GD-04 四问）：新增 3 张武器升级卡、攻击间隔口径改为 ×(1−pct)、
//   爆炸弹补 explosiveDmgPct 0.95、保底计数单位锁定「三选一次数」。数值其余未动。
// v0.3 变更（2026-12-20，用户拍板）：仅 `LEVEL_UP_RULES.attackSpeed` 措辞改为「段内加算、跨来源乘算」
//   （单段 Σ 在散射炮 Lv5 + 攻速卡 5 层时会算出 0.088s 甚至负数）。数值、字段名、卡表未动。
// v0.4 变更（2026-12-21，用户拍板）：explosive / frost 新增 `stackChancePerLayer: 0.05`，
//   明确「层数只加概率、每层 +5%」：爆炸弹 15/20/25%、冻结弹 10/15/20%。基础值未变。
//   口径说明见 docs/GD-04-卡池权重与保底规则.md 第 6.2 / 6.5 节。
// v0.5 变更（2026-12-22）：仅补 `evolutionCard` 的注释口径（首次 100%、跳过之后每次 50%、不占稀有度/不计 pity），
//   字段与数值均未动。口径见 GD-04 第 2 节与 6.3 节。
// 契约：分工案 3.3 —— 顶层是数组，字段名 freeze 后不改语义，只允许新增字段。
//   id / name / desc / rarity / weight / maxStack / apply / requireWeapon / isCore 为 3.3 已冻结字段。
//   本批新增只读常量挂在 module.exports.LEVEL_UP_RULES 上（数组本体仍是 module.exports），
//   避免业务代码里出现 70/25/5、5 次保底等魔法数值。新增字段需 P1 确认。
// 标注 [文档] = 选型版明确给出；[待确认] = 文档未给，本批为假设值。

module.exports = [
  // ---------------- 通用：普通 ----------------
  {
    id: 'power',
    name: '火力校准',
    desc: '伤害 +15%',
    rarity: 'common', // [文档] 4.4
    weight: 100, // [待确认] 同稀有度内等权重（文档只给稀有度 70/25/5）
    maxStack: 5, // [文档] 4.4
    apply: { dmgPct: 0.15 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'rapid',
    name: '射速超频',
    desc: '攻速 +12%（攻击间隔 ×0.88）',
    rarity: 'common', // [文档] 4.4
    weight: 100,
    maxStack: 5, // [文档] 4.4
    apply: { attackSpeedPct: 0.12 }, // [文档] 4.4；口径 v0.3：间隔 = base × (1−Σ武器等级) × (1−Σ通用卡) × (1−Σ天赋)
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'move',
    name: '推进器',
    desc: '移速 +8%',
    rarity: 'common', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    apply: { movePct: 0.08 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'hp',
    name: '装甲板',
    desc: '最大 HP +20，并回 20',
    rarity: 'common', // [文档] 4.4
    weight: 100,
    maxStack: 5, // [文档] 4.4
    apply: { maxHpAdd: 20, healOnPick: 20 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'magnet',
    name: '拾取磁场',
    desc: '拾取半径 +25%',
    rarity: 'common', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    apply: { pickupPct: 0.25 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },

  // ---------------- 武器升级卡（v0.2 新增，用户拍板 2-a：D4 前补齐） ----------------
  // 来源：4.3「每把武器 Lv1–Lv5；升级选项来自三选一」+ 3.3「至少 1 张与当前武器相关（武器升级、核心、进化）」
  // 口径：只抬高当前武器等级，maxStack 4 即 Lv1 → Lv5；武器已进化后本卡出池（进化武器不再升级，4.3）。
  {
    id: 'weapon_pulse',
    name: '脉冲步枪强化',
    desc: '脉冲步枪 Lv+1',
    rarity: 'common', // [待确认] 稀有度由 GD 定，可按测试结果调稀有/史诗
    weight: 100,
    maxStack: 4, // 4 层 = Lv1→Lv5
    apply: { weaponLevelAdd: 1 }, // 具体每级增量见 weapons.js levelGain
    requireWeapon: 'pulse',
    isCore: false
  },
  {
    id: 'weapon_scatter',
    name: '散射炮强化',
    desc: '散射炮 Lv+1',
    rarity: 'common', // [待确认] 同上
    weight: 100,
    maxStack: 4,
    apply: { weaponLevelAdd: 1 },
    requireWeapon: 'scatter',
    isCore: false
  },
  {
    id: 'weapon_arc',
    name: '电弧环强化',
    desc: '电弧环 Lv+1',
    rarity: 'common', // [待确认] 同上
    weight: 100,
    maxStack: 4,
    apply: { weaponLevelAdd: 1 },
    requireWeapon: 'arc',
    isCore: false
  },

  // ---------------- 通用：稀有 ----------------
  {
    id: 'crit',
    name: '暴击芯片',
    desc: '暴击率 +8%',
    rarity: 'rare', // [文档] 4.4
    weight: 100,
    maxStack: 5, // [文档] 4.4
    apply: { critRateAdd: 0.08 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'pierce',
    name: '穿透模块',
    desc: '穿透 +1；电弧环改为链 +1',
    rarity: 'rare', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    apply: { pierceAdd: 1, arcChainAdd: 1 }, // [文档] 4.4 条件适配：程序按当前武器 mode 二选一
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'shield',
    name: '护盾发生器',
    desc: '护盾 +15，5 秒未受伤回满',
    rarity: 'rare', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    apply: { shieldAdd: 15, shieldRegenDelay: 5 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'regen',
    name: '纳米修复',
    desc: '每秒回 0.5 HP',
    rarity: 'rare', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    apply: { hpRegenPerSec: 0.5 }, // [文档] 4.4
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'frost',
    name: '冻结弹',
    desc: '命中 10% 减速 30%，1 秒',
    rarity: 'rare', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    // [文档] 4.4；v0.4：层数只加概率，概率 = 0.10 + 0.05 × (已叠层−1) → L1/L2/L3 = 10%/15%/20%
    apply: { slowChance: 0.1, slowPct: 0.3, slowDuration: 1, stackChancePerLayer: 0.05 },
    requireWeapon: null,
    isCore: false
  },

  // ---------------- 通用：史诗 ----------------
  {
    id: 'multishot',
    name: '弹道分裂',
    desc: '投射物 +1；电弧环改为半径 +10%',
    rarity: 'epic', // [文档] 4.4
    weight: 100,
    maxStack: 2, // [文档] 4.4
    apply: { projectileAdd: 1, arcRadiusPct: 0.1 }, // [文档] 4.4 条件适配：程序按当前武器 mode 二选一
    requireWeapon: null,
    isCore: false
  },
  {
    id: 'explosive',
    name: '爆炸弹',
    desc: '命中 15% 触发 40 范围伤害',
    rarity: 'epic', // [文档] 4.4
    weight: 100,
    maxStack: 3, // [文档] 4.4
    // [文档] 4.4 概率/半径；dmg 倍率按用户拍板 v0.2 = 0.95
    // v0.4：层数只加概率，概率 = 0.15 + 0.05 × (已叠层−1) → L1/L2/L3 = 15%/20%/25%
    apply: { explosiveChance: 0.15, explosiveRadius: 40, explosiveDmgPct: 0.95, stackChancePerLayer: 0.05 },
    requireWeapon: null,
    isCore: false
  },

  // ---------------- 核心（仅稀有/史诗位出现，3.4 / 4.4） ----------------
  {
    id: 'core_pulse',
    name: '超频芯片',
    desc: '解锁脉冲步枪进化',
    rarity: 'epic', // [文档] 4.4
    weight: 100,
    maxStack: 1, // [文档] 4.4
    apply: {}, // [文档] 核心卡不给数值，只解锁进化；进化数值见 weapons.js evolution.attack
    requireWeapon: 'pulse', // [待确认] 口径：核心只在持有对应武器且该武器未进化时入池（不要求 Lv5）
    isCore: true // [文档] 4.4
  },
  {
    id: 'core_scatter',
    name: '弹片扩容',
    desc: '解锁散射炮进化',
    rarity: 'epic', // [文档] 4.4
    weight: 100,
    maxStack: 1, // [文档] 4.4
    apply: {},
    requireWeapon: 'scatter', // [待确认] 同上
    isCore: true // [文档] 4.4
  },
  {
    id: 'core_arc',
    name: '高压电容',
    desc: '解锁电弧环进化',
    rarity: 'epic', // [文档] 4.4
    weight: 100,
    maxStack: 1, // [文档] 4.4
    apply: {},
    requireWeapon: 'arc', // [待确认] 同上
    isCore: true // [文档] 4.4
  }
];

// 只读常量区：卡池权重、保底、经验曲线。
// 数组契约不变，程序用 const cards = require('./data/upgrades'); const RULES = cards.LEVEL_UP_RULES;
module.exports.LEVEL_UP_RULES = {
  // [文档] 3.3 / 4.4 稀有度权重 普通 70% / 稀有 25% / 史诗 5%
  rarityWeights: { common: 70, rare: 25, epic: 5 },

  // [文档] 3.3 连续 5 次没有稀有及以上，下一次必出稀有；v0.2 已定：计数单位 = 三选一次数（不是单张卡）
  pity: { missThreshold: 5, minRarity: 'rare', unit: 'draw' },

  // [文档] 3.3 每次三选一开 3 张，同次不重复，至少 1 张与当前武器相关
  // 「武器相关」= weapon_* 武器升级卡 / 对应核心卡 / 进化卡
  draw: { cardCount: 3, noDuplicateInDraw: true, minWeaponRelated: 1 },

  // [文档] 3.4 武器 Lv5 + 持有核心 → 下一次升级必出进化（占 1 卡）；跳过则下次 50% 权重出现
  // v0.5 口径：首次 100% 出（占 3 张里 1 张）；跳过 = 没选它（无显式跳过按钮）；
  //   之后每次 50%（读 skipRetryWeightPct）独立判定、不递增、无二次保底，直到选中或本局结束。
  //   进化卡不参与 70/25/5、不占稀有度名额、不重置也不计入 pity；它本身满足「武器相关」。
  evolutionCard: { requiredWeaponLevel: 5, skipRetryWeightPct: 50 },

  // v0.3 已定（用户拍板，替代 v0.2 的单段 Σ 写法）：攻速「段内加算、跨来源乘算」
  //   实际间隔 = base × (1 − Σ武器等级攻速) × (1 − Σ通用卡攻速) × (1 − Σ天赋攻速)
  //   例：散射炮 Lv5 = 1.10 × (1 − 0.08×4) = 0.748s；再叠 5 层射速超频 = 0.748 × 0.40 ≈ 0.299s
  //   字段名与数值不变，仅措辞修订；实现需保留「间隔系数 ≥ 0.2（射速 ≤ 5 倍）」防御性下限
  //   （0.2 = 5 倍射速，只挡 0/负值；当前极限配装系数 0.2448 不会触发，不参与平衡）
  attackSpeed: {
    mode: 'intervalMul',
    intervalMultiplierFormula: '(1 - weaponLevelPct) * (1 - cardPct) * (1 - talentPct)'
  },

  // [文档] 3.3 广告刷新：每局 1 次，刷新后至少 1 张稀有（P1）
  adRefresh: { perRun: 1, minRarity: 'rare' },

  // [文档] 4.7 升级所需经验 = 8 + 5 × (等级 - 1)；普通怪 1 XP / 精英 8 XP / Boss 30 XP
  levelCurve: { base: 8, step: 5, expPerLevelFormula: 'base + step * (level - 1)' }
};
