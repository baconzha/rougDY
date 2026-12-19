'use strict';

// CD-04 只读复核：系统级探针（不触碰平台层，不修改仓库代码）
const ROOT = process.env.RG_ROOT || '/tmp/rg-cd04/roguelike';
const tuning = require(ROOT + '/core/tuning');
const createStats = require(ROOT + '/systems/stats').createStats;
const createPlayer = require(ROOT + '/entities/player').createPlayer;
const createUpgrade = require(ROOT + '/systems/upgrade').createUpgrade;
const createCombat = require(ROOT + '/systems/combat').createCombat;

const out = [];
function rec(id, name, pass, evidence) {
  out.push({ id: id, name: name, pass: !!pass, evidence: evidence });
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function makeWorld(opts) {
  opts = opts || {};
  const stats = createStats();
  const player = createPlayer({ width: 720, height: 1280, stats: stats });
  player.state.x = 360; player.state.y = 640;
  const upgrade = createUpgrade({
    player: player,
    stats: stats,
    rng: opts.rng || Math.random,
    weaponId: opts.weaponId,
    config: opts.config,
    expConfig: opts.expConfig
  });
  return { stats: stats, player: player, upgrade: upgrade, state: upgrade.state };
}

// ---------- P01 卡池 18 张 / 稀有度分布 ----------
(function () {
  const cards = tuning.upgrades;
  const byRarity = { common: 0, rare: 0, epic: 0 };
  const ids = {};
  let dup = 0;
  cards.forEach(function (c) {
    byRarity[c.rarity] = (byRarity[c.rarity] || 0) + 1;
    if (ids[c.id]) dup++; ids[c.id] = 1;
  });
  rec('P01', '卡池总数 18 且 id 唯一、稀有度 6/6/6', cards.length === 18 && dup === 0 &&
    byRarity.common === 6 && byRarity.rare === 6 && byRarity.epic === 6,
    { total: cards.length, byRarity: byRarity, duplicateIds: dup, offerCount: tuning.upgrade.offerCount });
})();

// ---------- P02 升级曲线公式 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(1) });
  const seq = [];
  for (let i = 0; i < 10; i++) {
    seq.push({ level: w.state.level, need: w.state.expToNext });
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    w.state.active = false; w.state.offered = [];
  }
  const expected = seq.map(function (s) { return 8 + 5 * (s.level - 1); });
  const ok = JSON.stringify(seq.map(function (s) { return s.need; })) === JSON.stringify(expected);
  rec('P02', '曲线 expToNext = 8 + 5×(level-1)，无漂移', ok,
    { levels: seq.map(function (s) { return s.level + ':' + s.need; }).join(' ') });
})();

// ---------- P03 溢出经验保留 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(2) });
  w.state.exp = 20;
  w.upgrade.update(1 / 60);
  rec('P03', '升级只扣除当前阈值，溢出经验保留到下一级', w.state.level === 2 && w.state.exp === 12,
    { level: w.state.level, exp: w.state.exp, expToNext: w.state.expToNext });
})();

// ---------- P04 选择后连续升级（checkLevelUp 链） ----------
(function () {
  const w = makeWorld({ rng: mulberry32(3) });
  w.state.exp = 26; // 8 + 13 + 5
  w.upgrade.update(1 / 60);
  const first = { active: w.state.active, level: w.state.level };
  w.state.offered = [tuning.upgrades[0]];
  w.upgrade.choose(0);
  rec('P04', '选卡后剩余经验立即续升一级并再次弹卡', first.active && w.state.active &&
    w.state.level === 3 && w.state.exp === 5,
    { firstLevel: first.level, afterChooseLevel: w.state.level, exp: w.state.exp, active: w.state.active });
})();

