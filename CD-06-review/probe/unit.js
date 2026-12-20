'use strict';

// CD-06 只读复核：系统级探针（武器派生 / 弹道 / 环绕 / 升级卡 / CD-02–05 回归）
const ROOT = process.env.RG_ROOT || '/tmp/rg-cd06/roguelike';

const tables = require(ROOT + '/core/tables');
const tuning = require(ROOT + '/core/tuning');
const createStats = require(ROOT + '/systems/stats').createStats;
const createPlayer = require(ROOT + '/entities/player').createPlayer;
const createWeapons = require(ROOT + '/systems/weapons').createWeapons;
const createCombat = require(ROOT + '/systems/combat').createCombat;
const createUpgrade = require(ROOT + '/systems/upgrade').createUpgrade;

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
const noCrit = function () { return 0.99; };

function makeWorld(opts) {
  opts = opts || {};
  const stats = createStats();
  const player = createPlayer({ width: 720, height: 1280, stats: stats, characterId: opts.characterId || 'aira' });
  player.state.x = 360; player.state.y = 640;
  const weapons = createWeapons({ stats: stats, characterId: opts.characterId || 'aira' });
  if (opts.weaponId) weapons.setWeapon(opts.weaponId);
  const upgrade = createUpgrade({
    player: player, stats: stats, weapons: weapons,
    characterId: opts.characterId || 'aira',
    rng: opts.rng || mulberry32(1)
  });
  const combat = createCombat({
    player: player, stats: stats, weapons: weapons,
    width: 1400, height: 1280, rng: opts.combatRng || noCrit
  });
  return { stats: stats, player: player, weapons: weapons, upgrade: upgrade, combat: combat };
}
function atk(world) {
  const a = world.weapons.getAttack();
  return {
    id: a.id, mode: a.mode, level: a.level, damage: a.damage, interval: a.interval,
    count: a.count, range: a.range, pierce: a.pierce, radius: a.radius,
    spreadRad: a.spreadRad
  };
}
function deg(rad) { return rad * 180 / Math.PI; }
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }

// ---------------- D01 三把武器 Lv1 基础值 ----------------
(function () {
  const rows = {};
  const expect = {
    pulse: { damage: 12, interval: 0.8, count: 1, range: 520, radius: 0, spread: 0, mode: 'projectile' },
    scatter: { damage: 7, interval: 1.1, count: 3, range: 300, radius: 0, spread: 30, mode: 'projectile' },
    arc: { damage: 7, interval: 0.5, count: 0, range: 0, radius: 90, spread: 0, mode: 'orbit' }
  };
  let ok = true;
  Object.keys(expect).forEach(function (id) {
    const w = makeWorld();
    w.weapons.setWeapon(id);
    const a = atk(w);
    rows[id] = { mode: a.mode, damage: a.damage, interval: a.interval, count: a.count,
      range: a.range, radius: a.radius, spreadDeg: +deg(a.spreadRad).toFixed(4) };
    const e = expect[id];
    if (a.mode !== e.mode || !near(a.damage, e.damage) || !near(a.interval, e.interval) ||
        a.count !== e.count || !near(a.range, e.range) || !near(a.radius, e.radius) ||
        !near(deg(a.spreadRad), e.spread)) ok = false;
  });
  rec('D01', '三武器 Lv1 基础值符合 data/weapons.js（脉冲 12/0.8/1/520、散射 7/1.1/3/30°/300、电弧 7/0.5/半径 90）', ok,
    { table: rows });
})();

// ---------------- D02 Lv1–5 派生 ----------------
(function () {
  const rows = [];
  let ok = true;
  const cases = [
    { id: 'pulse', dmg: function (lv) { return 12 * (1 + 0.15 * (lv - 1)); }, interval: function () { return 0.8; } },
    { id: 'scatter', dmg: function () { return 7; }, interval: function (lv) { return 1.1 * (1 - 0.08 * (lv - 1)); } },
    { id: 'arc', dmg: function (lv) { return 7 * (1 + 0.15 * (lv - 1)); }, interval: function () { return 0.5; } }
  ];
  cases.forEach(function (c) {
    const w = makeWorld();
    w.weapons.setWeapon(c.id);
    for (let lv = 1; lv <= 5; lv++) {
      if (lv > 1) w.weapons.levelUp(c.id);
      const a = atk(w);
      if (a.level !== lv) ok = false;
      if (!near(a.damage, c.dmg(lv), 1e-9)) ok = false;
      if (!near(a.interval, c.interval(lv), 1e-9)) ok = false;
      rows.push({ id: c.id, lv: lv, damage: +a.damage.toFixed(4), interval: +a.interval.toFixed(5) });
    }
  });
  rec('D02', 'Lv1–5 按 levelGain 派生：脉冲伤害 12→19.2、散射间隔 1.1→0.748、电弧伤害 7→11.2', ok,
    { rows: rows });
})();

// ---------------- D03 通用伤害加成折算 ----------------
(function () {
  const w = makeWorld();
  w.stats.values.dmgPct = 0.15;
  const a = atk(w);
  rec('D03', '通用 dmgPct 折算进攻击：脉冲 12 × 1.15 = 13.8', near(a.damage, 13.8),
    { damage: a.damage, dmgPct: w.stats.values.dmgPct });
})();

