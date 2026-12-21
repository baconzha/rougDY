'use strict';

// CD-06 收尾：链击结算 + R03/R04/R05 + 关键回归
const path = require('path');
const root = process.argv[2];
Math.random = function () { return 0.99; };
const h = require('/tmp/harness.js').boot(root);
const RG = h.RG;
const dt = 1 / 60;

const createStats = require(path.join(root, 'systems/stats.js')).createStats;
const createPlayer = require(path.join(root, 'entities/player.js')).createPlayer;
const createWeapons = require(path.join(root, 'systems/weapons.js')).createWeapons;
const createCombat = require(path.join(root, 'systems/combat.js')).createCombat;
const createUpgrade = require(path.join(root, 'systems/upgrade.js')).createUpgrade;
const cards = require(path.join(root, 'data/upgrades.js'));

function world(weaponId, stats, width) {
  const player = createPlayer({ width: 720, height: 1280, stats: stats });
  const weapons = createWeapons({ stats: stats });
  weapons.setWeapon(weaponId);
  const combat = createCombat({
    player: player, stats: stats, weapons: weapons,
    width: width || 1280, height: 1280
  });
  return { player: player, weapons: weapons, combat: combat };
}

// R04：创建瞬间就有射程，首帧不为 0
const initPulse = world('pulse', createStats());
const initArc = world('arc', createStats());
h.check('CD06R-04 首帧射程不为 0', initPulse.combat.state.weaponRange === 520 &&
  initPulse.combat.state.bulletRange === 520 && initArc.combat.state.weaponRange === 90,
  'pulse=' + initPulse.combat.state.weaponRange + ', arc=' + initArc.combat.state.weaponRange);
h.check('CD06R-04 探针首帧 range 已就绪', RG.weapon.range === 520,
  'RG.weapon.range=' + RG.weapon.range);

// R05：电弧弹数语义 = 表值 0
const baseArc = world('arc', createStats());
h.check('CD06R-05 电弧 count=0', baseArc.weapons.getAttack().count === 0,
  'count=' + baseArc.weapons.getAttack().count);
const multiStats = createStats();
const multiWeapons = createWeapons({ stats: multiStats });
multiWeapons.setWeapon('arc');
multiStats.values.projectileAdd = 1;
multiStats.values.arcRadiusPct = 0.1;
const multiAtk = multiWeapons.getAttack();
h.check('CD06R-05 multishot 后 count 仍 0、半径 99',
  multiAtk.count === 0 && Math.abs(multiAtk.radius - 99) < 0.001,
  'count=' + multiAtk.count + ', radius=' + multiAtk.radius);

// R03：正好 90.0 的敌人算在半径内
const edgeStats = createStats();
const edgeW = world('arc', edgeStats);
const edge = edgeW.combat.spawnEnemy(edgeW.player.state.x + 90, edgeW.player.state.y);
edgeW.combat.update(dt);
h.check('CD06R-03 90.0 边界统一 <=', edge.state.hp === 13, 'hp=' + edge.state.hp);

// 链击：chain 0 不打半径外
const c0Stats = createStats();
const c0 = world('arc', c0Stats);
const inside0 = c0.combat.spawnEnemy(c0.player.state.x + 60, c0.player.state.y);
const out0 = c0.combat.spawnEnemy(c0.player.state.x + 95, c0.player.state.y);
c0.combat.update(dt);
h.check('链击 N=0：半径外不结算', inside0.state.hp === 13 && out0.state.hp === 20,
  'inside=' + inside0.state.hp + ', out=' + out0.state.hp);

// 链击：pierce 卡后 N=1，95px 目标掉血，只打最近一个
const c1Stats = createStats();
c1Stats.values.pierceAdd = 1;
c1Stats.values.arcChainAdd = 1; // 穿透卡同时给 arcChainAdd，避免重复累加
const c1W = world('arc', c1Stats);
const in1 = c1W.combat.spawnEnemy(c1W.player.state.x + 60, c1W.player.state.y);
const near1 = c1W.combat.spawnEnemy(c1W.player.state.x + 95, c1W.player.state.y);
const far1 = c1W.combat.spawnEnemy(c1W.player.state.x + 300, c1W.player.state.y);
c1W.combat.update(dt);
h.check('链击 N=1：95px 掉血、300px 不打、半径内只算一次',
  in1.state.hp === 13 && near1.state.hp === 13 && far1.state.hp === 20,
  'in=' + in1.state.hp + ', 95px=' + near1.state.hp + ', 300px=' + far1.state.hp);

// 链击目标数：N=2 打最近两个
const c2Stats = createStats();
c2Stats.values.pierceAdd = 2;
c2Stats.values.arcChainAdd = 2;
const c2W = world('arc', c2Stats);
c2W.combat.spawnEnemy(c2W.player.state.x + 60, c2W.player.state.y);
const n1 = c2W.combat.spawnEnemy(c2W.player.state.x + 95, c2W.player.state.y);
const n2 = c2W.combat.spawnEnemy(c2W.player.state.x + 200, c2W.player.state.y);
const n3 = c2W.combat.spawnEnemy(c2W.player.state.x + 400, c2W.player.state.y);
c2W.combat.update(dt);
h.check('链击目标数 = N（2 个最近，400px 不打）',
  n1.state.hp === 13 && n2.state.hp === 13 && n3.state.hp === 20,
  '95=' + n1.state.hp + ', 200=' + n2.state.hp + ', 400=' + n3.state.hp);

