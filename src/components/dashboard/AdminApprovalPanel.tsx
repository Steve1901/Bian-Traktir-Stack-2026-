import React, { useState, useMemo } from 'react';
import {
  Award,
  CheckCircle,
  Star,
  TrendingUp,
  Ban,
  CalendarClock,
  CalendarCheck2,
  RotateCcw,
  Archive,
  Lock,
  CheckCircle2,
  Filter,
  Check,
} from 'lucide-react';
import type { Room, Member, CandidateDate } from '../../types';
import {
  rankCandidateDates,
  formatDateDisplay,
  formatTimeRange,
  getEffectiveAgendaStatus,
  getArchiveLifecycle,
  getLocalDateString,
  isRoomAdmin,
} from '../../lib/rankingEngine';
import { storageService } from '../../services/storageService';
import {
  ApproveEventModal,
  CancelEventModal,
  RescheduleEventModal,
} from '../event/EventActionModals';

interface AdminApprovalPanelProps {
  room: Room;
  activeUser: Member | null;
  onFinalize: (dateId: string, notes: string) => void;
}

type ArchiveFilterType = 'all' | 'terlaksana' | 'cancelled';

export const AdminApprovalPanel: React.FC<AdminApprovalPanelProps> = ({
  room,
  activeUser,
  onFinalize,
}) => {
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilterType>('all');
  const [archiveFilterOpen, setArchiveFilterOpen] = useState(false);

  const [approveTarget, setApproveTarget] = useState<CandidateDate | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CandidateDate | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<CandidateDate | null>(null);

  const isAdmin = isRoomAdmin(activeUser, room);
  const todayStr = getLocalDateString();

  // Upcoming approved ("Terjadwal") events, sorted nearest date first
  const terjadwalCandidates = useMemo(() => {
    return room.candidateDates
      .filter((cd) => {
        const status = getEffectiveAgendaStatus(cd, room);
        return status === 'approved' && getArchiveLifecycle(cd.date, todayStr) === 'terjadwal';
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [room, todayStr]);

  // Ranked active voting candidates
  const rankedResults = useMemo(
    () =>
      rankCandidateDates(room, {
        statuses: ['voting'],
      }),
    [room]
  );

  // Archived events ONLY (past "Terlaksana" + "Dibatalkan"), sorted newest date first
  const allArchivedCandidates = useMemo(() => {
    return room.candidateDates
      .filter((cd) => {
        const status = getEffectiveAgendaStatus(cd, room);
        if (status === 'cancelled') return true;
        if (status === 'approved') {
          return getArchiveLifecycle(cd.date, todayStr) === 'terlaksana';
        }
        return false;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [room, todayStr]);

  const archiveCounts = useMemo(() => {
    let terlaksana = 0;
    let cancelled = 0;
    allArchivedCandidates.forEach((cd) => {
      const status = getEffectiveAgendaStatus(cd, room);
      if (status === 'cancelled') cancelled++;
      else terlaksana++;
    });
    return {
      all: allArchivedCandidates.length,
      terlaksana,
      cancelled,
    };
  }, [allArchivedCandidates, room]);

  const filteredArchivedCandidates = useMemo(() => {
    if (archiveFilter === 'all') return allArchivedCandidates;
    return allArchivedCandidates.filter((cd) => {
      const status = getEffectiveAgendaStatus(cd, room);
      if (archiveFilter === 'cancelled') return status === 'cancelled';
      return status === 'approved';
    });
  }, [allArchivedCandidates, archiveFilter, room]);

  const candidateById = useMemo(
    () => new Map(room.candidateDates.map((cd) => [cd.id, cd])),
    [room.candidateDates]
  );

  const handleToggleMustAttend = (memberId: string) => {
    if (!isAdmin) return;
    storageService.toggleMustAttend(room.token, memberId);
  };

  const handleConfirmApprove = (notes: string) => {
    if (!approveTarget) return;
    onFinalize(approveTarget.id, notes);
  };

  const handleConfirmCancel = (reason: string) => {
    if (!cancelTarget) return;
    const status = getEffectiveAgendaStatus(cancelTarget, room);
    if (status === 'approved') {
      storageService.cancelApprovedEvent(room.token, cancelTarget.id, reason);
    } else {
      storageService.cancelVoting(room.token, cancelTarget.id, reason);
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
    storageService.rescheduleEvent(room.token, rescheduleTarget.id, params);
  };

  return (
    <div className="space-y-6">
      {/* Non-admin read-only notice */}
      {!isAdmin && (
        <div className="p-3.5 rounded-[18px] bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Mode Lihat Saja:</strong> Hanya Admin Community ({room.adminName}) yang dapat
            menyetujui jadwal, menolak/membatalkan, atau mengundur jadwal. Ganti akun ke Admin
            melalui menu profil di kanan atas untuk mencoba aksi admin.
          </span>
        </div>
      )}

      {/* Always-Visible Kriteria Panel (Clean white card, no header title/purple icon) */}
      <div className="bg-white rounded-[18px] p-5 shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Must-Attend Toggles */}
        <div className="p-4 bg-[#f8fafc] rounded-2xl border border-[#e2e8f0]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#0f172a] uppercase tracking-wider flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
              <span>Anggota Wajib (Must-Attend)</span>
            </span>
            <span className="text-[11px] font-semibold text-[#94a3b8]">
              {room.criteria.mustAttendMemberIds.length} dipilih
            </span>
          </div>
          <p className="text-[11px] text-[#64748b] mb-3">
            Tanggal yang tidak dihadiri anggota ini akan otomatis diturunkan peringkatnya.
          </p>

          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {room.members.map((member) => {
              const isMust = room.criteria.mustAttendMemberIds.includes(member.id);
              return (
                <button
                  key={member.id}
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => handleToggleMustAttend(member.id)}
                  className={`w-full flex items-center justify-between p-2 rounded-xl text-xs transition border disabled:opacity-60 ${
                    isMust
                      ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
                      : 'bg-white border-[#e2e8f0] text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <div
                      className={`w-6 h-6 rounded-full ${
                        member.avatarColor || 'bg-slate-400'
                      } text-white text-[10px] flex items-center justify-center font-bold shrink-0`}
                    >
                      {member.name.charAt(0)}
                    </div>
                    <span className="truncate">{member.name}</span>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] shrink-0">
                    {isMust ? (
                      <>
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span>Wajib</span>
                      </>
                    ) : (
                      <span className="text-slate-400">Opsional</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Turnout Thresholds Adjustment */}
        <div className="p-4 bg-[#f8fafc] rounded-2xl border border-[#e2e8f0] space-y-3">
          <div className="text-xs font-bold text-[#0f172a] uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-blue-600" />
            <span>Target &amp; Ambang Batas</span>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-600 font-medium">Ambang Minimal Kehadiran</span>
              <span className="font-mono font-bold text-blue-600">
                {room.criteria.minTurnoutPercentage}%
              </span>
            </div>
            <input
              type="range"
              min="10"
              max="100"
              step="5"
              disabled={!isAdmin}
              value={room.criteria.minTurnoutPercentage}
              onChange={(e) =>
                storageService.updateRoomCriteria(room.token, {
                  minTurnoutPercentage: Number(e.target.value),
                })
              }
              className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer disabled:opacity-60"
            />
          </div>

          <div className="pt-2 border-t border-[#e2e8f0]">
            <label className="flex items-center gap-2 cursor-pointer mb-2">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={typeof room.criteria.targetTurnoutPercentage === 'number'}
                onChange={(e) =>
                  storageService.updateRoomCriteria(room.token, {
                    targetTurnoutPercentage: e.target.checked ? 30 : undefined,
                  })
                }
                className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
              />
              <span className="text-xs font-medium text-slate-700">
                Aktifkan Target Kapasitas Tertentu
              </span>
            </label>

            {typeof room.criteria.targetTurnoutPercentage === 'number' && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600">Target kehadiran:</span>
                <input
                  type="number"
                  min="10"
                  max="100"
                  disabled={!isAdmin}
                  value={room.criteria.targetTurnoutPercentage}
                  onChange={(e) =>
                    storageService.updateRoomCriteria(room.token, {
                      targetTurnoutPercentage: Number(e.target.value),
                    })
                  }
                  className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-[#e2e8f0] rounded-lg"
                />
                <span className="text-xs text-slate-600">% (venue terbatas)</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* SECTION 0: TERJADWAL (UPCOMING APPROVED EVENTS)           */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-extrabold text-[#0f172a] flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-[#22c55e]" />
            <span>Terjadwal ({terjadwalCandidates.length})</span>
          </h3>
          <span className="text-xs text-[#64748b]">
            Acara yang sudah disetujui dan akan berlangsung
          </span>
        </div>

        {terjadwalCandidates.length === 0 ? (
          <div className="p-6 text-center bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] text-xs text-slate-400">
            Belum ada acara yang terjadwal saat ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {terjadwalCandidates.map((cd) => {
              const availableCount = (room.votes[cd.id] || []).filter(
                (v) => v.status === 'available'
              ).length;

              return (
                <div
                  key={cd.id}
                  className="bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#22c55e] text-white">
                          Terjadwal
                        </span>
                        {cd.rescheduledFrom && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                            Diundur
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm font-extrabold text-[#0f172a] truncate">
                        {cd.label || room.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        {formatDateDisplay(cd.date, cd.timeSlot)} • {formatTimeRange(cd)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Kehadiran tercatat: {availableCount} / {room.members.length} anggota
                      </p>
                    </div>
                  </div>

                  {cd.rescheduledFrom && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                      Diundur dari {formatDateDisplay(cd.rescheduledFrom)}
                      {cd.rescheduleReason ? ` — ${cd.rescheduleReason}` : ''}
                    </p>
                  )}

                  {isAdmin && (
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setRescheduleTarget(cd)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1 transition"
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        <span>Undur Acara</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(cd)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Batalkan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => storageService.reopenVoting(room.token, cd.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold flex items-center gap-1 transition ml-auto"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Voting Ulang</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* SECTION 1: ACTIVE VOTING LEADERBOARD                      */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-extrabold text-[#0f172a] flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            <span>Peringkat Voting Berjalan ({rankedResults.length})</span>
          </h3>
          <span className="text-xs text-[#64748b]">
            Urutan teratas adalah rekomendasi paling optimal
          </span>
        </div>

        {rankedResults.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] text-xs text-slate-500">
            Tidak ada voting yang sedang berjalan saat ini.
          </div>
        ) : (
          <div className="space-y-3">
            {rankedResults.map((result, index) => {
              const isTop = index === 0;
              const candidate = candidateById.get(result.dateId);
              if (!candidate) return null;

              return (
                <div
                  key={result.dateId}
                  className="p-4 sm:p-5 rounded-[18px] bg-white shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] transition-all"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Rank Badge */}
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                          isTop
                            ? 'bg-[#22c55e] text-white'
                            : 'bg-[#f1f5f9] text-slate-600'
                        }`}
                      >
                        #{result.rank}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base text-[#0f172a]">
                            {result.label || formatDateDisplay(result.date, result.timeSlot)}
                          </span>

                          {isTop && result.isRecommended && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                              Rekomendasi Utama
                            </span>
                          )}

                          {candidate.rescheduledFrom && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                              Diundur dari {formatDateDisplay(candidate.rescheduledFrom)}
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-semibold text-slate-600 mt-0.5">
                          {formatDateDisplay(result.date, result.timeSlot)} •{' '}
                          {formatTimeRange(candidate)}
                        </p>

                        {/* Stats line */}
                        <div className="flex items-center gap-3 text-xs text-slate-600 mt-1.5 flex-wrap">
                          <span className="font-semibold text-[#0f172a]">
                            {result.availableCount} / {result.totalMembers} Anggota Hadir (
                            {result.availabilityPercentage}%)
                          </span>
                          <span className="text-slate-300">•</span>
                          <span>
                            {result.mustAttendSatisfied ? (
                              <strong className="text-emerald-700">Anggota Wajib Lengkap ✓</strong>
                            ) : (
                              <strong className="text-rose-600">Anggota Wajib Kurang ✕</strong>
                            )}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="font-mono text-slate-400">
                            Skor: {result.compositeScore}
                          </span>
                        </div>

                        {/* Explanations */}
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {result.reasons.map((reason, rIdx) => (
                            <span
                              key={rIdx}
                              className="text-[11px] px-2 py-0.5 rounded-md bg-[#f8fafc] border border-[#e2e8f0] text-slate-600"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Admin Actions Column (no "Lainnya" category dropdown) */}
                    {isAdmin && (
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setApproveTarget(candidate)}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#22c55e] hover:bg-emerald-600 text-white flex items-center gap-1.5 transition active:scale-95"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Setujui</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCancelTarget(candidate)}
                          className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#ef4444] hover:bg-rose-600 text-white flex items-center gap-1.5 transition active:scale-95"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Tolak</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setRescheduleTarget(candidate)}
                          className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold flex items-center gap-1.5 transition"
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>Undur</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* SECTION 2: FULL ARSIP WITH FUNNEL FILTER POPOVER          */}
      {/* ========================================================= */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-extrabold text-[#0f172a] flex items-center gap-2">
            <Archive className="w-4 h-4 text-emerald-600" />
            <span>Arsip Acara &amp; Pembatalan ({filteredArchivedCandidates.length})</span>
          </h3>

          {/* Funnel Filter Icon + Floating Shadow Popover (no dark overlay) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setArchiveFilterOpen(!archiveFilterOpen)}
              className={`px-3 py-1.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition shadow-2xs ${
                archiveFilterOpen || archiveFilter !== 'all'
                  ? 'bg-white border-blue-300 text-blue-700'
                  : 'bg-white border-[#e2e8f0] text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>
                {archiveFilter === 'all'
                  ? 'Filter Arsip'
                  : archiveFilter === 'terlaksana'
                  ? 'Terlaksana'
                  : 'Dibatalkan'}
              </span>
            </button>

            {archiveFilterOpen && (
              <div className="absolute right-0 top-full mt-2 w-52 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl p-2 z-40 animate-in fade-in slide-in-from-top-1 space-y-1">
                <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  Status Arsip
                </p>
                {(
                  [
                    { id: 'all', label: 'Semua', count: archiveCounts.all },
                    { id: 'terlaksana', label: 'Terlaksana', count: archiveCounts.terlaksana },
                    { id: 'cancelled', label: 'Dibatalkan', count: archiveCounts.cancelled },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setArchiveFilter(opt.id);
                      setArchiveFilterOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                      archiveFilter === opt.id
                        ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>
                      {opt.label} ({opt.count})
                    </span>
                    {archiveFilter === opt.id && (
                      <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {filteredArchivedCandidates.length === 0 ? (
          <div className="p-6 text-center bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] text-xs text-slate-400">
            Belum ada acara yang masuk ke Arsip pada filter ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredArchivedCandidates.map((cd) => {
              const status = getEffectiveAgendaStatus(cd, room);
              const availableCount = (room.votes[cd.id] || []).filter(
                (v) => v.status === 'available'
              ).length;

              return (
                <div
                  key={cd.id}
                  className="bg-white rounded-[18px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {status === 'cancelled' ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-700">
                            {cd.cancelledFrom === 'approved'
                              ? 'Acara Dibatalkan'
                              : 'Voting Ditolak / Dibatalkan'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-100 text-teal-800">
                            ✓ Terlaksana
                          </span>
                        )}

                        {cd.rescheduledFrom && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                            Diundur
                          </span>
                        )}
                      </div>

                      <h4
                        className={`text-sm font-extrabold truncate ${
                          status === 'cancelled'
                            ? 'text-slate-400 line-through'
                            : 'text-[#0f172a]'
                        }`}
                      >
                        {cd.label || room.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        {formatDateDisplay(cd.date, cd.timeSlot)} • {formatTimeRange(cd)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Kehadiran tercatat: {availableCount} / {room.members.length} anggota
                      </p>
                    </div>
                  </div>

                  {cd.rescheduledFrom && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                      Diundur dari {formatDateDisplay(cd.rescheduledFrom)}
                      {cd.rescheduleReason ? ` — ${cd.rescheduleReason}` : ''}
                    </p>
                  )}

                  {status === 'cancelled' && cd.cancelReason && (
                    <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                      Alasan: {cd.cancelReason}
                    </p>
                  )}

                  {isAdmin && (
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                      {status === 'approved' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(cd)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1 transition"
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Undur Acara</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelTarget(cd)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Batalkan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => storageService.reopenVoting(room.token, cd.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold flex items-center gap-1 transition ml-auto"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Voting Ulang</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => storageService.reopenVoting(room.token, cd.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 text-[11px] font-bold flex items-center gap-1 transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Buka Voting Ulang</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(cd)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1 transition"
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>Jadwalkan Ulang</span>
                          </button>
                          {cd.cancelledFrom === 'approved' && (
                            <button
                              type="button"
                              onClick={() => storageService.restoreApprovedEvent(room.token, cd.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold flex items-center gap-1 transition"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Pulihkan</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <ApproveEventModal
        isOpen={Boolean(approveTarget)}
        room={room}
        candidate={approveTarget}
        onClose={() => setApproveTarget(null)}
        onConfirm={handleConfirmApprove}
      />

      <CancelEventModal
        isOpen={Boolean(cancelTarget)}
        room={room}
        candidate={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />

      <RescheduleEventModal
        isOpen={Boolean(rescheduleTarget)}
        room={room}
        candidate={rescheduleTarget}
        onClose={() => setRescheduleTarget(null)}
        onConfirm={handleConfirmReschedule}
      />
    </div>
  );
};
