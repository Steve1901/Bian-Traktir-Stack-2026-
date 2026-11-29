import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle,
  ArrowRight,
  Ban,
  CalendarClock,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import type { Room, CandidateDate } from '../../types';
import {
  formatDateDisplay,
  formatTimeRange,
  getEffectiveAgendaStatus,
  getLocalDateString,
} from '../../lib/rankingEngine';
import { resolveCategory, hexToRgba } from '../../lib/categoryColors';

// ============================================================================
// 1. ApproveEventModal — Confirm approving a voting item & optional admin notes
// ============================================================================

interface ApproveEventModalProps {
  isOpen: boolean;
  room: Room | null;
  candidate: CandidateDate | null;
  onClose: () => void;
  onConfirm: (notes: string) => void;
}

export const ApproveEventModal: React.FC<ApproveEventModalProps> = ({
  isOpen,
  room,
  candidate,
  onClose,
  onConfirm,
}) => {
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen && candidate) {
      setNotes(candidate.approvedNotes || '');
    }
  }, [isOpen, candidate]);

  if (!isOpen || !room || !candidate) return null;

  const cat = resolveCategory(room.categories, candidate.categoryId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(notes.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-emerald-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Setujui Jadwal Final</h3>
              <p className="text-[11px] text-slate-500">
                Agenda akan dipindahkan ke kalender Arsip sebagai Terjadwal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white/70 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 bg-emerald-50/70 rounded-xl border border-emerald-200 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: hexToRgba(cat.color, 0.14),
                  color: cat.color,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
              </span>
            </div>
            <p className="text-sm font-extrabold text-slate-900">
              {candidate.label || room.name}
            </p>
            <p className="text-xs font-semibold text-emerald-800">
              {formatDateDisplay(candidate.date, candidate.timeSlot)} • {formatTimeRange(candidate)}
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Catatan Lokasi / Arahan Admin (Opsional)
            </label>
            <textarea
              rows={3}
              placeholder="Contoh: Rapat diadakan di Ruang CC Timur lt. 2 atau via Google Meet..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none transition resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition active:scale-95"
            >
              <span>Setujui &amp; Arsipkan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// 2. CancelEventModal — Cancel an ongoing voting OR cancel an approved event
// ============================================================================

interface CancelEventModalProps {
  isOpen: boolean;
  room: Room | null;
  candidate: CandidateDate | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export const CancelEventModal: React.FC<CancelEventModalProps> = ({
  isOpen,
  room,
  candidate,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('');
    }
  }, [isOpen]);

  if (!isOpen || !room || !candidate) return null;

  const currentStatus = getEffectiveAgendaStatus(candidate, room);
  const isApproved = currentStatus === 'approved';
  const cat = resolveCategory(room.categories, candidate.categoryId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(reason.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-rose-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
              <Ban className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {isApproved ? 'Batalkan Acara Terjadwal' : 'Tolak / Batalkan Jadwal'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isApproved
                  ? 'Acara yang sudah diputuskan akan ditandai dibatalkan di Arsip'
                  : 'Voting yang tidak jadi akan dihentikan dan dicatat di Arsip'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white/70 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 bg-rose-50/60 rounded-xl border border-rose-200 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: hexToRgba(cat.color, 0.14),
                  color: cat.color,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-rose-700 border border-rose-200">
                {isApproved ? 'Status saat ini: Disetujui' : 'Status saat ini: Sedang Divoting'}
              </span>
            </div>
            <p className="text-sm font-extrabold text-slate-900">
              {candidate.label || room.name}
            </p>
            <p className="text-xs text-slate-600">
              {formatDateDisplay(candidate.date, candidate.timeSlot)} • {formatTimeRange(candidate)}
            </p>
          </div>

          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>
              Riwayat suara tetap tersimpan di Arsip. Anda masih dapat memulihkan atau membuka
              voting ulang kapan saja.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Alasan Pembatalan (Opsional)
            </label>
            <textarea
              rows={3}
              placeholder={
                isApproved
                  ? 'Contoh: Pembicara berhalangan mendadak / venue tidak tersedia...'
                  : 'Contoh: Agenda sudah selesai dibahas di chat grup...'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-rose-500 focus:ring-2 focus:ring-rose-100 outline-none transition resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Kembali
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-md shadow-rose-600/20 flex items-center gap-1.5 transition active:scale-95"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{isApproved ? 'Ya, Batalkan Acara' : 'Ya, Tolak Jadwal'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// 3. RescheduleEventModal — Postpone / reschedule an event ("Mengundur acara")
// ============================================================================

interface RescheduleEventModalProps {
  isOpen: boolean;
  room: Room | null;
  candidate: CandidateDate | null;
  onClose: () => void;
  onConfirm: (params: {
    newDate: string;
    newStartTime?: string;
    newEndTime?: string;
    reason?: string;
    reopenVoting?: boolean;
    resetVotes?: boolean;
  }) => void;
}

function addDaysToIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return getLocalDateString();
  const next = new Date(y, m - 1, d + days);
  return getLocalDateString(next);
}

export const RescheduleEventModal: React.FC<RescheduleEventModalProps> = ({
  isOpen,
  room,
  candidate,
  onClose,
  onConfirm,
}) => {
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [reason, setReason] = useState('');
  const [reopenVoting, setReopenVoting] = useState(false);
  const [resetVotes, setResetVotes] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && candidate) {
      // Suggest +7 days from current event date (or from today if event was in the past)
      const todayStr = getLocalDateString();
      const baseDate = candidate.date < todayStr ? todayStr : candidate.date;
      setNewDate(addDaysToIso(baseDate, 7));
      setNewStartTime(candidate.startTime || '');
      setNewEndTime(candidate.endTime || '');
      setReason('');
      setReopenVoting(false);
      setResetVotes(true);
      setError('');
    }
  }, [isOpen, candidate]);

  if (!isOpen || !room || !candidate) return null;

  const currentStatus = getEffectiveAgendaStatus(candidate, room);
  const isApproved = currentStatus === 'approved';
  const isCancelledVoting = currentStatus === 'cancelled' && candidate.cancelledFrom === 'voting';
  const canChooseMode =
    isApproved || (currentStatus === 'cancelled' && candidate.cancelledFrom === 'approved');
  const cat = resolveCategory(room.categories, candidate.categoryId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!newDate) {
      setError('Tanggal baru wajib dipilih.');
      return;
    }

    const isSameDate = newDate === candidate.date;
    const isSameTime =
      (newStartTime || '') === (candidate.startTime || '') &&
      (newEndTime || '') === (candidate.endTime || '');
    if (isSameDate && isSameTime && !reopenVoting && currentStatus !== 'cancelled') {
      setError('Pilih tanggal atau jam pengganti yang berbeda dari jadwal sebelumnya.');
      return;
    }

    onConfirm({
      newDate,
      newStartTime: newStartTime || undefined,
      newEndTime: newEndTime || undefined,
      reason: reason.trim(),
      reopenVoting: canChooseMode ? reopenVoting : isCancelledVoting,
      resetVotes: canChooseMode && reopenVoting ? resetVotes : false,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-amber-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Undur Jadwal Acara</h3>
              <p className="text-[11px] text-slate-500">
                Pindahkan tanggal/waktu acara dan catat riwayat perubahannya
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-white/70 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="p-2.5 text-xs bg-rose-50 border border-rose-200 text-rose-700 rounded-xl">
              {error}
            </div>
          )}

          {/* Current Schedule Preview */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: hexToRgba(cat.color, 0.14),
                  color: cat.color,
                }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                {cat.name}
              </span>
              <span className="text-[10px] font-semibold text-slate-500">Jadwal Sebelumnya</span>
            </div>
            <p className="text-xs font-bold text-slate-900">{candidate.label || room.name}</p>
            <p className="text-[11px] text-slate-500 line-through">
              {formatDateDisplay(candidate.date, candidate.timeSlot)} • {formatTimeRange(candidate)}
            </p>
          </div>

          {/* New Date & Time */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Tanggal Pengganti *
            </label>
            <input
              type="date"
              required
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none"
            />
            {newDate && newDate < candidate.date && (
              <p className="text-[11px] text-amber-700 mt-1">
                Catatan: Tanggal baru lebih awal dari jadwal sebelumnya (dimajukan).
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Jam Mulai Baru
              </label>
              <input
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Jam Selesai Baru
              </label>
              <input
                type="time"
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-500 outline-none"
              />
            </div>
          </div>

          {/* Approved Event Mode Choice */}
          {canChooseMode && (
            <div className="space-y-2 pt-1">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Tindak Lanjut Pengunduran
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                  !reopenVoting
                    ? 'bg-amber-50/70 border-amber-300'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="rescheduleMode"
                  checked={!reopenVoting}
                  onChange={() => setReopenVoting(false)}
                  className="mt-0.5 accent-amber-600"
                />
                <div className="text-xs">
                  <p className="font-bold text-slate-900">Tetap Disetujui di Tanggal Baru</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Jadwal langsung berpindah di kalender Arsip dengan penanda &ldquo;Diundur&rdquo;.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                  reopenVoting
                    ? 'bg-blue-50/70 border-blue-300'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="rescheduleMode"
                  checked={reopenVoting}
                  onChange={() => setReopenVoting(true)}
                  className="mt-0.5 accent-blue-600"
                />
                <div className="text-xs flex-1">
                  <p className="font-bold text-slate-900 flex items-center gap-1">
                    <RotateCcw className="w-3 h-3 text-blue-600" />
                    <span>Undur &amp; Buka Voting Ulang</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Kembalikan ke tab &ldquo;Sedang divoting&rdquo; agar anggota mengonfirmasi
                    ketersediaan di tanggal baru.
                  </p>

                  {reopenVoting && (
                    <label className="flex items-center gap-2 mt-2 pt-2 border-t border-blue-200/70 text-[11px] font-medium text-blue-900">
                      <input
                        type="checkbox"
                        checked={resetVotes}
                        onChange={(e) => setResetVotes(e.target.checked)}
                        className="rounded accent-blue-600"
                      />
                      <span>Reset suara lama agar anggota vote ulang</span>
                    </label>
                  )}
                </div>
              </label>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Alasan Pengunduran (Opsional)
            </label>
            <textarea
              rows={2}
              placeholder="Contoh: Bentrok jadwal UTS / ruangan sedang direnovasi..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-100 outline-none transition resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl shadow-md shadow-amber-600/20 flex items-center gap-1.5 transition active:scale-95"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>
                {isCancelledVoting ? 'Jadwalkan & Buka Voting' : 'Simpan Jadwal Baru'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
