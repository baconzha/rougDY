// data/weapons.js —— [冻结 FROZEN v0.3]（12-19 冻结 / 12-22 新增 chainHopRange）—— 策划（GD）唯一可写，程序只读消费
// 冻结：数值与字段结构锁定。改数值 → 记入 docs/GD-04-卡池权重与保底规则.md「变更记录」并升 v0.x；
//   改字段 → 走分工案 3.3 变更单（D6 结构 freeze 后需 P1 评估影响面）。
// 来源：A-开发计划-选型版.md 3.4 武器与进化 / 4.3 武器与进化 / 3.8 解锁
// v0.2 变更：攻速口径锁定为「攻击间隔 × (1 − pct)」（用户拍板 3），新增 upgradeCardId 指向武器升级卡。
// v0.3 变更（2026-12-22）：电弧新增 `chainHopRange: 200`（链式单跳距离，见 GD-04 6.3 逐跳口径）；其余数值未动。
// 口径：
//   1) attack 内的 damage/interval/count/range 等均为 Lv1 基础值，单位 px、秒。
//   2) mode 枚举：projectile（弹道）| orbit（环绕）| beam（持续光束，仅进化）。
//   3) levelGain 是「每升 1 级」的增量，[文档] 4.3 给的是二选一（伤害 +15% 或射速 +8%），
//      按武器类型分配到具体武器，数值可调，改表即生效。
//   4) 攻速加成口径（v0.3 起）：实际间隔 = base × (1−Σ武器等级) × (1−Σ通用卡) × (1−Σ天赋)，段内加算、跨来源乘算。
//   5) 进化武器不再参与武器升级，但吃通用伤害/暴击/攻速加成（4.3）。
// 标注 [文档] = 选型版明确给出；[待确认] = 文档未给，本批为假设值。

module.exports = [
  {
    id: 'pulse',
    name: '脉冲步枪',
    upgradeCardId: 'weapon_pulse', // v0.2 新增：三选一里的武器升级卡（见 upgrades.js）
    role: '均衡、远程、单发',
    desc: '单发直线弹，射程 520，无穿透',
    unlock: { type: 'default', cost: 0 }, // [文档] 3.8 默认解锁
    maxLevel: 5, // [文档] 3.4 每把武器 Lv1–Lv5
    attack: {
      mode: 'projectile', // [文档] 单发
      damage: 12, // [文档] 4.3
      interval: 0.8, // [文档] 4.3
      count: 1, // [文档] 4.3 弹数 1
      range: 520, // [文档] 4.3
      pierce: 0, // [文档] 4.3 穿透 0
      spreadDeg: 0, // [文档] 4.3 单发无扇形
      knockback: 0, // [文档] 4.3 无击退
      chain: 0, // [文档] 4.3 无链式
      radius: 0 // [文档] 非环绕武器
    },
    levelGain: {
      dmgPctPerLevel: 0.15, // [文档] 4.3 伤害 +15%
      attackSpeedPctPerLevel: 0 // [文档] 本武器走伤害线
    },
    evolution: {
      id: 'laser',
      name: '聚能激光',
      desc: '单发变持续光束，穿透 3，射程更长',
      coreId: 'core_pulse', // [文档] 3.4 核心 = 超频芯片
      attack: {
        mode: 'beam', // [文档] 单发变持续光束
        damage: 28, // [文档] 4.3
        interval: 0.55, // [文档] 4.3
        count: 1,
        range: 700, // [文档] 4.3
        pierce: 3, // [文档] 4.3
        spreadDeg: 0,
        knockback: 0,
        chain: 0,
        radius: 0
      }
    }
  },
  {
    id: 'scatter',
    name: '散射炮',
    upgradeCardId: 'weapon_scatter', // v0.2 新增
    role: '近距离、爆发、容错低',
    desc: '扇形 30° 三弹，射程 300',
    unlock: { type: 'coins', cost: 400 }, // [文档] 3.8 / 4.6 解锁 400 金币
    maxLevel: 5,
    attack: {
      mode: 'projectile',
      damage: 7, // [文档] 4.3
      interval: 1.1, // [文档] 4.3
      count: 3, // [文档] 4.3 弹数 3
      range: 300, // [文档] 4.3
      pierce: 0, // [待确认] 4.3 未给穿透，按 0
      spreadDeg: 30, // [文档] 4.3 扇形 30°
      knockback: 0, // [文档] 4.3 进化前无击退
      chain: 0,
      radius: 0
    },
    levelGain: {
      dmgPctPerLevel: 0, // [文档] 本武器走射速线
      attackSpeedPctPerLevel: 0.08 // [文档] 4.3 射速 +8%
    },
    evolution: {
      id: 'storm',
      name: '碎裂风暴',
      desc: '弹片 3→5，带击退，近距离爆发',
      coreId: 'core_scatter', // [文档] 3.4 核心 = 弹片扩容
      attack: {
        mode: 'projectile',
        damage: 9, // [文档] 4.3 9 × 5 弹片
        interval: 0.85, // [文档] 4.3
        count: 5, // [文档] 4.3
        range: 300, // [待确认] 4.3 未给进化后射程，沿用 300
        pierce: 0, // [待确认] 4.3 未给穿透，按 0
        spreadDeg: 55, // [文档] 4.3 扇形 55°
        knockback: 120, // [文档] 4.3 击退 120
        chain: 0,
        radius: 0
      }
    }
  },
  {
    id: 'arc',
    name: '电弧环',
    upgradeCardId: 'weapon_arc', // v0.2 新增
    role: '环绕、清群、单体弱',
    desc: '半径 90 环绕自动打附近',
    // v0.3 新增：链式单跳距离。首跳 = 玩家 → 半径外最近且 ≤ radius + 200；后续 = 当前目标 → 未命中且 ≤ 200（GD-04 6.3）
    chainHopRange: 200,
    unlock: { type: 'coins', cost: 800 }, // [文档] 3.8 / 4.6 解锁 800 金币
    maxLevel: 5,
    attack: {
      mode: 'orbit', // [文档] 环绕
      damage: 7, // [文档] 4.3
      interval: 0.5, // [文档] 4.3
      count: 0, // [文档] 4.3 弹数栏为「—」，用半径判定
      range: 0, // [文档] 用 radius 判定，不用弹道射程
      pierce: 0, // [待确认] 4.3 未给，按 0
      spreadDeg: 0,
      knockback: 0,
      chain: 0, // [文档] 进化前无链式
      radius: 90 // [文档] 4.3 90 半径
    },
    levelGain: {
      dmgPctPerLevel: 0.15, // [文档] 4.3 伤害 +15%
      attackSpeedPctPerLevel: 0
    },
    evolution: {
      id: 'thunder',
      name: '雷暴领域',
      desc: '范围扩大，链式电击 2 个目标',
      coreId: 'core_arc', // [文档] 3.4 核心 = 高压电容
      attack: {
        mode: 'orbit',
        damage: 14, // [文档] 4.3
        interval: 0.35, // [文档] 4.3
        count: 0,
        range: 0,
        pierce: 0, // [待确认] 4.3 未给，按 0
        spreadDeg: 0,
        knockback: 0,
        chain: 2, // [文档] 4.3 链 2 目标
        radius: 140 // [文档] 4.3 半径 140
      }
    }
  }
];
