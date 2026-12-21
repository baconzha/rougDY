'use strict';

// CD-07 只读复核：进化系统系统级探针
// 覆盖：三形态数值与形态字段锁定 / 通用伤害攻速暴击 / 卡池剔除 / 链 2 距离 / 击退 120 / DPS
const ROOT = process.env.RG_ROOT || '/tmp/rg-cd07/roguelike';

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
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const noCrit = function () { return 0.99; };
const fxOn = function () { return 0.5; }; // 不暴击但必触发冻结/爆炸
function near(a, b, eps) { return Math.abs(a - b) <= (eps === undefined ? 1e-9 : eps); }

function makeWorld(opts) {
  opts = opts || {};
  const stats = createStats();
  const player = createPlayer({ width: 720, height: 1280, stats: stats, characterId: 'aira' });
  player.state.x = 360; player.state.y = 640;
  const weapons = createWeapons({ stats: stats, characterId: 'aira' });
  if (opts.weaponId) weapons.setWeapon(opts.weaponId);
  const upgrade = createUpgrade({
    player: player, stats: stats, weapons: weapons, characterId: 'aira',
    rng: opts.rng || mulberry32(1)
  });
  const combat = createCombat({
    player: player, stats: stats, weapons: weapons,
    width: 720, height: 1280, rng: opts.combatRng || noCrit,
    onKill: opts.onKill
  });
  return {
    stats: stats, player: player, weapons: weapons,
    upgrade: upgrade, combat: combat
  };
}
function snap(world) {
  const a = world.weapons.getAttack();
  return {
    id: a.id, name: a.name, mode: a.mode, level: a.level, evolved: a.evolved,
    damage: a.damage, interval: a.interval, count: a.count, range: a.range,
    pierce: a.pierce, radius: a.radius, chain: a.chain, knockback: a.knockback,
    spreadDeg: a.spreadDeg, maxLevel: a.maxLevel
  };
}
function r4(n) { return Math.round(n * 10000) / 10000; }
function card(id) {
  for (let i = 0; i < tables.cards.length; i++) if (tables.cards[i].id === id) return tables.cards[i];
  return null;
}
// 通过真实的升级抽卡路径累积 offered（不改代码，只清 active 复用抽卡）
function drawIds(world, times) {
  const ids = [];
  for (let i = 0; i < times; i++) {
    world.upgrade.state.exp = world.upgrade.state.expToNext;
    world.upgrade.update(1 / 60);
    const offered = world.upgrade.state.offered;
    for (let k = 0; k < offered.length; k++) ids.push(offered[k].id);
    if (world.upgrade.state.active) {
      world.upgrade.state.active = false;
      world.upgrade.state.offered = [];
    }
  }
  return ids;
}
function pickCard(world, id) {
  const c = card(id);
  world.upgrade.state.offered = [c];
  world.upgrade.state.active = true;
  return world.upgrade.choose(0);
}
function freeze(e) { e.state.speed = 0; e.state.hp = 1000; e.state.maxHp = 1000; return e; }
function frames(world, n) { for (let i = 0; i < n; i++) world.combat.update(1 / 60); }

// ---------------- E01–E03 三形态数值（表值 + 派生值） ----------------
(function threeForms() {
  const rows = {};
  let ok = true;

  const p = makeWorld({ weaponId: 'pulse' });
  const evolvedPulse = p.weapons.evolve('core_pulse');
  const laser = snap(p);
  rows.laser = laser;
  if (!evolvedPulse) ok = false;
  if (!(laser.id === 'laser' && laser.name === '聚能激光' && laser.mode === 'beam' &&
    near(laser.damage, 28) && near(laser.interval, 0.55) && laser.count === 1 &&
    near(laser.range, 700) && laser.pierce === 3 && laser.radius === 0 &&
    laser.chain === 0 && laser.knockback === 0 && laser.evolved === true)) ok = false;

  const s = makeWorld({ weaponId: 'scatter' });
  const evolvedScatter = s.weapons.evolve('core_scatter');
  const storm = snap(s);
  rows.storm = storm;
  if (!evolvedScatter) ok = false;
  if (!(storm.id === 'storm' && storm.name === '碎裂风暴' && storm.mode === 'projectile' &&
    near(storm.damage, 9) && near(storm.interval, 0.85) && storm.count === 5 &&
    near(storm.range, 300) && near(storm.spreadDeg, 55) && near(storm.knockback, 120) &&
    storm.pierce === 0 && storm.chain === 0 && storm.evolved === true)) ok = false;

  const a = makeWorld({ weaponId: 'arc' });
  const evolvedArc = a.weapons.evolve('core_arc');
  const thunder = snap(a);
  rows.thunder = thunder;
  if (!evolvedArc) ok = false;
  if (!(thunder.id === 'thunder' && thunder.name === '雷暴领域' && thunder.mode === 'orbit' &&
    near(thunder.damage, 14) && near(thunder.interval, 0.35) && thunder.count === 0 &&
    near(thunder.radius, 140) && thunder.chain === 2 && thunder.evolved === true)) ok = false;

  rec('E01', '三形态数值与字段：聚能 28/0.55/p3/r700；碎裂 9×5/0.85/55°/kb120；雷暴 14/0.35/r140/chain2', ok, rows);
})();

