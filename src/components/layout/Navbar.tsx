import React, { useState, useRef, useEffect } from 'react';
import {
  Calendar,
  Plus,
  KeyRound,
  Check,
  Copy,
  Menu,
  X,
  RotateCcw,
  CheckCircle2,
  Building2,
  Shield,
  ShieldCheck,
  Users,
  Layers,
} from 'lucide-react';
import type { Room, Member } from '../../types';
import { getEffectiveAgendaStatus } from '../../lib/rankingEngine';

export type NavTab = 'calendar' | 'admin' | 'members';

interface NavbarProps {
  activeToken: string;
  room: Room | null;
  allRooms: Room[];
  activeUser: Member | null;
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onSelectRoom: (token: string) => void;
  onSelectUser: (member: Member) => void;
  onOpenCreateModal: () => void;
  onOpenJoinModal: () => void;
  onResetDemo: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeToken,
  room,
  allRooms,
  activeUser,
  currentTab,
  onSelectTab,
  onSelectRoom,
  onSelectUser,
  onOpenCreateModal,
  onOpenJoinModal,
  onResetDemo,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [communitiesOpen, setCommunitiesOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const communitiesRef = useRef<HTMLDivElement>(null);

  const isAllMode = activeToken === 'ALL';
  const activeVotingCount = React.useMemo(() => {
    if (!room) return 0;
    return room.candidateDates.filter((cd) => getEffectiveAgendaStatus(cd, room) === 'voting')
      .length;
  }, [room]);

  const switchableMembers = React.useMemo(() => {
    if (room) return room.members;
    const map = new Map<string, Member>();
    allRooms.forEach((r) => r.members.forEach((m) => map.set(m.id, m)));
    return Array.from(map.values());
  }, [room, allRooms]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (communitiesRef.current && !communitiesRef.current.contains(e.target as Node)) {
        setCommunitiesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleCopyShareLink = () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?token=${room.token}`;
    navigator.clipboard.writeText(
      `Ayo tentukan jadwal "${room.name}" di Janjian!\nToken Community: ${room.token}\nTautan: ${url}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#e9f3ff]/90 backdrop-blur-md">
      <div className="w-full px-4 sm:px-7 h-[72px] flex items-center justify-between gap-4">
        {/* Left: Bold "Janjian" (Figma 33:4) */}
        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className="font-extrabold text-[28px] tracking-[-1.1px] leading-none text-[#0f172a] hover:text-blue-600 transition select-none shrink-0"
        >
          Janjian
        </button>

        {/* Center: Rounded-full Segmented Pill Nav (Figma 33:5) */}
        <nav className="hidden md:flex items-center gap-[6px] bg-[#94a3b8]/20 p-[6px] rounded-full">
          <button
            type="button"
            onClick={() => onSelectTab('calendar')}
            className={`px-[18px] py-[7px] rounded-full text-[14px] font-semibold transition ${
              currentTab === 'calendar'
                ? 'bg-white text-[#0f172a] shadow-[0_1px_3px_0_rgba(15,23,41,0.06)]'
                : 'text-[#475569] hover:text-[#0f172a]'
            }`}
          >
            Home
          </button>

          {/* Communities Dropdown inside Center Pill */}
          <div className="relative" ref={communitiesRef}>
            <button
              type="button"
              onClick={() => {
                setCommunitiesOpen(!communitiesOpen);
                setProfileOpen(false);
              }}
              className={`px-[18px] py-[7px] rounded-full text-[14px] font-semibold transition ${
                communitiesOpen
                  ? 'bg-white text-[#0f172a] shadow-[0_1px_3px_0_rgba(15,23,41,0.06)]'
                  : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              Communities
            </button>

            {communitiesOpen && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2.5 w-72 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl p-2 z-50 animate-in fade-in slide-in-from-top-1">
                <div className="px-2.5 py-1.5 border-b border-slate-100 mb-1 flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    Communities Anda ({allRooms.length})
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectRoom('ALL');
                    setCommunitiesOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition mb-1 ${
                    isAllMode
                      ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 pr-2">
                    <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold">All Communities</p>
                      <p className="text-[10px] text-slate-400">Lihat semua agenda gabungan</p>
                    </div>
                  </div>
                  {isAllMode && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                </button>

                <div className="border-t border-slate-100 my-1" />

                <div className="space-y-1 max-h-56 overflow-y-auto">
                  {allRooms.map((r) => {
                    const isCurrent =
                      !isAllMode && room?.token.toUpperCase() === r.token.toUpperCase();
                    return (
                      <button
                        key={r.token}
                        type="button"
                        onClick={() => {
                          onSelectRoom(r.token);
                          setCommunitiesOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between transition ${
                          isCurrent
                            ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{r.name}</p>
                            <p className="text-[10px] font-mono text-slate-400">{r.token}</p>
                          </div>
                        </div>
                        {isCurrent && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="border-t border-slate-100 mt-2 pt-1.5 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCommunitiesOpen(false);
                      onOpenCreateModal();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-blue-600 hover:bg-blue-50 flex items-center gap-2 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Buat Community Baru</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCommunitiesOpen(false);
                      onOpenJoinModal();
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                    <span>Gabung Community (Token)</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {!isAllMode && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              className={`px-[16px] py-[7px] rounded-full text-[14px] font-semibold transition flex items-center gap-1.5 ${
                currentTab === 'admin'
                  ? 'bg-white text-[#0f172a] shadow-[0_1px_3px_0_rgba(15,23,41,0.06)]'
                  : 'text-[#475569] hover:text-[#0f172a]'
              }`}
            >
              <span>Admin</span>
              {activeVotingCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-600 text-white">
                  {activeVotingCount}
                </span>
              )}
            </button>
          )}
        </nav>

        {/* Right: White Profile Pill (Figma 33:10) + Mobile Hamburger */}
        <div className="flex items-center gap-2 shrink-0">
          {activeUser && (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(!profileOpen);
                  setCommunitiesOpen(false);
                }}
                className="bg-white border border-[#e2e8f0] hover:border-slate-300 rounded-full pl-[14px] pr-[6px] py-[4px] flex items-center gap-[12px] shadow-[0_1px_3px_0_rgba(15,23,41,0.04)] transition"
              >
                <span className="text-[14px] font-semibold text-[#0f172a] hidden sm:inline">
                  {activeUser.name.split(' ')[0]}
                </span>
                <div
                  className={`w-[38px] h-[38px] rounded-full ${
                    activeUser.avatarColor || 'bg-[#2563eb]'
                  } text-white text-[14px] flex items-center justify-center font-bold shrink-0`}
                >
                  {activeUser.name.charAt(0)}
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-[#e2e8f0] rounded-2xl shadow-xl p-2 z-50 animate-in fade-in slide-in-from-top-1">
                  <div className="px-2.5 py-2 border-b border-slate-100 mb-1.5">
                    <p className="text-xs font-bold text-[#0f172a] truncate">{activeUser.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {activeUser.role === 'admin' ? 'Host Admin Community' : 'Anggota Community'}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Ganti Akun
                    </p>
                    {switchableMembers.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => {
                          onSelectUser(member);
                          setProfileOpen(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-xl text-xs flex items-center justify-between transition ${
                          activeUser.id === member.id
                            ? 'bg-[#e9f3ff] text-blue-700 font-bold'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <div
                            className={`w-5 h-5 rounded-full ${
                              member.avatarColor || 'bg-slate-400'
                            } text-white text-[10px] flex items-center justify-center font-bold`}
                          >
                            {member.name.charAt(0)}
                          </div>
                          <span className="truncate">{member.name}</span>
                        </div>
                        {member.role === 'admin' && (
                          <Shield className="w-3 h-3 text-amber-500 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="border-t border-slate-100 mt-2 pt-1.5 space-y-1">
                    {!isAllMode && room && (
                      <button
                        type="button"
                        onClick={handleCopyShareLink}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>{copied ? 'Tautan Tersalin!' : 'Salin Tautan Community'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onResetDemo();
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Data Demo</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mobile Hamburger */}
          <div className="md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2.5 rounded-full bg-white border border-[#e2e8f0] text-slate-700 hover:bg-slate-50 transition"
              aria-label="Menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Hamburger Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-3 animate-in fade-in slide-in-from-top-1 shadow-lg">
          <div className="space-y-1">
            <p className="px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Navigasi
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectTab('calendar');
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left py-2 px-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                currentTab === 'calendar' ? 'bg-[#e9f3ff] text-blue-700' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>Home / Kalender</span>
            </button>

            {!isAllMode && (
              <button
                type="button"
                onClick={() => {
                  onSelectTab('admin');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left py-2 px-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  currentTab === 'admin' ? 'bg-[#e9f3ff] text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Persetujuan Admin</span>
                {activeVotingCount > 0 && (
                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded-full bg-blue-600 text-white">
                    {activeVotingCount}
                  </span>
                )}
              </button>
            )}

            {!isAllMode && room && (
              <button
                type="button"
                onClick={() => {
                  onSelectTab('members');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left py-2 px-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  currentTab === 'members' ? 'bg-[#e9f3ff] text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>Anggota ({room.members.length})</span>
              </button>
            )}
          </div>

          <div className="border-t border-slate-100 pt-2 space-y-1">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenCreateModal();
              }}
              className="w-full text-left py-2 px-3 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-xl flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Community Baru</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenJoinModal();
              }}
              className="w-full text-left py-2 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 rounded-xl flex items-center gap-2"
            >
              <KeyRound className="w-4 h-4 text-slate-400" />
              <span>Gabung Community (Token)</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
