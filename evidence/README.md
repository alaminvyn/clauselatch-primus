# ClauseLatch proof archive

These six original Primus native MPC-TLS attestations authenticate selected fields for three historical Find a Tender comparisons. The proof files preserve their signed data and timestamps.

| Procurement | Earlier release | Later release | Verified change |
| --- | --- | --- | --- |
| Northern Ireland Housing Executive | [011331-2026](011331-2026.primus.json) | [017981-2026](017981-2026.primus.json) | Submission deadline extended by three days. |
| Mid and South Essex NHS Foundation Trust | [071377-2025](071377-2025.primus.json) | [014615-2026](014615-2026.primus.json) | UK12 award cancellation for lot 1. Missing later values remain unknown. |
| Manchester City Council | [009845-2026](009845-2026.primus.json) | [014535-2026](014535-2026.primus.json) | Submission deadline extended from 11 March 2026 at 11:00 GMT to 1 April 2026 at 11:00 BST. The GBP 750,000 estimate stayed the same. |

The Manchester baseline and amendment are consecutive in the official OCDS record. Their signed identifiers share the same procurement, buyer and tender reference. They were published on 4 and 17 February 2026, respectively. Both were captured on Vercel Hobby. The baseline was captured using the current ClauseLatch backend on 4 December 2026 at 04:37:09.025 UTC. The amendment was captured earlier that day at 03:59:42.269 UTC. Capture time records when Primus fetched a release. The comparison follows publication time. [Official Manchester record](https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-06469e) · [Baseline observation](manchester-baseline-capture.json) · [Amendment observation](hosted-capture.json)

Run `pnpm verify` from the repository root to recover the pinned production signer and verify every proof without application credentials. Each comparison covers selected signed fields and leaves the procurement's current state unconfirmed.
