import { useMemo, useState } from 'react';
import { MapPin, Navigation, ShieldCheck } from 'lucide-react';
import { useCommand } from '../context/CommandContext';
import type { TeamSpecialty, TeamStatus } from '../types/command';
import { TeamStatusText } from '../components/StatusIndicator';

export function TeamsView() {
  const {
    rescueTeams,
    incidents,
    sosReports,
    selectedDistrict,
    dispatchTeamToTarget,
    updateTeamStatus,
    setSelectedMapTargetId,
    setActiveSection,
  } = useCommand();

  const [statusFilter, setStatusFilter] = useState<'All' | TeamStatus>('All');
  const [specialtyFilter, setSpecialtyFilter] = useState<'All' | TeamSpecialty>('All');
  const [dispatchingTeamId, setDispatchingTeamId] = useState<string | null>(null);

  const scopedTeams = useMemo(
    () =>
      selectedDistrict === 'All'
        ? rescueTeams
        : rescueTeams.filter((t) => t.district === selectedDistrict),
    [rescueTeams, selectedDistrict]
  );

  const activeIncidents = useMemo(
    () => incidents.filter((i) => i.status !== 'Resolved'),
    [incidents]
  );
  const openSos = useMemo(
    () => sosReports.filter((s) => s.status !== 'Rescued'),
    [sosReports]
  );

  const filteredTeams = useMemo(() => {
    return scopedTeams.filter((t) => {
      if (statusFilter !== 'All' && t.status !== statusFilter) return false;
      if (specialtyFilter !== 'All' && t.specialty !== specialtyFilter) return false;
      return true;
    });
  }, [scopedTeams, specialtyFilter, statusFilter]);

  const counts = useMemo(() => {
    const available = scopedTeams.filter((t) => t.status === 'Available').length;
    const enRoute = scopedTeams.filter((t) => t.status === 'En Route').length;
    const onScene = scopedTeams.filter((t) => t.status === 'On Scene').length;
    return { available, enRoute, onScene };
  }, [scopedTeams]);

  const statusTabs: Array<{ value: 'All' | TeamStatus; label: string }> = [
    { value: 'All', label: 'All Teams' },
    { value: 'Available', label: 'Ready' },
    { value: 'En Route', label: 'On the Way' },
    { value: 'On Scene', label: 'Helping Now' },
    { value: 'Restocking', label: 'Restocking' },
  ];

  return (
    <div className="space-y-6">
      {/* Simple 3-Number Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">Ready to Help</div>
          <div className="font-mono text-2xl font-semibold text-emerald-400 tabular-nums mt-1">
            {counts.available} teams
          </div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">On the Way</div>
          <div className="font-mono text-2xl font-semibold text-blue-400 tabular-nums mt-1">
            {counts.enRoute} teams
          </div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">Helping at Scene</div>
          <div className="font-mono text-2xl font-semibold text-amber-400 tabular-nums mt-1">
            {counts.onScene} teams
          </div>
        </div>
      </section>

      {/* Filters */}
      <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {statusTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === tab.value
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#060D1A] text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="text-xs text-slate-400">Simulated Demo Data</span>
          <label htmlFor="specialty-filter" className="text-xs text-slate-400">
            Team Type:
          </label>
          <select
            id="specialty-filter"
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value as 'All' | TeamSpecialty)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#060D1A] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
          >
            <option value="All">All Types</option>
            <option value="Landslide Search & Rescue">Landslide Search &amp; Rescue</option>
            <option value="Swiftwater & Flood Rescue">Flood &amp; Boat Rescue</option>
            <option value="Aerial Medevac">Helicopter Rescue</option>
            <option value="Engineering & Road Clearance">Road &amp; Bridge Clearance</option>
            <option value="Mobile Medical Triage">Medical Care</option>
          </select>
        </div>
      </div>

      {/* Team List */}
      {filteredTeams.length === 0 ? (
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-10 text-center text-sm text-slate-400">
          No rescue teams match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTeams.map((team) => {
            const isDispatchOpen = dispatchingTeamId === team.id;
            const assignedInc = team.assignedIncidentId
              ? incidents.find((i) => i.id === team.assignedIncidentId)
              : undefined;
            const assignedSos = team.assignedSosId
              ? sosReports.find((s) => s.id === team.assignedSosId)
              : undefined;

            return (
              <article
                key={team.id}
                className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-blue-400 font-medium">
                        {team.district} · {team.specialty}
                      </div>
                      <h2 className="font-display text-base font-semibold text-white mt-0.5">
                        {team.name}
                      </h2>
                    </div>
                    <TeamStatusText status={team.status} />
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">{team.equipmentSummary}</p>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/70 text-xs">
                    <div>
                      <div className="text-slate-400">Team Leader</div>
                      <div className="text-slate-100 font-medium mt-0.5">{team.leadOfficer}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Team Size</div>
                      <div className="font-mono text-slate-100 tabular-nums mt-0.5">
                        {team.personnelCount} people
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Area</div>
                      <div className="text-slate-100 mt-0.5 truncate">{team.currentSector}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Current Job</div>
                      <div className="text-slate-100 mt-0.5 truncate">
                        {assignedSos
                          ? assignedSos.locationLabel
                          : assignedInc
                            ? assignedInc.title
                            : 'Waiting at base'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/70 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDispatchingTeamId(isDispatchOpen ? null : team.id)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isDispatchOpen ? 'Close' : 'Send to Emergency'}</span>
                    </button>

                    {team.status === 'Available' && (
                      <button
                        type="button"
                        onClick={() => updateTeamStatus(team.id, 'Restocking')}
                        className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap"
                      >
                        Restock
                      </button>
                    )}

                    {team.status === 'En Route' && (
                      <button
                        type="button"
                        onClick={() => updateTeamStatus(team.id, 'On Scene')}
                        className="min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-amber-300 border border-slate-700 whitespace-nowrap"
                      >
                        Mark Arrived
                      </button>
                    )}

                    {(team.status === 'On Scene' || team.status === 'Restocking') && (
                      <button
                        type="button"
                        onClick={() => updateTeamStatus(team.id, 'Available')}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 whitespace-nowrap"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Mark Ready</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMapTargetId(team.id);
                        setActiveSection('map');
                      }}
                      className="ml-auto min-h-[40px] inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white border border-slate-700"
                    >
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Map</span>
                    </button>
                  </div>

                  {isDispatchOpen && (
                    <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800 space-y-2">
                      <div className="text-xs font-medium text-slate-300">
                        Where should this team go?
                      </div>
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {openSos.map((sos) => (
                          <button
                            key={sos.id}
                            type="button"
                            onClick={() => {
                              dispatchTeamToTarget({ teamId: team.id, sosId: sos.id });
                              setDispatchingTeamId(null);
                            }}
                            className="w-full min-h-[36px] text-left px-2.5 py-1.5 rounded text-xs text-red-300 hover:bg-blue-600/20 transition-colors flex justify-between gap-2"
                          >
                            <span className="truncate">SOS: {sos.locationLabel}</span>
                            <span className="tabular-nums shrink-0">{sos.peopleCount} people</span>
                          </button>
                        ))}
                        {activeIncidents.map((inc) => (
                          <button
                            key={inc.id}
                            type="button"
                            onClick={() => {
                              dispatchTeamToTarget({ teamId: team.id, incidentId: inc.id });
                              setDispatchingTeamId(null);
                            }}
                            className="w-full min-h-[36px] text-left px-2.5 py-1.5 rounded text-xs text-slate-200 hover:bg-blue-600/20 transition-colors flex justify-between gap-2"
                          >
                            <span className="truncate">{inc.title}</span>
                            <span className="text-slate-400 shrink-0">{inc.sector}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
