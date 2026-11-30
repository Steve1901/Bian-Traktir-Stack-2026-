import React, { useState, useMemo, useEffect } from 'react';
import confetti from 'canvas-confetti';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  HelpCircle,
  XCircle,
  Download,
  ExternalLink,
  ShieldCheck,
  Plus,
  Save,
  Check,
  Info,
  Pencil,
  Trash2,
  X,
  Building2,
  Ban,
  CalendarClock,
  RotateCcw,
  Copy,
  History,
  MapPin,
  Layers,
  KeyRound,
  Filter,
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
  getEffectiveAgendaStatus,
  getArchiveLifecycle,
  getLocalDateString,
  isRoomAdmin,
} from '../../lib/rankingEngine';
import { storageService } from '../../services/storageService';
import {
  downloadIcsFile,
  getGoogleCalendarUrl,
  buildBroadcastMessage,
} from '../../lib/calendarExport';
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
  rankInfo?: DateRankingResult;
}

interface SharedCalendarViewProps {
  isAllMode: boolean;
  room: Room | null;
  allRooms: Room[];
  activeUser: Member | null;
  /** Filter prop controlling which view this single calendar component renders */
  calendarMode: CalendarTabMode;
  tabSummary?: {
    voting: number;
    archiveTotal: number;
    terjadwal: number;
    terlaksana: number;
    cancelled: number;
  };
  onChangeCalendarMode?: (mode: CalendarTabMode) => void;
  onSelectRoom?: (token: string) => void;
  onOpenCreateModal?: () => void;
  onOpenJoinModal?: () => void;
  onOpenAdmin?: () => void;
}

