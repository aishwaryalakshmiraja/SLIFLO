import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getDistrictForSector } from '../data/demoData';
import { createCommandRepository } from '../services/dataRepository';
import type {
  CampStatus,
  CommandStateSnapshot,
  DisasterIncident,
  DistrictScope,
  GeoPoint,
  HazardType,
  IncidentStatus,
  NavSection,
  ReliefCamp,
  RescueTeam,
  RiskAssessmentRecord,
  SeverityLevel,
  SosReport,
  SosStatus,
  TeamStatus,
} from '../types/command';

interface NewSosInput {
  callerName: string;
  contactChannel: SosReport['contactChannel'];
  hazardType: HazardType;
  urgency: SeverityLevel;
  sector: string;
  locationLabel: string;
  coordinates: GeoPoint;
  peopleCount: number;
  injuriesReported: boolean;
  notes: string;
}

interface NewIncidentInput {
  title: string;
  hazardType: HazardType;
  severity: SeverityLevel;
  sector: string;
  locationLabel: string;
  coordinates: GeoPoint;
  affectedCount: number;
  description: string;
}

interface NewReliefCampInput {
  name: string;
  sector: string;
  coordinator: string;
  maxCapacity: number;
  medicalBedsAvailable: number;
  waterLiters: number;
  foodKits: number;
  medicineKits: number;
  coordinates: GeoPoint;
}

interface CommandContextValue {
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  selectedDistrict: DistrictScope;
  setSelectedDistrict: (district: DistrictScope) => void;
  isLoading: boolean;
  incidents: DisasterIncident[];
  sosReports: SosReport[];
  rescueTeams: RescueTeam[];
  reliefCamps: ReliefCamp[];
  riskAssessments: RiskAssessmentRecord[];
  selectedMapTargetId: string | null;
  setSelectedMapTargetId: (id: string | null) => void;
  submitSosReport: (input: NewSosInput) => SosReport;
  updateSosStatus: (sosId: string, status: SosStatus) => void;
  createIncident: (input: NewIncidentInput) => DisasterIncident;
  updateIncidentStatus: (incidentId: string, status: IncidentStatus) => void;
  dispatchTeamToTarget: (params: {
    teamId: string;
    incidentId?: string;
    sosId?: string;
  }) => void;
  updateTeamStatus: (teamId: string, status: TeamStatus) => void;
  adjustCampSupply: (campId: string, supplyId: string, delta: number) => void;
  adjustCampOccupancy: (campId: string, delta: number) => void;
  createReliefCamp: (input: NewReliefCampInput) => ReliefCamp;
  saveRiskAssessment: (record: RiskAssessmentRecord) => void;
  resetDemoState: () => Promise<void>;
  toastMessage: string | null;
  notify: (message: string) => void;
}

const CommandContext = createContext<CommandContextValue | null>(null);

function computeCampStatus(occupancy: number, maxCapacity: number): CampStatus {
  const ratio = maxCapacity > 0 ? occupancy / maxCapacity : 0;
  if (ratio >= 0.98) return 'Full';
  if (ratio >= 0.78) return 'Near Capacity';
  return 'Open';
}

