'use strict';

const { execFileSync } = require('node:child_process');
const { copyFileSync } = require('node:fs');
const { dirname, join } = require('node:path');

const sdkRoot = dirname(require.resolve('@primuslabs/zktls-core-sdk/package.json'));
const addon = join(sdkRoot, 'build', 'Release');
execFileSync(process.execPath, [require.resolve('node-gyp/bin/node-gyp.js'), 'rebuild'], { cwd: sdkRoot, stdio: 'inherit' });
if (process.platform === 'linux') copyFileSync(join(sdkRoot, 'native', 'libprimus-zk.so'), join(addon, 'libprimus-zk.so'));
require(join(addon, 'primus-zktls-native.node'));
