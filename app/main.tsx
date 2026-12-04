import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import type { FormEvent, ReactNode } from 'react';
import type { Discovery } from '../api/official.ts';
import { archive } from '../shared/archive.ts';
import { cases, FTS, OCID, recordUrl } from '../shared/catalog.ts';
import type { Case } from '../shared/catalog.ts';
import { compare, MAX_RECEIPT_BYTES, POLICY, SIGNER } from '../shared/verification.ts';
import type { Comparison, Release } from '../shared/verification.ts';
import {
  applyRelease, approvalStatus, approve, editTasks, makeReceipt, newWorkspace,
  readWorkspace, readiness, recordReview, reviewDigest, verifyReceipt,
} from '../shared/workspace.ts';
import type { Workspace } from '../shared/workspace.ts';
import './style.css';

type Glyph = 'arrow' | 'upRight' | 'check' | 'shield' | 'clock' | 'search' | 'download' | 'file' | 'warn' | 'plus' | 'close' | 'chain' | 'upload';
const paths: Record<Glyph, string> = {
  arrow: 'M4 12h15m-6-6 6 6-6 6', upRight: 'M6 18 18 6M8 6h10v10',
  check: 'm5 12 4 4L19 6',
  shield: 'M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Zm-3-10 2 2 4-4',
  clock: 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  search: 'm20 20-4.2-4.2m1.2-4.3a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  download: 'M12 4v11m-4-4 4 4 4-4M5 15v5h14v-5',
  upload: 'M12 16V5m-4 4 4-4 4 4M5 15v5h14v-5',
  file: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
  warn: 'M12 4 2.5 20h19L12 4Zm0 5v5m0 2v1',
  plus: 'M12 5v14M5 12h14', close: 'm6 6 12 12M18 6 6 18',
  chain: 'm10 14 4-4m-6 6-1 1a3 3 0 1 1-4-4l4-4a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l4-4a3 3 0 1 0-4-4l-1 1',
};

function Icon({ name, size = 17 }: { name: Glyph; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });
const whenUtc = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'long' });
const message = (error: unknown) => error instanceof Error ? error.message : 'Unable to complete the request.';
const statusNames = { approved: 'Approved', invalidated: 'Approval invalidated', suspended: 'Approval suspended', unapproved: 'Awaiting approval' };
const readinessNames = { ready: 'Ready for historical sign-off', 'in-preparation': 'Preparation in progress', stopped: 'Preparation stopped', 'review-required': 'Review required' };
const statusValue: Record<string, string> = { active: 'Active at publication', complete: 'Complete', cancelled: 'Cancelled', allowed: 'Allowed' };
const storeKey = (item: Case) => 'clauselatch/workspace/1/' + item.ocid;
const releaseIds = (item: Case) => [item.after, ...(item.before ? [item.before] : [])];
const fresh = (item: Case) => newWorkspace(item.before ?? item.after);
function load(item: Case) {
  try {
    const raw = localStorage.getItem(storeKey(item));
    return raw ? readWorkspace(JSON.parse(raw), releaseIds(item)) : fresh(item);
  } catch { return fresh(item); }
}
function valueOf(key: string, value: string | null, currency?: string | null) {
  if (value === null || value === undefined) return 'Unknown';
  if (key === 'deadline') return when.format(new Date(value));
  if (key === 'amount') {
    const [whole, fraction] = value.split('.');
    return [currency, whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','), fraction ? '.' + fraction : '']
      .filter(Boolean).join(' ').replace(' .', '.');
  }
  return statusValue[value] ?? value;
}

function Tag({ children, tone = '', icon }: { children: ReactNode; tone?: string; icon?: Glyph }) {
  return <span className={'tag ' + tone}>{icon && <Icon name={icon} size={13} />}{children}</span>;
}