// 链击不触发命中效果：目标不减速，也不引发爆炸
const fxStats = createStats();
fxStats.values.pierceAdd = 1;
fxStats.values.arcChainAdd = 1;
fxStats.values.explosiveChance = 1;
fxStats.values.explosiveRadius = 40;
fxStats.values.explosiveDmgPct = 0.95;
fxStats.values.slowChance = 1;
fxStats.values.slowPct = 0.3;
fxStats.values.slowDuration = 1;
const fxW = world('arc', fxStats);
const fxIn = fxW.combat.spawnEnemy(fxW.player.state.x + 60, fxW.player.state.y);
const chainTarget = fxW.combat.spawnEnemy(fxW.player.state.x + 140, fxW.player.state.y);
const chainNeighbor = fxW.combat.spawnEnemy(fxW.player.state.x + 165, fxW.player.state.y);
fxW.combat.update(dt);
h.check('链击不触发命中效果（不减速/不爆炸）',
  fxIn.state.slowTimer === 1 && chainTarget.state.hp === 13 &&
  chainTarget.state.slowTimer === 0 && chainNeighbor.state.hp === 20,
  'in slow=' + fxIn.state.slowTimer + ', chain hp=' + chainTarget.state.hp +
  ', chain slow=' + chainTarget.state.slowTimer + ', neighbor=' + chainNeighbor.state.hp);

// 电弧 AOE 命中效果仍全额触发（爆炸命中 A 波及 B，不连锁）
const aoeStats = createStats();
aoeStats.values.explosiveChance = 1;
aoeStats.values.explosiveRadius = 40;
aoeStats.values.explosiveDmgPct = 0.95;
const aoeW = world('arc', aoeStats);
const ea = aoeW.combat.spawnEnemy(aoeW.player.state.x + 60, aoeW.player.state.y);
const eb = aoeW.combat.spawnEnemy(aoeW.player.state.x + 95, aoeW.player.state.y);
aoeW.combat.update(dt);
h.check('电弧 AOE 仍触发爆炸（14 伤害/不连锁）', ea.state.hp === 13 && eb.state.hp === 13,
  'A=' + ea.state.hp + ', B=' + eb.state.hp);

// S2 回归：有效射程
const crawlerDef = require(path.join(root, 'data/enemies.js')).filter(function (e) { return e.id === 'crawler'; })[0];
const savedSpeed = crawlerDef.speed;
crawlerDef.speed = 0;
function rangeBattle(weaponId, distance, frames) {
  const w = world(weaponId, createStats());
  const enemy = w.combat.spawnEnemy(w.player.state.x + distance, w.player.state.y);
  for (let i = 0; i < frames; i++) {
    w.player.update(dt, 0, 0, false);
    w.combat.update(dt);
  }
  return { w: w, enemy: enemy };
}
const farPulse = rangeBattle('pulse', 545, 180);
const nearPulse = rangeBattle('pulse', 500, 240);
const farScatter = rangeBattle('scatter', 325, 240);
const nearScatter = rangeBattle('scatter', 290, 300);
crawlerDef.speed = savedSpeed;
h.check('射程回归：545/325 不命中，500/290 命中',
  farPulse.enemy.state.hp === 20 && nearPulse.enemy.state.dead &&
  farScatter.enemy.state.hp === 20 && nearScatter.enemy.state.hp < 20,
  '545=' + farPulse.enemy.state.hp + ', 500=' + nearPulse.enemy.state.hp +
  ', 325=' + farScatter.enemy.state.hp + ', 290=' + nearScatter.enemy.state.hp);

// 攻速钳制与调试开关
const capStats = createStats();
capStats.values.attackSpeedPct = 2;
const capW = createWeapons({ stats: capStats });
h.check('攻速钳制 0.16 + warning', Math.abs(capW.getAttack().interval - 0.16) < 0.0001 &&
  h.errors.filter(function (e) { return e.indexOf('攻速加成超过') >= 0; }).length === 1,
  'interval=' + capW.getAttack().interval);
h.errors.length = 0;
h.check('调试开关默认关闭（一局一把）', RG.debug.weaponSwitch === false && RG.weapon.id === 'pulse',
  RG.weapon.id + ', debug=' + RG.debug.weaponSwitch);
RG.debug.weaponSwitch = true;
h.key('3');
h.drive(4);
h.check('电弧探针 count=0、range=90、chain 字段存在',
  RG.weapon.id === 'arc' && RG.weapon.count === 0 && RG.weapon.range === 90 &&
  typeof RG.weapon.chain === 'number',
  'id=' + RG.weapon.id + ', count=' + RG.weapon.count + ', range=' + RG.weapon.range);
h.key('1');
h.drive(2);
RG.debug.weaponSwitch = false;

