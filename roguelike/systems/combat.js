'use strict';

const tuning = require('../core/tuning');
const createEnemy = require('../entities/enemy').createEnemy;

// 战斗编排：自动索敌开火、子弹命中、暴击/穿透/分裂、冻结与爆炸、敌人追击与接触伤害

function createCombat(options) {
  const player = options.player;
  const stats = options.stats || { values: {} };
  const onKill = options.onKill;
  const rng = options.rng || Math.random;
  const weapon = tuning.weapon[tuning.weapon.currentId];

  const state = {
    enemies: [],
    bullets: [],
    damageNumbers: [],
    kills: 0,
    spawned: 0,
    bulletsFired: 0,
    damageDealt: 0,
    damageNumbersPeak: 0,
    lastDamage: 0,
    lastCrit: false,
    firstKillAt: null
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

  // 伤害数字最多 30 个，超出复用最旧（选型版 3.3）
  function addDamageNumber(x, y, value, crit) {
    const list = state.damageNumbers;
    if (list.length >= tuning.damageNumber.cap) list.shift();
    list.push({
      x: x,
      y: y,
      value: value,
      crit: crit,
      life: tuning.damageNumber.life
    });
    if (list.length > state.damageNumbersPeak) state.damageNumbersPeak = list.length;
  }

  function fire(target) {
    const playerState = player.state;
    const baseAngle = Math.atan2(target.state.y - playerState.y, target.state.x - playerState.x);
    const count = 1 + Math.round(valueOf('projectiles'));
    const offsetStart = (count - 1) / 2;
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (i - offsetStart) * tuning.proc.multishotSpread;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      state.bullets.push({
        x: playerState.x + dirX * (playerState.radius + 6),
        y: playerState.y + dirY * (playerState.radius + 6),
        dirX: dirX,
        dirY: dirY,
        speed: weapon.bulletSpeed,
        radius: weapon.bulletRadius,
        damage: weapon.damage,
        pierceLeft: Math.round(valueOf('pierce')),
        hitIds: [],
        life: weapon.range / weapon.bulletSpeed
      });
    }
    state.bulletsFired += count;
  }

  function explode(enemy) {
    const radius = tuning.proc.explosiveRadius;
    const damage = Math.round(tuning.proc.explosiveDamage * (1 + valueOf('dmgPct')));
    const list = state.enemies;
    for (let i = 0; i < list.length; i++) {
      const other = list[i];
      if (other === enemy || other.state.dead) continue;
      const dx = other.state.x - enemy.state.x;
      const dy = other.state.y - enemy.state.y;
      if (dx * dx + dy * dy > radius * radius) continue;
      other.takeDamage(damage);
      state.damageDealt += damage;
      addDamageNumber(other.state.x, other.state.y - other.state.radius, damage, false);
    }
  }

  function applyHit(enemy, bullet) {
    const crit = rng() < weapon.critChance + valueOf('critChance');
    const damage = Math.round(bullet.damage * (1 + valueOf('dmgPct')) * (crit ? weapon.critMultiplier : 1));
    enemy.takeDamage(damage);
    state.damageDealt += damage;
    state.lastDamage = damage;
    state.lastCrit = crit;
    addDamageNumber(enemy.state.x, enemy.state.y - enemy.state.radius, damage, crit);

    if (valueOf('frostChance') > 0 && rng() < valueOf('frostChance')) {
      enemy.applySlow(tuning.proc.frostSlow, tuning.proc.frostDuration);
    }
    if (valueOf('explosiveChance') > 0 && rng() < valueOf('explosiveChance')) {
      explode(enemy);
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
      if (onKill) onKill(enemy.state.x, enemy.state.y);
    }
  }

  function updateEnemies(dt) {
    const list = state.enemies;
    const playerState = player.state;
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i];
      enemy.update(dt, playerState.x, playerState.y);

      const dx = enemy.state.x - playerState.x;
      const dy = enemy.state.y - playerState.y;
      const contactDistance = enemy.state.radius + playerState.radius + 1;
      if (dx * dx + dy * dy <= contactDistance * contactDistance) {
        // 无敌帧内 takeDamage 返回 false，不会连续掉血
        player.takeDamage(enemy.state.contactDamage);
      }
    }
  }

  function updateWeapon(dt) {
    fireTimer -= dt;
    if (fireTimer > 0) return;
    const target = nearestEnemy(weapon.range);
    if (!target) {
      fireTimer = 0; // 没目标就待命，敌人一进射程立刻开火
      return;
    }
    fire(target);
    fireTimer = weapon.interval / (1 + valueOf('fireRatePct'));
  }

  function updateDamageNumbers(dt) {
    const list = state.damageNumbers;
    for (let i = list.length - 1; i >= 0; i--) {
      const number = list[i];
      number.life -= dt;
      number.y -= tuning.damageNumber.riseSpeed * dt;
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
