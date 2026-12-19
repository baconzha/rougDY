'use strict';

// 只读运行时探针：globalThis.__RG 只暴露快照，不暴露任何可改状态的方法

const MAX_EVENTS = 50;

const state = {
  version: '0.1.0',
  scene: 'boot',
  tick: 0,
  fps: 0,
  paused: false,
  run: null,
  lastEvents: [],
  ads: { placement: null, lastResult: null },
  save: null
};

function mark(event, data) {
  state.lastEvents.push(data ? { event: event, data: data } : { event: event });
  if (state.lastEvents.length > MAX_EVENTS) state.lastEvents.shift();
}

if (!globalThis.__RG) {
  Object.defineProperty(globalThis, '__RG', {
    value: state,
    writable: false,
    enumerable: true,
    configurable: false
  });
}

module.exports = {
  state: state,
  mark: mark
};