// ---------------- E02 基础 DPS ----------------
(function dps() {
  const calc = {};
  const cases = [
    { id: 'laser', weapon: 'pulse', core: 'core_pulse', expect: 50.9 },
    { id: 'storm', weapon: 'scatter', core: 'core_scatter', expect: 52.9 },
    { id: 'thunder', weapon: 'arc', core: 'core_arc', expect: 40.0 }
  ];
  let ok = true;
  cases.forEach(function (c) {
    const w = makeWorld({ weaponId: c.weapon });
    w.weapons.evolve(c.core);
    const a = snap(w);
    const perVolley = a.damage * Math.max(1, a.count); // 环绕 count=0，按 1 次结算
    const dps = perVolley / a.interval;
    calc[c.id] = { damage: a.damage, count: a.count, interval: a.interval,
      perVolley: perVolley, dps: r4(dps), dps1: Math.round(dps * 10) / 10 };
    if (Math.round(dps * 10) / 10 !== c.expect) ok = false;
  });
  rec('E02', '进化基础 DPS：脉冲 50.9 / 散射 52.9 / 电弧 40.0（伤害÷间隔，单目标、不计链与穿透）', ok, calc);
})();

// ---------------- E03 通用伤害/攻速仍生效 ----------------
(function generalBuff() {
  const w = makeWorld({ weaponId: 'pulse' });
  w.weapons.evolve('core_pulse');
  w.stats.values.dmgPct = 0.15;
  w.stats.values.attackSpeedPct = 0.24;
  const a = snap(w);
  const s = makeWorld({ weaponId: 'scatter' });
  s.weapons.evolve('core_scatter');
  s.stats.values.dmgPct = 0.15;
  s.stats.values.attackSpeedPct = 0.24;
  const b = snap(s);
  const t = makeWorld({ weaponId: 'arc' });
  t.weapons.evolve('core_arc');
  t.stats.values.dmgPct = 0.15;
  t.stats.values.attackSpeedPct = 0.24;
  const c = snap(t);
  rec('E03', '通用 dmgPct 15% 与 attackSpeedPct 24% 在进化形态仍生效（28×1.15=32.2、0.55×0.76=0.418；45×1.15=51.75、0.85×0.76=0.646；14×1.15=16.1、0.35×0.76=0.266）',
    near(a.damage, 32.2, 1e-6) && near(a.interval, 0.418, 1e-6) &&
    near(b.damage, 10.35, 1e-6) && near(b.interval, 0.646, 1e-6) &&
    near(c.damage, 16.1, 1e-6) && near(c.interval, 0.266, 1e-6),
    { laser: { damage: a.damage, interval: r4(a.interval) },
      storm: { damage: b.damage, interval: r4(b.interval) },
      thunder: { damage: c.damage, interval: r4(c.interval) } });
})();

