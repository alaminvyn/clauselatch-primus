import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { profile, releaseUrl } from '../shared/catalog.ts';
import { rules, verifyProof } from '../shared/verification.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);

async function capture() {
  const [id, option] = process.argv.slice(2);
  if (!id || (option && option !== '--dry-run')) throw Error('Supply one supported release ID and optional --dry-run.');
  profile(id);
  if (existsSync(join(root, 'evidence', id + '.primus.json'))) throw Error('This release already has a published proof.');
  if (option === '--dry-run') {
    console.log(JSON.stringify({ id, source: releaseUrl(id), fields: rules(id).length }));
    return;
  }
  const { PRIMUS_APP_ID: appId, PRIMUS_APP_SECRET: secret } = process.env;
  if (!appId || !secret || !/^0x[\da-f]{40}$/i.test(appId) || !/^0x[\da-f]{64}$/i.test(secret)) {
    throw Error('Load the dedicated Primus credential through the server environment.');
  }
  const cap = Number(process.env.CLAUSELATCH_ATTEMPT_CAP ?? '3');
  if (!Number.isInteger(cap) || cap < 1 || cap > 8) throw Error('The operator attempt cap must be 1 through 8.');
  const directory = join(root, '.private', 'operator');
  mkdirSync(directory, { mode: 0o700, recursive: true });
  const output = join(directory, id + '.primus.json');
  if (existsSync(output)) throw Error('A local proof for this release already exists.');
  process.umask(0o077);
  const ledger = new DatabaseSync(join(directory, 'attempts.sqlite'), { timeout: 2000 });
  try {
    ledger.exec('CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY, release TEXT NOT NULL, started INTEGER NOT NULL, finished INTEGER)');
    ledger.exec('BEGIN IMMEDIATE');
    const now = Date.now();
    const total = Number(ledger.prepare('SELECT COUNT(*) AS total FROM attempts').get()?.total);
    const inFlight = ledger.prepare('SELECT id FROM attempts WHERE finished IS NULL AND started > ?').get(now - 125_000);
    if (!Number.isSafeInteger(total) || total >= cap || inFlight) {
      ledger.exec('ROLLBACK');
      throw Error('Operator quota or concurrency limit reached.');
    }
    const row = ledger.prepare('INSERT INTO attempts (release, started) VALUES (?, ?)').run(id, now);
    ledger.exec('COMMIT');
    try {
      const sdkEntry = require.resolve('@primuslabs/zktls-core-sdk');
      const { getAppQuote } = require(join(dirname(sdkEntry), 'api'));
      const quota = await getAppQuote({ appId });
      if (quota.rc !== 0 || !/^\d{1,9}$/.test(String(quota.result?.remainingQuota)) || Number(quota.result.remainingQuota) < 1) {
        throw Error('Primus did not confirm available quota.');
      }
      require('tslib');
      const { PrimusCoreTLS } = require('@primuslabs/zktls-core-sdk');
      const sdk = new PrimusCoreTLS();
      const init = await sdk.init(appId, secret, { backend: 'native' });
      if (init !== true && !(typeof init === 'string' && JSON.parse(init).retcode === '0')) throw Error('Native initialization failed.');
      const params = sdk.generateRequestParams(
        { url: releaseUrl(id), method: 'GET', header: { Accept: 'application/json' }, body: '' },
        rules(id).map(rule => ({ ...rule, parseType: 'json' })),
        { attMode: { algorithmType: 'mpctls', resultType: 'plain' } },
      );
      const proof = await sdk.startAttestation(params, { timeout: 90_000 });
      if (!sdk.verifyAttestation(proof)) throw Error('Official SDK verification failed.');
      const { release } = verifyProof(proof, id);
      const content = JSON.stringify(proof, null, 2) + '\n';
      if ([appId, secret, secret.slice(2)].some(value => content.toLowerCase().includes(value.toLowerCase()))) {
        throw Error('Credential material appeared in the proof.');
      }
      writeFileSync(output, content, { mode: 0o600, flag: 'wx' });
      console.log(JSON.stringify({ release: release.id, captured: release.captured, saved: basename(output) }));
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (typeof code === 'string' && /^-?\d{1,12}(:\d{1,6})?$/.test(code)) throw Error('Primus capture error ' + code);
      throw Error('Capture failed. The reserved attempt remains recorded.');
    } finally {
      ledger.prepare('UPDATE attempts SET finished = ? WHERE id = ?').run(Date.now(), row.lastInsertRowid);
    }
  } finally { ledger.close(); }
}

const timer = setTimeout(() => { console.error('Operator capture timed out.'); process.exit(1); }, 110_000);
capture().then(() => { clearTimeout(timer); process.exit(0); }).catch(error => {
  clearTimeout(timer);
  console.error(error instanceof Error ? error.message : 'Operator capture failed.');
  process.exit(1);
});