function Lookup({ initial, onKnown }: { initial?: string; onKnown: (item: Case) => void }) {
  const [query, setQuery] = useState(initial ?? '');
  const [record, setRecord] = useState<Discovery>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function find(event: FormEvent) {
    event.preventDefault();
    const identifier = query.trim().toLowerCase();
    if (!OCID.test(identifier)) { setError('Enter a Find a Tender OCID, such as ocds-h6vhtk-064b01.'); setRecord(undefined); return; }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setRecord(undefined);
    setError('');
    try {
      const answer = await fetch('/api/official?ocid=' + encodeURIComponent(identifier), { signal: controller.signal });
      const result = await answer.json();
      if (!answer.ok) throw Error(result.error);
      if (request.current === controller) setRecord(result as Discovery);
    } catch (failure) {
      if (!controller.signal.aborted) setError(message(failure));
    } finally {
      if (request.current === controller) setBusy(false);
    }
  }
  const latest = record?.notices.at(-1);
  const known = record && cases.find(item => item.ocid === record.ocid);
  return <section className="panel lookup">
    <div className="panel-heading"><div><h2>Find an official record</h2><p>Look up a UK procurement by its Find a Tender OCID.</p></div><Icon name="search" size={22} /></div>
    <form className="fieldline" onSubmit={find}>
      <label className="sr-only" htmlFor="ocid">Procurement identifier</label>
      <input id="ocid" spellCheck={false} value={query} onChange={event => setQuery(event.target.value)} placeholder="ocds-h6vhtk-064b01" maxLength={40} />
      <button className="button primary" disabled={busy}>{busy ? 'Checking…' : 'Look up'}</button>
    </form>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {record && latest && <>
      <div className="lookup-result">
        <Tag tone="amber" icon="file">Official register · unverified</Tag>
        <h3>{latest.title ?? record.notices.find(n => n.title)?.title ?? record.ocid}</h3>
        <p>{latest.buyer ?? record.notices.find(n => n.buyer)?.buyer ?? 'Buyer unavailable'} · {record.ocid}</p>
        <p>{latest.status ? 'Latest returned status: ' + (statusValue[latest.status] ?? latest.status) : 'Latest returned status unavailable'}{latest.deadline ? ' · ' + when.format(new Date(latest.deadline)) : ''}</p>
        <ul className="notice-list">{record.notices.map((entry, index) =>
          <li key={entry.id}><a href={FTS + '/Notice/' + entry.id} target="_blank" rel="noreferrer">{entry.id} <Icon name="upRight" size={12} /></a>
            <span>{entry.tags.join(', ')} · {when.format(new Date(entry.published))}</span>
            {index === record.notices.length - 1 && <Tag>Latest returned</Tag>}</li>)}</ul>
        <p className="subtle">The register response was checked at {whenUtc.format(new Date(record.checkedAt))}. The current state remains unconfirmed by signed evidence.</p>
        {known && <button className="button secondary" onClick={() => onKnown(known)}>Open signed case <Icon name="arrow" /></button>}
      </div>
    </>}
  </section>;
}

function Compare({ item, change }: { item: Case; change: Comparison | null }) {
  const latest = archive[item.after].release;
  const older = item.before ? archive[item.before].release : null;
  return <section className="panel comparison" aria-labelledby="comparison-heading">
    <div className="panel-heading"><div><h2 id="comparison-heading">{change ? 'Revision comparison' : 'Authenticated release'}</h2>
      <p>Selected fields verified against the Primus production signer.</p></div><Tag tone="green" icon="shield">Primus verified</Tag></div>
    {change && older ? <>
      <div className="version-bar">
        <div><span>BEFORE</span><b>{older.id}</b><small>{when.format(new Date(older.published))}</small></div>
        <Icon name="arrow" size={18} />
        <div><span>AFTER</span><b>{latest.id}</b><small>{when.format(new Date(latest.published))}</small></div>
      </div>
      <div className="table-wrap"><table><thead><tr><th scope="col">Field</th><th scope="col">Earlier release</th><th scope="col">Later release</th><th scope="col">Change</th></tr></thead>
        <tbody>{change.rows.map(row => <tr key={row.key} className={['changed', 'introduced'].includes(row.state) ? 'changed-row' : ''}>
          <th scope="row">{row.title}</th><td>{valueOf(row.key, row.before, older.values.currency)}</td>
          <td>{valueOf(row.key, row.after, latest.values.currency)}</td><td><Tag tone={['changed', 'introduced'].includes(row.state) ? 'amber' : ''}>{row.state}</Tag></td>
        </tr>)}</tbody></table></div>
      {latest.lot?.awardStatus && <div className="lot-scope"><Icon name="warn" size={16} /><span><strong>Lot {latest.lot.id} only.</strong> The signed award cancellation is scoped to this lot.</span></div>}
    </> : <div className="single">
      <dl>{Object.entries(latest.values).map(([key, value]) => <React.Fragment key={key}>
        <dt>{{ deadline: 'Submission deadline', amount: 'Estimated value', currency: 'Currency', status: 'Tender status', electronicSubmission: 'Electronic submission policy' }[key]}</dt>
        <dd>{valueOf(key, value, latest.values.currency)}</dd>
      </React.Fragment>)}</dl>
      <p>A prior signed release is required to classify a change for this case.</p>
    </div>}
    <footer className="comparison-footer"><span>Dates displayed in UK time.</span><a href={recordUrl(item.ocid)} target="_blank" rel="noreferrer">Official record <Icon name="upRight" size={14} /></a></footer>
  </section>;
}