export function CommandProvider({ children }: { children: React.ReactNode }) {
  const repository = useMemo(() => createCommandRepository(), []);
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictScope>('All');
  const [isLoading, setIsLoading] = useState(true);
  const [state, setState] = useState<CommandStateSnapshot>({
    incidents: [],
    sosReports: [],
    rescueTeams: [],
    reliefCamps: [],
    riskAssessments: [],
  });
  const [selectedMapTargetId, setSelectedMapTargetId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    let mounted = true;
    repository.loadSnapshot().then((snapshot) => {
      if (mounted) {
        setState(snapshot);
        setIsLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, [repository]);

  const commitState = useCallback(
    (updater: (prev: CommandStateSnapshot) => CommandStateSnapshot) => {
      setState((prev) => {
        const next = updater(prev);
        void repository.saveSnapshot(next);
        return next;
      });
    },
    [repository]
  );

  const submitSosReport = useCallback(
    (input: NewSosInput): SosReport => {
      const nextNum = 882 + state.sosReports.length;
      const district = getDistrictForSector(input.sector);
      const newSos: SosReport = {
        id: `SOS-${nextNum}`,
        callerName: input.callerName.trim() || 'Emergency Caller',
        contactChannel: input.contactChannel,
        hazardType: input.hazardType,
        urgency: input.urgency,
        status: 'Unassigned',
        district,
        sector: input.sector,
        locationLabel: input.locationLabel.trim() || input.sector,
        coordinates: input.coordinates,
        peopleCount: Math.max(1, input.peopleCount),
        injuriesReported: input.injuriesReported,
        notes: input.notes.trim() || 'Immediate emergency extraction requested.',
        createdAt: new Date().toISOString(),
      };
      commitState((prev) => ({
        ...prev,
        sosReports: [newSos, ...prev.sosReports],
      }));
      notify(`Logged ${newSos.id} in ${district}`);
      return newSos;
    },
    [commitState, notify, state.sosReports.length]
  );

  const updateSosStatus = useCallback(
    (sosId: string, status: SosStatus) => {
      commitState((prev) => ({
        ...prev,
        sosReports: prev.sosReports.map((s) => (s.id === sosId ? { ...s, status } : s)),
      }));
      notify(`${sosId} marked ${status}`);
    },
    [commitState, notify]
  );

  const createIncident = useCallback(
    (input: NewIncidentInput): DisasterIncident => {
      const now = new Date().toISOString();
      const nextNum = 2407 + state.incidents.length;
      const district = getDistrictForSector(input.sector);
      const newIncident: DisasterIncident = {
        id: `INC-${nextNum}`,
        title: input.title.trim(),
        hazardType: input.hazardType,
        severity: input.severity,
        status: 'Active',
        district,
        sector: input.sector,
        locationLabel: input.locationLabel.trim() || input.sector,
        coordinates: input.coordinates,
        affectedCount: Math.max(1, input.affectedCount),
        evacuatedCount: 0,
        assignedTeamIds: [],
        reportedAt: now,
        updatedAt: now,
        description: input.description.trim() || 'Field incident logged by Kerala operations desk.',
        radiusMeters: input.severity === 'Critical' ? 2000 : input.severity === 'High' ? 1400 : 800,
      };
      commitState((prev) => ({
        ...prev,
        incidents: [newIncident, ...prev.incidents],
      }));
      notify(`Created incident ${newIncident.id} in ${district}`);
      return newIncident;
    },
    [commitState, notify, state.incidents.length]
  );

  const updateIncidentStatus = useCallback(
    (incidentId: string, status: IncidentStatus) => {
      const now = new Date().toISOString();
      commitState((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) =>
          inc.id === incidentId ? { ...inc, status, updatedAt: now } : inc
        ),
      }));
      notify(`${incidentId} status updated to ${status}`);
    },
    [commitState, notify]
  );

  const dispatchTeamToTarget = useCallback(
    ({ teamId, incidentId, sosId }: { teamId: string; incidentId?: string; sosId?: string }) => {
      commitState((prev) => {
        const targetIncident = incidentId
          ? prev.incidents.find((i) => i.id === incidentId)
          : undefined;
        const targetSos = sosId ? prev.sosReports.find((s) => s.id === sosId) : undefined;

        const targetSector = targetSos?.sector || targetIncident?.sector;
        const targetDistrict = targetSos?.district || targetIncident?.district;
        const targetCoords = targetSos?.coordinates || targetIncident?.coordinates;

        const nextTeams = prev.rescueTeams.map((team) => {
          if (team.id !== teamId) return team;
          return {
            ...team,
            status: 'En Route' as TeamStatus,
            district: targetDistrict || team.district,
            currentSector: targetSector || team.currentSector,
            coordinates: targetCoords
              ? {
                  ...targetCoords,
                  lat: Number((targetCoords.lat + 0.004).toFixed(4)),
                  lng: Number((targetCoords.lng + 0.004).toFixed(4)),
                }
              : team.coordinates,
            assignedIncidentId: incidentId ?? team.assignedIncidentId,
            assignedSosId: sosId ?? team.assignedSosId,
            etaMinutes: 8,
          };
        });

        const nextIncidents = incidentId
          ? prev.incidents.map((inc) =>
              inc.id === incidentId && !inc.assignedTeamIds.includes(teamId)
                ? {
                    ...inc,
                    assignedTeamIds: [...inc.assignedTeamIds, teamId],
                    updatedAt: new Date().toISOString(),
                  }
                : inc
            )
          : prev.incidents;

        const nextSos = sosId
          ? prev.sosReports.map((sos) =>
              sos.id === sosId ? { ...sos, status: 'Dispatched' as SosStatus, assignedTeamId: teamId } : sos
            )
          : prev.sosReports;

        return {
          ...prev,
          rescueTeams: nextTeams,
          incidents: nextIncidents,
          sosReports: nextSos,
        };
      });

      const unit = state.rescueTeams.find((t) => t.id === teamId);
      notify(`Dispatched ${unit?.name || teamId}`);
    },
    [commitState, notify, state.rescueTeams]
  );

  const updateTeamStatus = useCallback(
    (teamId: string, status: TeamStatus) => {
      commitState((prev) => ({
        ...prev,
        rescueTeams: prev.rescueTeams.map((team) => {
          if (team.id !== teamId) return team;
          if (status === 'Available') {
            return {
              ...team,
              status,
              assignedIncidentId: undefined,
              assignedSosId: undefined,
              etaMinutes: undefined,
              district: getDistrictForSector(team.baseSector),
              currentSector: team.baseSector,
            };
          }
          return {
            ...team,
            status,
            etaMinutes: status === 'On Scene' ? undefined : team.etaMinutes ?? 8,
          };
        }),
      }));
      notify(`${teamId} status updated`);
    },
    [commitState, notify]
  );

  const adjustCampSupply = useCallback(
    (campId: string, supplyId: string, delta: number) => {
      commitState((prev) => ({
        ...prev,
        reliefCamps: prev.reliefCamps.map((camp) => {
          if (camp.id !== campId) return camp;
          return {
            ...camp,
            supplies: camp.supplies.map((item) => {
              if (item.id !== supplyId) return item;
              const nextQty = Math.max(0, Math.min(item.targetCapacity * 1.5, item.quantity + delta));
              return { ...item, quantity: Math.round(nextQty) };
            }),
          };
        }),
      }));
    },
    [commitState]
  );

  const adjustCampOccupancy = useCallback(
    (campId: string, delta: number) => {
      commitState((prev) => ({
        ...prev,
        reliefCamps: prev.reliefCamps.map((camp) => {
          if (camp.id !== campId) return camp;
          const nextOcc = Math.max(0, Math.min(camp.maxCapacity, camp.currentOccupancy + delta));
          return {
            ...camp,
            currentOccupancy: nextOcc,
            status: computeCampStatus(nextOcc, camp.maxCapacity),
          };
        }),
      }));
    },
    [commitState]
  );

  const createReliefCamp = useCallback(
    (input: NewReliefCampInput): ReliefCamp => {
      const nextNum = state.reliefCamps.length + 1;
      const id = `CAMP-0${nextNum}`;
      const district = getDistrictForSector(input.sector);
      const newCamp: ReliefCamp = {
        id,
        name: input.name.trim(),
        district,
        sector: input.sector,
        coordinates: input.coordinates,
        status: 'Open',
        currentOccupancy: 0,
        maxCapacity: Math.max(20, input.maxCapacity),
        medicalBedsAvailable: Math.max(0, input.medicalBedsAvailable),
        coordinator: input.coordinator.trim() || 'Volunteer Lead',
        supplies: [
          {
            id: `SUP-${nextNum}01`,
            name: 'Clean Drinking Water',
            unit: 'Liters',
            quantity: Math.max(0, input.waterLiters),
            targetCapacity: Math.max(1000, input.waterLiters),
            category: 'Water',
          },
          {
            id: `SUP-${nextNum}02`,
            name: 'Cooked & Dry Food Kits',
            unit: 'Boxes',
            quantity: Math.max(0, input.foodKits),
            targetCapacity: Math.max(200, input.foodKits),
            category: 'Food',
          },
          {
            id: `SUP-${nextNum}03`,
            name: 'First Aid & Medicine Kits',
            unit: 'Kits',
            quantity: Math.max(0, input.medicineKits),
            targetCapacity: Math.max(50, input.medicineKits),
            category: 'Medical',
          },
        ],
      };
      commitState((prev) => ({
        ...prev,
        reliefCamps: [newCamp, ...prev.reliefCamps],
      }));
      notify(`Added relief center in ${district}: ${newCamp.name}`);
      return newCamp;
    },
    [commitState, notify, state.reliefCamps.length]
  );

  const saveRiskAssessment = useCallback(
    (record: RiskAssessmentRecord) => {
      commitState((prev) => ({
        ...prev,
        riskAssessments: [record, ...prev.riskAssessments],
      }));
      notify(`Saved AI risk brief for ${record.sector}`);
    },
    [commitState, notify]
  );

  const resetDemoState = useCallback(async () => {
    const fresh = await repository.resetDemoData();
    setState(fresh);
    notify('Kerala sample data restored');
  }, [notify, repository]);

  const value: CommandContextValue = {
    activeSection,
    setActiveSection,
    selectedDistrict,
    setSelectedDistrict,
    isLoading,
    incidents: state.incidents,
    sosReports: state.sosReports,
    rescueTeams: state.rescueTeams,
    reliefCamps: state.reliefCamps,
    riskAssessments: state.riskAssessments,
    selectedMapTargetId,
    setSelectedMapTargetId,
    submitSosReport,
    updateSosStatus,
    createIncident,
    updateIncidentStatus,
    dispatchTeamToTarget,
    updateTeamStatus,
    adjustCampSupply,
    adjustCampOccupancy,
    createReliefCamp,
    saveRiskAssessment,
    resetDemoState,
    toastMessage,
    notify,
  };

  return <CommandContext.Provider value={value}>{children}</CommandContext.Provider>;
}

export function useCommand(): CommandContextValue {
  const ctx = useContext(CommandContext);
  if (!ctx) {
    throw new Error('useCommand must be used inside CommandProvider');
  }
  return ctx;
}
