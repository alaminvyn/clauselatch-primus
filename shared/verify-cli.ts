import { readFileSync, statSync } from 'node:fs';
import { verifyReceipt } from './workspace.ts';
import { archive } from './archive.ts';
import { MAX_RECEIPT_BYTES } from './verification.ts';

const file = process.argv[2];
try {
  if (file) {
    if (statSync(file).size > MAX_RECEIPT_BYTES) throw Error('Evidence package exceeds 80 KB.');
    const receipt = verifyReceipt(readFileSync(file, 'utf8'));
    console.log(JSON.stringify({ verified: true, releases: receipt.releases, decision: receipt.decision, policy: receipt.policy }, null, 2));
  } else {
    console.log(JSON.stringify(Object.values(archive).map(item => ({
      id: item.release.id, digest: item.release.digest, captured: item.release.captured,
    })), null, 2));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Evidence verification failed.');
  process.exitCode = 1;
}
