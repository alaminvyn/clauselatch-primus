import { profile } from './catalog.ts';
import { canonical, compare, digest, ensure, exact, instant, MAX_RECEIPT_BYTES, POLICY, verifyProof } from './verification.ts';
import type { Comparison, Evidence, Release } from './verification.ts';

export type Requirement = { id: string; title: string; done: boolean };
export type Approval = {
  ocid: string; release: string; evidence: string; policy: string;
  checklist: string; review: string | null; time: string; scope: 'historical-snapshot'; binding: string;
};
export type Workspace = { active: string; version: number; tasks: Requirement[]; reviewed: string | null; approval: Approval | null };

export function newWorkspace(active: string): Workspace {
  profile(active);
  return { active, version: 0, reviewed: null, approval: null, tasks: [
    { id: 'scope', title: 'Review the scope and prepare a bid decision', done: false },
    { id: 'costs', title: 'Confirm pricing and delivery capacity', done: false },
    { id: 'submission', title: 'Confirm the submission plan and internal owner', done: false },
  ] };
}

function validateTasks(value: unknown): Requirement[] {
  ensure(Array.isArray(value) && value.length >= 1 && value.length <= 32, 'Invalid checklist size.');
  const ids = new Set<string>();
  for (const item of value) {
    exact(item, ['id', 'title', 'done']);
    ensure(typeof item.id === 'string' && /^[a-z0-9-]{1,64}$/.test(item.id) && !ids.has(item.id) &&
      typeof item.title === 'string' && item.title.trim().length > 0 && item.title.length <= 120 &&
      typeof item.done === 'boolean', 'Invalid or duplicate checklist requirement.');
    ids.add(item.id);
  }
  return value;
}
const hex = (input: unknown) => typeof input === 'string' && /^0x[0-9a-f]{64}$/.test(input);
function validateApproval(value: unknown): Approval {
  exact(value, ['ocid', 'release', 'evidence', 'policy', 'checklist', 'review', 'time', 'scope', 'binding']);
  const { binding, ...payload } = value;
  ensure(typeof payload.release === 'string' && profile(payload.release).ocid === payload.ocid &&
    hex(payload.evidence) && hex(payload.checklist) && (payload.review === null || hex(payload.review)) &&
    payload.policy === POLICY && payload.scope === 'historical-snapshot' &&
    typeof payload.time === 'string' && instant(payload.time) === payload.time && digest(payload) === binding,
  'Invalid approval binding.');
  return value as Approval;
}

export function readWorkspace(value: unknown, allowed: string[]): Workspace {
  exact(value, ['active', 'version', 'tasks', 'reviewed', 'approval']);
  ensure(typeof value.active === 'string' && allowed.includes(value.active) &&
    (value.reviewed === null || hex(value.reviewed)), 'Invalid workspace release or review.');
  ensure(typeof value.version === 'number' && Number.isSafeInteger(value.version) && value.version >= 0, 'Invalid checklist revision.');
  const tasks = validateTasks(value.tasks);
  const approval = value.approval === null ? null : validateApproval(value.approval);
  if (approval) ensure(allowed.includes(approval.release), 'Approval belongs to a different workspace.');
  return { active: value.active, version: value.version, reviewed: value.reviewed as string | null, tasks, approval };
}

export function relationship(previous: Release | undefined, current: Release): Comparison | null {
  return previous ? compare(previous, current) : null;
}
export function reviewDigest(previous: Release, current: Release) {
  return digest({ previous: previous.digest, current: current.digest, comparison: compare(previous, current) });
}

export function applyRelease(ws: Workspace, before: Release, after: Release) {
  ensure(ws.active === before.id, 'Update starts at a stale or mismatched release.');
  compare(before, after);
  return { ...ws, active: after.id, reviewed: null };
}

export function recordReview(ws: Workspace, before: Release, after: Release) {
  ensure(after.id === ws.active, 'Review the amendment loaded into this workspace.');
  return { ...ws, reviewed: reviewDigest(before, after) };
}