// ---------------- E04 通用暴击仍生效 ----------------
(function crit() {
  const w = makeWorld({ weaponId: 'arc' });
  w.weapons.evolve('core_arc');
  w.stats.values.critRateAdd = 1;
  const e = freeze(w.combat.spawnEnemy(360 + 40, 640, 'crawler'));
  frames(w, 2);
  const l = makeWorld({ weaponId: 'pulse', combatRng: function () { return 0.99; } });
  l.weapons.evolve('core_pulse');
  l.stats.values.critRateAdd = 1;
  const t = freeze(l.combat.spawnEnemy(360 + 140, 640, 'crawler'));
  frames(l, 20);
  rec('E04', '通用暴击在进化形态仍生效：雷暴 14×1.5=21、激光 28×1.5=42（critRateAdd=1 时必暴）',
    e.state.hp === 1000 - 21 && t.state.hp === 1000 - 42,
    { thunderHp: e.state.hp, thunderExpect: 979, laserHp: t.state.hp, laserExpect: 958,
      thunderLastCrit: w.combat.state.lastCrit });
})();

// ---------------- E05 进化后不吃武器等级成长 ----------------
(function levelIgnored() {
  const p = makeWorld({ weaponId: 'pulse' });
  for (let i = 0; i < 4; i++) p.weapons.levelUp('pulse');
  p.weapons.evolve('core_pulse');
  const a = snap(p);

  const s = makeWorld({ weaponId: 'scatter' });
  for (let i = 0; i < 4; i++) s.weapons.levelUp('scatter');
  s.weapons.evolve('core_scatter');
  const b = snap(s);

  const c = makeWorld({ weaponId: 'arc' });
  for (let i = 0; i < 4; i++) c.weapons.levelUp('arc');
  c.weapons.evolve('core_arc');
  const d = snap(c);

  rec('E05', '进化后不再吃武器等级成长：Lv5 进化仍为 28/0.55、9/0.85、14/0.35（等级字段保留 5）',
    near(a.damage, 28) && near(a.interval, 0.55) && a.level === 5 &&
    near(b.damage, 9) && near(b.interval, 0.85) && b.level === 5 &&
    near(d.damage, 14) && near(d.interval, 0.35) && d.level === 5,
    { laser: { level: a.level, damage: a.damage, interval: a.interval },
      storm: { level: b.level, damage: b.damage, interval: b.interval },
      thunder: { level: d.level, damage: d.damage, interval: d.interval } });
})();

// ---------------- E06 形态字段锁定（通用加成不改变弹数/穿透/半径/链） ----------------
(function lockedFields() {
  const base = { dmgPct: 0.15, attackSpeedPct: 0.2, projectileAdd: 2, pierceAdd: 2, arcChainAdd: 2, arcRadiusPct: 0.2 };
  const p = makeWorld({ weaponId: 'pulse' });
  p.weapons.evolve('core_pulse');
  Object.keys(base).forEach(function (k) { p.stats.values[k] = base[k]; });
  const a = snap(p);

  const s = makeWorld({ weaponId: 'scatter' });
  s.weapons.evolve('core_scatter');
  Object.keys(base).forEach(function (k) { s.stats.values[k] = base[k]; });
  const b = snap(s);

  const t = makeWorld({ weaponId: 'arc' });
  t.weapons.evolve('core_arc');
  Object.keys(base).forEach(function (k) { t.stats.values[k] = base[k]; });
  const c = snap(t);

  rec('E06', '形态字段锁定：弹数分裂/穿透/电弧链/半径加成叠满后，激光仍 1 发/穿透 3、碎裂仍 5 发 55°、雷暴仍半径 140 链 2',
    a.count === 1 && a.pierce === 3 && a.radius === 0 && a.chain === 0 &&
    b.count === 5 && near(b.spreadDeg, 55) && near(b.knockback, 120) &&
    c.count === 0 && near(c.radius, 140) && c.chain === 2,
    { buffs: base,
      laser: { count: a.count, pierce: a.pierce, radius: a.radius, chain: a.chain },
      storm: { count: b.count, spreadDeg: b.spreadDeg, knockback: b.knockback },
      thunder: { count: c.count, radius: c.radius, chain: c.chain } });
})();

// ---------------- E07 卡池：进化前入池规则 ----------------
(function poolBefore() {
  const w = makeWorld(); // 脉冲
  const ids = drawIds(w, 120);
  function has(id) { return ids.indexOf(id) >= 0; }
  rec('E07', '进化前：当前武器核心卡与武器升级卡可入池，其他武器核心/升级卡不入池（120 次抽取）',
    has('core_pulse') && has('weapon_pulse') &&
    !has('core_scatter') && !has('core_arc') && !has('weapon_scatter') && !has('weapon_arc'),
    { draws: ids.length, hasCorePulse: has('core_pulse'), hasWeaponPulse: has('weapon_pulse'),
      otherCores: [has('core_scatter'), has('core_arc')],
      otherWeaponCards: [has('weapon_scatter'), has('weapon_arc')] });
})();

