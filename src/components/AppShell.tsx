import React, { useState } from 'react';
import {
  AlertCircle,
  BrainCircuit,
  Home,
  Menu,
  PhoneCall,
  RotateCcw,
  Shield,
  Tent,
  Users,
  X,
} from 'lucide-react';
import { useCommand } from '../context/CommandContext';
import type { DistrictScope, NavSection } from '../types/command';

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Home', icon: Home },
  { id: 'sos', label: 'Report Emergency', icon: AlertCircle },
  { id: 'ai-risk', label: 'Risk Analysis', icon: BrainCircuit },
  { id: 'teams', label: 'Rescue Teams', icon: Users },
  { id: 'camps', label: 'Relief Centers', icon: Tent },
];

const VIEW_TITLES: Record<NavSection, { subtitle: string; title: string }> = {
  overview: { subtitle: 'Kerala Command · Idukki & Wayanad', title: 'Home' },
  sos: { subtitle: 'Send or manage urgent help requests in Kerala', title: 'Report Emergency' },
  'ai-risk': { subtitle: 'Landslide & flood risk analysis for Idukki & Wayanad', title: 'Risk Analysis' },
  teams: { subtitle: 'Send rescue teams across Idukki & Wayanad', title: 'Rescue Teams' },
  camps: { subtitle: 'Track open beds, water, food & medical aid', title: 'Relief Centers' },
  map: { subtitle: 'OpenStreetMap live view · Idukki & Wayanad, Kerala', title: 'Emergency Map' },
  analytics: { subtitle: 'Kerala incident history, trends & CSV export', title: 'History & Reports' },
};

const DISTRICT_OPTIONS: Array<{ value: DistrictScope; label: string }> = [
  { value: 'All', label: 'All (Kerala)' },
  { value: 'Idukki', label: 'Idukki' },
  { value: 'Wayanad', label: 'Wayanad' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activeSection,
    setActiveSection,
    selectedDistrict,
    setSelectedDistrict,
    sosReports,
    resetDemoState,
    toastMessage,
  } = useCommand();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const scopedSos =
    selectedDistrict === 'All'
      ? sosReports
      : sosReports.filter((s) => s.district === selectedDistrict);
  const openSosCount = scopedSos.filter(
    (s) => s.status === 'Unassigned' || s.status === 'Verified'
  ).length;
  const headerMeta = VIEW_TITLES[activeSection];

  const handleSelectNav = (id: NavSection) => {
    setActiveSection(id);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#060D1A] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar — 5 Simple Main Options */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[256px] lg:shrink-0 bg-[#091224] border-r border-slate-800/80 sticky top-0 h-screen">
        <div className="h-18 px-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap block leading-tight">
              RESQ AI
            </span>
            <span className="text-[11px] text-blue-400 font-medium block truncate">
              Kerala · Idukki &amp; Wayanad
            </span>
          </div>
        </div>

        <nav aria-label="Main Navigation" className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-blue-500 ${
                  isActive
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'sos' && openSosCount > 0 && (
                  <span className="text-xs font-mono font-semibold tabular-nums text-red-400 shrink-0">
                    {openSosCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <button
            type="button"
            onClick={() => handleSelectNav('sos')}
            className="w-full min-h-[46px] flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-red-400"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Emergency SOS</span>
          </button>

          <button
            type="button"
            onClick={() => void resetDemoState()}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-300 bg-[#0F1B33] hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Reset Sample Data</span>
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Navigation */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#091224] border-r border-slate-800 h-full flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center">
                  <Shield className="w-4 h-4 text-white" aria-hidden="true" />
                </div>
                <div>
                  <span className="font-display text-base font-bold text-white whitespace-nowrap block leading-tight">
                    RESQ AI
                  </span>
                  <span className="text-[11px] text-blue-400 block">Idukki &amp; Wayanad, Kerala</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-2.5 text-slate-300 hover:text-white rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile Navigation" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectNav(item.id)}
                    className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                        : 'text-slate-200 hover:bg-slate-800/60 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'sos' && openSosCount > 0 && (
                      <span className="text-xs font-mono font-semibold tabular-nums text-red-400">
                        {openSosCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-2.5">
              <button
                type="button"
                onClick={() => handleSelectNav('sos')}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-500 text-white"
              >
                <PhoneCall className="w-4 h-4" aria-hidden="true" />
                <span>Emergency SOS</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void resetDemoState();
                  setMobileNavOpen(false);
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-300 bg-[#0F1B33] border border-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Sample Data</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-16 lg:min-h-18 py-2 px-4 sm:px-6 lg:px-8 border-b border-slate-800/80 bg-[#060D1A]/95 backdrop-blur-sm sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2.5 -ml-2 text-slate-200 hover:text-white rounded-lg hover:bg-slate-800/60"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                {headerMeta.title}
              </h1>
              <p className="text-xs text-slate-400 truncate hidden sm:block">
                {headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Selectable Kerala District Scope: All / Idukki / Wayanad */}
            <div
              role="group"
              aria-label="Select Kerala district"
              className="flex items-center p-0.5 rounded-lg bg-[#0B1426] border border-slate-800"
            >
              {DISTRICT_OPTIONS.map((opt) => {
                const active = selectedDistrict === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSelectedDistrict(opt.value)}
                    className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                      active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => handleSelectNav('sos')}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-red-400"
            >
              <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Emergency SOS</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Live Action Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#0F1B33] border border-blue-500/40 text-slate-100 px-4 py-3 rounded-lg shadow-lg text-sm flex items-center gap-3 max-w-sm"
        >
          <span className="w-2 h-2 rounded-xs bg-blue-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
