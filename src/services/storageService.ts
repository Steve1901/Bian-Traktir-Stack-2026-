import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
import type {
  Room,
  Member,
  Vote,
  CandidateDate,
  EventCriteria,
  EventCategory,
} from '../types';
import {
  generateRoomToken,
  getLocalDateString,
  getEffectiveAgendaStatus,
  formatTimeRange,
} from '../lib/rankingEngine';
import { normalizeHexColor } from '../lib/categoryColors';
import { db } from '../lib/firebase';

const COMMUNITIES_COLLECTION = 'communities';

/**
 * Removes undefined values recursively so Cloud Firestore setDoc never rejects them.
 */
function sanitizeForFirestore<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function makeLocalDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalDateString(d);
}

/**
 * Normalizes a Room loaded from Firestore (including legacy documents without categories
 * or per-agenda status) so all downstream components can rely on consistent data.
 */
export function normalizeRoom(raw: Room): Room {
  const categories: EventCategory[] = Array.isArray(raw.categories)
    ? raw.categories.map((cat) => ({
        id: cat.id,
        name: cat.name,
        color: normalizeHexColor(cat.color),
      }))
    : [];

  const candidateDates: CandidateDate[] = (raw.candidateDates || []).map((cd) => {
    const status = getEffectiveAgendaStatus(cd, raw);
    const isLegacyFinalized =
      !cd.status && raw.status === 'FINALIZED' && raw.finalizedDateId === cd.id;

    return {
      ...cd,
      status,
      ...(isLegacyFinalized
        ? {
            approvedNotes: cd.approvedNotes ?? raw.finalizedNotes ?? '',
            approvedAt: cd.approvedAt ?? raw.finalizedAt,
          }
        : {}),
    };
  });

  return {
    ...raw,
    categories,
    candidateDates,
    members: raw.members || [],
    votes: raw.votes || {},
    criteria: raw.criteria || { minTurnoutPercentage: 50, mustAttendMemberIds: [] },
  };
}

