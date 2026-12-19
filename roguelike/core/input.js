'use strict';

const tuning = require('./tuning');

// 键盘调试映射：开发者工具里用 WASD / 方向键移动，空格触发冲刺
const KEY_DIRECTIONS = {
  w: [0, -1],
  a: [-1, 0],
  s: [0, 1],
  d: [1, 0],
  arrowup: [0, -1],
  arrowleft: [-1, 0],
  arrowdown: [0, 1],
  arrowright: [1, 0]
};

const DASH_KEYS = { ' ': true, spacebar: true, shift: true };

function normalizeKey(raw) {
  const key = String(raw || '').toLowerCase();
  if (key.indexOf('key') === 0 && key.length === 4) return key.charAt(3);
  return key;
}

function createInput(options) {
  const toLogical = options.toLogical;
  const dashButton = options.dashButton;

  const joystick = {
    active: false,
    touchId: null,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
    dirX: 0,
    dirY: 0,
    strength: 0
  };

  const move = { x: 0, y: 0 };
  const keys = {};
  let dashTouchId = null;
  let dashRequested = false;

  function touchIdOf(touch) {
    return touch.identifier === undefined ? 0 : touch.identifier;
  }

  function eachChanged(event, handler) {
    const touches = event.changedTouches || event.touches || [];
    for (let i = 0; i < touches.length; i++) handler(touches[i]);
  }

  function insideDashButton(x, y) {
    const dx = x - dashButton.x;
    const dy = y - dashButton.y;
    return dx * dx + dy * dy <= dashButton.radius * dashButton.radius;
  }

  function clearJoystick() {
    joystick.active = false;
    joystick.touchId = null;
    joystick.dirX = 0;
    joystick.dirY = 0;
    joystick.strength = 0;
  }

  function updateJoystick(x, y) {
    const dx = x - joystick.originX;
    const dy = y - joystick.originY;
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance <= tuning.joystick.deadZone) {
      joystick.dirX = 0;
      joystick.dirY = 0;
      joystick.strength = 0;
      joystick.knobX = joystick.originX;
      joystick.knobY = joystick.originY;
      return;
    }
    const nx = dx / distance;
    const ny = dy / distance;
    const range = tuning.joystick.radius - tuning.joystick.deadZone;
    const knobDistance = Math.min(distance, tuning.joystick.radius);
    joystick.dirX = nx;
    joystick.dirY = ny;
    joystick.strength = Math.min(1, (distance - tuning.joystick.deadZone) / range);
    joystick.knobX = joystick.originX + nx * knobDistance;
    joystick.knobY = joystick.originY + ny * knobDistance;
  }

  function handleTouchStart(event) {
    eachChanged(event, function (touch) {
      const point = toLogical(touch.clientX, touch.clientY);
      const id = touchIdOf(touch);
      if (dashTouchId === null && insideDashButton(point.x, point.y)) {
        dashTouchId = id;
        dashRequested = true;
        return;
      }
      // 摇杆只认第一根按下的手指，其余手指一律忽略，避免多指串扰
      if (joystick.touchId !== null) return;
      joystick.active = true;
      joystick.touchId = id;
      joystick.originX = point.x;
      joystick.originY = point.y;
      joystick.knobX = point.x;
      joystick.knobY = point.y;
      joystick.dirX = 0;
      joystick.dirY = 0;
      joystick.strength = 0;
    });
  }

  function handleTouchMove(event) {
    eachChanged(event, function (touch) {
      if (joystick.touchId === null || touchIdOf(touch) !== joystick.touchId) return;
      const point = toLogical(touch.clientX, touch.clientY);
      updateJoystick(point.x, point.y);
    });
  }

  function handleTouchEnd(event) {
    eachChanged(event, function (touch) {
      const id = touchIdOf(touch);
      if (id === dashTouchId) {
        dashTouchId = null;
        return;
      }
      if (id === joystick.touchId) clearJoystick();
    });
  }

  function handleKeyDown(event) {
    const key = normalizeKey(event.key || event.code);
    if (DASH_KEYS[key]) {
      dashRequested = true;
      return;
    }
    if (KEY_DIRECTIONS[key]) keys[key] = true;
  }

  function handleKeyUp(event) {
    delete keys[normalizeKey(event.key || event.code)];
  }

  function getMove() {
    if (joystick.active && joystick.strength > 0) {
      move.x = joystick.dirX * joystick.strength;
      move.y = joystick.dirY * joystick.strength;
      return move;
    }
    let x = 0;
    let y = 0;
    for (const key in keys) {
      const dir = KEY_DIRECTIONS[key];
      if (!dir) continue;
      x += dir[0];
      y += dir[1];
    }
    const length = Math.sqrt(x * x + y * y);
    move.x = length > 0 ? x / length : 0;
    move.y = length > 0 ? y / length : 0;
    return move;
  }

  function consumeDash() {
    if (!dashRequested) return false;
    dashRequested = false;
    return true;
  }

  function reset() {
    clearJoystick();
    dashTouchId = null;
    dashRequested = false;
    for (const key in keys) delete keys[key];
  }

  return {
    handleTouchStart: handleTouchStart,
    handleTouchMove: handleTouchMove,
    handleTouchEnd: handleTouchEnd,
    handleKeyDown: handleKeyDown,
    handleKeyUp: handleKeyUp,
    getMove: getMove,
    consumeDash: consumeDash,
    getJoystick: function () {
      return joystick;
    },
    isDashHeld: function () {
      return dashTouchId !== null;
    },
    reset: reset
  };
}

module.exports = {
  createInput: createInput
};
