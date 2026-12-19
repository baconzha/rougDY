// 方案 A · 三分钟割草 —— 工程入口（最小可运行骨架）
// 目标：验证模拟器能跑起来 + 固定步长主循环 + 可观测状态探针

const sysInfo = tt.getSystemInfoSync();
const canvas = tt.createCanvas();
const ctx = canvas.getContext('2d');

// 逻辑分辨率，所有玩法坐标都基于这个尺寸
const DESIGN_WIDTH = 720;
const DESIGN_HEIGHT = 1280;

const scale = Math.min(canvas.width / DESIGN_WIDTH, canvas.height / DESIGN_HEIGHT);
const offsetX = (canvas.width - DESIGN_WIDTH * scale) / 2;
const offsetY = (canvas.height - DESIGN_HEIGHT * scale) / 2;

// 只读状态快照：给自动化验证和调试用，不暴露可写方法
const RG = globalThis.__RG = {
  version: '0.1.0',
  scene: 'boot',
  tick: 0,
  fps: 0,
  run: null,
  lastEvents: [],
  ads: { placement: null, lastResult: null },
  save: null
};

function mark(event, data) {
  RG.lastEvents.push(data ? { event, data } : { event });
  if (RG.lastEvents.length > 50) RG.lastEvents.shift();
}

// 固定步长主循环：逻辑 60Hz，渲染跟随屏幕
const STEP = 1 / 60;
let accumulator = 0;
let lastTime = 0;
let paused = false;
let fpsCounter = 0;
let fpsTimer = 0;

function update(dt) {
  RG.tick++;
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#05030F';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

  // 网格背景
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.12)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= DESIGN_WIDTH; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, DESIGN_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= DESIGN_HEIGHT; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(DESIGN_WIDTH, y);
    ctx.stroke();
  }

  // 中心呼吸方块：用 tick 驱动，截图能看到它在动就说明主循环在跑
  const phase = (RG.tick % 120) / 120;
  const size = 80 + Math.sin(phase * Math.PI * 2) * 30;
  ctx.fillStyle = '#00E5FF';
  ctx.fillRect(DESIGN_WIDTH / 2 - size / 2, DESIGN_HEIGHT / 2 - size / 2, size, size);

  ctx.fillStyle = '#FF3D9A';
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ROGUELIKE', DESIGN_WIDTH / 2, 300);

  ctx.fillStyle = '#E8F6FF';
  ctx.font = '32px sans-serif';
  ctx.fillText('BOOT OK', DESIGN_WIDTH / 2, 360);
  ctx.fillText('tick ' + RG.tick, DESIGN_WIDTH / 2, 420);
  ctx.fillText('fps ' + RG.fps, DESIGN_WIDTH / 2, 470);
  ctx.fillText('scene ' + RG.scene, DESIGN_WIDTH / 2, 520);

  ctx.font = '28px sans-serif';
  ctx.fillStyle = 'rgba(232, 246, 255, 0.6)';
  ctx.fillText('touch ' + (RG.run ? RG.run.touches : 0), DESIGN_WIDTH / 2, DESIGN_HEIGHT - 160);
  ctx.textAlign = 'left';
}

function frame(now) {
  if (!lastTime) lastTime = now;
  const dt = Math.min((now - lastTime) / 1000, 0.25);
  lastTime = now;

  if (!paused) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      update(STEP);
      accumulator -= STEP;
      steps++;
    }
    if (accumulator > STEP) accumulator = 0;

    fpsCounter++;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      RG.fps = Math.round(fpsCounter / fpsTimer);
      fpsCounter = 0;
      fpsTimer = 0;
    }
  }

  render();
  requestAnimationFrame(frame);
}

tt.onTouchStart(function (event) {
  if (!RG.run) RG.run = { touches: 0 };
  RG.run.touches++;
  mark('touch_start', { x: Math.round(event.touches[0].clientX) });
});

tt.onShow(function () {
  paused = false;
  lastTime = 0;
  mark('app_show');
});

tt.onHide(function () {
  paused = true;
  mark('app_hide');
});

RG.scene = 'menu';
mark('boot', { screen: [sysInfo.windowWidth, sysInfo.windowHeight], canvas: [canvas.width, canvas.height] });
requestAnimationFrame(frame);