// ---------------- D04 通用攻速叠乘 ----------------
(function () {
  const w = makeWorld();
  w.stats.values.attackSpeedPct = 0.12;
  const one = atk(w).interval;
  w.stats.values.attackSpeedPct = 0.24;
  const two = atk(w).interval;
  const s = makeWorld();
  s.weapons.setWeapon('scatter');
  for (let i = 0; i < 4; i++) s.weapons.levelUp('scatter');
  s.stats.values.attackSpeedPct = 0.24;
  const scatterLv5 = atk(s).interval;
  const expect = 1.1 * (1 - 0.32) * (1 - 0.24);
  rec('D04', '通用攻速在通用池内相加、与武器等级攻速叠乘（0.8×0.88=0.704；两卡 0.608；散射 Lv5+24% 为 0.56848）',
    near(one, 0.704) && near(two, 0.608) && near(scatterLv5, expect, 1e-9),
    { oneCard: one, twoCards: two, scatterLv5Plus24: scatterLv5, expectedScatter: expect,
      additiveAcrossWeaponLevelWouldBe: 1.1 * (1 - 0.56) });
})();

// ---------------- D05 projectileAdd / pierceAdd ----------------
(function () {
  const w = makeWorld();
  w.stats.values.projectileAdd = 1;
  w.stats.values.pierceAdd = 1;
  const p = atk(w);
  const a = makeWorld();
  a.weapons.setWeapon('arc');
  a.stats.values.projectileAdd = 1;
  const arc = atk(a);
  rec('D05', '弹数/穿透加成只对弹道武器生效：脉冲 1→2 发、穿透 0→1；电弧 count 仍 0',
    p.count === 2 && p.pierce === 1 && arc.count === 0,
    { pulse: { count: p.count, pierce: p.pierce }, arc: { count: arc.count, radius: arc.radius },
      note: 'projectileAdd 被无条件加到 attack.count，电弧也变成 1（结算不用 count，但探针/UI 会读到 1）' });
})();

// ---------------- D06 电弧半径加成（multishot 卡承诺 +10%） ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.projectileAdd = 1;
  w.stats.values.arcRadiusPct = 0.1;
  const a = atk(w);
  rec('D06', 'multishot 卡在电弧环下应“半径 +10%”（90→99），实测未消费 arcRadiusPct', near(a.radius, 99),
    { expected: 99, actual: a.radius, arcRadiusPct: w.stats.values.arcRadiusPct,
      card: 'data/upgrades.js:167-176 multishot apply.arcRadiusPct' });
})();

// ---------------- D07 电弧链加成（pierce 卡承诺 链 +1） ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.pierceAdd = 1;
  w.stats.values.arcChainAdd = 1;
  const hpBefore = {};
  const enemies = [];
  for (let i = 0; i < 4; i++) {
    const e = w.combat.spawnEnemy(360 + 80 + i * 20, 640, 'crawler'); // 80/100/120/140
    e.state.speed = 0;
    e.state.hp = 1000; e.state.maxHp = 1000;
    enemies.push(e);
  }
  for (let i = 0; i < 40; i++) w.combat.update(1 / 60); // 0.66s，至少 2 次结算
  enemies.forEach(function (e, i) { hpBefore[i] = e.state.hp; });
  const hitCount = enemies.filter(function (e) { return e.state.hp < 1000; }).length;
  rec('D07', 'pierce 卡在电弧环下应“链 +1”（额外目标），实测 arcChainAdd 无消费方，链目标不存在',
    hitCount > 3, { hits: hitCount, hp: hpBefore, distances: [80, 100, 120, 140],
      note: '当前仅半径 90+怪半径 14=104 内命中；120/140 未受影响' });
})();

