import { utils } from 'ethers';
import { NOTICE, profile, releaseUrl } from './catalog.ts';

export const SIGNER = '0x5Ed3176045F68617B0958a61ac1868875C98C14d';
export const POLICY = 'clauselatch-1';
export const MAX_RECEIPT_BYTES = 80_000;

type Field = 'deadline' | 'amount' | 'currency' | 'status' | 'electronicSubmission';
type Attestation = {
  recipient: string;
  request: { url: string; header: string; method: string; body: string };
  reponseResolve: { keyName: string; parseType: string; parsePath: string }[];
  data: string;
  attConditions: string;
  timestamp: number;
  additionParams: string;
  attestors: { attestorAddr: string; url: string }[];
  signatures: string[];
};

export type Release = {
  id: string; ocid: string; tenderId: string; noticeType: string; tag: string; published: string;
  captured: string; source: string; digest: string; buyer?: string;
  values: Partial<Record<Field, string | null>>;
  lot?: { id: string; status: string; awardStatus?: string; awardLot?: string };
};
export type Evidence = { proof: Attestation; release: Release };

export const fields: Record<Field, string> = {
  deadline: 'Submission deadline', amount: 'Estimated value', currency: 'Currency',
  status: 'Tender status', electronicSubmission: 'Electronic submission policy',
};

export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message);
}
export function obj(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function exact(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  ensure(obj(value) && Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
    'Unexpected evidence fields.');
}
const text = (value: unknown, size = 1024): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= size;

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (obj(value)) return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value) as string;
}
export const digest = (value: unknown) => utils.keccak256(utils.toUtf8Bytes(canonical(value)));

export function instant(value: string) {
  ensure(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value), 'Invalid offset timestamp.');
  const ms = Date.parse(value);
  const day = value.slice(0, 10);
  const calendar = Date.parse(day + 'T00:00:00Z');
  ensure(Number.isFinite(ms) && Number.isFinite(calendar) && new Date(calendar).toISOString().slice(0, 10) === day,
    'Invalid calendar timestamp.');
  return new Date(ms).toISOString();
}
function decimal(value: string) {
  ensure(/^(?:0|[1-9]\d{0,24})(?:\.\d{1,8})?$/.test(value), 'Invalid estimated value.');
  const [whole, tail = ''] = value.split('.');
  const fraction = tail.replace(/0+$/, '');
  return fraction ? whole + '.' + fraction : whole;
}

export function rules(id: string) {
  const p = profile(id);
  const d = 'tender.documents[' + p.index + ']';
  const termination = p.tag === 'tenderCancellation';
  const paths = {
    ocid: 'ocid', releaseId: 'id', published: 'date', tag: 'tag[0]',
    ...(termination ? {} : { buyer: 'buyer.id' }),
    tenderId: 'tender.id', noticeId: d + '.id', noticeType: d + '.noticeType',
    ...(termination ? {} : { deadline: 'tender.tenderPeriod.endDate', amount: 'tender.value.amount', currency: 'tender.value.currency' }),
    status: 'tender.status',
    ...(termination ? {
      lotId: 'tender.lots[0].id', lotStatus: 'tender.lots[0].status',
      awardStatus: 'awards[0].status', awardLotId: 'awards[0].relatedLots[0]',
    } : { electronicSubmission: 'tender.submissionTerms.electronicSubmissionPolicy' }),
    ...(p.lot && !termination ? { lotId: 'tender.lots[0].id', lotStatus: 'tender.lots[0].status' } : {}),
    ...(p.previous && !termination ? { amendmentId: 'tender.amendments[0].id' } : {}),
  };
  return Object.entries(paths).map(([keyName, suffix]) => ({
    keyName, parseType: '', parsePath: '$.releases[0].' + suffix,
  }));
}