// ---------- P05 三选一期间冻结经验/宝石 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(4) });
  w.state.exp = 8;
  w.upgrade.update(1 / 60);
  const before = { gems: w.state.gems.length, exp: w.state.exp, active: w.state.active };
  w.upgrade.dropExp(w.player.state.x, w.player.state.y);
  w.upgrade.update(1);
  rec('P05', 'active 时 update 不拾取宝石、经验不增长', before.active &&
    w.state.gems.length === before.gems + 1 && w.state.exp === before.exp,
    { before: before, gemsAfter: w.state.gems.length, expAfter: w.state.exp });
})();

// ---------- P06 保底按 offer 计数 ----------
(function () {
  const cfg = clone(tuning.upgrade);
  cfg.rarityWeights = { common: 100, rare: 0, epic: 0 };
  const w = makeWorld({ rng: mulberry32(6), config: cfg, weaponId: 'pulse' });
  const rows = [];
  for (let i = 0; i < 8; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    const high = w.state.offered.filter(function (c) { return c.rarity !== 'common'; }).length;
    rows.push({ draw: w.state.draws, high: high, pity: w.state.pityCounter });
    w.state.active = false; w.state.offered = [];
  }
  const ok = rows[0].high === 0 && rows[1].high === 0 && rows[2].high === 0 && rows[3].high === 0 &&
    rows[4].high === 0 && rows[5].high > 0 && rows[6].high === 0;
  rec('P06', '连续 5 次无稀有，第 6 次 offer 强制稀有以上，随后计数清零', ok, rows);
})();

// ---------- P07 稀有度权重抽样 ----------
(function () {
  const cfg = clone(tuning.upgrade);
  cfg.rarityWeights = { common: 70, rare: 25, epic: 5 };
  cfg.pityThreshold = 99999;
  const w = makeWorld({ rng: mulberry32(7), config: cfg, weaponId: 'none' });
  const count = { common: 0, rare: 0, epic: 0 };
  let total = 0;
  for (let i = 0; i < 3000; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    w.state.offered.forEach(function (c) { count[c.rarity]++; total++; });
    w.state.active = false; w.state.offered = [];
  }
  const pct = { common: count.common / total, rare: count.rare / total, epic: count.epic / total };
  const ok = Math.abs(pct.common - 0.7) < 0.02 && Math.abs(pct.rare - 0.25) < 0.02 &&
    Math.abs(pct.epic - 0.05) < 0.01;
  rec('P07', '稀有度权重 70/25/5 抽样（3000 offer，关闭保底与武器保底）', ok,
    { total: total, pct: { common: +pct.common.toFixed(4), rare: +pct.rare.toFixed(4), epic: +pct.epic.toFixed(4) } });
})();

// ---------- P08 满层移出 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(8) });
  w.state.levels.move = 3; // maxStack 3
  let seenMove = 0;
  for (let i = 0; i < 300; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    w.state.offered.forEach(function (c) { if (c.id === 'move') seenMove++; });
    w.state.active = false; w.state.offered = [];
  }
  rec('P08', '满层卡（move 3/3）不再进入 offer', seenMove === 0,
    { draws: w.state.draws, moveOffered: seenMove, maxed: w.state.maxed });
})();

// ---------- P09 卡池全满不阻塞 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(9) });
  tuning.upgrades.forEach(function (c) { w.state.levels[c.id] = c.maxStack; });
  w.state.exp = 1000;
  const lv0 = w.state.level;
  w.upgrade.update(1 / 60);
  rec('P09', '卡池全满时 openOffer 不弹窗、经验继续结算且不卡死', w.state.active === false &&
    w.state.level > lv0 && w.state.offered.length === 0,
    { levelFrom: lv0, levelTo: w.state.level, expLeft: w.state.exp, active: w.state.active });
})();

