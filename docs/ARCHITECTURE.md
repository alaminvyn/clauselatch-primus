# ClauseLatch architecture

## From official release to internal decision

1. The controlled capture reads a fixed Find a Tender OCDS release URL using the native Primus Core SDK 0.3.9 and MPC-TLS. The signed disclosure carries the request, extraction paths, method, production attestor signature and selected data.
2. The verifier reconstructs the signature digest and recovers the published Primus signer. It checks the exact URL, protocol, recipient, extraction paths, signed notice identity and publication time.
3. The revision engine compares verified releases from the reviewed pair. It normalizes offsets to UTC and compares exact decimal estimates as strings. Missing or unsigned values stay unknown. Currency changes are evaluated before a value delta can be interpreted.
4. The browser binds local sign-off to OCID, release ID, evidence digest, policy version, checklist version and review digest. Applying a material change invalidates the old approval. A non-material update suspends it pending an explicit review and reapproval. Edits advance the checklist version, including edits that return to an earlier set of answers.
5. An export carries the original proof envelopes, normalized releases, deterministic decision results and the local approval record. The verifier recomputes all derived values offline and rejects disagreement.

The application registry defines three reviewed release pairs. Official record packages establish the relationships. Selected-field proofs bind release identities and publication timestamps. The capture timestamps record when the source was read. The Manchester baseline was captured after its amendment, and the signed publication timestamps establish notice order. A UK12 release with signed lot and award linkage scopes the cancellation to that lot. Procurement-wide cancellation requires a signed procurement-wide status. [Find a Tender publication guidance](https://www-tpp.find-tender.service.gov.uk/Notice/Attachment/A-1344#page=90)

## Deployment

React and TypeScript render the workspace on Vercel Hobby. The only public server function fetches read-only official record discovery data. The app and standalone CLI share the same proof verification and receipt logic. Both Manchester proofs came from native MPC-TLS on Vercel Hobby with Node 24 on Linux x64. The current ClauseLatch backend captured the baseline with server-side Vercel Secrets. The earlier proofs still verify against the same production signer after the credential migration. The public app serves the archive without a capture endpoint. [Evidence archive and provenance](../evidence/README.md)
