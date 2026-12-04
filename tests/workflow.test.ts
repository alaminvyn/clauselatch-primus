import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Wallet, utils } from 'ethers';
import { archive } from '../shared/archive.ts';
import { compare, instant, verifyProof } from '../shared/verification.ts';
import {
  applyRelease, approvalStatus, approve, editTasks, makeReceipt, newWorkspace,
  readiness, recordReview, verifyReceipt,
} from '../shared/workspace.ts';

const earlier = archive['011331-2026'];
const amended = archive['017981-2026'];
const essex = archive['071377-2025'];
const ended = archive['014615-2026'];
const manchesterOriginal = archive['009845-2026'];
const manchesterAmended = archive['014535-2026'];

function prepared(id: string) {
  const ws = newWorkspace(id);
  return editTasks(ws, ws.tasks.map(task => ({ ...task, done: true })));
}

test('genuine archive and hosted proof yield their expected signed outcomes', () => {
  assert.equal(Object.keys(archive).length, 6);
  assert.equal(manchesterOriginal.release.captured, '2026-12-04T04:37:09.025Z');
  assert.equal(manchesterAmended.release.captured, '2026-12-04T03:59:42.269Z');
  const manchester = compare(manchesterOriginal.release, manchesterAmended.release);
  assert.deepEqual(manchester.impacts.map(x => [x.code, x.seconds]), [['deadline-extended', 1810800]]);
  assert.equal(manchester.rows.find(row => row.key === 'amount')?.after, '750000');
  const ws = applyRelease(newWorkspace(manchesterOriginal.release.id), manchesterOriginal.release, manchesterAmended.release);
  const receipt = verifyReceipt(JSON.stringify(makeReceipt(manchesterOriginal, manchesterAmended, ws)));
  assert.deepEqual(receipt.comparison, manchester);
  const delta = compare(earlier.release, amended.release);
  assert.equal(delta.state, 'material');
  assert.deepEqual(delta.impacts.map(x => [x.code, x.seconds]), [['deadline-extended', 259200]]);
  assert.equal(delta.rows.find(row => row.key === 'amount')?.state, 'unchanged');
  assert.equal(instant('2026-04-01T11:00:00+01:00'), instant('2026-04-01T10:00:00Z'));
});

test('genuine termination binds to one lot and treats unsigned fields as unknown', () => {
  const delta = compare(essex.release, ended.release);
  assert.deepEqual(delta.impacts.map(x => [x.code, x.lot]), [['status-changed', undefined], ['lot-cancelled', '1']]);
  assert.deepEqual(delta.unknownCritical, ['deadline', 'amount', 'currency']);
  const next = applyRelease(prepared(essex.release.id), essex.release, ended.release);
  assert.equal(readiness(next, ended.release, essex.release), 'stopped');
  assert.throws(() => approve(next, ended.release, essex.release));
});

test('rejects signed data, source, path and signature tampering', () => {
  for (const [field, value] of [
    ['deadline', '2030-03-06T15:00:00Z'], ['amount', '2000000'],
    ['ocid', 'ocds-h6vhtk-000001'], ['releaseId', '011331-2026'],
  ]) {
    const proof = structuredClone(amended.proof);
    proof.data = JSON.stringify({ ...JSON.parse(proof.data), [field]: value });
    assert.throws(() => verifyProof(proof));
  }
  const url = structuredClone(amended.proof);
  url.request.url = 'https://www.find-tender.service.gov.uk.evil.invalid/api/1.0/ocdsReleasePackages/017981-2026';
  assert.throws(() => verifyProof(url), /request/);
  const path = structuredClone(amended.proof);
  path.reponseResolve[0].parsePath = '$.releases[1].ocid';
  assert.throws(() => verifyProof(path), /paths/);
  const fake = structuredClone(amended.proof);
  fake.signatures[0] = '0x' + '00'.repeat(65);
  assert.throws(() => verifyProof(fake));
  const substitute = Wallet.createRandom();
  fake.signatures[0] = utils.joinSignature(substitute._signingKey().signDigest(amended.release.digest));
  assert.equal(utils.recoverAddress(amended.release.digest, fake.signatures[0]), substitute.address);
  assert.throws(() => verifyProof(fake), /trusted Primus signer/);
});

