// data/talents.js —— [冻结 FROZEN v0.2] 策划（GD）唯一可写，程序只读消费
// 冻结：2026-12-19 用户审核通过，数值与字段结构锁定。改数值 → 记入 docs/GD-04-卡池权重与保底规则.md「变更记录」并升 v0.x；
//   改字段 → 走分工案 3.3 变更单（D6 结构 freeze 后需 P1 评估影响面）。
// 来源：A-开发计划-选型版.md 4.5 天赋树 / 3.8 Meta / 4.6 经济
// 口径：
//   1) 分支 id 必须与存档 roguelike_save_v1.talents = { power, survival, utility } 对齐（6.5）。
//   2) 与 upgrades.js 的卡片 id「power」重名不冲突：卡池用 cards，存档用 talents，两个命名空间。
//   3) 天赋是永久加成，对所有角色生效；升级不可撤销（重置 100 金币为 P1）。
//   4) mvp=false 的层级只是数据预留，MVP 不开放购买（4.5：MVP 只做 L1–L3，L4–L5 于 1.1 上线）。
// 标注 [文档] = 文档明确给出；[待确认] = 文档未给，本批为假设值。

module.exports = [
  {
    id: 'power',
    name: '火力',
    desc: '输出向：伤害 → 攻速 → 暴击',
    levels: [
      { level: 1, cost: 100, apply: { dmgPct: 0.05 }, desc: '伤害 +5%', mvp: true }, // [文档] 4.5 / 4.6
      { level: 2, cost: 300, apply: { dmgPct: 0.05 }, desc: '伤害 +5%', mvp: true }, // [文档]
      { level: 3, cost: 800, apply: { attackSpeedPct: 0.1 }, desc: '攻速 +10%', mvp: true }, // [文档]
      { level: 4, cost: 1500, apply: { dmgPct: 0.05 }, desc: '伤害 +5%', mvp: false }, // [文档] 1.1 预留
      { level: 5, cost: 2500, apply: { critRateAdd: 0.05 }, desc: '暴击 +5%', mvp: false } // [文档] 1.1 预留
    ]
  },
  {
    id: 'survival',
    name: '生存',
    desc: '生存向：生命 → 护盾 → 首伤无敌',
    levels: [
      { level: 1, cost: 100, apply: { maxHpAdd: 10 }, desc: '最大 HP +10', mvp: true }, // [文档] 4.5 / 4.6
      { level: 2, cost: 300, apply: { maxHpAdd: 10 }, desc: '最大 HP +10', mvp: true }, // [文档]
      { level: 3, cost: 800, apply: { shieldAdd: 15 }, desc: '护盾 +15', mvp: true }, // [文档]
      { level: 4, cost: 1500, apply: { maxHpAdd: 10 }, desc: '最大 HP +10', mvp: false }, // [文档] 1.1 预留
      { level: 5, cost: 2500, apply: { firstHitInvuln: 1 }, desc: '每局首次受伤后 1 秒无敌', mvp: false } // [文档] 1.1 预留
    ]
  },
  {
    id: 'utility',
    name: '功能',
    desc: '功能向：移速 → 拾取 → 开局刷新',
    levels: [
      { level: 1, cost: 100, apply: { movePct: 0.03 }, desc: '移速 +3%', mvp: true }, // [文档] 4.5 / 4.6
      { level: 2, cost: 300, apply: { movePct: 0.03 }, desc: '移速 +3%', mvp: true }, // [文档]
      { level: 3, cost: 800, apply: { pickupPct: 0.2 }, desc: '拾取 +20%', mvp: true }, // [文档]
      { level: 4, cost: 1500, apply: { movePct: 0.03 }, desc: '移速 +3%', mvp: false }, // [文档] 1.1 预留
      { level: 5, cost: 2500, apply: { refreshAdd: 1 }, desc: '开局多 1 次刷新', mvp: false } // [文档] 1.1 预留
    ]
  }
];

// 只读常量区：重置价与数值上限护栏（4.5）。
module.exports.TALENT_RULES = {
  mvpMaxLevel: 3, // [文档] 4.5 MVP 只做 L1–L3
  reset: { cost: 100, priority: 'P1' }, // [文档] 3.8 重置天赋 100 金币，P1
  caps: {
    dmgPct: 0.25, // [文档] 4.5 天赋总加成 +25% 伤害以内
    maxHpAdd: 50, // [文档] 4.5 +50 HP 以内
    movePct: 0.15 // [文档] 4.5 +15% 移速以内
  }
};