// ---------------- D08 散射 3 发 30° ----------------
(function () {
  const w = makeWorld({ weaponId: 'scatter' });
  const e = w.combat.spawnEnemy(560, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1000;
  w.combat.update(1 / 60);
  const angles = w.combat.state.bullets.map(function (b) { return +deg(Math.atan2(b.dirY, b.dirX)).toFixed(3); });
  const sorted = angles.slice().sort(function (a, b) { return a - b; });
  rec('D08', '散射一次 3 发、总扇形 30°（-15°/0°/+15°）',
    w.combat.state.bullets.length === 3 && w.combat.state.bulletsFired === 3 &&
    near(sorted[0], -15, 1e-6) && near(sorted[1], 0, 1e-6) && near(sorted[2], 15, 1e-6),
    { bullets: w.combat.state.bullets.length, angles: angles, bulletsFired: w.combat.state.bulletsFired });
})();

// ---------------- D09 散射射程 300 与命中边界 ----------------
(function () {
  const life = (300 - 26) / tuning.projectile.speed;
  const frames = Math.ceil(life * 60);
  const analyticCenter = 26 + frames * tuning.projectile.speed / 60;
  function hitFar(d) {
    const w = makeWorld({ weaponId: 'scatter' });
    w.stats.values.pierceAdd = 2;
    const trigger = w.combat.spawnEnemy(640, 640, 'crawler'); // 280
    trigger.state.speed = 0; trigger.state.hp = 1e6;
    const far = w.combat.spawnEnemy(360 + d, 640, 'crawler');
    far.state.speed = 0; far.state.hp = 20;
    for (let i = 0; i < 40; i++) w.combat.update(1 / 60);
    return far.state.hp < 20;
  }
  const rows = { 320: hitFar(320), 324: hitFar(324), 326: hitFar(326), 330: hitFar(330) };
  rec('D09', '散射标称射程 300：子弹中心最远 306，320/324px 仍被命中、326 起不中（有效≈325）',
    rows[320] === false && rows[326] === false,
    { analyticCenterMax: analyticCenter, declaredRange: 300,
      hits: rows, bulletFrameStep: tuning.projectile.speed / 60, hitReach: 5 + 14,
      note: '帧步进 20px + 命中半径 19px 导致有效射程比表值多约 25px' });
})();

// ---------------- D10 脉冲射程 520 与 545 边界（CD-04 遗留） ----------------
(function () {
  const life = (520 - 26) / tuning.projectile.speed;
  const frames = Math.ceil(life * 60);
  const analyticCenter = 26 + frames * tuning.projectile.speed / 60;
  const results = {};
  [540, 545, 546, 550].forEach(function (D) {
    const w = makeWorld({ weaponId: 'pulse' });
    w.stats.values.pierceAdd = 1;
    const t = w.combat.spawnEnemy(860, 640, 'crawler'); // 500
    t.state.speed = 0; t.state.hp = 1e6;
    const far = w.combat.spawnEnemy(360 + D, 640, 'crawler');
    far.state.speed = 0; far.state.hp = 20;
    for (let i = 0; i < 40; i++) w.combat.update(1 / 60);
    results[D] = far.state.hp < 20;
  });
  rec('D10', '脉冲标称射程 520：子弹中心最远 526，540/545px 仍被命中、546 起不中（遗留项仅边界改善 1px）',
    results[540] === false && results[545] === false,
    { analyticCenterMax: analyticCenter, declaredRange: 520, hits: results,
      bulletFrameStep: tuning.projectile.speed / 60, hitReach: 5 + 14,
      legacy: 'CD-04-04 弹道 546：边界从 546 变为 545，仍超出表值 25px' });
})();

// ---------------- D11 电弧周期结算 ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  const enemies = [];
  [40, 70, 85].forEach(function (d) {
    const e = w.combat.spawnEnemy(360 + d, 640, 'crawler');
    e.state.speed = 0; e.state.hp = 1000; e.state.maxHp = 1000;
    enemies.push(e);
  });
  for (let i = 0; i < 63; i++) w.combat.update(1 / 60); // 1.05s：t=0 / 0.5 / 1.0 三次
  const hps = enemies.map(function (e) { return e.state.hp; });
  const strikes = (1000 - hps[0]) / 7;
  rec('D11', '电弧每 0.5s 对半径 90 内全部敌人结算一次（1.05s 三次、每个 21 伤害）',
    hps.every(function (hp) { return near(hp, 979); }) && near(strikes, 3),
    { hps: hps, strikes: strikes, damageDealt: w.combat.state.damageDealt,
      bulletsFired: w.combat.state.bulletsFired, lastDamage: w.combat.state.lastDamage });
})();

// ---------------- D12 电弧边界口径 ----------------
(function () {
  function hitAt(d, withTrigger) {
    const w = makeWorld({ weaponId: 'arc' });
    if (withTrigger) {
      const t = w.combat.spawnEnemy(360 + 50, 640, 'crawler');
      t.state.speed = 0; t.state.hp = 1000;
    }
    const e = w.combat.spawnEnemy(360 + d, 640, 'crawler');
    e.state.speed = 0; e.state.hp = 1000;
    for (let i = 0; i < 10; i++) w.combat.update(1 / 60);
    return e.state.hp < 1000;
  }
  const rows = { alone103: hitAt(103, false), withTrigger103: hitAt(103, true),
    withTrigger105: hitAt(105, true), withTrigger120: hitAt(120, true) };
  rec('D12', '电弧索敌用中心 90、结算用 90+怪半径 14=104：单独 103 不触发，旁边有 90 内目标时 103 会挨打',
    rows.alone103 === false && rows.withTrigger103 === true && rows.withTrigger105 === false,
    { results: rows, targetRadius: tables.enemy('crawler').radius,
      note: '口径不一致：索敌半径 90 与结算半径 104 需与策划确认' });
})();

// ---------------- D13 电弧无目标不空转 ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  for (let i = 0; i < 60; i++) w.combat.update(1 / 60);
  const noDamage = w.combat.state.damageDealt;
  const e = w.combat.spawnEnemy(360 + 50, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1000;
  w.combat.update(1 / 60);
  rec('D13', '电弧半径内无敌人时不结算、不产生空转；敌人进圈当帧立即结算', noDamage === 0 && e.state.hp === 993,
    { damageBefore: noDamage, hpAfterEnter: e.state.hp, lastDamage: w.combat.state.lastDamage });
})();

// ---------------- D14 电弧不产生子弹 ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  const e = w.combat.spawnEnemy(360 + 50, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1000;
  for (let i = 0; i < 120; i++) w.combat.update(1 / 60);
  rec('D14', '电弧为瞬时范围结算，不创建子弹（bulletsFired / bullets 均为 0）',
    w.combat.state.bulletsFired === 0 && w.combat.state.bullets.length === 0,
    { bulletsFired: w.combat.state.bulletsFired, bullets: w.combat.state.bullets.length, hp: e.state.hp });
})();

