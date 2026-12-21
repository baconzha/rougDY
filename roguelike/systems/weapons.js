'use strict';

// 武器系统：持有三把武器的等级、当前武器与派生的 Lv1–5 攻击参数
// 数值全部读 data/weapons.js；通用加成（伤害/暴击/攻速）来自 systems/stats.js
// 核心卡进化：攻击形态整体替换为 evolution.attack，进化后不再吃武器等级/武器升级卡
// 进化状态按武器 id 记录（evolved[pulse] = true），切武器后各自独立

const tables = require('../core/tables');

function createWeapons(options) {
  const stats = options.stats;
  const character = tables.character(options.characterId || 'aira');
  const defs = tables.weaponList;
  const evolveRules = tables.rules.evolutionCard;

  const state = {
    currentId: character.initialWeapon,
    levels: {},
    speedCapped: false,
    evolved: {} // 按武器 id 记录：evolution 一局一次，且只影响该武器
  };
  let warnedSpeedCap = false;
  for (let i = 0; i < defs.length; i++) state.levels[defs[i].id] = 1;

  // 复用同一个对象，避免每次开火都新建
  const attack = {
    id: '',
    name: '',
    mode: 'projectile',
    level: 1,
    damage: 0,
    interval: 0,
    count: 0,
    range: 0,
    pierce: 0,
    spreadRad: 0,
    spreadDeg: 0,
    radius: 0,
    chain: 0,
    knockback: 0,
    evolved: false,
    maxLevel: 5
  };

  function levelOf(id) {
    return state.levels[id] || 0;
  }

  function levelUp(id) {
    const def = tables.weapon(id);
    if (!def) return 0;
    const level = levelOf(id);
    if (level >= def.maxLevel) return level;
    state.levels[id] = level + 1;
    return state.levels[id];
  }

  function setWeapon(id) {
    if (!tables.weapon(id)) return false;
    if (state.currentId === id) return false;
    state.currentId = id;
    return true;
  }

  function isEvolved(id) {
    return state.evolved[id || state.currentId] === true;
  }

  // 进化卡：当前武器对应进化 + 武器等级达 Lv5（LEVEL_UP_RULES.evolutionCard）+ 一局一次
  function evolve(coreId) {
    const def = tables.weapon(state.currentId);
    if (!def || !def.evolution || def.evolution.coreId !== coreId) return false;
    if (isEvolved()) return false;
    if (levelOf(state.currentId) < evolveRules.requiredWeaponLevel) return false;
    state.evolved[state.currentId] = true;
    return true;
  }

  // 派生当前武器参数：等级成长 × 通用加成；进化形态用 evolution.attack 且不再吃武器等级
  function getAttack() {
    const def = tables.weapon(state.currentId);
    const level = levelOf(state.currentId);
    const evolved = isEvolved() && !!def.evolution;
    const base = evolved ? def.evolution.attack : def.attack;
    const gain = def.levelGain;
    const grow = evolved ? 0 : level - 1;

    attack.id = evolved ? def.evolution.id : def.id;
    attack.name = evolved ? def.evolution.name : def.name;
    attack.mode = base.mode;
    attack.level = level;
    attack.evolved = evolved;
    attack.damage = base.damage *
      (1 + gain.dmgPctPerLevel * grow) *
      (1 + (stats.values.dmgPct || 0));

    // 攻速：武器等级内加算，跨来源（等级 × 卡牌）乘算；总加成钳制在 +80%（间隔系数 ≥ 0.2）
    const levelSpeed = evolved ? 1 : 1 - gain.attackSpeedPctPerLevel * grow;
    const cardSpeed = Math.min(Math.max(stats.values.attackSpeedPct || 0, 0), 0.8);
    let speedFactor = levelSpeed * (1 - cardSpeed);
    if (speedFactor < 0.2) {
      speedFactor = 0.2;
      state.speedCapped = true;
      if (!warnedSpeedCap) {
        warnedSpeedCap = true;
        console.warn('攻速加成超过 +80%，已按上限钳制');
      }
    }
    const isOrbit = base.mode === 'orbit';
    const projectileAdd = Math.round(stats.values.projectileAdd || 0);
    const pierceAdd = Math.round(stats.values.pierceAdd || 0);
    const arcChainAdd = Math.round(stats.values.arcChainAdd || 0);
    attack.interval = Math.max(0.05, base.interval * speedFactor);
    attack.knockback = base.knockback || 0;
    if (evolved) {
      // 进化后只吃通用伤害/暴击/攻速，弹数、穿透、半径、链数按进化表固定
      attack.count = base.count;
      attack.pierce = base.pierce;
      attack.radius = base.radius || 0;
      attack.chain = base.chain || 0;
    } else {
      // 弹道武器加弹数；环绕武器用半径判定，弹数保持表值 0
      attack.count = isOrbit ? base.count : base.count + projectileAdd;
      attack.pierce = isOrbit ? 0 : base.pierce + pierceAdd;
      attack.radius = (base.radius || 0) * (1 + (stats.values.arcRadiusPct || 0));
      // 链击：pierce 在环绕模式下按每层 +1 转成链击；有显式 arcChainAdd 时以卡面为准，避免重复累加
      attack.chain = (base.chain || 0) + (isOrbit ? (arcChainAdd || pierceAdd) : 0);
    }
    attack.range = base.range;
    attack.chainHopRange = def.chainHopRange || 0; // 链击单跳上限，读 data/weapons.js v0.3
    attack.spreadDeg = base.spreadDeg || 0;
    attack.spreadRad = attack.spreadDeg * Math.PI / 180;
    attack.maxLevel = def.maxLevel;
    return attack;
  }

  return {
    state: state,
    getAttack: getAttack,
    levelOf: levelOf,
    levelUp: levelUp,
    setWeapon: setWeapon,
    evolve: evolve,
    isEvolved: isEvolved
  };
}

module.exports = {
  createWeapons: createWeapons
};
