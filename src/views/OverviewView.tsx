import { useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BrainCircuit,
  Loader2,
  Map as MapIcon,
  MapPin,
  PhoneCall,
  ShieldAlert,
  Tent,
  Users,
} from 'lucide-react';
import { useCommand } from '../context/CommandContext';
import { generateCommandSitrep, type SitrepResponse } from '../services/aiService';
import type { IncidentStatus } from '../types/command';
import {
  IncidentStatusText,
  SeverityText,
  SosStatusText,
  formatTimeAgo,
} from '../components/StatusIndicator';

export function OverviewView() {
  const {
    incidents,
    sosReports,
    rescueTeams,
    reliefCamps,
    selectedDistrict,
    setSelectedDistrict,
    setActiveSection,
    setSelectedMapTargetId,
    dispatchTeamToTarget,
    updateIncidentStatus,
  } = useCommand();

  const [sitrep, setSitrep] = useState<SitrepResponse['sitrep'] | null>(null);
  const [sitrepLoading, setSitrepLoading] = useState(false);
  const [sitrepError, setSitrepError] = useState<string | null>(null);
  const [dispatchingIncidentId, setDispatchingIncidentId] = useState<string | null>(null);
  const [showAllIncidents, setShowAllIncidents] = useState(false);

  const scopedIncidents =
    selectedDistrict === 'All'
      ? incidents
      : incidents.filter((i) => i.district === selectedDistrict);
  const scopedSos =
    selectedDistrict === 'All'
      ? sosReports
      : sosReports.filter((s) => s.district === selectedDistrict);
  const scopedTeams =
    selectedDistrict === 'All'
      ? rescueTeams
      : rescueTeams.filter((t) => t.district === selectedDistrict);
  const scopedCamps =
    selectedDistrict === 'All'
      ? reliefCamps
      : reliefCamps.filter((c) => c.district === selectedDistrict);

  const activeIncidents = scopedIncidents.filter((i) => i.status !== 'Resolved');
  const displayedIncidents = showAllIncidents ? scopedIncidents : activeIncidents;
  const openSos = scopedSos.filter((s) => s.status === 'Unassigned' || s.status === 'Verified');
  const availableTeams = scopedTeams.filter((t) => t.status === 'Available');
  const allAvailableTeams = rescueTeams.filter((t) => t.status === 'Available');

  const totalOccupancy = scopedCamps.reduce((sum, c) => sum + c.currentOccupancy, 0);
  const totalCapacity = scopedCamps.reduce((sum, c) => sum + c.maxCapacity, 0);
  const freeBeds = Math.max(0, totalCapacity - totalOccupancy);
  const occupancyPct = totalCapacity > 0 ? Math.round((totalOccupancy / totalCapacity) * 100) : 0;

  const idukkiActive = incidents.filter((i) => i.district === 'Idukki' && i.status !== 'Resolved').length;
  const idukkiSos = sosReports.filter(
    (s) => s.district === 'Idukki' && (s.status === 'Unassigned' || s.status === 'Verified')
  ).length;
  const wayanadActive = incidents.filter((i) => i.district === 'Wayanad' && i.status !== 'Resolved').length;
  const wayanadSos = sosReports.filter(
    (s) => s.district === 'Wayanad' && (s.status === 'Unassigned' || s.status === 'Verified')
  ).length;

  const handleGenerateSitrep = async () => {
    setSitrepLoading(true);
    setSitrepError(null);
    try {
      const res = await generateCommandSitrep({
        activeIncidents,
        pendingSosCount: openSos.length,
        deployedUnitsCount: scopedTeams.length - availableTeams.length,
        availableUnitsCount: availableTeams.length,
        campOccupancyPercent: occupancyPct,
      });
      setSitrep(res.sitrep);
    } catch (err: unknown) {
      setSitrepError(err instanceof Error ? err.message : 'Unable to create emergency summary.');
    } finally {
      setSitrepLoading(false);
    }
  };

  const handleLocateOnMap = (id: string) => {
    setSelectedMapTargetId(id);
    setActiveSection('map');
  };

  return (
    <div className="space-y-6">
      {/* Kerala District Operational Focus: Idukki & Wayanad */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => setSelectedDistrict(selectedDistrict === 'Idukki' ? 'All' : 'Idukki')}
          className={`text-left rounded-xl p-4 border transition-colors ${
            selectedDistrict === 'Idukki'
              ? 'bg-blue-600/15 border-blue-500/50'
              : 'bg-[#0B1426] hover:bg-[#0F1B33] border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-blue-400">Idukki District, Kerala</span>
            <span className="text-slate-400">
              {selectedDistrict === 'Idukki' ? 'Focused (Tap for Both)' : 'Tap to Focus'}
            </span>
          </div>
          <div className="mt-1.5 font-display text-base font-semibold text-white">
            Munnar · Cheruthoni · Adimali · Thodupuzha
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-300 tabular-nums">
            <span>{idukkiActive} Active Landslide / Flood Events</span>
            <span className="text-red-400 font-medium">{idukkiSos} Urgent SOS</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedDistrict(selectedDistrict === 'Wayanad' ? 'All' : 'Wayanad')}
          className={`text-left rounded-xl p-4 border transition-colors ${
            selectedDistrict === 'Wayanad'
              ? 'bg-blue-600/15 border-blue-500/50'
              : 'bg-[#0B1426] hover:bg-[#0F1B33] border-slate-800/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-blue-400">Wayanad District, Kerala</span>
            <span className="text-slate-400">
              {selectedDistrict === 'Wayanad' ? 'Focused (Tap for Both)' : 'Tap to Focus'}
            </span>
          </div>
          <div className="mt-1.5 font-display text-base font-semibold text-white">
            Meppadi · Chooralmala · Vythiri · Mananthavady · Kalpetta
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-300 tabular-nums">
            <span>{wayanadActive} Active Landslide / Flood Events</span>
            <span className="text-red-400 font-medium">{wayanadSos} Urgent SOS</span>
          </div>
        </button>
      </section>

      {/* Urgent Action First: Clear SOS Banner + Quick Map/Reports */}
      <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {openSos.length > 0
                ? `${openSos.length} Emergency Help Requests Waiting${
                    selectedDistrict === 'All' ? ' across Idukki & Wayanad' : ` in ${selectedDistrict}`
                  }`
                : 'All Help Requests Assigned'}
            </span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
            Landslide or flood emergency in Idukki or Wayanad?
          </h2>
          <p className="text-sm text-slate-300">
            Send an SOS alert with exact local location or inspect OpenStreetMap vulnerability and shelter capacity below. Simulated Demo Data.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSection('sos')}
            className="min-h-[48px] inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Send Emergency SOS</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('map')}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium bg-[#060D1A] hover:bg-slate-800 text-slate-200 border border-slate-700 transition-colors whitespace-nowrap"
          >
            <MapIcon className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
            <span>Kerala Emergency Map</span>
          </button>
        </div>
      </section>

      {/* 4 Simple Key Numbers */}
      <section aria-label="At a Glance" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveSection('map')}
          className="text-left bg-[#0B1426] hover:bg-[#0F1B33] border border-slate-800/80 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-sm text-slate-300">
            <span>Active Emergencies</span>
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
            {activeIncidents.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {selectedDistrict === 'All' ? 'Across Idukki & Wayanad' : `In ${selectedDistrict}, Kerala`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('sos')}
          className="text-left bg-[#0B1426] hover:bg-[#0F1B33] border border-slate-800/80 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-sm text-slate-300">
            <span>Waiting for Help</span>
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
            {openSos.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">Urgent SOS requests</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('teams')}
          className="text-left bg-[#0B1426] hover:bg-[#0F1B33] border border-slate-800/80 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-sm text-slate-300">
            <span>Rescue Teams Ready</span>
            <Users className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
            {availableTeams.length}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            Out of {scopedTeams.length} teams in scope
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('camps')}
          className="text-left bg-[#0B1426] hover:bg-[#0F1B33] border border-slate-800/80 rounded-xl p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-sm text-slate-300">
            <span>Open Shelter Beds</span>
            <Tent className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-white tabular-nums">
            {freeBeds.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">Across {scopedCamps.length} relief centers</div>
        </button>
      </section>

      {/* Main Content: Active Emergencies + Waiting SOS Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Emergencies List */}
        <section className="lg:col-span-8 bg-[#0B1426] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Happening Right Now {selectedDistrict !== 'All' ? `(${selectedDistrict})` : '(Idukki & Wayanad)'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Track landslide &amp; flood status and assign rescue teams · Simulated Demo Data
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center p-0.5 rounded-lg bg-[#060D1A] border border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAllIncidents(false)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    !showAllIncidents ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Active ({activeIncidents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllIncidents(true)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    showAllIncidents ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  All ({scopedIncidents.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('analytics')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 px-2 py-1"
              >
                <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>History &amp; Reports</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-800/70">
            {displayedIncidents.map((incident) => {
              const assignedUnits = rescueTeams.filter((t) =>
                incident.assignedTeamIds.includes(t.id)
              );
              const isDispatchOpen = dispatchingIncidentId === incident.id;

              return (
                <div key={incident.id} className="p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-semibold text-blue-400">{incident.district}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-200">{incident.hazardType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{incident.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatTimeAgo(incident.updatedAt)}</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-white">
                        {incident.title}
                      </h3>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {incident.description}
                      </p>
                    </div>

                    <div className="flex sm:flex-col sm:items-end gap-2 shrink-0">
                      <SeverityText level={incident.severity} />
                      <IncidentStatusText status={incident.status} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/60">
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 tabular-nums">
                      <span>
                        People Affected: <strong>{incident.affectedCount.toLocaleString()}</strong>
                      </span>
                      <span>
                        Teams Helping:{' '}
                        <strong>
                          {assignedUnits.length > 0
                            ? assignedUnits.map((u) => u.name).join(', ')
                            : 'None yet'}
                        </strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Change status for ${incident.title}`}
                        value={incident.status}
                        onChange={(e) =>
                          updateIncidentStatus(incident.id, e.target.value as IncidentStatus)
                        }
                        className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
                      >
                        <option value="Active">Happening Now</option>
                        <option value="Contained">Under Control</option>
                        <option value="Monitoring">Watching</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setDispatchingIncidentId(isDispatchOpen ? null : incident.id)
                        }
                        className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap"
                      >
                        {isDispatchOpen ? 'Close' : 'Send a Team'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleLocateOnMap(incident.id)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white border border-slate-700 hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>See Map</span>
                      </button>
                    </div>
                  </div>

                  {isDispatchOpen && (
                    <div className="pt-3 border-t border-slate-800/70 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-300">Pick an available team:</span>
                      {allAvailableTeams.length === 0 ? (
                        <span className="text-xs text-amber-400">
                          All teams are currently busy. Check Rescue Teams to reassign one.
                        </span>
                      ) : (
                        allAvailableTeams.map((unit) => (
                          <button
                            key={unit.id}
                            type="button"
                            onClick={() => {
                              dispatchTeamToTarget({ teamId: unit.id, incidentId: incident.id });
                              setDispatchingIncidentId(null);
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-blue-600 text-white border border-slate-700 transition-colors"
                          >
                            {unit.name}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Right Column: Recent Help Requests + Simple AI Summary */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Recent Help Requests
              </h2>
              <button
                type="button"
                onClick={() => setActiveSection('sos')}
                className="text-xs font-medium text-blue-400 hover:text-blue-300"
              >
                See All
              </button>
            </div>
            <div className="divide-y divide-slate-800/70">
              {scopedSos.slice(0, 4).map((sos) => (
                <div key={sos.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300 tabular-nums">
                      {sos.district} · {sos.peopleCount} people
                    </span>
                    <SosStatusText status={sos.status} />
                  </div>
                  <div className="text-sm font-medium text-white">{sos.locationLabel}</div>
                  <div className="text-xs text-slate-400">
                    {sos.hazardType} · {sos.sector}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-medium text-blue-400">
              <BrainCircuit className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>AI Assistant</span>
            </div>
            <h2 className="font-display text-base font-semibold text-white">
              Quick Emergency Summary
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Get a plain-English overview of all current emergencies and the top steps to take next.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleGenerateSitrep()}
                disabled={sitrepLoading}
                className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white transition-colors"
              >
                {sitrepLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Summarizing...</span>
                  </>
                ) : (
                  <span>{sitrep ? 'Update Summary' : 'Create AI Summary'}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('ai-risk')}
                className="min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white border border-slate-700 hover:bg-slate-800 transition-colors"
              >
                Risk Analysis
              </button>
            </div>

            {sitrepError && (
              <div className="p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-300">
                {sitrepError}
              </div>
            )}

            {sitrep && (
              <div className="pt-3 border-t border-slate-800/70 space-y-3 text-xs">
                <p className="font-medium text-white leading-relaxed">{sitrep.headline}</p>
                <div className="space-y-1.5">
                  <div className="text-slate-400 font-medium">Next Steps:</div>
                  <ol className="space-y-1.5 text-slate-200">
                    {sitrep.priorities.map((item, idx) => (
                      <li key={idx} className="flex gap-2 leading-relaxed">
                        <span className="font-mono text-blue-400 shrink-0">{idx + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <p className="text-amber-300 leading-relaxed">{sitrep.resourceWarning}</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