// ---------- P10 requireWeapon 过滤 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(10), weaponId: 'pulse' });
  const forbidden = { weapon_scatter: 1, weapon_arc: 1, core_scatter: 1, core_arc: 1 };
  let leak = 0; let noRelated = 0;
  for (let i = 0; i < 300; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    let related = 0;
    w.state.offered.forEach(function (c) {
      if (forbidden[c.id]) leak++;
      if (c.requireWeapon === 'pulse') related++;
    });
    if (related === 0) noRelated++;
    w.state.active = false; w.state.offered = [];
  }
  rec('P10', '武器卡按 requireWeapon=pulse 过滤，且每个 offer 至少 1 张相关卡', leak === 0 && noRelated === 0,
    { draws: w.state.draws, forbiddenLeak: leak, offersWithoutRelated: noRelated,
      maxed: w.state.maxed });
})();

// ---------- P11 切武器后卡池跟随 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(11), weaponId: 'scatter' });
  const ids = {};
  for (let i = 0; i < 300; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    w.state.offered.forEach(function (c) { ids[c.id] = 1; });
    w.state.active = false; w.state.offered = [];
  }
  const ok = !ids.weapon_pulse && !ids.core_pulse && !ids.weapon_arc && !ids.core_arc &&
    (!!ids.weapon_scatter || w.state.maxed.indexOf('weapon_scatter') >= 0);
  rec('P11', 'weaponId=scatter 时只出散射相关武器卡', ok, { seen: Object.keys(ids) });
})();

// ---------- P12 非法选择 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(12) });
  const r1 = w.upgrade.choose(0); // 未激活
  w.state.exp = 8; w.upgrade.update(1 / 60);
  const r2 = w.upgrade.choose(2); // 只有 3 张，索引 2 合法
  const w2 = makeWorld({ rng: mulberry32(13) });
  w2.state.exp = 8; w2.upgrade.update(1 / 60);
  const r3 = w2.upgrade.choose(3); // 越界
  rec('P12', '未激活/越界选择返回 false 且不改变状态', r1 === false && r2 === true && r3 === false,
    { inactiveChoose: r1, validChoose: r2, outOfRange: r3, levelAfter: w2.state.level });
})();

// ---------- P13 18 张卡逐张生效 ----------
(function () {
  const rows = [];
  tuning.upgrades.forEach(function (card) {
    const w = makeWorld({ rng: mulberry32(20), weaponId: card.requireWeapon || 'pulse' });
    w.state.offered = [card];
    w.state.active = true;
    const beforeHp = w.player.state.hp;
    w.upgrade.choose(0);
    let ok = true;
    const detail = {};
    Object.keys(card.apply).forEach(function (k) {
      if (typeof card.apply[k] !== 'number') return;
      const want = card.apply[k];
      const got = w.stats.values[k];
      detail[k] = got;
      if (Math.abs(got - want) > 1e-9) ok = false;
    });
    if (card.apply.maxHpAdd) {
      detail.playerMaxHp = w.player.state.maxHp;
      if (w.player.state.maxHp !== 100 + card.apply.maxHpAdd) ok = false;
      detail.hp = w.player.state.hp;
      if (w.player.state.hp !== Math.min(w.player.state.maxHp, beforeHp + card.apply.maxHpAdd)) ok = false;
    }
    if (card.apply.shieldAdd) {
      detail.shieldMax = w.player.state.shieldMax;
      if (w.player.state.shieldMax !== card.apply.shieldAdd) ok = false;
    }
    if (card.apply.core) {
      detail.cores = w.state.cores.slice();
      if (w.state.cores.indexOf(card.apply.core) < 0) ok = false;
    }
    detail.levels = w.state.levels[card.id];
    detail.lastChoice = w.state.lastChoice;
    detail.active = w.state.active;
    if (w.state.levels[card.id] !== 1 || w.state.active !== false) ok = false;
    rows.push({ id: card.id, ok: ok, detail: detail });
  });
  const bad = rows.filter(function (r) { return !r.ok; });
  rec('P13', '18 张卡逐张 apply 生效（数值/加血/护盾/进化核心/层数）', bad.length === 0,
    { total: rows.length, failed: bad.length, failedIds: bad.map(function (r) { return r.id; }),
      sample: rows.slice(0, 2) });
})();

