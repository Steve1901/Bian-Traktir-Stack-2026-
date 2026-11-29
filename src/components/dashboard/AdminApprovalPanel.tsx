import React, { useState, useMemo } from 'react';
import {
  Award,
  CheckCircle,
  Sliders,
  Star,
  TrendingUp,
  FileCheck,
  Tag,
  Ban,
  CalendarClock,
  RotateCcw,
  Archive,
  Lock,
  CheckCircle2,
  Plus,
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
import {
  resolveCategory,
  hexToRgba,
  UNCATEGORIZED_ID,
  UNCATEGORIZED_LABEL,
  UNCATEGORIZED_COLOR,
} from '../../lib/categoryColors';
import { storageService } from '../../services/storageService';
import { CategoryManagerModal } from '../room/CategoryManagerModal';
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

export const AdminApprovalPanel: React.FC<AdminApprovalPanelProps> = ({
  room,
  activeUser,
  onFinalize,
}) => {
  const [showConfig, setShowConfig] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL');
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  const [approveTarget, setApproveTarget] = useState<CandidateDate | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CandidateDate | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<CandidateDate | null>(null);

  const isAdmin = isRoomAdmin(activeUser, room);
  const todayStr = getLocalDateString();
  const categories = room.categories || [];

  // Active voting candidates
  const votingCandidates = useMemo(
    () => room.candidateDates.filter((cd) => getEffectiveAgendaStatus(cd, room) === 'voting'),
    [room]
  );

  // Ranked active voting candidates (optionally filtered by category)
  const rankedResults = useMemo(
    () =>
      rankCandidateDates(room, {
        statuses: ['voting'],
        categoryId: selectedCategoryId,
      }),
    [room, selectedCategoryId]
  );

  // Archived events (approved + cancelled), sorted newest date first
  const archivedCandidates = useMemo(() => {
    return room.candidateDates
      .filter((cd) => {
        const status = getEffectiveAgendaStatus(cd, room);
        if (status === 'voting') return false;
        if (selectedCategoryId === 'ALL') return true;
        const cat = resolveCategory(room.categories, cd.categoryId);
        if (selectedCategoryId === UNCATEGORIZED_ID) return cat.isUncategorized;
        return !cat.isUncategorized && cat.id === selectedCategoryId;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [room, selectedCategoryId]);

  const candidateById = useMemo(
    () => new Map(room.candidateDates.map((cd) => [cd.id, cd])),
    [room.candidateDates]
  );

  const uncategorizedVotingCount = votingCandidates.filter(
    (cd) => resolveCategory(room.categories, cd.categoryId).isUncategorized
  ).length;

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
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Mode Lihat Saja:</strong> Hanya Admin Room ({room.adminName}) yang dapat
            mengelola kategori, menyetujui jadwal, membatalkan voting/acara, atau mengundur jadwal.
            Ganti akun ke Admin melalui menu profil di kiri atas untuk mencoba aksi admin.
          </span>
        </div>
      )}

      {/* Admin Control Bar */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                <FileCheck className="w-5 h-5" />
              </span>
              <h2 className="text-xl font-bold text-slate-900">Dashboard Persetujuan Admin</h2>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Kelompokkan voting per kategori, evaluasi konsensus otomatis, setujui, undur, atau
              batalkan jadwal acara.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-bold text-indigo-700 flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Kelola Kategori ({categories.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowConfig(!showConfig)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition"
            >
              <Sliders className="w-3.5 h-3.5 text-indigo-600" />
              <span>{showConfig ? 'Sembunyikan Kriteria' : 'Atur Kriteria & Anggota Wajib'}</span>
            </button>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div className="mt-4 flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
            <Tag className="w-3.5 h-3.5" />
            <span>Filter Kategori:</span>
          </span>

          <button
            type="button"
            onClick={() => setSelectedCategoryId('ALL')}
            className={`px-2.5 py-1 rounded-full text-xs font-bold border transition ${
              selectedCategoryId === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Semua ({votingCandidates.length})
          </button>

          {categories.map((cat) => {
            const count = votingCandidates.filter((cd) => cd.categoryId === cat.id).length;
            const isSelected = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className="px-2.5 py-1 rounded-full text-xs font-bold border transition flex items-center gap-1.5"
                style={
                  isSelected
                    ? { backgroundColor: cat.color, borderColor: cat.color, color: '#ffffff' }
                    : {
                        backgroundColor: hexToRgba(cat.color, 0.08),
                        borderColor: hexToRgba(cat.color, 0.28),
                        color: cat.color,
                      }
                }
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: isSelected ? '#ffffff' : cat.color }}
                />
                <span>
                  {cat.name} ({count})
                </span>
              </button>
            );
          })}

          {(uncategorizedVotingCount > 0 || selectedCategoryId === UNCATEGORIZED_ID) && (
            <button
              type="button"
              onClick={() => setSelectedCategoryId(UNCATEGORIZED_ID)}
              className={`px-2.5 py-1 rounded-full text-xs font-bold border transition flex items-center gap-1.5 ${
                selectedCategoryId === UNCATEGORIZED_ID
                  ? 'bg-slate-600 text-white border-slate-600'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  backgroundColor:
                    selectedCategoryId === UNCATEGORIZED_ID ? '#ffffff' : UNCATEGORIZED_COLOR,
                }}
              />
              <span>
                {UNCATEGORIZED_LABEL} ({uncategorizedVotingCount})
              </span>
            </button>
          )}
        </div>

        {/* Collapsible Config: Must-Attend & Thresholds */}
        {showConfig && (
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in duration-200">
            {/* Must-Attend Toggles */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                  <span>Tentukan Anggota Wajib (Must-Attend)</span>
                </span>
                <span className="text-[11px] text-slate-500">
                  {room.criteria.mustAttendMemberIds.length} dipilih
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-3">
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
                      className={`w-full flex items-center justify-between p-2 rounded-lg text-xs transition border disabled:opacity-60 ${
                        isMust
                          ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <div
                          className={`w-5 h-5 rounded-full ${
                            member.avatarColor || 'bg-slate-400'
                          } text-white text-[9px] flex items-center justify-center font-bold`}
                        >
                          {member.name.charAt(0)}
                        </div>
                        <span className="truncate">{member.name}</span>
                      </div>
                      <span className="flex items-center gap-1 text-[11px]">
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
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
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

              <div className="pt-2 border-t border-slate-200">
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
                      className="w-16 px-2 py-1 text-xs font-mono font-bold bg-white border border-slate-200 rounded-lg"
                    />
                    <span className="text-xs text-slate-600">% (e.g. venue terbatas)</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* SECTION 1: ACTIVE VOTING LEADERBOARD                      */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            <span>Peringkat Voting Berjalan ({rankedResults.length})</span>
          </h3>
          <span className="text-xs text-slate-500">
            Urutan teratas adalah rekomendasi paling optimal
          </span>
        </div>

        {rankedResults.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-xs text-slate-500">
            Tidak ada voting yang sedang berjalan pada filter kategori ini.
          </div>
        ) : (
          <div className="space-y-3">
            {rankedResults.map((result, index) => {
              const isTop = index === 0;
              const candidate = candidateById.get(result.dateId);
              if (!candidate) return null;
              const cat = resolveCategory(room.categories, candidate.categoryId);

              return (
                <div
                  key={result.dateId}
                  style={{ borderLeftWidth: '4px', borderLeftColor: cat.color }}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all ${
                    isTop
                      ? 'bg-gradient-to-r from-emerald-50/80 to-blue-50/40 border-emerald-300 shadow-sm ring-1 ring-emerald-400/30'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Rank Badge */}
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center font-extrabold text-sm shrink-0 ${
                          isTop
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        #{result.rank}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                            style={{
                              backgroundColor: hexToRgba(cat.color, 0.12),
                              borderColor: hexToRgba(cat.color, 0.3),
                              color: cat.color,
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span>{cat.name}</span>
                          </span>

                          <span className="font-bold text-base text-slate-900">
                            {result.label || formatDateDisplay(result.date, result.timeSlot)}
                          </span>

                          {isTop && result.isRecommended && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                              Rekomendasi Utama
                            </span>
                          )}

                          {candidate.rescheduledFrom && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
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
                          <span className="font-semibold text-slate-800">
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
                              className="text-[11px] px-2 py-0.5 rounded-md bg-white/80 border border-slate-200/80 text-slate-600"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Admin Actions Column */}
                    {isAdmin && (
                      <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Ubah kategori agenda"
                            value={candidate.categoryId || ''}
                            onChange={(e) =>
                              storageService.assignAgendaCategory(
                                room.token,
                                candidate.id,
                                e.target.value
                              )
                            }
                            className="text-[11px] font-semibold bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-slate-700 outline-none focus:border-blue-500"
                          >
                            <option value="">Lainnya</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => setApproveTarget(candidate)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 shadow-sm ${
                              isTop
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Setujui</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRescheduleTarget(candidate)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1 transition"
                          >
                            <CalendarClock className="w-3 h-3" />
                            <span>Undur</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelTarget(candidate)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 transition"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Batalkan Voting</span>
                          </button>
                        </div>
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
      {/* SECTION 2: ARCHIVED & CANCELLED EVENTS MANAGEMENT         */}
      {/* ========================================================= */}
      <div className="space-y-3 pt-2 border-t border-slate-200/80">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Archive className="w-4 h-4 text-emerald-600" />
            <span>Arsip Acara &amp; Pembatalan ({archivedCandidates.length})</span>
          </h3>
          <span className="text-xs text-slate-500">
            Kelola acara yang sudah disetujui (undur / batalkan) atau pulihkan item dibatalkan
          </span>
        </div>

        {archivedCandidates.length === 0 ? (
          <div className="p-6 text-center bg-white rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">
            Belum ada acara yang masuk ke Arsip pada filter ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {archivedCandidates.map((cd) => {
              const status = getEffectiveAgendaStatus(cd, room);
              const lifecycle =
                status === 'approved' ? getArchiveLifecycle(cd.date, todayStr) : null;
              const cat = resolveCategory(room.categories, cd.categoryId);
              const availableCount = (room.votes[cd.id] || []).filter(
                (v) => v.status === 'available'
              ).length;

              return (
                <div
                  key={cd.id}
                  style={{ borderLeftWidth: '4px', borderLeftColor: cat.color }}
                  className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: hexToRgba(cat.color, 0.12),
                            color: cat.color,
                          }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span>{cat.name}</span>
                        </span>

                        {status === 'cancelled' ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                            {cd.cancelledFrom === 'approved'
                              ? 'Acara Dibatalkan'
                              : 'Voting Dibatalkan'}
                          </span>
                        ) : lifecycle === 'terlaksana' ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800">
                            ✓ Terlaksana
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                            Terjadwal
                          </span>
                        )}

                        {cd.rescheduledFrom && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            Diundur
                          </span>
                        )}
                      </div>

                      <h4
                        className={`text-sm font-extrabold truncate ${
                          status === 'cancelled'
                            ? 'text-slate-400 line-through'
                            : 'text-slate-900'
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
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Diundur dari {formatDateDisplay(cd.rescheduledFrom)}
                      {cd.rescheduleReason ? ` — ${cd.rescheduleReason}` : ''}
                    </p>
                  )}

                  {status === 'cancelled' && cd.cancelReason && (
                    <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      Alasan pembatalan: {cd.cancelReason}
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
                            <span>Batalkan Acara</span>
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
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        room={room}
        onClose={() => setIsCategoryModalOpen(false)}
      />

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