// Seed sample community based on GDG ITB STACK 2026 Project
export function createSeedRoom(): Room {
  const adminId = 'fabian-1';
  const members: Member[] = [
    {
      id: adminId,
      name: 'Fabian Alvaro Muhammad',
      role: 'admin',
      isMustAttend: true,
      avatarColor: 'bg-blue-600',
      joinedAt: Date.now() - 86400000 * 7,
    },
    {
      id: 'gwein-2',
      name: 'Gwein Antaresya Al Farabi',
      role: 'member',
      isMustAttend: true,
      avatarColor: 'bg-emerald-600',
      joinedAt: Date.now() - 86400000 * 7,
    },
    {
      id: 'stevanus-3',
      name: 'Stevanus Herdi Pamungkas',
      role: 'member',
      isMustAttend: false,
      avatarColor: 'bg-purple-600',
      joinedAt: Date.now() - 86400000 * 6,
    },
    {
      id: 'keisha-4',
      name: 'Keisha Namirea Aqueena',
      role: 'member',
      isMustAttend: false,
      avatarColor: 'bg-amber-600',
      joinedAt: Date.now() - 86400000 * 6,
    },
  ];

  const categories: EventCategory[] = [
    { id: 'cat-rapat', name: 'Rapat', color: '#2563eb' },
    { id: 'cat-evaluasi', name: 'Evaluasi', color: '#7c3aed' },
    { id: 'cat-presentasi', name: 'Presentasi', color: '#059669' },
  ];

  const candidateDates: CandidateDate[] = [
    // Sedang divoting
    {
      id: 'cd-1',
      date: makeLocalDateOffset(2),
      startTime: '14:00',
      endTime: '16:00',
      label: 'Sesi Evaluasi 1',
      description: 'Review progres frontend, backend, dan penyesuaian alur voting tim.',
      categoryId: 'cat-evaluasi',
      status: 'voting',
    },
    {
      id: 'cd-2',
      date: makeLocalDateOffset(3),
      startTime: '19:00',
      endTime: '21:00',
      label: 'Sesi Evaluasi 2',
      description: 'Diskusi lanjutan integrasi data dan penyempurnaan UI mobile.',
      categoryId: 'cat-evaluasi',
      status: 'voting',
    },
    {
      id: 'cd-3',
      date: makeLocalDateOffset(5),
      startTime: '15:30',
      endTime: '17:30',
      label: 'Gladi Bersih Presentasi',
      description: 'Simulasi pitch deck 5 menit + Q&A persiapan demo STACK 2026.',
      categoryId: 'cat-presentasi',
      status: 'voting',
    },
    {
      id: 'cd-4',
      date: makeLocalDateOffset(6),
      startTime: '10:00',
      endTime: '12:00',
      label: 'Rapat Finalisasi Demo',
      description: 'Pengecekan akhir live deployment dan pembagian peran presentasi.',
      categoryId: 'cat-rapat',
      status: 'voting',
    },
    {
      id: 'cd-5',
      date: makeLocalDateOffset(8),
      startTime: '17:00',
      endTime: '19:00',
      label: 'Nongkrong & Ice Breaking',
      description: 'Kumpul santai tim setelah milestone utama selesai.',
      status: 'voting', // tanpa categoryId -> "Lainnya"
    },
    // Arsip: sudah diputuskan (Terlaksana — tanggal < hari ini)
    {
      id: 'cd-past-1',
      date: makeLocalDateOffset(-5),
      startTime: '19:00',
      endTime: '21:00',
      label: 'Kickoff Tim STACK 2026',
      description: 'Pembagian role, pemilihan studi kasus, dan penyusunan arsitektur awal.',
      categoryId: 'cat-rapat',
      status: 'approved',
      approvedNotes: 'Diadakan di Ruang Diskusi Labtek V Lt. 2',
      approvedAt: Date.now() - 86400000 * 6,
    },
    {
      id: 'cd-past-2',
      date: makeLocalDateOffset(-2),
      startTime: '16:00',
      endTime: '18:00',
      label: 'Evaluasi Prototype v1',
      description: 'Uji coba kalender voting dan review masukan dari anggota tim.',
      categoryId: 'cat-evaluasi',
      status: 'approved',
      approvedNotes: 'Online via Google Meet tim',
      approvedAt: Date.now() - 86400000 * 3,
    },
    // Arsip: sudah diputuskan (Terjadwal — tanggal >= hari ini)
    {
      id: 'cd-upcoming-1',
      date: makeLocalDateOffset(10),
      startTime: '13:00',
      endTime: '15:00',
      label: 'Demo Day STACK 2026',
      description: 'Presentasi final aplikasi Janjian di hadapan juri GDG ITB.',
      categoryId: 'cat-presentasi',
      status: 'approved',
      approvedNotes: 'Aula CC Timur Lt. 2 — Wajib hadir 30 menit sebelumnya.',
      approvedAt: Date.now() - 86400000,
    },
  ];

  const votes: Record<string, Vote[]> = {
    'cd-1': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-1', status: 'available', updatedAt: 1 },
      { memberId: 'gwein-2', memberName: 'Gwein Antaresya Al Farabi', dateId: 'cd-1', status: 'available', updatedAt: 1 },
      { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'cd-1', status: 'available', updatedAt: 1 },
    ],
    'cd-2': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-2', status: 'available', updatedAt: 1 },
      { memberId: 'gwein-2', memberName: 'Gwein Antaresya Al Farabi', dateId: 'cd-2', status: 'unavailable', updatedAt: 1 },
      { memberId: 'keisha-4', memberName: 'Keisha Namirea Aqueena', dateId: 'cd-2', status: 'available', updatedAt: 1 },
    ],
    'cd-3': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-3', status: 'available', updatedAt: 1 },
      { memberId: 'gwein-2', memberName: 'Gwein Antaresya Al Farabi', dateId: 'cd-3', status: 'available', updatedAt: 1 },
      { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'cd-3', status: 'available', updatedAt: 1 },
      { memberId: 'keisha-4', memberName: 'Keisha Namirea Aqueena', dateId: 'cd-3', status: 'available', updatedAt: 1 },
    ],
    'cd-4': [
      { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'cd-4', status: 'available', updatedAt: 1 },
      { memberId: 'keisha-4', memberName: 'Keisha Namirea Aqueena', dateId: 'cd-4', status: 'available', updatedAt: 1 },
    ],
    'cd-5': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-5', status: 'tentative', updatedAt: 1 },
      { memberId: 'keisha-4', memberName: 'Keisha Namirea Aqueena', dateId: 'cd-5', status: 'available', updatedAt: 1 },
    ],
    'cd-past-1': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-past-1', status: 'available', updatedAt: 1 },
      { memberId: 'gwein-2', memberName: 'Gwein Antaresya Al Farabi', dateId: 'cd-past-1', status: 'available', updatedAt: 1 },
      { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'cd-past-1', status: 'available', updatedAt: 1 },
      { memberId: 'keisha-4', memberName: 'Keisha Namirea Aqueena', dateId: 'cd-past-1', status: 'available', updatedAt: 1 },
    ],
    'cd-past-2': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-past-2', status: 'available', updatedAt: 1 },
      { memberId: 'gwein-2', memberName: 'Gwein Antaresya Al Farabi', dateId: 'cd-past-2', status: 'available', updatedAt: 1 },
      { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'cd-past-2', status: 'available', updatedAt: 1 },
    ],
    'cd-upcoming-1': [
      { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'cd-upcoming-1', status: 'available', updatedAt: 1 },
      { memberId: 'gwein-2', memberName: 'Gwein Antaresya Al Farabi', dateId: 'cd-upcoming-1', status: 'available', updatedAt: 1 },
      { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'cd-upcoming-1', status: 'available', updatedAt: 1 },
      { memberId: 'keisha-4', memberName: 'Keisha Namirea Aqueena', dateId: 'cd-upcoming-1', status: 'available', updatedAt: 1 },
    ],
  };

  return {
    id: 'room-stack-itb-2026',
    token: 'STACK-ITB',
    name: 'GDG ITB — STACK 2026 Team Sync',
    description: 'Pencocokan jadwal tim "bian traktir tomoro" untuk rapat, evaluasi berkala, dan gladi bersih presentasi.',
    adminId,
    adminName: 'Fabian Alvaro Muhammad',
    createdAt: Date.now() - 86400000 * 7,
    members,
    categories,
    candidateDates,
    votes,
    criteria: {
      minTurnoutPercentage: 50,
      mustAttendMemberIds: ['fabian-1', 'gwein-2'],
    },
    status: 'VOTING',
  };
}