// ---------- P14 stats 键消费情况（死数值） ----------
(function () {
  const fs = require('fs');
  const files = ['core/app.js', 'core/combat_scene.js', 'core/levelup_scene.js',
    'entities/player.js', 'entities/enemy.js', 'systems/combat.js', 'systems/spawn.js', 'systems/upgrade.js'];
  const src = files.map(function (f) { return fs.readFileSync(ROOT + '/' + f, 'utf8'); }).join('\n');
  const keys = require(ROOT + '/systems/stats').NUMERIC_KEYS;
  const unused = [];
  const used = {};
  keys.forEach(function (k) {
    const re = new RegExp("values\\." + k + "\\b|['\"]" + k + "['\"]");
    if (!re.test(src)) unused.push(k); else used[k] = true;
  });
  rec('P14', 'stats 死数值：weaponLevel / maxHpAdd / shieldAdd 只累加、无运行时消费方',
    unused.length === 3 && unused.indexOf('weaponLevel') >= 0 && unused.indexOf('maxHpAdd') >= 0 &&
    unused.indexOf('shieldAdd') >= 0,
    { unusedInRuntime: unused, weaponLevelMeaning: '武器升级卡的 weaponLevel 只累加，未被战斗读取；仅 dmgPct 实际生效',
      maxHpAddMeaning: 'hp 卡同时写 stats.maxHpAdd 与 player.maxHp，stats 侧无人读取（潜在双计风险）',
      shieldAddMeaning: 'shield 卡同时写 stats.shieldAdd 与 player.shieldMax，stats 侧无人读取' });
})();

// ---------- P15 单次 offer 无重复且不超过 3 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(15) });
  let dup = 0; let over = 0;
  for (let i = 0; i < 500; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    const ids = w.state.offered.map(function (c) { return c.id; });
    if (new Set(ids).size !== ids.length) dup++;
    if (ids.length > 3) over++;
    w.state.active = false; w.state.offered = [];
  }
  rec('P15', 'offer 不重复且不超过 3 张', dup === 0 && over === 0, { draws: w.state.draws, dupOffers: dup, overCount: over });
})();

// ---------- P16 拾取半径与磁力卡 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(16) });
  w.upgrade.dropExp(w.player.state.x + 95, w.player.state.y);
  for (let i = 0; i < 10; i++) w.upgrade.update(1 / 60);
  const noMagnet = w.state.gemsCollected;
  const w2 = makeWorld({ rng: mulberry32(17) });
  w2.stats.values.pickupRadiusPct = 0.25;
  w2.upgrade.dropExp(w2.player.state.x + 95, w2.player.state.y);
  for (let i = 0; i < 60; i++) w2.upgrade.update(1 / 60);
  rec('P16', '拾取半径 80，磁力卡 +25% 后 95px 宝石可吸附拾取', noMagnet === 0 && w2.state.gemsCollected === 1,
    { noMagnet: { collected: noMagnet, radius: 80 }, withMagnet: { collected: w2.state.gemsCollected, radius: 100 } });
})();

// ---------- P17 击杀掉经验（战斗→成长接线） ----------
(function () {
  const w = makeWorld({ rng: mulberry32(18) });
  const combat = createCombat({ player: w.player, stats: w.stats, onKill: w.upgrade.dropExp, rng: mulberry32(19) });
  const e = combat.spawnEnemy(w.player.state.x + 100, w.player.state.y, 'crawler');
  e.state.hp = 1;
  for (let i = 0; i < 20; i++) { combat.update(1 / 60); if (combat.state.kills > 0) break; }
  rec('P17', '敌人死亡经由 onKill 在尸体坐标落 1 颗宝石', combat.state.kills === 1 &&
    w.state.gems.length === 1 && w.state.gems[0].value === tuning.exp.gemValue,
    { kills: combat.state.kills, gems: w.state.gems, gemValue: tuning.exp.gemValue });
})();

