'use strict';

// 无构建链工程的测试打包器：把 game.js 依赖的 CommonJS 模块压成一个浏览器可执行的 bundle
// 只用于无头验收，不参与小游戏运行时；不解析非相对 require

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');

function resolveId(fromId, request) {
  if (request.charAt(0) !== '.') {
    throw new Error('不支持非相对 require: ' + request + ' (from ' + fromId + ')');
  }
  const base = path.resolve(path.dirname(path.join(ROOT, fromId)), request);
  const candidates = [base, base + '.js', path.join(base, 'index.js')];
  for (let i = 0; i < candidates.length; i++) {
    if (fs.existsSync(candidates[i]) && fs.statSync(candidates[i]).isFile()) {
      return path.relative(ROOT, candidates[i]).split(path.sep).join('/');
    }
  }
  throw new Error('模块不存在: ' + request + ' (from ' + fromId + ')');
}

function collect(id, modules) {
  if (modules[id]) return;
  const source = fs.readFileSync(path.join(ROOT, id), 'utf8');
  const deps = {};
  // 注释里也会出现 require 示例（如 data/upgrades.js），扫描前先去注释
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  const re = /require\(\s*(['"])([^'"]+)\1\s*\)/g;
  let match = re.exec(code);
  while (match) {
    deps[match[2]] = resolveId(id, match[2]);
    match = re.exec(source);
  }
  modules[id] = { source: source, deps: deps };
  for (const request in deps) collect(deps[request], modules);
}

function build() {
  const modules = {};
  collect('game.js', modules);
  const chunks = [];
  chunks.push('(function (global) {');
  chunks.push('var defs = {};');
  chunks.push('var maps = {};');
  chunks.push('var cache = {};');
  for (const id in modules) {
    chunks.push('maps[' + JSON.stringify(id) + '] = ' + JSON.stringify(modules[id].deps) + ';');
    chunks.push('defs[' + JSON.stringify(id) + '] = function (module, exports, require) {');
    chunks.push(modules[id].source);
    chunks.push('\n};');
  }
  chunks.push('function load(id) {');
  chunks.push('  if (cache[id]) return cache[id].exports;');
  chunks.push('  var module = { exports: {} };');
  chunks.push('  cache[id] = module;');
  chunks.push('  var map = maps[id];');
  chunks.push('  defs[id](module, module.exports, function (request) {');
  chunks.push('    if (!map || !map[request]) throw new Error("bundle: 未解析模块 " + request + " (from " + id + ")");');
  chunks.push('    return load(map[request]);');
  chunks.push('  });');
  chunks.push('  return module.exports;');
  chunks.push('}');
  chunks.push('global.__RGLoad = load;');
  chunks.push('global.__RG_MODULES__ = Object.keys(defs);');
  chunks.push('})(window);');
  return chunks.join('\n');
}

module.exports = {
  build: build,
  ROOT: ROOT
};
