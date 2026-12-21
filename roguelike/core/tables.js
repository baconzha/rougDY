'use strict';

// 冻结数据表只读入口：业务代码只通过这里取名，不直接散落查找逻辑

const characters = require('../data/characters');
const weapons = require('../data/weapons');
const enemies = require('../data/enemies');
const upgrades = require('../data/upgrades');
const waves = require('../data/waves');

function findById(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

module.exports = {
  character: function (id) { return findById(characters, id); },
  weapon: function (id) { return findById(weapons, id); },
  weaponList: weapons,
  enemy: function (id) { return findById(enemies, id); },
  cards: upgrades,
  rules: upgrades.LEVEL_UP_RULES,
  waves: waves,
  waveRules: waves.WAVE_RULES,
  chestRules: waves.CHEST_RULES,
  // 空间网格查询范围用：全表最大体型
  maxEnemyRadius: (function () {
    let max = 0;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].radius > max) max = enemies[i].radius;
    }
    return max;
  })()
};