// ---------- P18 升级卡对战斗数值的实际影响 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(20) });
  const combat = createCombat({ player: w.player, stats: w.stats, rng: mulberry32(21) });
  w.player.state.x = 360; w.player.state.y = 640;
  const e = combat.spawnEnemy(360 + 300, 640, 'crawler');
  e.state.hp = 10000;
  for (let i = 0; i < 60; i++) combat.update(1 / 60); // 先打一发基础伤害
  const base = combat.state.lastDamage;
  const card = tuning.upgrades.filter(function (c) { return c.id === 'power'; })[0];
  w.state.offered = [card]; w.state.active = true; w.upgrade.choose(0);
  for (let i = 0; i < 120; i++) combat.update(1 / 60);
  const buffed = combat.state.lastDamage;
  rec('P18', '火力校准（+15%）后实战单发伤害从 12 提升', base === 12 && buffed > base,
    { baseDamage: base, buffedDamage: buffed, dmgPct: w.stats.values.dmgPct });
})();

// ---------- ---------- CD-03 遗留项 ----------
// ---------- L1 弹道 546 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(30) });
  w.stats.values.pierce = 1;
  const combat = createCombat({ player: w.player, stats: w.stats, rng: mulberry32(31) });
  w.player.state.x = 360; w.player.state.y = 640;
  const near = combat.spawnEnemy(360 + 500, 640, 'crawler');
  const far = combat.spawnEnemy(360 + 545, 640, 'crawler');
  let maxBulletX = 0;
  for (let i = 0; i < 60; i++) {
    combat.update(1 / 60);
    combat.state.bullets.forEach(function (b) { if (b.x > maxBulletX) maxBulletX = b.x; });
  }
  const spawnOffset = w.player.state.radius + 6;
  rec('L1', '弹道 546：射程 520 + 出生偏移 26 = 546，超出索敌射程的 545px 敌人仍被命中',
    Math.round(spawnOffset + tuning.weapon.pulse.range) === 546 && far.state.hp < 20,
    { range: tuning.weapon.pulse.range, spawnOffset: spawnOffset,
      effectiveReach: spawnOffset + tuning.weapon.pulse.range,
      maxBulletX: Math.round(maxBulletX), playerCenterX: 360,
      farEnemyDistance: 545, farEnemyHp: far.state.hp, nearEnemyHp: near.state.hp });
})();

// ---------- L2 死亡帧接触伤害 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(32) });
  const combat = createCombat({ player: w.player, stats: w.stats, rng: mulberry32(33) });
  w.player.state.x = 360; w.player.state.y = 640;
  const e = combat.spawnEnemy(360 + 39.5, 640, 'crawler');
  e.state.hp = 10;
  const hits = [];
  const orig = w.player.takeDamage;
  w.player.takeDamage = function (a) {
    const deadCount = combat.state.enemies.filter(function (x) { return x.state.dead; }).length;
    const r = orig.call(w.player, a);
    hits.push({ amount: a, deadEnemiesAtHit: deadCount, accepted: r, hpAfter: w.player.state.hp });
    return r;
  };
  combat.update(1 / 60);
  rec('L2', '死亡帧接触伤害：本帧被击杀的敌人仍在 updateEnemies 内对玩家造成 8 点伤害',
    hits.length === 1 && hits[0].deadEnemiesAtHit === 1 && hits[0].amount === 8,
    { playerHpAfter: w.player.state.hp, hits: hits, kills: combat.state.kills,
      order: 'updateBullets(击杀) -> updateEnemies(含死亡敌人) -> removeDeadEnemies' });
})();

