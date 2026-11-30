import React, { useState, useRef, useEffect } from 'react';
import { Check, Copy, Shield } from 'lucide-react';
import type { Room, Member } from '../../types';

export type NavTab = 'calendar' | 'admin' | 'members';

interface NavbarProps {
  activeToken: string;
  room: Room | null;
  allRooms: Room[];
  activeUser: Member | null;
  onSelectTab: (tab: NavTab) => void;
  onSelectUser: (member: Member) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeToken,
  room,
  allRooms,
  activeUser,
  onSelectTab,
  onSelectUser,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);

  const isAllMode = activeToken === 'ALL';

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
      <div className="w-full px-4 sm:px-7 h-[68px] flex items-center justify-between gap-4">
        {/* Left: Bold "Janjian" */}
        <button
          type="button"
          onClick={() => onSelectTab('calendar')}
          className="font-extrabold text-[28px] tracking-[-1.1px] leading-none text-[#0f172a] hover:text-blue-600 transition select-none shrink-0"
        >
          Janjian
        </button>

        {/* Right: White Profile Pill */}
        <div className="flex items-center gap-2 shrink-0">
          {activeUser && (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen(!profileOpen)}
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

                  {!isAllMode && room && (
                    <div className="border-t border-slate-100 mt-2 pt-1.5 space-y-1">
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
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
