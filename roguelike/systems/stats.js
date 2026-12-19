'use strict';

// 本局成长数值：升级卡只往这里叠加，玩家 / 战斗 / 拾取统一读同一份
// 键名与 data/upgrades.js 的 apply 字段一一对应；healOnPick / weaponLevelAdd 是即时效果，不进这里

const NUMERIC_KEYS = [
  'dmgPct',
  'attackSpeedPct',
  'movePct',
  'maxHpAdd',
  'pickupPct',
  'critRateAdd',
  'pierceAdd',
  'arcChainAdd',
  'shieldAdd',
  'hpRegenPerSec',
  'slowChance',
  'slowPct',
  'slowDuration',
  'projectileAdd',
  'arcRadiusPct',
  'explosiveChance',
  'explosiveRadius',
  'explosiveDmgPct'
];

// 常数类字段（不叠加，取最大值）：护盾回满延迟
const CONSTANT_KEYS = ['shieldRegenDelay'];

function createStats() {
  const values = {};
  for (let i = 0; i < NUMERIC_KEYS.length; i++) values[NUMERIC_KEYS[i]] = 0;
  values.shieldRegenDelay = 0;
  values.weaponLevel = 0;

  // 只接受数值键，apply 里出现函数 / 字符串一律忽略（数据表契约）
  function add(apply) {
    if (!apply) return;
    for (let i = 0; i < NUMERIC_KEYS.length; i++) {
      const key = NUMERIC_KEYS[i];
      if (typeof apply[key] === 'number') values[key] += apply[key];
    }
    for (let i = 0; i < CONSTANT_KEYS.length; i++) {
      const key = CONSTANT_KEYS[i];
      if (typeof apply[key] === 'number') values[key] = Math.max(values[key], apply[key]);
    }
  }

  return {
    values: values,
    add: add
  };
}

module.exports = {
  createStats: createStats,
  NUMERIC_KEYS: NUMERIC_KEYS,
  CONSTANT_KEYS: CONSTANT_KEYS
};