export const SharedCalendarView: React.FC<SharedCalendarViewProps> = ({
  isAllMode,
  room,
  allRooms,
  activeUser,
  calendarMode,
  onChangeCalendarMode,
  onSelectRoom,
  onOpenCreateModal,
  onOpenJoinModal,
  onOpenAdmin,
}) => {
  const todayStr = getLocalDateString();

  // Live clock & formatted today date for Figma "TIME" card
  const [liveTime, setLiveTime] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')} : ${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [liveDateLabel] = useState<string>(() =>
    new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date())
  );
  const [tokenCopied, setTokenCopied] = useState(false);
  const [leftCommDropdownOpen, setLeftCommDropdownOpen] = useState(false);
  const [rightPanelView, setRightPanelView] = useState<'fixed' | 'detail'>('fixed');
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [homeStatusFilter, setHomeStatusFilter] = useState<'all' | 'voting' | 'terjadwal'>('all');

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

  // Approved / Fixed Meetings list across displayed communities (hidden 1 day after hari-H)
  const fixedMeetings = useMemo(() => {
    const list: { room: Room; candidate: CandidateDate; formattedShortDate: string }[] = [];
    displayedRooms.forEach((r) => {
      r.candidateDates.forEach((cd) => {
        if (getEffectiveAgendaStatus(cd, r) === 'approved' && cd.date >= todayStr) {
          const [y, m, d] = cd.date.split('-');
          const shortDate = y && m && d ? `${d}/${m}/${y.slice(-2)}` : cd.date;
          list.push({ room: r, candidate: cd, formattedShortDate: shortDate });
        }
      });
    });
    return list.sort((a, b) => a.candidate.date.localeCompare(b.candidate.date));
  }, [displayedRooms, todayStr]);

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

  // Build all entries with resolved status, derived archive lifecycle, and attendance stats
  const allEntries = useMemo<AgendaEntry[]>(() => {
    const entries: AgendaEntry[] = [];
    displayedRooms.forEach((r) => {
      const ranked = rankCandidateDates(r, {
        statuses: ['voting', 'approved', 'cancelled'],
      });
      const rankMap = new Map(ranked.map((res) => [res.dateId, res]));

      r.candidateDates.forEach((cd) => {
        const status = getEffectiveAgendaStatus(cd, r);
        entries.push({
          room: r,
          candidate: cd,
          status,
          archiveLifecycle: status === 'approved' ? getArchiveLifecycle(cd.date, todayStr) : undefined,
          rankInfo: rankMap.get(cd.id),
        });
      });
    });
    return entries;
  }, [displayedRooms, todayStr]);

  // Home shows active voting + upcoming scheduled (approved) events;
  // completed events (date < todayStr, i.e., 1 day after hari-H) & cancelled events live in Admin Archive.
  const filteredEntries = useMemo(() => {
    const homeBase = allEntries.filter(
      (e) =>
        e.status === 'voting' ||
        (e.status === 'approved' && e.candidate.date >= todayStr)
    );
    if (homeStatusFilter === 'voting') {
      return homeBase.filter((e) => e.status === 'voting');
    }
    if (homeStatusFilter === 'terjadwal') {
      return homeBase.filter((e) => e.status === 'approved');
    }
    return homeBase;
  }, [allEntries, todayStr, homeStatusFilter]);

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

  // Auto-focus a relevant agenda when switching room or filter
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
  }, [room?.token, isAllMode, homeStatusFilter, filteredEntries.length]);

  const agendasOnSelectedDate = agendasByDateStr.get(selectedDateStr) || [];

  const activeAgendaEntry: AgendaEntry | null = useMemo(() => {
    if (agendasOnSelectedDate.length === 0) return null;
    if (selectedAgendaId) {
      const found = agendasOnSelectedDate.find((e) => e.candidate.id === selectedAgendaId);
      if (found) return found;
    }
    return agendasOnSelectedDate[0];
  }, [agendasOnSelectedDate, selectedAgendaId]);

  // Admin checks (Admin only manages approval/rejection/reschedule & members/criteria;
  // everyone can propose schedules & open voting)
  const isCurrentRoomAdmin = !isAllMode && isRoomAdmin(activeUser, room);
  const isAdminForSelectedEntry = activeAgendaEntry
    ? isRoomAdmin(activeUser, activeAgendaEntry.room)
    : isCurrentRoomAdmin;
  const canCreateAgenda = isAllMode ? allRooms.length > 0 : Boolean(room);

  // Draft voting state
  const [draftVote, setDraftVote] = useState<VoteStatus | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isSavedFeedback, setIsSavedFeedback] = useState(false);
  const [copiedBroadcast, setCopiedBroadcast] = useState(false);

  // Modals state (lifecycle actions only — no create/edit popup)
  const [approveTarget, setApproveTarget] = useState<AgendaEntry | null>(null);
  const [cancelTarget, setCancelTarget] = useState<AgendaEntry | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<AgendaEntry | null>(null);

  // Inline full-day agenda create & title edit state (right sidebar)
  const [isCreatingInline, setIsCreatingInline] = useState(false);
  const [inlineTitle, setInlineTitle] = useState('');
  const [inlineCommunityToken, setInlineCommunityToken] = useState<string>('');
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitleValue, setEditTitleValue] = useState('');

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

  // Inline full-day scheduling handlers (no popup, available for all members)
  const startInlineCreate = (dateOverride?: string) => {
    if (dateOverride) {
      setSelectedDateStr(dateOverride);
    }
    const defaultRoom = room || allRooms[0] || null;
    setInlineCommunityToken(defaultRoom?.token || '');
    setInlineTitle('');
    setIsEditingTitle(false);
    setIsCreatingInline(true);
    setRightPanelView('detail');
  };

  const handleCreateInlineAgenda = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineTitle.trim() || !selectedDateStr) return;

    const targetToken = inlineCommunityToken || room?.token || allRooms[0]?.token;
    if (!targetToken) return;

    const created = storageService.addAgenda(targetToken, {
      date: selectedDateStr,
      label: inlineTitle.trim(),
      description: '',
    });

    if (created) {
      if (calendarMode === 'archive' && onChangeCalendarMode) {
        onChangeCalendarMode('voting');
      }
      setSelectedDateStr(created.date);
      setSelectedAgendaId(created.id);
      const [y, m] = created.date.split('-').map(Number);
      if (y && m) setCurrentMonthDate(new Date(y, m - 1, 1));
      setInlineTitle('');
      setIsCreatingInline(false);
    }
  };

  const startInlineEditTitle = (entry: AgendaEntry) => {
    setEditTitleValue(entry.candidate.label || '');
    setIsEditingTitle(true);
  };

  const handleSaveInlineTitle = (e: React.FormEvent, entry: AgendaEntry) => {
    e.preventDefault();
    if (!editTitleValue.trim()) return;
    storageService.updateAgenda(entry.room.token, entry.candidate.id, {
      label: editTitleValue.trim(),
    });
    setIsEditingTitle(false);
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
      {/* FIGMA 33:2 — 3-COLUMN FLOATING WHITE CARDS ON #e9f3ff     */}
      {/* ========================================================= */}
      <div className="w-full flex flex-col lg:flex-row gap-[18px] items-stretch">
        {/* ========================================================= */}
        {/* PANEL 1: LEFT SIDEBAR (264px — Circle ⌄ | MEMBERS | TOKEN)*/}
        {/* ========================================================= */}
        <div className="w-full lg:w-[264px] shrink-0 flex flex-col gap-[14px]">
          {/* Card 1: Community Name Dropdown (Figma 33:16) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLeftCommDropdownOpen(!leftCommDropdownOpen)}
              className="w-full bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] px-[20px] py-[22px] flex items-center justify-between gap-2 text-left hover:shadow-md transition"
            >
              <div className="min-w-0">
                <h1 className="text-[22px] font-extrabold text-[#0f172a] tracking-[-0.6px] leading-tight truncate">
                  {isAllMode ? 'All Communities' : room?.name || 'Circle 1'}
                </h1>
                <p className="text-[12px] font-medium text-[#94a3b8] mt-1 truncate">
                  {isAllMode
                    ? `${allRooms.length} communities • Combined`
                    : `${panelMembers.length} members • ${
                        calendarMode === 'voting' ? 'Active Voting' : 'Archive'
                      }`}
                </p>
              </div>
              <ChevronDown
                className={`w-6 h-6 text-[#0f172a] shrink-0 transition-transform ${
                  leftCommDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {leftCommDropdownOpen && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl p-2 z-40 animate-in fade-in slide-in-from-top-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectRoom?.('ALL');
                    setLeftCommDropdownOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition mb-1 ${
                    isAllMode
                      ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-blue-600" />
                    <span>All Communities</span>
                  </span>
                  {isAllMode && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />}
                </button>
                <div className="border-t border-slate-100 my-1" />
                <div className="space-y-1 max-h-52 overflow-y-auto">
                  {allRooms.map((r) => {
                    const isCurr = !isAllMode && room?.token.toUpperCase() === r.token.toUpperCase();
                    return (
                      <button
                        key={r.token}
                        type="button"
                        onClick={() => {
                          onSelectRoom?.(r.token);
                          setLeftCommDropdownOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition ${
                          isCurr
                            ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <p className="truncate font-semibold">{r.name}</p>
                          <p className="text-[10px] font-mono text-slate-400">{r.token}</p>
                        </div>
                        {isCurr && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
                <div className="border-t border-slate-100 mt-1.5 pt-1.5 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLeftCommDropdownOpen(false);
                      onOpenCreateModal?.();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-blue-600 hover:bg-blue-50 flex items-center gap-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Buat Community Baru</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLeftCommDropdownOpen(false);
                      onOpenJoinModal?.();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                    <span>Gabung (Token)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Admin Panel Button in Left Sidebar (Admin only) */}
          {isCurrentRoomAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full bg-white hover:bg-slate-50 rounded-[16px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] px-4 py-3 flex items-center justify-between gap-2 text-left transition group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#e9f3ff] text-[#0088ff] flex items-center justify-center shrink-0 group-hover:bg-[#0088ff] group-hover:text-white transition">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-[#0f172a] leading-tight">
                    Panel Admin
                  </p>
                  <p className="text-[10px] font-medium text-[#94a3b8]">
                    Persetujuan &amp; Kriteria
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0088ff] transition shrink-0" />
            </button>
          )}

          {/* Card 2: MEMBERS (Figma 33:19) */}
          <div className="bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] px-[16px] py-[20px] flex flex-col gap-[14px] flex-1">
            <h2 className="text-[12px] font-bold text-[#94a3b8] tracking-[0.8px] uppercase text-center">
              MEMBERS
            </h2>

            <div className="space-y-[10px] max-h-[460px] overflow-y-auto pr-0.5">
              {panelMembers.map((member) => {
                const isCurrentUser = activeUser?.id === member.id;

                const roleLabel =
                  member.role === 'admin' && member.isMustAttend
                    ? 'Admin • Must-Attend'
                    : member.role === 'admin'
                    ? 'Admin'
                    : member.isMustAttend
                    ? 'Must-Attend'
                    : 'Member';

                return (
                  <div
                    key={member.id}
                    className={`rounded-[12px] pl-[10px] pr-[12px] py-[8px] flex items-center gap-2 transition ${
                      isCurrentUser
                        ? 'bg-[#e9f3ff]/70 ring-1 ring-blue-200'
                        : 'bg-[#f8fafc] hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="flex items-center gap-[12px] min-w-0">
                      <div
                        className={`w-[38px] h-[38px] rounded-full ${
                          member.avatarColor || 'bg-[#2563eb]'
                        } text-white text-[14px] flex items-center justify-center font-bold shrink-0`}
                      >
                        {member.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#0f172a] truncate leading-tight">
                          {member.name.split(' ')[0]}
                        </p>
                        <p className="text-[11px] font-normal text-[#94a3b8] truncate mt-0.5">
                          {roleLabel}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Card 3: TOKEN (Figma 33:53) */}
          {!isAllMode && room && (
            <div className="bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] overflow-hidden shrink-0">
              <div className="bg-[#f8fafc] border-b border-[#e2e8f0] py-[12px] text-center">
                <span className="text-[12px] font-bold text-[#475569] tracking-[0.8px] uppercase">
                  TOKEN
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(room.token);
                  setTokenCopied(true);
                  setTimeout(() => setTokenCopied(false), 1800);
                }}
                title="Klik untuk menyalin token"
                className="w-full py-[20px] px-4 flex flex-col items-center justify-center gap-[6px] hover:bg-slate-50/70 transition"
              >
                <span className="font-extrabold text-[24px] tracking-[2px] text-[#0f172a] leading-none">
                  {room.token}
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    tokenCopied ? 'text-emerald-600' : 'text-[#94a3b8]'
                  }`}
                >
                  {tokenCopied ? 'Copied to clipboard!' : 'Click to copy'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* ========================================================= */}
        {/* PANEL 2: CENTER CALENDAR (Figma 33:59)                    */}
        {/* ========================================================= */}
        <div className="w-full lg:flex-1 min-w-0 bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] px-4 sm:px-[24px] py-[20px] flex flex-col gap-[16px]">
          {/* Month Bar: Full-width justify-between (Figma 33:60) */}
          <div className="flex items-center justify-between w-full">
            <button
              type="button"
              onClick={prevMonth}
              className="w-[34px] h-[34px] rounded-full bg-white border border-[#e2e8f0] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] flex items-center justify-center text-[#0f172a] hover:bg-slate-50 transition"
              title="Bulan sebelumnya"
            >
              <ChevronLeft className="w-[18px] h-[18px]" />
            </button>

            <h2 className="text-[20px] sm:text-[22px] font-extrabold text-[#0f172a] tracking-[0.8px] uppercase text-center">
              {monthName}
            </h2>

            <button
              type="button"
              onClick={nextMonth}
              className="w-[34px] h-[34px] rounded-full bg-white border border-[#e2e8f0] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] flex items-center justify-center text-[#0f172a] hover:bg-slate-50 transition"
              title="Bulan berikutnya"
            >
              <ChevronRight className="w-[18px] h-[18px]" />
            </button>
          </div>

          {/* Clean Minimal Controls: Funnel Filter Popover + Hari Ini + Agenda */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {/* Funnel Filter Icon + Floating Shadow Popover (no dark overlay) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setFilterPopoverOpen(!filterPopoverOpen)}
                className={`px-3 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition ${
                  filterPopoverOpen || homeStatusFilter !== 'all'
                    ? 'bg-[#e9f3ff] border-blue-300 text-blue-700'
                    : 'bg-[#f8fafc] border-[#e2e8f0] text-slate-600 hover:bg-slate-100'
                }`}
                title="Filter kalender"
              >
                <Filter className="w-3.5 h-3.5" />
                <span>
                  {homeStatusFilter === 'all'
                    ? 'Filter'
                    : homeStatusFilter === 'voting'
                    ? 'Sedang Divoting'
                    : 'Terjadwal'}
                </span>
              </button>

              {filterPopoverOpen && (
                <div className="absolute left-0 top-full mt-2 w-52 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl p-2 z-40 animate-in fade-in slide-in-from-top-1 space-y-1">
                  <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Tampilkan Agenda
                  </p>
                  {(
                    [
                      { id: 'all', label: 'Semua (Voting & Terjadwal)' },
                      { id: 'voting', label: 'Sedang Divoting' },
                      { id: 'terjadwal', label: 'Terjadwal (Approved)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setHomeStatusFilter(opt.id);
                        setFilterPopoverOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                        homeStatusFilter === opt.id
                          ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {homeStatusFilter === opt.id && (
                        <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={jumpToToday}
                className="px-2.5 py-1.5 rounded-full bg-[#f1f5f9] hover:bg-slate-200/70 text-[11px] font-bold text-slate-600 transition"
              >
                Hari Ini
              </button>
              {canCreateAgenda && (
                <button
                  type="button"
                  onClick={() => startInlineCreate(selectedDateStr)}
                  className="px-3 py-1.5 rounded-full bg-[#0088ff] hover:bg-[#0070d6] text-white text-[11px] font-bold flex items-center gap-1 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Agenda</span>
                </button>
              )}
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-3 text-center text-[11px] font-bold text-[#94a3b8] uppercase tracking-wider">
            {dayHeaders.map((dh, i) => (
              <div key={i}>{dh}</div>
            ))}
          </div>

          {/* Monthly Day Grid — EXACT Figma 33:2 Tile Styling */}
          <div className="grid grid-cols-7 gap-2.5 sm:gap-3 flex-1">
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[86px] sm:min-h-[104px]" />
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

              // Figma 33:2 exact tile states:
              // - Empty/Unselected: bg-[#eef2f6] border-[#e2e8f0] text-[#475569]
              // - Selected: bg-[#0088ff] border-[#006fd6] text-white
              // - Active Agenda (Dark Slate #475569):
              //     Approved: border-[#16a34a] + green pill #22c55e
              //     Insufficient/Voting: border-[#475569] + yellow pill #facc15 (or green #22c55e if >= minTurnout)
              //     Cancelled: border-[#dc2626] + red pill #ff383c
              let tileCls =
                'bg-[#eef2f6] border-[#e2e8f0] text-[#475569] hover:bg-[#e2e8f0]/80';
              if (isSelected) {
                tileCls = 'bg-[#0088ff] border-[#006fd6] text-white shadow-md';
              } else if (primaryEntry) {
                if (primaryEntry.status === 'cancelled') {
                  tileCls = 'bg-[#475569] border-[#dc2626] text-white hover:bg-[#334155]';
                } else if (primaryEntry.status === 'approved') {
                  tileCls = 'bg-[#475569] border-[#16a34a] text-white hover:bg-[#334155]';
                } else {
                  tileCls = 'bg-[#475569] border-[#475569] text-white hover:bg-[#334155]';
                }
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => {
                    setSelectedDateStr(dateStr);
                    setSelectedAgendaId(entriesOnDay[0]?.candidate.id || null);
                    setIsCreatingInline(false);
                    setIsEditingTitle(false);
                    setRightPanelView('detail');
                  }}
                  className={`min-h-[86px] sm:min-h-[104px] rounded-[12px] border p-[10px] text-left flex flex-col justify-between transition-all duration-150 relative overflow-hidden ${tileCls}`}
                >
                  {/* Top Row: Day Number + Multi-agenda count */}
                  <div className="flex items-start justify-between w-full gap-1">
                    <span
                      className={`text-[15px] sm:text-[16px] font-bold leading-none ${
                        isToday && !isSelected
                          ? 'px-1.5 py-0.5 rounded-md bg-[#0f172a] text-white text-[12px]'
                          : ''
                      }`}
                    >
                      {dayNum}
                    </span>

                    {entriesOnDay.length > 1 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-white/20 text-white">
                        +{entriesOnDay.length - 1}
                      </span>
                    )}
                  </div>

                  {/* Bottom Pill: Blank if empty, vibrant Figma pill if agenda or selected */}
                  <div className="w-full">
                    {isSelected && !primaryEntry ? (
                      <div className="w-full py-[3px] px-[6px] rounded-[6px] bg-white/22 text-white text-[10px] sm:text-[11px] font-bold text-center truncate">
                        Selected
                      </div>
                    ) : primaryEntry ? (
                      primaryEntry.status === 'approved' ? (
                        <div
                          className={`w-full py-[3px] px-[6px] rounded-[6px] text-[10px] sm:text-[11px] font-bold text-center truncate ${
                            isSelected ? 'bg-white/22 text-white' : 'bg-[#22c55e] text-white'
                          }`}
                        >
                          Approved
                        </div>
                      ) : primaryEntry.status === 'cancelled' ? (
                        <div
                          className={`w-full py-[3px] px-[6px] rounded-[6px] text-[10px] sm:text-[11px] font-bold text-center truncate line-through ${
                            isSelected ? 'bg-white/22 text-white' : 'bg-[#ff383c] text-white'
                          }`}
                        >
                          Cancelled
                        </div>
                      ) : (
                        <div
                          className={`w-full py-[3px] px-[6px] rounded-[6px] text-[10px] sm:text-[11px] font-bold text-center truncate ${
                            isSelected
                              ? 'bg-white/22 text-white'
                              : pct >= minTurnout
                              ? 'bg-[#22c55e] text-white'
                              : 'bg-[#facc15] text-[#0f172a]'
                          }`}
                        >
                          {hasVotes ? `${pct}%` : 'Voting'}
                        </div>
                      )
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ========================================================= */}
        {/* PANEL 3: RIGHT SIDEBAR (300px — TIME + Fixed Meeting/Detail)*/}
        {/* ========================================================= */}
        <div className="w-full lg:w-[300px] xl:w-[320px] shrink-0 flex flex-col gap-[14px]">
          {/* Card 1: TIME Live Clock (Figma 33:136) */}
          <div className="bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] py-[26px] px-[20px] flex flex-col items-center justify-center gap-[4px] shrink-0">
            <span className="text-[12px] font-bold text-[#94a3b8] tracking-[1px] uppercase">
              TIME
            </span>
            <span className="text-[38px] font-extrabold text-[#0f172a] tracking-[-1.5px] leading-tight font-mono">
              {liveTime}
            </span>
            <span className="text-[12px] font-medium text-[#475569]">{liveDateLabel}</span>
          </div>

          {/* Card 2: Fixed Meeting + KETERANGAN (or Selected Date Detail) */}
          <div className="bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] p-[16px] flex flex-col gap-[12px] flex-1">
            {/* Subtle Header Switch between Fixed Meeting & Selected Date Detail */}
            {rightPanelView === 'fixed' ? (
              <>
                <div className="py-[10px] text-center flex items-center justify-between">
                  <span className="w-12" />
                  <h3 className="text-[15px] font-extrabold text-[#0f172a]">Fixed Meeting</h3>
                  <button
                    type="button"
                    onClick={() => setRightPanelView('detail')}
                    className="text-[11px] font-bold text-[#0088ff] hover:underline w-12 text-right"
                  >
                    Detail
                  </button>
                </div>

                {/* Fixed Meetings List (Figma 33:143+) */}
                {fixedMeetings.length > 0 ? (
                  <div className="space-y-[10px] max-h-[340px] overflow-y-auto pr-0.5">
                    {fixedMeetings.map(({ room: mRoom, candidate: mCand, formattedShortDate }) => {
                      const [, mNum, dNum] = mCand.date.split('-');
                      const monthShort = mNum
                        ? new Intl.DateTimeFormat('en-US', { month: 'short' })
                            .format(new Date(2026, Number(mNum) - 1, 1))
                            .toUpperCase()
                        : 'NOV';
                      return (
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
                            setRightPanelView('detail');
                          }}
                          className="w-full bg-white border border-[#e2e8f0] hover:border-[#22c55e] rounded-[12px] p-[10px] flex items-center gap-[12px] text-left transition"
                        >
                          <div className="w-[54px] h-[54px] rounded-[10px] bg-[#dcfce7] border border-[#bbf7d0] flex flex-col items-center justify-center shrink-0">
                            <span className="text-[9px] font-extrabold text-[#15803d] tracking-[0.5px]">
                              {monthShort}
                            </span>
                            <span className="text-[18px] font-extrabold text-[#14532d] leading-none mt-0.5">
                              {dNum}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-extrabold text-[#0f172a] leading-tight">
                              {formattedShortDate}
                            </p>
                            <p className="text-[13px] font-semibold text-[#475569] truncate mt-0.5">
                              {mCand.label || mRoom.name}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-6 text-center text-xs text-[#94a3b8]">
                    Belum ada Fixed Meeting yang disetujui.
                  </div>
                )}

                {/* KETERANGAN Box at bottom of Right Card (matching Figma 33:2 edit!) */}
                <div className="mt-auto bg-[#f8fafc] border border-[#e2e8f0] rounded-[12px] p-[16px] space-y-[8px]">
                  <p className="text-[12px] font-extrabold text-[#0f172a] tracking-[0.7px] uppercase">
                    KETERANGAN
                  </p>
                  <div className="space-y-[6px] text-[13px] font-semibold text-[#475569]">
                    <div className="flex items-center gap-[10px]">
                      <span className="w-[12px] h-[12px] rounded-[3px] bg-[#ef4444] shrink-0" />
                      <span>Red: Cancelled</span>
                    </div>
                    <div className="flex items-center gap-[10px]">
                      <span className="w-[12px] h-[12px] rounded-[3px] bg-[#facc15] shrink-0" />
                      <span>Yellow: Insufficient</span>
                    </div>
                    <div className="flex items-center gap-[10px]">
                      <span className="w-[12px] h-[12px] rounded-[3px] bg-[#22c55e] shrink-0" />
                      <span>Green: Approved</span>
                    </div>
                    <div className="flex items-center gap-[10px]">
                      <span className="w-[12px] h-[12px] rounded-[3px] bg-[#0088ff] shrink-0" />
                      <span>Blue: Selected</span>
                    </div>
                    <div className="flex items-center gap-[10px]">
                      <span className="w-[12px] h-[12px] rounded-[3px] bg-[#cbd5e1] shrink-0" />
                      <span>Grey: Not selected</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              /* Selected Agenda Detail / Voting / Archive Actions */
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setRightPanelView('fixed')}
                    className="text-xs font-bold text-[#0088ff] hover:underline flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Fixed Meeting</span>
                  </button>

                  {canCreateAgenda && activeAgendaEntry && (
                    <button
                      type="button"
                      onClick={() => startInlineCreate(selectedDateStr)}
                      className="px-2.5 py-1 rounded-full bg-[#0088ff] hover:bg-[#0070d6] text-white text-[11px] font-bold flex items-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agenda</span>
                    </button>
                  )}
                </div>

          {/* Inline Full-Day Create Form when adding another agenda on an occupied date */}
          {isCreatingInline && canCreateAgenda && activeAgendaEntry && (
            <form
              onSubmit={handleCreateInlineAgenda}
              className="p-3.5 bg-[#f8fafc] border border-blue-200 rounded-2xl space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#0f172a]">
                  Jadwal Baru • {formatDateDisplay(selectedDateStr)}
                </span>
                <button
                  type="button"
                  onClick={() => setIsCreatingInline(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white transition"
                  title="Tutup"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {isAllMode && allRooms.length > 1 && (
                <select
                  value={inlineCommunityToken || allRooms[0]?.token || ''}
                  onChange={(e) => setInlineCommunityToken(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-[#0088ff] outline-none"
                >
                  {allRooms.map((r) => (
                    <option key={r.token} value={r.token}>
                      {r.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="text"
                required
                autoFocus
                placeholder="Judul jadwal (Fullday)..."
                value={inlineTitle}
                onChange={(e) => setInlineTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-[#0088ff] outline-none"
              />

              <button
                type="submit"
                className="w-full py-2 px-3 bg-[#0088ff] hover:bg-[#0070d6] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adakan Jadwal</span>
              </button>
            </form>
          )}

          {/* Multiple agenda switcher when selected date has >1 agenda */}
          {agendasOnSelectedDate.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {agendasOnSelectedDate.map((entry) => {
                const isActive = activeAgendaEntry?.candidate.id === entry.candidate.id;
                return (
                  <button
                    key={entry.candidate.id}
                    type="button"
                    onClick={() => {
                      setSelectedAgendaId(entry.candidate.id);
                      setIsEditingTitle(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 border transition ${
                      isActive
                        ? 'bg-blue-50 border-blue-300 text-blue-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>{entry.candidate.label || 'Agenda'}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Agenda Detail Card */}
          {activeAgendaEntry ? (
            <div className="space-y-4">
              {/* Top Card: Status Badge, Date, Inline Title Edit/Delete */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                {/* Badges Row */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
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

                  {/* Inline Edit (all members during voting, or admin) & Delete (admin only) */}
                  {(isAdminForSelectedEntry || activeAgendaEntry.status === 'voting') && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startInlineEditTitle(activeAgendaEntry)}
                        title="Ubah Judul"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-white border border-transparent hover:border-slate-200 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {isAdminForSelectedEntry && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAgenda(activeAgendaEntry)}
                          title="Hapus Permanen"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white border border-transparent hover:border-slate-200 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Date Tile & Title (with inline edit mode) */}
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-12 h-14 rounded-xl bg-white border border-slate-200 shadow-2xs flex flex-col items-center justify-center shrink-0 overflow-hidden">
                    <span
                      className={`text-[9px] font-bold text-white w-full text-center py-0.5 uppercase tracking-wider ${
                        activeAgendaEntry.status === 'approved'
                          ? 'bg-[#22c55e]'
                          : activeAgendaEntry.status === 'cancelled'
                          ? 'bg-[#ef4444]'
                          : 'bg-[#0088ff]'
                      }`}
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

                    {isEditingTitle ? (
                      <form
                        onSubmit={(e) => handleSaveInlineTitle(e, activeAgendaEntry)}
                        className="space-y-1.5"
                      >
                        <input
                          type="text"
                          required
                          autoFocus
                          value={editTitleValue}
                          onChange={(e) => setEditTitleValue(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-bold bg-white border border-[#0088ff] rounded-lg outline-none"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            className="px-2.5 py-1 bg-[#0088ff] text-white text-[11px] font-bold rounded-lg hover:bg-[#0070d6] transition"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsEditingTitle(false)}
                            className="px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-200/70 rounded-lg transition"
                          >
                            Batal
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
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
                          {formatDateDisplay(activeAgendaEntry.candidate.date)} • Seharian
                        </p>
                      </>
                    )}
                  </div>
                </div>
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
                        Aksi Admin Community
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setApproveTarget(activeAgendaEntry)}
                          className="py-2.5 px-3 bg-[#22c55e] hover:bg-emerald-600 active:scale-[0.98] text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>Setujui</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCancelTarget(activeAgendaEntry)}
                          className="py-2.5 px-3 bg-[#ef4444] hover:bg-rose-600 active:scale-[0.98] text-white text-xs font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition"
                        >
                          <Ban className="w-4 h-4" />
                          <span>Tolak</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setRescheduleTarget(activeAgendaEntry)}
                        className="w-full py-2 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Undur Jadwal</span>
                      </button>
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
            /* Empty date selected — Inline Full-Day Scheduling Form (no popup) */
            <div className="p-4 bg-[#f8fafc] rounded-2xl border border-[#e2e8f0] space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-14 rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center overflow-hidden shrink-0">
                  <span className="text-[9px] font-bold text-white bg-[#0088ff] w-full text-center py-0.5 uppercase">
                    TGL
                  </span>
                  <span className="text-xl font-black text-slate-800 leading-tight">
                    {selectedDateStr.split('-')[2] || '1'}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0f172a] leading-snug">
                    {formatDateDisplay(selectedDateStr)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {canCreateAgenda
                      ? 'Belum ada jadwal • Seharian (Fullday)'
                      : 'Belum ada jadwal pada tanggal ini.'}
                  </p>
                </div>
              </div>

              {canCreateAgenda && (
                <form onSubmit={handleCreateInlineAgenda} className="space-y-2.5 pt-1">
                  {isAllMode && allRooms.length > 1 && (
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Community
                      </label>
                      <select
                        value={inlineCommunityToken || allRooms[0]?.token || ''}
                        onChange={(e) => setInlineCommunityToken(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-[#0088ff] outline-none"
                      >
                        {allRooms.map((r) => (
                          <option key={r.token} value={r.token}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      Judul Jadwal
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Rapat Evaluasi Sprint"
                      value={inlineTitle}
                      onChange={(e) => setInlineTitle(e.target.value)}
                      className="w-full px-3 py-2.5 text-xs bg-white border border-slate-200 rounded-xl focus:border-[#0088ff] focus:ring-2 focus:ring-blue-100 outline-none transition"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-3 bg-[#0088ff] hover:bg-[#0070d6] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adakan Jadwal</span>
                  </button>
                </form>
              )}
            </div>
          )}
              </div>
            )}
          </div>
        </div>
      </div>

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
