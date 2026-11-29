import { describe, it, expect } from 'vitest';
import {
  rankCandidateDates,
  generateRoomToken,
  formatDateDisplay,
  getEffectiveAgendaStatus,
  getArchiveLifecycle,
  getLocalDateString,
  isRoomAdmin,
} from '../rankingEngine';
import { resolveCategory, UNCATEGORIZED_ID, UNCATEGORIZED_LABEL } from '../categoryColors';
import type { Room, Member } from '../../types';

describe('rankingEngine', () => {
  const mockMembers: Member[] = [
    { id: 'm1', name: 'Fabian (Leader)', role: 'admin', isMustAttend: true, joinedAt: Date.now() },
    { id: 'm2', name: 'Gwein (Core)', role: 'member', isMustAttend: true, joinedAt: Date.now() },
    { id: 'm3', name: 'Stevanus', role: 'member', joinedAt: Date.now() },
    { id: 'm4', name: 'Keisha', role: 'member', joinedAt: Date.now() },
  ];

  it('generates properly formatted room tokens', () => {
    const token = generateRoomToken('STACK');
    expect(token).toMatch(/^STACK-[2-9A-Z]{4}$/);
    const defaultToken = generateRoomToken();
    expect(defaultToken).toMatch(/^JAN-[2-9A-Z]{4}$/);
  });

  it('formats dates nicely into readable Indonesian display strings', () => {
    const display = formatDateDisplay('2026-11-28', 'morning');
    expect(display).toContain('2026');
    expect(display).toContain('Pagi');
  });

  it('ranks dates with higher raw percentage when no must-attend criteria are set', () => {
    const room: Room = {
      id: 'r1',
      token: 'JAN-1234',
      name: 'Meeting Test',
      description: 'Test Room',
      adminId: 'm1',
      adminName: 'Fabian',
      createdAt: Date.now(),
      members: mockMembers,
      candidateDates: [
        { id: 'd1', date: '2026-11-28' },
        { id: 'd2', date: '2026-11-29' },
      ],
      votes: {
        d1: [{ memberId: 'm1', memberName: 'Fabian', dateId: 'd1', status: 'available', updatedAt: 1 }],
        d2: [
          { memberId: 'm1', memberName: 'Fabian', dateId: 'd2', status: 'available', updatedAt: 1 },
          { memberId: 'm2', memberName: 'Gwein', dateId: 'd2', status: 'available', updatedAt: 1 },
          { memberId: 'm3', memberName: 'Stevanus', dateId: 'd2', status: 'available', updatedAt: 1 },
        ],
      },
      criteria: {
        minTurnoutPercentage: 50,
        mustAttendMemberIds: [],
      },
      status: 'VOTING',
    };

    const ranked = rankCandidateDates(room);
    expect(ranked[0].dateId).toBe('d2');
    expect(ranked[0].availabilityPercentage).toBe(75);
    expect(ranked[0].meetsMinTurnout).toBe(true);
    expect(ranked[0].isRecommended).toBe(true);
    expect(ranked[1].dateId).toBe('d1');
    expect(ranked[1].availabilityPercentage).toBe(25);
    expect(ranked[1].meetsMinTurnout).toBe(false);
  });

  it('prioritizes must-attend satisfaction over higher total attendee count', () => {
    const room: Room = {
      id: 'r2',
      token: 'JAN-5678',
      name: 'Community Sync',
      description: 'VIP test',
      adminId: 'm1',
      adminName: 'Fabian',
      createdAt: Date.now(),
      members: mockMembers,
      candidateDates: [
        { id: 'd1', date: '2026-12-01' },
        { id: 'd2', date: '2026-12-02' },
      ],
      votes: {
        d1: [
          { memberId: 'm2', memberName: 'Gwein', dateId: 'd1', status: 'available', updatedAt: 1 },
          { memberId: 'm3', memberName: 'Stevanus', dateId: 'd1', status: 'available', updatedAt: 1 },
          { memberId: 'm4', memberName: 'Keisha', dateId: 'd1', status: 'available', updatedAt: 1 },
          { memberId: 'm1', memberName: 'Fabian', dateId: 'd1', status: 'unavailable', updatedAt: 1 },
        ],
        d2: [
          { memberId: 'm1', memberName: 'Fabian', dateId: 'd2', status: 'available', updatedAt: 1 },
          { memberId: 'm2', memberName: 'Gwein', dateId: 'd2', status: 'available', updatedAt: 1 },
        ],
      },
      criteria: {
        minTurnoutPercentage: 50,
        mustAttendMemberIds: ['m1', 'm2'],
      },
      status: 'VOTING',
    };

    const ranked = rankCandidateDates(room);
    expect(ranked[0].dateId).toBe('d2');
    expect(ranked[0].mustAttendSatisfied).toBe(true);
    expect(ranked[1].dateId).toBe('d1');
    expect(ranked[1].mustAttendSatisfied).toBe(false);
    expect(ranked[1].missingMustAttendMembers[0].id).toBe('m1');
  });

  it('optimizes for target turnout percentage when specified by host', () => {
    const room: Room = {
      id: 'r3',
      token: 'JAN-TARGET',
      name: 'Intimate Workshop',
      description: 'Capacity limited to 30%',
      adminId: 'm1',
      adminName: 'Fabian',
      createdAt: Date.now(),
      members: mockMembers,
      candidateDates: [
        { id: 'd1', date: '2026-12-10' },
        { id: 'd2', date: '2026-12-11' },
      ],
      votes: {
        d1: [
          { memberId: 'm1', memberName: 'Fabian', dateId: 'd1', status: 'available', updatedAt: 1 },
          { memberId: 'm2', memberName: 'Gwein', dateId: 'd1', status: 'available', updatedAt: 1 },
          { memberId: 'm3', memberName: 'Stevanus', dateId: 'd1', status: 'available', updatedAt: 1 },
        ],
        d2: [
          { memberId: 'm1', memberName: 'Fabian', dateId: 'd2', status: 'available', updatedAt: 1 },
        ],
      },
      criteria: {
        minTurnoutPercentage: 20,
        targetTurnoutPercentage: 30,
        mustAttendMemberIds: ['m1'],
      },
      status: 'VOTING',
    };

    const ranked = rankCandidateDates(room);
    expect(ranked[0].dateId).toBe('d2');
    expect(ranked[0].targetVariance).toBe(5);
  });

  it('handles empty votes gracefully', () => {
    const room: Room = {
      id: 'r4',
      token: 'JAN-EMPTY',
      name: 'Empty Room',
      description: 'No votes yet',
      adminId: 'm1',
      adminName: 'Fabian',
      createdAt: Date.now(),
      members: mockMembers,
      candidateDates: [{ id: 'd1', date: '2026-12-15' }],
      votes: {},
      criteria: {
        minTurnoutPercentage: 50,
        mustAttendMemberIds: ['m1'],
      },
      status: 'VOTING',
    };

    const ranked = rankCandidateDates(room);
    expect(ranked.length).toBe(1);
    expect(ranked[0].availableCount).toBe(0);
    expect(ranked[0].availabilityPercentage).toBe(0);
    expect(ranked[0].mustAttendSatisfied).toBe(false);
    expect(ranked[0].isRecommended).toBe(false);
  });

  it('derives terjadwal vs terlaksana strictly from date comparison without extra status fields', () => {
    expect(getArchiveLifecycle('2026-11-28', '2026-11-29')).toBe('terlaksana');
    expect(getArchiveLifecycle('2026-11-29', '2026-11-29')).toBe('terjadwal');
    expect(getArchiveLifecycle('2026-12-05', '2026-11-29')).toBe('terjadwal');
  });

  it('formats local dates without UTC drift', () => {
    const localDate = new Date(2026, 10, 5, 0, 30, 0); // Nov 5, 2026 00:30 local time
    expect(getLocalDateString(localDate)).toBe('2026-11-05');
  });

  it('resolves effective agenda status with backwards compatibility for legacy finalized rooms', () => {
    const legacyRoom = { status: 'FINALIZED' as const, finalizedDateId: 'd2' };
    expect(getEffectiveAgendaStatus({ id: 'd1', date: '2026-12-01' }, legacyRoom)).toBe('voting');
    expect(getEffectiveAgendaStatus({ id: 'd2', date: '2026-12-02' }, legacyRoom)).toBe('approved');
    expect(
      getEffectiveAgendaStatus({ id: 'd3', date: '2026-12-03', status: 'cancelled' }, legacyRoom)
    ).toBe('cancelled');
  });

  it('ranks only active voting items by default and supports category filtering including Lainnya', () => {
    const room: Room = {
      id: 'r5',
      token: 'JAN-CAT',
      name: 'Community With Categories',
      description: 'Category & status filter test',
      adminId: 'm1',
      adminName: 'Fabian',
      createdAt: Date.now(),
      members: mockMembers,
      categories: [
        { id: 'cat-rapat', name: 'Rapat', color: '#2563eb' },
        { id: 'cat-eval', name: 'Evaluasi', color: '#7c3aed' },
      ],
      candidateDates: [
        { id: 'd1', date: '2026-12-01', categoryId: 'cat-rapat', status: 'voting' },
        { id: 'd2', date: '2026-12-02', categoryId: 'cat-eval', status: 'voting' },
        { id: 'd3', date: '2026-12-03', status: 'voting' }, // Lainnya
        { id: 'd4', date: '2026-12-04', categoryId: 'cat-rapat', status: 'approved' },
        { id: 'd5', date: '2026-12-05', categoryId: 'cat-eval', status: 'cancelled' },
      ],
      votes: {},
      criteria: {
        minTurnoutPercentage: 50,
        mustAttendMemberIds: [],
      },
      status: 'VOTING',
    };

    // Default excludes approved and cancelled
    const allVoting = rankCandidateDates(room);
    expect(allVoting.map((r) => r.dateId).sort()).toEqual(['d1', 'd2', 'd3']);

    // Filter by specific category
    const rapatOnly = rankCandidateDates(room, { categoryId: 'cat-rapat' });
    expect(rapatOnly.map((r) => r.dateId)).toEqual(['d1']);

    // Filter by "Lainnya" (uncategorized)
    const lainnyaOnly = rankCandidateDates(room, { categoryId: UNCATEGORIZED_ID });
    expect(lainnyaOnly.map((r) => r.dateId)).toEqual(['d3']);

    // Resolve category fallback
    const resolved = resolveCategory(room.categories, undefined);
    expect(resolved.name).toBe(UNCATEGORIZED_LABEL);
    expect(resolved.isUncategorized).toBe(true);

    // Admin check
    expect(isRoomAdmin(mockMembers[0], room)).toBe(true);
    expect(isRoomAdmin(mockMembers[2], room)).toBe(false);
  });
});
