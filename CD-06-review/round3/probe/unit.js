'use strict';

// CD-06 只读复核：系统级探针（武器派生 / 弹道 / 环绕 / 升级卡 / CD-02–05 回归）
const ROOT = process.env.RG_ROOT || '/tmp/rg-cd06c/roguelike';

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
    spreadRad: a.spreadRad, spreadDeg: a.spreadDeg, chain: a.chain, maxLevel: a.maxLevel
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
  rec('D01', '三武器 Lv1 基础值符合 data/weapons.js（脉冲 12/0.8/1/520、散射 7/1.1/3/30°/300、电弧 7/0.5/半径 90/count 1）', ok,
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
  const arcBase = atk(a);
  a.stats.values.projectileAdd = 2;
  const arc = atk(a);
  rec('D05', '弹数/穿透只对弹道武器生效：脉冲 1→2 发、穿透 1；电弧 count 保持表值 0',
    p.count === 2 && p.pierce === 1 && arcBase.count === 0 && arc.count === 0,
    { pulse: { count: p.count, pierce: p.pierce },
      arc: { baseCount: arcBase.count, withProjectileAdd2: arc.count, radius: arc.radius } });
})();

// ---------------- D06 电弧半径加成（multishot 卡 +10%） ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.projectileAdd = 1;
  w.stats.values.arcRadiusPct = 0.1;
  const a = atk(w);
  rec('D06', 'multishot 卡在电弧环下半径 +10%（90→99），弹数保持表值 0',
    near(a.radius, 99) && a.count === 0,
    { expected: 99, actual: a.radius, count: a.count, arcRadiusPct: w.stats.values.arcRadiusPct });
})();

// ---------------- D07 电弧 pierce→链（转换） ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  const card = tables.cards.filter(function (c) { return c.id === 'pierce'; })[0];
  w.upgrade.state.offered = [card]; w.upgrade.state.active = true; w.upgrade.choose(0);
  const one = atk(w);
  w.upgrade.state.offered = [card]; w.upgrade.state.active = true; w.upgrade.choose(0);
  const two = atk(w);
  const pulse = makeWorld({ weaponId: 'pulse' });
  pulse.stats.values.pierceAdd = 2;
  pulse.stats.values.arcChainAdd = 2;
  const p = atk(pulse);
  rec('D07', '穿透卡每层把电弧链 +1（1→2 层为 1→2），且不会把链值带到弹道武器',
    one.chain === 1 && one.pierce === 0 && two.chain === 2 && p.chain === 0,
    { arcChainAfter1: one.chain, arcChainAfter2: two.chain, arcPierce: one.pierce,
      pulseChain: p.chain, pierceStacks: w.upgrade.state.levels.pierce });
})();

// ---------------- D31 链击 N=0/1/2 的命中范围 ----------------
(function () {
  function run(n) {
    const w = makeWorld({ weaponId: 'arc' });
    w.stats.values.arcChainAdd = n;
    w.stats.values.pierceAdd = n;
    const trig = w.combat.spawnEnemy(360 + 50, 640, 'crawler');
    trig.state.speed = 0; trig.state.hp = 1000; trig.state.maxHp = 1000;
    const outs = [95, 120, 150].map(function (d) {
      const e = w.combat.spawnEnemy(360 + d, 640, 'crawler');
      e.state.speed = 0; e.state.hp = 1000; e.state.maxHp = 1000;
      return e;
    });
    for (let i = 0; i < 63; i++) w.combat.update(1 / 60); // 3 次结算
    return { chain: atk(w).chain, trig: trig.state.hp, outs: outs.map(function (e) { return e.state.hp; }) };
  }
  const n0 = run(0); const n1 = run(1); const n2 = run(2);
  rec('D31', '链击 N=0/1/2：N=0 半径外不掉血；N=1 只打最近 95；N=2 打 95/120，150 不掉血；每次 7 点、3 次共 21',
    n0.chain === 0 && n0.outs.join() === '1000,1000,1000' &&
    n1.chain === 1 && n1.outs[0] === 979 && n1.outs[1] === 1000 && n1.outs[2] === 1000 &&
    n2.chain === 2 && n2.outs[0] === 979 && n2.outs[1] === 979 && n2.outs[2] === 1000 &&
    n2.trig === 979,
    { n0: n0, n1: n1, n2: n2, distances: [95, 120, 150], strikes: 3 });
})();

