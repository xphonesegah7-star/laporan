import React, { useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Archive,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  LogOut,
  Menu,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { BudgetFormPayload, BudgetModal } from './components/BudgetModal';
import { CategoryManagerModal } from './components/CategoryManagerModal';
import { EntryDetailModal } from './components/EntryDetailModal';
import { EntryEditModal, EntryEditPayload } from './components/EntryEditModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinalizeReportModal, FinalizeReportPayload } from './components/FinalizeReportModal';
import { PrintExportModal } from './components/PrintExportModal';
import { PrintReportSheet } from './components/PrintReportSheet';
import { DraftSubmitPayload, QuickDraftForm } from './components/QuickDraftForm';
import { ReceiptPreviewModal } from './components/ReceiptPreviewModal';
import { ReportEditModal, ReportUpdatePayload } from './components/ReportEditModal';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import {
  AppView,
  BUDGET_CATEGORIES,
  BudgetCategory,
  BudgetEntry,
  BudgetPlan,
  DOC_TYPE_LABELS,
  DocType,
  ENTRY_STATUS_LABELS,
  EntryStatus,
  FIELD_LIMITS,
  PAYMENT_METHOD_LABELS,
  ReportBatch,
} from './types';
import {
  PrintExportOptions,
  exportToExcel,
  exportToPdf,
  exportToWord,
} from './utils/documentExport';
import {
  clampString,
  createFirestoreId,
  formatRupiah,
  formatTanggalID,
  getTodayIsoDate,
} from './utils/format';
import { deleteReceiptFile, saveReceiptFile } from './utils/receiptStorage';

type DraftFilterTab = 'all' | 'draft' | 'verified' | 'reported';
type ReportScopeMode = 'ready_and_final' | 'final_only' | 'all_including_draft';

function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [budgets, setBudgets] = useState<BudgetPlan[]>([]);
  const [budgetsLoaded, setBudgetsLoaded] = useState(false);
  const [selectedBudgetId, setSelectedBudgetId] = useState<string>('');

  const [entries, setEntries] = useState<BudgetEntry[]>([]);
  const [entriesLoaded, setEntriesLoaded] = useState(false);
  const [reports, setReports] = useState<ReportBatch[]>([]);
  const [customCategories, setCustomCategories] = useState<BudgetCategory[]>([]);

  const [activeView, setActiveView] = useState<AppView>('drafts');
  const [showQuickForm, setShowQuickForm] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Filters & Selection
  const [statusFilter, setStatusFilter] = useState<DraftFilterTab>('all');
  const [docTypeFilter, setDocTypeFilter] = useState<'all' | DocType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const [reportScope, setReportScope] = useState<ReportScopeMode>('ready_and_final');

  // Modals & Action states
  const [isSaving, setIsSaving] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetPlan | null>(null);
  const [confirmDeleteBudget, setConfirmDeleteBudget] = useState<BudgetPlan | null>(null);
  const [editingEntry, setEditingEntry] = useState<BudgetEntry | null>(null);
  const [detailEntry, setDetailEntry] = useState<BudgetEntry | null>(null);
  const [previewingEntry, setPreviewingEntry] = useState<BudgetEntry | null>(null);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [finalizeCandidates, setFinalizeCandidates] = useState<BudgetEntry[]>([]);
  const [activeArchiveReport, setActiveArchiveReport] = useState<ReportBatch | null>(null);
  const [editingReport, setEditingReport] = useState<ReportBatch | null>(null);
  const [confirmDeleteReport, setConfirmDeleteReport] = useState<ReportBatch | null>(null);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<BudgetEntry | null>(null);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [printExportModalOpen, setPrintExportModalOpen] = useState(false);
  const [printUseFilteredDrafts, setPrintUseFilteredDrafts] = useState(false);
  const [printOptions, setPrintOptions] = useState<PrintExportOptions>({
    paperSize: 'a4',
    orientation: 'portrait',
    templateStyle: 'full',
    includeBudgetSummary: true,
    includeCategoryRecap: true,
    includeNotesColumn: false,
    includeSignatures: true,
    customTitle: '',
    preparerName: '',
    approverName: '',
  });

  const showNotice = (msg: string) => {
    setFeedbackMessage(msg);
  };

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(''), 4000);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  // 1. Auth State & User Profile Sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);

      if (currentUser) {
        const userRef = doc(db, 'users', currentUser.uid);
        try {
          const snap = await getDoc(userRef);
          const safeName = clampString(
            currentUser.displayName || currentUser.email?.split('@')[0] || 'Pengguna',
            FIELD_LIMITS.displayNameMax
          );
          const safeEmail = clampString(currentUser.email || '', FIELD_LIMITS.emailMax);
          if (!snap.exists() && safeEmail) {
            await setDoc(userRef, {
              uid: currentUser.uid,
              displayName: safeName,
              email: safeEmail,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else if (snap.exists() && safeEmail) {
            await updateDoc(userRef, {
              displayName: safeName,
              email: safeEmail,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${currentUser.uid}`);
        }
      } else {
        setBudgets([]);
        setEntries([]);
        setReports([]);
        setSelectedBudgetId('');
        setBudgetsLoaded(false);
        setEntriesLoaded(false);
      }
    });
    return () => unsub();
  }, []);

  // 2. Listen to Budgets owned by authenticated user
  useEffect(() => {
    if (!authReady || !user) return;
    const budgetsQuery = query(collection(db, 'budgets'), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      budgetsQuery,
      (snapshot) => {
        const items: BudgetPlan[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            title: String(data.title || ''),
            period: String(data.period || ''),
            code: String(data.code || ''),
            allocatedAmount: Number(data.allocatedAmount || 0),
            status: data.status === 'closed' ? 'closed' : 'active',
            notes: String(data.notes || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        items.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        });
        setBudgets(items);
        setBudgetsLoaded(true);
        setSelectedBudgetId((prev) => {
          if (prev && items.some((b) => b.id === prev)) return prev;
          return items[0]?.id || '';
        });
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'budgets');
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // 3. Listen to Reports owned by authenticated user
  useEffect(() => {
    if (!authReady || !user) return;
    const reportsQuery = query(collection(db, 'reports'), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      reportsQuery,
      (snapshot) => {
        const list: ReportBatch[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            budgetId: String(data.budgetId || ''),
            reportNumber: String(data.reportNumber || ''),
            title: String(data.title || ''),
            period: String(data.period || ''),
            preparerName: String(data.preparerName || ''),
            approverName: String(data.approverName || ''),
            totalAmount: Number(data.totalAmount || 0),
            itemCount: Number(data.itemCount || 0),
            status: 'finalized',
            notes: String(data.notes || ''),
            createdAt: data.createdAt || null,
          };
        });
        list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setReports(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'reports');
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // 3b. Listen to Custom Categories owned by authenticated user
  useEffect(() => {
    if (!authReady || !user) {
      setCustomCategories([]);
      return;
    }
    const catQuery = query(collection(db, 'categories'), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      catQuery,
      (snapshot) => {
        const list: BudgetCategory[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            name: String(data.name || ''),
            description: String(data.description || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        list.sort((a, b) => a.name.localeCompare(b.name, 'id'));
        setCustomCategories(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'categories');
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // 4. Listen to Entries for selected Budget
  useEffect(() => {
    if (!authReady || !user || !selectedBudgetId) {
      setEntries([]);
      setEntriesLoaded(true);
      setSelectedEntryIds([]);
      return;
    }
    setEntriesLoaded(false);
    const entriesPath = `budgets/${selectedBudgetId}/entries`;
    const entriesQuery = query(collection(db, entriesPath), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      entriesQuery,
      (snapshot) => {
        const list: BudgetEntry[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || ''),
            budgetId: String(data.budgetId || selectedBudgetId),
            entryStatus: (data.entryStatus as EntryStatus) || 'draft',
            reportId: String(data.reportId || ''),
            docType: (data.docType as DocType) || 'kwitansi',
            receiptNumber: String(data.receiptNumber || ''),
            transactionDate: String(data.transactionDate || ''),
            vendor: String(data.vendor || ''),
            description: String(data.description || ''),
            category: String(data.category || ''),
            amount: Number(data.amount || 0),
            paymentMethod: (data.paymentMethod as BudgetEntry['paymentMethod']) || 'tunai',
            attachmentName: String(data.attachmentName || ''),
            attachmentSize: Number(data.attachmentSize || 0),
            notes: String(data.notes || ''),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        list.sort((a, b) => {
          const dateDiff = b.transactionDate.localeCompare(a.transactionDate);
          if (dateDiff !== 0) return dateDiff;
          return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        });
        setEntries(list);
        setEntriesLoaded(true);
        setSelectedEntryIds((prev) => prev.filter((id) => list.some((e) => e.id === id)));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, entriesPath);
      }
    );
    return () => unsub();
  }, [authReady, user, selectedBudgetId]);

  const activeBudget = useMemo(
    () => budgets.find((b) => b.id === selectedBudgetId) || null,
    [budgets, selectedBudgetId]
  );

  const metrics = useMemo(() => {
    let draftTotal = 0;
    let draftCount = 0;
    let verifiedTotal = 0;
    let verifiedCount = 0;
    let reportedTotal = 0;
    let reportedCount = 0;

    for (const item of entries) {
      if (item.entryStatus === 'draft') {
        draftTotal += item.amount;
        draftCount += 1;
      } else if (item.entryStatus === 'verified') {
        verifiedTotal += item.amount;
        verifiedCount += 1;
      } else if (item.entryStatus === 'reported') {
        reportedTotal += item.amount;
        reportedCount += 1;
      }
    }

    const committedTotal = verifiedTotal + reportedTotal;
    const allTotal = draftTotal + committedTotal;
    const allocated = activeBudget?.allocatedAmount || 0;
    const remainingAfterAll = allocated - allTotal;
    const absorptionPercent = allocated > 0 ? Math.min(100, Math.round((allTotal / allocated) * 100)) : 0;

    return {
      draftTotal,
      draftCount,
      verifiedTotal,
      verifiedCount,
      reportedTotal,
      reportedCount,
      committedTotal,
      allTotal,
      remainingAfterAll,
      absorptionPercent,
    };
  }, [entries, activeBudget]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (statusFilter !== 'all' && item.entryStatus !== statusFilter) return false;
      if (docTypeFilter !== 'all' && item.docType !== docTypeFilter) return false;
      if (q) {
        const hay = `${item.vendor} ${item.description} ${item.receiptNumber} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, statusFilter, docTypeFilter, searchQuery]);

  const reportPreviewEntries = useMemo(() => {
    if (activeArchiveReport) {
      return entries.filter((e) => e.reportId === activeArchiveReport.id);
    }
    if (reportScope === 'final_only') {
      return entries.filter((e) => e.entryStatus === 'reported');
    }
    if (reportScope === 'ready_and_final') {
      return entries.filter((e) => e.entryStatus === 'verified' || e.entryStatus === 'reported');
    }
    return entries;
  }, [entries, reportScope, activeArchiveReport]);

  const categorySummary = useMemo(() => {
    const map = new Map<string, { count: number; draft: number; ready: number; reported: number; total: number }>();
    for (const item of entries) {
      const current = map.get(item.category) || {
        count: 0,
        draft: 0,
        ready: 0,
        reported: 0,
        total: 0,
      };
      current.count += 1;
      current.total += item.amount;
      if (item.entryStatus === 'draft') current.draft += item.amount;
      else if (item.entryStatus === 'verified') current.ready += item.amount;
      else current.reported += item.amount;
      map.set(item.category, current);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [entries]);

  const budgetReports = useMemo(
    () => reports.filter((r) => !selectedBudgetId || r.budgetId === selectedBudgetId),
    [reports, selectedBudgetId]
  );

  const allCategories = useMemo(() => {
    const customNames = customCategories.map((c) => c.name);
    return Array.from(new Set([...customNames, ...BUDGET_CATEGORIES]));
  }, [customCategories]);

  // Handlers
  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error && err.message.includes('popup-closed')
          ? 'Jendela login ditutup sebelum selesai.'
          : 'Gagal masuk dengan Google. Silakan coba lagi.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveBudget = async (payload: BudgetFormPayload, existing?: BudgetPlan | null) => {
    if (!user) return;
    setIsSaving(true);
    try {
      if (existing) {
        const path = `budgets/${existing.id}`;
        await updateDoc(doc(db, 'budgets', existing.id), {
          title: payload.title,
          period: payload.period,
          code: payload.code,
          allocatedAmount: payload.allocatedAmount,
          notes: payload.notes,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
        showNotice('Perubahan pos anggaran berhasil disimpan.');
      } else {
        const newId = createFirestoreId('pos');
        const path = `budgets/${newId}`;
        await setDoc(doc(db, 'budgets', newId), {
          ownerId: user.uid,
          title: payload.title,
          period: payload.period,
          code: payload.code,
          allocatedAmount: payload.allocatedAmount,
          status: 'active',
          notes: payload.notes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
        setSelectedBudgetId(newId);
        setActiveView('drafts');
        setShowQuickForm(true);
        showNotice('Pos anggaran baru dibuat. Silakan mulai input kwitansi atau nota.');
      }
      setBudgetModalOpen(false);
      setEditingBudget(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleBudgetStatus = async (budget: BudgetPlan) => {
    const nextStatus = budget.status === 'active' ? 'closed' : 'active';
    setIsSaving(true);
    const path = `budgets/${budget.id}`;
    try {
      await updateDoc(doc(db, 'budgets', budget.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      showNotice(
        nextStatus === 'closed'
          ? `Pos anggaran "${budget.title}" telah ditutup.`
          : `Pos anggaran "${budget.title}" diaktifkan kembali.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteBudget = async (budget: BudgetPlan) => {
    if (!user) return;
    setIsSaving(true);
    const budgetPath = `budgets/${budget.id}`;
    try {
      const entriesSnap = await getDocs(
        query(collection(db, `budgets/${budget.id}/entries`), where('ownerId', '==', user.uid))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, `budgets/${budget.id}/entries`));

      const reportsSnap = await getDocs(
        query(collection(db, 'reports'), where('ownerId', '==', user.uid))
      ).catch((err) => handleFirestoreError(err, OperationType.LIST, 'reports'));

      const budgetReportsToDelete = reportsSnap.docs.filter(
        (d) => d.data().budgetId === budget.id
      );

      const batch = writeBatch(db);
      for (const entryDoc of entriesSnap.docs) {
        batch.delete(entryDoc.ref);
      }
      for (const reportDoc of budgetReportsToDelete) {
        batch.delete(reportDoc.ref);
      }
      batch.delete(doc(db, 'budgets', budget.id));

      await batch
        .commit()
        .catch((err) => handleFirestoreError(err, OperationType.DELETE, budgetPath));

      await Promise.all(entriesSnap.docs.map((d) => deleteReceiptFile(d.id)));
      setConfirmDeleteBudget(null);
      setActiveArchiveReport(null);
      showNotice(`Pos anggaran "${budget.title}" beserta seluruh datanya telah dihapus.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicateEntry = async (entry: BudgetEntry) => {
    if (!user || !activeBudget || activeBudget.status === 'closed') return;
    setIsSaving(true);
    const newId = createFirestoreId('kwt');
    const path = `budgets/${activeBudget.id}/entries/${newId}`;
    try {
      await setDoc(doc(db, path), {
        ownerId: user.uid,
        budgetId: activeBudget.id,
        entryStatus: 'draft',
        reportId: '',
        docType: entry.docType,
        receiptNumber: entry.receiptNumber,
        transactionDate: getTodayIsoDate(),
        vendor: entry.vendor,
        description: entry.description,
        category: entry.category,
        amount: entry.amount,
        paymentMethod: entry.paymentMethod,
        attachmentName: '',
        attachmentSize: 0,
        notes: entry.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
      showNotice(`Salinan dari ${entry.vendor} ditambahkan ke Draft Masuk.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateReport = async (report: ReportBatch, payload: ReportUpdatePayload) => {
    setIsSaving(true);
    const path = `reports/${report.id}`;
    try {
      await updateDoc(doc(db, 'reports', report.id), {
        reportNumber: payload.reportNumber,
        title: payload.title,
        period: payload.period,
        preparerName: payload.preparerName,
        approverName: payload.approverName,
        notes: payload.notes,
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));

      setActiveArchiveReport((prev) =>
        prev && prev.id === report.id
          ? {
              ...prev,
              ...payload,
            }
          : prev
      );
      setEditingReport(null);
      showNotice(`Informasi laporan ${payload.reportNumber} berhasil diperbarui.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteReport = async (report: ReportBatch) => {
    if (!user) return;
    const parentBudget = budgets.find((b) => b.id === report.budgetId);
    if (parentBudget && parentBudget.status === 'closed') {
      showNotice('Aktifkan kembali pos anggaran terkait terlebih dahulu untuk membatalkan laporan.');
      return;
    }

    setIsSaving(true);
    const path = `reports/${report.id}`;
    try {
      const entriesSnap = await getDocs(
        query(collection(db, `budgets/${report.budgetId}/entries`), where('ownerId', '==', user.uid))
      ).catch((err) =>
        handleFirestoreError(err, OperationType.LIST, `budgets/${report.budgetId}/entries`)
      );

      const linkedEntries = entriesSnap.docs.filter((d) => d.data().reportId === report.id);
      const batch = writeBatch(db);
      for (const entryDoc of linkedEntries) {
        batch.update(entryDoc.ref, {
          entryStatus: 'verified',
          reportId: '',
          updatedAt: serverTimestamp(),
        });
      }
      batch.delete(doc(db, 'reports', report.id));

      await batch
        .commit()
        .catch((err) => handleFirestoreError(err, OperationType.DELETE, path));

      setConfirmDeleteReport(null);
      if (activeArchiveReport?.id === report.id) {
        setActiveArchiveReport(null);
      }
      showNotice(
        `Laporan ${report.reportNumber} dihapus dari arsip dan ${linkedEntries.length} bukti dikembalikan ke Siap Lapor.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateCategory = async (name: string, description: string) => {
    if (!user) return;
    setIsSaving(true);
    const id = createFirestoreId('cat');
    const path = `categories/${id}`;
    try {
      await setDoc(doc(db, path), {
        ownerId: user.uid,
        name,
        description,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));
      showNotice(`Kategori "${name}" ditambahkan.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateCategory = async (
    cat: BudgetCategory,
    name: string,
    description: string
  ) => {
    setIsSaving(true);
    const path = `categories/${cat.id}`;
    try {
      await updateDoc(doc(db, 'categories', cat.id), {
        name,
        description,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      showNotice(`Kategori "${name}" diperbarui.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCategory = async (cat: BudgetCategory) => {
    setIsSaving(true);
    const path = `categories/${cat.id}`;
    try {
      await deleteDoc(doc(db, 'categories', cat.id)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
      showNotice(`Kategori "${cat.name}" dihapus.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateDraft = async (payload: DraftSubmitPayload) => {
    if (!user || !activeBudget) return;
    setIsSaving(true);
    const entryId = createFirestoreId('kwt');
    const path = `budgets/${activeBudget.id}/entries/${entryId}`;
    try {
      let attachmentName = '';
      let attachmentSize = 0;
      if (payload.file) {
        const saved = await saveReceiptFile(entryId, payload.file);
        attachmentName = clampString(saved.name, FIELD_LIMITS.attachmentNameMax);
        attachmentSize = Math.min(saved.size, FIELD_LIMITS.attachmentSizeMax);
      }

      await setDoc(doc(db, path), {
        ownerId: user.uid,
        budgetId: activeBudget.id,
        entryStatus: 'draft',
        reportId: '',
        docType: payload.docType,
        receiptNumber: payload.receiptNumber,
        transactionDate: payload.transactionDate,
        vendor: payload.vendor,
        description: payload.description,
        category: payload.category,
        amount: payload.amount,
        paymentMethod: payload.paymentMethod,
        attachmentName,
        attachmentSize,
        notes: payload.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.CREATE, path));

      showNotice(`${DOC_TYPE_LABELS[payload.docType]} dari ${payload.vendor} masuk ke Draft.`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateEntry = async (entry: BudgetEntry, payload: EntryEditPayload) => {
    if (!user || !activeBudget) return;
    setIsSaving(true);
    const path = `budgets/${activeBudget.id}/entries/${entry.id}`;
    try {
      let attachmentName = entry.attachmentName;
      let attachmentSize = entry.attachmentSize;

      if (payload.newFile) {
        const saved = await saveReceiptFile(entry.id, payload.newFile);
        attachmentName = clampString(saved.name, FIELD_LIMITS.attachmentNameMax);
        attachmentSize = Math.min(saved.size, FIELD_LIMITS.attachmentSizeMax);
      } else if (payload.removeAttachment) {
        await deleteReceiptFile(entry.id);
        attachmentName = '';
        attachmentSize = 0;
      }

      await updateDoc(doc(db, path), {
        docType: payload.docType,
        receiptNumber: payload.receiptNumber,
        transactionDate: payload.transactionDate,
        vendor: payload.vendor,
        description: payload.description,
        category: payload.category,
        amount: payload.amount,
        paymentMethod: payload.paymentMethod,
        attachmentName,
        attachmentSize,
        notes: payload.notes,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));

      setEditingEntry(null);
      showNotice('Data draft bukti berhasil diperbarui.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleEntryStatus = async (entry: BudgetEntry, nextStatus: 'draft' | 'verified') => {
    if (!activeBudget || entry.entryStatus === 'reported') return;
    setIsSaving(true);
    const path = `budgets/${activeBudget.id}/entries/${entry.id}`;
    try {
      await updateDoc(doc(db, path), {
        entryStatus: nextStatus,
        updatedAt: serverTimestamp(),
      }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, path));
      showNotice(
        nextStatus === 'verified'
          ? 'Item ditandai Siap Lapor.'
          : 'Item dikembalikan ke Draft Masuk.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkStatusChange = async (nextStatus: 'draft' | 'verified') => {
    if (!activeBudget || selectedEntryIds.length === 0) return;
    const targets = entries.filter(
      (e) => selectedEntryIds.includes(e.id) && e.entryStatus !== 'reported'
    );
    if (targets.length === 0) return;
    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      for (const item of targets) {
        batch.update(doc(db, `budgets/${activeBudget.id}/entries/${item.id}`), {
          entryStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      await batch
        .commit()
        .catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `budgets/${activeBudget.id}/entries`)
        );
      setSelectedEntryIds([]);
      showNotice(
        `${targets.length} item diubah ke ${nextStatus === 'verified' ? 'Siap Lapor' : 'Draft Masuk'}.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEntry = async (entry: BudgetEntry) => {
    if (!activeBudget || entry.entryStatus === 'reported') return;
    setIsSaving(true);
    const path = `budgets/${activeBudget.id}/entries/${entry.id}`;
    try {
      await deleteDoc(doc(db, path)).catch((err) =>
        handleFirestoreError(err, OperationType.DELETE, path)
      );
      await deleteReceiptFile(entry.id);
      setConfirmDeleteEntry(null);
      showNotice('Item draft dihapus.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!activeBudget || selectedEntryIds.length === 0) return;
    const targets = entries.filter(
      (e) => selectedEntryIds.includes(e.id) && e.entryStatus !== 'reported'
    );
    if (targets.length === 0) return;
    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      for (const item of targets) {
        batch.delete(doc(db, `budgets/${activeBudget.id}/entries/${item.id}`));
      }
      await batch
        .commit()
        .catch((err) =>
          handleFirestoreError(err, OperationType.DELETE, `budgets/${activeBudget.id}/entries`)
        );
      await Promise.all(targets.map((item) => deleteReceiptFile(item.id)));
      setSelectedEntryIds([]);
      showNotice(`${targets.length} item draft dihapus.`);
    } finally {
      setIsSaving(false);
    }
  };

  const openFinalizeModal = (itemsToFinalize: BudgetEntry[]) => {
    const eligible = itemsToFinalize.filter((e) => e.entryStatus !== 'reported');
    if (eligible.length === 0) {
      showNotice('Tidak ada item draft atau siap lapor yang bisa difinalisasi.');
      return;
    }
    setFinalizeCandidates(eligible);
    setFinalizeModalOpen(true);
  };

  const handleConfirmFinalize = async (payload: FinalizeReportPayload) => {
    if (!user || !activeBudget || finalizeCandidates.length === 0) return;
    setIsSaving(true);
    const reportId = createFirestoreId('rep');
    const reportPath = `reports/${reportId}`;
    const totalAmount = finalizeCandidates.reduce((sum, item) => sum + item.amount, 0);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, reportPath), {
        ownerId: user.uid,
        budgetId: activeBudget.id,
        reportNumber: payload.reportNumber,
        title: payload.title,
        period: payload.period,
        preparerName: payload.preparerName,
        approverName: payload.approverName,
        totalAmount,
        itemCount: finalizeCandidates.length,
        status: 'finalized',
        notes: payload.notes,
        createdAt: serverTimestamp(),
      });

      for (const item of finalizeCandidates) {
        batch.update(doc(db, `budgets/${activeBudget.id}/entries/${item.id}`), {
          entryStatus: 'reported',
          reportId,
          updatedAt: serverTimestamp(),
        });
      }

      await batch
        .commit()
        .catch((err) => handleFirestoreError(err, OperationType.WRITE, reportPath));

      setFinalizeModalOpen(false);
      setFinalizeCandidates([]);
      setSelectedEntryIds([]);
      setActiveArchiveReport(null);
      setActiveView('archive');
      showNotice(`Laporan ${payload.reportNumber} resmi difinalisasi dan disimpan ke arsip.`);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleSelectEntry = (id: string) => {
    setSelectedEntryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    const editableIds = filteredEntries
      .filter((e) => e.entryStatus !== 'reported')
      .map((e) => e.id);
    if (editableIds.length === 0) return;
    const allSelected = editableIds.every((id) => selectedEntryIds.includes(id));
    if (allSelected) {
      setSelectedEntryIds((prev) => prev.filter((id) => !editableIds.includes(id)));
    } else {
      setSelectedEntryIds((prev) => Array.from(new Set([...prev, ...editableIds])));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const activeExportEntries =
    printUseFilteredDrafts && activeView === 'drafts' ? filteredEntries : reportPreviewEntries;

  const resolvedPrintOptions: PrintExportOptions = {
    ...printOptions,
    preparerName:
      printOptions.preparerName ||
      activeArchiveReport?.preparerName ||
      user?.displayName ||
      user?.email?.split('@')[0] ||
      '',
    approverName: printOptions.approverName || activeArchiveReport?.approverName || '',
  };

  const openPrintOptionsFor = (fromDrafts: boolean) => {
    setPrintUseFilteredDrafts(fromDrafts);
    setPrintExportModalOpen(true);
  };

  const handleQuickExport = async (
    format: 'word' | 'pdf' | 'excel',
    targetEntries: BudgetEntry[]
  ) => {
    if (!activeBudget || targetEntries.length === 0) return;
    if (format === 'excel') {
      exportToExcel({
        budget: activeBudget,
        entries: targetEntries,
        activeReportBatch: activeArchiveReport,
        options: resolvedPrintOptions,
      });
      showNotice('File Excel (.xlsx) berhasil diunduh.');
    } else if (format === 'pdf') {
      exportToPdf({
        budget: activeBudget,
        entries: targetEntries,
        activeReportBatch: activeArchiveReport,
        options: resolvedPrintOptions,
      });
      showNotice('File PDF berhasil diunduh.');
    } else {
      await exportToWord({
        budget: activeBudget,
        entries: targetEntries,
        activeReportBatch: activeArchiveReport,
        options: resolvedPrintOptions,
      });
      showNotice('File Word (.docx) berhasil diunduh.');
    }
  };

  // Auth loading state
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="h-5 w-32 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-64 bg-slate-100 rounded animate-pulse" />
          <div className="h-10 w-full bg-slate-100 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  // Unauthenticated Welcome / Sign-In Gate
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              KasDraft
            </span>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="#alur-kerja" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Alur Kerja
              </a>
              <a href="#keunggulan" className="hover:text-slate-900 whitespace-nowrap shrink-0">
                Fitur Utama
              </a>
            </nav>
            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={authBusy}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {authBusy ? 'Menghubungkan...' : 'Masuk dengan Google'}
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Kelola laporan penggunaan anggaran dari tumpukan kwitansi dan nota tanpa ribet.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Catat setiap bukti pengeluaran masuk ke kotak draft terlebih dahulu. Rapikan nominal,
              lampirkan foto nota, tandai siap lapor, lalu cetak atau ekspor menjadi laporan resmi.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleSignIn()}
                disabled={authBusy}
                className="px-5 py-3 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {authBusy ? 'Menghubungkan Akun...' : 'Mulai dengan Akun Google'}
              </button>
            </div>
            {authError && (
              <p className="text-sm text-red-600 font-medium" role="alert">
                {authError}
              </p>
            )}
          </div>

          <div id="alur-kerja" className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <h2 className="text-sm font-semibold text-slate-900 pb-4 border-b border-slate-100">
              Alur Sederhana Tiga Tahap
            </h2>
            <div id="keunggulan" className="divide-y divide-slate-100">
              <div className="py-4 flex items-start gap-4">
                <span className="font-mono text-xs font-semibold text-slate-500 pt-0.5">01.</span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Input Cepat Masuk Draft</h3>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                    Masukkan nomor kwitansi, toko, uraian, nominal, serta foto nota satu per satu ke antrean draft tanpa takut langsung mengunci laporan.
                  </p>
                </div>
              </div>
              <div className="py-4 flex items-start gap-4">
                <span className="font-mono text-xs font-semibold text-slate-500 pt-0.5">02.</span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Periksa &amp; Tandai Siap Lapor</h3>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                    Koreksi nominal atau kategori dengan mudah, lihat pantauan pagu real-time, lalu pilih bukti yang sudah valid.
                  </p>
                </div>
              </div>
              <div className="pt-4 flex items-start gap-4">
                <span className="font-mono text-xs font-semibold text-slate-500 pt-0.5">03.</span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Finalisasi, Cetak PDF, &amp; Ekspor CSV</h3>
                  <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                    Terbitkan nomor laporan resmi dengan rekap per kategori, format siap cetak lengkap dengan kolom tanda tangan, dan unduhan CSV.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const navItems: { id: AppView; label: string }[] = [
    { id: 'overview', label: 'Ringkasan' },
    { id: 'drafts', label: 'Draft Masuk' },
    { id: 'report', label: 'Laporan Anggaran' },
    { id: 'archive', label: 'Arsip Final' },
  ];

  const userDisplayName = user.displayName || user.email?.split('@')[0] || 'Pengguna';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: Strict 3 zones (Brand — Nav Links — 1 Primary Action) */}
      <header className="print:hidden sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Buka daftar pos anggaran"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveView('overview')}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              KasDraft
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-6 h-full">
            {navItems.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveArchiveReport(null);
                    setActiveView(item.id);
                  }}
                  className={`h-full flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                if (budgets.length === 0) {
                  setEditingBudget(null);
                  setBudgetModalOpen(true);
                } else {
                  setActiveArchiveReport(null);
                  setActiveView('drafts');
                  setShowQuickForm(true);
                }
              }}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{budgets.length === 0 ? 'Buat Pos' : 'Input Draft'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Nav strip */}
        <div className="md:hidden border-t border-slate-100 px-4 flex items-center gap-4 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveArchiveReport(null);
                  setActiveView(item.id);
                }}
                className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-500'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Workspace */}
      <div className="print:hidden flex-1 max-w-[1440px] w-full mx-auto flex relative">
        {/* Mobile Sidebar Backdrop */}
        {mobileSidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Sidebar Navigation (Pos Anggaran & Akun) */}
        <aside
          className={`${
            mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200`}
        >
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Pos Anggaran</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setEditingBudget(null);
                  setBudgetModalOpen(true);
                  setMobileSidebarOpen(false);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors flex items-center gap-1 whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Pos Baru</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700"
                aria-label="Tutup panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {!budgetsLoaded ? (
              <div className="space-y-2 p-2">
                <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : budgets.length === 0 ? (
              <div className="p-3 text-xs text-slate-500 leading-relaxed">
                Belum ada pos anggaran. Klik <strong className="text-slate-700">Pos Baru</strong> untuk memulai.
              </div>
            ) : (
              budgets.map((budget) => {
                const selected = budget.id === selectedBudgetId;
                return (
                  <button
                    key={budget.id}
                    type="button"
                    onClick={() => {
                      setSelectedBudgetId(budget.id);
                      setActiveArchiveReport(null);
                      setMobileSidebarOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-800 border-transparent hover:bg-slate-50 hover:border-slate-200'
                    }`}
                  >
                    <div className="text-sm font-medium truncate">{budget.title}</div>
                    <div
                      className={`mt-1 flex items-center gap-1.5 text-xs truncate ${
                        selected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span>{budget.period}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatRupiah(budget.allocatedAmount)}
                      </span>
                      {budget.status === 'closed' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Ditutup</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Sidebar Tools & Account Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/70 space-y-3">
            <button
              type="button"
              onClick={() => {
                setCategoryModalOpen(true);
                setMobileSidebarOpen(false);
              }}
              className="w-full px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors flex items-center justify-between whitespace-nowrap"
            >
              <span className="flex items-center gap-1.5">
                <Tags className="w-3.5 h-3.5 text-slate-500" />
                <span>Kelola Kategori</span>
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {customCategories.length}
              </span>
            </button>

            <div className="pt-2 border-t border-slate-200/70">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 truncate">{userDisplayName}</p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="mt-2.5 w-full px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6">
          {feedbackMessage && (
            <div
              role="status"
              className="px-4 py-3 bg-white border border-slate-300 rounded-lg text-sm text-slate-800 flex items-center justify-between gap-4"
            >
              <span>{feedbackMessage}</span>
              <button
                type="button"
                onClick={() => setFeedbackMessage('')}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {!budgetsLoaded ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="h-6 w-56 bg-slate-200 rounded animate-pulse" />
              <div className="h-24 w-full bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : !activeBudget ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto my-8">
              <ClipboardList className="w-10 h-10 text-slate-400 mx-auto" />
              <h1 className="mt-4 text-lg font-semibold text-slate-900">
                Belum Ada Pos Anggaran
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Buat pos anggaran pertama Anda (misalnya Anggaran Operasional Bulan Ini atau Dana Kegiatan) untuk mulai memasukkan bahan kwitansi dan nota pengeluaran ke dalam draft.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingBudget(null);
                  setBudgetModalOpen(true);
                }}
                className="mt-6 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Pos Anggaran Pertama</span>
              </button>
            </div>
          ) : (
            <>
              {/* Active Budget Header Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{activeBudget.period}</span>
                    {activeBudget.code && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{activeBudget.code}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={activeBudget.status === 'active' ? 'text-emerald-700 font-medium' : 'text-slate-600 font-medium'}>
                      {activeBudget.status === 'active' ? 'Pos Aktif' : 'Pos Ditutup'}
                    </span>
                  </div>
                  <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 truncate">
                    {activeBudget.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeBudget.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBudget(activeBudget);
                        setBudgetModalOpen(true);
                      }}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Ubah Pos</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleToggleBudgetStatus(activeBudget)}
                    disabled={isSaving}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    {activeBudget.status === 'active' ? 'Tutup Pos' : 'Aktifkan Kembali'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteBudget(activeBudget)}
                    className="px-3.5 py-2 text-xs font-medium text-red-600 bg-white border border-slate-200 rounded-lg hover:bg-red-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Pos</span>
                  </button>
                </div>
              </div>

              {/* VIEW 1: RINGKASAN */}
              {activeView === 'overview' && (
                <div className="space-y-6">
                  {/* 4-column KPI strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Pagu Anggaran</p>
                      <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(activeBudget.allocatedAmount)}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        Total batas dana periode ini
                      </p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Realisasi Final &amp; Siap Lapor</p>
                      <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-slate-900">
                        {formatRupiah(metrics.committedTotal)}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {metrics.reportedCount} final · {metrics.verifiedCount} siap lapor
                      </p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Masih di Draft Masuk</p>
                      <p className="mt-2 text-2xl font-mono font-semibold tabular-nums text-amber-700">
                        {formatRupiah(metrics.draftTotal)}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {metrics.draftCount} kwitansi / nota belum dicek
                      </p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Sisa Anggaran Efektif</p>
                      <p
                        className={`mt-2 text-2xl font-mono font-semibold tabular-nums ${
                          metrics.remainingAfterAll < 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatRupiah(metrics.remainingAfterAll)}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {metrics.remainingAfterAll < 0
                          ? 'Melebihi pagu (termasuk draft)'
                          : `Serapan total ${metrics.absorptionPercent}%`}
                      </p>
                    </div>
                  </div>

                  {/* Progress serapan */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold text-slate-900">
                        Tingkat Serapan Anggaran (Termasuk Draft)
                      </span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatRupiah(metrics.allTotal)} / {formatRupiah(activeBudget.allocatedAmount)} ({metrics.absorptionPercent}%)
                      </span>
                    </div>
                    <div className="mt-3 h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          metrics.remainingAfterAll < 0
                            ? 'bg-red-600'
                            : metrics.absorptionPercent >= 85
                              ? 'bg-amber-600'
                              : 'bg-slate-900'
                        }`}
                        style={{ width: `${metrics.absorptionPercent}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        Status Pagu:{' '}
                        <strong className="font-medium text-slate-800">
                          {metrics.remainingAfterAll < 0
                            ? 'Melebihi Batas Pagu'
                            : metrics.absorptionPercent >= 85
                              ? 'Mendekati Batas Pagu'
                              : 'Aman / Terkendali'}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveView('drafts')}
                        className="text-slate-900 font-medium hover:underline"
                      >
                        Kelola Draft Masuk →
                      </button>
                    </div>
                  </div>

                  {/* Category Breakdown */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-900">
                        Ringkasan Pengeluaran per Kategori
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView('report')}
                        className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
                      >
                        Buka Format Laporan →
                      </button>
                    </div>
                    {categorySummary.length === 0 ? (
                      <div className="p-6 text-sm text-slate-500">
                        Belum ada data pengeluaran pada pos anggaran ini.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                              <th className="py-2.5 px-5 font-medium">Kategori</th>
                              <th className="py-2.5 px-4 font-medium text-right">Bukti</th>
                              <th className="py-2.5 px-4 font-medium text-right">Draft</th>
                              <th className="py-2.5 px-4 font-medium text-right">Siap Lapor</th>
                              <th className="py-2.5 px-4 font-medium text-right">Final</th>
                              <th className="py-2.5 px-5 font-medium text-right">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {categorySummary.map(([cat, stat]) => (
                              <tr key={cat} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-5 font-medium text-slate-900">{cat}</td>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-600">
                                  {stat.count}
                                </td>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-amber-700">
                                  {formatRupiah(stat.draft)}
                                </td>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                                  {formatRupiah(stat.ready)}
                                </td>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-right text-emerald-700">
                                  {formatRupiah(stat.reported)}
                                </td>
                                <td className="py-2.5 px-5 font-mono tabular-nums text-right font-semibold text-slate-900">
                                  {formatRupiah(stat.total)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW 2: DRAFT MASUK */}
              {activeView === 'drafts' && (
                <div className="space-y-6">
                  {showQuickForm ? (
                    <QuickDraftForm
                      budgetTitle={activeBudget.title}
                      categories={allCategories}
                      isBudgetClosed={activeBudget.status === 'closed'}
                      isSaving={isSaving}
                      onSubmitDraft={handleCreateDraft}
                      onOpenCategoryManager={() => setCategoryModalOpen(true)}
                      onClosePanel={() => setShowQuickForm(false)}
                    />
                  ) : (
                    <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-5 py-3.5">
                      <span className="text-sm text-slate-600">
                        Siap mencatat kwitansi atau nota pengeluaran baru ke antrean draft.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowQuickForm(true)}
                        className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tampilkan Form Input</span>
                      </button>
                    </div>
                  )}

                  {/* Draft & Entries Ledger Table */}
                  <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        {/* Segmented Status Filter */}
                        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                          {(
                            [
                              { id: 'all', label: `Semua (${entries.length})` },
                              { id: 'draft', label: `Draft Masuk (${metrics.draftCount})` },
                              { id: 'verified', label: `Siap Lapor (${metrics.verifiedCount})` },
                              { id: 'reported', label: `Final (${metrics.reportedCount})` },
                            ] as { id: DraftFilterTab; label: string }[]
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setStatusFilter(tab.id)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                                statusFilter === tab.id
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>

                        {/* Search & DocType */}
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 sm:w-64">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="search"
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                              placeholder="Cari toko, uraian, no. bukti..."
                              className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900"
                            />
                          </div>
                          <select
                            value={docTypeFilter}
                            onChange={(e) => setDocTypeFilter(e.target.value as 'all' | DocType)}
                            className="h-9 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
                            aria-label="Filter jenis bukti"
                          >
                            <option value="all">Semua Bahan</option>
                            <option value="kwitansi">Kwitansi</option>
                            <option value="nota">Nota Pengeluaran</option>
                            <option value="struk">Struk Belanja</option>
                            <option value="lainnya">Lainnya</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => openPrintOptionsFor(true)}
                            disabled={filteredEntries.length === 0}
                            className="h-9 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Cetak / Ekspor</span>
                          </button>
                        </div>
                      </div>

                      {/* Bulk Selection Bar */}
                      {selectedEntryIds.length > 0 && (
                        <div className="px-4 py-2.5 bg-slate-900 text-white rounded-lg flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-medium">
                            {selectedEntryIds.length} item dipilih
                          </span>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleBulkStatusChange('verified')}
                              disabled={isSaving}
                              className="px-3 py-1.5 text-xs font-medium bg-white text-slate-900 rounded-md hover:bg-slate-100 whitespace-nowrap"
                            >
                              Tandai Siap Lapor
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleBulkStatusChange('draft')}
                              disabled={isSaving}
                              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-md hover:bg-slate-700 whitespace-nowrap"
                            >
                              Kembalikan ke Draft
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const selectedItems = entries.filter((e) =>
                                  selectedEntryIds.includes(e.id)
                                );
                                openFinalizeModal(selectedItems);
                              }}
                              disabled={isSaving}
                              className="px-3 py-1.5 text-xs font-medium bg-emerald-600 text-white rounded-md hover:bg-emerald-500 whitespace-nowrap"
                            >
                              Finalisasi ke Laporan
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleBulkDelete()}
                              disabled={isSaving}
                              className="px-3 py-1.5 text-xs font-medium text-red-300 hover:text-white hover:bg-red-600/30 rounded-md whitespace-nowrap"
                            >
                              Hapus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {!entriesLoaded ? (
                      <div className="p-6 space-y-3">
                        <div className="h-10 bg-slate-100 rounded animate-pulse" />
                        <div className="h-10 bg-slate-100 rounded animate-pulse" />
                        <div className="h-10 bg-slate-100 rounded animate-pulse" />
                      </div>
                    ) : filteredEntries.length === 0 ? (
                      <div className="p-10 text-center">
                        <p className="text-sm font-medium text-slate-800">
                          {entries.length === 0
                            ? 'Kotak draft masih kosong'
                            : 'Tidak ada bukti transaksi yang cocok dengan filter'}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {entries.length === 0
                            ? 'Gunakan form di atas untuk mencatat kwitansi atau nota pertama Anda.'
                            : 'Ubah kata kunci pencarian atau pilih tab status lainnya.'}
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                              <th className="py-2.5 pl-4 pr-2 w-9">
                                <input
                                  type="checkbox"
                                  onChange={toggleSelectAllVisible}
                                  checked={
                                    filteredEntries.some((e) => e.entryStatus !== 'reported') &&
                                    filteredEntries
                                      .filter((e) => e.entryStatus !== 'reported')
                                      .every((e) => selectedEntryIds.includes(e.id))
                                  }
                                  aria-label="Pilih semua item draft"
                                  className="rounded border-slate-300"
                                />
                              </th>
                              <th className="py-2.5 px-3 font-medium">Tanggal &amp; Bukti</th>
                              <th className="py-2.5 px-3 font-medium">Rekanan &amp; Uraian</th>
                              <th className="py-2.5 px-3 font-medium">Kategori</th>
                              <th className="py-2.5 px-3 font-medium">Status</th>
                              <th className="py-2.5 px-3 font-medium text-right">Nominal</th>
                              <th className="py-2.5 pr-4 pl-3 font-medium text-right">Aksi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredEntries.map((entry) => {
                              const isLocked = entry.entryStatus === 'reported';
                              const isChecked = selectedEntryIds.includes(entry.id);
                              return (
                                <tr
                                  key={entry.id}
                                  className={`hover:bg-slate-50/80 transition-colors ${
                                    isChecked ? 'bg-slate-50' : ''
                                  }`}
                                >
                                  <td className="py-2.5 pl-4 pr-2 align-top">
                                    <input
                                      type="checkbox"
                                      disabled={isLocked}
                                      checked={isChecked}
                                      onChange={() => toggleSelectEntry(entry.id)}
                                      aria-label={`Pilih ${entry.vendor}`}
                                      className="rounded border-slate-300 disabled:opacity-30 mt-1"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                    <div className="text-xs font-mono tabular-nums text-slate-900">
                                      {formatTanggalID(entry.transactionDate)}
                                    </div>
                                    <div className="text-xs text-slate-500 mt-0.5">
                                      {DOC_TYPE_LABELS[entry.docType]}
                                      {entry.receiptNumber ? ` · ${entry.receiptNumber}` : ''}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 align-top min-w-[220px]">
                                    <div className="font-medium text-slate-900">{entry.vendor}</div>
                                    <div className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                                      {entry.description}
                                    </div>
                                    {(entry.attachmentName || entry.notes) && (
                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                        {entry.attachmentName && (
                                          <button
                                            type="button"
                                            onClick={() => setPreviewingEntry(entry)}
                                            className="inline-flex items-center gap-1 text-slate-700 hover:text-slate-900 underline decoration-slate-300 underline-offset-2"
                                          >
                                            <Paperclip className="w-3 h-3" />
                                            <span className="truncate max-w-[160px]">
                                              {entry.attachmentName}
                                            </span>
                                          </button>
                                        )}
                                        {entry.attachmentName && entry.notes && (
                                          <span aria-hidden="true">·</span>
                                        )}
                                        {entry.notes && (
                                          <span className="truncate max-w-[200px]">{entry.notes}</span>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                    <div className="text-xs text-slate-800">{entry.category}</div>
                                    <div className="text-xs text-slate-500 mt-0.5">
                                      {PAYMENT_METHOD_LABELS[entry.paymentMethod]}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                                        entry.entryStatus === 'reported'
                                          ? 'text-emerald-700'
                                          : entry.entryStatus === 'verified'
                                            ? 'text-slate-900'
                                            : 'text-amber-700'
                                      }`}
                                    >
                                      {entry.entryStatus === 'reported' ? (
                                        <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                                      ) : entry.entryStatus === 'verified' ? (
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                      ) : (
                                        <ClipboardList className="w-3.5 h-3.5 shrink-0" />
                                      )}
                                      <span>{ENTRY_STATUS_LABELS[entry.entryStatus]}</span>
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900">
                                    {formatRupiah(entry.amount)}
                                  </td>
                                  <td className="py-2.5 pr-4 pl-3 align-top text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setDetailEntry(entry)}
                                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                                        aria-label="Lihat detail bukti"
                                        title="Detail"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      {activeBudget.status === 'active' && (
                                        <button
                                          type="button"
                                          onClick={() => void handleDuplicateEntry(entry)}
                                          disabled={isSaving}
                                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                                          aria-label="Duplikat ke draft"
                                          title="Duplikat"
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {!isLocked ? (
                                        <>
                                          {entry.entryStatus === 'draft' ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleToggleEntryStatus(entry, 'verified')
                                              }
                                              title="Tandai Siap Lapor"
                                              className="px-2 py-1 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors flex items-center gap-1"
                                            >
                                              <Check className="w-3.5 h-3.5" />
                                              <span>Siap</span>
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleToggleEntryStatus(entry, 'draft')
                                              }
                                              title="Kembalikan ke Draft"
                                              className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors flex items-center gap-1"
                                            >
                                              <RotateCcw className="w-3.5 h-3.5" />
                                              <span>Draft</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => setEditingEntry(entry)}
                                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                                            aria-label="Ubah draft"
                                            title="Ubah"
                                          >
                                            <Pencil className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteEntry(entry)}
                                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                                            aria-label="Hapus draft"
                                            title="Hapus"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      ) : (
                                        <span className="text-xs text-slate-400 pl-1">Terkunci</span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="border-t border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-900">
                              <td colSpan={5} className="py-3 px-4 text-right">
                                Total Tampil ({filteredEntries.length} bukti)
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums">
                                {formatRupiah(
                                  filteredEntries.reduce((sum, item) => sum + item.amount, 0)
                                )}
                              </td>
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* VIEW 3: LAPORAN ANGGARAN */}
              {activeView === 'report' && (
                <div className="space-y-6">
                  <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                      {(
                        [
                          { id: 'ready_and_final', label: 'Siap Lapor + Final' },
                          { id: 'final_only', label: 'Hanya Final' },
                          { id: 'all_including_draft', label: 'Simulasi Semua (Termasuk Draft)' },
                        ] as { id: ReportScopeMode; label: string }[]
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setReportScope(mode.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            reportScope === mode.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleQuickExport('word', reportPreviewEntries)}
                        disabled={reportPreviewEntries.length === 0}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-700" />
                        <span>Word</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickExport('pdf', reportPreviewEntries)}
                        disabled={reportPreviewEntries.length === 0}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-red-600" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickExport('excel', reportPreviewEntries)}
                        disabled={reportPreviewEntries.length === 0}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openPrintOptionsFor(false)}
                        disabled={reportPreviewEntries.length === 0}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>Opsi Cetak</span>
                      </button>
                      {activeBudget.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => {
                            const ready = entries.filter((e) => e.entryStatus === 'verified');
                            openFinalizeModal(
                              ready.length > 0
                                ? ready
                                : entries.filter((e) => e.entryStatus === 'draft')
                            );
                          }}
                          disabled={
                            entries.filter((e) => e.entryStatus !== 'reported').length === 0
                          }
                          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <FileCheck2 className="w-3.5 h-3.5" />
                          <span>Finalisasi Laporan</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Report Document Sheet Preview */}
                  <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
                    <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div>
                        <p className="text-xs font-mono text-slate-500">
                          FORMAT LAPORAN PENGGUNAAN ANGGARAN
                        </p>
                        <h2 className="mt-1 text-xl font-bold text-slate-900">
                          {activeBudget.title}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Periode {activeBudget.period}
                          {activeBudget.code ? ` · Kode ${activeBudget.code}` : ''}
                        </p>
                      </div>
                      <div className="sm:text-right">
                        <p className="text-xs text-slate-500">Total pada Tampilan Laporan</p>
                        <p className="text-xl font-mono font-bold tabular-nums text-slate-900">
                          {formatRupiah(
                            reportPreviewEntries.reduce((sum, item) => sum + item.amount, 0)
                          )}
                        </p>
                      </div>
                    </div>

                    {reportPreviewEntries.length === 0 ? (
                      <div className="py-10 text-center">
                        <p className="text-sm font-medium text-slate-800">
                          Belum ada item pada cakupan laporan ini
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Tandai beberapa item di <strong className="text-slate-700">Draft Masuk</strong> menjadi Siap Lapor, atau pilih opsi Simulasi Semua untuk melihat pratinjau lengkap.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                              <th className="py-2.5 px-3 w-10">No</th>
                              <th className="py-2.5 px-3">Tanggal</th>
                              <th className="py-2.5 px-3">Jenis &amp; Nomor</th>
                              <th className="py-2.5 px-3">Rekanan &amp; Uraian</th>
                              <th className="py-2.5 px-3">Kategori</th>
                              <th className="py-2.5 px-3">Status</th>
                              <th className="py-2.5 px-3 text-right">Nominal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {reportPreviewEntries.map((item, index) => (
                              <tr key={item.id}>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-xs text-slate-500">
                                  {index + 1}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-xs whitespace-nowrap">
                                  {formatTanggalID(item.transactionDate)}
                                </td>
                                <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                                  <div className="font-medium text-slate-900">
                                    {DOC_TYPE_LABELS[item.docType]}
                                  </div>
                                  <div className="font-mono text-slate-500">
                                    {item.receiptNumber || '-'}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-medium text-slate-900">{item.vendor}</div>
                                  <div className="text-xs text-slate-600">{item.description}</div>
                                </td>
                                <td className="py-2.5 px-3 text-xs text-slate-700">
                                  {item.category}
                                </td>
                                <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                                  <span
                                    className={
                                      item.entryStatus === 'reported'
                                        ? 'text-emerald-700 font-medium'
                                        : item.entryStatus === 'verified'
                                          ? 'text-slate-900 font-medium'
                                          : 'text-amber-700 font-medium'
                                    }
                                  >
                                    {ENTRY_STATUS_LABELS[item.entryStatus]}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                  {formatRupiah(item.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="border-t-2 border-slate-900 font-semibold text-slate-900">
                              <td colSpan={6} className="py-3 px-3 text-right text-sm">
                                Total Penggunaan Anggaran
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-sm">
                                {formatRupiah(
                                  reportPreviewEntries.reduce((sum, item) => sum + item.amount, 0)
                                )}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* VIEW 4: ARSIP FINAL */}
              {activeView === 'archive' && (
                <div className="space-y-6">
                  {activeArchiveReport ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                        <div>
                          <button
                            type="button"
                            onClick={() => setActiveArchiveReport(null)}
                            className="text-xs font-medium text-slate-600 hover:text-slate-900 mb-2 inline-block"
                          >
                            ← Kembali ke Daftar Arsip
                          </button>
                          <h2 className="text-lg font-bold text-slate-900">
                            {activeArchiveReport.title}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            <span className="font-mono">{activeArchiveReport.reportNumber}</span> ·{' '}
                            {activeArchiveReport.period} · Penyusun: {activeArchiveReport.preparerName}
                            {activeArchiveReport.approverName
                              ? ` · Pemeriksa: ${activeArchiveReport.approverName}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingReport(activeArchiveReport)}
                            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Ubah Info</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteReport(activeArchiveReport)}
                            className="px-3 py-2 text-xs font-medium text-red-600 bg-white border border-slate-200 rounded-lg hover:bg-red-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Batalkan Finalisasi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickExport('word', reportPreviewEntries)}
                            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5 text-blue-700" />
                            <span>Word</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickExport('pdf', reportPreviewEntries)}
                            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5 text-red-600" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuickExport('excel', reportPreviewEntries)}
                            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openPrintOptionsFor(false)}
                            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Opsi Cetak</span>
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500">
                              <th className="py-2.5 px-3">Tanggal</th>
                              <th className="py-2.5 px-3">Bukti / Nomor</th>
                              <th className="py-2.5 px-3">Rekanan &amp; Uraian</th>
                              <th className="py-2.5 px-3">Kategori</th>
                              <th className="py-2.5 px-3 text-right">Nominal</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {reportPreviewEntries.map((item) => (
                              <tr key={item.id}>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-xs whitespace-nowrap">
                                  {formatTanggalID(item.transactionDate)}
                                </td>
                                <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                                  <div>{DOC_TYPE_LABELS[item.docType]}</div>
                                  <div className="font-mono text-slate-500">
                                    {item.receiptNumber || '-'}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-medium text-slate-900">{item.vendor}</div>
                                  <div className="text-xs text-slate-600">{item.description}</div>
                                </td>
                                <td className="py-2.5 px-3 text-xs text-slate-700">
                                  {item.category}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                                  {formatRupiah(item.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-slate-900">
                          Arsip Laporan Penggunaan Anggaran Resmi
                        </h2>
                        <span className="text-xs text-slate-500">
                          {budgetReports.length} dokumen arsip
                        </span>
                      </div>
                      {budgetReports.length === 0 ? (
                        <div className="p-10 text-center">
                          <Archive className="w-9 h-9 text-slate-400 mx-auto" />
                          <p className="mt-3 text-sm font-medium text-slate-800">
                            Belum ada laporan yang difinalisasi
                          </p>
                          <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                            Setelah Anda memeriksa draft kwitansi dan nota, buka tab Laporan Anggaran untuk menerbitkan dokumen laporan resmi.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {budgetReports.map((rep) => (
                            <div
                              key={rep.id}
                              className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span className="font-mono font-medium text-slate-800">
                                    {rep.reportNumber}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{rep.period}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{rep.itemCount} bukti</span>
                                  <span aria-hidden="true">·</span>
                                  <span>Penyusun: {rep.preparerName}</span>
                                </div>
                                <h3 className="mt-1 text-sm font-semibold text-slate-900 truncate">
                                  {rep.title}
                                </h3>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 mr-2">
                                  {formatRupiah(rep.totalAmount)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditingReport(rep)}
                                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 bg-white"
                                  aria-label="Ubah info laporan"
                                  title="Ubah info laporan"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReport(rep)}
                                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg border border-slate-200 bg-white"
                                  aria-label="Batalkan finalisasi laporan"
                                  title="Batalkan finalisasi & hapus arsip"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedBudgetId(rep.budgetId);
                                    setActiveArchiveReport(rep);
                                  }}
                                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                >
                                  Buka &amp; Cetak
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Print-Only Formal Accounting Sheet */}
      <PrintReportSheet
        budget={activeBudget}
        entries={activeExportEntries}
        activeReportBatch={activeArchiveReport}
        options={resolvedPrintOptions}
      />

      {/* Modals */}
      <PrintExportModal
        isOpen={printExportModalOpen}
        budget={activeBudget}
        entries={activeExportEntries}
        activeReportBatch={activeArchiveReport}
        options={resolvedPrintOptions}
        onChangeOptions={setPrintOptions}
        onClose={() => setPrintExportModalOpen(false)}
        onPrintDirect={handlePrint}
        onNotify={showNotice}
      />

      <BudgetModal
        isOpen={budgetModalOpen}
        editingBudget={editingBudget}
        isSaving={isSaving}
        onClose={() => {
          setBudgetModalOpen(false);
          setEditingBudget(null);
        }}
        onSubmit={handleSaveBudget}
      />

      <EntryEditModal
        entry={editingEntry}
        categories={allCategories}
        isSaving={isSaving}
        onClose={() => setEditingEntry(null)}
        onSave={handleUpdateEntry}
      />

      <EntryDetailModal
        entry={detailEntry}
        isBudgetActive={activeBudget?.status === 'active'}
        onClose={() => setDetailEntry(null)}
        onEdit={(entry) => setEditingEntry(entry)}
        onDuplicate={(entry) => void handleDuplicateEntry(entry)}
        onDelete={(entry) => setConfirmDeleteEntry(entry)}
        onPreviewAttachment={(entry) => setPreviewingEntry(entry)}
      />

      <CategoryManagerModal
        isOpen={categoryModalOpen}
        customCategories={customCategories}
        isSaving={isSaving}
        onClose={() => setCategoryModalOpen(false)}
        onCreateCategory={handleCreateCategory}
        onUpdateCategory={handleUpdateCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      <ReportEditModal
        report={editingReport}
        isSaving={isSaving}
        onClose={() => setEditingReport(null)}
        onSave={handleUpdateReport}
      />

      <ReceiptPreviewModal
        entry={previewingEntry}
        onClose={() => setPreviewingEntry(null)}
      />

      <FinalizeReportModal
        isOpen={finalizeModalOpen}
        budget={activeBudget}
        selectedEntries={finalizeCandidates}
        defaultPreparerName={userDisplayName}
        existingReportCount={reports.length}
        isSaving={isSaving}
        onClose={() => {
          setFinalizeModalOpen(false);
          setFinalizeCandidates([]);
        }}
        onConfirm={handleConfirmFinalize}
      />

      {/* Delete Entry Confirmation Modal */}
      {confirmDeleteEntry && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 className="text-base font-semibold text-slate-900">Hapus Draft Bukti?</h2>
            <p className="mt-2 text-sm text-slate-600">
              Catatan dari <strong>{confirmDeleteEntry.vendor}</strong> sebesar{' '}
              <span className="font-mono tabular-nums">
                {formatRupiah(confirmDeleteEntry.amount)}
              </span>{' '}
              akan dihapus dari daftar draft.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteEntry(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteEntry(confirmDeleteEntry)}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
              >
                {isSaving ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Budget Confirmation Modal */}
      {confirmDeleteBudget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 className="text-base font-semibold text-slate-900">Hapus Pos Anggaran?</h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Pos anggaran <strong>{confirmDeleteBudget.title}</strong> ({confirmDeleteBudget.period}) beserta seluruh data draft kwitansi, nota, dan arsip laporan terkait akan dihapus permanen.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteBudget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteBudget(confirmDeleteBudget)}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
              >
                {isSaving ? 'Menghapus...' : 'Hapus Pos Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete / Revert Report Confirmation Modal */}
      {confirmDeleteReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Batalkan Finalisasi Laporan?
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Dokumen arsip <strong className="font-mono">{confirmDeleteReport.reportNumber}</strong> akan dihapus dan {confirmDeleteReport.itemCount} bukti kwitansi/nota di dalamnya akan dikembalikan ke status <strong>Siap Lapor</strong> agar dapat diubah atau disusun ulang.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteReport(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteReport(confirmDeleteReport)}
                disabled={isSaving}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 whitespace-nowrap"
              >
                {isSaving ? 'Memproses...' : 'Ya, Batalkan & Kembalikan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
