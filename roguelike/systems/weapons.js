'use strict';

// 武器系统：持有三把武器的等级、当前武器与派生的 Lv1–5 攻击参数
// 数值全部读 data/weapons.js；通用加成（伤害/攻速/弹数/穿透）来自 systems/stats.js
// 进化（beam / 更高级 orbit）不在本批，CD-07 再接

const tables = require('../core/tables');

function createWeapons(options) {
  const stats = options.stats;
  const character = tables.character(options.characterId || 'aira');
  const defs = tables.weaponList;

  const state = {
    currentId: character.initialWeapon,
    levels: {},
    speedCapped: false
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

  // 派生当前武器参数：等级成长 × 通用加成
  function getAttack() {
    const def = tables.weapon(state.currentId);
    const level = levelOf(state.currentId);
    const grow = level - 1;
    const gain = def.levelGain;

    attack.id = def.id;
    attack.name = def.name;
    attack.mode = def.attack.mode;
    attack.level = level;
    attack.damage = def.attack.damage *
      (1 + gain.dmgPctPerLevel * grow) *
      (1 + (stats.values.dmgPct || 0));

    // 攻速：武器等级内加算，跨来源（等级 × 卡牌）乘算；总加成钳制在 +80%（间隔系数 ≥ 0.2）
    const levelSpeed = 1 - gain.attackSpeedPctPerLevel * grow;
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
    const isOrbit = def.attack.mode === 'orbit';
    const projectileAdd = Math.round(stats.values.projectileAdd || 0);
    const pierceAdd = Math.round(stats.values.pierceAdd || 0);
    const arcChainAdd = Math.round(stats.values.arcChainAdd || 0);
    attack.interval = Math.max(0.05, def.attack.interval * speedFactor);
    // 弹道武器加弹数；环绕武器不吃弹数，改由 multishot 卡的 arcRadiusPct 转成半径
    attack.count = isOrbit ? 1 : def.attack.count + projectileAdd;
    attack.range = def.attack.range;
    attack.pierce = isOrbit ? 0 : def.attack.pierce + pierceAdd;
    attack.spreadDeg = def.attack.spreadDeg || 0;
    attack.spreadRad = attack.spreadDeg * Math.PI / 180;
    attack.radius = (def.attack.radius || 0) * (1 + (stats.values.arcRadiusPct || 0));
    // 链击：pierce 在环绕模式下按每层 +1 转成链击；有显式 arcChainAdd 时以卡面为准，避免重复累加
    attack.chain = (def.attack.chain || 0) + (isOrbit ? (arcChainAdd || pierceAdd) : 0);
    attack.maxLevel = def.maxLevel;
    return attack;
  }

  return {
    state: state,
    getAttack: getAttack,
    levelOf: levelOf,
    levelUp: levelUp,
    setWeapon: setWeapon
  };
}

module.exports = {
  createWeapons: createWeapons
};
