import type {
  DisasterIncident,
  HazardType,
  IncidentClassificationItem,
  RiskAssessmentOutput,
  SeverityLevel,
} from '../types/command';

export interface RiskAssessmentRequest {
  sector: string;
  hazardType: HazardType;
  severityLevel: SeverityLevel;
  affectedPopulation: number;
  environmentalTelemetry: string;
  infrastructureNotes: string;
  availableUnitsCount: number;
}

export interface RiskAssessmentResponse {
  assessment: RiskAssessmentOutput;
  model: string;
  generatedAt: string;
}

export interface ClassifyIncidentsResponse {
  classifications: IncidentClassificationItem[];
  generatedAt: string;
}

export interface SitrepResponse {
  sitrep: {
    posture: string;
    headline: string;
    priorities: string[];
    resourceWarning: string;
  };
  generatedAt: string;
}

export async function runAiRiskAssessment(
  payload: RiskAssessmentRequest
): Promise<RiskAssessmentResponse> {
  const res = await fetch('/api/ai/risk-assessment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Risk assessment request failed (${res.status})`);
  }
  return data as RiskAssessmentResponse;
}

export async function classifyActiveIncidents(
  incidents: DisasterIncident[]
): Promise<ClassifyIncidentsResponse> {
  const res = await fetch('/api/ai/classify-incidents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      incidents: incidents.map((i) => ({
        id: i.id,
        title: i.title,
        hazardType: i.hazardType,
        sector: i.sector,
        severity: i.severity,
        affectedCount: i.affectedCount,
        description: i.description,
      })),
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Incident classification failed (${res.status})`);
  }
  return data as ClassifyIncidentsResponse;
}

export async function generateCommandSitrep(payload: {
  activeIncidents: DisasterIncident[];
  pendingSosCount: number;
  deployedUnitsCount: number;
  availableUnitsCount: number;
  campOccupancyPercent: number;
}): Promise<SitrepResponse> {
  const res = await fetch('/api/ai/sitrep', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      activeIncidents: payload.activeIncidents.map((i) => ({
        id: i.id,
        title: i.title,
        hazardType: i.hazardType,
        severity: i.severity,
        sector: i.sector,
        affectedCount: i.affectedCount,
        status: i.status,
      })),
      pendingSosCount: payload.pendingSosCount,
      deployedUnitsCount: payload.deployedUnitsCount,
      availableUnitsCount: payload.availableUnitsCount,
      campOccupancyPercent: payload.campOccupancyPercent,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Situation brief request failed (${res.status})`);
  }
  return data as SitrepResponse;
}
