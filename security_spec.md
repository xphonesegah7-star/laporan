# Security Specification — KasDraft Firestore Rules

## 1. Data Invariants
1. **User Isolation & PII Protection**: `/users/{userId}` can only be read, created, or updated by the authenticated verified owner (`request.auth.uid == userId`). Blanket `list` queries on `/users` are strictly denied.
2. **Budget Ownership**: Every `/budgets/{budgetId}` document must have `ownerId == request.auth.uid` on creation and cannot change `ownerId` or `createdAt` on update.
3. **Master Gate on Subcollection Entries**: Every single-document operation (`get`, `create`, `update`, `delete`) on `/budgets/{budgetId}/entries/{entryId}` must verify that the parent `/budgets/{budgetId}` exists and belongs to `request.auth.uid`.
4. **Draft-First Entry State Machine**: Newly created entries MUST start with `entryStatus == 'draft'` and `reportId == ''`. Once finalized (`entryStatus == 'reported'`), entries are locked against modification or deletion.
5. **Atomic Report Finalization**: Transitioning an entry to `entryStatus == 'reported'` requires a valid `reportId` whose `/reports/{reportId}` document exists in the same atomic batch (`existsAfter(...)`).
6. **Immutable Report Archive**: `/reports/{reportId}` documents are append-only (`status == 'finalized'`) and forbid `update` or `delete`.
7. **Server Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.
8. **Secure List Queries**: Every `allow list` rule enforces `resource.data.ownerId == request.auth.uid` with zero `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Budget Create**: Creating `/budgets/b1` with `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`. Expected: `PERMISSION_DENIED`.
2. **Ghost / Shadow Field Injection**: Creating `/budgets/b1/entries/e1` with all valid fields plus `"isApproved": true`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Bypass**: Attempting to write `/budgets/b1` when `request.auth.token.email_verified == false`. Expected: `PERMISSION_DENIED`.
4. **Path Variable ID Poisoning**: Attempting to write `/budgets/bad..id$$$/entries/e1` or a 300-char ID string. Expected: `PERMISSION_DENIED`.
5. **State Shortcutting on Entry Create**: Creating `/budgets/b1/entries/e1` directly with `entryStatus: "reported"` instead of `"draft"`. Expected: `PERMISSION_DENIED`.
6. **Orphaned Entry Create**: Creating `/budgets/nonexistent/entries/e1` where parent budget does not exist. Expected: `PERMISSION_DENIED`.
7. **Terminal State Tampering**: Updating an entry where `existing().entryStatus == "reported"` to change `amount` or revert to `"draft"`. Expected: `PERMISSION_DENIED`.
8. **Report Finalization Without Atomic Batch**: Updating an entry to `entryStatus: "reported"` with `reportId: "fake-report"` when `/reports/fake-report` does not exist after write. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating an entry with `createdAt` backdated by 10 days (`createdAt != request.time`). Expected: `PERMISSION_DENIED`.
10. **Denial-of-Wallet Oversized String**: Creating an entry with `description` of 10,000 characters (`> 300`). Expected: `PERMISSION_DENIED`.
11. **PII Cross-User Read**: Authenticated user A calling `get` on `/users/userB` or `list` on `/users`. Expected: `PERMISSION_DENIED`.
12. **Report Archive Tampering**: Updating or deleting `/reports/r1` after finalization. Expected: `PERMISSION_DENIED`.