export function createSeedRooms(): Room[] {
  const room1 = createSeedRoom();

  const room2: Room = {
    id: 'room-bem-kmf-2026',
    token: 'BEM-KMF',
    name: 'Rapat Divisi Acara BEM 2026',
    description: 'Koordinasi rundown dan penanggung jawab per pos acara tahunan.',
    adminId: 'fabian-1',
    adminName: 'Fabian Alvaro Muhammad',
    createdAt: Date.now() - 86400000 * 4,
    members: [
      {
        id: 'fabian-1',
        name: 'Fabian Alvaro Muhammad',
        role: 'admin',
        isMustAttend: true,
        avatarColor: 'bg-blue-600',
        joinedAt: Date.now() - 86400000 * 4,
      },
      {
        id: 'stevanus-3',
        name: 'Stevanus Herdi Pamungkas',
        role: 'member',
        isMustAttend: false,
        avatarColor: 'bg-purple-600',
        joinedAt: Date.now() - 86400000 * 3,
      },
    ],
    categories: [
      { id: 'bem-cat-rapat', name: 'Rapat Divisi', color: '#2563eb' },
      { id: 'bem-cat-koord', name: 'Koordinasi Pos', color: '#d97706' },
    ],
    candidateDates: [
      {
        id: 'bem-1',
        date: makeLocalDateOffset(1),
        startTime: '16:00',
        endTime: '18:00',
        label: 'Sesi Awal',
        description: 'Pembagian jobdesc panitia dan timeline pengajuan proposal.',
        categoryId: 'bem-cat-rapat',
        status: 'voting',
      },
      {
        id: 'bem-2',
        date: makeLocalDateOffset(4),
        startTime: '18:30',
        endTime: '20:30',
        label: 'Rapat Finalisasi',
        description: 'Konfirmasi rundown acara, logistik venue, dan anggaran akhir.',
        categoryId: 'bem-cat-koord',
        status: 'voting',
      },
      {
        id: 'bem-3',
        date: makeLocalDateOffset(-3),
        startTime: '15:00',
        endTime: '17:00',
        label: 'Briefing Awal Panitia',
        description: 'Sosialisasi struktur panitia inti dan target acara tahunan.',
        categoryId: 'bem-cat-rapat',
        status: 'approved',
        approvedNotes: 'Sekretariat BEM Lt. 1',
        approvedAt: Date.now() - 86400000 * 4,
      },
    ],
    votes: {
      'bem-1': [
        { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'bem-1', status: 'available', updatedAt: 1 },
        { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'bem-1', status: 'available', updatedAt: 1 },
      ],
      'bem-3': [
        { memberId: 'fabian-1', memberName: 'Fabian Alvaro Muhammad', dateId: 'bem-3', status: 'available', updatedAt: 1 },
        { memberId: 'stevanus-3', memberName: 'Stevanus Herdi Pamungkas', dateId: 'bem-3', status: 'available', updatedAt: 1 },
      ],
    },
    criteria: {
      minTurnoutPercentage: 50,
      mustAttendMemberIds: ['fabian-1'],
    },
    status: 'VOTING',
  };

  return [room1, room2];
}

