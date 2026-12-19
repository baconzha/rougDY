'use strict';

// 本局成长数值：升级卡只往这里叠加，玩家 / 战斗 / 拾取统一读同一份

const NUMERIC_KEYS = [
  'dmgPct',
  'fireRatePct',
  'critChance',
  'pierce',
  'projectiles',
  'moveSpeedPct',
  'maxHpAdd',
  'pickupRadiusPct',
  'regenPerSec',
  'shieldAdd',
  'frostChance',
  'explosiveChance',
  'weaponLevel'
];

function createStats() {
  const values = {};
  for (let i = 0; i < NUMERIC_KEYS.length; i++) values[NUMERIC_KEYS[i]] = 0;

  // 只接受数值键，apply 里出现函数 / 字符串一律忽略（数据表契约）
  function add(apply) {
    if (!apply) return;
    for (let i = 0; i < NUMERIC_KEYS.length; i++) {
      const key = NUMERIC_KEYS[i];
      if (typeof apply[key] === 'number') values[key] += apply[key];
    }
  }

  return {
    values: values,
    add: add
  };
}

module.exports = {
  createStats: createStats,
  NUMERIC_KEYS: NUMERIC_KEYS
};