// ---------------- E08 卡池：进化后核心卡与武器升级卡剔除 ----------------
(function poolAfter() {
  const w = makeWorld();
  pickCard(w, 'core_pulse');
  const evolved = snap(w);
  const ids = drawIds(w, 200);
  const coreIds = tables.cards.filter(function (c) { return c.isCore; }).map(function (c) { return c.id; });
  const weaponIds = tables.cards.filter(function (c) { return c.apply && c.apply.weaponLevelAdd; })
    .map(function (c) { return c.id; });
  const leakedCores = ids.filter(function (id) { return coreIds.indexOf(id) >= 0; });
  const leakedWeapon = ids.filter(function (id) { return weaponIds.indexOf(id) >= 0; });
  const generics = ids.filter(function (id) {
    return coreIds.indexOf(id) < 0 && weaponIds.indexOf(id) < 0;
  });
  rec('E08', '进化后：所有核心卡与武器升级卡从卡池剔除，仍能抽到通用卡（200 次抽取）',
    evolved.evolved === true && ids.length > 0 &&
    leakedCores.length === 0 && leakedWeapon.length === 0 && generics.length === ids.length,
    { evolved: evolved.id, draws: ids.length, leakedCores: leakedCores, leakedWeapon: leakedWeapon,
      sample: ids.slice(0, 9) });
})();

// ---------------- E09 进化路径：核心卡 → 立即进化 ----------------
(function evolvePath() {
  const w = makeWorld();
  const before = snap(w);
  const okChoose = pickCard(w, 'core_pulse');
  const after = snap(w);
  rec('E09', '选核心卡即进化：状态、cores、maxed 同步；武器等级为 Lv1（GD-04 要求 Lv5 后才出进化卡，本实现未校验）',
    okChoose && after.id === 'laser' && w.weapons.state.evolved === true &&
    w.weapons.state.evolvedWeapon === 'pulse' &&
    w.upgrade.state.cores.indexOf('pulse') >= 0 &&
    w.upgrade.state.maxed.indexOf('core_pulse') >= 0 &&
    w.upgrade.state.levels.core_pulse === 1,
    { before: { id: before.id, damage: before.damage, level: before.level },
      after: { id: after.id, damage: after.damage, level: after.level },
      levels: w.upgrade.state.levels, cores: w.upgrade.state.cores.slice(),
      maxed: w.upgrade.state.maxed.slice(),
      weaponLevelAtEvolution: w.weapons.state.levels.pulse });
})();

// ---------------- E10 重复 / 错误核心拒绝 ----------------
(function evolveGuards() {
  const w = makeWorld();
  const first = w.weapons.evolve('core_pulse');
  const again = w.weapons.evolve('core_pulse');
  const wrongWhileEvolved = w.weapons.evolve('core_scatter');
  const w2 = makeWorld({ weaponId: 'arc' });
  const wrongCore = w2.weapons.evolve('core_pulse');
  const okCore = w2.weapons.evolve('core_arc');
  rec('E10', '进化只允许一次且只认当前武器核心：重复/错配返回 false 且不改变形态',
    first === true && again === false && wrongWhileEvolved === false &&
    wrongCore === false && okCore === true &&
    snap(w2).id === 'thunder' && snap(w).id === 'laser',
    { first: first, again: again, wrongWhileEvolved: wrongWhileEvolved,
      wrongCore: wrongCore, okCore: okCore, arcAfter: snap(w2).id });
})();