export function readiness(ws: Workspace, current: Release, previous?: Release) {
  ensure(ws.active === current.id, 'Workspace release does not match its evidence.');
  const change = relationship(previous, current);
  if (current.values.status === 'cancelled' || change?.impacts.some(impact => impact.code === 'lot-cancelled')) return 'stopped';
  if (!current.values.deadline || !current.values.amount || !current.values.currency ||
    !current.values.status || change?.unknownCritical.length) return 'review-required';
  if (profile(current.id).previous && !previous) return 'review-required';
  if (previous && ws.reviewed !== reviewDigest(previous, current)) return 'review-required';
  if (!ws.tasks.every(task => task.done)) return 'in-preparation';
  return 'ready';
}

export function approvalStatus(ws: Workspace, current: Release, previous?: Release):
  'approved' | 'invalidated' | 'suspended' | 'unapproved' {
  const { approval } = ws;
  if (!approval) return 'unapproved';
  if ( approval.ocid !== current.ocid || approval.policy !== POLICY) return 'invalidated';
  if (approval.release !== current.id || approval.evidence !== current.digest) {
    return previous?.id === approval.release && relationship(previous, current)?.state === 'non-material' ? 'suspended' : 'invalidated';
  }
  if (approval.checklist !== digest({ tasks: ws.tasks, version: ws.version }) || approval.review !== ws.reviewed || readiness(ws, current, previous) !== 'ready') {
    return 'suspended';
  }
  return 'approved';
}

export function approve(ws: Workspace, current: Release, previous?: Release, at = new Date().toISOString()) {
  ensure(readiness(ws, current, previous) === 'ready', 'Preparation and required review must be complete.');
  ensure(instant(at) === at, 'Invalid approval timestamp.');
  const payload = {
    ocid: current.ocid, release: current.id, evidence: current.digest, policy: POLICY,
    checklist: digest({ tasks: ws.tasks, version: ws.version }), review: ws.reviewed, time: at, scope: 'historical-snapshot' as const,
  };
  return { ...ws, approval: { ...payload, binding: digest(payload) } };
}

export function editTasks(ws: Workspace, tasks: Requirement[]): Workspace {
  validateTasks(tasks);
  if (canonical(ws.tasks) === canonical(tasks)) return ws;
  ensure(ws.version < Number.MAX_SAFE_INTEGER, 'Checklist revision limit reached.');
  return { ...ws, tasks, version: ws.version + 1 };
}

const FORMAT = 'clauselatch-evidence/1';

export function makeReceipt(before: Evidence | undefined, current: Evidence, ws: Workspace) {
  const prior = before?.release;
  const release = current.release;
  return {
    format: FORMAT, policy: POLICY, sourceScope: 'historical-selected-fields',
    proofs: { before: before?.proof ?? null, current: current.proof },
    releases: { before: prior ?? null, current: release },
    comparison: relationship(prior, release), workspace: ws,
    decision: { readiness: readiness(ws, release, prior), approval: approvalStatus(ws, release, prior) },
  };
}

export function verifyReceipt(source: string) {
  ensure(new TextEncoder().encode(source).length <= MAX_RECEIPT_BYTES, 'Evidence package exceeds 80 KB.');
  const parsed: unknown = JSON.parse(source);
  exact(parsed, ['format', 'policy', 'sourceScope', 'proofs', 'releases', 'comparison', 'workspace', 'decision']);
  ensure(parsed.format === FORMAT && parsed.policy === POLICY && parsed.sourceScope === 'historical-selected-fields',
    'Unsupported evidence format or policy.');
  exact(parsed.proofs, ['before', 'current']);
  const before = parsed.proofs.before === null ? undefined : verifyProof(parsed.proofs.before);
  const current = verifyProof(parsed.proofs.current);
  const release = current.release;
  const ws = readWorkspace(parsed.workspace, [release.id, ...(before ? [before.release.id] : [])]);
  ensure(ws.active === release.id && (!ws.reviewed ||
    (before && ws.reviewed === reviewDigest(before.release, release))), 'Invalid review or active release binding.');
  if (ws.approval) {
    const bound = ws.approval.release === release.id ? release : before?.release;
    ensure(bound && ws.approval.evidence === bound.digest, 'Approval points to different evidence.');
    if (bound.id !== release.id) ensure(ws.approval.review === null, 'Unexpected prior review binding.');
  }
  const replay = makeReceipt(before, current, ws);
  ensure(canonical(replay) === canonical(parsed), 'Evidence or derived results differ from independent replay.');
  return replay;
}