test('material update invalidates prior approval and requires explicit reapproval', () => {
  const old = approve(prepared(earlier.release.id), earlier.release);
  assert.equal(approvalStatus(old, earlier.release), 'approved');
  const next = applyRelease(old, earlier.release, amended.release);
  assert.equal(approvalStatus(next, amended.release, earlier.release), 'invalidated');
  assert.equal(readiness(next, amended.release, earlier.release), 'review-required');
  assert.throws(() => approve(next, amended.release, earlier.release));
  const reviewed = recordReview(next, earlier.release, amended.release);
  const approved = approve(reviewed, amended.release, earlier.release);
  assert.equal(approvalStatus(approved, amended.release, earlier.release), 'approved');
  assert.notEqual(approved.approval?.evidence, old.approval?.evidence);
  const edited = editTasks(approved, approved.tasks.map(task => ({ ...task, done: false })));
  const undone = editTasks(edited, approved.tasks);
  assert.equal(approvalStatus(undone, amended.release, earlier.release), 'suspended');
  assert.equal(approvalStatus(approve(undone, amended.release, earlier.release), amended.release, earlier.release), 'approved');
});

test('rejects duplicate, cross-process and reversed amendments', () => {
  assert.throws(() => compare(earlier.release, earlier.release), /Duplicate/);
  assert.throws(() => compare(amended.release, earlier.release), /reversed/);
  assert.throws(() => compare(earlier.release, ended.release), /different procurements/);
  const next = applyRelease(prepared(earlier.release.id), earlier.release, amended.release);
  assert.throws(() => applyRelease(next, earlier.release, amended.release), /stale/);
});

test('portable package replay identifies edited derived outputs and decisions', () => {
  const historical = approve(prepared(earlier.release.id), earlier.release);
  const next = applyRelease(historical, earlier.release, amended.release);
  assert.equal(verifyReceipt(JSON.stringify(makeReceipt(earlier, amended, next))).decision.approval, 'invalidated');
  const reviewed = recordReview(next, earlier.release, amended.release);
  const approved = approve(reviewed, amended.release, earlier.release);
  const receipt = makeReceipt(earlier, amended, approved);
  assert.equal(verifyReceipt(JSON.stringify(receipt)).decision.approval, 'approved');
  assert.throws(() => verifyReceipt(JSON.stringify({ ...receipt, decision: { ...receipt.decision, approval: 'suspended' } })), /derived results/);
  assert.throws(() => verifyReceipt(JSON.stringify({ ...receipt, comparison: { ...receipt.comparison, impacts: [] } })), /derived results/);
  assert.throws(() => verifyReceipt('x'.repeat(80_001)), /80 KB/);
  assert.throws(() => verifyReceipt('{}'));
});

test('synthetic policy views exercise non-material, currency and procurement-wide rules', () => {
  const fictional = { ...amended.release, values: { ...earlier.release.values } };
  const comparison = compare(earlier.release, fictional);
  assert.equal(comparison.state, 'non-material');
  const old = approve(prepared(earlier.release.id), earlier.release);
  const next = applyRelease(old, earlier.release, fictional);
  assert.equal(approvalStatus(next, fictional, earlier.release), 'suspended');
  const newField = compare({ ...earlier.release, values: { ...earlier.release.values, amount: null } }, fictional);
  assert.equal(newField.rows.find(row => row.key === 'amount')?.state, 'introduced');
  assert.equal(newField.impacts[0]?.code, 'amount-introduced');
  const currency = compare(earlier.release, { ...fictional, values: { ...fictional.values, amount: '3', currency: 'EUR' } });
  assert.deepEqual(currency.impacts.map(x => x.code), ['currency-changed']);
  const changed = compare(earlier.release, { ...fictional, values: { ...fictional.values, amount: '3' } });
  assert.deepEqual(changed.impacts.map(x => x.code), ['value-changed']);
  const whole = compare(earlier.release, { ...fictional, values: { ...fictional.values, status: 'cancelled' } });
  assert.deepEqual(whole.impacts.map(x => x.code), ['procurement-cancelled']);
});