class StorageService {
  private rooms: Map<string, Room> = new Map();
  private listeners: Set<() => void> = new Set();
  private activeUser: Member | null = null;
  private isLoaded = false;
  private syncError: string | null = null;
  private hasAttemptedSeed = false;

  constructor() {
    this.initRealtimeSync();
  }

  private initRealtimeSync() {
    const colRef = collection(db, COMMUNITIES_COLLECTION);

    onSnapshot(
      colRef,
      (snapshot) => {
        this.syncError = null;
        this.isLoaded = true;

        if (snapshot.empty && !this.hasAttemptedSeed) {
          this.hasAttemptedSeed = true;
          const seeds = createSeedRooms();
          seeds.forEach((s) => {
            this.rooms.set(s.token.toUpperCase(), s);
            void this.persistRoom(s);
          });
          this.notifyListeners();
          return;
        }

        this.rooms.clear();
        snapshot.forEach((docSnap) => {
          const raw = docSnap.data() as Room;
          if (raw && raw.token) {
            const normalized = normalizeRoom(raw);
            this.rooms.set(normalized.token.toUpperCase(), normalized);
          }
        });

        this.notifyListeners();
      },
      (error) => {
        console.error('Firestore realtime sync error:', error);
        this.isLoaded = true;
        this.syncError = error.message || 'Gagal terhubung ke Cloud Firestore.';
        this.notifyListeners();
      }
    );
  }

  private async persistRoom(room: Room) {
    try {
      const docRef = doc(db, COMMUNITIES_COLLECTION, room.token.toUpperCase());
      await setDoc(docRef, sanitizeForFirestore(room));
    } catch (e) {
      console.error('Failed to persist community to Firestore:', e);
      this.syncError = e instanceof Error ? e.message : 'Gagal menyimpan perubahan ke server.';
      this.notifyListeners();
    }
  }

  private updateRoomImmutable(token: string, updater: (room: Room) => Room): Room | null {
    const key = token.trim().toUpperCase();
    const existing = this.rooms.get(key);
    if (!existing) return null;

    const updated = updater(existing);
    this.rooms.set(key, updated);
    this.notifyListeners();
    void this.persistRoom(updated);
    return updated;
  }