// ---------------- D15 武器升级卡只加对应武器 ----------------
(function () {
  const w = makeWorld({ weaponId: 'scatter' });
  const card = tables.cards.filter(function (c) { return c.id === 'weapon_scatter'; })[0];
  w.upgrade.state.offered = [card];
  w.upgrade.state.active = true;
  w.upgrade.choose(0);
  const levels = clone(w.weapons.state.levels);
  const a = atk(w);
  rec('D15', '散射升级卡只抬散射等级（scatter 1→2，pulse/arc 仍 1），派生间隔 1.1→1.012',
    levels.scatter === 2 && levels.pulse === 1 && levels.arc === 1 && near(a.interval, 1.012),
    { levels: levels, interval: a.interval, damage: a.damage, origin: card.requireWeapon });
})();

// ---------------- D16 等级跨武器切换保留 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  const card = tables.cards.filter(function (c) { return c.id === 'weapon_pulse'; })[0];
  for (let i = 0; i < 2; i++) {
    w.upgrade.state.offered = [card]; w.upgrade.state.active = true; w.upgrade.choose(0);
  }
  const lvPulseBefore = w.weapons.levelOf('pulse');
  w.weapons.setWeapon('scatter');
  const scatterAtk = atk(w);
  w.weapons.setWeapon('pulse');
  const back = atk(w);
  rec('D16', '武器等级跨切换保留：脉冲升到 Lv3 后切散射再切回，仍 Lv3 且伤害 15.6',
    lvPulseBefore === 3 && back.level === 3 && near(back.damage, 15.6) && scatterAtk.level === 1,
    { pulseLevel: back.level, pulseDamage: back.damage, scatterLevelWhenSwitched: scatterAtk.level,
      levels: clone(w.weapons.state.levels) });
})();

// ---------------- D17 武器满级后卡移出 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  const card = tables.cards.filter(function (c) { return c.id === 'weapon_pulse'; })[0];
  for (let i = 0; i < 4; i++) {
    w.upgrade.state.offered = [card]; w.upgrade.state.active = true; w.upgrade.choose(0);
  }
  const lv = w.weapons.levelOf('pulse');
  const maxed = w.upgrade.state.maxed.indexOf('weapon_pulse') >= 0;
  let seen = 0;
  for (let i = 0; i < 200; i++) {
    w.upgrade.state.exp = w.upgrade.state.expToNext;
    w.upgrade.update(1 / 60);
    w.upgrade.state.offered.forEach(function (c) { if (c.id === 'weapon_pulse') seen++; });
    w.upgrade.state.active = false; w.upgrade.state.offered = [];
  }
  rec('D17', '武器升级卡 4 层后武器 Lv5、卡进 maxed 并不再出现', lv === 5 && maxed && seen === 0,
    { weaponLevel: lv, maxLevel: tables.weapon('pulse').maxLevel, maxed: maxed, offeredAfter: seen });
})();

// ---------------- D18 requireWeapon 卡池过滤（三武器） ----------------
(function () {
  const rows = [];
  let ok = true;
  ['pulse', 'scatter', 'arc'].forEach(function (id) {
    const w = makeWorld({ weaponId: id, rng: mulberry32(10) });
    const forbidden = { pulse: ['weapon_scatter', 'weapon_arc', 'core_scatter', 'core_arc'],
      scatter: ['weapon_pulse', 'weapon_arc', 'core_pulse', 'core_arc'],
      arc: ['weapon_pulse', 'weapon_scatter', 'core_pulse', 'core_scatter'] }[id];
    let leak = 0; let noRelated = 0;
    for (let i = 0; i < 300; i++) {
      w.upgrade.state.exp = w.upgrade.state.expToNext;
      w.upgrade.update(1 / 60);
      let related = 0;
      w.upgrade.state.offered.forEach(function (c) {
        if (forbidden.indexOf(c.id) >= 0) leak++;
        if (c.requireWeapon === id) related++;
      });
      if (related === 0) noRelated++;
      w.upgrade.state.active = false; w.upgrade.state.offered = [];
    }
    rows.push({ weapon: id, leak: leak, noRelated: noRelated, draws: w.upgrade.state.draws });
    if (leak !== 0 || noRelated !== 0) ok = false;
  });
  rec('D18', '三把武器下 requireWeapon 过滤零泄漏、每个 offer 至少 1 张相关卡', ok, { rows: rows });
})();

