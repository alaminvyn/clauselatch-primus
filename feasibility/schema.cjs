'use strict';

const BASE = 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages/';
const RELEASES = {
  '011331-2026': { ocid: 'ocds-h6vhtk-064b01', documentIndex: 1 },
  '017981-2026': { ocid: 'ocds-h6vhtk-064b01', documentIndex: 1, previous: '011331-2026' },
  '009845-2026': { ocid: 'ocds-h6vhtk-06469e', documentIndex: 2 },
  '014535-2026': { ocid: 'ocds-h6vhtk-06469e', documentIndex: 2, previous: '009845-2026' },
  '010579-2026': { ocid: 'ocds-h6vhtk-06492a', documentIndex: 3 },
  '017769-2026': { ocid: 'ocds-h6vhtk-06492a', documentIndex: 3, previous: '010579-2026' },
  '071377-2025': { ocid: 'ocds-h6vhtk-059f5b', documentIndex: 1, lastTender: true },
  '014615-2026': { ocid: 'ocds-h6vhtk-059f5b', documentIndex: 0, previous: '071377-2025', termination: true },
};

function releaseSpec(id) {
  if (!Object.hasOwn(RELEASES, id)) throw new Error('Release is outside the feasibility allowlist');
  const release = RELEASES[id];
  const documentPath = 'tender.documents[' + release.documentIndex + ']';
  const fields = {
    ocid: 'ocid',
    releaseId: 'id',
    published: 'date',
    tag: 'tag[0]',
    ...(release.termination ? {} : { buyer: 'buyer.id' }),
    tenderId: 'tender.id',
    noticeId: documentPath + '.id',
    noticeType: documentPath + '.noticeType',
    ...(release.termination ? {} : {
      deadline: 'tender.tenderPeriod.endDate',
      amount: 'tender.value.amount',
      currency: 'tender.value.currency',
    }),
    status: 'tender.status',
    ...(release.termination ? {
      lotId: 'tender.lots[0].id',
      lotStatus: 'tender.lots[0].status',
      awardStatus: 'awards[0].status',
      awardLotId: 'awards[0].relatedLots[0]',
    } : { electronicSubmission: 'tender.submissionTerms.electronicSubmissionPolicy' }),
  };
  if (release.lastTender) {
    fields.lotId = 'tender.lots[0].id';
    fields.lotStatus = 'tender.lots[0].status';
  }
  if (release.previous && !release.termination) fields.amendmentId = 'tender.amendments[0].id';
  const rules = Object.entries(fields).map(([keyName, suffix]) => ({
    keyName, parseType: 'json', parsePath: '$.releases[0].' + suffix,
  }));
  return { ...release, url: BASE + id, rules };
}

module.exports = { releaseSpec };
