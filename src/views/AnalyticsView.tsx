import { useMemo, useState } from 'react';
import { ArrowLeft, Download, Search } from 'lucide-react';
import { ANALYTICS_TRENDS } from '../data/demoData';
import { useCommand } from '../context/CommandContext';
import { IncidentStatusText, SeverityText } from '../components/StatusIndicator';

export function AnalyticsView() {
  const { incidents, sosReports, rescueTeams, selectedDistrict, notify, setActiveSection } =
    useCommand();
  const [timeframe, setTimeframe] = useState<'24H' | '7D' | '30D'>('7D');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [hazardFilter, setHazardFilter] = useState<string>('All');

  const scopedIncidents = useMemo(
    () =>
      selectedDistrict === 'All'
        ? incidents
        : incidents.filter((i) => i.district === selectedDistrict),
    [incidents, selectedDistrict]
  );

  const trendSeries = ANALYTICS_TRENDS[timeframe];
  const maxSos = Math.max(...trendSeries.map((p) => p.sosSignals), 10);
  const maxLatency = Math.max(...trendSeries.map((p) => p.avgResponseMinutes), 10);

  const hazardBreakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const inc of scopedIncidents) {
      counts[inc.hazardType] = (counts[inc.hazardType] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [scopedIncidents]);

  const filteredLedger = useMemo(() => {
    return scopedIncidents.filter((inc) => {
      if (hazardFilter !== 'All' && inc.hazardType !== hazardFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          inc.id.toLowerCase().includes(q) ||
          inc.title.toLowerCase().includes(q) ||
          inc.district.toLowerCase().includes(q) ||
          inc.sector.toLowerCase().includes(q) ||
          inc.hazardType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [hazardFilter, scopedIncidents, searchTerm]);

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Title',
      'Hazard',
      'Severity',
      'Status',
      'Sector',
      'Affected',
      'Evacuated',
      'ReportedAt',
    ];
    const rows = filteredLedger.map((i) => [
      i.id,
      `"${i.title.replace(/"/g, '""')}"`,
      i.hazardType,
      i.severity,
      i.status,
      i.sector,
      String(i.affectedCount),
      String(i.evacuatedCount),
      i.reportedAt,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resq-ai-incidents-${timeframe.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${filteredLedger.length} incident records to CSV`);
  };

  const avgResponse = (
    trendSeries.reduce((s, p) => s + p.avgResponseMinutes, 0) / trendSeries.length
  ).toFixed(1);
  const totalRescuedSos = sosReports.filter((s) => s.status === 'Rescued').length;
  const avgReadiness = Math.round(
    rescueTeams.reduce((s, t) => s + t.readinessPercent, 0) / Math.max(1, rescueTeams.length)
  );

  return (
    <div className="space-y-6">
      {/* Analytics Top Controls & Metrics */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#0B1426] hover:bg-slate-800 text-slate-200 border border-slate-700 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </button>
          <div className="flex items-center gap-1 p-1 bg-[#0B1426] border border-slate-800/80 rounded-lg w-fit">
          {(['24H', '7D', '30D'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => {
                setTimeframe(tf);
                setHoveredIdx(null);
              }}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                timeframe === tf
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-[#0B1426] hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors w-fit"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export CSV Ledger</span>
        </button>
      </div>

      {/* KPI Summary Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5">
          <div className="text-xs text-slate-400">Mean Dispatch Response ({timeframe})</div>
          <div className="font-mono text-2xl font-semibold text-blue-400 tabular-nums mt-1">
            {avgResponse} <span className="text-xs text-slate-400 font-normal">min</span>
          </div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5">
          <div className="text-xs text-slate-400">Fleet Operational Readiness</div>
          <div className="font-mono text-2xl font-semibold text-emerald-400 tabular-nums mt-1">
            {avgReadiness}%
          </div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5">
          <div className="text-xs text-slate-400">Completed SOS Extractions</div>
          <div className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
            {totalRescuedSos} <span className="text-xs text-slate-400 font-normal">of {sosReports.length}</span>
          </div>
        </div>
      </section>

      {/* Charts Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Dual Trend SVG Chart */}
        <section className="xl:col-span-8 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 lg:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                SOS Volume & Response Latency
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Hover bars to inspect interval telemetry
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" />
                SOS Signals
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" />
                Avg Response (min)
              </span>
            </div>
          </div>

          <div className="relative">
            <svg viewBox="0 0 640 220" className="w-full h-56 overflow-visible">
              {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                const y = 180 - frac * 145;
                return (
                  <line
                    key={idx}
                    x1="36"
                    y1={y}
                    x2="620"
                    y2={y}
                    stroke="rgba(148, 163, 184, 0.1)"
                    strokeWidth="1"
                  />
                );
              })}

              {trendSeries.map((pt, idx) => {
                const slotWidth = 560 / trendSeries.length;
                const cx = 56 + idx * slotWidth + slotWidth / 2;
                const barH = (pt.sosSignals / maxSos) * 140;
                const isHovered = hoveredIdx === idx;

                return (
                  <g
                    key={pt.label}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - 18}
                      y={180 - barH}
                      width="36"
                      height={barH}
                      rx="4"
                      fill={isHovered ? '#60A5FA' : '#2563EB'}
                      fillOpacity={isHovered ? 0.95 : 0.72}
                    />
                    <text
                      x={cx}
                      y="202"
                      textAnchor="middle"
                      fill="#94A3B8"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* Response Latency Polyline */}
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2.2"
                points={trendSeries
                  .map((pt, idx) => {
                    const slotWidth = 560 / trendSeries.length;
                    const cx = 56 + idx * slotWidth + slotWidth / 2;
                    const py = 180 - (pt.avgResponseMinutes / maxLatency) * 135;
                    return `${cx},${py}`;
                  })
                  .join(' ')}
              />
              {trendSeries.map((pt, idx) => {
                const slotWidth = 560 / trendSeries.length;
                const cx = 56 + idx * slotWidth + slotWidth / 2;
                const py = 180 - (pt.avgResponseMinutes / maxLatency) * 135;
                return (
                  <circle
                    key={`dot-${pt.label}`}
                    cx={cx}
                    cy={py}
                    r={hoveredIdx === idx ? 5 : 3.5}
                    fill="#F59E0B"
                    stroke="#0B1426"
                    strokeWidth="1.5"
                  />
                );
              })}
            </svg>

            {hoveredIdx !== null && trendSeries[hoveredIdx] && (
              <div className="mt-2 px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-800 text-xs flex flex-wrap items-center justify-between gap-4 tabular-nums">
                <span className="font-mono text-white font-medium">
                  Interval: {trendSeries[hoveredIdx].label}
                </span>
                <span className="text-blue-400 font-mono">
                  SOS: {trendSeries[hoveredIdx].sosSignals}
                </span>
                <span className="text-amber-400 font-mono">
                  Avg Response: {trendSeries[hoveredIdx].avgResponseMinutes} min
                </span>
                <span className="text-emerald-400 font-mono">
                  Evacuees Assisted: {trendSeries[hoveredIdx].evacueesAssisted.toLocaleString()}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Hazard Breakdown */}
        <section className="xl:col-span-4 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 lg:p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Hazard Distribution
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Active and historical incident mix
            </p>
          </div>
          <div className="space-y-4 pt-2">
            {hazardBreakdown.map(([hazard, count]) => {
              const pct = Math.round((count / Math.max(1, scopedIncidents.length)) * 100);
              return (
                <div key={hazard} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-200 font-medium">{hazard}</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Incident History Ledger Table */}
      <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Kerala Incident Command Ledger {selectedDistrict !== 'All' ? `(${selectedDistrict})` : '(Idukki & Wayanad)'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {filteredLedger.length} records displayed · Simulated Demo Data
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter by hazard type"
              value={hazardFilter}
              onChange={(e) => setHazardFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-[#060D1A] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
            >
              <option value="All">All Hazards</option>
              <option value="Landslide">Landslide</option>
              <option value="Flash Flood">Flash Flood</option>
              <option value="River / Dam Surge">River / Dam Surge</option>
              <option value="Slope Collapse">Slope Collapse</option>
              <option value="Road Cut-off">Road Cut-off</option>
              <option value="Wildfire">Wildfire</option>
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter ledger..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#060D1A] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-[#081020]">
                <th className="py-3 px-4 font-medium">Incident ID</th>
                <th className="py-3 px-4 font-medium">Event Title</th>
                <th className="py-3 px-4 font-medium">Hazard</th>
                <th className="py-3 px-4 font-medium">Sector</th>
                <th className="py-3 px-4 font-medium">Severity</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Exposed</th>
                <th className="py-3 px-4 font-medium text-right">Evacuated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-xs">
              {filteredLedger.map((inc) => (
                <tr key={inc.id} className="hover:bg-slate-900/40 transition-colors">
                  <td className="py-3 px-4 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                    {inc.id}
                  </td>
                  <td className="py-3 px-4 font-medium text-white">{inc.title}</td>
                  <td className="py-3 px-4 text-slate-300 whitespace-nowrap">{inc.hazardType}</td>
                  <td className="py-3 px-4 text-slate-400 whitespace-nowrap">{inc.sector}</td>
                  <td className="py-3 px-4">
                    <SeverityText level={inc.severity} />
                  </td>
                  <td className="py-3 px-4">
                    <IncidentStatusText status={inc.status} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-200 tabular-nums">
                    {inc.affectedCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-400 tabular-nums">
                    {inc.evacuatedCount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