// ---------------- D19 卡池 18 张 / 稀有度 / 保底（CD-04 回归） ----------------
(function () {
  const cards = tables.cards;
  const byRarity = { common: 0, rare: 0, epic: 0 };
  cards.forEach(function (c) { byRarity[c.rarity]++; });
  const fakeWeapons = { state: { currentId: 'none', levels: {} }, levelUp: function () { return 0; } };
  const w0 = makeWorld();
  const pityRules = clone(tables.rules);
  pityRules.rarityWeights = { common: 100, rare: 0, epic: 0 };
  const w = createUpgrade({ player: w0.player, stats: w0.stats, weapons: fakeWeapons,
    characterId: 'aira', rng: mulberry32(20), rules: pityRules });
  const rows = [];
  for (let i = 0; i < 8; i++) {
    w.state.exp = w.state.expToNext;
    w.update(1 / 60);
    rows.push({ draw: w.state.draws, high: w.state.offered.filter(function (c) { return c.rarity !== 'common'; }).length,
      pity: w.state.pityCounter });
    w.state.active = false; w.state.offered = [];
  }
  const okPity = rows[5].high > 0 && rows[0].high === 0;
  rec('D19', '卡池 18 张（8/5/5），保底按 offer 计数：连续 5 次无高稀有第 6 次必出', cards.length === 18 &&
    byRarity.common === 8 && byRarity.rare === 5 && byRarity.epic === 5 && okPity,
    { total: cards.length, byRarity: byRarity, pityRows: rows });
})();

// ---------------- D20 18 张卡逐张生效（CD-04 回归） ----------------
(function () {
  const rows = [];
  tables.cards.forEach(function (card) {
    const w = makeWorld({ weaponId: card.requireWeapon || 'pulse' });
    w.upgrade.state.offered = [card];
    w.upgrade.state.active = true;
    const beforeHp = w.player.state.hp;
    const lvBefore = w.weapons.levelOf(card.requireWeapon || 'pulse');
    w.upgrade.choose(0);
    let ok = true;
    const detail = {};
    Object.keys(card.apply).forEach(function (k) {
      if (typeof card.apply[k] !== 'number') return;
      if (k === 'weaponLevelAdd') {
        const lv = w.weapons.levelOf(card.requireWeapon || 'pulse');
        detail.weaponLevel = lv;
        if (lv !== lvBefore + card.apply[k]) ok = false;
        return;
      }
      if (k === 'maxHpAdd' || k === 'shieldAdd' || k === 'healOnPick') return;
      detail[k] = w.stats.values[k];
      if (!near(w.stats.values[k], card.apply[k])) ok = false;
    });
    if (card.apply.maxHpAdd) {
      detail.maxHp = w.player.state.maxHp;
      if (w.player.state.maxHp !== 100 + card.apply.maxHpAdd) ok = false;
      detail.hp = w.player.state.hp;
      if (!near(w.player.state.hp, Math.min(w.player.state.maxHp, beforeHp + (card.apply.healOnPick || 0)))) ok = false;
    }
    if (card.apply.shieldAdd) {
      detail.shieldMax = w.player.state.shieldMax;
      if (w.player.state.shieldMax !== card.apply.shieldAdd) ok = false;
    }
    if (card.isCore) {
      detail.cores = w.upgrade.state.cores.slice();
      if (w.upgrade.state.cores.indexOf(card.requireWeapon) < 0) ok = false;
    }
    detail.active = w.upgrade.state.active;
    if (w.upgrade.state.levels[card.id] !== 1) ok = false;
    rows.push({ id: card.id, ok: ok, detail: detail });
  });
  const bad = rows.filter(function (r) { return !r.ok; });
  rec('D20', '18 张卡逐张 apply 生效（数值/加血/护盾/武器等级/核心记录）', bad.length === 0,
    { total: rows.length, failed: bad.map(function (r) { return r.id; }), sample: rows.slice(0, 3) });
})();

