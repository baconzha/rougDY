'use strict';

// 聚合运行器：逐个场景起独立进程（__RG 是 configurable:false 的全局，不能同进程复用）
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

const scenarios = ['boot', 'autotarget', 'cadence', 'damage', 'whitebox', 'chase', 'contact', 'corpse', 'killtime', 'sweep', 'soak', 'lifecycle', 'controls', 'death'];
const results = [];

scenarios.forEach(function (name) {
  const started = Date.now();
  const out = execFileSync(process.execPath, [path.join(__dirname, 'run-one.js'), name], {
    encoding: 'utf8',
    timeout: 120000
  });
  const match = out.match(/###RESULT###([\s\S]*?)###END###/);
  if (!match) {
    results.push({ scenario: name, checks: [], obs: {}, error: 'no result marker: ' + out.slice(0, 400) });
    return;
  }
  const parsed = JSON.parse(match[1]);
  parsed.wallMs = Date.now() - started;
  results.push(parsed);
});

const summary = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  results: results
};

fs.writeFileSync(path.join(__dirname, '..', 'evidence.json'), JSON.stringify(summary, null, 2) + '\n');

let total = 0;
let failed = 0;
results.forEach(function (r) {
  const checks = r.checks || [];
  const bad = checks.filter(function (c) { return !c.pass; });
  total += checks.length;
  failed += bad.length;
  console.log(
    '[' + (bad.length === 0 && !r.error ? 'PASS' : 'FAIL') + '] ' +
    r.scenario + '  ' + (checks.length - bad.length) + '/' + checks.length +
    (r.error ? '  ERROR: ' + String(r.error).split('\n')[0] : '')
  );
  bad.forEach(function (c) {
    console.log('    x ' + c.id + ' ' + c.desc + ' | 期望 ' + c.expected + ' | 实测 ' + c.actual);
  });
  if (r.obs && Object.keys(r.obs).length) {
    console.log('    obs ' + JSON.stringify(r.obs));
  }
});
console.log('\n合计 ' + (total - failed) + '/' + total + ' 通过');
