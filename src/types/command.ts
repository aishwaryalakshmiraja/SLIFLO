export type NavSection =
  | 'overview'
  | 'map'
  | 'sos'
  | 'ai-risk'
  | 'teams'
  | 'camps'
  | 'analytics';

export type KeralaDistrict = 'Idukki' | 'Wayanad';
export type DistrictScope = 'All' | KeralaDistrict;

export type HazardType =
  | 'Landslide'
  | 'Flash Flood'
  | 'River / Dam Surge'
  | 'Slope Collapse'
  | 'Road Cut-off'
  | 'Wildfire';

export type SeverityLevel = 'Critical' | 'High' | 'Moderate' | 'Low';

export type IncidentStatus = 'Active' | 'Contained' | 'Monitoring' | 'Resolved';

export interface GeoPoint {
  x: number; // 0 - 1000 normalized map canvas X
  y: number; // 0 - 620 normalized map canvas Y
  lat: number;
  lng: number;
}

export interface DisasterIncident {
  id: string;
  title: string;
  hazardType: HazardType;
  severity: SeverityLevel;
  status: IncidentStatus;
  district: KeralaDistrict;
  sector: string;
  locationLabel: string;
  coordinates: GeoPoint;
  affectedCount: number;
  evacuatedCount: number;
  assignedTeamIds: string[];
  reportedAt: string;
  updatedAt: string;
  description: string;
  radiusMeters: number;
}

export type SosStatus = 'Unassigned' | 'Verified' | 'Dispatched' | 'Rescued';

export interface SosReport {
  id: string;
  callerName: string;
  contactChannel: 'Satellite Beacon' | '112 Helpline' | 'Mobile App' | 'Radio Mesh';
  hazardType: HazardType;
  urgency: SeverityLevel;
  status: SosStatus;
  district: KeralaDistrict;
  sector: string;
  locationLabel: string;
  coordinates: GeoPoint;
  peopleCount: number;
  injuriesReported: boolean;
  notes: string;
  assignedTeamId?: string;
  createdAt: string;
}

export type TeamSpecialty =
  | 'Landslide Search & Rescue'
  | 'Swiftwater & Flood Rescue'
  | 'Aerial Medevac'
  | 'Engineering & Road Clearance'
  | 'Mobile Medical Triage';

export type TeamStatus = 'Available' | 'En Route' | 'On Scene' | 'Restocking';

export interface RescueTeam {
  id: string;
  callsign: string;
  name: string;
  specialty: TeamSpecialty;
  status: TeamStatus;
  personnelCount: number;
  leadOfficer: string;
  district: KeralaDistrict;
  baseSector: string;
  currentSector: string;
  coordinates: GeoPoint;
  assignedIncidentId?: string;
  assignedSosId?: string;
  etaMinutes?: number;
  readinessPercent: number;
  equipmentSummary: string;
}

export type CampStatus = 'Open' | 'Near Capacity' | 'Full';

export interface SupplyItem {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  targetCapacity: number;
  category: 'Water' | 'Food' | 'Medical' | 'Power' | 'Shelter';
}

export interface ReliefCamp {
  id: string;
  name: string;
  district: KeralaDistrict;
  sector: string;
  coordinates: GeoPoint;
  status: CampStatus;
  currentOccupancy: number;
  maxCapacity: number;
  medicalBedsAvailable: number;
  coordinator: string;
  supplies: SupplyItem[];
}

export type RiskTier = 'Low' | 'Medium' | 'High' | 'Critical';

export interface RiskFactorScore {
  factor: 'Hazard Intensity' | 'Location Vulnerability' | 'Severity Impact' | 'Population Exposure';
  score: number;
  explanation: string;
}

export interface ResourceRequirementEstimate {
  rescuePersonnelRequired: number;
  medicalKitsRequired: number;
  potableWaterLiters: number;
  emergencyShelterBeds: number;
  transportVehiclesRequired: number;
  logisticsSummary: string;
}

export interface PrioritizedResponseAction {
  priority: 'Immediate' | 'Short-Term' | 'Containment';
  action: string;
  ownerRole: string;
  timeframe: string;
}

export interface RecommendedUnitPlan {
  unitType: string;
  quantity: number;
  rationale: string;
}

export interface RiskAssessmentOutput {
  riskIndex: number;
  threatClassification: RiskTier;
  confidencePercent: number;
  escalationWindowHours: number;
  evacuationRadiusKm: number;
  executiveSummary: string;
  classificationRationale: string;
  factorBreakdown: RiskFactorScore[];
  resourceEstimates: ResourceRequirementEstimate;
  recommendedActions: PrioritizedResponseAction[];
  threatVectors: string[];
  recommendedUnits: RecommendedUnitPlan[];
  tacticalProtocol: string[];
  criticalSupplies: string[];
}

export interface IncidentClassificationItem {
  incidentId: string;
  riskIndex: number;
  classification: RiskTier;
  explanation: string;
  topAction: string;
  estimatedPersonnel: number;
}

export interface RiskAssessmentRecord {
  id: string;
  district: KeralaDistrict;
  sector: string;
  hazardType: HazardType;
  severityLevel: SeverityLevel;
  affectedPopulation: number;
  environmentalTelemetry: string;
  infrastructureNotes: string;
  assessment: RiskAssessmentOutput;
  model: string;
  generatedAt: string;
}

export interface HistoricalTrendPoint {
  label: string;
  incidents: number;
  sosSignals: number;
  avgResponseMinutes: number;
  evacueesAssisted: number;
}

export interface CommandStateSnapshot {
  incidents: DisasterIncident[];
  sosReports: SosReport[];
  rescueTeams: RescueTeam[];
  reliefCamps: ReliefCamp[];
  riskAssessments: RiskAssessmentRecord[];
}