// ---------- L3 damageDealt 溢出 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(34) });
  const combat = createCombat({ player: w.player, stats: w.stats, rng: function () { return 0.99; } });
  w.player.state.x = 360; w.player.state.y = 640;
  const e = combat.spawnEnemy(360 + 200, 640, 'crawler');
  e.state.hp = 1;
  for (let i = 0; i < 20; i++) { combat.update(1 / 60); if (combat.state.kills) break; }
  rec('L3', 'damageDealt 计溢出：1 HP 敌人吃了 12 点单发，统计记满 12（溢出 11）',
    combat.state.kills === 1 && combat.state.damageDealt === 12,
    { enemyHp: 1, damageDealt: combat.state.damageDealt, overkill: combat.state.damageDealt - 1,
      bulletDamage: tuning.weapon.pulse.damage });
})();

// ---------- L4 魔法数扫描 ----------
(function () {
  const fs = require('fs');
  const path = require('path');
  const files = ['core/app.js', 'core/combat_scene.js', 'core/levelup_scene.js',
    'entities/player.js', 'entities/enemy.js', 'systems/combat.js', 'systems/spawn.js'];
  const skip = /^\s*\/\//;
  const rows = [];
  files.forEach(function (f) {
    const lines = fs.readFileSync(ROOT + '/' + f, 'utf8').split('\n');
    let count = 0; const samples = [];
    lines.forEach(function (line, i) {
      if (skip.test(line)) return;
      const code = line.replace(/\/\/.*$/, '');
      const m = code.match(/(?<![\w.])\d+(?:\.\d+)?/g);
      if (!m) return;
      const meaningful = m.filter(function (n) { return n !== '0' && n !== '1' && n !== '2'; });
      if (!meaningful.length) return;
      count += meaningful.length;
      if (samples.length < 4) samples.push(i + 1 + ': ' + line.trim().slice(0, 78));
    });
    rows.push({ file: f, numericLiterals: count, samples: samples });
  });
  const total = rows.reduce(function (a, r) { return a + r.numericLiterals; }, 0);
  rec('L4', '魔法数仍有残留（逻辑/占位 UI 中的裸数字）', total > 0,
    { totalNumericLiteralsExclTuning: total,
      byFile: rows.map(function (r) { return r.file + '=' + r.numericLiterals; }).join(' '),
      samples: rows.filter(function (r) { return r.numericLiterals > 0; }).slice(0, 4) });
})();

// ---------- L5 探针坐标覆盖 ----------
(function () {
  const probe = require(ROOT + '/core/probe');
  const keys = Object.keys(probe.state);
  const hasEnemyCoords = probe.state.combat.enemyPositions !== undefined || probe.state.enemies !== undefined;
  rec('L5', '探针坐标：仅 nearest 宝石坐标，缺敌坐标/宝石列表；cardCenters 仅在激活时非空',
    !hasEnemyCoords && probe.state.exp.nearestX === null && probe.state.exp.nearestY === null,
    { topLevel: keys, combatKeys: Object.keys(probe.state.combat), expKeys: Object.keys(probe.state.exp),
      upgradeKeys: Object.keys(probe.state.upgrade) });
})();

// ---------- P19 实际点满后移出卡池 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(40) });
  const moveCard = tuning.upgrades.filter(function (c) { return c.id === 'move'; })[0];
  for (let i = 0; i < 3; i++) {
    w.state.offered = [moveCard];
    w.state.active = true;
    w.upgrade.choose(0);
  }
  let seen = 0;
  for (let i = 0; i < 200; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    w.state.offered.forEach(function (c) { if (c.id === 'move') seen++; });
    w.state.active = false; w.state.offered = [];
  }
  const moveMaxedCount = w.state.maxed.filter(function (id) { return id === 'move'; }).length;
  rec('P19', 'move 实际点满 3 次后移出卡池，maxed 仅记 1 次', w.state.levels.move === 3 && seen === 0 &&
    moveMaxedCount === 1, { levels: w.state.levels.move, offeredAfter: seen, maxedCount: moveMaxedCount,
      maxed: w.state.maxed });
})();