// ---------------- E11 链 2 距离边界 ----------------
(function chainDistance() {
  function run(d) {
    const w = makeWorld({ weaponId: 'arc' });
    w.weapons.evolve('core_arc');
    const trig = freeze(w.combat.spawnEnemy(360 + 40, 640, 'crawler'));
    const e = freeze(w.combat.spawnEnemy(360 + d, 640, 'crawler'));
    frames(w, 2);
    return { trigHp: trig.state.hp, hp: e.state.hp, slow: e.state.slowTimer, chain: snap(w).chain };
  }
  const rows = {};
  [140, 160, 190, 199.9, 200, 200.0001, 230].forEach(function (d) { rows[d] = run(d); });
  const hit = function (d) { return rows[d].hp === 986 && rows[d].trigHp === 986; };
  const miss = function (d) { return rows[d].hp === 1000; };
  rec('E11', '链 2 距离：160/190/200 命中（各 14），200.0001/230 不打；140.0 仅 AOE 结算一次（986 而非 972）',
    hit(160) && hit(190) && hit(199.9) && hit(200) && hit(140) &&
    miss(200.0001) && miss(230) &&
    rows[200].chain === 2 && rows[200].slow === 0,
    rows);
})();

// ---------------- E12 链 2 只取最近 2 个 ----------------
(function chainNearest() {
  const w = makeWorld({ weaponId: 'arc' });
  w.weapons.evolve('core_arc');
  const trig = freeze(w.combat.spawnEnemy(360 + 40, 640, 'crawler'));
  const list = [160, 170, 190, 230].map(function (d) {
    return { d: d, e: freeze(w.combat.spawnEnemy(360 + d, 640, 'crawler')) };
  });
  frames(w, 2);
  const hps = {};
  list.forEach(function (x) { hps[x.d] = x.e.state.hp; });
  rec('E12', '链 2 只取半径外最近 2 个：160/170 命中 14，190/230 满血',
    hps[160] === 986 && hps[170] === 986 && hps[190] === 1000 && hps[230] === 1000 &&
    trig.state.hp === 986,
    { hps: hps, trigHp: trig.state.hp, chain: snap(w).chain });
})();

// ---------------- E13 链击不触发冻结/爆炸/不再链 ----------------
(function chainEffects() {
  const w = makeWorld({ weaponId: 'arc', combatRng: fxOn });
  w.weapons.evolve('core_arc');
  w.stats.values.slowChance = 1; w.stats.values.slowPct = 0.3; w.stats.values.slowDuration = 1;
  w.stats.values.explosiveChance = 1; w.stats.values.explosiveRadius = 40; w.stats.values.explosiveDmgPct = 0.95;
  const A = freeze(w.combat.spawnEnemy(360 + 40, 640, 'crawler'));   // AOE 内
  const B = freeze(w.combat.spawnEnemy(360 + 160, 640, 'crawler'));  // 链目标 1
  const C = freeze(w.combat.spawnEnemy(360 + 190, 640, 'crawler'));  // 链目标 2
  const D = freeze(w.combat.spawnEnemy(360 + 230, 640, 'crawler'));  // 距 C 40（爆炸半径内）、超链距 200
  frames(w, 2);
  rec('E13', '链击只结算伤害：链目标 B/C 不冻结、不爆炸、不再链（D 满血）；A 正常触发冻结与爆炸',
    A.state.hp === 986 && A.state.slowTimer > 0 && A.state.effectTick >= 0 &&
    B.state.hp === 986 && B.state.slowTimer === 0 && B.state.effectTick === -1 &&
    C.state.hp === 986 && C.state.slowTimer === 0 && C.state.effectTick === -1 &&
    D.state.hp === 1000,
    { aHp: A.state.hp, aSlow: A.state.slowTimer, aTick: A.state.effectTick,
      bHp: B.state.hp, bSlow: B.state.slowTimer, bTick: B.state.effectTick,
      cHp: C.state.hp, cSlow: C.state.slowTimer, cTick: C.state.effectTick,
      dHp: D.state.hp, tick: w.combat.state.tick,
      note: 'D 距 C 40px（爆炸半径 40）、距玩家 230（>链距 200）；C 若触发爆炸，D 必掉血' });
})();

// ---------------- E14 击退 120 直线 ----------------
(function knockbackStraight() {
  const w = makeWorld({ weaponId: 'scatter' });
  w.weapons.evolve('core_scatter');
  const e = freeze(w.combat.spawnEnemy(500, 640, 'crawler'));
  frames(w, 20);
  rec('E14', '击退 120：碎裂风暴命中后敌人沿玩家→敌人方向被推 120px（500→620，y 不变），伤害 9',
    near(e.state.x, 620, 0.01) && near(e.state.y, 640, 0.01) && e.state.hp === 991,
    { x: e.state.x, y: e.state.y, hp: e.state.hp, expectX: 620,
      attack: { knockback: snap(w).knockback, damage: snap(w).damage, count: snap(w).count } });
})();