export function verifyProof(input: unknown, id?: string, now = Date.now()): Evidence {
  exact(input, ['recipient', 'request', 'reponseResolve', 'data', 'attConditions', 'timestamp',
    'additionParams', 'attestors', 'signatures']);
  exact(input.request, ['url', 'header', 'method', 'body']);
  ensure(text(input.request.url, 160), 'Invalid source URL.');
  const inferred = input.request.url.split('/').at(-1);
  ensure(inferred && NOTICE.test(inferred) && (!id || id === inferred), 'Release URL does not bind to this notice.');
  const p = profile(inferred);
  const expected = rules(inferred);
  ensure(input.request.url === releaseUrl(inferred) && input.request.header === '' &&
    input.request.method === 'GET' && input.request.body === '', 'Unexpected signed government request.');
  ensure(input.recipient === '0x' + '0'.repeat(40) && input.additionParams === '{"algorithmType":"mpctls"}',
    'Unexpected protocol or recipient.');
  ensure(typeof input.timestamp === 'number' && Number.isSafeInteger(input.timestamp) &&
    input.timestamp > 1e12 && input.timestamp <= now + 5000, 'Invalid attestation timestamp.');
  ensure(Array.isArray(input.reponseResolve) && input.reponseResolve.length === expected.length &&
    canonical(input.reponseResolve) === canonical(expected), 'Unexpected signed extraction paths.');
  ensure(text(input.attConditions, 12_000) && text(input.data, 8_000), 'Invalid signed payload size.');
  ensure(canonical(JSON.parse(input.attConditions)) === canonical(expected.map(r => ({
    op: 'REVEAL_STRING', field: r.parsePath, reveal_id: r.keyName,
  }))), 'Unexpected signed extraction conditions.');
  ensure(Array.isArray(input.attestors) && input.attestors.length === 1, 'Invalid attestor metadata.');
  exact(input.attestors[0], ['attestorAddr', 'url']);
  ensure(text(input.attestors[0].attestorAddr, 42) && input.attestors[0].attestorAddr.toLowerCase() === SIGNER.toLowerCase() &&
    input.attestors[0].url === 'https://primuslabs.xyz', 'Unexpected attestor metadata.');
  ensure(Array.isArray(input.signatures) && input.signatures.length === 1 &&
    typeof input.signatures[0] === 'string' && /^0x[0-9a-fA-F]{130}$/.test(input.signatures[0]), 'Invalid signature encoding.');
  const proof = input as Attestation;
  const req = proof.request;
  const requestHash = utils.solidityKeccak256(['string', 'string', 'string', 'string'], [req.url, req.header, req.method, req.body]);
  const packedFields = expected.flatMap(r => [r.keyName, r.parseType, r.parsePath]);
  const fieldsHash = utils.solidityKeccak256(packedFields.map(() => 'string'), packedFields);
  const evidenceDigest = utils.solidityKeccak256(
    ['address', 'bytes32', 'bytes32', 'string', 'string', 'uint64', 'string'],
    [proof.recipient, requestHash, fieldsHash, proof.data, proof.attConditions, proof.timestamp, proof.additionParams],
  );
  ensure(utils.recoverAddress(evidenceDigest, proof.signatures[0]) === SIGNER, 'Signature does not recover the trusted Primus signer.');

  const raw: unknown = JSON.parse(proof.data);
  exact(raw, expected.map(x => x.keyName));
  ensure(Object.entries(raw).every(([key, value]) =>
    text(value) || (value === null && Object.hasOwn(fields, key))), 'Invalid signed field values.');
  const data = raw as Record<string, string>;
  const termination = p.tag === 'tenderCancellation';
  ensure(data.ocid === p.ocid && data.releaseId === inferred && data.noticeId === inferred
    && data.tag === p.tag && data.noticeType === (termination ? 'UK12' : 'UK4'), 'Signed procurement or notice identity mismatch.');
  if (p.previous && !termination) ensure(data.amendmentId === inferred, 'Signed amendment identity mismatch.');
  const published = instant(data.published);
  ensure(Date.parse(published) <= proof.timestamp, 'Attestation predates publication.');
  const values: Release['values'] = {};
  for (const field of Object.keys(fields) as Field[]) {
    if (Object.hasOwn(raw, field)) values[field] = raw[field] as string | null;
  }
  if (values.deadline) values.deadline = instant(values.deadline);
  if (values.amount) values.amount = decimal(values.amount);
  if (values.currency) ensure(/^[A-Z]{3}$/.test(values.currency), 'Invalid currency.');
  const release: Release = {
    id: inferred, ocid: data.ocid, tenderId: data.tenderId, noticeType: data.noticeType, tag: data.tag,
    published, captured: new Date(proof.timestamp).toISOString(), source: req.url, digest: evidenceDigest,
    values, ...(data.buyer ? { buyer: data.buyer } : {}),
  };
  if (data.lotId) release.lot = {
    id: data.lotId, status: data.lotStatus,
    ...(data.awardStatus ? { awardStatus: data.awardStatus, awardLot: data.awardLotId } : {}),
  };
  return { proof, release };
}