function App() {
  const [tab, setTab] = useState<'workspace' | 'discover' | 'verify'>('workspace');
  const [item, setItem] = useState<Case>(cases[0]);
  const [ws, setWs] = useState(() => load(cases[0]));
  const [task, setTask] = useState('');
  const [feedback, setFeedback] = useState('');
  const [imported, setImported] = useState<ReturnType<typeof verifyReceipt>>();
  const [importError, setImportError] = useState('');
  const [importFile, setImportFile] = useState('');
  const [lookupOcid, setLookupOcid] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);
  const importVersion = useRef(0);

  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === storeKey(item)) setWs(load(item)); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [item]);

  function select(next: Case) {
    setItem(next); setWs(load(next)); setFeedback(''); setTask(''); setTab('workspace');
  }
  function save(change: (stored: Workspace) => Workspace, success = '') {
    try {
      const stored = load(item);
      const next = change(stored);
      localStorage.setItem(storeKey(item), JSON.stringify(next));
      setWs(next);
      setFeedback(success);
    } catch (error) { setFeedback(message(error)); }
  }
  const before = item.before ? archive[item.before] : undefined;
  const after = archive[item.after];
  const current = archive[ws.active];
  const activeBefore = ws.active === item.after ? before : undefined;
  const diff = before ? compare(before.release, after.release) : null;
  const decision = readiness(ws, current.release, activeBefore?.release);
  const approval = approvalStatus(ws, current.release, activeBefore?.release);
  const pending = before && ws.active === before.release.id;
  const needsReview = activeBefore && ws.reviewed !== reviewDigest(activeBefore.release, current.release);
  const completed = ws.tasks.filter(step => step.done).length;

  function addTask(event: FormEvent) {
    event.preventDefault();
    const value = task.trim();
    if (!value) return;
    save(stored => editTasks(stored, [...stored.tasks, { id: crypto.randomUUID(), title: value, done: false }]));
    setTask('');
  }
  function download() {
    const blob = new Blob([JSON.stringify(makeReceipt(activeBefore, current, ws), null, 2)], { type: 'application/json' });
    const anchor = document.createElement('a');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = 'ClauseLatch-' + current.release.id + '.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 500);
  }
  async function importOne(file: File) {
    const run = ++importVersion.current;
    setImportError(''); setImported(undefined); setImportFile(file.name);
    try {
      if (file.size > MAX_RECEIPT_BYTES) throw Error('Evidence package exceeds 80 KB.');
      const result = verifyReceipt(await file.text());
      if (importVersion.current === run) setImported(result);
    } catch (error) {
      if (importVersion.current === run) setImportError(message(error));
    }
  }

  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="site-header">
      <div className="shell header-inner">
        <button className="wordmark" onClick={() => setTab('workspace')} aria-label="ClauseLatch home">
          <img src="/brand/mark.svg" alt="" width="35" height="35" /><span>ClauseLatch</span></button>
        <nav aria-label="Main navigation">
          {[['workspace', 'Workspace'], ['discover', 'Discover'], ['verify', 'Verify evidence']].map(([id, label]) =>
            <button key={id} aria-current={tab === id ? 'page' : undefined} className={tab === id ? 'nav-current' : ''} onClick={() => setTab(id as typeof tab)}>{label}</button>)}
        </nav>
        <a className="github" href="https://github.com/alaminvyn/clauselatch-primus" target="_blank" rel="noreferrer">Source <Icon name="upRight" size={14} /></a>
      </div>
    </header>

    <main id="main" className="shell">
      {tab === 'workspace' && <>
        <section className="page-intro">
          <div><div className="eyebrow">VERIFIABLE PROCUREMENT CHANGE CONTROL</div><h1>Procurement workspace</h1>
            <p>Review signed amendments and keep each bid decision tied to the evidence behind it.</p></div>
          <button className="button secondary intro-action" onClick={download}><Icon name="download" /> Export evidence</button>
        </section>
        <div className="workspace">
          <aside className="rail" aria-label="Procurement archive">
            <div className="rail-title"><h2>Procurement archive</h2><span>{cases.length} records</span></div>
            {cases.map(entry => <button key={entry.ocid} className={'case ' + (entry.ocid === item.ocid ? 'selected' : '')}
              aria-pressed={entry.ocid === item.ocid} onClick={() => select(entry)}>
              <span className="case-buyer">{entry.short}</span><strong>{entry.title}</strong><span className="case-type"><span>{entry.labels[0]}</span><Icon name="arrow" size={15} /></span>
            </button>)}
            <button className="button secondary lookup-link" onClick={() => { setLookupOcid(undefined); setTab('discover'); }}><Icon name="search" /> Find a procurement</button>
            <p className="rail-note"><Icon name="shield" size={15} /> Historical notices. Ready for independent replay.</p>
          </aside>
          <div className="workspace-main">
            <section className="tender-head" aria-labelledby="tender-title">
              <div className="tender-top"><Tag icon="file">Historical procurement</Tag><span className="ocid">{item.ocid}</span></div>
              <h2 id="tender-title">{item.title}</h2><p>{item.short} <span>·</span> {item.region}</p>
              <div className="tender-source"><span><Icon name="clock" size={15} /> Current state unconfirmed</span>
                <button className="linklike" onClick={() => { setLookupOcid(item.ocid); setTab('discover'); }}>Check official register <Icon name="upRight" size={14} /></button></div>
            </section>
            {diff?.impacts[0] && <section className="material-callout">
              <div className="call-icon"><Icon name="warn" size={21} /></div>
              <div><span>MATERIAL CHANGE</span><h3>{diff.impacts.find(x => x.code === 'lot-cancelled')?.title ?? diff.impacts[0].title}</h3>
                <p>{diff.impacts.find(x => x.code === 'lot-cancelled')?.action ?? diff.impacts[0].action}</p></div>
              {pending && <button className="button primary" onClick={() => save(stored => applyRelease(stored, before.release, after.release), 'Amendment applied. Review the new release before signing off.')}>Apply amendment <Icon name="arrow" /></button>}
              {!pending && <Tag tone="green" icon="check">Applied to workspace</Tag>}
            </section>}
            <Compare item={item} change={diff} />
            <div className="decision-grid">
              <section className="panel prep">
                <div className="panel-heading"><div><h2>Bid preparation</h2><p>Internal checklist · saved in this browser</p></div><Tag>{completed}/{ws.tasks.length} done</Tag></div>
                <progress max={ws.tasks.length} value={completed} aria-label="Preparation checklist progress" />
                <ul className="checklist">{ws.tasks.map(step => <li key={step.id}>
                  <label><input type="checkbox" checked={step.done} onChange={event => {
                    const checked = event.target.checked;
                    save(stored => editTasks(stored, stored.tasks.map(t => t.id === step.id ? { ...t, done: checked } : t)));
                  }} /><span>{step.title}</span></label>
                  {!['scope','costs','submission'].includes(step.id) && <button className="remove" type="button" aria-label={'Remove ' + step.title}
                    onClick={() => save(stored => editTasks(stored, stored.tasks.filter(t => t.id !== step.id)))}><Icon name="close" size={14} /></button>}
                </li>)}</ul>
                <form className="fieldline" onSubmit={addTask}>
                  <label className="sr-only" htmlFor="new-task">New preparation requirement</label>
                  <input id="new-task" maxLength={120} value={task} onChange={event => setTask(event.target.value)} placeholder="Add a requirement" />
                  <button className="button secondary" aria-label="Add requirement" disabled={!task.trim() || ws.tasks.length >= 32}><Icon name="plus" /></button>
                </form>
              </section>
              <section className="panel decision">
                <div className="panel-heading"><div><h2>Approval status</h2><p>Release {current.release.id} · historical snapshot</p></div><Icon name="chain" size={22} /></div>
                <Tag tone={approval === 'approved' ? 'green' : approval === 'unapproved' ? '' : 'amber'}>{statusNames[approval]}</Tag>
                <h3>{readinessNames[decision]}</h3>
                {pending && <p>Applying the verified amendment updates this workspace and invalidates an earlier material approval.</p>}
                {needsReview && <p>Confirm you reviewed the operational impact before recording a new approval.</p>}
                {decision === 'stopped' && <p>The signed termination stops preparation for the affected lot. A new approval is unavailable for this release.</p>}
                {decision === 'review-required' && !needsReview && <p>Signed comparison evidence or required tender fields are missing.</p>}
                {needsReview && <button className="button secondary" onClick={() => save(stored => recordReview(stored, activeBefore.release, current.release), 'Amendment review recorded.')}>Mark amendment reviewed</button>}
                {approval !== 'approved' && <button className="button primary" disabled={decision !== 'ready'} onClick={() => save(stored => approve(stored, current.release, activeBefore?.release), 'Historical snapshot approval recorded.')}><Icon name="check" />{ws.approval ? 'Reapprove snapshot' : 'Approve snapshot'}</button>}
                {approval === 'approved' && <div className="approved-binding"><Icon name="check" />Bound to the signed release and checklist</div>}
                <details><summary>Approval scope</summary><p>This local approval records your checklist and decision for the named historical release. It gives no government authorization or supplier eligibility determination.</p></details>
              </section>
            </div>
            <p className="feedback" role="status">{feedback}</p>
            <details className="technical"><summary>Evidence sources and scope</summary>
              <p>Captures date from {whenUtc.format(new Date(after.release.captured))}. They authenticate selected fields. Review the official register for later releases.</p>
              <p><a href={after.release.source} target="_blank" rel="noreferrer">Signed API source <Icon name="upRight" size={13} /></a> · Policy {POLICY}</p>
            </details>
          </div>
        </div>
      </>}
      {tab === 'discover' && <>
        <section className="page-intro"><div><div className="eyebrow">FIND A TENDER</div><h1>Discover procurements</h1><p>Look up government notices and open available evidence from the archive.</p></div></section>
        <div className="standalone"><Lookup key={lookupOcid ?? 'blank'} initial={lookupOcid} onKnown={select} /></div>
      </>}
      {tab === 'verify' && <>
        <section className="page-intro"><div><div className="eyebrow">PORTABLE EVIDENCE</div><h1>Verify evidence</h1><p>Check an exported package and replay its comparison and approval binding.</p></div></section>
        <div className="standalone">
          <section className="panel import">
            <div className="panel-heading"><div><h2>Import an evidence package</h2><p>ClauseLatch JSON · up to 80 KB</p></div><Icon name="shield" size={24} /></div>
            <div className="upload" onDragOver={event => event.preventDefault()} onDrop={event => {
              event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void importOne(file);
            }}>
              <Icon name="upload" size={27} /><p>Drop a package here or choose a file.</p>
              <button className="button primary" onClick={() => fileInput.current?.click()}>Choose JSON file</button>
              <input type="file" ref={fileInput} accept=".json,application/json" hidden onChange={event => {
                const file = event.currentTarget.files?.[0];
                if (file) void importOne(file);
                event.currentTarget.value = '';
              }} />
            </div>
            {importError && <p className="inline-error" role="alert">{importFile} · {importError}</p>}
            {imported && <div className="import-result" role="status"><Tag tone="green" icon="shield">Verified and replayed</Tag>
              <h3>{imported.releases.current.id}</h3><p>{imported.releases.current.ocid} · {imported.comparison?.state ?? 'Single release'}</p>
              {imported.comparison?.impacts.map(impact => <p key={impact.code}><strong>{impact.title}</strong> · {impact.action}</p>)}
              <p>Signed fields verified with Primus. Local decision binding replayed as {statusNames[imported.decision.approval].toLowerCase()}.</p>
              <details><summary>Verification details</summary><p>Signer <code>{SIGNER}</code></p><p>Policy {imported.policy} · Capture {whenUtc.format(new Date(imported.releases.current.captured))}</p></details>
            </div>}
          </section>
        </div>
      </>}
    </main>
    <footer className="site-footer"><div className="shell"><span>ClauseLatch</span><span>Official procurement evidence · Primus zkTLS</span><a href="https://github.com/alaminvyn/clauselatch-primus" target="_blank" rel="noreferrer">Technical documentation <Icon name="upRight" size={13} /></a></div></footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