// ---------------- E15 击退方向（斜向） ----------------
(function knockbackVector() {
  const w = makeWorld({ weaponId: 'scatter' });
  w.weapons.evolve('core_scatter');
  const e = freeze(w.combat.spawnEnemy(500, 500, 'crawler'));
  frames(w, 20);
  const dx = e.state.x - 500;
  const dy = e.state.y - 500;
  const len = Math.sqrt(dx * dx + dy * dy);
  const nx = 140 / Math.sqrt(140 * 140 + 140 * 140);
  const ny = -140 / Math.sqrt(140 * 140 + 140 * 140);
  const dot = (dx * nx + dy * ny) / (len || 1);
  rec('E15', '击退方向沿「玩家→敌人」径向：斜向目标位移 120px 且与径向夹角 < 2°',
    near(len, 120, 0.05) && near(dot, 1, 0.0006) && e.state.hp === 991,
    { start: [500, 500], end: [+e.state.x.toFixed(3), +e.state.y.toFixed(3)],
      displacement: +len.toFixed(4), dot: +dot.toFixed(6), hp: e.state.hp });
})();

// ---------------- E16 击退边界钳制 ----------------
(function knockbackClamp() {
  const w = makeWorld({ weaponId: 'scatter' });
  w.weapons.evolve('core_scatter');
  const e = freeze(w.combat.spawnEnemy(640, 640, 'crawler'));
  const radius = e.state.radius;
  frames(w, 20);
  rec('E16', '击退被场地边界钳制：640+120 超过 720-r(14)=706，实际停在 706',
    near(e.state.x, 720 - radius, 0.01) && near(e.state.y, 640, 0.01) && e.state.hp === 991,
    { x: e.state.x, y: e.state.y, clampAt: 720 - radius, radius: radius, hp: e.state.hp });
})();

// ---------------- E17 击退只属于进化散射 ----------------
(function knockbackScope() {
  function run(weaponId, core, ex, ey, n, orbitTrigger) {
    const w = makeWorld({ weaponId: weaponId });
    if (core) w.weapons.evolve(core);
    const e = freeze(w.combat.spawnEnemy(ex, ey, 'crawler'));
    let trig = null;
    if (orbitTrigger) trig = freeze(w.combat.spawnEnemy(360 + 40, 640, 'crawler'));
    frames(w, n);
    return { x: r4(e.state.x), y: r4(e.state.y), hp: e.state.hp, trigHp: trig ? trig.state.hp : null,
      knockback: snap(w).knockback };
  }
  const scatterBase = run('scatter', null, 500, 640, 20);
  const pulseBase = run('pulse', null, 500, 640, 20);
  const laser = run('pulse', 'core_pulse', 500, 640, 20);
  const thunder = run('arc', 'core_arc', 520, 640, 3, true);
  rec('E17', '击退只属于进化散射：普通散射/脉冲/激光/雷暴命中后敌人位置不变',
    scatterBase.x === 500 && scatterBase.y === 640 && scatterBase.hp === 993 &&
    pulseBase.x === 500 && pulseBase.hp === 988 &&
    laser.x === 500 && laser.hp === 972 &&
    thunder.x === 520 && thunder.hp === 986 &&
    scatterBase.knockback === 0 && laser.knockback === 0 && thunder.knockback === 0,
    { scatterBase: scatterBase, pulseBase: pulseBase, laser: laser, thunder: thunder });
})();

// ---------------- E18 击退后同帧其它子弹按新位置判定 ----------------
(function knockbackSameFrame() {
  const w = makeWorld({ weaponId: 'scatter' });
  w.weapons.evolve('core_scatter');
  const e = freeze(w.combat.spawnEnemy(500, 640, 'crawler'));
  function mkBullet() {
    return { x: 500, y: 640, dirX: 1, dirY: 0, speed: 0, radius: 5, damage: 9,
      pierceLeft: 0, hitIds: [], distanceLeft: 50, traveled: 0, knockback: 120 };
  }
  // 两发子弹同帧都在旧位置：第一发击退到 620 后，第二发不应再按旧位置命中
  w.combat.state.bullets.push(mkBullet(), mkBullet());
  w.combat.update(1 / 60);
  rec('E18', '击退后同帧判定用实时位置：同帧第二发子弹不会在旧位置重复命中（只掉 9、只推一次到 620）',
    e.state.hp === 991 && near(e.state.x, 620, 0.01),
    { hp: e.state.hp, x: e.state.x, note: '网格按实体引用查询、读实时坐标，故不会幽灵命中' });
})();

