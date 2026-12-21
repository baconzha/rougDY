'use strict';

const tuning = require('../core/tuning');
const tables = require('../core/tables');
const screen = require('../core/screen');
const createPool = require('../core/pool').createPool;
const createGrid = require('../core/grid').createGrid;
const createWeapons = require('./weapons').createWeapons;
const createEnemy = require('../entities/enemy').createEnemy;

// 战斗编排：自动索敌开火、子弹命中、暴击/穿透/分裂、冻结与爆炸、敌人追击与接触伤害
// 武器参数由 systems/weapons.js 派生（Lv1–5 + 通用加成），实体全部走对象池，碰撞用 80px 网格

function createCombat(options) {
  const player = options.player;
  const stats = options.stats || { values: {} };
  const onKill = options.onKill;
  const onEnemyKilled = options.onEnemyKilled;
  const rng = options.rng || Math.random;
  const character = tables.character(options.characterId || 'aira');
  const weapons = options.weapons || createWeapons({
    stats: stats,
    characterId: options.characterId
  });
  const muzzleDistance = player.state.radius + tuning.projectile.muzzleOffset;

  const enemyPool = createPool('enemies', tuning.pool.enemies, createEnemy);
  const bulletPool = createPool('bullets', tuning.pool.bullets, function () {
    return {
      x: 0, y: 0, dirX: 0, dirY: 0, speed: 0, radius: 0,
      damage: 0, pierceLeft: 0, hitIds: [], distanceLeft: 0, traveled: 0, knockback: 0
    };
  });
  const numberPool = createPool('damageNumbers', tuning.pool.damageNumbers, function () {
    return { x: 0, y: 0, value: 0, crit: false, life: 0 };
  });
  // 敌方弹幕（Boss 径向弹）：独立池，与玩家子弹分开回收
  const foeBulletPool = createPool('foeBullets', tuning.pool.foeBullets, function () {
    return { x: 0, y: 0, dirX: 0, dirY: 0, speed: 0, radius: 0, damage: 0, life: 0 };
  });

  const grid = createGrid({
    cellSize: tuning.grid.cellSize,
    width: options.width || screen.DESIGN_WIDTH,
    height: options.height || screen.DESIGN_HEIGHT,
    maxEntityRadius: tables.maxEnemyRadius
  });
  const worldWidth = options.width || screen.DESIGN_WIDTH;
  const worldHeight = options.height || screen.DESIGN_HEIGHT;

  const bulletQuery = [];
  const areaQuery = [];
  const effectQuery = []; // 爆炸单独用一份，避免覆盖正在遍历的电弧/接触候选
  const chainTargets = []; // 链击逐跳命中列表（也用于去重）

  const state = {
    enemies: [],
    bullets: [],
    foeBullets: [],
    aoes: [], // { x, y, radius, timer, damage }
    damageNumbers: [],
    tick: 0,
    kills: 0,
    spawned: 0,
    bulletsFired: 0,
    damageDealt: 0,
    damageRaw: 0,
    damageNumbersPeak: 0,
    lastDamage: 0,
    lastCrit: false,
    firstKillAt: null,
    bulletRange: 0,
    weaponRange: 0,
    cooldown: 0,
    cooldownPct: 0,
    attackInterval: 0,
    weaponId: weapons.state.currentId,
    pools: {
      enemies: enemyPool.stats,
      bullets: bulletPool.stats,
      foeBullets: foeBulletPool.stats,
      damageNumbers: numberPool.stats
    },
    grid: grid.stats
  };

  let elapsed = 0;
  let fireTimer = 0;

  // 首帧探针就要有射程，避免 UI 读到 0
  const initialAttack = weapons.getAttack();
  const initialOrbit = initialAttack.mode === 'orbit';
  state.weaponRange = initialOrbit ? initialAttack.radius : initialAttack.range;
  state.bulletRange = state.weaponRange;
  state.attackInterval = initialAttack.interval;

  function valueOf(key) {
    return stats.values[key] || 0;
  }

  // 池满时返回 null：跳过本次生成，不影响后续逻辑
  function spawnEnemy(x, y, type) {
    const enemy = enemyPool.acquire();
    if (!enemy) return null;
    enemy.reset(x, y, type);
    state.enemies.push(enemy);
    state.spawned += 1;
    return enemy;
  }

  function nearestEnemy(range) {
    const px = player.state.x;
    const py = player.state.y;
    let best = null;
    let bestSq = range * range;
    for (let i = 0; i < state.enemies.length; i++) {
      const enemy = state.enemies[i];
      const dx = enemy.state.x - px;
      const dy = enemy.state.y - py;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq <= bestSq) {
        bestSq = distanceSq;
        best = enemy;
      }
    }
    return best;
  }

  function nearestDistance() {
    const target = nearestEnemy(Infinity);
    if (!target) return null;
    const dx = target.state.x - player.state.x;
    const dy = target.state.y - player.state.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  // 伤害数字最多 30 个：FIFO 复用池对象
  function addDamageNumber(x, y, value, crit) {
    const cap = tuning.combat.damageNumber.cap;
    while (state.damageNumbers.length >= cap) {
      numberPool.release(state.damageNumbers.shift());
    }
    const number = numberPool.acquire();
    if (!number) return;
    number.x = x;
    number.y = y;
    number.value = value;
    number.crit = crit;
    number.life = tuning.combat.damageNumber.life;
    state.damageNumbers.push(number);
    if (state.damageNumbers.length > state.damageNumbersPeak) {
      state.damageNumbersPeak = state.damageNumbers.length;
    }
  }

  // 弹道武器：count 发，扇形角度由 weapons.js 按 Lv 与武器表换算
  function fire(target, attack) {
    const playerState = player.state;
    const baseAngle = Math.atan2(target.state.y - playerState.y, target.state.x - playerState.x);
    const count = attack.count;
    const offsetStart = (count - 1) / 2;
    const step = attack.spreadRad > 0 && count > 1
      ? attack.spreadRad / (count - 1)
      : tuning.projectile.multishotSpread;
    // 枪口偏移算进射程预算：子弹从枪口飞到表值射程即回收，总射程不再多出枪口段
    const budget = Math.max(0, attack.range - muzzleDistance);
    let created = 0;
    for (let i = 0; i < count; i++) {
      const bullet = bulletPool.acquire();
      if (!bullet) break; // 池满：本次剩余子弹丢弃，不崩溃
      const angle = baseAngle + (i - offsetStart) * step;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      bullet.x = playerState.x + dirX * muzzleDistance;
      bullet.y = playerState.y + dirY * muzzleDistance;
      bullet.dirX = dirX;
      bullet.dirY = dirY;
      bullet.speed = tuning.projectile.speed;
      bullet.radius = tuning.projectile.radius;
      bullet.damage = attack.damage;
      bullet.pierceLeft = attack.pierce;
      bullet.knockback = attack.knockback || 0;
      bullet.hitIds.length = 0;
      bullet.traveled = 0;
      bullet.distanceLeft = budget;
      state.bullets.push(bullet);
      created += 1;
    }
    state.bulletsFired += created;
  }

  // 环绕武器：以玩家为圆心，每个 interval 对半径内的敌人结算一次
  // 索敌与结算统一用「圆心距 ≤ radius」，避免网格按体积判定多出 enemy.radius
  function orbitStrike(attack) {
    const playerState = player.state;
    const count = grid.queryCircle(playerState.x, playerState.y, attack.radius, areaQuery);
    for (let i = 0; i < count; i++) {
      const enemy = areaQuery[i];
      if (enemy.state.dead) continue;
      const dx = enemy.state.x - playerState.x;
      const dy = enemy.state.y - playerState.y;
      if (dx * dx + dy * dy > attack.radius * attack.radius) continue;
      const crit = rng() < character.base.critRate + valueOf('critRateAdd');
      const damage = Math.round(attack.damage * (crit ? character.base.critMultiplier : 1));
      damageEnemy(enemy, damage);
      state.lastDamage = damage;
      state.lastCrit = crit;
      addDamageNumber(enemy.state.x, enemy.state.y - enemy.state.radius, damage, crit);
      rollHitEffects(enemy, damage); // 电弧 AOE 算命中，爆炸/冰冻全额触发
    }
    chainStrike(attack);
  }

  // 链击：AOE 之后逐跳索敌。第一跳从玩家找半径外最近且 ≤ radius + 200；
  // 后续每跳从当前目标找未命中的敌人且 ≤ 200（200 是单跳上限，临时值待主策确认）；找不到即停、不重复
  function chainStrike(attack) {
    const limit = attack.chain | 0;
    if (limit <= 0) return;
    const radiusSq = attack.radius * attack.radius;
    const hopSq = tuning.chainMaxDistance * tuning.chainMaxDistance; // 单跳上限 200px
    const firstSq = (attack.radius + tuning.chainMaxDistance) * (attack.radius + tuning.chainMaxDistance);

    chainTargets.length = 0;
    let srcX = player.state.x;
    let srcY = player.state.y;
    let reachSq = firstSq;
    const list = state.enemies;

    for (let n = 0; n < limit; n++) {
      let best = null;
      let bestSq = Infinity;
      for (let i = 0; i < list.length; i++) {
        const enemy = list[i];
        if (enemy.state.dead) continue;
        if (chainTargets.indexOf(enemy) >= 0) continue; // 不重复命中
        const pdx = enemy.state.x - player.state.x;
        const pdy = enemy.state.y - player.state.y;
        if (pdx * pdx + pdy * pdy <= radiusSq) continue; // 半径内已由 AOE 结算，同 tick 不再吃链
        const dx = enemy.state.x - srcX;
        const dy = enemy.state.y - srcY;
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq > reachSq) continue;
        if (distanceSq < bestSq) {
          bestSq = distanceSq;
          best = enemy;
        }
      }
      if (!best) break; // 找不到就停
      chainTargets.push(best);

      const crit = rng() < character.base.critRate + valueOf('critRateAdd');
      const damage = Math.round(attack.damage * (crit ? character.base.critMultiplier : 1));
      damageEnemy(best, damage);
      state.lastDamage = damage;
      state.lastCrit = crit;
      addDamageNumber(best.state.x, best.state.y - best.state.radius, damage, crit);

      srcX = best.state.x;
      srcY = best.state.y;
      reachSq = hopSq; // 后续每跳上限改为 200px
    }
  }

  function damageEnemy(enemy, amount) {
    const before = enemy.state.hp;
    const wasDead = enemy.state.dead;
    enemy.takeDamage(amount);
    state.damageRaw += amount;
    state.damageDealt += before - enemy.state.hp; // 只统计有效伤害
    if (!wasDead && enemy.state.dead && onEnemyKilled) onEnemyKilled(enemy);
  }

  function explode(enemy, hitDamage) {
    const radius = valueOf('explosiveRadius');
    const damage = Math.round(hitDamage * valueOf('explosiveDmgPct'));
    const count = grid.queryCircle(enemy.state.x, enemy.state.y, radius, effectQuery);
    for (let i = 0; i < count; i++) {
      const other = effectQuery[i];
      if (other === enemy || other.state.dead) continue;
      damageEnemy(other, damage);
      addDamageNumber(other.state.x, other.state.y - other.state.radius, damage, false);
    }
  }

  // 命中类效果：冰冻与爆炸。电弧 AOE 也走这里，每 tick 每个敌人最多判一次；
  // 爆炸伤害只结算伤害，不再触发爆炸/冰冻，避免连锁
  function rollHitEffects(enemy, damage) {
    if (enemy.state.effectTick === state.tick) return;
    enemy.state.effectTick = state.tick;
    if (valueOf('slowChance') > 0 && rng() < valueOf('slowChance')) {
      enemy.applySlow(valueOf('slowPct'), valueOf('slowDuration'));
    }
    if (valueOf('explosiveChance') > 0 && rng() < valueOf('explosiveChance')) {
      explode(enemy, damage);
    }
  }

  // 击退：沿「玩家 → 敌人」方向推开固定距离（进化「碎裂风暴」120px），边界钳制
  function applyKnockback(enemy, bullet) {
    if (!(bullet.knockback > 0)) return;
    const stateEnemy = enemy.state;
    const r = stateEnemy.radius;
    const kx = stateEnemy.x - player.state.x;
    const ky = stateEnemy.y - player.state.y;
    const klen = Math.sqrt(kx * kx + ky * ky) || 1;
    stateEnemy.x = Math.min(Math.max(stateEnemy.x + kx / klen * bullet.knockback, r), worldWidth - r);
    stateEnemy.y = Math.min(Math.max(stateEnemy.y + ky / klen * bullet.knockback, r), worldHeight - r);
  }

  function applyHit(enemy, bullet) {
    // 命中点先记下来：伤害数字停在打中的位置，不跟着击退飞走
    const hitX = enemy.state.x;
    const hitY = enemy.state.y - enemy.state.radius;
    const crit = rng() < character.base.critRate + valueOf('critRateAdd');
    // 通用伤害加成已在 weapons.getAttack() 里折算进 bullet.damage
    const damage = Math.round(bullet.damage * (crit ? character.base.critMultiplier : 1));
    damageEnemy(enemy, damage);
    // 击杀当帧不击退：目标已死亡则不加位移，掉落/死亡坐标留在原地
    if (!enemy.state.dead) applyKnockback(enemy, bullet);
    state.lastDamage = damage;
    state.lastCrit = crit;
    addDamageNumber(hitX, hitY, damage, crit);
    rollHitEffects(enemy, damage);
  }

  function updateBullets(dt) {
    const list = state.bullets;
    for (let i = list.length - 1; i >= 0; i--) {
      const bullet = list[i];
      // 按剩余射程步进，最后一帧不会越过表值射程
      const step = Math.min(bullet.speed * dt, bullet.distanceLeft);
      bullet.x += bullet.dirX * step;
      bullet.y += bullet.dirY * step;
      bullet.traveled += step;
      bullet.distanceLeft -= step;

      let consumed = false;
      const count = grid.queryCircle(bullet.x, bullet.y, bullet.radius, bulletQuery);
      for (let j = 0; j < count; j++) {
        const enemy = bulletQuery[j];
        if (enemy.state.dead) continue;
        if (bullet.hitIds.indexOf(enemy.state.id) >= 0) continue;

        applyHit(enemy, bullet);
        bullet.hitIds.push(enemy.state.id);
        if (bullet.pierceLeft > 0) {
          bullet.pierceLeft -= 1; // 穿透：继续飞，同一敌人不重复结算
        } else {
          consumed = true;
          break;
        }
      }

      if (consumed || bullet.distanceLeft <= tuning.epsilon) {
        if (!consumed) {
          state.bulletRange = Math.round(muzzleDistance + bullet.traveled);
        }
        bulletPool.release(bullet);
        list.splice(i, 1);
      }
    }
  }

  function removeDeadEnemies() {
    const list = state.enemies;
    for (let i = list.length - 1; i >= 0; i--) {
      const enemy = list[i];
      if (!enemy.state.dead) continue;
      list.splice(i, 1);
      state.kills += 1;
      if (state.firstKillAt === null) state.firstKillAt = elapsed;
      if (onKill) onKill(enemy.state.x, enemy.state.y, enemy.state.exp);
      enemyPool.release(enemy);
    }
  }

  // ---- Boss 技能落地：径向弹幕 / 召唤 / 地面 AOE ----
  function spawnFoeBullet(x, y, angle) {
    const cfg = tuning.boss.bullet;
    const bullet = foeBulletPool.acquire();
    if (!bullet) return null; // 池满丢弃，不阻塞 Boss 其他技能
    bullet.x = x;
    bullet.y = y;
    bullet.dirX = Math.cos(angle);
    bullet.dirY = Math.sin(angle);
    bullet.speed = cfg.speed;
    bullet.radius = cfg.radius;
    bullet.damage = cfg.damage;
    bullet.life = cfg.life;
    state.foeBullets.push(bullet);
    return bullet;
  }

  function drainBossActions(enemy) {
    const actions = enemy.state.actions;
    if (!actions || actions.length === 0) return;
    const bossState = enemy.state;
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      if (action.type === 'radial') {
        const baseAngle = Math.atan2(bossState.facingY, bossState.facingX);
        const start = bossState.radius + tuning.boss.bullet.radius;
        for (let k = 0; k < action.count; k++) {
          const angle = baseAngle + (Math.PI * 2 * k) / action.count;
          spawnFoeBullet(
            bossState.x + Math.cos(angle) * start,
            bossState.y + Math.sin(angle) * start,
            angle
          );
        }
      } else if (action.type === 'summon') {
        const ring = bossState.radius + 70;
        for (let k = 0; k < action.count; k++) {
          const angle = (Math.PI * 2 * k) / action.count;
          spawnEnemy(bossState.x + Math.cos(angle) * ring, bossState.y + Math.sin(angle) * ring, action.enemy);
        }
      } else if (action.type === 'aoe') {
        // 地面 AOE：锁定施放瞬间的玩家位置，预警结束后结算
        state.aoes.push({
          x: player.state.x,
          y: player.state.y,
          radius: tuning.boss.aoe.radius,
          timer: action.telegraph,
          maxTimer: action.telegraph,
          damage: tuning.boss.aoe.damage
        });
      }
    }
    actions.length = 0;
  }

  function updateFoeBullets(dt) {
    const list = state.foeBullets;
    const playerState = player.state;
    const pad = tuning.boss.bullet.padding;
    for (let i = list.length - 1; i >= 0; i--) {
      const bullet = list[i];
      bullet.x += bullet.dirX * bullet.speed * dt;
      bullet.y += bullet.dirY * bullet.speed * dt;
      bullet.life -= dt;
      const dx = bullet.x - playerState.x;
      const dy = bullet.y - playerState.y;
      const hitR = bullet.radius + playerState.radius;
      let done = bullet.life <= 0;
      if (!done && dx * dx + dy * dy <= hitR * hitR) {
        player.takeDamage(bullet.damage); // 无敌帧内自动忽略
        done = true;
      }
      if (!done && (bullet.x < -pad || bullet.x > worldWidth + pad ||
        bullet.y < -pad || bullet.y > worldHeight + pad)) {
        done = true;
      }
      if (done) {
        foeBulletPool.release(bullet);
        list.splice(i, 1);
      }
    }
  }

  function updateAoes(dt) {
    const list = state.aoes;
    const playerState = player.state;
    for (let i = list.length - 1; i >= 0; i--) {
      const aoe = list[i];
      aoe.timer -= dt;
      if (aoe.timer > 0) continue;
      const dx = playerState.x - aoe.x;
      const dy = playerState.y - aoe.y;
      if (dx * dx + dy * dy <= aoe.radius * aoe.radius) {
        player.takeDamage(aoe.damage);
      }
      list.splice(i, 1);
    }
  }

  function updateEnemies(dt) {
    const list = state.enemies;
    const playerState = player.state;

    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      if (enemy.state.dead) continue; // 死亡当帧不再移动/造成接触伤害
      enemy.update(dt, playerState.x, playerState.y, playerState.radius);
      if (enemy.state.isBoss) drainBossActions(enemy);
    }

    // 移动后重建网格，子弹与接触判定都用最新位置
    grid.clear();
    for (let i = 0; i < list.length; i++) {
      if (!list[i].state.dead) grid.insert(list[i]);
    }

    const near = grid.queryCircle(
      playerState.x,
      playerState.y,
      playerState.radius + tuning.combat.contactPadding,
      areaQuery
    );
    for (let i = 0; i < near; i++) {
      const enemy = areaQuery[i];
      if (enemy.state.dead) continue;
      // 无敌帧内 takeDamage 返回 false，不会连续掉血
      player.takeDamage(enemy.state.contactDamage);
    }

    // 冲锋撞击：高速位移用圆心距单独判一次，避免快速穿过接触判定
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      if (!enemy.state.isBoss || !enemy.state.charge) continue;
      if (enemy.state.charge.stage !== 'dash') continue;
      const dx = enemy.state.x - playerState.x;
      const dy = enemy.state.y - playerState.y;
      const hitR = enemy.state.radius + playerState.radius;
      if (dx * dx + dy * dy <= hitR * hitR) player.takeDamage(enemy.state.contactDamage);
    }
  }

  function syncCooldown() {
    state.cooldown = fireTimer;
    state.cooldownPct = state.attackInterval > 0
      ? Math.min(1, Math.max(0, fireTimer / state.attackInterval))
      : 0;
  }

  // 立即按当前武器刷新探针/ HUD 用的射程、间隔；进化选卡当帧就要生效，不等下一次开火
  function refreshWeapon(attack) {
    const current = attack || weapons.getAttack();
    const isOrbit = current.mode === 'orbit';
    state.weaponRange = isOrbit ? current.radius : current.range;
    state.bulletRange = state.weaponRange;
    state.weaponId = weapons.state.currentId;
    state.attackInterval = current.interval;
  }

  function updateWeapon(dt) {
    fireTimer -= dt;
    if (fireTimer < 0) fireTimer = 0;
    syncCooldown();
    if (fireTimer > 0) return;

    const attack = weapons.getAttack();
    const isOrbit = attack.mode === 'orbit';
    refreshWeapon(attack);

    if (isOrbit) {
      if (!nearestEnemy(attack.radius)) {
        fireTimer = 0; // 半径内没怪就不空转
        return;
      }
      orbitStrike(attack);
      fireTimer = attack.interval;
      syncCooldown();
      return;
    }

    const target = nearestEnemy(attack.range);
    if (!target) {
      fireTimer = 0; // 没目标就待命，敌人一进射程立刻开火
      return;
    }
    fire(target, attack);
    fireTimer = attack.interval;
    syncCooldown();
  }

  // 调试/正式入口都走这里切武器：立即刷新探针用的射程字段
  function setWeapon(id) {
    if (!weapons.setWeapon(id)) return false;
    refreshWeapon();
    fireTimer = 0;
    syncCooldown();
    return true;
  }

  function updateDamageNumbers(dt) {
    const list = state.damageNumbers;
    for (let i = list.length - 1; i >= 0; i--) {
      const number = list[i];
      number.life -= dt;
      number.y -= tuning.combat.damageNumber.riseSpeed * dt;
      if (number.life <= 0) {
        numberPool.release(number);
        list.splice(i, 1);
      }
    }
  }

  function update(dt) {
    state.tick += 1;
    elapsed += dt;
    updateEnemies(dt);
    updateFoeBullets(dt);
    updateAoes(dt);
    updateWeapon(dt);
    updateBullets(dt);
    updateDamageNumbers(dt);
    removeDeadEnemies();
  }

  // 3:00 Boss 入场清场：小怪直接回收，不算击杀、不掉经验
  function clearMinions() {
    const list = state.enemies;
    for (let i = list.length - 1; i >= 0; i--) {
      const enemy = list[i];
      if (enemy.state.type === 'boss') continue;
      list.splice(i, 1);
      enemyPool.release(enemy);
    }
  }

  return {
    state: state,
    update: update,
    spawnEnemy: spawnEnemy,
    nearestDistance: nearestDistance,
    setWeapon: setWeapon,
    refreshWeapon: refreshWeapon,
    clearMinions: clearMinions,
    weapons: weapons
  };
}

module.exports = {
  createCombat: createCombat
};
