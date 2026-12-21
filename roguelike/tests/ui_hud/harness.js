/* UI HUD 验收 harness：浏览器内运行 bundle，输出截图用的稳定画面与断言结果 */
(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode') || 'combat';
  const W = parseInt(params.get('w'), 10) || 720;
  const H = parseInt(params.get('h'), 10) || 1280;
  const panelKind = params.get('panel') || 'hud';
  const autoPause = params.get('pause') === '1';

  const errors = [];
  window.__ERRORS__ = errors;
  window.onerror = function (message, source, line) {
    errors.push('onerror: ' + message + ' @' + source + ':' + line);
    return false;
  };
  const nativeError = console.error;
  console.error = function () {
    errors.push('console.error: ' + Array.prototype.join.call(arguments, ' '));
    nativeError.apply(console, arguments);
  };

  // 无头 + virtual-time 下 rAF 只在首帧触发，改用定时器驱动主循环，保证逻辑真实推进
  window.requestAnimationFrame = function (callback) {
    return setTimeout(function () { callback(Date.now()); }, 16);
  };
  window.cancelAnimationFrame = function (id) { clearTimeout(id); };
  if (window.performance && typeof window.performance.now === 'function') {
    window.performance.now = function () { return Date.now(); };
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function waitFor(fn, timeout) {
    const deadline = Date.now() + (timeout || 3000);
    return new Promise(function (resolve) {
      (function poll() {
        if (fn()) return resolve(true);
        if (Date.now() > deadline) return resolve(false);
        setTimeout(poll, 30);
      })();
    });
  }

  function createStub(width, height) {
    const handlers = {
      touchstart: [], touchmove: [], touchend: [], touchcancel: [],
      keydown: [], keyup: [], show: [], hide: []
    };
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);

    window.tt = {
      getSystemInfoSync: function () {
        return { windowWidth: width, windowHeight: height };
      },
      createCanvas: function () { return canvas; },
      createImage: function () { return new Image(); },
      // 每个验收页面用内存存储，等价于全新安装（首局）
      getStorageSync: function () { return undefined; },
      setStorageSync: function () {},
      onShow: function (h) { handlers.show.push(h); },
      onHide: function (h) { handlers.hide.push(h); },
      onTouchStart: function (h) { handlers.touchstart.push(h); },
      onTouchMove: function (h) { handlers.touchmove.push(h); },
      onTouchEnd: function (h) { handlers.touchend.push(h); },
      onTouchCancel: function (h) { handlers.touchcancel.push(h); },
      onKeyDown: function (h) { handlers.keydown.push(h); },
      onKeyUp: function (h) { handlers.keyup.push(h); }
    };

    return {
      canvas: canvas,
      handlers: handlers,
      touch: function (type, x, y) {
        const event = {
          changedTouches: [{ identifier: 1, clientX: x, clientY: y }],
          touches: []
        };
        const list = handlers[type] || [];
        for (let i = 0; i < list.length; i++) list[i](event);
      }
    };
  }

  function toDevice(viewport, x, y) {
    return {
      x: x * viewport.scale + viewport.offsetX,
      y: y * viewport.scale + viewport.offsetY
    };
  }

  function makeSnapshot(tick, upgradeActive) {
    return {
      tick: tick,
      fps: 60,
      paused: false,
      tutorial: { firstRun: true, show: true },
      player: { hp: 72, maxHp: 100, shield: 15, dashCd: 2.4, dashCdMax: 6 },
      upgrade: {
        active: upgradeActive,
        level: 4,
        exp: 12,
        expToNext: 23,
        offered: upgradeActive ? ['power', 'crit', 'multishot'] : [],
        offeredRarities: upgradeActive ? ['common', 'rare', 'epic'] : [],
        levels: upgradeActive ? { power: 2, crit: 1 } : { power: 1 },
        maxedCards: [],
        cores: []
      },
      weapon: { id: 'pulse', name: '脉冲步枪', level: 3, levels: { pulse: 3 } },
      input: {
        joystickActive: true, dirX: 0.8, dirY: 0.6, strength: 0.7,
        originX: 150, originY: 1020, knobX: 192, knobY: 1056
      },
      entities: {
        damageNumbers: [
          { x: 300, y: 650, value: 128, crit: false, life: 0.45, lifeMax: 0.6 },
          { x: 430, y: 600, value: 342, crit: true, life: 0.4, lifeMax: 0.6 }
        ]
      }
    };
  }

  function drawFakeWorld(ctx, snapshot) {
    ctx.fillStyle = '#0B0614';
    ctx.fillRect(0, 0, 720, 1280);

    ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= 720; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, 1280); }
    for (let y = 0; y <= 1280; y += 80) { ctx.moveTo(0, y); ctx.lineTo(720, y); }
    ctx.stroke();

    ctx.fillStyle = '#FF2E9A';
    const enemies = [[220, 560], [500, 690], [330, 760], [580, 520]];
    for (let i = 0; i < enemies.length; i++) {
      ctx.beginPath();
      ctx.arc(enemies[i][0], enemies[i][1], 14, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(0, 229, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(360, 700, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#00E5FF';
    ctx.beginPath();
    ctx.arc(360, 700, 20, 0, Math.PI * 2);
    ctx.fill();
  }

  function writeResults(payload) {
    // 标记在运行时拼接，避免 --dump-dom 把 harness 源码里的字面量也匹配进来
    const begin = 'RG_RESULTS' + '_BEGIN';
    const end = 'RG_RESULTS' + '_END';
    const pre = document.createElement('pre');
    pre.id = 'results';
    pre.textContent = begin + JSON.stringify(payload) + end;
    document.body.appendChild(pre);
    document.title = payload.pass ? 'PASS' : 'FAIL';
  }

  async function runPanel() {
    const screen = window.__RGLoad('core/screen.js');
    const assets = window.__RGLoad('ui/assets.js');
    const hud = window.__RGLoad('ui/hud.js');
    const tips = window.__RGLoad('ui/tips.js');
    const damage = window.__RGLoad('ui/damage_numbers.js');
    const levelup = window.__RGLoad('core/levelup_scene.js');

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const viewport = screen.createViewport(canvas);
    const upgradeActive = panelKind === 'upgrade';
    const snapshot = makeSnapshot(80, upgradeActive);

    assets.load();
    const loaded = await waitFor(function () { return assets.isReady(); }, 4000);
    if (!loaded) errors.push('ui atlas 未加载');

    function frameDraw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#07040F';
      ctx.fillRect(0, 0, W, H);
      ctx.setTransform(viewport.scale, 0, 0, viewport.scale, viewport.offsetX, viewport.offsetY);
      drawFakeWorld(ctx, snapshot);
      if (!upgradeActive) damage.render(ctx, viewport, snapshot);
      tips.render(ctx, viewport, snapshot);
      hud.render(ctx, viewport, snapshot);
      if (upgradeActive) levelup.render(ctx, viewport, snapshot);
      requestAnimationFrame(frameDraw);
    }
    frameDraw();
    window.__READY__ = loaded;
  }

  async function runCombat() {
    const stub = createStub(W, H);
    window.__RGLoad('game.js');
    const RG = window.__RG;
    await waitFor(function () { return RG && RG.tick > 0; }, 3000);
    const assets = window.__RGLoad('ui/assets.js');
    await waitFor(function () { return assets.isReady(); }, 4000);
    await sleep(1200);

    if (autoPause) {
      const screen = window.__RGLoad('core/screen.js');
      const viewport = screen.createViewport(stub.canvas);
      const point = toDevice(viewport, 640, 144);
      stub.touch('touchstart', point.x, point.y);
      await sleep(300);
    }
    window.__READY__ = true;
  }

  async function runAssert() {
    const checks = [];
    function check(name, condition, detail) {
      checks.push({ name: name, pass: !!condition, detail: detail === undefined ? null : detail });
    }
    function near(a, b) { return Math.abs(a - b) < 0.001; }

    const screen = window.__RGLoad('core/screen.js');
    const layout = window.__RGLoad('ui/layout.js');
    const hud = window.__RGLoad('ui/hud.js');
    const tips = window.__RGLoad('ui/tips.js');
    const levelup = window.__RGLoad('core/levelup_scene.js');
    const atlas = window.__RGLoad('ui/atlas_ui.js');
    const assets = window.__RGLoad('ui/assets.js');

    // 1) 720×1280 / 1080×2340 逻辑映射
    const v720 = screen.createViewport({ width: 720, height: 1280 });
    check('720×1280：scale=1、offset=0', near(v720.scale, 1) && near(v720.offsetX, 0) && near(v720.offsetY, 0));
    const v1080 = screen.createViewport({ width: 1080, height: 2340 });
    check('1080×2340：scale=1.5', near(v1080.scale, 1.5), v1080.scale);
    check('1080×2340：上下留边各 210', near(v1080.offsetX, 0) && near(v1080.offsetY, 210), [v1080.offsetX, v1080.offsetY]);

    const pauseCenter = { x: 640, y: 144 };
    const pauseDev = toDevice(v1080, pauseCenter.x, pauseCenter.y);
    const back = screen.toLogical(v1080, pauseDev.x, pauseDev.y);
    check('1080×2340：暂停中心反算回逻辑坐标', near(back.x, 640) && near(back.y, 144), back);
    check('1080×2340：暂停按钮设备坐标命中', hud.hitTestPause(back.x, back.y), pauseDev);

    const cardCenters = levelup.cardCenters();
    check('卡片中心与 AD-04 一致', near(cardCenters[0][0], 140) && near(cardCenters[1][0], 360) &&
      near(cardCenters[2][0], 580) && near(cardCenters[0][1], 630), cardCenters);
    for (let i = 0; i < cardCenters.length; i++) {
      check('三选一第 ' + (i + 1) + ' 张中心命中', levelup.hitTest(cardCenters[i][0], cardCenters[i][1], 3) === i);
      const dev = toDevice(v1080, cardCenters[i][0], cardCenters[i][1]);
      const logical = screen.toLogical(v1080, dev.x, dev.y);
      check('1080×2340：第 ' + (i + 1) + ' 张按设备坐标命中',
        levelup.hitTest(logical.x, logical.y, 3) === i);
    }
    check('卡间空隙不命中', levelup.hitTest(250, 630, 3) === -1);
    check('卡片上方不命中', levelup.hitTest(360, 470, 3) === -1);
    check('暂停按钮外不命中', hud.hitTestPause(500, 144) === false);

    // 2) 提示层不挡摇杆/按钮
    check('提示条与摇杆热区无交集', !layout.intersects(tips.rect, layout.HUD.joystick));
    check('提示条与冲刺按钮无交集', !layout.intersects(tips.rect, layout.HUD.dash));
    const gaps = {
      hp: layout.gapBetween(tips.rect, layout.HUD.hp),
      timer: layout.gapBetween(tips.rect, layout.HUD.timer),
      pause: layout.gapBetween(tips.rect, layout.HUD.pause),
      weapon: layout.gapBetween(tips.rect, {
        x: layout.HUD.weapon.x, y: layout.HUD.weapon.y,
        w: 3 * layout.HUD.weapon.slot + 2 * layout.HUD.weapon.gap, h: layout.HUD.weapon.slot
      }),
      xp: layout.gapBetween(tips.rect, layout.HUD.xp)
    };
    let minGap = Infinity;
    for (const key in gaps) minGap = Math.min(minGap, gaps[key]);
    check('提示条与 HUD 数值包围盒间距 ≥12px', minGap >= 12, { gaps: gaps, min: minGap });

    // 3) HUD 不遮核心带 y 427–860
    const coreBand = { x: 0, y: layout.CORE_BAND.top, w: 720, h: layout.CORE_BAND.bottom - layout.CORE_BAND.top };
    const hudRects = {
      hp: layout.HUD.hp,
      timer: layout.HUD.timer,
      pause: layout.HUD.pause,
      weapon: {
        x: layout.HUD.weapon.x, y: layout.HUD.weapon.y,
        w: 3 * layout.HUD.weapon.slot + 2 * layout.HUD.weapon.gap, h: layout.HUD.weapon.slot
      },
      tip: layout.HUD.tip,
      xp: layout.HUD.xp,
      dash: layout.HUD.dash,
      joystick: layout.HUD.joystick
    };
    let inBand = [];
    for (const key in hudRects) {
      if (layout.intersects(hudRects[key], coreBand)) inBand.push(key);
    }
    check('HUD 元素全部避开核心带 y427–860', inBand.length === 0, inBand);
    check('卡片在核心带内但属于暂停态弹层', layout.intersects(layout.cardRect(1), coreBand));

    // 4) 提示条文案与时长
    const gd03 = ['按住屏幕拖动移动', '自动攻击，靠近敌人', '选一个，马上变强'];
    check('教程文案为 GD-03 原文', JSON.stringify(tips.TIPS.map(function (t) { return t.text; })) ===
      JSON.stringify(gd03), tips.TIPS.map(function (t) { return t.text; }));
    for (let i = 0; i < tips.TIPS.length; i++) {
      const tip = tips.TIPS[i];
      const length = Array.from(tip.text).length;
      check('提示 ' + (i + 1) + ' 单条 ≤14 字', length <= 14, tip.text);
      check('提示 ' + (i + 1) + ' 显示 ≤3 秒', tip.end - tip.start <= 3.0001, tip.end - tip.start);
    }
    check('同一时刻只命中一条提示', tips.activeTip(60) === tips.TIPS[0] && tips.activeTip(0) === null);

    // 4.1) 首局标记：三条播完（11.5s）才落标，秒退不落标
    const tutorialModule = window.__RGLoad('systems/tutorial.js');
    const fakeStorage = {
      data: {},
      getStorage: function (key) { return this.data[key]; },
      setStorage: function (key, value) { this.data[key] = value; }
    };
    const firstTutorial = tutorialModule.createTutorial({ storage: fakeStorage });
    check('首局教程 begin()=true', firstTutorial.begin() === true);
    check('begin() 不落标', fakeStorage.getStorage(tutorialModule.STORAGE_KEY) === undefined);
    check('11.5s 前不落标',
      firstTutorial.update(tutorialModule.DONE_TICK - 1) === false &&
      fakeStorage.getStorage(tutorialModule.STORAGE_KEY) === undefined);
    check('11.5s 落标',
      firstTutorial.update(tutorialModule.DONE_TICK) === true &&
      fakeStorage.getStorage(tutorialModule.STORAGE_KEY) === 1);
    const secondTutorial = tutorialModule.createTutorial({ storage: fakeStorage });
    check('第二局教程 begin()=false', secondTutorial.begin() === false);
    check('落标时点与最后一条提示结束一致',
      tutorialModule.SHOW_SECONDS === tips.TIPS[tips.TIPS.length - 1].end,
      tutorialModule.SHOW_SECONDS);

    // 5) 卡框三态齐全
    for (let i = 0; i < 3; i++) {
      const rarity = ['common', 'rare', 'epic'][i];
      check('卡框 ' + rarity + ' 帧存在', !!atlas.FRAMES['ui_card_' + rarity]);
    }

    // 6) 真机侧启动与探针
    const stub = createStub(720, 1280);
    window.__RGLoad('game.js');
    const RG = window.__RG;
    await waitFor(function () { return RG && RG.tick > 0; }, 3000);
    const loaded = await waitFor(function () { return assets.isReady(); }, 4000);
    check('UI 图集在启动后加载成功', loaded);
    await sleep(700);

    const before = {
      tick: RG.tick,
      paused: RG.paused,
      hp: RG.player.hp,
      maxHp: RG.player.maxHp,
      weapon: RG.weapon.id,
      exp: RG.upgrade.exp,
      expToNext: RG.upgrade.expToNext,
      tutorial: RG.tutorial.show,
      firstRun: RG.tutorial.firstRun
    };
    check('战斗启动后 tick 推进', before.tick > 0, before.tick);
    check('全新安装首局显示教程', before.tutorial === true && before.firstRun === true, before);
    check('HUD 数据齐备（HP/武器/经验）', before.hp > 0 && before.weapon === 'pulse' && before.expToNext > 0, before);
    check('探针提供摇杆绘制坐标', 'originX' in RG.input && 'knobX' in RG.input);
    check('探针提供卡牌层数快照', RG.upgrade.levels && typeof RG.upgrade.levels === 'object');
    check('探针提供伤害数字 life', RG.entities.damageNumbers.length === 0 ||
      ('life' in RG.entities.damageNumbers[0] && 'lifeMax' in RG.entities.damageNumbers[0]));

    const viewport = screen.createViewport(stub.canvas);
    const pause = toDevice(viewport, 640, 144);
    stub.touch('touchstart', pause.x, pause.y);
    await sleep(120);
    const pausedProbe = { paused: RG.paused, tick: RG.tick };
    check('点击暂停：RG.paused=true', RG.paused === true, pausedProbe);
    check('点击暂停：probe 记录 pause', RG.lastEvents.some(function (e) { return e.event === 'pause'; }));
    const frozen = RG.tick;
    await sleep(320);
    check('暂停期间 tick 冻结', RG.tick === frozen, { frozen: frozen, now: RG.tick });

    const tipPoint = toDevice(viewport, 360, 336);
    stub.touch('touchstart', tipPoint.x, tipPoint.y);
    await sleep(60);
    check('提示条不拦截触摸：不触发暂停', RG.paused === true);
    check('暂停期间提示区触摸不创建摇杆', RG.input.joystickActive === false);

    stub.touch('touchstart', pause.x, pause.y);
    await sleep(120);
    check('再次点击暂停：恢复 RG.paused=false', RG.paused === false);
    const resumeTick = RG.tick;
    await sleep(360);
    check('恢复后 tick 继续推进', RG.tick > resumeTick, { from: resumeTick, to: RG.tick });

    stub.touch('touchstart', tipPoint.x, tipPoint.y);
    await sleep(60);
    check('提示层无命中：触摸落到摇杆输入', RG.input.joystickActive === true && RG.paused === false);
    stub.touch('touchend', tipPoint.x, tipPoint.y);
    await sleep(60);
    check('摇杆抬起后归位', RG.input.joystickActive === false);

    await sleep(200);
    check('console / onerror 无异常', errors.length === 0, errors.slice(0, 5));

    const after = {
      tick: RG.tick,
      paused: RG.paused,
      hp: RG.player.hp,
      exp: RG.upgrade.exp,
      kills: RG.combat.kills,
      joystickActive: RG.input.joystickActive
    };
    const failed = checks.filter(function (c) { return !c.pass; });
    writeResults({
      mode: 'assert',
      size: [W, H],
      pass: failed.length === 0,
      total: checks.length,
      failed: failed.length,
      checks: checks,
      probes: { before: before, paused: pausedProbe, after: after },
      errors: errors
    });
  }

  async function main() {
    if (mode === 'panel') return runPanel();
    if (mode === 'assert') return runAssert();
    return runCombat();
  }

  main().catch(function (error) {
    errors.push('harness: ' + (error && error.stack || error));
    if (mode === 'assert') {
      writeResults({ mode: 'assert', pass: false, checks: [], errors: errors });
    }
  });
})();
