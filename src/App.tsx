import { useState, useEffect, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { Users, Copy, KeyRound, Vote as VoteIcon, Archive } from 'lucide-react';
import type { Room, Member, CalendarTabMode } from './types';
import { storageService } from './services/storageService';
import {
  getEffectiveAgendaStatus,
  getArchiveLifecycle,
  getLocalDateString,
} from './lib/rankingEngine';
import { Navbar, type NavTab } from './components/layout/Navbar';
import { SharedCalendarView } from './components/calendar/SharedCalendarView';
import { AdminApprovalPanel } from './components/dashboard/AdminApprovalPanel';
import { CreateRoomModal } from './components/room/CreateRoomModal';
import { JoinRoomModal } from './components/room/JoinRoomModal';

export function App() {
  const [activeToken, setActiveToken] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('token');
    return urlToken ? urlToken.trim().toUpperCase() : 'STACK-ITB';
  });
  const [room, setRoom] = useState<Room | null>(null);
  const [allRooms, setAllRooms] = useState<Room[]>([]);
  const [activeUser, setActiveUser] = useState<Member | null>(null);
  const [currentTab, setCurrentTab] = useState<NavTab>('calendar');
  const [calendarMode, setCalendarMode] = useState<CalendarTabMode>('voting');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [syncState, setSyncState] = useState<{ isLoaded: boolean; syncError: string | null }>(() =>
    storageService.getSyncState()
  );

  const isAllMode = activeToken === 'ALL';

  const refreshState = () => {
    setSyncState(storageService.getSyncState());
    const roomsList = storageService.getAllRooms();
    setAllRooms(roomsList);

    const currentRoom = activeToken === 'ALL' ? null : storageService.getRoomByToken(activeToken);
    setRoom(currentRoom);

    const currentUser = storageService.getActiveUser();
    if (currentRoom && currentUser) {
      const match = currentRoom.members.find((m) => m.id === currentUser.id);
      setActiveUser(match || currentRoom.members[0] || null);
    } else if (currentRoom) {
      setActiveUser(currentRoom.members[0] || null);
    } else if (currentUser) {
      setActiveUser(currentUser);
    } else if (roomsList.length > 0) {
      setActiveUser(roomsList[0].members[0] || null);
    }
  };

  useEffect(() => {
    refreshState();
    const unsubscribe = storageService.subscribe(() => {
      refreshState();
    });
    return () => unsubscribe();
  }, [activeToken]);

  // Tab counts for the two room calendar tabs ("Sedang divoting" vs "Arsip")
  const tabSummary = useMemo(() => {
    const targetRooms = isAllMode ? allRooms : room ? [room] : [];
    const todayStr = getLocalDateString();
    let voting = 0;
    let terjadwal = 0;
    let terlaksana = 0;
    let cancelled = 0;

    targetRooms.forEach((r) => {
      r.candidateDates.forEach((cd) => {
        const status = getEffectiveAgendaStatus(cd, r);
        if (status === 'voting') {
          voting++;
        } else if (status === 'cancelled') {
          cancelled++;
        } else {
          const lifecycle = getArchiveLifecycle(cd.date, todayStr);
          if (lifecycle === 'terlaksana') terlaksana++;
          else terjadwal++;
        }
      });
    });

    return {
      voting,
      archiveTotal: terjadwal + terlaksana + cancelled,
      terjadwal,
      terlaksana,
      cancelled,
    };
  }, [isAllMode, room, allRooms]);

  const handleSelectUser = (member: Member) => {
    storageService.setActiveUser(member);
    setActiveUser(member);
  };

  const handleFinalize = (dateId: string, notes: string) => {
    if (!room) return;
    storageService.finalizeSchedule(room.token, dateId, notes);
    confetti({
      particleCount: 85,
      spread: 70,
      origin: { y: 0.6 },
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans pb-12">
      {/* Top Navbar with integrated Tabs & Mobile Hamburger */}
      <Navbar
        activeToken={activeToken}
        room={room}
        allRooms={allRooms}
        activeUser={activeUser}
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        onSelectRoom={(token) => {
          setActiveToken(token);
          setCurrentTab('calendar');
          setCalendarMode('voting');
        }}
        onSelectUser={handleSelectUser}
        onOpenCreateModal={() => setIsCreateOpen(true)}
        onOpenJoinModal={() => setIsJoinOpen(true)}
        onResetDemo={() => {
          void storageService.resetDemoData();
          setActiveToken('STACK-ITB');
          setCurrentTab('calendar');
          setCalendarMode('voting');
          refreshState();
        }}
      />

      {/* Main Container - Dynamic Full Width */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        {syncState.syncError && (
          <div className="w-full p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
            <span>
              <strong>Sync Error:</strong> {syncState.syncError}
            </span>
          </div>
        )}

        {!syncState.isLoaded ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3 text-slate-500">
            <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-medium">Menghubungkan ke Cloud Firestore...</p>
          </div>
        ) : isAllMode || room ? (
          <>
            {currentTab === 'calendar' && (
              <div className="space-y-4">
                {/* Room Header + Two Calendar Tabs ("Sedang divoting" & "Arsip") */}
                <div className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-xs px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                      {isAllMode ? 'Semua Community' : room?.name}
                    </h1>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {calendarMode === 'archive'
                        ? `Arsip: ${tabSummary.terjadwal} terjadwal • ${tabSummary.terlaksana} terlaksana${
                            tabSummary.cancelled > 0 ? ` • ${tabSummary.cancelled} dibatalkan` : ''
                          }`
                        : isAllMode
                        ? `Menampilkan agenda dari ${allRooms.length} community`
                        : room?.description || 'Kelola jadwal voting dan arsip acara komunitas'}
                    </p>
                  </div>

                  {/* Two Tabs: "Sedang divoting" and "Arsip" */}
                  <div
                    role="tablist"
                    aria-label="Filter kalender room"
                    className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200/80 self-start sm:self-center shrink-0"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={calendarMode === 'voting'}
                      onClick={() => setCalendarMode('voting')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition ${
                        calendarMode === 'voting'
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <VoteIcon className="w-3.5 h-3.5" />
                      <span>Sedang divoting</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                          calendarMode === 'voting'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {tabSummary.voting}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={calendarMode === 'archive'}
                      onClick={() => setCalendarMode('archive')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition ${
                        calendarMode === 'archive'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Arsip</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                          calendarMode === 'archive'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {tabSummary.archiveTotal}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Single Reusable Calendar Component driven by calendarMode prop */}
                <SharedCalendarView
                  isAllMode={isAllMode}
                  room={room}
                  allRooms={allRooms}
                  activeUser={activeUser}
                  calendarMode={calendarMode}
                  onChangeCalendarMode={setCalendarMode}
                />
              </div>
            )}

            {!isAllMode && room && currentTab === 'admin' && (
              <AdminApprovalPanel
                room={room}
                activeUser={activeUser}
                onFinalize={handleFinalize}
              />
            )}

            {!isAllMode && room && currentTab === 'members' && (
              <div className="w-full bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <span>Daftar Anggota Community</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gunakan token <strong>{room.token}</strong> untuk mengundang anggota lain ke
                    community ini.
                  </p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                        Token Community
                      </p>
                      <p className="font-mono text-base font-extrabold text-slate-900">
                        {room.token}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(room.token);
                      alert(`Token ${room.token} berhasil disalin!`);
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Token</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {room.members.map((member) => (
                    <div
                      key={member.id}
                      className="p-3 bg-slate-50/60 border border-slate-200/80 rounded-xl flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <div
                          className={`w-7 h-7 rounded-full ${
                            member.avatarColor || 'bg-slate-400'
                          } text-white text-[11px] flex items-center justify-center font-bold shrink-0`}
                        >
                          {member.name.charAt(0)}
                        </div>
                        <div className="truncate">
                          <p className="text-xs font-bold text-slate-900 truncate">{member.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {member.role === 'admin' ? 'Host Admin' : 'Anggota'}
                          </p>
                        </div>
                      </div>

                      {member.isMustAttend && (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200 shrink-0">
                          ★ Wajib
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="text-center py-16 space-y-4">
            <h2 className="text-xl font-bold text-slate-800">Community Tidak Ditemukan</h2>
            <button
              type="button"
              onClick={() => {
                void storageService.resetDemoData();
                setActiveToken('STACK-ITB');
                refreshState();
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold"
            >
              Buka Community Default (STACK-ITB)
            </button>
          </div>
        )}
      </main>

      {/* Modals */}
      <CreateRoomModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(token) => {
          setActiveToken(token);
          setCurrentTab('calendar');
          setCalendarMode('voting');
        }}
      />

      <JoinRoomModal
        isOpen={isJoinOpen}
        onClose={() => setIsJoinOpen(false)}
        onJoined={(token) => {
          setActiveToken(token);
          setCurrentTab('calendar');
          setCalendarMode('voting');
        }}
      />
    </div>
  );
}

export default App;
