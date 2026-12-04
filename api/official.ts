import type { IncomingMessage, ServerResponse } from 'node:http';
import { OCID, NOTICE, recordUrl } from '../shared/catalog.ts';

export type Discovery = {
  ocid: string; checkedAt: string;
  notices: { id: string; title: string | null; buyer: string | null; published: string;
    tags: string[]; status: string | null; deadline: string | null }[];
};

type Result = { value: Discovery; expires: number };
const cached = new Map<string, Result>();
const inflight = new Map<string, Promise<Discovery>>();
const object = (x: unknown): Record<string, unknown> =>
  x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {};
const label = (x: unknown) => typeof x === 'string' ? x.slice(0, 240) : null;
const date = (x: unknown) => typeof x === 'string' && x.length < 40 && Number.isFinite(Date.parse(x))
  ? new Date(Date.parse(x)).toISOString() : null;

async function cappedJson(response: Response) {
  const length = Number(response.headers.get('content-length') ?? 0);
  if (!response.body || length > 2_000_000) throw Error('Official response exceeds the lookup limit.');
  const stream = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let content = '';
  try {
    while (true) {
      const { value, done } = await stream.read();
      if (done) break;
      size += value.length;
      if (size > 2_000_000) throw Error('Official response exceeds the lookup limit.');
      content += decoder.decode(value, { stream: true });
    }
    return JSON.parse(content + decoder.decode()) as unknown;
  } finally {
    await stream.cancel().catch(() => {});
  }
}

export async function officialLookup(ocid: string): Promise<Discovery> {
  if (!OCID.test(ocid)) throw Error('Invalid procurement identifier.');
  const response = await fetch(recordUrl(ocid), {
    headers: { Accept: 'application/json' },
    redirect: 'error', signal: AbortSignal.timeout(6500),
  });
  if (response.status === 404) throw Error('Procurement was not found.');
  if (!response.ok) throw Error('Official register unavailable.');
  const document = object(await cappedJson(response));
  const record = Array.isArray(document.records) ? object(document.records[0]) : {};
  if (record.ocid !== ocid || !Array.isArray(record.releases) || record.releases.length > 256) {
    throw Error('Unexpected official record response.');
  }
  const notices: Discovery['notices'] = [];
  for (const raw of record.releases) {
    const release = object(raw);
    const published = date(release.date);
    if (release.ocid !== ocid || typeof release.id !== 'string' || !NOTICE.test(release.id) || !published) continue;
    const tender = object(release.tender);
    notices.push({
      id: release.id, title: label(tender.title), buyer: label(object(release.buyer).name),
      published, tags: Array.isArray(release.tag) ? release.tag.filter((t): t is string => typeof t === 'string').slice(0, 6) : [],
      status: label(tender.status), deadline: date(object(tender.tenderPeriod).endDate),
    });
  }
  if (!notices.length) throw Error('No supported official notices were returned.');
  notices.sort((a, b) => a.published.localeCompare(b.published) || a.id.localeCompare(b.id));
  return { ocid, checkedAt: new Date().toISOString(), notices };
}

export default async function official(req: IncomingMessage, res: ServerResponse) {
  function send(status: number, body: unknown) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', status === 200 ? 'public, s-maxage=90, stale-while-revalidate=90' : 'no-store');
    res.end(JSON.stringify(body));
  }
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(405, { error: 'Method unavailable.' }); }
  if (!req.url || req.url.length > 160) return send(400, { error: 'Use a valid Find a Tender OCID.' });
  const query = new URL(req.url, 'https://clauselatch.vercel.app').searchParams;
  const ocid = query.get('ocid');
  if (query.size !== 1 || !ocid || !OCID.test(ocid)) return send(400, { error: 'Use a valid Find a Tender OCID.' });
  const now = Date.now();
  const hit = cached.get(ocid);
  if (hit && hit.expires > now) return send(200, hit.value);
  let pending = inflight.get(ocid);
  if (!pending) {
    if (inflight.size >= 6) return send(503, { error: 'Register lookup is busy. Try again shortly.' });
    pending = officialLookup(ocid).then(value => {
      cached.delete(ocid);
      if (cached.size >= 96) cached.delete(cached.keys().next().value!);
      cached.set(ocid, { value, expires: Date.now() + 90_000 });
      return value;
    }).finally(() => inflight.delete(ocid));
    inflight.set(ocid, pending);
  }
  try {
    send(200, await pending);
  } catch (error) {
    const missing = error instanceof Error && error.message === 'Procurement was not found.';
    send(missing ? 404 : 502, { error: missing ? 'Procurement was not found.' : 'Official register lookup is unavailable.' });
  }
}
