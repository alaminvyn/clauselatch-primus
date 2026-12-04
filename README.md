# ClauseLatch

**Verifiable Procurement Change Control**

ClauseLatch helps suppliers review changes to public procurement notices and bind their internal bid preparation decisions to the exact official evidence they used. Native Primus zkTLS captures authenticate selected Find a Tender fields. A material amendment invalidates the earlier local approval and requires a fresh review and sign-off.

[Open ClauseLatch](https://clauselatch.vercel.app/) · [User guide](docs/USER_GUIDE.md) · [Architecture](docs/ARCHITECTURE.md) · [Security and limitations](docs/SECURITY.md) · [Test report](docs/TEST_REPORT.md) · [Product overview](docs/ClauseLatch.pdf)

## Verified examples

| Case | Evidence | Outcome |
| --- | --- | --- |
| Northern Ireland Housing Executive | [11,331 original](evidence/011331-2026.primus.json) and [17,981 amendment](evidence/017981-2026.primus.json) | The deadline moved from 3 March to 6 March 2026 at 15:00 UTC. The signed GBP 970,000 estimate stayed the same. |
| Mid and South Essex NHS Foundation Trust | [71,377 UK4](evidence/071377-2025.primus.json) and [14,615 UK12](evidence/014615-2026.primus.json) | The signed cancellation affects the award for lot 1. The later deadline, amount and currency are unknown in the selected evidence. |
| Manchester City Council | [009845-2026 baseline](evidence/009845-2026.primus.json) and [014535-2026 amendment](evidence/014535-2026.primus.json) | The deadline moved from 11 March 2026 at 11:00 GMT to 1 April 2026 at 11:00 BST. The signed GBP 750,000 estimate stayed the same. |

[Evidence archive and capture provenance](evidence/README.md)

## Run and verify

Use Node 24 and pnpm 11. On macOS the native build tool needs a standalone Node installation that can load third-party native extensions.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
pnpm test
pnpm build
pnpm verify
pnpm verify /path/to/ClauseLatch-evidence.json
```

The release archive and standalone verifier work without a wallet or a Primus account. The production app offers official register lookup, historical workspace replay, and independent evidence verification. A maintainer captures and publishes signed archive entries through the [operator workflow](operator/README.md). The public application offers no visitor-triggered attestation endpoint.

Find a Tender open data is used under the Open Government Licence v3.0. [Find a Tender Open Contracting documentation](https://www.gov.uk/government/publications/open-contracting) · [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
