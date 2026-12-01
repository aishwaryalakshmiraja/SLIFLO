import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  Building2,
  CheckCircle2,
  ClipboardList,
  CloudRain,
  Droplets,
  Info,
  Layers,
  Loader2,
  MapPin,
  Mountain,
  Package,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  Users,
} from 'lucide-react';
import {
  DISTRICT_SUBLOCATIONS,
  KERALA_DISTRICTS,
  getDistrictForSector,
} from '../data/demoData';
import {
  DISASTER_PRONE_ZONES,
  FLOOD_RISK_POLYGONS,
  LANDSLIDE_RISK_POLYGONS,
  OPEN_SOURCE_DATA_SOURCES,
} from '../data/vulnerabilityData';
import { useCommand } from '../context/CommandContext';
import { LeafletDisasterMap } from '../components/LeafletDisasterMap';
import { classifyActiveIncidents, runAiRiskAssessment } from '../services/aiService';
import type {
  DistrictScope,
  HazardType,
  IncidentClassificationItem,
  KeralaDistrict,
  RiskAssessmentRecord,
  RiskTier,
  SeverityLevel,
} from '../types/command';

interface ScenarioPreset {
  label: string;
  district: KeralaDistrict;
  sector: string;
  hazardType: HazardType;
  severityLevel: SeverityLevel;
  affectedPopulation: number;
  environmentalTelemetry: string;
  infrastructureNotes: string;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    label: 'Meppadi Landslide (Wayanad)',
    district: 'Wayanad',
    sector: 'Meppadi / Chooralmala (Wayanad)',
    hazardType: 'Landslide',
    severityLevel: 'Critical',
    affectedPopulation: 1180,
    environmentalTelemetry: '245 mm rainfall in 24h; saturated steep slope (34 deg) triggering debris flow.',
    infrastructureNotes: 'Chooralmala–Mundakkai stream bridge damaged; tea estate quarters isolated.',
  },
  {
    label: 'Cheruthoni Dam Flood (Idukki)',
    district: 'Idukki',
    sector: 'Cheruthoni / Idukki Dam (Idukki)',
    hazardType: 'River / Dam Surge',
    severityLevel: 'Critical',
    affectedPopulation: 940,
    environmentalTelemetry: '215 mm catchment rain; spillway discharge causing 2.4m Periyar valley surge.',
    infrastructureNotes: 'Cheruthoni bus stand and low-lying approach roads flooded.',
  },
  {
    label: 'Munnar Slope Slip (Idukki)',
    district: 'Idukki',
    sector: 'Munnar (Idukki)',
    hazardType: 'Landslide',
    severityLevel: 'High',
    affectedPopulation: 620,
    environmentalTelemetry: '190 mm continuous rain; estate hill-cut slopes above 31 deg showing soil creep.',
    infrastructureNotes: 'NH-85 approach partially blocked by boulders; 33kV feeder poles down.',
  },
  {
    label: 'Kabini River Surge (Wayanad)',
    district: 'Wayanad',
    sector: 'Mananthavady (Wayanad)',
    hazardType: 'Flash Flood',
    severityLevel: 'High',
    affectedPopulation: 780,
    environmentalTelemetry: '175 mm upper basin rain; Kabini tributaries rising 1.7m above bankfull stage.',
    infrastructureNotes: 'Panamaram–Mananthavady bridge submerged; riverbank wards evacuating.',
  },
];

function computeInstantBaseline(params: {
  hazardType: HazardType;
  severityLevel: SeverityLevel;
  affectedPopulation: number;
  sector: string;
}): {
  projectedScore: number;
  projectedTier: RiskTier;
  estShelterBeds: number;
  estWaterLiters: number;
  estPersonnel: number;
} {
  const sevWeight: Record<string, number> = {
    Critical: 46,
    High: 34,
    Medium: 22,
    Moderate: 22,
    Low: 10,
  };
  const hazWeight: Record<HazardType, number> = {
    Landslide: 25,
    'River / Dam Surge': 24,
    'Flash Flood': 22,
    'Slope Collapse': 21,
    'Road Cut-off': 18,
    Wildfire: 17,
  };
  const popScore = Math.min(28, Math.round(Math.log10(Math.max(10, params.affectedPopulation)) * 7.5));
  const locBonus =
    params.sector.includes('Meppadi') ||
    params.sector.includes('Cheruthoni') ||
    params.sector.includes('Munnar')
      ? 5
      : 2;
  const projectedScore = Math.max(
    8,
    Math.min(
      98,
      (sevWeight[params.severityLevel] ?? 22) + (hazWeight[params.hazardType] ?? 18) + popScore + locBonus
    )
  );
  const projectedTier: RiskTier =
    projectedScore >= 75
      ? 'Critical'
      : projectedScore >= 52
        ? 'High'
        : projectedScore >= 30
          ? 'Medium'
          : 'Low';

  return {
    projectedScore,
    projectedTier,
    estShelterBeds: Math.max(20, Math.round(params.affectedPopulation * 0.44)),
    estWaterLiters: Math.max(200, Math.round(params.affectedPopulation * 4)),
    estPersonnel: Math.max(
      8,
      Math.round(params.affectedPopulation / 30) + (params.severityLevel === 'Critical' ? 16 : 8)
    ),
  };
}

