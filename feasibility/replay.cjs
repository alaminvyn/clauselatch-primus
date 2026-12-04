'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Wallet, utils } = require('ethers');
const { releaseSpec } = require('./schema.cjs');

const signer = '0x5Ed3176045F68617B0958a61ac1868875C98C14d';
const signerUrl = 'https://primuslabs.xyz';
const policyVersion = 'feasibility-1';

function exactKeys(value, keys) {
  assert(value && typeof value === 'object' && !Array.isArray(value), 'Expected an object');
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), 'Unexpected fields');
}

function signedDigest(proof) {
  const request = proof.request;
  const requestHash = utils.solidityKeccak256(
    ['string', 'string', 'string', 'string'],
    [request.url, request.header, request.method, request.body],
  );
  const fields = proof.reponseResolve.flatMap(({ keyName, parseType, parsePath }) => [keyName, parseType, parsePath]);
  const fieldsHash = utils.solidityKeccak256(fields.map(() => 'string'), fields);
  return utils.solidityKeccak256(
    ['address', 'bytes32', 'bytes32', 'string', 'string', 'uint64', 'string'],
    [proof.recipient, requestHash, fieldsHash, proof.data, proof.attConditions, proof.timestamp, proof.additionParams],
  );
}

function instant(value) {
  const format = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
  assert.match(value, format, 'Timestamp must include a UTC offset');
  const ms = Date.parse(value);
  assert(Number.isFinite(ms), 'Invalid timestamp');
  const day = value.slice(0, 10);
  assert.equal(new Date(day + 'T00:00:00Z').toISOString().slice(0, 10), day, 'Invalid calendar date');
  return new Date(ms).toISOString();
}

function decimal(value) {
  assert.match(value, /^(?:0|[1-9]\d{0,24})(?:\.\d{1,8})?$/, 'Invalid decimal amount');
  const [whole, fraction = ''] = value.split('.');
  const significant = fraction.replace(/0+$/, '');
  return significant ? whole + '.' + significant : whole;
}

function verify(proof, expectedId) {
  const spec = releaseSpec(expectedId);
  exactKeys(proof, [
    'recipient', 'request', 'reponseResolve', 'data', 'attConditions',
    'timestamp', 'additionParams', 'attestors', 'signatures',
  ]);
  assert.equal(proof.recipient, '0x' + '0'.repeat(40));
  assert.equal(proof.additionParams, '{"algorithmType":"mpctls"}');
  assert.deepEqual(proof.request, { url: spec.url, header: '', method: 'GET', body: '' }, 'Unexpected source');
  assert.deepEqual(proof.reponseResolve, spec.rules.map(rule => ({ ...rule, parseType: '' })), 'Unexpected extraction paths');
  assert(typeof proof.attConditions === 'string' && proof.attConditions.length < 12_000);
  assert.deepEqual(JSON.parse(proof.attConditions), spec.rules.map(rule => ({
    op: 'REVEAL_STRING', field: rule.parsePath, reveal_id: rule.keyName,
  })), 'Unexpected signed extraction conditions');
  assert(Number.isSafeInteger(proof.timestamp) && proof.timestamp > 1e12 && proof.timestamp <= Date.now() + 5000);
  assert(typeof proof.data === 'string' && proof.data.length < 8_000);
  assert(Array.isArray(proof.attestors) && proof.attestors.length === 1);
  exactKeys(proof.attestors[0], ['attestorAddr', 'url']);
  assert.equal(proof.attestors[0].url, signerUrl);
  assert.equal(utils.getAddress(proof.attestors[0].attestorAddr.toLowerCase()), signer, 'Untrusted attestor metadata');
  assert(Array.isArray(proof.signatures) && proof.signatures.length === 1);
  assert.match(proof.signatures[0], /^0x[0-9a-fA-F]{130}$/);
  const digest = signedDigest(proof);
  assert.equal(utils.recoverAddress(digest, proof.signatures[0]), signer, 'Untrusted recovered signer');

  const data = JSON.parse(proof.data);
  exactKeys(data, spec.rules.map(rule => rule.keyName));
  for (const value of Object.values(data)) assert(typeof value === 'string' && value.length > 0 && value.length <= 1024);
  assert.equal(data.ocid, spec.ocid, 'Wrong procurement identity');
  assert.equal(data.releaseId, expectedId, 'Wrong release identity');
  assert.equal(data.noticeId, expectedId, 'Wrong tender document identity');
  const expectedTag = spec.termination ? 'tenderCancellation' : spec.previous || spec.lastTender ? 'tenderUpdate' : 'tender';
  assert.equal(data.tag, expectedTag);
  assert.equal(data.noticeType, spec.termination ? 'UK12' : 'UK4');
  if (spec.previous && !spec.termination) assert.equal(data.amendmentId, expectedId);
  const value = { ...data, published: instant(data.published) };
  if (data.deadline) value.deadline = instant(data.deadline);
  if (data.amount) value.amount = decimal(data.amount);
  if (data.currency) assert.match(data.currency, /^[A-Z]{3}$/);
  assert(Date.parse(value.published) <= proof.timestamp, 'Capture predates publication');
  return { ...value, source: spec.url, attestedAt: new Date(proof.timestamp).toISOString(), evidenceDigest: digest };
}

