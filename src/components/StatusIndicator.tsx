import { AlertOctagon, AlertTriangle, CheckCircle2, Clock, Radio, ShieldAlert } from 'lucide-react';
import type { CampStatus, IncidentStatus, SeverityLevel, SosStatus, TeamStatus } from '../types/command';

export function SeverityText({ level }: { level: SeverityLevel }) {
  const styles: Record<SeverityLevel, { text: string; label: string; icon: typeof AlertOctagon }> = {
    Critical: { text: 'text-red-400', label: 'Critical', icon: AlertOctagon },
    High: { text: 'text-amber-400', label: 'High', icon: AlertTriangle },
    Moderate: { text: 'text-sky-400', label: 'Medium', icon: ShieldAlert },
    Low: { text: 'text-slate-300', label: 'Low', icon: Clock },
  };
  const { text, label, icon: Icon } = styles[level];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function IncidentStatusText({ status }: { status: IncidentStatus }) {
  const label =
    status === 'Active'
      ? 'Happening Now'
      : status === 'Contained'
        ? 'Under Control'
        : status === 'Monitoring'
          ? 'Watching'
          : 'Resolved';
  const color =
    status === 'Active'
      ? 'text-red-400'
      : status === 'Contained'
        ? 'text-amber-400'
        : status === 'Monitoring'
          ? 'text-sky-400'
          : 'text-emerald-400';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <span
        className={`w-1.5 h-1.5 rounded-xs shrink-0 ${
          status === 'Active'
            ? 'bg-red-400'
            : status === 'Contained'
              ? 'bg-amber-400'
              : status === 'Monitoring'
                ? 'bg-sky-400'
                : 'bg-emerald-400'
        }`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export function SosStatusText({ status }: { status: SosStatus }) {
  const map: Record<SosStatus, { color: string; label: string; icon: typeof Radio }> = {
    Unassigned: { color: 'text-red-400', label: 'Waiting for Help', icon: AlertOctagon },
    Verified: { color: 'text-amber-400', label: 'Confirmed', icon: ShieldAlert },
    Dispatched: { color: 'text-blue-400', label: 'Team Sent', icon: Radio },
    Rescued: { color: 'text-emerald-400', label: 'Rescued', icon: CheckCircle2 },
  };
  const { color, label, icon: Icon } = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function TeamStatusText({ status }: { status: TeamStatus }) {
  const label =
    status === 'Available'
      ? 'Ready'
      : status === 'En Route'
        ? 'On the Way'
        : status === 'On Scene'
          ? 'Helping Now'
          : 'Restocking';
  const color =
    status === 'Available'
      ? 'text-emerald-400'
      : status === 'En Route'
        ? 'text-blue-400'
        : status === 'On Scene'
          ? 'text-amber-400'
          : 'text-slate-400';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${color}`}>
      <span
        className={`w-1.5 h-1.5 rounded-xs shrink-0 ${
          status === 'Available'
            ? 'bg-emerald-400'
            : status === 'En Route'
              ? 'bg-blue-400'
              : status === 'On Scene'
                ? 'bg-amber-400'
                : 'bg-slate-400'
        }`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}

export function CampStatusText({ status }: { status: CampStatus }) {
  const label = status === 'Full' ? 'Full' : status === 'Near Capacity' ? 'Almost Full' : 'Open';
  const color =
    status === 'Full'
      ? 'text-red-400'
      : status === 'Near Capacity'
        ? 'text-amber-400'
        : 'text-emerald-400';

  return <span className={`text-xs font-medium whitespace-nowrap ${color}`}>{label}</span>;
}

export function formatTimeAgo(isoString: string): string {
  const ts = new Date(isoString).getTime();
  if (Number.isNaN(ts)) return 'Recent';
  const diffMins = Math.max(0, Math.round((new Date('2026-11-30T20:25:00Z').getTime() - ts) / 60000));
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m ago` : `${hrs}h ago`;
}
