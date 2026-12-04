# Operator capture

This optional CLI runs on a trusted host. The public app has no attestation endpoint.

Install the locked dependencies and compile the native addon with a standalone Node 24.15 or later 24.x installation. Run from the repository root.

```sh
pnpm --dir operator install --frozen-lockfile --ignore-scripts
pnpm --dir operator native
```

The lock pins the Primus SDK at 0.3.9. The build uses patched `tar` 8 with a scoped node-gyp compatibility patch for streamed Node headers. The header filter and checksum verification still apply.

For an approved release without archived evidence, use `node operator/capture.ts RELEASE_ID --dry-run` to check its profile without consuming Primus quota. All current profiles have archived proofs. To capture, load the dedicated application credentials into the server process environment and run the command without `--dry-run`. The supported release registry determines the only permissible URLs and signed fields. A successful proof is saved under the repository's ignored `.private/operator/` directory only after both official and independent verification.

The SQLite ledger permits one capture at a time and records attempted captures before contacting Primus. Its default limit is three attempts. A maintainer can set `CLAUSELATCH_ATTEMPT_CAP` from one to eight for this installation. Keep the same ledger when updating the checkout. Primus quota is checked separately. The CLI declines a release that already has a repository or local proof. Review and publish new evidence deliberately, with the matching release relationship and disclosure policy.
