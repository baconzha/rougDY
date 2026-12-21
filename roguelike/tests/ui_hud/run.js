'use strict';

// 无头验收执行器：真 Chrome + 真实 Canvas 渲染，输出断言结果与两种分辨率截图
// 用法：node tests/ui_hud/run.js [--out <evidence dir>]

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const bundle = require('./build_bundle');

const CHROME = process.env.CHROME || '/opt/google/chrome/chrome';
const ROOT = bundle.ROOT;
const OUT = path.resolve(
  process.argv.indexOf('--out') >= 0 ? process.argv[process.argv.indexOf('--out') + 1] :
    path.join(ROOT, '..', 'ui-hud-evidence')
);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-ui-hud-'));

const harnessSource = fs.readFileSync(path.join(__dirname, 'harness.js'), 'utf8');
const html = [
  '<!doctype html><html><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<base href="file://' + ROOT + '/">',
  '<style>html,body{margin:0;padding:0;background:#07040F;overflow:hidden}canvas{display:block}</style>',
  '</head><body>',
  '<script>' + bundle.build() + '</script>',
  '<script>' + harnessSource + '</script>',
  '</body></html>'
].join('\n');

const harnessPath = path.join(TMP, 'harness.html');
fs.writeFileSync(harnessPath, html);
const harnessUrl = 'file://' + harnessPath;

function runChrome(args, timeout) {
  return execFileSync(CHROME, args, {
    encoding: 'utf8',
    timeout: timeout || 90000,
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 32 * 1024 * 1024
  });
}

function baseArgs(width, height, budget) {
  return [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--user-data-dir=' + path.join(TMP, 'profile'),
    '--window-size=' + width + ',' + height,
    '--virtual-time-budget=' + budget
  ];
}

function takeScreenshot(name, width, height, query, budget) {
  const file = path.join(OUT, name);
  runChrome(baseArgs(width, height, budget).concat([
    '--screenshot=' + file,
    harnessUrl + '?' + query
  ]));
  if (!fs.existsSync(file)) throw new Error('截图失败：' + file);
  return file;
}

function runAssertions() {
  const dom = runChrome(baseArgs(720, 1280, 14000).concat([
    '--dump-dom',
    harnessUrl + '?mode=assert&w=720&h=1280'
  ]));
  const match = dom.match(/RG_RESULTS_BEGIN([\s\S]*?)RG_RESULTS_END/);
  if (!match) throw new Error('断言页面未输出结果，DOM 片段：' + dom.slice(0, 500));
  return JSON.parse(match[1]);
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });

  const result = runAssertions();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(result, null, 2));

  const shots = [
    ['hud-720x1280.png', 720, 1280, 'mode=combat&w=720&h=1280', 5000],
    ['hud-1080x2340.png', 1080, 2340, 'mode=combat&w=1080&h=2340', 5000],
    ['hud-paused-720x1280.png', 720, 1280, 'mode=combat&w=720&h=1280&pause=1', 6000],
    ['panel-hud-720x1280.png', 720, 1280, 'mode=panel&w=720&h=1280&panel=hud', 3000],
    ['panel-upgrade-720x1280.png', 720, 1280, 'mode=panel&w=720&h=1280&panel=upgrade', 3000],
    ['panel-hud-1080x2340.png', 1080, 2340, 'mode=panel&w=1080&h=2340&panel=hud', 3000],
    ['panel-upgrade-1080x2340.png', 1080, 2340, 'mode=panel&w=1080&h=2340&panel=upgrade', 3000]
  ];
  const files = [];
  for (let i = 0; i < shots.length; i++) {
    files.push(takeScreenshot(shots[i][0], shots[i][1], shots[i][2], shots[i][3], shots[i][4]));
  }

  console.log(JSON.stringify({
    pass: result.pass,
    total: result.total,
    failed: result.failed,
    failedChecks: (result.checks || []).filter(function (c) { return !c.pass; }),
    probes: result.probes,
    errors: result.errors,
    evidence: files
  }, null, 2));
  if (!result.pass) process.exitCode = 1;
}

main();