export type FieldChange = {
  key: Field; title: string; before: string | null; after: string | null;
  state: 'changed' | 'unchanged' | 'introduced' | 'unknown';
};
export type Impact = { code: string; title: string; action: string; seconds?: number; lot?: string };
export type Comparison = {
  policy: string; state: 'material' | 'review-required' | 'non-material';
  rows: FieldChange[]; impacts: Impact[]; unknownCritical: Field[];
};

export function compare(before: Release, after: Release): Comparison {
  ensure(before.ocid === after.ocid && before.tenderId === after.tenderId, 'Releases belong to different procurements.');
  ensure(!before.buyer || !after.buyer || before.buyer === after.buyer, 'Signed buyer identities differ.');
  ensure(before.id !== after.id && Date.parse(before.published) < Date.parse(after.published), 'Duplicate, stale or reversed release order.');
  ensure(profile(after.id).previous === before.id, 'Release relationship is outside the reviewed pairs.');
  const rows: FieldChange[] = (Object.keys(fields) as Field[]).map(key => {
    const a = before.values[key];
    const b = after.values[key];
    const state = a === undefined || b === undefined || b === null ? 'unknown' :
      a === null ? 'introduced' : a === b ? 'unchanged' : 'changed';
    return { key, title: fields[key], before: a ?? null, after: b ?? null, state };
  });
  const impacts: Impact[] = [];
  const changed = (key: Field) => rows.some(r => r.key === key && r.state === 'changed');
  if (changed('deadline')) {
    const seconds = (Date.parse(after.values.deadline!) - Date.parse(before.values.deadline!)) / 1000;
    impacts.push({ code: seconds > 0 ? 'deadline-extended' : 'deadline-shortened',
      title: seconds > 0 ? 'Submission deadline extended' : 'Submission deadline shortened',
      action: 'Replan the submission schedule and internal sign-off.', seconds });
  }
  if (changed('currency')) {
    impacts.push({ code: 'currency-changed', title: 'Pricing currency changed', action: 'Recheck currency exposure and pricing.' });
  }
  if (changed('amount') && after.values.currency && before.values.currency === after.values.currency) {
    impacts.push({ code: 'value-changed', title: 'Estimated value changed', action: 'Recheck pricing, margin and delivery capacity.' });
  }
  if (after.values.status === 'cancelled' && before.values.status !== 'cancelled') {
    impacts.push({ code: 'procurement-cancelled', title: 'Procurement cancelled', action: 'Stop preparation for this procurement.' });
  } else if (changed('status')) {
    impacts.push({ code: 'status-changed', title: 'Tender status changed', action: 'Review the recorded status before using this release.' });
  }
  if (after.tag === 'tenderCancellation' && after.lot?.awardStatus === 'cancelled' &&
    after.lot.id === after.lot.awardLot && before.lot?.id === after.lot.id && before.lot.status === 'active') {
    impacts.push({ code: 'lot-cancelled', title: 'Lot ' + after.lot.id + ' award cancelled',
      action: 'Stop preparation for this lot. Check any other lots separately.', lot: after.lot.id });
  }
  const introduced = rows.filter(row => row.state === 'introduced');
  for (const row of introduced) {
    impacts.push({ code: row.key + '-introduced', title: row.title + ' added',
      action: 'Review the newly published field before signing off.' });
  }
  if (changed('electronicSubmission')) {
    impacts.push({ code: 'submission-policy-changed', title: 'Electronic submission policy changed', action: 'Recheck the submission process.' });
  }
  const unknownCritical = rows.filter(row => row.state === 'unknown' && row.key !== 'electronicSubmission').map(row => row.key);
  return { policy: POLICY, rows, impacts, unknownCritical,
    state: impacts.length ? 'material' : unknownCritical.length ? 'review-required' : 'non-material' };
}
