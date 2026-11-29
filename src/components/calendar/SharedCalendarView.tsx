import React, { useState, useMemo, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  Users,
  CircleArrowLeft,
  CircleArrowRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  HelpCircle,
  XCircle,
  Calendar as CalendarIcon,
  Download,
  ExternalLink,
  ShieldCheck,
  Star,
  Plus,
  Save,
  Check,
  Info,
  Clock,
  Pencil,
  Trash2,
  X,
  AlignLeft,
  Building2,
  Tag,
  Ban,
  CalendarClock,
  RotateCcw,
  Copy,
  Archive,
  History,
  MapPin,
} from 'lucide-react';
import type {
  Room,
  Member,
  VoteStatus,
  CandidateDate,
  DateRankingResult,
  AgendaStatus,
  ArchiveLifecycle,
  CalendarTabMode,
} from '../../types';
import {
  rankCandidateDates,
  formatDateDisplay,
  formatTimeRange,
  getEffectiveAgendaStatus,
  getArchiveLifecycle,
  getLocalDateString,
  isRoomAdmin,
} from '../../lib/rankingEngine';
import {
  resolveCategory,
  hexToRgba,
  UNCATEGORIZED_ID,
  UNCATEGORIZED_LABEL,
  UNCATEGORIZED_COLOR,
} from '../../lib/categoryColors';
import { storageService } from '../../services/storageService';
import {
  downloadIcsFile,
  getGoogleCalendarUrl,
  buildBroadcastMessage,
} from '../../lib/calendarExport';
import { CategoryManagerModal } from '../room/CategoryManagerModal';
import {
  ApproveEventModal,
  CancelEventModal,
  RescheduleEventModal,
} from '../event/EventActionModals';

interface AgendaEntry {
  room: Room;
  candidate: CandidateDate;
  status: AgendaStatus;
  archiveLifecycle?: ArchiveLifecycle;
  category: { id: string; name: string; color: string; isUncategorized: boolean };
  rankInfo?: DateRankingResult;
}

type ArchiveSubFilter = 'all' | 'terjadwal' | 'terlaksana' | 'cancelled';

interface SharedCalendarViewProps {
  isAllMode: boolean;
  room: Room | null;
  allRooms: Room[];
  activeUser: Member | null;
  /** Filter prop controlling which view this single calendar component renders */
  calendarMode: CalendarTabMode;
  onChangeCalendarMode?: (mode: CalendarTabMode) => void;
}

