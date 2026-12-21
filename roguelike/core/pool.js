'use strict';

// 固定容量对象池：启动时一次性分配，运行期只做 acquire/release，不再 new
// 池满时 acquire 返回 null（调用方跳过本次生成，不崩溃）

function createPool(name, size, factory) {
  const objects = [];
  const free = [];
  for (let i = 0; i < size; i++) {
    const object = factory();
    object.__active = false;
    objects.push(object);
    free.push(object);
  }

  const stats = {
    name: name,
    size: size,
    created: size,
    active: 0,
    acquires: 0,
    releases: 0,
    exhausted: 0,
    peak: 0
  };

  function acquire() {
    if (free.length === 0) {
      stats.exhausted += 1;
      return null;
    }
    const object = free.pop();
    object.__active = true;
    stats.active += 1;
    stats.acquires += 1;
    if (stats.active > stats.peak) stats.peak = stats.active;
    return object;
  }

  function release(object) {
    if (!object || !object.__active) return;
    object.__active = false;
    free.push(object);
    stats.active -= 1;
    stats.releases += 1;
  }

  return {
    acquire: acquire,
    release: release,
    stats: stats
  };
}

module.exports = {
  createPool: createPool
};