// ---------- P20 保底不变量：出高即清零，未出高逐次 +1 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(41) });
  let bad = 0; const badRows = [];
  let prev = 0;
  for (let i = 0; i < 800; i++) {
    w.state.exp = w.state.expToNext;
    w.upgrade.update(1 / 60);
    const high = w.state.offered.filter(function (c) { return c.rarity !== 'common'; }).length;
    const expect = high > 0 ? 0 : prev + 1;
    if (w.state.pityCounter !== expect) {
      bad++;
      if (badRows.length < 3) badRows.push({ draw: w.state.draws, high: high, prev: prev, actual: w.state.pityCounter });
    }
    prev = w.state.pityCounter;
    w.state.active = false; w.state.offered = [];
  }
  rec('P20', '保底不变量成立：出稀有即清零，否则按 offer +1（800 次）', bad === 0,
    { draws: w.state.draws, violations: bad, samples: badRows });
})();

// ---------- P21 卡池不足 3 张时降级出牌 ----------
(function () {
  const w = makeWorld({ rng: mulberry32(42) });
  tuning.upgrades.forEach(function (c) {
    if (c.id !== 'power' && c.id !== 'rapid') w.state.levels[c.id] = c.maxStack;
  });
  w.state.exp = w.state.expToNext;
  w.upgrade.update(1 / 60);
  const len = w.state.offered.length;
  const ids = w.state.offered.map(function (c) { return c.id; });
  const before = w.stats.values.dmgPct;
  w.upgrade.choose(0);
  rec('P21', '仅剩 2 张卡时 offer 降级为 2 张且选卡正常生效', len === 2 && w.state.offered.length === 0 &&
    w.stats.values.dmgPct > before, { offered: ids, offeredLen: len, statsAfter: w.stats.values,
      active: w.state.active });
})();

// ---------- P22 三选一命中区域 ----------
(function () {
  const scene = require(ROOT + '/core/levelup_scene');
  const centers = scene.cardCenters();
  const probes = [
    { name: 'card1', x: 360, y: 540, want: 0 },
    { name: 'card2', x: 360, y: 750, want: 1 },
    { name: 'card3', x: 360, y: 960, want: 2 },
    { name: 'card1-top-edge', x: 360, y: 450, want: 0 },
    { name: 'card3-bottom-edge', x: 360, y: 1050, want: 2 },
    { name: 'gap', x: 360, y: 645, want: -1 },
    { name: 'left-outside', x: 20, y: 540, want: -1 },
    { name: 'below-list', x: 360, y: 1051, want: -1 }
  ];
  const rows = probes.map(function (p) { return { name: p.name, hit: scene.hitTest(p.x, p.y), want: p.want }; });
  const bad = rows.filter(function (r) { return r.hit !== r.want; });
  rec('P22', '占位面板命中区：3 张卡中心/边缘命中，间隙与卡外返回 -1', bad.length === 0,
    { centers: centers, rows: rows, failed: bad });
})();

// ---------- P23 逻辑坐标↔触摸坐标换算 ----------
(function () {
  const screen = require(ROOT + '/core/screen');
  const viewport = screen.createViewport({ width: 1080, height: 2340 });
  const client = { x: 360 * viewport.scale + viewport.offsetX, y: 960 * viewport.scale + viewport.offsetY };
  const logical = screen.toLogical(viewport, client.x, client.y);
  const scene = require(ROOT + '/core/levelup_scene');
  rec('P23', '1080×2340 画布：逻辑坐标→client→逻辑往返误差 < 0.01，且点中第 3 张', viewport.scale === 1.5 &&
    viewport.offsetY === 210 && Math.abs(logical.x - 360) < 0.01 && Math.abs(logical.y - 960) < 0.01 &&
    scene.hitTest(logical.x, logical.y) === 2,
    { viewport: viewport, client: client, logical: logical, hit: scene.hitTest(logical.x, logical.y) });
})();

console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
