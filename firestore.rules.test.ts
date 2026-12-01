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
    name: 'Workspace Owner Mutation on Budget Update',
    targetPath: '/budgets/budget_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'hijacked_workspace_id',
      title: 'Anggaran Diubah',
    },
    enforcingGuard: 'allow update: incoming().ownerId == existing().ownerId',
  },
  {
    id: 'DD-02',
    name: 'Ghost Field Injection on Entry Create',
    targetPath: '/budgets/budget_1/entries/entry_ghost',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'ruang-kerja-utama',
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
    name: 'Invalid Workspace Owner ID Format',
    targetPath: '/budgets/budget_bad_owner',
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'invalid workspace id$$',
    },
    enforcingGuard: "isValidBudgetPlan: isValidId(data.ownerId)",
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
    enforcingGuard: 'isBudgetBelongsToOwner(budgetId, incoming().ownerId)',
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
    enforcingGuard: "allow update: existing().entryStatus != 'reported' (unless parent report deleted)",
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
    name: 'Blocked Users Collection Access',
    targetPath: '/users',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    payload: {},
    enforcingGuard: 'match /users/{userId}: allow read, write: if false;',
  },
  {
    id: 'DD-12',
    name: 'Finalized Report Financial Tampering',
    targetPath: '/reports/report_final_1',
    operation: 'update',
    expectedResult: 'PERMISSION_DENIED',
    payload: {
      totalAmount: 1,
    },
    enforcingGuard: 'allow update: incoming().totalAmount == existing().totalAmount && affectedKeys().hasOnly([...])',
  },
];