// ---------------- E19 切换武器后进化形态不泄漏 ----------------
(function switchLeak() {
  const w = makeWorld();
  w.weapons.evolve('core_pulse');
  const laser = snap(w);
  w.weapons.setWeapon('scatter');
  const scatter = snap(w);
  w.weapons.setWeapon('pulse');
  const back = snap(w);
  const ids = drawIds(w, 60);
  rec('E19', '调试切武器不泄漏进化形态（散射仍 7/1.1/3 发），但进化标志是全局的：散射升级卡同样被剔除（观察）',
    laser.id === 'laser' && scatter.id === 'scatter' && near(scatter.damage, 7) &&
    scatter.count === 3 && back.id === 'laser' &&
    ids.indexOf('weapon_scatter') < 0,
    { laser: { id: laser.id, damage: laser.damage },
      scatter: { id: scatter.id, damage: scatter.damage, count: scatter.count, interval: scatter.interval },
      back: back.id, weaponScatterOffered: ids.indexOf('weapon_scatter') >= 0,
      note: '正式局内不切武器时无影响；仅供确认全局 evolved 标志的边界' });
})();

// ---------------- E20 进化后战斗探针语义（射程/半径） ----------------
(function combatRange() {
  const l = makeWorld({ weaponId: 'pulse' });
  l.weapons.evolve('core_pulse');
  const lr0 = l.combat.state.weaponRange; // 进化发生在 combat 创建之后：首帧仍是旧射程
  freeze(l.combat.spawnEnemy(500, 640, 'crawler'));
  frames(l, 2);
  const t = makeWorld({ weaponId: 'arc' });
  const tr0 = t.combat.state.weaponRange;
  t.weapons.evolve('core_arc');
  freeze(t.combat.spawnEnemy(400, 640, 'crawler'));
  frames(t, 2);
  rec('E20', '进化后战斗探针射程语义：下一次 update 起激光 weaponRange 700、雷暴 140；进化当帧仍为旧值（观察）',
    l.combat.state.weaponRange === 700 && t.combat.state.weaponRange === 140,
    { laserBeforeUpdate: lr0, laserAfterFire: l.combat.state.weaponRange,
      thunderBeforeUpdate: tr0, thunderAfterFire: t.combat.state.weaponRange,
      note: '进化当帧（面板选完到下一次 update 之间）weaponRange 仍是旧值 520/90，UI 若在这 1 帧读会比武器名/伤害旧一拍' });
})();

// ---------------- E21 进化后攻速上限仍生效 ----------------
(function speedCapEvolved() {
  const w = makeWorld({ weaponId: 'pulse' });
  w.weapons.evolve('core_pulse');
  w.stats.values.attackSpeedPct = 0.8;
  const a = snap(w);
  rec('E21', '进化后攻速上限仍生效：attackSpeedPct 0.8 时激光间隔 0.55×0.2=0.11，speedCapped=true',
    near(a.interval, 0.11, 1e-6) && w.weapons.state.speedCapped === true,
    { interval: a.interval, speedCapped: w.weapons.state.speedCapped });
})();

// ---------------- E22 数据表与规则一致性（进化卡门控） ----------------
(function ruleGap() {
  const rules = tables.rules.evolutionCard;
  const w = makeWorld();
  const evolvedAtLevel1 = (function () {
    pickCard(w, 'core_pulse');
    return { level: w.weapons.state.levels.pulse, evolved: w.weapons.state.evolved };
  })();
  rec('E22', '接口差异：LEVEL_UP_RULES.evolutionCard（需 Lv5 + 持核心 → 进化卡）未被实现，核心卡在 Lv1 即可直接进化',
    rules && rules.requiredWeaponLevel === 5 && evolvedAtLevel1.evolved === true &&
    evolvedAtLevel1.level === 1,
    { rule: rules, evolvedAt: evolvedAtLevel1,
      note: 'GD-04 §3 第 2 步要求 Lv5 且持核心时本抽必出进化卡；当前实现是核心卡立即进化，跳过了进化卡与 50% 重试' });
})();