// ---------------- D32 链击不触发效果、不再链 ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.arcChainAdd = 1;
  w.stats.values.pierceAdd = 1;
  w.stats.values.slowChance = 1; w.stats.values.slowPct = 0.3; w.stats.values.slowDuration = 1;
  w.stats.values.explosiveChance = 1; w.stats.values.explosiveRadius = 40; w.stats.values.explosiveDmgPct = 0.95;
  const A = w.combat.spawnEnemy(360 + 50, 640, 'crawler');
  A.state.speed = 0; A.state.hp = 1000; A.state.maxHp = 1000;
  const B = w.combat.spawnEnemy(360 + 110, 640, 'crawler'); // 链 1 目标
  B.state.speed = 0; B.state.hp = 1000; B.state.maxHp = 1000;
  const C = w.combat.spawnEnemy(360 + 145, 640, 'crawler'); // 与 B 相距 35，用于探测 B 是否触发爆炸/继续链
  C.state.speed = 0; C.state.hp = 1000; C.state.maxHp = 1000;
  w.combat.update(1 / 60);
  rec('D32', '链击只结算伤害：B 不掉冻结、不触发爆炸、不继续链（C 满血）；A 正常触发命中效果',
    A.state.hp === 993 && A.state.slowTimer > 0 && B.state.hp === 993 &&
    B.state.slowTimer === 0 && B.state.effectTick === -1 &&
    C.state.hp === 1000 && C.state.slowTimer === 0,
    { aHp: A.state.hp, aSlow: A.state.slowTimer, bHp: B.state.hp,
      bSlow: B.state.slowTimer, bEffectTick: B.state.effectTick,
      cHp: C.state.hp, cSlow: C.state.slowTimer,
      note: '若链击判效果/继续链，C 会被 B 的爆炸或二次链打到' });
})();

// ---------------- D33 90.0 边界：AOE 与链的分界 ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.arcChainAdd = 1;
  w.stats.values.pierceAdd = 1;
  w.stats.values.slowChance = 1; w.stats.values.slowPct = 0.3; w.stats.values.slowDuration = 1;
  const inside = w.combat.spawnEnemy(360 + 90, 640, 'crawler'); // 恰好 90，归 AOE
  inside.state.speed = 0; inside.state.hp = 1000;
  const outside = w.combat.spawnEnemy(360 + 90.1, 640, 'crawler'); // 90.1，归链击
  outside.state.speed = 0; outside.state.hp = 1000;
  w.combat.update(1 / 60);
  rec('D33', '90.0 归 AOE（会冻结）、90.1 归链击（不冻结）：边界与索敌 <= 一致',
    inside.state.hp === 993 && inside.state.slowTimer > 0 &&
    outside.state.hp === 993 && outside.state.slowTimer === 0,
    { insideHp: inside.state.hp, insideSlow: inside.state.slowTimer,
      outsideHp: outside.state.hp, outsideSlow: outside.state.slowTimer });
})();

