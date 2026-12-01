import {
  INITIAL_INCIDENTS,
  INITIAL_RELIEF_CAMPS,
  INITIAL_RESCUE_TEAMS,
  INITIAL_RISK_ASSESSMENTS,
  INITIAL_SOS_REPORTS,
  SECTORS,
} from '../data/demoData';
import type {
  CommandStateSnapshot,
  DisasterIncident,
  ReliefCamp,
  RescueTeam,
  RiskAssessmentRecord,
  SosReport,
} from '../types/command';
import { getFirebaseRuntimeConfig } from './firebaseConfig';

const STORAGE_KEY = 'resq_ai_kerala_state_v2';
const VALID_SECTORS = new Set<string>(SECTORS);

export interface CommandRepository {
  readonly mode: 'local-demo' | 'firebase';
  loadSnapshot(): Promise<CommandStateSnapshot>;
  saveSnapshot(snapshot: CommandStateSnapshot): Promise<void>;
  resetDemoData(): Promise<CommandStateSnapshot>;
}

function getDefaultSnapshot(): CommandStateSnapshot {
  return {
    incidents: structuredClone(INITIAL_INCIDENTS),
    sosReports: structuredClone(INITIAL_SOS_REPORTS),
    rescueTeams: structuredClone(INITIAL_RESCUE_TEAMS),
    reliefCamps: structuredClone(INITIAL_RELIEF_CAMPS),
    riskAssessments: structuredClone(INITIAL_RISK_ASSESSMENTS),
  };
}

class LocalDemoRepository implements CommandRepository {
  readonly mode = 'local-demo' as const;

  async loadSnapshot(): Promise<CommandStateSnapshot> {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const defaults = getDefaultSnapshot();
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
        return defaults;
      }
      const parsed = JSON.parse(raw) as Partial<CommandStateSnapshot>;
      if (!parsed.incidents || !parsed.rescueTeams || !parsed.reliefCamps || !parsed.sosReports) {
        return getDefaultSnapshot();
      }
      const isKeralaSnapshot =
        parsed.incidents.length > 0 &&
        parsed.incidents.every((inc) => VALID_SECTORS.has(inc.sector));
      if (!isKeralaSnapshot) {
        return getDefaultSnapshot();
      }

      const rawAssessments = Array.isArray(parsed.riskAssessments) ? parsed.riskAssessments : [];
      const hasUpgradedSchema =
        rawAssessments.length > 0 &&
        Boolean(rawAssessments[0]?.assessment?.factorBreakdown) &&
        Boolean(rawAssessments[0]?.assessment?.resourceEstimates) &&
        VALID_SECTORS.has(rawAssessments[0].sector);

      return {
        incidents: parsed.incidents as DisasterIncident[],
        sosReports: parsed.sosReports as SosReport[],
        rescueTeams: parsed.rescueTeams as RescueTeam[],
        reliefCamps: parsed.reliefCamps as ReliefCamp[],
        riskAssessments: hasUpgradedSchema
          ? (rawAssessments as RiskAssessmentRecord[])
          : INITIAL_RISK_ASSESSMENTS,
      };
    } catch {
      return getDefaultSnapshot();
    }
  }

  async saveSnapshot(snapshot: CommandStateSnapshot): Promise<void> {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  async resetDemoData(): Promise<CommandStateSnapshot> {
    const defaults = getDefaultSnapshot();
    await this.saveSnapshot(defaults);
    return defaults;
  }
}

/**
 * Factory selecting the active persistence adapter.
 * When Firebase is provisioned via set_up_firebase, swap in FirestoreRepository here.
 */
export function createCommandRepository(): CommandRepository {
  const firebaseCfg = getFirebaseRuntimeConfig();
  if (firebaseCfg) {
    // Future FirestoreRepository adapter hook point
    return new LocalDemoRepository();
  }
  return new LocalDemoRepository();
}
