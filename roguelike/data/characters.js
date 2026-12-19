// data/characters.js —— [冻结 FROZEN v0.2] 策划（GD）唯一可写，程序只读消费
// 冻结：2026-12-19 用户审核通过，数值与字段结构锁定。改数值 → 记入 docs/GD-04-卡池权重与保底规则.md「变更记录」并升 v0.x；
//   改字段 → 走分工案 3.3 变更单（D6 结构 freeze 后需 P1 评估影响面）。
// 来源：A-开发计划-选型版.md 3.8 Meta / 4.1 玩家基础 / 4.2 角色
// 口径：
//   1) base 是「已叠加被动后的最终初始值」，程序直接用，不要再叠 passive。
//   2) passive 只用于主界面/选人文案与自检断言，不参与结算。
//   3) 标注 [文档] = 选型版明确给出；[待确认] = 文档未给，本批为假设值，见交付说明第 2 节。

module.exports = [
  {
    id: 'aira',
    name: '艾拉',
    role: '默认角色 · 远程均衡',
    desc: '移速 +10%，起手脉冲步枪，容错高',
    unlock: { type: 'default', cost: 0 }, // [文档] 3.8 默认解锁
    initialWeapon: 'pulse', // [文档] 3.8 初始武器 = 脉冲步枪
    passive: {
      movePct: 0.1, // [文档] 4.2 移速 +10%
      maxHpAdd: 0 // [文档] 4.2 无额外 HP
    },
    base: {
      maxHp: 100, // [文档] 4.2
      speed: 242, // [文档] 4.2 = 220 × 1.1
      attack: 12, // [文档] 4.1
      attackInterval: 0.8, // [文档] 4.1
      critRate: 0.05, // [文档] 4.1
      critMultiplier: 1.5, // [文档] 4.1
      pickupRadius: 80, // [文档] 4.1
      hitInvuln: 0.5, // [文档] 4.1 受击无敌
      dashCooldown: 8, // [文档] 4.1 冲刺 CD
      dashDistance: 120, // [文档] 4.1 冲刺距离
      dashInvuln: 0.3 // [文档] 4.1 冲刺无敌
    }
  },
  {
    id: 'ironwall',
    name: '铁壁',
    role: '解锁角色 · 近战厚血',
    desc: '最大生命 +25、移速 -5%，起手散射炮',
    unlock: { type: 'coins', cost: 1000 }, // [文档] 3.8 / 4.6 解锁铁壁 1000 金币
    initialWeapon: 'scatter', // [文档] 3.8 初始武器 = 散射炮
    passive: {
      movePct: -0.05, // [文档] 4.2 移速 -5%
      maxHpAdd: 25 // [文档] 4.2 HP +25
    },
    base: {
      maxHp: 125, // [文档] 4.2
      speed: 209, // [文档] 4.2 = 220 × 0.95
      attack: 12, // [文档] 4.1（角色不改进攻，仅被动与初始武器）
      attackInterval: 0.8, // [文档] 4.1
      critRate: 0.05, // [文档] 4.1
      critMultiplier: 1.5, // [文档] 4.1
      pickupRadius: 80, // [文档] 4.1
      hitInvuln: 0.5, // [文档] 4.1
      dashCooldown: 8, // [文档] 4.1
      dashDistance: 120, // [文档] 4.1
      dashInvuln: 0.3 // [文档] 4.1
    }
  }
];