// 游戏级回归：首杀、升级三选一、180s 压测
h.drive(200);
h.check('回归：首杀 ≤ 1s', RG.combat.firstKillAt !== null && RG.combat.firstKillAt <= 1,
  'firstKill=' + (RG.combat.firstKillAt || 0).toFixed(2));
const held = {};
function setKeys(want) {
  ['w', 'a', 's', 'd'].forEach(function (k) {
    const on = want.indexOf(k) >= 0;
    if (on === !!held[k]) return;
    held[k] = on;
    if (on) h.key(k); else h.keyUp(k);
  });
}
let guard = 0;
while (!RG.upgrade.active && guard < 1800) {
  if (RG.exp.nearestX === null) setKeys([]);
  else {
    const want = [];
    if (RG.exp.nearestX - RG.player.x > 6) want.push('d');
    else if (RG.exp.nearestX - RG.player.x < -6) want.push('a');
    if (RG.exp.nearestY - RG.player.y > 6) want.push('s');
    else if (RG.exp.nearestY - RG.player.y < -6) want.push('w');
    setKeys(want);
  }
  h.drive(1);
  guard += 1;
}
setKeys([]);
h.check('回归：首次升级 ≤ 25s 且暂停', RG.upgrade.active && RG.upgrade.firstUpgradeAt <= 25,
  'first=' + (RG.upgrade.firstUpgradeAt || 0).toFixed(2));
const frozen = RG.tick;
h.drive(20);
h.check('回归：三选一暂停', RG.tick === frozen, 'tick=' + RG.tick);
h.tap(RG.upgrade.cardCenters[0][0], RG.upgrade.cardCenters[0][1]);
h.drive(2);
h.check('回归：选卡生效并恢复', RG.upgrade.active === false && RG.upgrade.lastChoice !== null,
  'choice=' + (RG.upgrade.lastChoice ? RG.upgrade.lastChoice.id : 'null'));

// 180s 压测
const pulseDef = require(path.join(root, 'data/weapons.js')).filter(function (w) { return w.id === 'pulse'; })[0];
const savedAtk = { interval: pulseDef.attack.interval, count: pulseDef.attack.count, pierce: pulseDef.attack.pierce, damage: pulseDef.attack.damage };
const savedHp = crawlerDef.hp;
crawlerDef.hp = 1e9; crawlerDef.speed = 0;
pulseDef.attack.interval = 0.0001; pulseDef.attack.count = 56; pulseDef.attack.pierce = 999; pulseDef.attack.damage = 1;
const sStats = createStats();
const sW = world('pulse', sStats);
const sUp = createUpgrade({ player: sW.player, stats: sStats, rng: function () { return 0.99; } });
let seed = 7;
function rand() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
for (let i = 0; i < 100; i++) sW.combat.spawnEnemy(60 + rand() * 1100, 60 + rand() * 1100, 'crawler');
for (let i = 0; i < 100; i++) {
  let gx = 0; let gy = 0; let g = 0;
  do { gx = 40 + rand() * 640; gy = 40 + rand() * 1200; g += 1; }
  while (g < 20 && Math.hypot(gx - 360, gy - 640) < 160);
  sUp.dropExp(gx, gy, 1);
}
let warm = 0; let createdWarm = ''; let maxN = 0;
const t0 = performance.now();
for (let f = 0; f < 10800; f++) {
  sW.player.update(dt, 0, 0, false);
  sW.combat.update(dt);
  sUp.update(dt);
  if (sW.combat.state.damageNumbers.length > maxN) maxN = sW.combat.state.damageNumbers.length;
  if (f === 120) {
    warm = sW.combat.state.bullets.length;
    createdWarm = [sW.combat.state.pools.enemies.created, sW.combat.state.pools.bullets.created,
      sUp.state.pools.gems.created, sW.combat.state.pools.damageNumbers.created].join(',');
  }
}
const cost = (performance.now() - t0) / 10800;
const createdEnd = [sW.combat.state.pools.enemies.created, sW.combat.state.pools.bullets.created,
  sUp.state.pools.gems.created, sW.combat.state.pools.damageNumbers.created].join(',');
h.check('压测：100 怪/≥300 弹/100 宝石/数字≤30',
  sW.combat.state.enemies.length === 100 && warm >= 300 && sUp.state.gems.length === 100 && maxN <= 30,
  '怪=' + sW.combat.state.enemies.length + ', 弹=' + warm + ', 宝=' + sUp.state.gems.length + ', 数字=' + maxN);
h.check('压测：稳态无新分配', createdWarm === createdEnd, createdWarm);
console.log('PERF | 180s | 平均=' + cost.toFixed(3) + 'ms');
crawlerDef.hp = savedHp; crawlerDef.speed = savedSpeed;
pulseDef.attack.interval = savedAtk.interval; pulseDef.attack.count = savedAtk.count;
pulseDef.attack.pierce = savedAtk.pierce; pulseDef.attack.damage = savedAtk.damage;

h.check('console 无异常', h.errors.length === 0, JSON.stringify(h.errors));
h.finish('CD-06 收尾');
