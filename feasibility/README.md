# ClauseLatch feasibility evidence

This report preserves the initial verification results. The current archive contains six signed proofs across three comparisons. [Current evidence archive](../evidence/README.md)

Four native MPC-TLS attestations from the official Find a Tender API cover two historical procurement changes. Primus Core SDK `0.3.9` generated and verified the proofs. The replay independently recovers the production signer `0x5Ed3176045F68617B0958a61ac1868875C98C14d` and checks the exact signed HTTPS request, JSON paths, and field bindings. [Primus Core SDK](https://github.com/primus-labs/zktls-core-sdk) · [Primus verification reference](https://github.com/primus-labs/zktls-att-verification) · [GOV.UK OCDS documentation](https://www.gov.uk/government/publications/open-contracting)

## Verified cases

| Procurement | Releases | Authenticated result |
| --- | --- | --- |
| Northern Ireland Housing Executive · Commercial Dispute Resolution Solicitors | [011331-2026](https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages/011331-2026) → [017981-2026](https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages/017981-2026) | UK4 deadline extended by three days, from 3 March 2026 at 15:00 UTC to 6 March 2026 at 15:00 UTC. The estimated value stayed at GBP 970,000. |
| Mid and South Essex NHS Foundation Trust · Maintenance of Network Structured Cabling | [071377-2025](https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages/071377-2025) → [014615-2026](https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages/014615-2026) | The last UK4 update showed lot 1 as active. The UK12 termination signed an award status of `cancelled` for lot 1. The tender-level status changed from `active` to `complete`. The later deadline, value, currency and electronic submission policy are unknown in this evidence. |

The official record package for each procurement establishes the reviewed pair and its place in the publisher's history. The proofs authenticate each release's bound fields, including its OCID, release ID, publication time, tender reference and notice type. The replay uses the two reviewed pairs and does not establish that a pair is the latest or that the full history is authenticated. The UK12 decision covers the signed lot. Its release omits a buyer field, so the pair's termination is bound by the signed OCID, tender reference and lot linkage. [Northern Ireland record](https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-064b01) · [Mid and South Essex record](https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-059f5b)

Manchester `ocds-h6vhtk-06469e` and Sutton/Kingston `ocds-h6vhtk-06492a` were verified against the official API for discovery. Their UK4 deadline updates were corroborated by release type and official chronology. The trial captures focused on the two cases in the table. [Manchester record](https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-06469e) · [Sutton and Kingston record](https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-06492a)

## Replay

From this directory, using Node 24 and pnpm 11:

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm replay
```

After installing the pinned dependency, replay runs offline with no Primus application credentials. The unchanged [Primus proof JSON files](evidence/) preserve their signed timestamps. [Replay output](evidence/replay.json) records the verified values, review decisions and 12 rejection checks. Those checks mutate copies of real proofs or challenge their ordering. Two independent runs produced byte-identical output. [File checksums](evidence/SHA256SUMS)