function tierColorClasses(tier: RiskTier | string): {
  text: string;
  stroke: string;
  bar: string;
} {
  if (tier === 'Critical') {
    return { text: 'text-red-400', stroke: '#EF4444', bar: 'bg-red-500' };
  }
  if (tier === 'High') {
    return { text: 'text-amber-400', stroke: '#F59E0B', bar: 'bg-amber-500' };
  }
  if (tier === 'Medium') {
    return { text: 'text-sky-400', stroke: '#38BDF8', bar: 'bg-sky-500' };
  }
  return { text: 'text-emerald-400', stroke: '#10B981', bar: 'bg-emerald-500' };
}

export function AiRiskView() {
  const {
    incidents,
    sosReports,
    rescueTeams,
    reliefCamps,
    riskAssessments,
    selectedDistrict,
    setSelectedDistrict,
    saveRiskAssessment,
    dispatchTeamToTarget,
    setActiveSection,
    notify,
  } = useCommand();

  const scopedZones = useMemo(
    () =>
      selectedDistrict === 'All'
        ? DISASTER_PRONE_ZONES
        : DISASTER_PRONE_ZONES.filter((z) => z.district === selectedDistrict),
    [selectedDistrict]
  );

  const scopedIncidents = useMemo(
    () =>
      selectedDistrict === 'All'
        ? incidents
        : incidents.filter((i) => i.district === selectedDistrict),
    [incidents, selectedDistrict]
  );

  const scopedTeams =
    selectedDistrict === 'All'
      ? rescueTeams
      : rescueTeams.filter((t) => t.district === selectedDistrict);
  const scopedCamps =
    selectedDistrict === 'All'
      ? reliefCamps
      : reliefCamps.filter((c) => c.district === selectedDistrict);

  const availableTeams = scopedTeams.filter((t) => t.status === 'Available');
  const standbyPersonnel = availableTeams.reduce((s, t) => s + t.personnelCount, 0);
  const openShelterBeds = scopedCamps.reduce(
    (s, c) => s + Math.max(0, c.maxCapacity - c.currentOccupancy),
    0
  );
  const totalMedicalKits = scopedCamps.reduce(
    (s, c) =>
      s +
      c.supplies
        .filter((item) => item.category === 'Medical')
        .reduce((acc, item) => acc + item.quantity, 0),
    0
  );

  const [labMode, setLabMode] = useState<'vulnerability' | 'lab' | 'classifier'>('vulnerability');

  // Vulnerability System State
  const [selectedZoneId, setSelectedZoneId] = useState<string>(DISASTER_PRONE_ZONES[0].id);
  const [showFloodOverlay, setShowFloodOverlay] = useState(true);
  const [showLandslideOverlay, setShowLandslideOverlay] = useState(true);
  const [completedPreventions, setCompletedPreventions] = useState<Record<string, boolean>>({});

  // Risk Lab State (District -> Sub-location drill-down)
  const initialLabDist: KeralaDistrict = selectedDistrict === 'Idukki' ? 'Idukki' : 'Wayanad';
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [labDistrict, setLabDistrict] = useState<KeralaDistrict>(initialLabDist);
  const [sector, setSector] = useState<string>(DISTRICT_SUBLOCATIONS[initialLabDist][0]);
  const [hazardType, setHazardType] = useState<HazardType>('Landslide');
  const [severityLevel, setSeverityLevel] = useState<SeverityLevel>('Critical');
  const [affectedPopulation, setAffectedPopulation] = useState<number>(1180);
  const [environmentalTelemetry, setEnvironmentalTelemetry] = useState<string>(
    '245 mm rainfall in 24h; saturated hillside slopes above 30 degrees in Western Ghats.'
  );
  const [infrastructureNotes, setInfrastructureNotes] = useState<string>(
    'Single valley bridge and estate approach road blocked by debris.'
  );

  const [activeRecord, setActiveRecord] = useState<RiskAssessmentRecord>(riskAssessments[0]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [classifications, setClassifications] = useState<IncidentClassificationItem[]>([]);
  const [classifying, setClassifying] = useState(false);
  const [classifyError, setClassifyError] = useState<string | null>(null);

  const selectedZone = useMemo(
    () => scopedZones.find((z) => z.id === selectedZoneId) || scopedZones[0] || DISASTER_PRONE_ZONES[0],
    [scopedZones, selectedZoneId]
  );

  const instantPreview = useMemo(
    () =>
      computeInstantBaseline({
        hazardType,
        severityLevel,
        affectedPopulation,
        sector,
      }),
    [affectedPopulation, hazardType, sector, severityLevel]
  );

  const executeAssessment = async (params: {
    sector: string;
    hazardType: HazardType;
    severityLevel: SeverityLevel;
    affectedPopulation: number;
    environmentalTelemetry: string;
    infrastructureNotes: string;
  }) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await runAiRiskAssessment({
        ...params,
        availableUnitsCount: availableTeams.length,
      });

      const newRecord: RiskAssessmentRecord = {
        id: `RISK-${902 + riskAssessments.length}`,
        district: getDistrictForSector(params.sector),
        ...params,
        assessment: result.assessment,
        model: result.model,
        generatedAt: result.generatedAt,
      };

      saveRiskAssessment(newRecord);
      setActiveRecord(newRecord);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run risk analysis right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoadIncident = (incId: string) => {
    setSelectedIncidentId(incId);
    const found = incidents.find((i) => i.id === incId);
    if (!found) return;
    setLabDistrict(found.district);
    setSector(found.sector);
    setHazardType(found.hazardType);
    setSeverityLevel(found.severity);
    setAffectedPopulation(found.affectedCount);
    setInfrastructureNotes(found.description);
  };

  const handleRunPreset = (preset: ScenarioPreset) => {
    setSelectedIncidentId('');
    setLabDistrict(preset.district);
    setSector(preset.sector);
    setHazardType(preset.hazardType);
    setSeverityLevel(preset.severityLevel);
    setAffectedPopulation(preset.affectedPopulation);
    setEnvironmentalTelemetry(preset.environmentalTelemetry);
    setInfrastructureNotes(preset.infrastructureNotes);
    void executeAssessment({
      sector: preset.sector,
      hazardType: preset.hazardType,
      severityLevel: preset.severityLevel,
      affectedPopulation: preset.affectedPopulation,
      environmentalTelemetry: preset.environmentalTelemetry,
      infrastructureNotes: preset.infrastructureNotes,
    });
  };

  const handleRunAssessment = (e: React.FormEvent) => {
    e.preventDefault();
    void executeAssessment({
      sector,
      hazardType,
      severityLevel,
      affectedPopulation,
      environmentalTelemetry,
      infrastructureNotes,
    });
  };

  const handleClassifyAll = async () => {
    setClassifying(true);
    setClassifyError(null);
    try {
      const activeList = scopedIncidents.filter((i) => i.status !== 'Resolved');
      const res = await classifyActiveIncidents(activeList);
      setClassifications(res.classifications);
      notify(`Rated ${res.classifications.length} active emergencies`);
    } catch (err: unknown) {
      setClassifyError(
        err instanceof Error ? err.message : 'Could not rate active emergencies.'
      );
    } finally {
      setClassifying(false);
    }
  };

  const handleApplyRecommendedDispatch = () => {
    const targetInc =
      incidents.find((i) => i.sector === activeRecord.sector && i.status === 'Active') ||
      incidents[0];
    if (!targetInc || availableTeams.length === 0) {
      notify('No rescue teams are free right now.');
      return;
    }
    dispatchTeamToTarget({ teamId: availableTeams[0].id, incidentId: targetInc.id });
  };

  const togglePreventionStep = (key: string) => {
    setCompletedPreventions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const tierStyle = tierColorClasses(activeRecord.assessment.threatClassification);
  const gaugeRadius = 46;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset =
    gaugeCircumference -
    (Math.min(100, Math.max(0, activeRecord.assessment.riskIndex)) / 100) * gaugeCircumference;

  const factorBreakdown = activeRecord.assessment.factorBreakdown || [];
  const resEst = activeRecord.assessment.resourceEstimates;
  const recActions = activeRecord.assessment.recommendedActions || [];

  const classifierCounts = useMemo(() => {
    const counts: Record<RiskTier, number> = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    for (const item of classifications) {
      if (item.classification in counts) {
        counts[item.classification] += 1;
      }
    }
    return counts;
  }, [classifications]);

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <BrainCircuit className="w-4 h-4 text-blue-400 shrink-0" aria-hidden="true" />
            <span>Kerala Vulnerability &amp; Risk Analysis (Idukki &amp; Wayanad)</span>
          </div>
          <p className="text-xs text-slate-400">
            OpenStreetMap hazard zones, Western Ghats landslide &amp; flood risk, local exposure, and AI risk scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#060D1A] border border-slate-800 rounded-lg w-fit shrink-0">
          <button
            type="button"
            onClick={() => setLabMode('vulnerability')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              labMode === 'vulnerability'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Vulnerability Map</span>
          </button>
          <button
            type="button"
            onClick={() => setLabMode('lab')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              labMode === 'lab'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Risk Lab</span>
          </button>
          <button
            type="button"
            onClick={() => setLabMode('classifier')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              labMode === 'classifier'
                ? 'bg-blue-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Rate All Emergencies</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Open-Source Kerala Vulnerability Assessment System */}
      {labMode === 'vulnerability' && (
        <div className="space-y-6">
          {/* Open-Source & Simulated Data Disclosure */}
          <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-slate-300">
              <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong className="text-white">Kerala Open-Source Screening &amp; Simulated Data Notice:</strong>{' '}
                Maps use free OpenStreetMap &amp; Leaflet.js focused exclusively on Idukki and Wayanad (no paid keys). Monsoon rainfall, river surge depth, slope susceptibility, and resident figures are{' '}
                <strong className="text-amber-300">Simulated Demo Data</strong>.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 bg-[#060D1A] border border-slate-800 rounded-lg">
                {(['All', 'Idukki', 'Wayanad'] as DistrictScope[]).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setSelectedDistrict(scope)}
                    className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                      selectedDistrict === scope
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {scope === 'All' ? 'Both Districts' : scope}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('map')}
                className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-blue-300 border border-slate-700 whitespace-nowrap"
              >
                Open Full Map
              </button>
            </div>
          </div>

          {/* Leaflet Map + Landslide & Flood Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-[#0B1426] border border-slate-800/80 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-white">
                    Idukki &amp; Wayanad Landslide &amp; Flood Map
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click any local zone on OpenStreetMap to inspect landslide &amp; flood vulnerability.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLandslideOverlay((v) => !v)}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      showLandslideOverlay
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-[#060D1A] text-slate-400 border border-slate-800'
                    }`}
                  >
                    <Mountain className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Landslide Zones ({LANDSLIDE_RISK_POLYGONS.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFloodOverlay((v) => !v)}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      showFloodOverlay
                        ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                        : 'bg-[#060D1A] text-slate-400 border border-slate-800'
                    }`}
                  >
                    <CloudRain className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Flood Zones ({FLOOD_RISK_POLYGONS.length})</span>
                  </button>
                </div>
              </div>

              <LeafletDisasterMap
                incidents={incidents}
                sosReports={sosReports}
                rescueTeams={rescueTeams}
                reliefCamps={reliefCamps}
                focusDistrict={selectedDistrict}
                layers={{
                  incidents: false,
                  sos: false,
                  teams: false,
                  camps: true,
                  proneZones: true,
                  floodZones: showFloodOverlay,
                  landslideZones: showLandslideOverlay,
                }}
                tileStyle="dark"
                selectedZoneId={selectedZone.id}
                heightClass="h-[360px] sm:h-[420px]"
                onSelectDistrict={(dist) => setSelectedDistrict(dist)}
                onSelectZone={(zoneId) => setSelectedZoneId(zoneId)}
              />

              {/* Selected Kerala Local Area Telemetry Strip (Simulated) */}
              <div className="p-4 bg-[#060D1A] border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="text-slate-400">Elevation</div>
                  <div className="font-mono text-white tabular-nums">{selectedZone.elevationMeters} m</div>
                  <div className="text-[11px] text-slate-500">Above sea level</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-amber-400 font-medium">Slope Steepness</div>
                  <div className="font-mono text-white tabular-nums">{selectedZone.slopeGradientDeg}°</div>
                  <div className="text-[11px] text-slate-500">Hill gradient (Simulated)</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-sky-400 font-medium">24h Rainfall</div>
                  <div className="font-mono text-white tabular-nums">{selectedZone.rainfallForecastMm24h} mm</div>
                  <div className="text-[11px] text-slate-500">Monsoon forecast (Simulated)</div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-blue-400 font-medium">Flood Surge Depth</div>
                  <div className="font-mono text-white tabular-nums">{selectedZone.floodDepthForecastM} m</div>
                  <div className="text-[11px] text-slate-500">Peak valley water (Simulated)</div>
                </div>
              </div>
            </section>

            {/* Right: Sub-location Selector + Landslide vs Flood Comparison */}
            <section className="lg:col-span-5 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Local Area Risk Comparison ({selectedDistrict === 'All' ? 'Idukki & Wayanad' : selectedDistrict})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Select any town or valley below to inspect local landslide, flood &amp; population risk (Simulated).
                </p>
              </div>

              <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                {scopedZones.map((zone) => {
                  const st = tierColorClasses(zone.classification);
                  const isSelected = zone.id === selectedZone.id;
                  return (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => setSelectedZoneId(zone.id)}
                      className={`w-full text-left p-3.5 rounded-lg border transition-colors space-y-2 ${
                        isSelected
                          ? 'bg-blue-600/15 border-blue-500/40'
                          : 'bg-[#060D1A] border-slate-800/80 hover:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-white">{zone.name}</span>
                          <span className="text-[11px] text-slate-400 ml-1.5">· {zone.district}</span>
                        </div>
                        <span className={`font-semibold tabular-nums shrink-0 ${st.text}`}>
                          {zone.classification} · {zone.overallVulnerabilityScore}/100
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-[11px]">
                        <div className="space-y-1">
                          <div className="flex justify-between text-slate-400">
                            <span>Landslide Risk</span>
                            <span className="font-mono text-amber-400 tabular-nums">
                              {zone.landslideRiskScore}%
                            </span>
                          </div>
                          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-amber-500 rounded-full"
                              style={{ width: `${zone.landslideRiskScore}%` }}
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-slate-400">
                            <span>Flood Risk</span>
                            <span className="font-mono text-blue-400 tabular-nums">
                              {zone.floodRiskScore}%
                            </span>
                          </div>
                          <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded-full"
                              style={{ width: `${zone.floodRiskScore}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Selected Area Deep Vulnerability Breakdown */}
          <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/70">
              <div>
                <div className="text-xs text-slate-400">
                  {selectedZone.district}, Kerala · {selectedZone.sector} · Elevation {selectedZone.elevationMeters}m ·{' '}
                  {selectedZone.dataProvenance}
                </div>
                <h2 className="font-display text-lg font-semibold text-white mt-1">
                  {selectedZone.name} —{' '}
                  <span className={tierColorClasses(selectedZone.classification).text}>
                    {selectedZone.classification} Vulnerability ({selectedZone.overallVulnerabilityScore}/100)
                  </span>
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLabDistrict(selectedZone.district);
                  setSector(selectedZone.sector);
                  setHazardType(selectedZone.primaryHazard);
                  setSeverityLevel(selectedZone.severityHint);
                  setAffectedPopulation(selectedZone.vulnerableResidents);
                  setEnvironmentalTelemetry(
                    `Simulated 24h Rainfall ${selectedZone.rainfallForecastMm24h}mm, Slope ${selectedZone.slopeGradientDeg} deg, Flood Depth ${selectedZone.floodDepthForecastM}m.`
                  );
                  setInfrastructureNotes(selectedZone.classificationExplanation);
                  setLabMode('lab');
                }}
                className="min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
              >
                Test This Area in AI Risk Lab
              </button>
            </div>

            {/* Clear Classification Explanation */}
            <div className="p-4 rounded-lg bg-[#060D1A] border border-slate-800/80 space-y-1">
              <div className="text-xs font-semibold text-slate-300">
                Why This Area Is Rated {selectedZone.classification}
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">
                {selectedZone.classificationExplanation}
              </p>
            </div>

            {/* 3-Column Assessment: Population, Infrastructure, Preventive Actions */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Population Vulnerability */}
              <div className="p-4 rounded-xl bg-[#060D1A] border border-slate-800/80 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Users className="w-4 h-4 text-blue-400" aria-hidden="true" />
                  <span>Population Vulnerability</span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-slate-400">Total Residents</div>
                    <div className="font-mono text-lg font-semibold text-white tabular-nums mt-0.5">
                      {selectedZone.totalResidents.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">High-Risk Residents</div>
                    <div className="font-mono text-lg font-semibold text-amber-400 tabular-nums mt-0.5">
                      {selectedZone.vulnerableResidents.toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-400 tabular-nums">
                    <span>Vulnerable Share</span>
                    <span>
                      {Math.round(
                        (selectedZone.vulnerableResidents / selectedZone.totalResidents) * 100
                      )}
                      %
                    </span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-500 rounded-full"
                      style={{
                        width: `${Math.round(
                          (selectedZone.vulnerableResidents / selectedZone.totalResidents) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {selectedZone.populationVulnerabilityNote}
                </p>
              </div>

              {/* Infrastructure Vulnerability */}
              <div className="p-4 rounded-xl bg-[#060D1A] border border-slate-800/80 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Building2 className="w-4 h-4 text-sky-400" aria-hidden="true" />
                    <span>Infrastructure Exposure</span>
                  </div>
                  <span className="font-mono text-xs text-slate-300 tabular-nums">
                    {selectedZone.infrastructureVulnerabilityScore}/100
                  </span>
                </div>

                <div className="space-y-3">
                  {selectedZone.criticalInfrastructure.map((infra) => {
                    const barColor =
                      infra.vulnerabilityScore >= 80
                        ? 'bg-red-500'
                        : infra.vulnerabilityScore >= 60
                          ? 'bg-amber-500'
                          : 'bg-sky-500';
                    return (
                      <div key={infra.name} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-slate-200">{infra.name}</span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {infra.vulnerabilityScore}%
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${infra.vulnerabilityScore}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-400">{infra.statusNote}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Preventive Action Recommendations */}
              <div className="p-4 rounded-xl bg-[#060D1A] border border-slate-800/80 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Preventive Actions</span>
                </div>
                <p className="text-xs text-slate-400">
                  Check off readiness steps to reduce flood, wind, and power loss risks before impact:
                </p>

                <div className="space-y-2.5">
                  {selectedZone.preventiveActions.map((action, idx) => {
                    const key = `${selectedZone.id}-${idx}`;
                    const done = Boolean(completedPreventions[key]);
                    return (
                      <label
                        key={key}
                        className="flex items-start gap-2.5 text-xs cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={done}
                          onChange={() => togglePreventionStep(key)}
                          className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-[#0B1426] text-emerald-500 focus:ring-blue-500"
                        />
                        <span className={done ? 'line-through text-slate-500' : 'text-slate-200 leading-relaxed'}>
                          {action}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Open-Source Data Sources Footer */}
            <div className="pt-4 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {OPEN_SOURCE_DATA_SOURCES.map((src) => (
                <div key={src.name} className="space-y-0.5">
                  <div className="font-medium text-slate-200">{src.name}</div>
                  <div className="text-slate-400">{src.role}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Rate All Active Emergencies */}
      {labMode === 'classifier' && (
        <div className="space-y-6">
          <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Rate Active Emergencies (Low, Medium, High, Critical)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Uses AI to score every ongoing emergency and show what to do first.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleClassifyAll()}
                disabled={classifying}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0"
              >
                {classifying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Rating Emergencies...</span>
                  </>
                ) : (
                  <span>Rate All Now</span>
                )}
              </button>
            </div>

            {classifyError && (
              <div className="p-4 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-300 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>{classifyError}</div>
              </div>
            )}

            {classifications.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800/70">
                {(['Critical', 'High', 'Medium', 'Low'] as const).map((tier) => {
                  const st = tierColorClasses(tier);
                  return (
                    <div
                      key={tier}
                      className="p-3.5 rounded-lg bg-[#060D1A] border border-slate-800/80 flex items-center justify-between"
                    >
                      <span className={`text-xs font-semibold ${st.text}`}>{tier}</span>
                      <span className="font-mono text-lg font-semibold text-white tabular-nums">
                        {classifierCounts[tier]}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {classifications.length === 0 && !classifying ? (
            <section className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-10 text-center space-y-2">
              <Layers className="w-8 h-8 text-blue-400 mx-auto" aria-hidden="true" />
              <h3 className="font-display text-base font-semibold text-white">
                Click &ldquo;Rate All Now&rdquo; to Score Active Emergencies
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Each ongoing emergency will be scored from 1 to 100 and sorted into Low, Medium, High, or Critical priority.
              </p>
            </section>
          ) : (
            <div className="space-y-4">
              {classifications.map((cls) => {
                const inc = incidents.find((i) => i.id === cls.incidentId);
                const st = tierColorClasses(cls.classification);
                return (
                  <article
                    key={cls.incidentId}
                    className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-400">
                          {inc?.hazardType} · {inc?.sector} ·{' '}
                          <span className="tabular-nums">
                            {inc?.affectedCount.toLocaleString()} people affected
                          </span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-white mt-0.5">
                          {inc?.title || cls.incidentId}
                        </h3>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <div className={`text-xs font-semibold ${st.text}`}>
                            {cls.classification} Risk
                          </div>
                          <div className="font-mono text-base font-semibold text-white tabular-nums">
                            {cls.riskIndex}/100
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleLoadIncident(cls.incidentId);
                            setLabMode('lab');
                            if (inc) {
                              void executeAssessment({
                                sector: inc.sector,
                                hazardType: inc.hazardType,
                                severityLevel: inc.severity,
                                affectedPopulation: inc.affectedCount,
                                environmentalTelemetry: 'Current field conditions.',
                                infrastructureNotes: inc.description,
                              });
                            }
                          }}
                          className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap"
                        >
                          Full Details
                        </button>
                      </div>
                    </div>

                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${st.bar}`}
                        style={{ width: `${Math.min(100, Math.max(4, cls.riskIndex))}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-1">
                      <div>
                        <span className="text-slate-400 block mb-1">Why this rating:</span>
                        <p className="text-slate-200 leading-relaxed">{cls.explanation}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 block mb-1">Top Action Needed:</span>
                        <p className="text-blue-300 leading-relaxed">{cls.topAction}</p>
                        <div className="text-slate-300 tabular-nums mt-1">
                          Workers needed: <strong>{cls.estimatedPersonnel}</strong>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Interactive AI Risk Lab */}
      {labMode === 'lab' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Test an Emergency Scenario
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Pick a sample scenario or enter your own details for instant estimates and AI advice.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Quick Examples</div>
              <div className="grid grid-cols-2 gap-2">
                {SCENARIO_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={loading}
                    onClick={() => handleRunPreset(preset)}
                    className="min-h-[40px] text-left px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-[#101E38] border border-slate-800 hover:border-blue-500/40 text-slate-200 transition-colors truncate"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="prefill-incident" className="block text-xs font-medium text-slate-300 mb-1.5">
                Or Pick a Current Emergency
              </label>
              <select
                id="prefill-incident"
                value={selectedIncidentId}
                onChange={(e) => handleLoadIncident(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
              >
                <option value="">Custom Scenario</option>
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.title} ({inc.sector})
                  </option>
                ))}
              </select>
            </div>

            <form onSubmit={handleRunAssessment} className="space-y-4">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="risk-district" className="block text-xs font-medium text-slate-300 mb-1.5">
                      District (Kerala)
                    </label>
                    <select
                      id="risk-district"
                      value={labDistrict}
                      onChange={(e) => {
                        const nextDist = e.target.value as KeralaDistrict;
                        setLabDistrict(nextDist);
                        setSector(DISTRICT_SUBLOCATIONS[nextDist][0]);
                      }}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                    >
                      {KERALA_DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}, Kerala
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="risk-sector" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Local Area
                    </label>
                    <select
                      id="risk-sector"
                      value={sector}
                      onChange={(e) => setSector(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                    >
                      {DISTRICT_SUBLOCATIONS[labDistrict].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="risk-hazard" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Disaster Type
                  </label>
                  <select
                    id="risk-hazard"
                    value={hazardType}
                    onChange={(e) => setHazardType(e.target.value as HazardType)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="Landslide">Landslide</option>
                    <option value="Flash Flood">Flash Flood</option>
                    <option value="River / Dam Surge">River / Dam Surge</option>
                    <option value="Slope Collapse">Slope Collapse</option>
                    <option value="Road Cut-off">Road Cut-off</option>
                    <option value="Wildfire">Wildfire</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="risk-severity" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Severity
                  </label>
                  <select
                    id="risk-severity"
                    value={severityLevel}
                    onChange={(e) => setSeverityLevel(e.target.value as SeverityLevel)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Moderate">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="risk-pop" className="block text-xs font-medium text-slate-300 mb-1.5">
                    People Affected
                  </label>
                  <input
                    id="risk-pop"
                    type="number"
                    min={1}
                    max={500000}
                    value={affectedPopulation}
                    onChange={(e) => setAffectedPopulation(Math.max(1, Number(e.target.value)))}
                    className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="risk-telemetry" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Weather &amp; Conditions
                </label>
                <textarea
                  id="risk-telemetry"
                  rows={2}
                  value={environmentalTelemetry}
                  onChange={(e) => setEnvironmentalTelemetry(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label htmlFor="risk-infra" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Area Details (Roads, Power, Buildings)
                </label>
                <textarea
                  id="risk-infra"
                  rows={2}
                  value={infrastructureNotes}
                  onChange={(e) => setInfrastructureNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="p-3.5 rounded-lg bg-[#060D1A] border border-slate-800/80 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Instant Estimate</span>
                  <span className={`font-semibold ${tierColorClasses(instantPreview.projectedTier).text}`}>
                    {instantPreview.projectedTier} ({instantPreview.projectedScore}/100)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums text-slate-200">
                  <div>
                    <span className="text-slate-400 block font-sans text-[11px]">Workers</span>
                    {instantPreview.estPersonnel}
                  </div>
                  <div>
                    <span className="text-slate-400 block font-sans text-[11px]">Shelter Beds</span>
                    {instantPreview.estShelterBeds.toLocaleString()}
                  </div>
                  <div>
                    <span className="text-slate-400 block font-sans text-[11px]">Water Needed</span>
                    {instantPreview.estWaterLiters.toLocaleString()} L
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white transition-colors"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Analyzing with AI...</span>
                  </>
                ) : (
                  <span>Run AI Risk Analysis</span>
                )}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6 space-y-6">
            {errorMsg && (
              <div className="p-4 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-300 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-red-200">Could Not Complete Analysis</div>
                  <div className="mt-1">{errorMsg}</div>
                </div>
              </div>
            )}

            {loading ? (
              <div className="space-y-5 py-6">
                <div className="h-6 w-52 bg-slate-800/80 rounded animate-pulse" />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="h-36 bg-slate-800/60 rounded-lg animate-pulse" />
                  <div className="md:col-span-2 h-36 bg-slate-800/60 rounded-lg animate-pulse" />
                </div>
                <div className="h-40 bg-slate-800/50 rounded-lg animate-pulse" />
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/70">
                  <div>
                    <div className="text-xs text-slate-400">
                      {activeRecord.sector} · {activeRecord.hazardType} ·{' '}
                      <span className="tabular-nums">
                        {activeRecord.affectedPopulation.toLocaleString()} people affected
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-semibold text-white mt-1">
                      <span className={tierStyle.text}>
                        {activeRecord.assessment.threatClassification}
                      </span>{' '}
                      Risk Result
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyRecommendedDispatch}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Truck className="w-4 h-4" aria-hidden="true" />
                    <span>Send Nearest Rescue Team</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  <div className="md:col-span-4 p-4 rounded-xl bg-[#060D1A] border border-slate-800/80 flex flex-col items-center text-center space-y-2">
                    <svg viewBox="0 0 120 120" className="w-28 h-28">
                      <circle cx="60" cy="60" r={gaugeRadius} fill="none" stroke="#1E293B" strokeWidth="10" />
                      <circle
                        cx="60"
                        cy="60"
                        r={gaugeRadius}
                        fill="none"
                        stroke={tierStyle.stroke}
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={gaugeCircumference}
                        strokeDashoffset={gaugeOffset}
                        transform="rotate(-90 60 60)"
                      />
                      <text
                        x="60"
                        y="58"
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="24"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {activeRecord.assessment.riskIndex}
                      </text>
                      <text
                        x="60"
                        y="75"
                        textAnchor="middle"
                        fill="#94A3B8"
                        fontSize="10"
                        fontFamily="Public Sans, sans-serif"
                      >
                        out of 100
                      </text>
                    </svg>
                    <div className={`text-sm font-semibold ${tierStyle.text}`}>
                      {activeRecord.assessment.threatClassification} Level
                    </div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      Act within {activeRecord.assessment.escalationWindowHours} hrs
                    </div>
                  </div>

                  <div className="md:col-span-8 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-200">What Drives This Score</span>
                      <span className="text-blue-400 tabular-nums">
                        Safe zone: {activeRecord.assessment.evacuationRadiusKm} km away
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {factorBreakdown.map((item) => {
                        const barStyle =
                          item.score >= 75
                            ? 'bg-red-500'
                            : item.score >= 55
                              ? 'bg-amber-500'
                              : item.score >= 35
                                ? 'bg-sky-500'
                                : 'bg-emerald-500';
                        return (
                          <div key={item.factor} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-200">{item.factor}</span>
                              <span className="font-mono text-slate-300 tabular-nums">
                                {item.score}/100
                              </span>
                            </div>
                            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barStyle}`}
                                style={{ width: `${Math.min(100, item.score)}%` }}
                              />
                            </div>
                            <p className="text-xs text-slate-400">{item.explanation}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#060D1A] border border-slate-800/80 space-y-1.5">
                  <div className="text-xs font-semibold text-slate-300">Summary &amp; Reason</div>
                  <p className="text-sm text-white leading-relaxed">
                    {activeRecord.assessment.executiveSummary}
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {activeRecord.assessment.classificationRationale}
                  </p>
                </div>

                {resEst && (
                  <div className="space-y-3 pt-2 border-t border-slate-800/70">
                    <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-blue-400" aria-hidden="true" />
                      <span>Estimated Supplies &amp; Workers Needed</span>
                    </h3>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800/80">
                        <div className="text-xs text-slate-400 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                          <span>Workers</span>
                        </div>
                        <div className="font-mono text-lg font-semibold text-white tabular-nums mt-1">
                          {resEst.rescuePersonnelRequired}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {standbyPersonnel} ready now
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800/80">
                        <div className="text-xs text-slate-400">First Aid Kits</div>
                        <div className="font-mono text-lg font-semibold text-white tabular-nums mt-1">
                          {resEst.medicalKitsRequired}
                        </div>
                        <div className="text-[11px] text-emerald-400 tabular-nums">
                          {totalMedicalKits} in stock
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800/80">
                        <div className="text-xs text-slate-400 flex items-center gap-1">
                          <Droplets className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                          <span>Clean Water</span>
                        </div>
                        <div className="font-mono text-lg font-semibold text-white tabular-nums mt-1">
                          {resEst.potableWaterLiters.toLocaleString()} L
                        </div>
                        <div className="text-[11px] text-slate-400">For 48 hours</div>
                      </div>

                      <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800/80">
                        <div className="text-xs text-slate-400">Shelter Beds</div>
                        <div className="font-mono text-lg font-semibold text-white tabular-nums mt-1">
                          {resEst.emergencyShelterBeds.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-sky-400 tabular-nums">
                          {openShelterBeds.toLocaleString()} open
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800/80">
                        <div className="text-xs text-slate-400">Vehicles</div>
                        <div className="font-mono text-lg font-semibold text-white tabular-nums mt-1">
                          {resEst.transportVehiclesRequired}
                        </div>
                        <div className="text-[11px] text-slate-400">Boats &amp; trucks</div>
                      </div>
                    </div>
                  </div>
                )}

                {recActions.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-slate-800/70">
                    <h3 className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <ClipboardList className="w-4 h-4" aria-hidden="true" />
                      <span>Recommended Emergency Actions</span>
                    </h3>
                    <div className="divide-y divide-slate-800/60 border border-slate-800/80 rounded-lg bg-[#060D1A]">
                      {recActions.map((act, idx) => {
                        const prioColor =
                          act.priority === 'Immediate'
                            ? 'text-red-400'
                            : act.priority === 'Short-Term'
                              ? 'text-amber-400'
                              : 'text-sky-400';
                        return (
                          <div
                            key={idx}
                            className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className={`font-semibold ${prioColor}`}>{act.priority}</span>
                                <span aria-hidden="true" className="text-slate-600">·</span>
                                <span className="text-slate-400">{act.ownerRole}</span>
                              </div>
                              <div className="text-sm text-slate-100 leading-relaxed">{act.action}</div>
                            </div>
                            <span className="font-mono text-slate-400 tabular-nums shrink-0">
                              {act.timeframe}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-800/70">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                      <span>Watch Out For</span>
                    </h3>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {activeRecord.assessment.threatVectors.map((vec, i) => (
                        <li key={i} className="leading-relaxed">
                          • {vec}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Teams Needed</span>
                    </h3>
                    <ul className="space-y-2 text-xs text-slate-300">
                      {activeRecord.assessment.recommendedUnits.map((u, idx) => (
                        <li key={idx} className="leading-relaxed">
                          <strong className="text-white">
                            {u.quantity}x {u.unitType}:
                          </strong>{' '}
                          {u.rationale}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