// ---------------- D30 首帧射程初始化 ----------------
(function () {
  const p = makeWorld({ weaponId: 'pulse' });
  const a = makeWorld({ weaponId: 'arc' });
  rec('D30', '首帧即初始化射程：脉冲 weaponRange/bulletRange=520，电弧=90（不再等第一次 updateWeapon）',
    p.combat.state.weaponRange === 520 && p.combat.state.bulletRange === 520 &&
    a.combat.state.weaponRange === 90 && a.combat.state.bulletRange === 90,
    { pulse: { weaponRange: p.combat.state.weaponRange, bulletRange: p.combat.state.bulletRange },
      arc: { weaponRange: a.combat.state.weaponRange, bulletRange: a.combat.state.bulletRange } });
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

// ---------------- D09 散射射程 300：325 不掉血、290 击杀 ----------------
(function () {
  const w = makeWorld({ weaponId: 'scatter' });
  const near = w.combat.spawnEnemy(360 + 290, 640, 'crawler');
  near.state.speed = 0; near.state.hp = 7;
  const far = w.combat.spawnEnemy(360 + 325, 640, 'crawler');
  far.state.speed = 0; far.state.hp = 20;
  for (let i = 0; i < 120; i++) w.combat.update(1 / 60);
  const w2 = makeWorld({ weaponId: 'scatter' });
  w2.stats.values.pierceAdd = 3;
  const t = w2.combat.spawnEnemy(360 + 290, 640, 'crawler');
  t.state.speed = 0; t.state.hp = 1e6;
  for (let i = 0; i < 60; i++) w2.combat.update(1 / 60);
  rec('D09', '散射射程 300：290px 击杀、325px 不掉血，子弹回收射程 300',
    near.state.dead === true && far.state.hp === 20 && w2.combat.state.bulletRange === 300,
    { nearDead: near.state.dead, farHp: far.state.hp, farDist: 325,
      bulletRange: w2.combat.state.bulletRange, kills: w.combat.state.kills });
})();

// ---------------- D10 脉冲射程 520：545 不掉血、500 击杀 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  const near = w.combat.spawnEnemy(360 + 500, 640, 'crawler');
  near.state.speed = 0; near.state.hp = 12;
  const far = w.combat.spawnEnemy(360 + 545, 640, 'crawler');
  far.state.speed = 0; far.state.hp = 20;
  for (let i = 0; i < 90; i++) w.combat.update(1 / 60);
  const w2 = makeWorld({ weaponId: 'pulse' });
  w2.stats.values.pierceAdd = 3;
  const t = w2.combat.spawnEnemy(360 + 500, 640, 'crawler');
  t.state.speed = 0; t.state.hp = 1e6;
  for (let i = 0; i < 90; i++) w2.combat.update(1 / 60);
  rec('D10', '脉冲射程 520：500px 击杀、545px 不掉血，子弹回收射程 520',
    near.state.dead === true && far.state.hp === 20 && w2.combat.state.bulletRange === 520,
    { nearDead: near.state.dead, farHp: far.state.hp, farDist: 545,
      bulletRange: w2.combat.state.bulletRange, kills: w.combat.state.kills });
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

// ---------------- D12 电弧索敌/结算统一圆心距 90 ----------------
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
  const rows = { alone89_9: hitAt(89.9, false), alone90_0: hitAt(90, false),
    alone90_1: hitAt(90.1, false), with103: hitAt(103, true), with120: hitAt(120, true) };
  rec('D12', '电弧索敌按圆心距 <=90：89.9/90.0 命中、90.1 不触发、103/120 不再被网格体积误伤',
    rows.alone89_9 === true && rows.alone90_0 === true && rows.alone90_1 === false &&
    rows.with103 === false && rows.with120 === false,
    { results: rows, radius: 90 });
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
  rec('S01', 'stats 16 个键全部有运行时消费方（arcChainAdd / arcRadiusPct 已接线）', dead.length === 0,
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
  rec('S02', '魔法数扫描：新增攻速钳制常量 0.8 / 0.2 / 0.05 与默认 maxLevel 5 未入 tuning', total <= 2,
    { total: total, rows: rows.filter(function (r) { return r.count > 0; }) });
})();

// ---------------- S03 冲刺冷却 UI 不再 NaN ----------------
(function () {
  const fs = require('fs');
  const src = fs.readFileSync(ROOT + '/core/combat_scene.js', 'utf8');
  const oldKey = /tuning\.dash\.cooldown/.test(src);
  const usesMax = /player\.dashCdMax/.test(src);
  const w = makeWorld();
  w.player.startDash(1, 0);
  const ratio = Math.max(0, Math.min(1, w.player.state.dashCd / (w.player.state.dashCdMax || 1)));
  rec('S03', 'HUD 冲刺冷却改用 dashCdMax：不再引用已删除的 tuning.dash.cooldown，比值为有限数',
    !oldKey && usesMax && Number.isFinite(ratio) && ratio === 1,
    { usesTuningDashCooldown: oldKey, usesDashCdMax: usesMax, ratio: ratio,
      dashCd: w.player.state.dashCd, dashCdMax: w.player.state.dashCdMax,
      tuningDashKeys: Object.keys(tuning.dash) });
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
  rec('D27', '电弧 AOE 已接入冻结/爆炸：1 次结算内 2 个敌人各触发一次，伤害 986（7 直伤 + 7 爆炸）',
    e1.state.slowTimer === 1 && e1.state.hp === 986 && e2.state.hp === 986,
    { slowTimer: e1.state.slowTimer, hp1: e1.state.hp, hp2: e2.state.hp,
      expected: 986, chance: 'slow 1 / explosive 1' });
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

// ---------------- T01 同一 tick 同敌只判一次命中效果 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  w.stats.values.slowChance = 1; w.stats.values.slowPct = 0.3; w.stats.values.slowDuration = 1;
  w.stats.values.explosiveChance = 1; w.stats.values.explosiveRadius = 40; w.stats.values.explosiveDmgPct = 0.95;
  const A = w.combat.spawnEnemy(360 + 80, 640, 'crawler');
  A.state.speed = 0; A.state.hp = 1000; A.state.maxHp = 1000;
  const B = w.combat.spawnEnemy(360 + 100, 640, 'crawler');
  B.state.speed = 0; B.state.hp = 1000; B.state.maxHp = 1000;
  let slowA = 0;
  const orig = A.applySlow;
  A.applySlow = function (pct, dur) { slowA += 1; return orig.call(A, pct, dur); };
  w.combat.update(1 / 60); // 开火：子弹到 46px
  w.combat.setWeapon('arc'); // 下一帧电弧与子弹同 tick 命中 A（80px）
  w.combat.update(1 / 60);
  rec('T01', '同一 tick 电弧与残留子弹同时命中同一敌人：命中效果只判一次（冰冻 1 次、爆炸 1 次）',
    slowA === 1 && A.state.hp === 981 && B.state.hp === 993,
    { slowApplications: slowA, aHp: A.state.hp, bHp: B.state.hp,
      expected: { aHp: 1000 - 7 - 12, bHp: 1000 - 7 },
      note: 'effectTick 守卫；若失守 B 会再吃 11 点爆炸伤害（982）、A 会被冰冻两次' });
})();

// ---------------- T02 爆炸不连锁、不触发冰冻 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  w.stats.values.slowChance = 1; w.stats.values.slowPct = 0.3; w.stats.values.slowDuration = 1;
  w.stats.values.explosiveChance = 1; w.stats.values.explosiveRadius = 40; w.stats.values.explosiveDmgPct = 0.95;
  const A = w.combat.spawnEnemy(360 + 200, 640, 'crawler');
  A.state.speed = 0; A.state.hp = 1000; A.state.maxHp = 1000;
  const B = w.combat.spawnEnemy(560, 680, 'crawler'); // 距 A 40，爆炸范围内、弹道外
  B.state.speed = 0; B.state.hp = 1000; B.state.maxHp = 1000;
  for (let i = 0; i < 40; i++) { w.combat.update(1 / 60); if (A.state.hp < 1000) break; }
  rec('T02', '爆炸只结算伤害，不触发二次爆炸/冰冻：A 只吃直击 12，B 只吃一次爆炸 11',
    A.state.hp === 988 && B.state.hp === 989 && B.state.slowTimer === 0 && A.state.slowTimer > 0,
    { aHp: A.state.hp, bHp: B.state.hp, bSlowTimer: B.state.slowTimer, aSlowTimer: A.state.slowTimer,
      expected: { aHp: 988, bHp: 989 },
      note: '若 B 反向连锁，A 会再掉一次爆炸伤害（977）' });
})();