// ---------------- R01 死亡实体不再造成接触伤害（CD-04 回归） ----------------
(function () {
  const w = makeWorld();
  const e = w.combat.spawnEnemy(360 + 30, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 5; e.state.dead = true;
  const hp0 = w.player.state.hp;
  w.combat.update(1 / 60);
  rec('R01', '死亡敌人不再移动/造成接触伤害（CD-04-02 已修）', w.player.state.hp === hp0,
    { hpBefore: hp0, hpAfter: w.player.state.hp, deadEnemies: 1 });
})();

// ---------------- R02 damageDealt 有效伤害（CD-04 回归） ----------------
(function () {
  const w = makeWorld();
  const e = w.combat.spawnEnemy(360 + 200, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1;
  for (let i = 0; i < 20; i++) { w.combat.update(1 / 60); if (w.combat.state.kills) break; }
  rec('R02', 'damageDealt 只计有效伤害、damageRaw 记满额（1HP 敌人：有效 1 / 原始 12）',
    w.combat.state.damageDealt === 1 && w.combat.state.damageRaw === 12,
    { damageDealt: w.combat.state.damageDealt, damageRaw: w.combat.state.damageRaw, kills: w.combat.state.kills });
})();

// ---------------- R03 经验曲线 / 拾取（CD-04 回归） ----------------
(function () {
  const w = makeWorld();
  const seq = [];
  for (let i = 0; i < 6; i++) {
    seq.push(w.upgrade.state.expToNext);
    w.upgrade.state.exp = w.upgrade.state.expToNext;
    w.upgrade.update(1 / 60);
    w.upgrade.state.active = false; w.upgrade.state.offered = [];
  }
  const ok = JSON.stringify(seq) === JSON.stringify([8, 13, 18, 23, 28, 33]);
  const w2 = makeWorld();
  w2.upgrade.dropExp(w2.player.state.x + 75, w2.player.state.y, 1);
  for (let i = 0; i < 60; i++) w2.upgrade.update(1 / 60);
  rec('R03', '经验曲线 8+5(n-1) 与拾取半径 80 正常（CD-04 回归）', ok && w2.upgrade.state.exp === 1,
    { curve: seq, collected: w2.upgrade.state.gemsCollected, exp: w2.upgrade.state.exp });
})();

// ---------------- R04 宝石池满并入 ----------------
(function () {
  const w = makeWorld();
  for (let i = 0; i < tuning.pool.gems + 3; i++) w.upgrade.dropExp(100 + i, 100, 1);
  rec('R04', '宝石池满（256）后并入最近一颗，经验不丢、不无限堆积',
    w.upgrade.state.gems.length === tuning.pool.gems && w.upgrade.state.gemsMerged === 3,
    { gems: w.upgrade.state.gems.length, merged: w.upgrade.state.gemsMerged,
      poolSize: tuning.pool.gems, gemPoolActive: w.upgrade.state.pools.gems.active });
})();

// ---------------- R05 玩家基础数值（CD-02 回归） ----------------
(function () {
  const w = makeWorld();
  const base = w.player.base;
  const dashOk = w.player.startDash(1, 0);
  rec('R05', '玩家基础值读 data/characters.js：HP100 / 移速 242 / 冲刺 8s·120px·0.3s 无敌',
    base.maxHp === 100 && base.speed === 242 && base.dashCooldown === 8 &&
    base.dashDistance === 120 && dashOk && w.player.state.dashCd === 8,
    { maxHp: base.maxHp, speed: base.speed, dashCooldown: base.dashCooldown,
      dashDistance: base.dashDistance, invincible: w.player.state.invincible });
})();

// ---------------- R06 伤害数字上限 / 池 / 网格（CD-05 回归） ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  for (let i = 0; i < 40; i++) {
    const e = w.combat.spawnEnemy(360 + 40 + (i % 5) * 5, 640 + (i % 7) * 5, 'crawler');
    e.state.speed = 0; e.state.hp = 1e6;
  }
  for (let i = 0; i < 120; i++) w.combat.update(1 / 60);
  const s = w.combat.state;
  rec('R06', '伤害数字上限 30、对象池零泄漏、网格有查询且无耗尽崩溃',
    s.damageNumbers.length <= tuning.combat.damageNumber.cap &&
    s.damageNumbersPeak <= tuning.combat.damageNumber.cap &&
    s.pools.enemies.active === s.enemies.length &&
    s.pools.damageNumbers.active === s.damageNumbers.length &&
    s.grid.inserted === s.enemies.filter(function (e) { return !e.state.dead; }).length &&
    s.grid.queries > 0,
    { damageNumbers: s.damageNumbers.length, peak: s.damageNumbersPeak,
      enemyPool: s.pools.enemies, numberPool: s.pools.damageNumbers,
      grid: { inserted: s.grid.inserted, queries: s.grid.queries, lastCandidates: s.grid.lastCandidates } });
})();

// ---------------- S01 stats 死字段 ----------------
(function () {
  const fs = require('fs');
  const files = ['systems/combat.js', 'systems/weapons.js', 'systems/upgrade.js',
    'entities/player.js', 'entities/enemy.js', 'core/app.js', 'core/combat_scene.js', 'core/levelup_scene.js'];
  const src = files.map(function (f) { return fs.readFileSync(ROOT + '/' + f, 'utf8'); }).join('\n');
  const keys = require(ROOT + '/systems/stats').NUMERIC_KEYS;
  const dead = [];
  keys.forEach(function (k) {
    const re = new RegExp("['\"]" + k + "['\"]|values\\." + k + "\\b");
    if (!re.test(src)) dead.push(k);
  });
  rec('S01', 'stats 死字段仅剩 arcChainAdd / arcRadiusPct（武器升级卡“条件适配”未接线）',
    dead.length === 2 && dead.indexOf('arcChainAdd') >= 0 && dead.indexOf('arcRadiusPct') >= 0,
    { deadKeys: dead, totalKeys: keys.length });
})();

// ---------------- S02 魔法数扫描（逻辑层） ----------------
(function () {
  const fs = require('fs');
  const files = ['systems/combat.js', 'systems/weapons.js', 'systems/upgrade.js',
    'entities/player.js', 'entities/enemy.js', 'core/grid.js', 'core/pool.js'];
  const rows = [];
  let total = 0;
  files.forEach(function (f) {
    const lines = fs.readFileSync(ROOT + '/' + f, 'utf8').split('\n');
    const samples = [];
    let count = 0;
    lines.forEach(function (line, i) {
      const code = line.replace(/\/\/.*$/, '');
      if (/Math\.PI/.test(code)) return;
      const m = code.match(/(?<![\w.])\d+(?:\.\d+)?/g);
      if (!m) return;
      const meaningful = m.filter(function (n) { return n !== '0' && n !== '1' && n !== '2'; });
      if (!meaningful.length) return;
      count += meaningful.length;
      if (samples.length < 3) samples.push((i + 1) + ': ' + line.trim());
    });
    total += count;
    rows.push({ file: f, count: count, samples: samples });
  });
  rec('S02', '战斗/武器/升级逻辑层魔法数已收敛（仅剩攻速下限 0.05 与百分比刻度 100）', total <= 2,
    { total: total, rows: rows.filter(function (r) { return r.count > 0; }) });
})();

