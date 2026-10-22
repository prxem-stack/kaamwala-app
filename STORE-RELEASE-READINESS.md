# KaamWala store release readiness — 22 October 2026

Status: NOT READY FOR STORE SUBMISSION. Listing copy is drafted in `STORE-LISTING-DRAFT.md`.

## Completed in this source snapshot

- Fixed local account-data retention after successful server-side account deletion: the account-scoped offline write queue and active token-scope API response caches are removed, and the shared cache index is updated.
- Updated the source privacy page to disclose this deletion behavior.
- Prepared English Play and App Store descriptions and a seven-screen screenshot storyboard for each store.
- TypeScript check: passed. Expo lint: passed.
- Live public policy, deletion, support and community-guidelines URLs returned HTTP 200; GitHub Pages root returned HTTP 200.

## Must finish before upload

1. Resolve the product identity using the actual app records in both stores. Current Expo source IDs are `com.emergent.authportal.jkp8gx`; archived Apple build 2 and Android build 2 use `com.premharsh.kaamwala`; Android build 3 is `com.emergent.authportal.jkp8gx`. Never upload across identities.
2. Move source to the requested external SSD and build fresh monotonic release versions from the exact source that contains the deletion fix. The source snapshot is not a Git checkout; the private GitHub PR/source branch must be reconciled before release.
3. Run full Android and iOS release-device smoke tests after rebuild: sign-in as customer/worker, discovery, post, bid, chat, image/location permissions, offline cached reads and queued writes/sync, account deletion and local purge, report/block, ads/privacy choices and recovery.
4. Capture seven distinct screenshots per store from the rebuilt app with test accounts. Current assets are only one iPhone capture, one iPad capture and two distinct Android captures; do not use these as a seven-image final set.
5. Recheck data declarations, age rating, ads, UGC moderation/report workflow, reviewer credentials, screenshots, support email and account-deletion flows in each correct store record.
6. Verify store review outcomes and any required Google Play testing eligibility. Approval is required before public distribution.

## Storage and source state

At check time the external SSD was not mounted under `/Volumes`; only Recovery was visible. The source snapshot is at `/Users/prxem/.codex/.chatgpt-projects/g-p-6a68a5f9e67c8191ab26c7c26925294b/kaamwala-source`, has about 4.2 GB of frontend node_modules, is not a Git checkout, and has pre-existing large build output. No new store binaries or screenshots were generated in this run.
