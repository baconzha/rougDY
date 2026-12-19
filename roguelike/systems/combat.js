'use strict';

const tuning = require('../core/tuning');
const tables = require('../core/tables');
const createEnemy = require('../entities/enemy').createEnemy;

// 战斗编排：自动索敌开火、子弹命中、暴击/穿透/分裂、冻结与爆炸、敌人追击与接触伤害
// 武器/敌人/角色数值来自 data/*.js，只读

function createCombat(options) {
  const player = options.player;
  const stats = options.stats || { values: {} };
  const onKill = options.onKill;
  const rng = options.rng || Math.random;
  const character = tables.character(options.characterId || 'aira');
  const weapon = tables.weapon(options.weaponId || character.initialWeapon);
  const attack = weapon.attack;
  const muzzleDistance = player.state.radius + tuning.projectile.muzzleOffset;
  const bulletLife = (attack.range - muzzleDistance) / tuning.projectile.speed;

  const state = {
    enemies: [],
    bullets: [],
    damageNumbers: [],
    kills: 0,
    spawned: 0,
    bulletsFired: 0,
    damageDealt: 0,
    damageRaw: 0,
    damageNumbersPeak: 0,
    lastDamage: 0,
    lastCrit: false,
    firstKillAt: null,
    bulletRange: Math.round(muzzleDistance + bulletLife * tuning.projectile.speed),
    weaponRange: attack.range
  };

  let elapsed = 0;
  let fireTimer = 0;

  function valueOf(key) {
    return stats.values[key] || 0;
  }

  function spawnEnemy(x, y, type) {
    const enemy = createEnemy({ x: x, y: y, type: type });
    state.enemies.push(enemy);
    state.spawned += 1;
    return enemy;
  }

  // 自动索敌：射程内最近的敌人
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
      if (distanceSq < bestSq) {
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

  // 伤害数字最多 30 个：FIFO 复用最旧对象（主策确认口径）
  function addDamageNumber(x, y, value, crit) {
    const list = state.damageNumbers;
    let number = null;
    if (list.length >= tuning.combat.damageNumber.cap) {
      number = list.shift();
    } else {
      number = {};
    }
    number.x = x;
    number.y = y;
    number.value = value;
    number.crit = crit;
    number.life = tuning.combat.damageNumber.life;
    list.push(number);
    if (list.length > state.damageNumbersPeak) state.damageNumbersPeak = list.length;
  }

  function fire(target) {
    const playerState = player.state;
    const baseAngle = Math.atan2(target.state.y - playerState.y, target.state.x - playerState.x);
    const count = attack.count + Math.round(valueOf('projectileAdd'));
    const offsetStart = (count - 1) / 2;
    const step = tuning.projectile.multishotSpread;
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (i - offsetStart) * step;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      state.bullets.push({
        x: playerState.x + dirX * muzzleDistance,
        y: playerState.y + dirY * muzzleDistance,
        dirX: dirX,
        dirY: dirY,
        speed: tuning.projectile.speed,
        radius: tuning.projectile.radius,
        damage: attack.damage,
        pierceLeft: attack.pierce + Math.round(valueOf('pierceAdd')),
        hitIds: [],
        life: bulletLife
      });
    }
    state.bulletsFired += count;
  }

  function damageEnemy(enemy, amount) {
    const before = enemy.state.hp;
    enemy.takeDamage(amount);
    state.damageRaw += amount;
    state.damageDealt += before - enemy.state.hp; // 只统计有效伤害
  }

  function explode(enemy, hitDamage) {
    const radius = valueOf('explosiveRadius');
    const damage = Math.round(hitDamage * valueOf('explosiveDmgPct'));
    const list = state.enemies;
    for (let i = 0; i < list.length; i++) {
      const other = list[i];
      if (other === enemy || other.state.dead) continue;
      const dx = other.state.x - enemy.state.x;
      const dy = other.state.y - enemy.state.y;
      if (dx * dx + dy * dy > radius * radius) continue;
      damageEnemy(other, damage);
      addDamageNumber(other.state.x, other.state.y - other.state.radius, damage, false);
    }
  }

  function applyHit(enemy, bullet) {
    const crit = rng() < character.base.critRate + valueOf('critRateAdd');
    const damage = Math.round(bullet.damage * (1 + valueOf('dmgPct')) *
      (crit ? character.base.critMultiplier : 1));
    damageEnemy(enemy, damage);
    state.lastDamage = damage;
    state.lastCrit = crit;
    addDamageNumber(enemy.state.x, enemy.state.y - enemy.state.radius, damage, crit);

    if (valueOf('slowChance') > 0 && rng() < valueOf('slowChance')) {
      enemy.applySlow(valueOf('slowPct'), valueOf('slowDuration'));
    }
    if (valueOf('explosiveChance') > 0 && rng() < valueOf('explosiveChance')) {
      explode(enemy, damage);
    }
  }

  function updateBullets(dt) {
    const list = state.bullets;
    for (let i = list.length - 1; i >= 0; i--) {
      const bullet = list[i];
      bullet.x += bullet.dirX * bullet.speed * dt;
      bullet.y += bullet.dirY * bullet.speed * dt;
      bullet.life -= dt;

      let consumed = false;
      for (let j = 0; j < state.enemies.length; j++) {
        const enemy = state.enemies[j];
        if (enemy.state.dead) continue;
        if (bullet.hitIds.indexOf(enemy.state.id) >= 0) continue;
        const dx = enemy.state.x - bullet.x;
        const dy = enemy.state.y - bullet.y;
        const reach = enemy.state.radius + bullet.radius;
        if (dx * dx + dy * dy > reach * reach) continue;

        applyHit(enemy, bullet);
        bullet.hitIds.push(enemy.state.id);
        if (bullet.pierceLeft > 0) {
          bullet.pierceLeft -= 1; // 穿透：继续飞，同一敌人不重复结算
        } else {
          consumed = true;
          break;
        }
      }

      if (consumed || bullet.life <= 0) list.splice(i, 1);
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
    }
  }

  function updateEnemies(dt) {
    const list = state.enemies;
    const playerState = player.state;
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      if (enemy.state.dead) continue; // 死亡当帧不再移动/造成接触伤害
      enemy.update(dt, playerState.x, playerState.y, playerState.radius);

      const dx = enemy.state.x - playerState.x;
      const dy = enemy.state.y - playerState.y;
      const contactDistance = enemy.state.radius + playerState.radius + tuning.combat.contactPadding;
      if (dx * dx + dy * dy <= contactDistance * contactDistance) {
        // 无敌帧内 takeDamage 返回 false，不会连续掉血
        player.takeDamage(enemy.state.contactDamage);
      }
    }
  }

  function updateWeapon(dt) {
    fireTimer -= dt;
    if (fireTimer > 0) return;
    const target = nearestEnemy(attack.range);
    if (!target) {
      fireTimer = 0; // 没目标就待命，敌人一进射程立刻开火
      return;
    }
    fire(target);
    fireTimer = attack.interval * Math.max(0.05, 1 - valueOf('attackSpeedPct'));
  }

  function updateDamageNumbers(dt) {
    const list = state.damageNumbers;
    for (let i = list.length - 1; i >= 0; i--) {
      const number = list[i];
      number.life -= dt;
      number.y -= tuning.combat.damageNumber.riseSpeed * dt;
      if (number.life <= 0) list.splice(i, 1);
    }
  }

  function update(dt) {
    elapsed += dt;
    updateWeapon(dt);
    updateBullets(dt);
    updateEnemies(dt);
    updateDamageNumbers(dt);
    removeDeadEnemies();
  }

  return {
    state: state,
    update: update,
    spawnEnemy: spawnEnemy,
    nearestDistance: nearestDistance
  };
}

module.exports = {
  createCombat: createCombat
};
