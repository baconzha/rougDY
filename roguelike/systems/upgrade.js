'use strict';

const tuning = require('../core/tuning');
const tables = require('../core/tables');
const screen = require('../core/screen');
const probe = require('../core/probe');
const createPool = require('../core/pool').createPool;
const createWeapons = require('./weapons').createWeapons;

// 经验拾取 + 升级三选一：等级曲线、卡池（稀有度/保底/满层移除）、选卡生效
// 卡表与规则读 data/upgrades.js（含 LEVEL_UP_RULES），业务层不出现权重/阈值魔法数字

function createUpgrade(options) {
  const player = options.player;
  const stats = options.stats;
  const cards = options.cards || tables.cards;
  const rules = options.rules || tables.rules;
  const character = tables.character(options.characterId || 'aira');
  const rng = options.rng || Math.random;
  const weapons = options.weapons || createWeapons({
    stats: stats,
    characterId: options.characterId
  });
  const onOpen = options.onOpen;
  const levelCurve = rules.levelCurve;
  const gemPool = createPool('gems', tuning.pool.gems, function () {
    return { x: 0, y: 0, value: 1 };
  });

  const state = {
    level: 1,
    exp: 0,
    expToNext: levelCurve.base,
    totalExp: 0,
    active: false,
    offered: [],
    lastChoice: null,
    draws: 0,
    pityCounter: 0,
    levels: {},
    maxed: [],
    cores: [],
    evolutionShown: {}, // 按武器 id 记录：必出进化卡是否已出过一次（跳过后转 50% 权重）
    gems: [],
    gemsCollected: 0,
    gemsMerged: 0,
    firstUpgradeAt: null,
    elapsed: 0,
    version: 0,
    pools: {
      gems: gemPool.stats
    }
  };

  function isMaxed(card) {
    return (state.levels[card.id] || 0) >= card.maxStack;
  }

  function isWeaponAllowed(card) {
    return !card.requireWeapon || card.requireWeapon === weapons.state.currentId;
  }

  // 进化卡由 weapons.js 的 evolution 派生，不是 upgrades 池里的卡：
  // 武器 Lv5 + 持有对应核心 + 未进化时才出现，不参与 70/25/5 与保底
  const evolutionOffer = {
    id: '', name: '', desc: '', rarity: 'epic', maxStack: 1,
    apply: {}, requireWeapon: null, isCore: false, isEvolution: true, coreId: ''
  };

  function evolutionCandidate() {
    if (weapons.isEvolved()) return null;
    const id = weapons.state.currentId;
    if (state.cores.indexOf(id) < 0) return null; // 未持有对应核心
    if (weapons.levelOf(id) < rules.evolutionCard.requiredWeaponLevel) return null;
    const def = tables.weapon(id);
    if (!def || !def.evolution) return null;
    evolutionOffer.id = def.evolution.id;
    evolutionOffer.name = def.evolution.name;
    evolutionOffer.desc = def.evolution.desc || '';
    evolutionOffer.requireWeapon = id;
    evolutionOffer.coreId = def.evolution.coreId;
    return evolutionOffer;
  }

  // 探针口径：持有核心且未进化 / 再满足 Lv5 可进化
  function coreReady() {
    return !weapons.isEvolved() && state.cores.indexOf(weapons.state.currentId) >= 0;
  }

  function canEvolve() {
    return coreReady() &&
      weapons.levelOf(weapons.state.currentId) >= rules.evolutionCard.requiredWeaponLevel;
  }

  // 进化后只加锁定字段的卡：pierce / multishot 这类不再影响形态的通用卡
  const LOCKED_AFTER_EVOLUTION = ['pierceAdd', 'projectileAdd', 'arcRadiusPct', 'arcChainAdd'];

  function onlyLockedFields(card) {
    const apply = card.apply;
    if (!apply) return false;
    let hasLocked = false;
    let hasEffective = false;
    for (const key in apply) {
      if (typeof apply[key] !== 'number') continue;
      if (LOCKED_AFTER_EVOLUTION.indexOf(key) >= 0) hasLocked = true;
      else hasEffective = true;
    }
    return hasLocked && !hasEffective;
  }

  // 进化后：所有核心卡（含另外两张）、武器升级卡、只加锁定字段的卡都不再入池
  function isBlockedByEvolution(card) {
    if (!weapons.isEvolved()) return false;
    if (card.isCore) return true;
    if (card.apply && card.apply.weaponLevelAdd) return true;
    return onlyLockedFields(card);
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
    const weights = rules.rarityWeights;
    const roll = rng() * 100;
    if (roll < weights.common) return 'common';
    if (roll < weights.common + weights.rare) return 'rare';
    return 'epic';
  }

  function drawOffer() {
    const evo = evolutionCandidate();
    const pool = [];
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      // 核心卡：未持有该核心才入池（史诗位，正常计入稀有度与保底）
      if (card.isCore && state.cores.indexOf(card.requireWeapon) >= 0) continue;
      if (!isMaxed(card) && isWeaponAllowed(card) && !isBlockedByEvolution(card)) pool.push(card);
    }

    const offer = [];
    // 进化占位（3.4）：Lv5 未进化本抽必出、占 1 位；出过一次（被跳过）后每次 50% 权重再出现
    if (evo) {
      const shown = state.evolutionShown[weapons.state.currentId] === true;
      const retry = shown && rng() * 100 < rules.evolutionCard.skipRetryWeightPct;
      if (!shown || retry) {
        offer.push(evo);
        state.evolutionShown[weapons.state.currentId] = true;
      }
    }
    if (pool.length === 0) return offer;

    let poolSlots = 0;
    // 保底：连续多次没见到稀有及以上，先塞一张稀有/史诗
    if (state.pityCounter >= rules.pity.missThreshold) {
      const high = pool.filter(function (card) {
        return card.rarity !== 'common' && offer.indexOf(card) < 0;
      });
      if (high.length > 0) {
        offer.push(pickWeighted(high));
        poolSlots += 1;
      }
    }

    while (offer.length < rules.draw.cardCount && poolSlots < pool.length) {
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
      poolSlots += 1;
    }

    // 至少 1 张与当前武器相关（武器升级卡 / 核心），避免三个废选项
    // 进化后武器相关卡已全部出池，本兜底关闭，只发通用卡
    let hasWeapon = weapons.isEvolved();
    for (let i = 0; i < offer.length; i++) {
      if (offer[i].requireWeapon === weapons.state.currentId) hasWeapon = true;
    }
    if (!hasWeapon) {
      const related = pool.filter(function (card) {
        return card.requireWeapon === weapons.state.currentId && offer.indexOf(card) < 0;
      });
      if (related.length > 0) {
        if (offer.length >= rules.draw.cardCount) offer[offer.length - 1] = pickWeighted(related);
        else offer.push(pickWeighted(related));
      }
    }

    // 进化卡是独立占位：不占稀有度、不参与 70/25/5、不计入保底
    let gotHigh = false;
    for (let i = 0; i < offer.length; i++) {
      if (offer[i] !== evo && offer[i].rarity !== 'common') gotHigh = true;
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
      state.expToNext = levelCurve.base + levelCurve.step * (state.level - 1);
      openOffer();
      if (state.active) return; // 选完再继续结算剩余经验
    }
  }

  function dropExp(x, y, value) {
    const amount = typeof value === 'number' ? value : 1;
    // 屏幕外击杀（正式波次怪从屏幕外进场）掉的经验宝石夹回场内，避免永远拾取不到
    const pad = tuning.exp.dropPadding;
    const gx = Math.min(Math.max(x, pad), screen.DESIGN_WIDTH - pad);
    const gy = Math.min(Math.max(y, pad), screen.DESIGN_HEIGHT - pad);
    const gem = gemPool.acquire();
    if (!gem) {
      // 池满（同屏宝石上限）：并入最近一颗，经验不丢也不无限堆积
      let nearest = null;
      let nearestSq = Infinity;
      for (let i = 0; i < state.gems.length; i++) {
        const dx = state.gems[i].x - gx;
        const dy = state.gems[i].y - gy;
        const sq = dx * dx + dy * dy;
        if (sq < nearestSq) {
          nearestSq = sq;
          nearest = state.gems[i];
        }
      }
      if (nearest) {
        nearest.value += amount;
        state.gemsMerged += 1;
      }
      return;
    }
    gem.x = gx;
    gem.y = gy;
    gem.value = amount;
    state.gems.push(gem);
  }

  function pickupRadius() {
    return character.base.pickupRadius * (1 + stats.values.pickupPct);
  }

  function updateGems(dt) {
    const playerState = player.state;
    const radius = pickupRadius();
    const list = state.gems;
    for (let i = list.length - 1; i >= 0; i--) {
      const gem = list[i];
      let dx = playerState.x - gem.x;
      let dy = playerState.y - gem.y;
      let distance = Math.sqrt(dx * dx + dy * dy) || tuning.epsilon;

      if (distance <= radius) {
        const step = Math.min(tuning.exp.attractSpeed * dt, distance);
        gem.x += (dx / distance) * step;
        gem.y += (dy / distance) * step;
        dx = playerState.x - gem.x;
        dy = playerState.y - gem.y;
        distance = Math.sqrt(dx * dx + dy * dy);
      }

      if (distance <= playerState.radius + tuning.exp.collectPadding) {
        state.exp += gem.value;
        state.totalExp += gem.value;
        state.gemsCollected += 1;
        gemPool.release(gem);
        list.splice(i, 1);
      }
    }
  }

  // v0.4 叠层：带 stackChancePerLayer 的卡（explosive / frost）层数只加概率，
  // 概率 = base + stackChancePerLayer × (已有层数)，其余字段只在首层生效
  function applyStackChance(card) {
    const apply = card.apply;
    const stacks = state.levels[card.id] || 0;
    const delta = {};
    for (const key in apply) {
      if (key === 'stackChancePerLayer') continue;
      if (key === 'slowChance' || key === 'explosiveChance') {
        delta[key] = stacks === 0 ? apply[key] : apply.stackChancePerLayer;
      } else {
        delta[key] = stacks === 0 ? apply[key] : 0;
      }
    }
    stats.add(delta);
  }

  function applyCard(card) {
    if (card.apply && typeof card.apply.stackChancePerLayer === 'number') applyStackChance(card);
    else stats.add(card.apply);
    if (card.apply.maxHpAdd) {
      player.addMaxHp(card.apply.maxHpAdd, card.apply.healOnPick);
    }
    if (card.apply.shieldAdd) {
      player.addShield(card.apply.shieldAdd);
    }
    // 武器升级卡只加对应武器的等级，Lv 成长由 weapons.js 按表换算
    if (card.apply.weaponLevelAdd) {
      const targetId = card.requireWeapon || weapons.state.currentId;
      for (let i = 0; i < card.apply.weaponLevelAdd; i++) weapons.levelUp(targetId);
    }
    if (card.isCore) {
      // 第一步：选中核心只解锁，记录持有；等 Lv5 出独立进化卡
      if (state.cores.indexOf(card.requireWeapon) < 0) state.cores.push(card.requireWeapon);
    }
    if (card.isEvolution) {
      // 第二步：选中进化卡才变形，并消耗核心
      if (weapons.evolve(card.coreId)) {
        const at = state.cores.indexOf(card.requireWeapon);
        if (at >= 0) state.cores.splice(at, 1);
      }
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

  return {
    state: state,
    update: update,
    dropExp: dropExp,
    choose: choose,
    coreReady: coreReady,
    canEvolve: canEvolve
  };
}

module.exports = {
  createUpgrade: createUpgrade
};
