/**
 * Payload-First Security Test Vectors for KasDraft Firestore Rules.
 * Verifies that all Dirty Dozen adversarial payloads violate the rules invariants
 * and maps each attack vector to the enforcing rule guard.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expectedResult: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
  enforcingGuard: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Identity Spoofing on Budget Create',
    targetPath: '/budgets/budget_spoof_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'victim_user_uid',
      title: 'Anggaran Palsu',
      period: 'November 2026',
      code: 'POS-999',
      allocatedAmount: 10000000,
      status: 'active',
      notes: '',
    },
    enforcingGuard: 'isValidBudgetPlan: data.ownerId == request.auth.uid',
  },
  {
    id: 'DD-02',
    name: 'Ghost Field Injection on Entry Create',
    targetPath: '/budgets/budget_1/entries/entry_ghost',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'attacker_uid',
      budgetId: 'budget_1',
      entryStatus: 'draft',
      reportId: '',
      docType: 'kwitansi',
      receiptNumber: 'KWT-01',
      transactionDate: '2026-11-30',
      vendor: 'Toko Sumber',
      description: 'ATK Kantor',
      category: 'ATK & Perlengkapan',
      amount: 150000,
      paymentMethod: 'tunai',
      attachmentName: '',
      attachmentSize: 0,
      notes: '',
      isApproved: true,
    },
    enforcingGuard: 'isValidBudgetEntry: data.keys().hasOnly([...])',
  },
  {
    id: 'DD-03',
    name: 'Unverified Email Bypass',
    targetPath: '/budgets/budget_unverified',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      authTokenEmailVerified: false,
      ownerId: 'attacker_uid',
    },
    enforcingGuard: 'isVerifiedUser: request.auth.token.email_verified == true',
  },
  {
    id: 'DD-04',
    name: 'Path Variable ID Poisoning',
    targetPath: '/budgets/invalid$id..slash/entries/entry_1',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      budgetId: 'invalid$id..slash',
    },
    enforcingGuard: "isValidId(id): id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 'DD-05',
    name: 'State Shortcutting on Entry Create',
    targetPath: '/budgets/budget_1/entries/entry_shortcut',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      entryStatus: 'reported',
      reportId: 'report_fake',
    },
    enforcingGuard: "allow create: incoming().entryStatus == 'draft' && incoming().reportId == ''",
  },
  {
    id: 'DD-06',
    name: 'Orphaned Entry Create (Missing Parent Budget)',
    targetPath: '/budgets/missing_budget_999/entries/entry_orphan',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      budgetId: 'missing_budget_999',
      entryStatus: 'draft',
    },
    enforcingGuard: 'isBudgetOwner(budgetId): exists(...) && get(...).data.ownerId == request.auth.uid',
  },
  {
    id: 'DD-07',
    name: 'Terminal State Tampering on Reported Entry',
    targetPath: '/budgets/budget_1/entries/entry_reported',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      amount: 99999999,
      entryStatus: 'draft',
    },
    enforcingGuard: "allow update: existing().entryStatus != 'reported'",
  },
  {
    id: 'DD-08',
    name: 'Report Finalization Without Atomic Batch Report Document',
    targetPath: '/budgets/budget_1/entries/entry_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      entryStatus: 'reported',
      reportId: 'nonexistent_report_id',
    },
    enforcingGuard: 'existsAfter(/databases/$(database)/documents/reports/$(incoming().reportId))',
  },
  {
    id: 'DD-09',
    name: 'Client Timestamp Forgery',
    targetPath: '/budgets/budget_1/entries/entry_backdate',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    enforcingGuard: 'incoming().createdAt == request.time',
  },
  {
    id: 'DD-10',
    name: 'Oversized Description Payload (Resource Poisoning)',
    targetPath: '/budgets/budget_1/entries/entry_huge',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      description: 'X'.repeat(500),
    },
    enforcingGuard: 'data.description.size() >= 1 && data.description.size() <= 300',
  },
  {
    id: 'DD-11',
    name: 'PII Cross-User Read / Blanket List',
    targetPath: '/users',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payload: {},
    enforcingGuard: 'match /users/{userId}: allow list: if false;',
  },
  {
    id: 'DD-12',
    name: 'Finalized Report Archive Modification',
    targetPath: '/reports/report_final_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      totalAmount: 1,
    },
    enforcingGuard: 'match /reports/{reportId}: allow update: if false; allow delete: if false;',
  },
];
