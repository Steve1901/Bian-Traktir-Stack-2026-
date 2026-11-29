import type { Room, CandidateDate } from '../types';
import { resolveCategory } from './categoryColors';
import { formatDateDisplay, formatTimeRange } from './rankingEngine';

function buildEventSummary(room: Room, chosenDate: CandidateDate): string {
  const cat = resolveCategory(room.categories, chosenDate.categoryId);
  const title = chosenDate.label?.trim() || room.name;
  const categoryPrefix = cat.isUncategorized ? '' : `[${cat.name}] `;
  return `[Janjian] ${categoryPrefix}${title}`;
}

function buildEventDescription(room: Room, chosenDate: CandidateDate): string {
  const notes = chosenDate.approvedNotes || room.finalizedNotes || 'Tidak ada catatan khusus.';
  const parts = [
    chosenDate.description || room.description || 'Pertemuan telah difinalisasi melalui Janjian.',
    `Community: ${room.name} (${room.token})`,
    `Waktu: ${formatTimeRange(chosenDate)}`,
    `Catatan Admin: ${notes}`,
  ];
  if (chosenDate.rescheduledFrom) {
    parts.push(
      `Diundur dari: ${formatDateDisplay(chosenDate.rescheduledFrom)}${
        chosenDate.rescheduleReason ? ` (${chosenDate.rescheduleReason})` : ''
      }`
    );
  }
  return parts.join('\n');
}

function formatIcsLocalDateTime(dateStr: string, timeStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${year}${pad(month)}${pad(day)}T${pad(hour)}${pad(minute)}00`;
}

/**
 * Generates an .ics (iCalendar) file string and triggers a browser download
 */
export function downloadIcsFile(room: Room, chosenDate: CandidateDate) {
  const [year, month, day] = chosenDate.date.split('-').map(Number);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  const hasExactTime = Boolean(chosenDate.startTime && chosenDate.endTime);
  let dtStartLine: string;
  let dtEndLine: string;

  if (hasExactTime) {
    dtStartLine = `DTSTART:${formatIcsLocalDateTime(chosenDate.date, chosenDate.startTime!)}`;
    dtEndLine = `DTEND:${formatIcsLocalDateTime(chosenDate.date, chosenDate.endTime!)}`;
  } else {
    const dtStart = `${year}${pad(month)}${pad(day)}`;
    const nextDate = new Date(year, month - 1, day + 1);
    const dtEnd = `${nextDate.getFullYear()}${pad(nextDate.getMonth() + 1)}${pad(nextDate.getDate())}`;
    dtStartLine = `DTSTART;VALUE=DATE:${dtStart}`;
    dtEndLine = `DTEND;VALUE=DATE:${dtEnd}`;
  }

  const summary = buildEventSummary(room, chosenDate);
  const description = buildEventDescription(room, chosenDate);

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Janjian//Collaborative Scheduling//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:janjian-${room.id}-${chosenDate.id}@janjian.app`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').split('.')[0]}Z`,
    dtStartLine,
    dtEndLine,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description.replace(/\n/g, '\\n')}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `janjian-${room.token}-${chosenDate.date}.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates a direct Google Calendar web link
 */
export function getGoogleCalendarUrl(room: Room, chosenDate: CandidateDate): string {
  const [year, month, day] = chosenDate.date.split('-').map(Number);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  let datesParam: string;
  if (chosenDate.startTime && chosenDate.endTime) {
    const start = formatIcsLocalDateTime(chosenDate.date, chosenDate.startTime);
    const end = formatIcsLocalDateTime(chosenDate.date, chosenDate.endTime);
    datesParam = `${start}/${end}`;
  } else {
    const dtStart = `${year}${pad(month)}${pad(day)}`;
    const nextDate = new Date(year, month - 1, day + 1);
    const dtEnd = `${nextDate.getFullYear()}${pad(nextDate.getMonth() + 1)}${pad(nextDate.getDate())}`;
    datesParam = `${dtStart}/${dtEnd}`;
  }

  const text = encodeURIComponent(buildEventSummary(room, chosenDate));
  const details = encodeURIComponent(buildEventDescription(room, chosenDate));

  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${datesParam}&details=${details}`;
}

/**
 * Builds a ready-to-paste WhatsApp/Telegram announcement string for an approved or rescheduled event.
 */
export function buildBroadcastMessage(room: Room, chosenDate: CandidateDate): string {
  const cat = resolveCategory(room.categories, chosenDate.categoryId);
  const votes = room.votes[chosenDate.id] || [];
  const availableCount = votes.filter((v) => v.status === 'available').length;
  const notes = chosenDate.approvedNotes || room.finalizedNotes || 'Tidak ada catatan tambahan.';

  const header = chosenDate.rescheduledFrom
    ? '📢 *PEMBARUAN JADWAL (DIUNDUR) — JANJIAN*'
    : '📢 *PENGUMUMAN JADWAL TERPILIH — JANJIAN*';

  const rescheduleLine = chosenDate.rescheduledFrom
    ? `\nJadwal Sebelumnya: ~${formatDateDisplay(chosenDate.rescheduledFrom)}~${
        chosenDate.rescheduleReason ? `\nAlasan Pengunduran: ${chosenDate.rescheduleReason}` : ''
      }`
    : '';

  return `${header}\n\nCommunity: *${room.name}*\nAcara: *${chosenDate.label || room.name}*\nKategori: *${cat.name}*\nTanggal: *${formatDateDisplay(chosenDate.date, chosenDate.timeSlot)}*\nWaktu: *${formatTimeRange(chosenDate)}*${rescheduleLine}\nToken Community: *${room.token}*\n\nCatatan Admin:\n${notes}\n\nKehadiran: ${availableCount} dari ${room.members.length} anggota dapat hadir.\n_Dibuat melalui Janjian — Token-Based Collaborative Scheduling_`;
}