  private notifyListeners() {
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  public getSyncState(): { isLoaded: boolean; syncError: string | null } {
    return { isLoaded: this.isLoaded, syncError: this.syncError };
  }

  public getRoomByToken(token: string): Room | null {
    if (!token) return null;
    return this.rooms.get(token.trim().toUpperCase()) || null;
  }

  public getAllRooms(): Room[] {
    return Array.from(this.rooms.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  public createRoom(params: {
    name: string;
    description: string;
    adminName: string;
    categories?: { name: string; color: string }[];
    candidateDates: {
      date: string;
      timeSlot?: CandidateDate['timeSlot'];
      startTime?: string;
      endTime?: string;
      label?: string;
      description?: string;
      categoryIndex?: number;
    }[];
    criteria: EventCriteria;
  }): Room {
    const adminId = 'admin-' + Math.random().toString(36).substring(2, 9);
    const token = generateRoomToken('JAN');
    const adminMember: Member = {
      id: adminId,
      name: params.adminName,
      role: 'admin',
      isMustAttend: params.criteria.mustAttendMemberIds.includes(adminId),
      avatarColor: 'bg-blue-600',
      joinedAt: Date.now(),
    };

    const categories: EventCategory[] = (params.categories || [])
      .filter((c) => c.name.trim().length > 0)
      .map((c, idx) => ({
        id: `cat-${Date.now()}-${idx}`,
        name: c.name.trim(),
        color: normalizeHexColor(c.color),
      }));

    const candidateDates: CandidateDate[] = params.candidateDates.map((cd, idx) => {
      const catId =
        typeof cd.categoryIndex === 'number' && categories[cd.categoryIndex]
          ? categories[cd.categoryIndex].id
          : undefined;
      return {
        id: `cd-${Date.now()}-${idx}`,
        date: cd.date,
        timeSlot: cd.timeSlot || 'all-day',
        startTime: cd.startTime,
        endTime: cd.endTime,
        label: cd.label,
        description: cd.description,
        categoryId: catId,
        status: 'voting',
      };
    });

    const newRoom: Room = {
      id: 'room-' + Date.now(),
      token,
      name: params.name,
      description: params.description,
      adminId,
      adminName: params.adminName,
      createdAt: Date.now(),
      members: [adminMember],
      categories,
      candidateDates,
      votes: {},
      criteria: params.criteria,
      status: 'VOTING',
    };

    this.rooms.set(token.toUpperCase(), newRoom);
    this.setActiveUser(adminMember);
    this.notifyListeners();
    void this.persistRoom(newRoom);
    return newRoom;
  }

  public joinRoom(token: string, memberName: string): { room: Room; member: Member } | null {
    const existingRoom = this.getRoomByToken(token);
    if (!existingRoom) return null;

    let member = existingRoom.members.find(
      (m) => m.name.toLowerCase() === memberName.trim().toLowerCase()
    );
    let latestRoom = existingRoom;

    if (!member) {
      const colors = ['bg-indigo-600', 'bg-rose-600', 'bg-teal-600', 'bg-amber-600', 'bg-cyan-600', 'bg-violet-600'];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      const newMember: Member = {
        id: 'member-' + Math.random().toString(36).substring(2, 9),
        name: memberName.trim(),
        role: 'member',
        avatarColor: randomColor,
        joinedAt: Date.now(),
      };
      member = newMember;
      latestRoom =
        this.updateRoomImmutable(token, (room) => ({
          ...room,
          members: [...room.members, newMember],
        })) || existingRoom;
    }

    this.setActiveUser(member);
    return { room: latestRoom, member };
  }

  // =========================================================================
  // Category Management (Admin Only)
  // =========================================================================

  public addCategory(token: string, name: string, color: string): EventCategory | null {
    const trimmed = name.trim();
    if (!trimmed) return null;

    const newCategory: EventCategory = {
      id: `cat-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: trimmed,
      color: normalizeHexColor(color),
    };

    const updated = this.updateRoomImmutable(token, (room) => ({
      ...room,
      categories: [...(room.categories || []), newCategory],
    }));

    return updated ? newCategory : null;
  }

  public updateCategory(
    token: string,
    categoryId: string,
    updates: Partial<Omit<EventCategory, 'id'>>
  ): void {
    this.updateRoomImmutable(token, (room) => ({
      ...room,
      categories: (room.categories || []).map((cat) =>
        cat.id === categoryId
          ? {
              ...cat,
              ...(updates.name !== undefined ? { name: updates.name.trim() || cat.name } : {}),
              ...(updates.color !== undefined ? { color: normalizeHexColor(updates.color) } : {}),
            }
          : cat
      ),
    }));
  }

  public deleteCategory(token: string, categoryId: string): void {
    this.updateRoomImmutable(token, (room) => ({
      ...room,
      categories: (room.categories || []).filter((cat) => cat.id !== categoryId),
      // Any voting in this category gracefully falls back to "Lainnya" (categoryId omitted)
      candidateDates: room.candidateDates.map((cd) => {
        if (cd.categoryId !== categoryId) return cd;
        const next: CandidateDate = { ...cd };
        delete next.categoryId;
        return next;
      }),
    }));
  }

  // =========================================================================
  // Voting & Agenda CRUD
  // =========================================================================

  public submitVote(token: string, memberId: string, memberName: string, dateId: string, status: Vote['status']) {
    this.updateRoomImmutable(token, (room) => {
      const target = room.candidateDates.find((cd) => cd.id === dateId);
      if (target && getEffectiveAgendaStatus(target, room) !== 'voting') {
        return room;
      }

      const currentVotes = [...(room.votes[dateId] || [])];
      const existingIdx = currentVotes.findIndex((v) => v.memberId === memberId);

      if (existingIdx >= 0) {
        currentVotes[existingIdx] = {
          ...currentVotes[existingIdx],
          status,
          updatedAt: Date.now(),
        };
      } else {
        currentVotes.push({
          memberId,
          memberName,
          dateId,
          status,
          updatedAt: Date.now(),
        });
      }

      return {
        ...room,
        votes: { ...room.votes, [dateId]: currentVotes },
      };
    });
  }

  public addAgenda(
    token: string,
    agenda: {
      date: string;
      startTime?: string;
      endTime?: string;
      timeSlot?: CandidateDate['timeSlot'];
      label: string;
      description?: string;
      categoryId?: string;
    }
  ): CandidateDate | null {
    const newAgenda: CandidateDate = {
      id: `cd-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      date: agenda.date,
      startTime: agenda.startTime || undefined,
      endTime: agenda.endTime || undefined,
      timeSlot: agenda.timeSlot || 'all-day',
      label: agenda.label.trim() || 'Agenda Baru',
      description: agenda.description?.trim() || '',
      categoryId: agenda.categoryId || undefined,
      status: 'voting',
    };

    const updated = this.updateRoomImmutable(token, (room) => ({
      ...room,
      candidateDates: [...room.candidateDates, newAgenda],
    }));

    return updated ? newAgenda : null;
  }

  public updateAgenda(
    token: string,
    agendaId: string,
    updates: Partial<Omit<CandidateDate, 'id'>>
  ): void {
    this.updateRoomImmutable(token, (room) => ({
      ...room,
      candidateDates: room.candidateDates.map((cd) => {
        if (cd.id !== agendaId) return cd;
        const merged: CandidateDate = { ...cd, ...updates };
        if (updates.categoryId === '') {
          delete merged.categoryId;
        }
        return merged;
      }),
    }));
  }

  public assignAgendaCategory(token: string, agendaId: string, categoryId?: string): void {
    this.updateAgenda(token, agendaId, { categoryId: categoryId || '' });
  }

  public deleteAgenda(token: string, agendaId: string): void {
    this.updateRoomImmutable(token, (room) => {
      const updatedVotes = { ...room.votes };
      delete updatedVotes[agendaId];

      const nextRoom: Room = {
        ...room,
        candidateDates: room.candidateDates.filter((cd) => cd.id !== agendaId),
        votes: updatedVotes,
      };

      if (nextRoom.finalizedDateId === agendaId) {
        nextRoom.status = 'VOTING';
        delete nextRoom.finalizedDateId;
        delete nextRoom.finalizedNotes;
        delete nextRoom.finalizedAt;
      }

      return nextRoom;
    });
  }

  // =========================================================================
  // Criteria & Must-Attend Settings
  // =========================================================================

  public updateRoomCriteria(token: string, criteria: Partial<EventCriteria>) {
    this.updateRoomImmutable(token, (room) => ({
      ...room,
      criteria: { ...room.criteria, ...criteria },
    }));
  }

  public toggleMustAttend(token: string, memberId: string) {
    this.updateRoomImmutable(token, (room) => {
      const currentList = new Set(room.criteria.mustAttendMemberIds || []);
      const members = room.members.map((m) => {
        if (m.id !== memberId) return m;
        const next = !m.isMustAttend;
        if (next) currentList.add(memberId);
        else currentList.delete(memberId);
        return { ...m, isMustAttend: next };
      });

      return {
        ...room,
        members,
        criteria: {
          ...room.criteria,
          mustAttendMemberIds: Array.from(currentList),
        },
      };
    });
  }

  // =========================================================================
  // Event / Voting Lifecycle Actions (Approve, Cancel Voting, Cancel Event, Reschedule)
  // =========================================================================

  /**
   * Approves a specific voting item (moves it from "Sedang divoting" to "Arsip").
   * Keeps room.status at 'VOTING' so the community room can continue hosting multiple votings.
   */
  public finalizeSchedule(token: string, dateId: string, notes?: string) {
    this.updateRoomImmutable(token, (room) => {
      const nextRoom: Room = {
        ...room,
        status: 'VOTING',
        candidateDates: room.candidateDates.map((cd) => {
          if (cd.id !== dateId) return cd;
          const next: CandidateDate = {
            ...cd,
            status: 'approved',
            approvedNotes: notes?.trim() || cd.approvedNotes || '',
            approvedAt: Date.now(),
          };
          delete next.cancelledFrom;
          delete next.cancelReason;
          delete next.cancelledAt;
          return next;
        }),
      };

      delete nextRoom.finalizedDateId;
      delete nextRoom.finalizedNotes;
      delete nextRoom.finalizedAt;
      return nextRoom;
    });
  }

  /**
   * Cancels an ongoing voting that will not take place ("Membatalkan voting yang tidak jadi").
   */
  public cancelVoting(token: string, dateId: string, reason?: string) {
    this.updateRoomImmutable(token, (room) => ({
      ...room,
      candidateDates: room.candidateDates.map((cd) => {
        if (cd.id !== dateId) return cd;
        return {
          ...cd,
          status: 'cancelled',
          cancelledFrom: 'voting',
          cancelReason: reason?.trim() || '',
          cancelledAt: Date.now(),
        };
      }),
    }));
  }

  /**
   * Cancels an already approved event that ends up not taking place ("Membatalkan acara yang sudah divoting tetapi tidak jadi").
   */
  public cancelApprovedEvent(token: string, dateId: string, reason?: string) {
    this.updateRoomImmutable(token, (room) => {
      const nextRoom: Room = {
        ...room,
        status: 'VOTING',
        candidateDates: room.candidateDates.map((cd) => {
          if (cd.id !== dateId) return cd;
          return {
            ...cd,
            status: 'cancelled',
            cancelledFrom: 'approved',
            cancelReason: reason?.trim() || '',
            cancelledAt: Date.now(),
          };
        }),
      };
      if (nextRoom.finalizedDateId === dateId) {
        delete nextRoom.finalizedDateId;
        delete nextRoom.finalizedNotes;
        delete nextRoom.finalizedAt;
      }
      return nextRoom;
    });
  }

  /**
   * Postpones / reschedules an event ("Mengundur acara").
   * Supports keeping it approved on the new date OR moving it back to voting for re-confirmation.
   */
  public rescheduleEvent(
    token: string,
    dateId: string,
    params: {
      newDate: string;
      newStartTime?: string;
      newEndTime?: string;
      reason?: string;
      reopenVoting?: boolean;
      resetVotes?: boolean;
    }
  ) {
    this.updateRoomImmutable(token, (room) => {
      const target = room.candidateDates.find((cd) => cd.id === dateId);
      if (!target) return room;

      const prevStatus = getEffectiveAgendaStatus(target, room);
      const nextStatus = params.reopenVoting
        ? 'voting'
        : prevStatus === 'cancelled'
        ? target.cancelledFrom === 'voting'
          ? 'voting'
          : 'approved'
        : prevStatus;

      const updatedVotes = { ...room.votes };
      if (params.reopenVoting && params.resetVotes) {
        updatedVotes[dateId] = [];
      }

      const nextRoom: Room = {
        ...room,
        status: 'VOTING',
        votes: updatedVotes,
        candidateDates: room.candidateDates.map((cd) => {
          if (cd.id !== dateId) return cd;
          const next: CandidateDate = {
            ...cd,
            date: params.newDate,
            startTime: params.newStartTime || undefined,
            endTime: params.newEndTime || undefined,
            status: nextStatus,
            rescheduledFrom: cd.date,
            rescheduledFromTime: formatTimeRange(cd),
            rescheduleReason: params.reason?.trim() || '',
            rescheduledAt: Date.now(),
            rescheduleCount: (cd.rescheduleCount || 0) + 1,
          };
          delete next.cancelledFrom;
          delete next.cancelReason;
          delete next.cancelledAt;
          return next;
        }),
      };

      if (nextRoom.finalizedDateId === dateId) {
        delete nextRoom.finalizedDateId;
        delete nextRoom.finalizedNotes;
        delete nextRoom.finalizedAt;
      }

      return nextRoom;
    });
  }

  /**
   * Reopens a specific approved or cancelled item back into active voting ("Sedang divoting").
   */
  public reopenVoting(token: string, dateId: string) {
    this.updateRoomImmutable(token, (room) => {
      const nextRoom: Room = {
        ...room,
        status: 'VOTING',
        candidateDates: room.candidateDates.map((cd) => {
          if (cd.id !== dateId) return cd;
          const next: CandidateDate = {
            ...cd,
            status: 'voting',
          };
          delete next.cancelledFrom;
          delete next.cancelReason;
          delete next.cancelledAt;
          return next;
        }),
      };
      if (nextRoom.finalizedDateId === dateId) {
        delete nextRoom.finalizedDateId;
        delete nextRoom.finalizedNotes;
        delete nextRoom.finalizedAt;
      }
      return nextRoom;
    });
  }

  /**
   * Restores a cancelled approved event back to 'approved' status in Arsip.
   */
  public restoreApprovedEvent(token: string, dateId: string) {
    this.updateRoomImmutable(token, (room) => ({
      ...room,
      candidateDates: room.candidateDates.map((cd) => {
        if (cd.id !== dateId) return cd;
        const next: CandidateDate = {
          ...cd,
          status: 'approved',
          approvedAt: cd.approvedAt || Date.now(),
        };
        delete next.cancelledFrom;
        delete next.cancelReason;
        delete next.cancelledAt;
        return next;
      }),
    }));
  }

  /**
   * Legacy helper kept for backwards compatibility.
   */
  public reopenSchedule(token: string, dateId?: string) {
    const room = this.getRoomByToken(token);
    if (!room) return;
    const targetId =
      dateId ||
      room.finalizedDateId ||
      room.candidateDates.find((cd) => getEffectiveAgendaStatus(cd, room) === 'approved')?.id;
    if (targetId) {
      this.reopenVoting(token, targetId);
    }
  }

  public async resetDemoData() {
    try {
      const seeds = createSeedRooms();
      for (const seed of seeds) {
        const existing = this.rooms.get(seed.token.toUpperCase());
        const resetDoc: Room = existing
          ? {
              ...seed,
              id: existing.id,
              token: existing.token,
              adminId: existing.adminId,
              adminName: existing.adminName,
              createdAt: existing.createdAt,
            }
          : seed;
        this.rooms.set(resetDoc.token.toUpperCase(), resetDoc);
        await this.persistRoom(resetDoc);
      }
      this.setActiveUser(seeds[0].members[0]);
      this.notifyListeners();
    } catch (e) {
      console.error('Failed to reset Firestore demo data:', e);
    }
  }

  // Active user session persisted in localStorage (only session identity, agendas stay in Cloud Firestore)
  public getActiveUser(): Member | null {
    if (this.activeUser) return this.activeUser;

    try {
      const savedId = window.localStorage.getItem('janjian_active_user_id');
      if (savedId) {
        for (const r of this.rooms.values()) {
          const found = r.members.find((m) => m.id === savedId);
          if (found) {
            this.activeUser = found;
            return found;
          }
        }
      }
    } catch {
      // Ignore storage access errors
    }

    const seed = this.getRoomByToken('STACK-ITB') || this.getAllRooms()[0];
    return seed?.members[0] || null;
  }

  public setActiveUser(member: Member) {
    this.activeUser = member;
    try {
      window.localStorage.setItem('janjian_active_user_id', member.id);
    } catch {
      // Ignore storage access errors
    }
    this.notifyListeners();
  }
}

export const storageService = new StorageService();
