# Security Specification — KasDraft Firestore Rules (Direct Workspace Mode)

## 1. Data Invariants
1. **Strict No-PII / Users Lock**: `/users/{userId}` and any unmapped collections are strictly denied (`allow read, write: if false`).
2. **Workspace & Schema Integrity**: Every `/budgets/{budgetId}` document must pass `isValidBudgetPlan()`, start with `status == 'active'`, and preserve immutable `ownerId` and `createdAt` on update.
3. **Master Gate on Subcollection Entries**: Every single-document operation (`get`, `create`, `update`, `delete`) on `/budgets/{budgetId}/entries/{entryId}` must verify via `exists()`/`get()` that the parent `/budgets/{budgetId}` exists and shares the same `ownerId`.
4. **Draft-First Entry State Machine**: Newly created entries MUST start with `entryStatus == 'draft'` and `reportId == ''`. Once finalized (`entryStatus == 'reported'`), entries cannot have their amounts/details edited and can only revert to `'verified'` atomically when the parent `/reports/{reportId}` is deleted.
5. **Atomic Report Finalization & Reversion**: Transitioning an entry to `entryStatus == 'reported'` requires a valid `reportId` whose `/reports/{reportId}` exists in the same atomic batch (`existsAfter` + `getAfter`), and reverting requires `!existsAfter`.
6. **Report Financial Immutability**: `/reports/{reportId}` updates are restricted to metadata fields (`reportNumber`, `title`, `period`, `preparerName`, `approverName`, `notes`); `totalAmount`, `itemCount`, `budgetId`, `ownerId`, `status`, and `createdAt` remain immutable.
7. **Server Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.
8. **Bounded Query Rules**: `allow list` rules validate `resource.data.ownerId` type and length without `get()` or `exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Workspace Owner Mutation on Update**: Updating `/budgets/b1` to change `ownerId` to another value. Expected: `PERMISSION_DENIED`.
2. **Ghost / Shadow Field Injection**: Creating `/budgets/b1/entries/e1` with all valid fields plus `"isApproved": true`. Expected: `PERMISSION_DENIED`.
3. **Invalid Workspace ID Format**: Writing `/budgets/b1` with `ownerId: "bad id $%"`. Expected: `PERMISSION_DENIED`.
4. **Path Variable ID Poisoning**: Attempting to write `/budgets/bad..id$$$/entries/e1` or a 300-char ID string. Expected: `PERMISSION_DENIED`.
5. **State Shortcutting on Entry Create**: Creating `/budgets/b1/entries/e1` directly with `entryStatus: "reported"` instead of `"draft"`. Expected: `PERMISSION_DENIED`.
6. **Orphaned Entry Create**: Creating `/budgets/nonexistent/entries/e1` where parent budget does not exist. Expected: `PERMISSION_DENIED`.
7. **Terminal State Tampering**: Updating an entry where `existing().entryStatus == "reported"` to change `amount` or revert to `"draft"` without deleting the parent report. Expected: `PERMISSION_DENIED`.
8. **Report Finalization Without Atomic Batch**: Updating an entry to `entryStatus: "reported"` with `reportId: "fake-report"` when `/reports/fake-report` does not exist after write. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating an entry with `createdAt` backdated by 10 days (`createdAt != request.time`). Expected: `PERMISSION_DENIED`.
10. **Denial-of-Wallet Oversized String**: Creating an entry with `description` of 10,000 characters (`> 300`). Expected: `PERMISSION_DENIED`.
11. **Denied Users Collection Access**: Attempting `get`, `list`, or `write` on `/users` or `/users/u1`. Expected: `PERMISSION_DENIED`.
12. **Report Archive Financial Tampering**: Updating `/reports/r1` to modify `totalAmount` or `itemCount`. Expected: `PERMISSION_DENIED`.
