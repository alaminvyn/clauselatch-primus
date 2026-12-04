# ClauseLatch technical test report

## Genuine integration

| Release | Environment | Signed capture time in UTC |
| --- | --- | --- |
| 011331-2026 | Native MPC-TLS, local | 4 Dec 2026 03:41:46.612 |
| 017981-2026 | Native MPC-TLS, local | 4 Dec 2026 03:42:55.846 |
| 071377-2025 | Native MPC-TLS, local | 4 Dec 2026 03:44:03.171 |
| 014615-2026 | Native MPC-TLS, local | 4 Dec 2026 03:44:26.719 |
| 014535-2026 | Native MPC-TLS, Vercel Hobby, Linux x64 Node 24, iad1 | 4 Dec 2026 03:59:42.269 |

The Primus SDK and independent verifier accepted all five signatures. The hosted request completed in 13.741 seconds after a separate unauthenticated request was rejected with HTTP 401. [Evidence archive](../evidence/) · [Hosted capture observation](../evidence/hosted-capture.json)

## Automated and browser testing

- Seven Node test cases passed. They cover genuine archive verification, deadline normalization, lot scope, signed field tampering, a valid signature from an unauthorized signer, stale and duplicate evidence, approval invalidation and reapproval, checklist version replay, and edited or oversized receipt rejection. The synthetic policy case exercises non-material updates, a newly introduced field, currency and value rules, and procurement-wide cancellation. It does not represent a government release.
- Anonymous Brave on desktop verified the deployed app, official register lookup, approval and reapproval, refresh persistence, evidence export and import, tampered package rejection and preparation stopping for the affected lot. A 390 px mobile browser completed the amendment interaction and had no horizontal page overflow.
- The optional operator tooling passed its dry run. The genuine hosted evidence came from the dedicated native MPC-TLS fixture. The optional CLI was not used to generate an additional proof.