export const SharedCalendarView: React.FC<SharedCalendarViewProps> = ({
  isAllMode,
  room,
  allRooms,
  activeUser,
  calendarMode,
  onChangeCalendarMode,
}) => {
  const todayStr = getLocalDateString();

  // Live clock for Figma "Time" card (HH : MM)
  const [liveTime, setLiveTime] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')} : ${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [tokenCopied, setTokenCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setLiveTime(
        `${String(d.getHours()).padStart(2, '0')} : ${String(d.getMinutes()).padStart(2, '0')}`
      );
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const displayedRooms = useMemo(() => {
    if (isAllMode) return allRooms;
    return room ? [room] : [];
  }, [isAllMode, room, allRooms]);

  // Approved / Fixed Meetings list across displayed communities (matching Figma "Fixed Meeting" panel)
  const fixedMeetings = useMemo(() => {
    const list: { room: Room; candidate: CandidateDate; formattedShortDate: string }[] = [];
    displayedRooms.forEach((r) => {
      r.candidateDates.forEach((cd) => {
        if (getEffectiveAgendaStatus(cd, r) === 'approved') {
          const [y, m, d] = cd.date.split('-');
          const shortDate = y && m && d ? `${d}/${m}/${y.slice(-2)}` : cd.date;
          list.push({ room: r, candidate: cd, formattedShortDate: shortDate });
        }
      });
    });
    return list.sort((a, b) => a.candidate.date.localeCompare(b.candidate.date));
  }, [displayedRooms]);

  // Filter states
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string>('ALL');
  const [archiveSubFilter, setArchiveSubFilter] = useState<ArchiveSubFilter>('all');

  // Toast feedback after lifecycle transitions
  const [toast, setToast] = useState<{
    message: string;
    actionLabel?: string;
    targetMode?: CalendarTabMode;
  } | null>(null);

  const showToast = (message: string, actionLabel?: string, targetMode?: CalendarTabMode) => {
    setToast({ message, actionLabel, targetMode });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Reset category filter on room switch, archive sub-filter on mode switch
  useEffect(() => {
    setSelectedCategoryKey('ALL');
  }, [room?.token, isAllMode]);

  useEffect(() => {
    setArchiveSubFilter('all');
  }, [calendarMode, room?.token, isAllMode]);

  // Build all entries with resolved status, derived archive lifecycle, category, and attendance stats
  const allEntries = useMemo<AgendaEntry[]>(() => {
    const entries: AgendaEntry[] = [];
    displayedRooms.forEach((r) => {
      const ranked = rankCandidateDates(r, {
        statuses: ['voting', 'approved', 'cancelled'],
      });
      const rankMap = new Map(ranked.map((res) => [res.dateId, res]));

      r.candidateDates.forEach((cd) => {
        const status = getEffectiveAgendaStatus(cd, r);
        const category = resolveCategory(r.categories, cd.categoryId);
        entries.push({
          room: r,
          candidate: cd,
          status,
          archiveLifecycle: status === 'approved' ? getArchiveLifecycle(cd.date, todayStr) : undefined,
          category,
          rankInfo: rankMap.get(cd.id),
        });
      });
    });
    return entries;
  }, [displayedRooms, todayStr]);

  // Step 1: Filter by calendarMode prop ('voting' vs 'archive')
  const modeEntries = useMemo(() => {
    if (calendarMode === 'voting') {
      return allEntries.filter((e) => e.status === 'voting');
    }
    return allEntries.filter((e) => e.status === 'approved' || e.status === 'cancelled');
  }, [allEntries, calendarMode]);

  // Build Category Chips (single room uses exact category.id; ALL mode groups by category name)
  const categoryChips = useMemo(() => {
    if (!isAllMode && room) {
      const chips = (room.categories || []).map((cat) => ({
        key: cat.id,
        name: cat.name,
        color: cat.color,
        count: modeEntries.filter(
          (e) => !e.category.isUncategorized && e.category.id === cat.id
        ).length,
      }));
      const uncategorizedCount = modeEntries.filter((e) => e.category.isUncategorized).length;
      return { chips, uncategorizedCount };
    }

    // ALL mode: aggregate distinct category names across communities
    const byName = new Map<string, { key: string; name: string; color: string; count: number }>();
    allRooms.forEach((r) => {
      (r.categories || []).forEach((cat) => {
        const key = `NAME::${cat.name.toLowerCase()}`;
        if (!byName.has(key)) {
          byName.set(key, { key, name: cat.name, color: cat.color, count: 0 });
        }
      });
    });
    modeEntries.forEach((e) => {
      if (!e.category.isUncategorized) {
        const key = `NAME::${e.category.name.toLowerCase()}`;
        const existing = byName.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          byName.set(key, {
            key,
            name: e.category.name,
            color: e.category.color,
            count: 1,
          });
        }
      }
    });
    const uncategorizedCount = modeEntries.filter((e) => e.category.isUncategorized).length;
    return { chips: Array.from(byName.values()), uncategorizedCount };
  }, [isAllMode, room, allRooms, modeEntries]);

  // Step 2: Filter by selected category chip
  const categoryFilteredEntries = useMemo(() => {
    if (selectedCategoryKey === 'ALL') return modeEntries;
    if (selectedCategoryKey === UNCATEGORIZED_ID) {
      return modeEntries.filter((e) => e.category.isUncategorized);
    }
    if (selectedCategoryKey.startsWith('NAME::')) {
      const targetName = selectedCategoryKey.slice(6);
      return modeEntries.filter(
        (e) => !e.category.isUncategorized && e.category.name.toLowerCase() === targetName
      );
    }
    return modeEntries.filter(
      (e) => !e.category.isUncategorized && e.category.id === selectedCategoryKey
    );
  }, [modeEntries, selectedCategoryKey]);

  // Archive sub-filter counts (derived purely from date comparison + cancelled status)
  const archiveCounts = useMemo(() => {
    let terjadwal = 0;
    let terlaksana = 0;
    let cancelled = 0;
    categoryFilteredEntries.forEach((e) => {
      if (e.status === 'cancelled') cancelled++;
      else if (e.archiveLifecycle === 'terlaksana') terlaksana++;
      else terjadwal++;
    });
    return {
      all: categoryFilteredEntries.length,
      terjadwal,
      terlaksana,
      cancelled,
    };
  }, [categoryFilteredEntries]);

  // Step 3: Apply archive sub-filter when in archive mode
  const filteredEntries = useMemo(() => {
    if (calendarMode !== 'archive' || archiveSubFilter === 'all') {
      return categoryFilteredEntries;
    }
    if (archiveSubFilter === 'cancelled') {
      return categoryFilteredEntries.filter((e) => e.status === 'cancelled');
    }
    return categoryFilteredEntries.filter(
      (e) => e.status === 'approved' && e.archiveLifecycle === archiveSubFilter
    );
  }, [calendarMode, archiveSubFilter, categoryFilteredEntries]);

  // Group filtered entries by date 'YYYY-MM-DD'
  const agendasByDateStr = useMemo(() => {
    const map = new Map<string, AgendaEntry[]>();
    filteredEntries.forEach((entry) => {
      const list = map.get(entry.candidate.date) || [];
      list.push(entry);
      map.set(entry.candidate.date, list);
    });
    return map;
  }, [filteredEntries]);

  // Calendar month & selected date/agenda state
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [selectedAgendaId, setSelectedAgendaId] = useState<string | null>(null);

  // Auto-focus a relevant agenda when switching room, calendarMode, or category filter
  useEffect(() => {
    const existingOnCurrent = agendasByDateStr.get(selectedDateStr);
    if (existingOnCurrent && existingOnCurrent.length > 0) {
      if (!selectedAgendaId || !existingOnCurrent.some((e) => e.candidate.id === selectedAgendaId)) {
        setSelectedAgendaId(existingOnCurrent[0].candidate.id);
      }
      return;
    }

    if (filteredEntries.length === 0) {
      setSelectedAgendaId(null);
      return;
    }

    // Pick smartest default entry
    const sortedAsc = [...filteredEntries].sort((a, b) =>
      a.candidate.date.localeCompare(b.candidate.date)
    );
    const upcoming = sortedAsc.find((e) => e.candidate.date >= todayStr);
    const target = upcoming || sortedAsc[sortedAsc.length - 1];

    if (target) {
      setSelectedDateStr(target.candidate.date);
      setSelectedAgendaId(target.candidate.id);
      const [y, m] = target.candidate.date.split('-').map(Number);
      if (y && m) {
        setCurrentMonthDate(new Date(y, m - 1, 1));
      }
    }
  }, [room?.token, isAllMode, calendarMode, selectedCategoryKey, archiveSubFilter, filteredEntries.length]);

  const agendasOnSelectedDate = agendasByDateStr.get(selectedDateStr) || [];

  const activeAgendaEntry: AgendaEntry | null = useMemo(() => {
    if (agendasOnSelectedDate.length === 0) return null;
    if (selectedAgendaId) {
      const found = agendasOnSelectedDate.find((e) => e.candidate.id === selectedAgendaId);
      if (found) return found;
    }
    return agendasOnSelectedDate[0];
  }, [agendasOnSelectedDate, selectedAgendaId]);

  // Admin checks
  const isCurrentRoomAdmin = !isAllMode && isRoomAdmin(activeUser, room);
  const isAdminForSelectedEntry = activeAgendaEntry
    ? isRoomAdmin(activeUser, activeAgendaEntry.room)
    : isCurrentRoomAdmin;
  const canCreateAgenda = isAllMode
    ? allRooms.some((r) => isRoomAdmin(activeUser, r))
    : isCurrentRoomAdmin;

  // Draft voting state
  const [draftVote, setDraftVote] = useState<VoteStatus | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isSavedFeedback, setIsSavedFeedback] = useState(false);
  const [copiedBroadcast, setCopiedBroadcast] = useState(false);

  // Modals state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [approveTarget, setApproveTarget] = useState<AgendaEntry | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AgendaEntry | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<AgendaEntry | null>(null);

  // Agenda CRUD Modal state
  const [crudModalOpen, setCrudModalOpen] = useState(false);
  const [crudMode, setCrudMode] = useState<'create' | 'edit'>('create');
  const [editingEntry, setEditingEntry] = useState<AgendaEntry | null>(null);
  const [formCommunityToken, setFormCommunityToken] = useState<string>('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formStartTime, setFormStartTime] = useState('14:00');
  const [formEndTime, setFormEndTime] = useState('16:00');
  const [formDescription, setFormDescription] = useState('');

  const activeVotes = activeAgendaEntry
    ? activeAgendaEntry.room.votes[activeAgendaEntry.candidate.id] || []
    : [];

  const committedUserVote =
    activeUser && activeAgendaEntry
      ? activeVotes.find((v) => v.memberId === activeUser.id)
      : null;

  useEffect(() => {
    if (committedUserVote) {
      setDraftVote(committedUserVote.status);
    } else {
      setDraftVote(null);
    }
    setIsSavedFeedback(false);
    setCopiedBroadcast(false);
  }, [selectedDateStr, activeAgendaEntry?.candidate.id, activeUser?.id, committedUserVote?.status]);

  // Members shown in Left Panel
  const panelMembers = useMemo(() => {
    if (activeAgendaEntry) return activeAgendaEntry.room.members;
    if (!isAllMode && room) return room.members;
    const map = new Map<string, Member>();
    allRooms.forEach((r) => r.members.forEach((m) => map.set(m.id, m)));
    return Array.from(map.values());
  }, [activeAgendaEntry, isAllMode, room, allRooms]);

  // Month helpers
  const prevMonth = () =>
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  const nextMonth = () =>
    setCurrentMonthDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  const jumpToToday = () => {
    const now = new Date();
    setCurrentMonthDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateStr(todayStr);
    const entries = agendasByDateStr.get(todayStr) || [];
    setSelectedAgendaId(entries[0]?.candidate.id || null);
  };

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(
    currentMonthDate
  );

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7;

  // Vote commit
  const handleCommitVote = () => {
    if (!activeUser || !activeAgendaEntry || !draftVote) return;
    storageService.submitVote(
      activeAgendaEntry.room.token,
      activeUser.id,
      activeUser.name,
      activeAgendaEntry.candidate.id,
      draftVote
    );
    setIsSavedFeedback(true);
    setTimeout(() => setIsSavedFeedback(false), 2500);
  };

  // Lifecycle handlers
  const handleConfirmApprove = (notes: string) => {
    if (!approveTarget) return;
    storageService.finalizeSchedule(approveTarget.room.token, approveTarget.candidate.id, notes);
    confetti({
      particleCount: 85,
      spread: 70,
      origin: { y: 0.6 },
    });
    showToast(
      `Acara "${approveTarget.candidate.label || approveTarget.room.name}" disetujui dan dipindahkan ke Arsip.`,
      'Buka Arsip',
      'archive'
    );
  };

  const handleConfirmCancel = (reason: string) => {
    if (!cancelTarget) return;
    if (cancelTarget.status === 'approved') {
      storageService.cancelApprovedEvent(cancelTarget.room.token, cancelTarget.candidate.id, reason);
      showToast(
        `Acara "${cancelTarget.candidate.label || cancelTarget.room.name}" ditandai sebagai dibatalkan di Arsip.`
      );
    } else {
      storageService.cancelVoting(cancelTarget.room.token, cancelTarget.candidate.id, reason);
      showToast(
        `Voting "${cancelTarget.candidate.label || cancelTarget.room.name}" dibatalkan dan dicatat di Arsip.`,
        'Lihat Arsip',
        'archive'
      );
    }
  };

  const handleConfirmReschedule = (params: {
    newDate: string;
    newStartTime?: string;
    newEndTime?: string;
    reason?: string;
    reopenVoting?: boolean;
    resetVotes?: boolean;
  }) => {
    if (!rescheduleTarget) return;
    storageService.rescheduleEvent(rescheduleTarget.room.token, rescheduleTarget.candidate.id, params);

    const movedToVoting =
      Boolean(params.reopenVoting) ||
      (rescheduleTarget.status === 'cancelled' &&
        rescheduleTarget.candidate.cancelledFrom === 'voting');

    const [y, m] = params.newDate.split('-').map(Number);
    if (!movedToVoting && y && m) {
      setSelectedDateStr(params.newDate);
      setSelectedAgendaId(rescheduleTarget.candidate.id);
      setCurrentMonthDate(new Date(y, m - 1, 1));
    }

    if (movedToVoting) {
      showToast(
        `Acara "${rescheduleTarget.candidate.label || rescheduleTarget.room.name}" dijadwalkan ke ${formatDateDisplay(params.newDate)} dan dibuka untuk voting.`,
        'Lihat Sedang Divoting',
        'voting'
      );
    } else {
      showToast(
        `Jadwal "${rescheduleTarget.candidate.label || rescheduleTarget.room.name}" berhasil diundur ke ${formatDateDisplay(params.newDate)}.`
      );
    }
  };

  const handleReopenToVoting = (entry: AgendaEntry) => {
    if (
      window.confirm(
        `Buka kembali voting untuk "${entry.candidate.label || entry.room.name}" ke tab Sedang Divoting?`
      )
    ) {
      storageService.reopenVoting(entry.room.token, entry.candidate.id);
      showToast(
        `"${entry.candidate.label || entry.room.name}" dibuka kembali ke tab Sedang divoting.`,
        'Buka Sedang Divoting',
        'voting'
      );
    }
  };

  const handleRestoreApproved = (entry: AgendaEntry) => {
    storageService.restoreApprovedEvent(entry.room.token, entry.candidate.id);
    showToast(
      `Acara "${entry.candidate.label || entry.room.name}" dipulihkan kembali sebagai acara disetujui.`
    );
  };

  const handleCopyBroadcast = (entry: AgendaEntry) => {
    const text = buildBroadcastMessage(entry.room, entry.candidate);
    navigator.clipboard.writeText(text);
    setCopiedBroadcast(true);
    setTimeout(() => setCopiedBroadcast(false), 2000);
  };

  // CRUD handlers
  const adminRooms = useMemo(
    () => allRooms.filter((r) => isRoomAdmin(activeUser, r)),
    [allRooms, activeUser]
  );

  const formTargetRoom = useMemo(() => {
    if (crudMode === 'edit' && editingEntry) return editingEntry.room;
    if (!isAllMode && room) return room;
    return allRooms.find((r) => r.token === formCommunityToken) || adminRooms[0] || allRooms[0] || null;
  }, [crudMode, editingEntry, isAllMode, room, allRooms, formCommunityToken, adminRooms]);

  const openCreateModal = (dateOverride?: string) => {
    setCrudMode('create');
    setEditingEntry(null);
    const defaultRoom = room || adminRooms[0] || allRooms[0] || null;
    setFormCommunityToken(defaultRoom?.token || '');
    setFormTitle('');
    // Pre-select active category filter if creating within a single room's category filter
    if (
      !isAllMode &&
      selectedCategoryKey !== 'ALL' &&
      selectedCategoryKey !== UNCATEGORIZED_ID
    ) {
      setFormCategoryId(selectedCategoryKey);
    } else {
      setFormCategoryId('');
    }
    setFormDate(dateOverride || selectedDateStr);
    setFormStartTime('14:00');
    setFormEndTime('16:00');
    setFormDescription('');
    setCrudModalOpen(true);
  };

  const openEditModal = (entry: AgendaEntry) => {
    setCrudMode('edit');
    setEditingEntry(entry);
    setFormCommunityToken(entry.room.token);
    setFormTitle(entry.candidate.label || '');
    setFormCategoryId(entry.candidate.categoryId || '');
    setFormDate(entry.candidate.date);
    setFormStartTime(entry.candidate.startTime || '');
    setFormEndTime(entry.candidate.endTime || '');
    setFormDescription(entry.candidate.description || '');
    setCrudModalOpen(true);
  };

  const handleSaveAgendaForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDate) return;

    if (crudMode === 'create') {
      const targetToken = formCommunityToken || room?.token || adminRooms[0]?.token;
      if (!targetToken) return;
      const created = storageService.addAgenda(targetToken, {
        date: formDate,
        startTime: formStartTime || undefined,
        endTime: formEndTime || undefined,
        label: formTitle.trim(),
        description: formDescription.trim(),
        categoryId: formCategoryId || undefined,
      });
      if (created) {
        if (calendarMode === 'archive' && onChangeCalendarMode) {
          onChangeCalendarMode('voting');
        }
        setSelectedDateStr(created.date);
        setSelectedAgendaId(created.id);
        const [y, m] = created.date.split('-').map(Number);
        if (y && m) setCurrentMonthDate(new Date(y, m - 1, 1));
      }
    } else if (crudMode === 'edit' && editingEntry) {
      storageService.updateAgenda(editingEntry.room.token, editingEntry.candidate.id, {
        date: formDate,
        startTime: formStartTime || undefined,
        endTime: formEndTime || undefined,
        label: formTitle.trim(),
        description: formDescription.trim(),
        categoryId: formCategoryId,
      });
      setSelectedDateStr(formDate);
      setSelectedAgendaId(editingEntry.candidate.id);
    }

    setCrudModalOpen(false);
  };

  const handleDeleteAgenda = (entry: AgendaEntry) => {
    if (
      window.confirm(
        `Hapus permanen agenda "${entry.candidate.label || entry.candidate.date}" beserta seluruh datanya?`
      )
    ) {
      storageService.deleteAgenda(entry.room.token, entry.candidate.id);
      setSelectedAgendaId(null);
    }
  };

  const dayHeaders = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const hasUnsavedChanges =
    activeAgendaEntry &&
    activeAgendaEntry.status === 'voting' &&
    draftVote !== (committedUserVote?.status || null);

  return (
    <div className="w-full space-y-4">
      {/* Action Feedback Toast */}
      {toast && (
        <div className="w-full p-3 rounded-xl bg-slate-900 text-white text-xs flex items-center justify-between gap-3 shadow-md animate-in fade-in duration-150">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{toast.message}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {toast.actionLabel && toast.targetMode && onChangeCalendarMode && (
              <button
                type="button"
                onClick={() => {
                  onChangeCalendarMode(toast.targetMode!);
                  setToast(null);
                }}
                className="px-2.5 py-1 rounded-lg bg-white text-slate-900 font-bold hover:bg-slate-100 transition"
              >
                {toast.actionLabel} →
              </button>
            )}
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 text-slate-400 hover:text-white transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* CATEGORY FILTER CHIPS BAR (Above Calendar)                */}
      {/* ========================================================= */}
      <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs px-4 py-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
              <Tag className="w-3.5 h-3.5" />
              <span>Kategori:</span>
            </span>

            {/* Chip: Semua */}
            <button
              type="button"
              onClick={() => setSelectedCategoryKey('ALL')}
              className={`px-2.5 py-1 rounded-full text-xs font-bold border transition flex items-center gap-1.5 ${
                selectedCategoryKey === 'ALL'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>Semua</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  selectedCategoryKey === 'ALL'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {modeEntries.length}
              </span>
            </button>

            {/* Chips: Room Categories */}
            {categoryChips.chips.map((chip) => {
              const isSelected = selectedCategoryKey === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setSelectedCategoryKey(chip.key)}
                  className="px-2.5 py-1 rounded-full text-xs font-bold border transition flex items-center gap-1.5"
                  style={
                    isSelected
                      ? {
                          backgroundColor: chip.color,
                          borderColor: chip.color,
                          color: '#ffffff',
                        }
                      : {
                          backgroundColor: hexToRgba(chip.color, 0.08),
                          borderColor: hexToRgba(chip.color, 0.28),
                          color: chip.color,
                        }
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: isSelected ? '#ffffff' : chip.color }}
                  />
                  <span>{chip.name}</span>
                  <span
                    className="text-[10px] px-1.5 rounded-full"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(255,255,255,0.22)'
                        : hexToRgba(chip.color, 0.14),
                    }}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}

            {/* Chip: Lainnya (Uncategorized) */}
            {(categoryChips.uncategorizedCount > 0 ||
              selectedCategoryKey === UNCATEGORIZED_ID) && (
              <button
                type="button"
                onClick={() => setSelectedCategoryKey(UNCATEGORIZED_ID)}
                className={`px-2.5 py-1 rounded-full text-xs font-bold border transition flex items-center gap-1.5 ${
                  selectedCategoryKey === UNCATEGORIZED_ID
                    ? 'bg-slate-600 text-white border-slate-600'
                    : 'bg-slate-100/80 text-slate-600 border-slate-200 hover:bg-slate-200/70'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      selectedCategoryKey === UNCATEGORIZED_ID ? '#ffffff' : UNCATEGORIZED_COLOR,
                  }}
                />
                <span>{UNCATEGORIZED_LABEL}</span>
                <span
                  className={`text-[10px] px-1.5 rounded-full ${
                    selectedCategoryKey === UNCATEGORIZED_ID
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {categoryChips.uncategorizedCount}
                </span>
              </button>
            )}
          </div>

          {/* Admin-only: Manage Categories Button */}
          {isCurrentRoomAdmin && room && (
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold flex items-center gap-1 transition shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Kelola Kategori</span>
            </button>
          )}
        </div>

        {/* Archive Sub-Filter Bar (only when viewing Arsip) */}
        {calendarMode === 'archive' && (
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
                <Archive className="w-3.5 h-3.5" />
                <span>Status Arsip:</span>
              </span>

              {(
                [
                  { id: 'all', label: 'Semua Arsip', count: archiveCounts.all, activeCls: 'bg-slate-800 text-white border-slate-800' },
                  { id: 'terjadwal', label: 'Terjadwal', count: archiveCounts.terjadwal, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                  { id: 'terlaksana', label: 'Terlaksana', count: archiveCounts.terlaksana, activeCls: 'bg-teal-600 text-white border-teal-600' },
                  { id: 'cancelled', label: 'Dibatalkan', count: archiveCounts.cancelled, activeCls: 'bg-rose-600 text-white border-rose-600' },
                ] as const
              ).map((pill) => {
                const isActive = archiveSubFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setArchiveSubFilter(pill.id)}
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border transition flex items-center gap-1.5 ${
                      isActive
                        ? pill.activeCls
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`text-[10px] px-1 rounded ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <span className="text-[11px] text-slate-400">
              Terjadwal &amp; Terlaksana dibedakan otomatis berdasarkan tanggal hari ini
            </span>
          </div>
        )}
      </div>

      {/* Dynamic Full-Width 3-Panel Layout: MEMBER | CALENDAR | DETAIL */}
      <div className="w-full flex flex-col lg:flex-row gap-5 items-start">
        {/* ========================================================= */}
        {/* PANEL 1: LEFT SIDEBAR (Figma: Name -> Members -> Token)   */}
        {/* ========================================================= */}
        <div className="w-full lg:w-64 xl:w-72 shrink-0 flex flex-col gap-3">
          {/* Top Card: Community Name (matching Figma "Circle 1" box) */}
          <div className="bg-white rounded-2xl border border-slate-300/90 shadow-xs px-4 py-5 text-center">
            <h2 className="text-lg font-extrabold text-black tracking-tight truncate">
              {isAllMode ? 'All Communities' : room?.name || 'Community'}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
              {isAllMode
                ? `${allRooms.length} Communities tergabung`
                : `${panelMembers.length} Anggota`}
            </p>
          </div>

          {/* Middle Card: Members */}
          <div className="bg-white rounded-2xl border border-slate-300/90 shadow-xs p-4 space-y-3">
            <div className="border-b border-slate-100 pb-2.5 text-center">
              <h3 className="text-sm font-extrabold text-black tracking-tight flex items-center justify-center gap-1.5">
                <Users className="w-4 h-4 text-slate-700" />
                <span>Members</span>
              </h3>
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
              {panelMembers.map((member) => {
                const mVote = activeAgendaEntry
                  ? activeVotes.find((v) => v.memberId === member.id)
                  : null;
                const isCurrentUser = activeUser?.id === member.id;

                return (
                  <div
                    key={member.id}
                    className={`p-2 rounded-xl border transition flex items-center justify-between gap-2 ${
                      isCurrentUser
                        ? 'bg-blue-50/70 border-blue-200'
                        : 'bg-slate-50/50 border-slate-200/70 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full ${
                          member.avatarColor || 'bg-slate-300'
                        } text-white text-xs flex items-center justify-center font-bold shrink-0 shadow-2xs`}
                      >
                        {member.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate flex items-center gap-1">
                          <span className="truncate">{member.name.split(' ')[0]}</span>
                          {member.isMustAttend && (
                            <span title="Anggota Wajib">
                              <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {member.role === 'admin' ? 'Admin' : 'Member'}
                          {isCurrentUser && (
                            <span className="text-blue-600 font-semibold ml-1">(Anda)</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {activeAgendaEntry ? (
                        mVote?.status === 'available' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Bisa</span>
                          </span>
                        ) : mVote?.status === 'tentative' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                            <HelpCircle className="w-3 h-3" />
                            <span>Ragu</span>
                          </span>
                        ) : mVote?.status === 'unavailable' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">
                            <XCircle className="w-3 h-3" />
                            <span>Tidak</span>
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Belum</span>
                        )
                      ) : (
                        <span className="text-[10px] text-slate-300">-</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Card: Stacked Token Box (matching Figma "Token" / "237187") */}
          {!isAllMode && room && (
            <div className="bg-white rounded-2xl border border-slate-300/90 shadow-xs overflow-hidden">
              <div className="py-3 px-4 border-b border-slate-200 text-center bg-slate-50/60">
                <span className="text-sm font-bold text-black tracking-tight">Token</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(room.token);
                  setTokenCopied(true);
                  setTimeout(() => setTokenCopied(false), 2000);
                }}
                title="Klik untuk menyalin token"
                className="w-full py-5 px-4 flex flex-col items-center justify-center gap-1 hover:bg-slate-50 transition group"
              >
                <span className="font-mono text-xl font-extrabold text-black tracking-wider">
                  {room.token}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 group-hover:text-blue-600 flex items-center gap-1 transition">
                  {tokenCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-600">Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Klik untuk salin</span>
                    </>
                  )}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* PANEL 2: CALENDAR (Figma: Centered <- MONTH -> + Tiles)   */}
        {/* ========================================================= */}
        <div className="w-full lg:flex-1 min-w-0 bg-white rounded-2xl border border-slate-300/90 shadow-xs p-4 sm:p-5 space-y-4">
          {/* Centered Month Header matching Figma (<- MONTH ->) */}
          <div className="border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 hidden sm:inline">
              {calendarMode === 'voting' ? 'Voting' : 'Arsip'}
            </span>

            <div className="flex items-center justify-center gap-3 mx-auto">
              <button
                type="button"
                onClick={prevMonth}
                className="p-1 text-slate-700 hover:text-black hover:scale-105 transition"
                title="Bulan sebelumnya"
              >
                <CircleArrowLeft className="w-6 h-6 stroke-[1.75]" />
              </button>
              <h2 className="text-lg sm:text-xl font-bold text-black uppercase tracking-wide min-w-[170px] text-center">
                {monthName}
              </h2>
              <button
                type="button"
                onClick={nextMonth}
                className="p-1 text-slate-700 hover:text-black hover:scale-105 transition"
                title="Bulan berikutnya"
              >
                <CircleArrowRight className="w-6 h-6 stroke-[1.75]" />
              </button>
            </div>

            <button
              type="button"
              onClick={jumpToToday}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition shrink-0"
            >
              Hari Ini
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            {dayHeaders.map((dh, i) => (
              <div key={i}>{dh}</div>
            ))}
          </div>

          {/* Monthly Day Grid — Figma Color-Coded Tiles */}
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="h-22 rounded-xl bg-slate-100/40 border border-slate-100 opacity-30"
              />
            ))}

            {Array.from({ length: daysInMonth }).map((_, dayIndex) => {
              const dayNum = dayIndex + 1;
              const padMonth = String(month + 1).padStart(2, '0');
              const padDay = String(dayNum).padStart(2, '0');
              const dateStr = `${year}-${padMonth}-${padDay}`;

              const entriesOnDay = agendasByDateStr.get(dateStr) || [];
              const primaryEntry = entriesOnDay[0] || null;
              const isSelected = selectedDateStr === dateStr;
              const isToday = dateStr === todayStr;

              const pct = primaryEntry?.rankInfo?.availabilityPercentage ?? 0;
              const minTurnout = primaryEntry?.room.criteria.minTurnoutPercentage || 50;
              const hasVotes =
                primaryEntry &&
                (primaryEntry.room.votes[primaryEntry.candidate.id]?.length || 0) > 0;
              const hasRescheduled = entriesOnDay.some(
                (e) => Boolean(e.candidate.rescheduledFrom) && e.status !== 'cancelled'
              );

              // Figma status color mapping:
              // Blue (#0088ff): Selected
              // Red (#ff383c): Cancelled
              // Green (#34c759): Approved (or meets threshold in voting)
              // Yellow (#ffcc00): Insufficient (below threshold in voting)
              // Grey (#e2e8f0 / #d9d9d9): Not selected / empty
              let tileClasses =
                'bg-[#e5e7eb]/70 hover:bg-[#d9d9d9]/80 border-slate-200/80 text-slate-600';
              if (isSelected) {
                tileClasses =
                  'bg-[#0088ff] border-[#0066cc] text-white shadow-md ring-2 ring-[#0088ff]/35';
              } else if (primaryEntry) {
                if (primaryEntry.status === 'cancelled') {
                  tileClasses =
                    'bg-[#ff383c]/15 hover:bg-[#ff383c]/25 border-[#ff383c]/60 text-rose-900';
                } else if (primaryEntry.status === 'approved') {
                  tileClasses =
                    'bg-[#34c759]/20 hover:bg-[#34c759]/30 border-[#34c759]/70 text-emerald-950';
                } else if (pct >= minTurnout) {
                  tileClasses =
                    'bg-[#34c759]/15 hover:bg-[#34c759]/25 border-[#34c759]/50 text-emerald-950';
                } else {
                  tileClasses =
                    'bg-[#ffcc00]/25 hover:bg-[#ffcc00]/35 border-[#eab308]/70 text-amber-950';
                }
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDateStr(dateStr);
                    setSelectedAgendaId(entriesOnDay[0]?.candidate.id || null);
                  }}
                  style={
                    primaryEntry && !isSelected
                      ? {
                          borderLeftWidth: '3px',
                          borderLeftColor: primaryEntry.category.color,
                        }
                      : undefined
                  }
                  className={`h-22 rounded-xl border text-left p-1.5 flex flex-col justify-between transition-all duration-150 relative overflow-hidden ${tileClasses}`}
                >
                  {/* Top Row: Day number + Category color dots */}
                  <div className="flex items-start justify-between w-full gap-1">
                    <span
                      className={`text-xs font-extrabold leading-none ${
                        isToday && !isSelected
                          ? 'px-1.5 py-0.5 rounded-md bg-black text-white text-[10px]'
                          : isSelected
                          ? 'text-white'
                          : primaryEntry
                          ? 'text-slate-900'
                          : 'text-slate-500'
                      }`}
                    >
                      {dayNum}
                    </span>

                    {entriesOnDay.length > 0 && (
                      <div className="flex items-center gap-0.5 flex-wrap justify-end max-w-[60%]">
                        {entriesOnDay.slice(0, 3).map((e) => (
                          <span
                            key={e.candidate.id}
                            title={`${e.category.name}: ${e.candidate.label || e.room.name}`}
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isSelected ? 'ring-1 ring-white/80' : ''
                            }`}
                            style={{ backgroundColor: e.category.color }}
                          />
                        ))}
                        {entriesOnDay.length > 3 && (
                          <span
                            className={`text-[9px] font-bold ${
                              isSelected ? 'text-white' : 'text-slate-600'
                            }`}
                          >
                            +{entriesOnDay.length - 3}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Middle: Short agenda title preview */}
                  {primaryEntry && (
                    <p
                      className={`text-[10px] font-semibold truncate w-full leading-tight hidden sm:block ${
                        isSelected
                          ? 'text-white/95'
                          : primaryEntry.status === 'cancelled'
                          ? 'text-rose-700/80 line-through'
                          : 'text-slate-800'
                      }`}
                    >
                      {primaryEntry.candidate.label || primaryEntry.room.name}
                    </p>
                  )}

                  {/* Bottom: Mode-aware status pill (blank if no agenda) */}
                  <div className="w-full">
                    {primaryEntry ? (
                      calendarMode === 'voting' ? (
                        <div
                          className={`w-full py-0.5 px-1 rounded-md text-[10px] font-bold text-center truncate flex items-center justify-center gap-1 ${
                            isSelected
                              ? 'bg-white/25 text-white'
                              : pct >= minTurnout
                              ? 'bg-[#34c759] text-white'
                              : 'bg-[#ffcc00] text-slate-900'
                          }`}
                        >
                          {hasRescheduled && <CalendarClock className="w-2.5 h-2.5 shrink-0" />}
                          <span className="truncate">
                            {hasVotes ? `${pct}% Hadir` : 'Voting'}
                          </span>
                        </div>
                      ) : primaryEntry.status === 'cancelled' ? (
                        <div
                          className={`w-full py-0.5 px-1 rounded-md text-[10px] font-bold text-center truncate line-through ${
                            isSelected ? 'bg-white/25 text-white' : 'bg-[#ff383c] text-white'
                          }`}
                        >
                          Cancelled
                        </div>
                      ) : primaryEntry.archiveLifecycle === 'terlaksana' ? (
                        <div
                          className={`w-full py-0.5 px-1 rounded-md text-[10px] font-bold text-center truncate ${
                            isSelected ? 'bg-white/25 text-white' : 'bg-teal-600 text-white'
                          }`}
                        >
                          ✓ Terlaksana
                        </div>
                      ) : (
                        <div
                          className={`w-full py-0.5 px-1 rounded-md text-[10px] font-bold text-center truncate flex items-center justify-center gap-0.5 ${
                            isSelected ? 'bg-white/25 text-white' : 'bg-[#34c759] text-white'
                          }`}
                        >
                          {hasRescheduled && <CalendarClock className="w-2.5 h-2.5 shrink-0" />}
                          <span>Approved</span>
                        </div>
                      )
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Bottom Legend matching Figma "Keterangan:" */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs flex-wrap gap-3">
            <div className="flex items-center gap-3 flex-wrap text-[11px] font-semibold text-slate-700">
              <span className="font-extrabold text-black">Keterangan:</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#ff383c] inline-block" />
                Red: Cancelled
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#ffcc00] inline-block" />
                Yellow: Insufficient
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#34c759] inline-block" />
                Green: Approved
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0088ff] inline-block" />
                Blue: Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#d9d9d9] inline-block" />
                Grey: Not selected
              </span>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* PANEL 3: RIGHT SIDEBAR (Figma: Time + Fixed Meeting + Detail) */}
        {/* ========================================================= */}
        <div className="w-full lg:w-80 xl:w-96 shrink-0 flex flex-col gap-3">
          {/* Card 1: Live Digital Clock (matching Figma "Time / 23 : 59") */}
          <div className="bg-white rounded-2xl border border-slate-300/90 shadow-xs py-5 px-4 text-center">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Time</p>
            <p className="text-3xl font-extrabold text-black tracking-tight font-mono mt-1">
              {liveTime}
            </p>
          </div>

          {/* Card 2: Fixed Meeting List (matching Figma "Fixed Meeting" + DD/MM/YY rows) */}
          <div className="bg-white rounded-2xl border border-slate-300/90 shadow-xs p-3.5 space-y-2.5">
            <div className="py-2.5 px-3 border border-slate-200 rounded-xl text-center bg-slate-50/60">
              <h3 className="text-sm font-extrabold text-black tracking-tight">Fixed Meeting</h3>
            </div>

            {fixedMeetings.length > 0 ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                {fixedMeetings.map(({ room: mRoom, candidate: mCand, formattedShortDate }) => (
                  <button
                    key={`${mRoom.token}-${mCand.id}`}
                    type="button"
                    onClick={() => {
                      if (calendarMode !== 'archive' && onChangeCalendarMode) {
                        onChangeCalendarMode('archive');
                      }
                      setSelectedDateStr(mCand.date);
                      setSelectedAgendaId(mCand.id);
                      const [y, m] = mCand.date.split('-').map(Number);
                      if (y && m) setCurrentMonthDate(new Date(y, m - 1, 1));
                    }}
                    className="w-full p-2 border border-slate-200 hover:border-[#34c759] hover:bg-emerald-50/40 rounded-xl flex items-center gap-3 text-left transition"
                  >
                    <div className="w-12 h-12 rounded-lg border border-slate-300 bg-slate-50 flex flex-col items-center justify-center shrink-0">
                      <span className="text-[9px] font-bold text-emerald-700 uppercase">FIX</span>
                      <span className="text-sm font-black text-black leading-none">
                        {mCand.date.split('-')[2]}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-black font-mono">
                        {formattedShortDate}
                      </p>
                      <p className="text-xs font-semibold text-slate-700 truncate">
                        {mCand.label || mRoom.name}
                      </p>
                      {mCand.startTime && (
                        <p className="text-[10px] text-slate-400">{formatTimeRange(mCand)}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center py-4">
                Belum ada Fixed Meeting yang disetujui.
              </p>
            )}
          </div>

          {/* Card 3: Selected Agenda Detail / Voting / Archive Actions */}
          <div className="bg-white rounded-2xl border border-slate-300/90 shadow-xs p-4 sm:p-5 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-2">
              {calendarMode === 'voting' ? (
                <CalendarIcon className="w-4 h-4 text-amber-500" />
              ) : (
                <Archive className="w-4 h-4 text-emerald-600" />
              )}
              <span>{calendarMode === 'voting' ? 'DETAIL VOTING' : 'REKOD ARSIP'}</span>
            </h2>

            {canCreateAgenda && (
              <button
                type="button"
                onClick={() => openCreateModal(selectedDateStr)}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 transition active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Voting Baru</span>
              </button>
            )}
          </div>

          {/* Multiple agenda switcher when selected date has >1 agenda */}
          {agendasOnSelectedDate.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {agendasOnSelectedDate.map((entry) => {
                const isActive = activeAgendaEntry?.candidate.id === entry.candidate.id;
                return (
                  <button
                    key={entry.candidate.id}
                    type="button"
                    onClick={() => setSelectedAgendaId(entry.candidate.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 border transition flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: entry.category.color }}
                    />
                    <span>{entry.candidate.label || 'Agenda'}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Agenda Detail Card */}
          {activeAgendaEntry ? (
            <div className="space-y-4">
              {/* Top Card: Category, Status Badge, Date, Time, Description, Edit/Delete */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                {/* Badges Row */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {/* Category Badge */}
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                      style={{
                        backgroundColor: hexToRgba(activeAgendaEntry.category.color, 0.12),
                        borderColor: hexToRgba(activeAgendaEntry.category.color, 0.3),
                        color: activeAgendaEntry.category.color,
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: activeAgendaEntry.category.color }}
                      />
                      <span>{activeAgendaEntry.category.name}</span>
                    </span>

                    {/* Lifecycle Status Badge */}
                    {activeAgendaEntry.status === 'voting' ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                        Sedang Divoting
                      </span>
                    ) : activeAgendaEntry.status === 'cancelled' ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                        {activeAgendaEntry.candidate.cancelledFrom === 'approved'
                          ? 'Acara Dibatalkan'
                          : 'Voting Dibatalkan'}
                      </span>
                    ) : activeAgendaEntry.archiveLifecycle === 'terlaksana' ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                        ✓ Terlaksana
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                        Terjadwal
                      </span>
                    )}

                    {/* Rescheduled Indicator */}
                    {activeAgendaEntry.candidate.rescheduledFrom && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        <CalendarClock className="w-2.5 h-2.5" />
                        <span>Diundur</span>
                      </span>
                    )}
                  </div>

                  {/* Admin-only CRUD Edit / Delete */}
                  {isAdminForSelectedEntry && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(activeAgendaEntry)}
                        title="Edit Agenda"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-white border border-transparent hover:border-slate-200 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAgenda(activeAgendaEntry)}
                        title="Hapus Permanen"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white border border-transparent hover:border-slate-200 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Date Tile & Title */}
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-12 h-14 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col items-center justify-center shrink-0 overflow-hidden">
                    <span
                      className="text-[9px] font-bold text-white w-full text-center py-0.5 uppercase tracking-wider"
                      style={{ backgroundColor: activeAgendaEntry.category.color }}
                    >
                      TGL
                    </span>
                    <span className="text-xl font-black text-slate-900 leading-tight">
                      {activeAgendaEntry.candidate.date.split('-')[2] || '1'}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    {isAllMode && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded mb-1">
                        <Building2 className="w-2.5 h-2.5" />
                        <span className="truncate max-w-[140px]">
                          {activeAgendaEntry.room.name}
                        </span>
                      </span>
                    )}
                    <h3
                      className={`text-sm font-extrabold leading-snug ${
                        activeAgendaEntry.status === 'cancelled'
                          ? 'text-slate-500 line-through'
                          : 'text-slate-900'
                      }`}
                    >
                      {activeAgendaEntry.candidate.label || activeAgendaEntry.room.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatDateDisplay(
                        activeAgendaEntry.candidate.date,
                        activeAgendaEntry.candidate.timeSlot
                      )}
                    </p>
                  </div>
                </div>

                {/* Time */}
                <div className="flex items-center gap-2 text-xs text-slate-700 pt-2 border-t border-slate-200/80">
                  <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="font-semibold">
                    {formatTimeRange(activeAgendaEntry.candidate)}
                  </span>
                </div>

                {/* Description */}
                <div className="flex items-start gap-2 text-xs text-slate-600">
                  <AlignLeft className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {activeAgendaEntry.candidate.description ||
                      activeAgendaEntry.room.description ||
                      'Tidak ada deskripsi tambahan untuk agenda ini.'}
                  </p>
                </div>

                {/* Admin Quick Category Assignment */}
                {isAdminForSelectedEntry && (
                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 shrink-0">
                      <Tag className="w-3 h-3" />
                      <span>Kelompok:</span>
                    </span>
                    <select
                      value={activeAgendaEntry.candidate.categoryId || ''}
                      onChange={(e) =>
                        storageService.assignAgendaCategory(
                          activeAgendaEntry.room.token,
                          activeAgendaEntry.candidate.id,
                          e.target.value
                        )
                      }
                      className="text-[11px] font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-700 outline-none focus:border-blue-500 max-w-[180px]"
                    >
                      <option value="">Lainnya (Tanpa Kategori)</option>
                      {(activeAgendaEntry.room.categories || []).map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Reschedule History Banner */}
              {activeAgendaEntry.candidate.rescheduledFrom && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      Diundur dari {formatDateDisplay(activeAgendaEntry.candidate.rescheduledFrom)}
                    </span>
                  </p>
                  {activeAgendaEntry.candidate.rescheduleReason && (
                    <p className="text-[11px] text-amber-800">
                      Alasan: {activeAgendaEntry.candidate.rescheduleReason}
                    </p>
                  )}
                </div>
              )}

              {/* Cancelled Banner */}
              {activeAgendaEntry.status === 'cancelled' && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      {activeAgendaEntry.candidate.cancelledFrom === 'approved'
                        ? 'Acara yang sudah diputuskan ini dibatalkan'
                        : 'Sesi voting untuk agenda ini dibatalkan'}
                    </span>
                  </p>
                  {activeAgendaEntry.candidate.cancelReason && (
                    <p className="text-[11px] text-rose-800">
                      Alasan: {activeAgendaEntry.candidate.cancelReason}
                    </p>
                  )}
                </div>
              )}

              {/* Approved Notes Banner */}
              {activeAgendaEntry.status === 'approved' &&
                activeAgendaEntry.candidate.approvedNotes && (
                  <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Catatan / Lokasi Admin:</span>
                    </p>
                    <p className="text-[11px] text-emerald-800 whitespace-pre-wrap">
                      {activeAgendaEntry.candidate.approvedNotes}
                    </p>
                  </div>
                )}

              {/* Attendance Stats Bar */}
              <div className="space-y-1.5 bg-slate-50/80 p-3 rounded-xl border border-slate-200/80">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Tingkat Kehadiran:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {activeAgendaEntry.rankInfo?.availabilityPercentage || 0}%
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      (activeAgendaEntry.rankInfo?.availabilityPercentage || 0) >=
                      (activeAgendaEntry.room.criteria.minTurnoutPercentage || 50)
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                    style={{
                      width: `${activeAgendaEntry.rankInfo?.availabilityPercentage || 0}%`,
                    }}
                  />
                </div>
                <p className="text-[10px] text-slate-500">
                  {activeAgendaEntry.rankInfo?.availableCount || 0} dari{' '}
                  {activeAgendaEntry.room.members.length} anggota dapat hadir
                </p>
              </div>

              {/* ===================================================== */}
              {/* VOTING CONTROLS (Only when status === 'voting')       */}
              {/* ===================================================== */}
              {activeAgendaEntry.status === 'voting' && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                        Pilihan Kehadiran Anda:
                      </label>
                      {hasUnsavedChanges && (
                        <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                          Belum Disimpan
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftVote('available')}
                        className={`py-2 px-1 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                          draftVote === 'available'
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-2 ring-emerald-600'
                            : 'bg-white hover:bg-emerald-50 text-slate-700 border border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Bisa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDraftVote('tentative')}
                        className={`py-2 px-1 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                          draftVote === 'tentative'
                            ? 'bg-amber-500 text-white shadow-md shadow-amber-500/30 ring-2 ring-amber-500'
                            : 'bg-white hover:bg-amber-50 text-slate-700 border border-slate-200 hover:border-amber-300'
                        }`}
                      >
                        <HelpCircle className="w-4 h-4" />
                        <span>Ragu</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setDraftVote('unavailable')}
                        className={`py-2 px-1 rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 transition active:scale-95 ${
                          draftVote === 'unavailable'
                            ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30 ring-2 ring-rose-600'
                            : 'bg-white hover:bg-rose-50 text-slate-700 border border-slate-200 hover:border-rose-300'
                        }`}
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Tidak</span>
                      </button>
                    </div>

                    {/* Direct Save Button (always easy to spot when changed or saved) */}
                    {(hasUnsavedChanges || isSavedFeedback) && (
                      <button
                        type="button"
                        disabled={!draftVote}
                        onClick={handleCommitVote}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          isSavedFeedback
                            ? 'bg-emerald-600 text-white'
                            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm'
                        }`}
                      >
                        {isSavedFeedback ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Kehadiran Tersimpan!</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" />
                            <span>Simpan Pilihan Kehadiran</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Collapsible Event Details */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/50">
                    <button
                      type="button"
                      onClick={() => setIsDetailsOpen(!isDetailsOpen)}
                      className="w-full p-2.5 flex items-center justify-between text-xs font-bold text-slate-700 hover:bg-slate-100/60 transition"
                    >
                      <span className="flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-blue-600" />
                        <span>Rincian Voting</span>
                      </span>
                      {isDetailsOpen ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {isDetailsOpen && (
                      <div className="p-3 pt-2 border-t border-slate-200/60 space-y-1 bg-white text-[11px] text-slate-500">
                        <p>
                          <strong className="text-slate-700">Community:</strong>{' '}
                          {activeAgendaEntry.room.name}
                        </p>
                        <p>
                          <strong className="text-slate-700">Kategori:</strong>{' '}
                          {activeAgendaEntry.category.name}
                        </p>
                        <p>
                          <strong className="text-slate-700">Status Tersimpan:</strong>{' '}
                          {committedUserVote ? committedUserVote.status : 'Belum memilih'}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Admin Actions for Active Voting */}
                  {isAdminForSelectedEntry && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Aksi Admin Room
                      </p>
                      <button
                        type="button"
                        onClick={() => setApproveTarget(activeAgendaEntry)}
                        className="w-full py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Setujui Jadwal (YAY!)</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRescheduleTarget(activeAgendaEntry)}
                          className="py-2 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>Undur Jadwal</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelTarget(activeAgendaEntry)}
                          className="py-2 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Batalkan Voting</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ===================================================== */}
              {/* ARCHIVE ACTIONS (Approved Events)                     */}
              {/* ===================================================== */}
              {activeAgendaEntry.status === 'approved' && (
                <div className="space-y-3">
                  {/* Calendar Export & Share */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        downloadIcsFile(activeAgendaEntry.room, activeAgendaEntry.candidate)
                      }
                      className="py-2 px-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>.ICS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        window.open(
                          getGoogleCalendarUrl(activeAgendaEntry.room, activeAgendaEntry.candidate),
                          '_blank',
                          'noopener,noreferrer'
                        )
                      }
                      className="py-2 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>G-Cal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyBroadcast(activeAgendaEntry)}
                      className="py-2 px-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition"
                    >
                      {copiedBroadcast ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedBroadcast ? 'Disalin' : 'Siaran'}</span>
                    </button>
                  </div>

                  {/* Admin Actions: Undur Acara, Batalkan Acara, Buka Voting Ulang */}
                  {isAdminForSelectedEntry && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Kelola Acara (Admin)
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRescheduleTarget(activeAgendaEntry)}
                          className="py-2 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>Undur Acara</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelTarget(activeAgendaEntry)}
                          className="py-2 px-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Batalkan Acara</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleReopenToVoting(activeAgendaEntry)}
                        className="w-full py-1.5 text-[11px] font-semibold text-slate-500 hover:text-blue-600 flex items-center justify-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Buka Voting Ulang</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ===================================================== */}
              {/* ARCHIVE ACTIONS (Cancelled Items)                     */}
              {/* ===================================================== */}
              {activeAgendaEntry.status === 'cancelled' && isAdminForSelectedEntry && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Tindak Lanjut (Admin)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleReopenToVoting(activeAgendaEntry)}
                      className="py-2 px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Buka Voting</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduleTarget(activeAgendaEntry)}
                      className="py-2 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Jadwalkan Ulang</span>
                    </button>
                  </div>

                  {activeAgendaEntry.candidate.cancelledFrom === 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleRestoreApproved(activeAgendaEntry)}
                      className="w-full py-2 px-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Pulihkan Status Disetujui</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Empty date selected */
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200/80 text-center space-y-3">
              <div className="w-12 h-14 mx-auto rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center overflow-hidden">
                <span className="text-[9px] font-bold text-white bg-slate-400 w-full text-center py-0.5 uppercase">
                  TGL
                </span>
                <span className="text-xl font-black text-slate-700">
                  {selectedDateStr.split('-')[2] || '1'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {calendarMode === 'voting' ? (
                  <>
                    Belum ada voting aktif pada{' '}
                    <strong className="text-slate-700">{formatDateDisplay(selectedDateStr)}</strong>.
                  </>
                ) : (
                  <>
                    Tidak ada arsip acara pada{' '}
                    <strong className="text-slate-700">{formatDateDisplay(selectedDateStr)}</strong>.
                  </>
                )}
              </p>
              {canCreateAgenda && calendarMode === 'voting' && (
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDateStr)}
                  className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Voting di Tanggal Ini</span>
                </button>
              )}
            </div>
          )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* AGENDA CRUD MODAL (Create & Edit Agenda with Category)    */}
      {/* ========================================================= */}
      {crudModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/50">
              <h3 className="font-bold text-slate-900 text-sm">
                {crudMode === 'create' ? 'Tambah Voting Agenda Baru' : 'Edit Agenda'}
              </h3>
              <button
                type="button"
                onClick={() => setCrudModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAgendaForm} className="p-4 space-y-3.5">
              {/* Community selector (when creating in ALL mode) */}
              {crudMode === 'create' && isAllMode && adminRooms.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Community
                  </label>
                  <select
                    value={formCommunityToken}
                    onChange={(e) => {
                      setFormCommunityToken(e.target.value);
                      setFormCategoryId('');
                    }}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none"
                  >
                    {adminRooms.map((r) => (
                      <option key={r.token} value={r.token}>
                        {r.name} ({r.token})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Judul Agenda *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Rapat Evaluasi Sprint"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none"
                />
              </div>

              {/* Category selector */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                    Kategori Acara
                  </label>
                  {isCurrentRoomAdmin && room && (
                    <button
                      type="button"
                      onClick={() => setIsCategoryModalOpen(true)}
                      className="text-[10px] font-bold text-indigo-600 hover:underline"
                    >
                      + Kelola Kategori
                    </button>
                  )}
                </div>
                <select
                  value={formCategoryId}
                  onChange={(e) => setFormCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none"
                >
                  <option value="">Lainnya (Tanpa Kategori)</option>
                  {(formTargetRoom?.categories || []).map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Tanggal *
                </label>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Jam Mulai
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Jam Selesai
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Deskripsi Event / Agenda
                </label>
                <textarea
                  rows={3}
                  placeholder="Tuliskan detail pembahasan, lokasi, atau link meeting..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-600 outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCrudModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
                >
                  {crudMode === 'create' ? 'Simpan Voting' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Manager Modal (Admin) */}
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        room={room}
        onClose={() => setIsCategoryModalOpen(false)}
      />

      {/* Approve Modal */}
      <ApproveEventModal
        isOpen={Boolean(approveTarget)}
        room={approveTarget?.room || null}
        candidate={approveTarget?.candidate || null}
        onClose={() => setApproveTarget(null)}
        onConfirm={handleConfirmApprove}
      />

      {/* Cancel Voting / Cancel Approved Event Modal */}
      <CancelEventModal
        isOpen={Boolean(cancelTarget)}
        room={cancelTarget?.room || null}
        candidate={cancelTarget?.candidate || null}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      {/* Reschedule / Postpone Modal */}
      <RescheduleEventModal
        isOpen={Boolean(rescheduleTarget)}
        room={rescheduleTarget?.room || null}
        candidate={rescheduleTarget?.candidate || null}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={handleConfirmReschedule}
      />
    </div>
  );
};
