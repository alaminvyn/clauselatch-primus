export const FTS = 'https://www.find-tender.service.gov.uk';
export const OCID = /^ocds-h6vhtk-[a-f0-9]{6}$/;
export const NOTICE = /^\d{6}-20\d{2}$/;

export const cases = [
  {
    ocid: 'ocds-h6vhtk-064b01', short: 'Northern Ireland Housing Executive',
    title: 'Commercial Dispute Resolution Solicitors', region: 'Northern Ireland',
    labels: ['Deadline extension', 'UK4'], before: '011331-2026', after: '017981-2026',
  },
  {
    ocid: 'ocds-h6vhtk-059f5b', short: 'Mid and South Essex NHS Foundation Trust',
    title: 'Maintenance of Network Structured Cabling', region: 'East of England',
    labels: ['Lot 1 cancellation', 'UK12'], before: '071377-2025', after: '014615-2026',
  },
  {
    ocid: 'ocds-h6vhtk-06469e', short: 'Manchester City Council',
    title: 'Office Relocation and Furniture Recycling Services', region: 'North West',
    labels: ['Verified record', 'UK4'], before: '009845-2026', after: '014535-2026',
  },
] as const;

export type Case = typeof cases[number];

export const profiles: Record<string, { ocid: string; index: number; tag: string; previous?: string; lot?: boolean }> = {
  '011331-2026': { ocid: cases[0].ocid, index: 1, tag: 'tender' },
  '017981-2026': { ocid: cases[0].ocid, index: 1, tag: 'tenderUpdate', previous: '011331-2026' },
  '071377-2025': { ocid: cases[1].ocid, index: 1, tag: 'tenderUpdate', lot: true },
  '014615-2026': { ocid: cases[1].ocid, index: 0, tag: 'tenderCancellation', previous: '071377-2025', lot: true },
  '009845-2026': { ocid: cases[2].ocid, index: 2, tag: 'tender' },
  '014535-2026': { ocid: cases[2].ocid, index: 2, tag: 'tenderUpdate', previous: '009845-2026' },
};

export function profile(id: string) {
  if (!NOTICE.test(id) || !Object.hasOwn(profiles, id)) throw Error('Unsupported signed release.');
  return profiles[id];
}

export const releaseUrl = (id: string) => FTS + '/api/1.0/ocdsReleasePackages/' + id;
export const recordUrl = (ocid: string) => FTS + '/api/1.0/ocdsRecordPackages/' + ocid;
