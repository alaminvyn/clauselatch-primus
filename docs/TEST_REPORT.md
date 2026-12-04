# ClauseLatch technical test report

## Genuine integration

| Release | Environment | Signed capture time in UTC |
| --- | --- | --- |
| 011331-2026 | Native MPC-TLS, local | 4 Dec 2026 03:41:46.612 |
| 017981-2026 | Native MPC-TLS, local | 4 Dec 2026 03:42:55.846 |
| 071377-2025 | Native MPC-TLS, local | 4 Dec 2026 03:44:03.171 |
| 014615-2026 | Native MPC-TLS, local | 4 Dec 2026 03:44:26.719 |
| 014535-2026 | Native MPC-TLS, Vercel Hobby, Linux x64 Node 24, iad1 | 4 Dec 2026 03:59:42.269 |
| 009845-2026 | Native MPC-TLS, Vercel Hobby, Linux x64 Node 24, iad1, ClauseLatch backend | 4 Dec 2026 04:37:09.025 |

The Primus SDK and independent verifier accepted all six signatures. The two Manchester captures completed in 13.741 and 13.620 seconds. Unauthenticated preflights were rejected with HTTP 401. The government record confirms the baseline and amendment are consecutive releases with the same OCID, buyer and tender reference. The comparison uses signed publication order and classifies the extension as material. Both original capture timestamps are preserved. [Evidence archive](../evidence/README.md) · [Official Manchester record](https://www.find-tender.service.gov.uk/api/1.0/ocdsRecordPackages/ocds-h6vhtk-06469e)

## Dependency and build verification

- Frozen installs and advisory scans covered the app, operator and standalone replay. Each tree resolves `ws@8.23.1`. The operator's native build resolves `tar@8.1.2`. All three reported zero critical, high or moderate npm advisories and one shared low-severity elliptic signing advisory. [Security and trust limits](SECURITY.md)
- The app compiled with Node 24. On macOS arm64, the operator fetched and validated official Node headers, rebuilt and loaded the Primus 0.3.9 addon. The unchanged six archive files passed verification with the SDK and the independent verifier.

## Automated and browser testing

- Seven Node test cases passed. They cover genuine archive verification, Manchester comparison and receipt replay, deadline normalization, lot scope, signed field tampering, a valid signature from an unauthorized signer, stale and duplicate evidence, approval invalidation and reapproval, checklist version replay, and edited or oversized receipt rejection. The synthetic policy case exercises non-material updates, a newly introduced field, currency and value rules, and procurement-wide cancellation. It does not represent a government release.
- Anonymous Brave on desktop verified the deployed app, official register lookup, approval and reapproval, refresh persistence, evidence export and import, tampered package rejection and preparation stopping for the affected lot. A 390 px mobile browser completed the amendment interaction and had no horizontal page overflow.
- The final browser build verified the aligned workspace, centered Discover and Verify Evidence layouts, and Manchester receipt export and replay at 1600 px, 2080 px and 390 px.
- Targeted Brave regression testing at 1600 px and 390 px checked keyboard and touch selection of archived examples, invalid OCIDs, unverified discovery labels, opening a signed case and desktop receipt replay.
- The optional operator tooling passed its dry run. The genuine hosted evidence came from the dedicated native MPC-TLS fixture. The optional CLI was not used to generate an additional proof.