// ---------------- T03 命中效果概率不打折 ----------------
(function () {
  function runArc(chance) {
    const w = makeWorld({ weaponId: 'arc', combatRng: function () { return 0.4; } });
    w.stats.values.slowChance = chance;
    w.stats.values.slowPct = 0.3;
    w.stats.values.slowDuration = 1;
    const e = w.combat.spawnEnemy(360 + 40, 640, 'crawler');
    e.state.speed = 0; e.state.hp = 1000; e.state.maxHp = 1000;
    let count = 0;
    const orig = e.applySlow;
    e.applySlow = function (pct, dur) { count += 1; return orig.call(e, pct, dur); };
    for (let i = 0; i < 63; i++) w.combat.update(1 / 60); // 电弧 3 次结算
    return count;
  }
  const half = runArc(0.5); // rng 0.4 < 0.5 必中
  const low = runArc(0.1);  // rng 0.4 > 0.1 必不中
  rec('T03', '电弧命中效果按卡面概率全额结算（0.5 命中 3/3；若被打 0.5 折会 0/3），控制组 0.1 为 0',
    half === 3 && low === 0, { chance50: half, chance10: low, strikes: 3, rng: 0.4 });
})();

// ---------------- D29 攻速 +80% 钳制 ----------------
(function () {
  const w = makeWorld({ weaponId: 'pulse' });
  w.stats.values.attackSpeedPct = 2.0;
  const p = atk(w);
  const s = makeWorld({ weaponId: 'scatter' });
  for (let i = 0; i < 4; i++) s.weapons.levelUp('scatter');
  s.stats.values.attackSpeedPct = 2.0;
  const sc = atk(s);
  rec('D29', '攻速加成钳制在 +80%（间隔系数 ≥0.2）：脉冲 0.16、散射 Lv5 钳到 0.22 并置 speedCapped',
    near(p.interval, 0.16) && near(sc.interval, 0.22) && s.weapons.state.speedCapped === true,
    { pulseInterval: p.interval, scatterInterval: sc.interval,
      scatterUncappedWouldBe: 1.1 * 0.68 * 0.2, speedCapped: s.weapons.state.speedCapped });
})();

// ---------------- D34 链击无最大距离上限（观察） ----------------
(function () {
  const w = makeWorld({ weaponId: 'arc' });
  w.stats.values.arcChainAdd = 1;
  w.stats.values.pierceAdd = 1;
  const trig = w.combat.spawnEnemy(360 + 50, 640, 'crawler');
  trig.state.speed = 0; trig.state.hp = 1000;
  const far = w.combat.spawnEnemy(360 + 2000, 640, 'crawler');
  far.state.speed = 0; far.state.hp = 1000;
  w.combat.update(1 / 60);
  rec('D34', '链击只按最近 N 选择、没有最大距离限制：2000px 的敌人也会被链一次',
    far.state.hp === 993, { farDistance: 2000, farHp: far.state.hp,
      note: '数据表未定义链击最大距离，需确认是否允许打视野外目标' });
})();

console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
