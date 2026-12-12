#!/usr/bin/env node
// builds kicktweaks.user.js by plain concatenation: header, then core, modules and start inside one function.
// no dependencies. `node build.js --check` fails if the committed kicktweaks.user.js is not what the sources build.
// `node build.js --test` also writes tests/.build/kicktweaks.test.user.js: the core with the test modules
// (tests/core/module.js) in place of the real ones, so the core checks don't change when a tweak is added.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'kicktweaks.user.js');
const TEST_OUT = path.join(ROOT, 'tests', '.build', 'kicktweaks.test.user.js');
// order of the settings panel
const MODULES = ['player', 'sidebar'];

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n').trimEnd();
const indent = (text) => text.replace(/^(?=.)/gm, '  ');
const build = (modules = MODULES.map((m) => `src/modules/${m}.js`)) => {
  const files = ['src/core.js', ...modules, 'src/main.js'];
  const parts = files.map(read).map(indent);
  return `${read('src/header.js')}\n\n// built from src/ by build.js, edit the sources there\n\n(() => {\n  'use strict';\n\n${parts.join('\n\n')}\n})();\n`;
};
const built = build();

if (process.argv.includes('--check')) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current !== built) {
    console.error('kicktweaks.user.js is out of date: run `node build.js` and commit the result');
    process.exit(1);
  }
  console.log('kicktweaks.user.js is up to date');
} else {
  fs.writeFileSync(OUT, built);
  console.log(`wrote ${path.basename(OUT)} (${built.split('\n').length} lines)`);
  if (process.argv.includes('--test')) {
    fs.mkdirSync(path.dirname(TEST_OUT), { recursive: true });
    fs.writeFileSync(TEST_OUT, build(['tests/core/module.js']));
    console.log(`wrote ${path.relative(ROOT, TEST_OUT)}`);
  }
}
