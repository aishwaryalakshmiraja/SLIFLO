import { AnimatePresence, motion } from 'motion/react';
import { AppShell } from './components/AppShell';
import { CommandProvider, useCommand } from './context/CommandContext';
import { AiRiskView } from './views/AiRiskView';
import { AnalyticsView } from './views/AnalyticsView';
import { CampsView } from './views/CampsView';
import { MapView } from './views/MapView';
import { OverviewView } from './views/OverviewView';
import { SosView } from './views/SosView';
import { TeamsView } from './views/TeamsView';

function ActiveCommandView() {
  const { activeSection, isLoading } = useCommand();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[#0B1426] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-[#0B1426] border border-slate-800/80 animate-pulse" />
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={activeSection}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        {activeSection === 'overview' && <OverviewView />}
        {activeSection === 'map' && <MapView />}
        {activeSection === 'sos' && <SosView />}
        {activeSection === 'ai-risk' && <AiRiskView />}
        {activeSection === 'teams' && <TeamsView />}
        {activeSection === 'camps' && <CampsView />}
        {activeSection === 'analytics' && <AnalyticsView />}
      </motion.div>
    </AnimatePresence>
  );
}

export default function App() {
  return (
    <CommandProvider>
      <AppShell>
        <ActiveCommandView />
      </AppShell>
    </CommandProvider>
  );
}