// ---------------- E23 无状态污染：进化不改其他武器等级 ----------------
(function levelsPreserved() {
  const w = makeWorld();
  for (let i = 0; i < 2; i++) w.weapons.levelUp('scatter');
  const before = JSON.parse(JSON.stringify(w.weapons.state.levels));
  pickCard(w, 'core_pulse');
  const after = JSON.parse(JSON.stringify(w.weapons.state.levels));
  rec('E23', '进化不重置武器等级：另两把武器等级保持（散射 3、电弧 1）',
    after.scatter === before.scatter && after.arc === before.arc && after.pulse === before.pulse,
    { before: before, after: after });
})();

// ---------------- E24 进化后 pierce / multishot 变成空卡（观察） ----------------
(function deadCards() {
  const w = makeWorld();
  pickCard(w, 'core_pulse');
  const ids = drawIds(w, 120);
  const before = snap(w);
  w.stats.values.pierceAdd = 2;
  w.stats.values.projectileAdd = 2;
  w.stats.values.arcChainAdd = 2;
  w.stats.values.arcRadiusPct = 0.2;
  const after = snap(w);
  rec('E24', '观察：进化后穿透/分裂卡仍在池里，但对激光不再产生任何效果（空卡）',
    ids.indexOf('pierce') >= 0 && ids.indexOf('multishot') >= 0 &&
    after.count === before.count && after.pierce === before.pierce &&
    after.radius === before.radius && after.chain === before.chain,
    { pierceOffered: ids.indexOf('pierce') >= 0, multishotOffered: ids.indexOf('multishot') >= 0,
      before: { count: before.count, pierce: before.pierce, chain: before.chain },
      afterBuffs: { count: after.count, pierce: after.pierce, chain: after.chain },
      note: '形态字段锁定导致这两张卡在进化形态下无加成；电弧进化后同理（链与半径锁定）' });
})();

// ---------------- E25 击杀时仍被击退，掉落点被推远（观察） ----------------
(function knockbackKillDrop() {
  const drops = [];
  const w = makeWorld({
    weaponId: 'scatter',
    onKill: function (x, y) { drops.push({ x: +x.toFixed(2), y: +y.toFixed(2) }); }
  });
  w.weapons.evolve('core_scatter');
  const e = w.combat.spawnEnemy(500, 640, 'crawler');
  e.state.speed = 0; e.state.hp = 9; e.state.maxHp = 9;
  frames(w, 20);
  rec('E25', '观察：击杀当帧仍执行击退，经验掉落点落在被推远 120px 的位置（500→620）',
    drops.length === 1 && near(drops[0].x, 620, 0.01),
    { drops: drops, kills: w.combat.state.kills,
      note: '拾取半径 80，掉落点被推远可能让宝石落在拾取圈外' });
})();

// ---------------- E26 非当前武器核心卡被绕过选择时的状态（观察） ----------------
(function wrongCoreChoose() {
  const w = makeWorld();
  const ok = pickCard(w, 'core_scatter'); // 卡池不会给出，这里强行选择
  const a = snap(w);
  rec('E26', '观察：非当前武器核心卡若被绕过卡池选中，不会进化但 cores 仍记入（卡池不可达，仅记录）',
    ok === true && w.weapons.state.evolved === false && a.id === 'pulse' &&
    w.upgrade.state.cores.indexOf('scatter') >= 0,
    { chooseReturn: ok, evolved: w.weapons.state.evolved, attackId: a.id,
      cores: w.upgrade.state.cores.slice(),
      note: 'applyCard 先 evolve(card.id) 再无条件 push cores；正常抽卡路径下 requireWeapon 过滤使其不可达' });
})();

console.log(JSON.stringify(out, null, 2));
const failed = out.filter(function (r) { return !r.pass; });
console.error('\nSUMMARY pass=' + (out.length - failed.length) + '/' + out.length +
  ' failed=' + failed.map(function (r) { return r.id; }).join(','));
