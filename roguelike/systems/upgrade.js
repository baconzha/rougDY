'use strict';

const tuning = require('../core/tuning');
const probe = require('../core/probe');

// 经验拾取 + 升级三选一：等级曲线、卡池（稀有度/保底/满层移除）、选卡生效
// 卡表暂时在 core/tuning.js，data/upgrades.js 到位后只换数据源

function createUpgrade(options) {
  const player = options.player;
  const stats = options.stats;
  const cards = options.cards || tuning.upgrades;
  const config = options.config || tuning.upgrade;
  const expConfig = options.expConfig || tuning.exp;
  const rng = options.rng || Math.random;
  const weaponId = options.weaponId || tuning.weapon.currentId;
  const onOpen = options.onOpen;

  const state = {
    level: 1,
    exp: 0,
    expToNext: expConfig.baseNeed,
    totalExp: 0,
    active: false,
    offered: [],
    lastChoice: null,
    draws: 0,
    pityCounter: 0,
    levels: {},
    maxed: [],
    cores: [],
    gems: [],
    gemsCollected: 0,
    firstUpgradeAt: null,
    elapsed: 0,
    version: 0
  };

  function isMaxed(card) {
    return (state.levels[card.id] || 0) >= card.maxStack;
  }

  function isWeaponAllowed(card) {
    return !card.requireWeapon || card.requireWeapon === weaponId;
  }

  function pickWeighted(list) {
    let total = 0;
    for (let i = 0; i < list.length; i++) total += list[i].weight || 1;
    let roll = rng() * total;
    for (let i = 0; i < list.length; i++) {
      roll -= list[i].weight || 1;
      if (roll <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  function rollRarity() {
    const weights = config.rarityWeights;
    const roll = rng() * 100;
    if (roll < weights.common) return 'common';
    if (roll < weights.common + weights.rare) return 'rare';
    return 'epic';
  }

  function drawOffer() {
    const pool = [];
    for (let i = 0; i < cards.length; i++) {
      if (!isMaxed(cards[i]) && isWeaponAllowed(cards[i])) pool.push(cards[i]);
    }
    const offer = [];
    if (pool.length === 0) return offer;

    // 保底：连续多次没见到稀有及以上，先塞一张稀有/史诗
    if (state.pityCounter >= config.pityThreshold) {
      const high = pool.filter(function (card) { return card.rarity !== 'common'; });
      if (high.length > 0) offer.push(pickWeighted(high));
    }

    while (offer.length < config.offerCount && offer.length < pool.length) {
      const rarity = rollRarity();
      let list = pool.filter(function (card) {
        return card.rarity === rarity && offer.indexOf(card) < 0;
      });
      if (list.length === 0) {
        // 该稀有度已抽空，退回任意未抽到的卡补齐
        list = pool.filter(function (card) { return offer.indexOf(card) < 0; });
      }
      if (list.length === 0) break;
      offer.push(pickWeighted(list));
    }

    // 至少 1 张与当前武器相关，避免三个废选项
    let hasWeapon = false;
    for (let i = 0; i < offer.length; i++) {
      if (offer[i].requireWeapon === weaponId) hasWeapon = true;
    }
    if (!hasWeapon) {
      const related = pool.filter(function (card) {
        return card.requireWeapon === weaponId && offer.indexOf(card) < 0;
      });
      if (related.length > 0) {
        if (offer.length >= config.offerCount) offer[offer.length - 1] = pickWeighted(related);
        else offer.push(pickWeighted(related));
      }
    }

    let gotHigh = false;
    for (let i = 0; i < offer.length; i++) {
      if (offer[i].rarity !== 'common') gotHigh = true;
    }
    state.pityCounter = gotHigh ? 0 : state.pityCounter + 1;
    state.draws += 1;
    return offer;
  }

  function openOffer() {
    state.offered = drawOffer();
    state.active = state.offered.length > 0;
    if (!state.active) return; // 卡池全满时不再阻塞
    if (state.firstUpgradeAt === null) state.firstUpgradeAt = state.elapsed;
    state.version += 1;
    probe.mark('upgrade_open', {
      level: state.level,
      offered: state.offered.map(function (card) { return card.id; })
    });
    if (onOpen) onOpen(state.offered);
  }

  function checkLevelUp() {
    if (state.active) return;
    while (state.exp >= state.expToNext) {
      state.exp -= state.expToNext;
      state.level += 1;
      state.expToNext = expConfig.baseNeed + expConfig.needPerLevel * (state.level - 1);
      openOffer();
      if (state.active) return; // 选完再继续结算剩余经验
    }
  }

  function dropExp(x, y) {
    state.gems.push({ x: x, y: y, value: expConfig.gemValue });
  }

  function updateGems(dt) {
    const playerState = player.state;
    const radius = expConfig.pickupRadius * (1 + stats.values.pickupRadiusPct);
    const list = state.gems;
    for (let i = list.length - 1; i >= 0; i--) {
      const gem = list[i];
      let dx = playerState.x - gem.x;
      let dy = playerState.y - gem.y;
      let distance = Math.sqrt(dx * dx + dy * dy) || 0.0001;

      if (distance <= radius) {
        const step = Math.min(expConfig.attractSpeed * dt, distance);
        gem.x += (dx / distance) * step;
        gem.y += (dy / distance) * step;
        dx = playerState.x - gem.x;
        dy = playerState.y - gem.y;
        distance = Math.sqrt(dx * dx + dy * dy);
      }

      if (distance <= playerState.radius + expConfig.collectPadding) {
        state.exp += gem.value;
        state.totalExp += gem.value;
        state.gemsCollected += 1;
        list.splice(i, 1);
      }
    }
  }

  function applyCard(card) {
    stats.add(card.apply);
    if (card.apply.maxHpAdd) player.addMaxHp(card.apply.maxHpAdd);
    if (card.apply.shieldAdd) player.addShield(card.apply.shieldAdd);
    if (card.apply.core && state.cores.indexOf(card.apply.core) < 0) {
      state.cores.push(card.apply.core);
    }
  }

  function choose(index) {
    if (!state.active) return false;
    const card = state.offered[index];
    if (!card) return false;

    applyCard(card);
    state.levels[card.id] = (state.levels[card.id] || 0) + 1;
    if (state.levels[card.id] >= card.maxStack) state.maxed.push(card.id);
    state.lastChoice = {
      id: card.id,
      name: card.name,
      rarity: card.rarity,
      level: state.levels[card.id]
    };
    state.active = false;
    state.offered = [];
    state.version += 1;
    probe.mark('upgrade_choose', { id: card.id, level: state.levels[card.id] });

    checkLevelUp();
    return true;
  }

  function update(dt) {
    state.elapsed += dt;
    if (state.active) return; // 三选一期间经验与世界一起冻结
    updateGems(dt);
    checkLevelUp();
  }

  function nearestGem() {
    const playerState = player.state;
    let best = null;
    let bestSq = Infinity;
    for (let i = 0; i < state.gems.length; i++) {
      const gem = state.gems[i];
      const dx = gem.x - playerState.x;
      const dy = gem.y - playerState.y;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < bestSq) {
        bestSq = distanceSq;
        best = gem;
      }
    }
    if (!best) return null;
    return { x: best.x, y: best.y, distance: Math.sqrt(bestSq) };
  }

  return {
    state: state,
    update: update,
    dropExp: dropExp,
    choose: choose,
    nearestGem: nearestGem
  };
}

module.exports = {
  createUpgrade: createUpgrade
};
