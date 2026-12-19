'use strict';

// 单场景运行器：node run-one.js <scenario>
const { run } = require('./scenarios');
const { emit } = require('./env');

const name = process.argv[2];
try {
  const result = run(name);
  emit(result);
} catch (error) {
  emit({ scenario: name, error: error && error.stack ? error.stack : String(error), checks: [], obs: {} });
  process.exitCode = 1;
}