// ---------------- S03 冲刺 UI 引用已移除的 tuning 键 ----------------
(function () {
  const fs = require('fs');
  const src = fs.readFileSync(ROOT + '/core/combat_scene.js', 'utf8');
  const usesCooldown = /tuning\.dash\.cooldown/.test(src);
  const ratio = Math.max(0, Math.min(1, 0 / tuning.dash.cooldown));
  rec('S03', '占位 HUD 仍读 tuning.dash.cooldown（已迁到 data/characters），比值为 NaN，冷却环永远显示可用',
    false, { usesTuningDashCooldown: usesCooldown, tuningDashKeys: Object.keys(tuning.dash),
      ratioWithCd8: ratio === ratio ? ratio : 'NaN', note: 'combat_scene.js:121' });
})();

// ---------------- S04 数据表交叉一致性 ----------------
(function () {
  const weapons = tables.weaponList;
  const cardIds = {};
  tables.cards.forEach(function (c) { cardIds[c.id] = c; });
  const rows = [];
  let ok = true;
  weapons.forEach(function (w) {
    const card = cardIds[w.upgradeCardId];
    const coreCard = cardIds[w.evolution.coreId];
    const row = { weapon: w.id, upgradeCardId: w.upgradeCardId, cardExists: !!card,
      cardRequireWeapon: card ? card.requireWeapon : null,
      coreId: w.evolution.coreId, coreExists: !!coreCard };
    if (!card || card.requireWeapon !== w.id || !coreCard) ok = false;
    rows.push(row);
  });
  rec('S04', 'data/weapons.js ↔ data/upgrades.js 交叉引用一致（升级卡/核心卡都存在且回指武器）', ok,
    { rows: rows });
})();

// ---------------- D21 通用伤害只折算一次（防双计） ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  w.stats.values.dmgPct = 0.15;
  const e = w.combat.spawnEnemy(560, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1000;
  for (let i = 0; i < 30; i++) { w.combat.update(1 / 60); if (w.combat.state.lastDamage) break; }
  const pulseDmg = w.combat.state.lastDamage;
  const a = makeWorld({ weaponId: 'arc' });
  a.stats.values.dmgPct = 0.15;
  const e2 = a.combat.spawnEnemy(360 + 50, 640, 'crawler');
  e2.state.speed = 0; e2.state.hp = 1000;
  for (let i = 0; i < 3; i++) a.combat.update(1 / 60);
  const arcDmg = a.combat.state.lastDamage;
  rec('D21', '通用 dmgPct 只折算一次：脉冲 12×1.15=13.8→14、电弧 7×1.15=8.05→8（非 16/9 的双计）',
    pulseDmg === 14 && arcDmg === 8,
    { pulseDamage: pulseDmg, arcDamage: arcDmg, dmgPct: 0.15,
      doubleWouldBe: { pulse: Math.round(12 * 1.15 * 1.15), arc: Math.round(7 * 1.15 * 1.15) } });
})();

// ---------------- D22 切武器后卡池立即跟随 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse', rng: mulberry32(30) });
  function drawMany(n) {
    const ids = {};
    for (let i = 0; i < n; i++) {
      w.upgrade.state.exp = w.upgrade.state.expToNext;
      w.upgrade.update(1 / 60);
      w.upgrade.state.offered.forEach(function (c) { ids[c.id] = 1; });
      w.upgrade.state.active = false; w.upgrade.state.offered = [];
    }
    return ids;
  }
  const pulsePool = drawMany(80);
  w.weapons.setWeapon('scatter');
  const scatterPool = drawMany(80);
  rec('D22', '切换武器后卡池立即跟随：脉冲时出 weapon_pulse/core_pulse，切散射后不再出',
    !!pulsePool.weapon_pulse && !!scatterPool.weapon_scatter && !scatterPool.weapon_pulse &&
    !scatterPool.core_pulse,
    { pulsePool: Object.keys(pulsePool), scatterPool: Object.keys(scatterPool) });
})();

// ---------------- D23 稀有度权重 70/25/5（CD-04 回归） ----------------
(function () {
  const fakeWeapons = { state: { currentId: 'none', levels: {} }, levelUp: function () { return 0; } };
  const w0 = makeWorld();
  const rules = clone(tables.rules);
  rules.pity.missThreshold = 99999;
  const w = createUpgrade({ player: w0.player, stats: w0.stats, weapons: fakeWeapons,
    characterId: 'aira', rng: mulberry32(31), rules: rules });
  const count = { common: 0, rare: 0, epic: 0 };
  let total = 0;
  for (let i = 0; i < 3000; i++) {
    w.state.exp = w.state.expToNext;
    w.update(1 / 60);
    w.state.offered.forEach(function (c) { count[c.rarity]++; total++; });
    w.state.active = false; w.state.offered = [];
  }
  const pct = { common: count.common / total, rare: count.rare / total, epic: count.epic / total };
  rec('D23', '稀有度权重 70/25/5 抽样（3000 offer，关闭保底）',
    Math.abs(pct.common - 0.7) < 0.02 && Math.abs(pct.rare - 0.25) < 0.02 && Math.abs(pct.epic - 0.05) < 0.01,
    { total: total, pct: { common: +pct.common.toFixed(4), rare: +pct.rare.toFixed(4), epic: +pct.epic.toFixed(4) } });
})();

