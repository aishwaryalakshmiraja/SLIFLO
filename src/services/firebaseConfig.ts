/**
 * Firebase Integration Configuration Blueprint
 *
 * Structured to enable seamless migration from the LocalDemoAdapter
 * to Cloud Firestore + Firebase Auth without modifying UI components.
 */

export const FIRESTORE_COLLECTIONS = {
  INCIDENTS: 'incidents',
  SOS_REPORTS: 'sos_reports',
  RESCUE_TEAMS: 'rescue_teams',
  RELIEF_CAMPS: 'relief_camps',
  RISK_ASSESSMENTS: 'risk_assessments',
  DISPATCH_AUDIT_LOG: 'dispatch_audit_log',
} as const;

export interface FirebaseEnvironmentConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
}

export function getFirebaseRuntimeConfig(): FirebaseEnvironmentConfig | null {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  if (!projectId || !apiKey) {
    return null;
  }
  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
}