function compare(before, after) {
  assert.equal(before.ocid, after.ocid, 'Cross-procurement revision');
  assert.equal(before.tenderId, after.tenderId, 'Tender reference mismatch');
  if (before.buyer && after.buyer) assert.equal(before.buyer, after.buyer, 'Buyer mismatch');
  assert(Date.parse(after.published) > Date.parse(before.published), 'Incorrect publication order');
  assert.equal(releaseSpec(after.releaseId).previous, before.releaseId, 'Pair outside the reviewed official history');
  const changes = {};
  const impacts = [];
  for (const field of ['deadline', 'amount', 'currency', 'status', 'electronicSubmission']) {
    const from = before[field] ?? null;
    const to = after[field] ?? null;
    const state = from === null || to === null ? 'unknown' : from === to ? 'unchanged' : 'changed';
    changes[field] = { from, to, state };
  }
  if (changes.deadline.state === 'changed') {
    const seconds = (Date.parse(after.deadline) - Date.parse(before.deadline)) / 1000;
    impacts.push({ code: seconds > 0 ? 'deadline-extended' : 'deadline-shortened', seconds, action: 'replan-submission' });
  }
  if (changes.amount.state === 'changed' && before.currency && before.currency === after.currency) {
    impacts.push({ code: 'estimated-value-changed', action: 'recheck-cost-and-capacity' });
  }
  if (changes.currency.state === 'changed') impacts.push({ code: 'currency-changed', action: 'recheck-pricing' });
  if (changes.status.state === 'changed') impacts.push({ code: 'tender-status-changed', action: 'review-bid-decision' });
  if (changes.electronicSubmission.state === 'changed') {
    impacts.push({ code: 'electronic-submission-policy-changed', action: 'verify-submission-process' });
  }
  if (after.tag === 'tenderCancellation' && after.awardStatus === 'cancelled' &&
      before.lotStatus === 'active' && after.lotId === before.lotId && after.awardLotId === before.lotId) {
    impacts.push({ code: 'lot-award-cancelled', lotId: after.lotId, action: 'stop-preparation-for-lot' });
  }
  const criticalUnknown = ['deadline', 'amount', 'currency', 'status'].filter(field => changes[field].state === 'unknown');
  return {
    policyVersion,
    classification: impacts.length ? 'material' : criticalUnknown.length ? 'review-required' : 'non-material',
    reviewRequired: impacts.length > 0 || criticalUnknown.length > 0,
    criticalUnknown,
    impacts,
    changes,
  };
}

function load(id) {
  releaseSpec(id);
  const filename = path.join(__dirname, 'evidence', id + '.primus.json');
  assert(fs.statSync(filename).size < 32_000, 'Proof exceeds input size limit');
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
}

const cases = [
  ['011331-2026', '017981-2026'],
  ['071377-2025', '014615-2026'],
];

function run() {
  const verified = new Map();
  const original = new Map();
  const reports = cases.map(([beforeId, afterId]) => {
    for (const id of [beforeId, afterId]) {
      const proof = load(id);
      original.set(id, proof);
      verified.set(id, verify(proof, id));
    }
    const before = verified.get(beforeId);
    const after = verified.get(afterId);
    return { before, after, comparison: compare(before, after) };
  });

  assert.deepEqual(reports[0].comparison.impacts, [
    { code: 'deadline-extended', seconds: 259200, action: 'replan-submission' },
  ]);
  assert.deepEqual(reports[1].comparison.impacts.map(impact => impact.code), [
    'tender-status-changed', 'lot-award-cancelled',
  ]);
  assert.deepEqual(reports[1].comparison.criticalUnknown, ['deadline', 'amount', 'currency']);

  const checks = [];
  function rejects(label, operation) {
    assert.throws(operation);
    checks.push(label);
  }
  const [beforeId, afterId] = cases[0];
  for (const [key, value] of [
    ['deadline', '2026-03-30T15:00:00Z'],
    ['amount', '1200000.00'],
    ['ocid', 'ocds-h6vhtk-000001'],
    ['releaseId', beforeId],
  ]) {
    const altered = structuredClone(original.get(afterId));
    altered.data = JSON.stringify({ ...JSON.parse(altered.data), [key]: value });
    rejects('altered signed ' + key, () => verify(altered, afterId));
  }
  const wrongSource = structuredClone(original.get(afterId));
  wrongSource.request.url = releaseSpec(beforeId).url;
  rejects('altered signed source URL', () => verify(wrongSource, afterId));
  const wrongPath = structuredClone(original.get(afterId));
  wrongPath.reponseResolve[0].parsePath = '$.releases[1].ocid';
  rejects('altered signed field path', () => verify(wrongPath, afterId));
  const wrongSignature = structuredClone(original.get(afterId));
  wrongSignature.signatures[0] = '0x' + '00'.repeat(65);
  rejects('invalid signature', () => verify(wrongSignature, afterId));
  const untrusted = structuredClone(original.get(afterId));
  const substitute = Wallet.createRandom();
  untrusted.signatures[0] = utils.joinSignature(substitute._signingKey().signDigest(signedDigest(untrusted)));
  assert.equal(utils.recoverAddress(signedDigest(untrusted), untrusted.signatures[0]), substitute.address);
  rejects('valid signature from an untrusted signer', () => verify(untrusted, afterId));
  untrusted.attestors[0].attestorAddr = substitute.address;
  rejects('untrusted signer metadata', () => verify(untrusted, afterId));

  rejects('different procurement', () => compare(verified.get(cases[1][0]), verified.get(afterId)));
  rejects('reverse release ordering', () => compare(verified.get(afterId), verified.get(beforeId)));
  rejects('duplicate release replay', () => compare(verified.get(afterId), verified.get(afterId)));
  assert.equal(instant('2026-04-01T11:00:00+01:00'), instant('2026-04-01T10:00:00Z'));
  assert.equal(decimal('970000.00'), decimal('970000'));
  for (const item of reports) assert.deepEqual(item.comparison, compare(item.before, item.after));
  const replayHash = createHash('sha256').update(JSON.stringify(reports)).digest('hex');
  return { signer, reports, rejectedCases: checks, replayHash };
}

if (require.main === module) console.log(JSON.stringify(run(), null, 2));
module.exports = { verify, compare, run };