// ---------------- D24 铁壁起手散射 ----------------
(function () {
  const w = makeWorld({ characterId: 'ironwall' });
  const a = atk(w);
  rec('D24', '角色表生效：铁壁起手散射炮 Lv1（7 / 1.1 / 3 / 300），HP 125、移速 209',
    a.id === 'scatter' && a.damage === 7 && w.player.state.maxHp === 125 && w.player.base.speed === 209,
    { attack: { id: a.id, damage: a.damage, interval: a.interval, count: a.count, range: a.range },
      maxHp: w.player.state.maxHp, speed: w.player.base.speed, initialWeapon: 'scatter' });
})();

// ---------------- D25 非法武器 id ----------------
(function () {
  const w = makeWorld();
  const changed = w.weapons.setWeapon('nope');
  rec('D25', '切到不存在的武器 id 返回 false、当前武器不变', changed === false &&
    w.weapons.state.currentId === 'pulse', { changed: changed, current: w.weapons.state.currentId });
})();

// ---------------- D26 散射加弹数后扇形仍为 30° ----------------
(function () {
  const w = makeWorld({ weaponId: 'scatter' });
  w.stats.values.projectileAdd = 1;
  const e = w.combat.spawnEnemy(560, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1000;
  w.combat.update(1 / 60);
  const angles = w.combat.state.bullets.map(function (b) { return deg(Math.atan2(b.dirY, b.dirX)); })
    .sort(function (a, b) { return a - b; });
  rec('D26', '散射弹数 +1 后 4 发仍总扇形 30°（步进 10°）',
    angles.length === 4 && near(angles[3] - angles[0], 30, 1e-6),
    { bullets: angles.length, angles: angles.map(function (a) { return +a.toFixed(2); }),
      totalSpread: +(angles[3] - angles[0]).toFixed(2) });
})();

// ---------------- D27 电弧下冻结/爆炸卡是否生效 ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.slowChance = 1; w.stats.values.slowPct = 0.3; w.stats.values.slowDuration = 1;
  w.stats.values.explosiveChance = 1; w.stats.values.explosiveRadius = 40; w.stats.values.explosiveDmgPct = 0.95;
  const e1 = w.combat.spawnEnemy(360 + 40, 640, 'crawler');
  const e2 = w.combat.spawnEnemy(360 + 60, 640, 'crawler');
  [e1, e2].forEach(function (e) { e.state.speed = 0; e.state.hp = 1000; e.state.maxHp = 1000; });
  w.combat.update(1 / 60);
  rec('D27', '电弧结算不触发冻结/爆炸（两者只在弹道 applyHit 路径），电弧下这两张卡空转',
    e1.state.slowTimer === 0 && e2.state.hp === 993,
    { slowTimer: e1.state.slowTimer, hp1: e1.state.hp, hp2: e2.state.hp,
      expectedIfExplode: 986, note: 'slowChance/explosiveChance 仅在 applyHit 内消费，orbitStrike 不经过' });
})();

// ---------------- R07 接触伤害与无敌帧（CD-03 回归） ----------------
(function () {
  const w = makeWorld();
  const e = w.combat.spawnEnemy(360 + 34, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 1e6;
  w.combat.update(1 / 60);
  const hp1 = w.player.state.hp;
  for (let i = 0; i < 30; i++) w.combat.update(1 / 60);
  rec('R07', '存活敌人接触造成 8 点伤害，0.5s 无敌帧内不连续掉血（CD-03 回归）',
    hp1 === 92 && w.player.state.hp === 92,
    { hpAfterFirstContact: hp1, hpAfter30Frames: w.player.state.hp,
      distance: 34, invincible: w.player.state.invincible });
})();

// ---------------- R08 移速与场地边界（CD-02 回归） ----------------
(function () {
  const w = makeWorld();
  const x0 = w.player.state.x;
  w.player.update(1 / 60, 1, 0, false);
  const step = w.player.state.x - x0;
  w.player.state.x = 719;
  w.player.update(1 / 60, 1, 0, false);
  rec('R08', '移速 242 px/s（单帧 4.03px）与右边界夹取到 700（CD-02 回归）',
    near(step, 242 / 60, 1e-9) && w.player.state.x === 700,
    { stepPerFrame: step, expected: 242 / 60, clampedX: w.player.state.x });
})();

// ---------------- D28 派生确实读 data 表（改表即生效） ----------------
(function () {
  const def = tables.weapon('pulse');
  const oldDamage = def.attack.damage;
  const oldInterval = def.attack.interval;
  const before = atk(makeWorld({ weaponId: 'pulse' }));
  def.attack.damage = 20;
  def.attack.interval = 1.0;
  const after = atk(makeWorld({ weaponId: 'pulse' }));
  def.attack.damage = oldDamage;
  def.attack.interval = oldInterval;
  rec('D28', '派生实时读 data/weapons.js（把脉冲改成 20/1.0 后 getAttack 立即跟随），无硬编码',
    near(before.damage, 12) && near(before.interval, 0.8) && near(after.damage, 20) && near(after.interval, 1.0),
    { before: { damage: before.damage, interval: before.interval },
      afterTableChange: { damage: after.damage, interval: after.interval },
      restored: { damage: def.attack.damage, interval: def.attack.interval } });
})();

console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
