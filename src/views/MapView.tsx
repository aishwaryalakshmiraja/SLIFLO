import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Compass,
  Crosshair,
  Eye,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  Navigation,
  Route,
  Satellite,
  Search,
  Send,
  ShieldAlert,
  Tent,
  Trees,
  Users,
  X,
} from 'lucide-react';
import {
  DISTRICT_SUBLOCATIONS,
  KERALA_DISTRICTS,
  SECTOR_PRESET_COORDS,
  buildKeralaGeoPoint,
  getDistrictForSector,
} from '../data/demoData';
import { DISASTER_PRONE_ZONES, type DisasterProneZone } from '../data/vulnerabilityData';
import { useCommand } from '../context/CommandContext';
import {
  LeafletDisasterMap,
  type MapLayerVisibility,
  type NearbyMapMarker,
} from '../components/LeafletDisasterMap';
import { StreetImageryViewer } from '../components/StreetImageryViewer';
import {
  exploreKeralaLocation,
  fetchKeralaStreetCoverage,
  searchKeralaLocations,
  type GeoExploreResult,
  type GeoSearchResult,
  type StreetImageryItem,
} from '../services/geoService';
import type {
  DisasterIncident,
  DistrictScope,
  HazardType,
  KeralaDistrict,
  ReliefCamp,
  RescueTeam,
  SeverityLevel,
  SosReport,
} from '../types/command';
import {
  CampStatusText,
  IncidentStatusText,
  SeverityText,
  SosStatusText,
  TeamStatusText,
} from '../components/StatusIndicator';

export function MapView() {
  const {
    incidents,
    sosReports,
    rescueTeams,
    reliefCamps,
    selectedDistrict,
    setSelectedDistrict,
    selectedMapTargetId,
    setSelectedMapTargetId,
    dispatchTeamToTarget,
    createIncident,
    updateIncidentStatus,
    updateSosStatus,
    setActiveSection,
  } = useCommand();

  const [tileStyle, setTileStyle] = useState<'dark' | 'osm' | 'satellite'>('dark');
  const [satelliteLabels, setSatelliteLabels] = useState(true);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedLocality, setSelectedLocality] = useState<string>('');
  const [focusPoint, setFocusPoint] = useState<{ lat: number; lng: number; zoom?: number } | null>(
    null
  );
  const [layers, setLayers] = useState<MapLayerVisibility>({
    incidents: true,
    sos: true,
    teams: true,
    camps: true,
    proneZones: true,
    floodZones: true,
    landslideZones: true,
  });

  // Google Maps-style Search & Location Exploration State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);

  const [showStreetCoverage, setShowStreetCoverage] = useState(false);
  const [streetCoveragePoints, setStreetCoveragePoints] = useState<StreetImageryItem[]>([]);
  const [exploreCoords, setExploreCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [exploreData, setExploreData] = useState<GeoExploreResult | null>(null);
  const [exploring, setExploring] = useState(false);
  const [exploreError, setExploreError] = useState<string | null>(null);
  const [explorerTab, setExplorerTab] = useState<'surroundings' | 'street'>('surroundings');
  const exploreAbortRef = useRef<AbortController | null>(null);

  // Pin New Emergency State
  const [pinMode, setPinMode] = useState(false);
  const [draftPin, setDraftPin] = useState<{ lat: number; lng: number } | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newHazard, setNewHazard] = useState<HazardType>('Landslide');
  const [newSeverity, setNewSeverity] = useState<SeverityLevel>('High');
  const [newDistrict, setNewDistrict] = useState<KeralaDistrict>('Idukki');
  const [newSector, setNewSector] = useState<string>(DISTRICT_SUBLOCATIONS.Idukki[0]);
  const [newAffected, setNewAffected] = useState(120);
  const [newDesc, setNewDesc] = useState('');

  const availableTeams = useMemo(
    () => rescueTeams.filter((t) => t.status === 'Available'),
    [rescueTeams]
  );

  const localityOptions = useMemo(() => {
    if (selectedDistrict === 'Idukki') return [...DISTRICT_SUBLOCATIONS.Idukki];
    if (selectedDistrict === 'Wayanad') return [...DISTRICT_SUBLOCATIONS.Wayanad];
    return [...DISTRICT_SUBLOCATIONS.Idukki, ...DISTRICT_SUBLOCATIONS.Wayanad];
  }, [selectedDistrict]);

  const selectedZone = useMemo(
    () => DISASTER_PRONE_ZONES.find((z) => z.id === selectedZoneId) || null,
    [selectedZoneId]
  );

  const selectedEntity = useMemo(() => {
    if (!selectedMapTargetId) return null;
    const inc = incidents.find((i) => i.id === selectedMapTargetId);
    if (inc) return { kind: 'incident' as const, data: inc };
    const sos = sosReports.find((s) => s.id === selectedMapTargetId);
    if (sos) return { kind: 'sos' as const, data: sos };
    const team = rescueTeams.find((t) => t.id === selectedMapTargetId);
    if (team) return { kind: 'team' as const, data: team };
    const camp = reliefCamps.find((c) => c.id === selectedMapTargetId);
    if (camp) return { kind: 'camp' as const, data: camp };
    return null;
  }, [incidents, reliefCamps, rescueTeams, selectedMapTargetId, sosReports]);

  // Debounced OpenStreetMap location search within Idukki & Wayanad
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchKeralaLocations(searchQuery, selectedDistrict, controller.signal);
        setSearchResults(res);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
      } finally {
        setSearching(false);
      }
    }, searchQuery.trim() ? 280 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedDistrict]);

  // Load real Panoramax street imagery coverage points when Street View mode is active
  useEffect(() => {
    if (!showStreetCoverage) return;
    const controller = new AbortController();
    fetchKeralaStreetCoverage(selectedDistrict, controller.signal)
      .then((pts) => setStreetCoveragePoints(pts))
      .catch(() => {
        // Ignore cancelled fetch
      });
    return () => controller.abort();
  }, [selectedDistrict, showStreetCoverage]);

  const inspectCoordinates = async (
    lat: number,
    lng: number,
    options?: { zoom?: number; openTab?: 'surroundings' | 'street'; syncDistrict?: boolean }
  ) => {
    if (exploreAbortRef.current) {
      exploreAbortRef.current.abort();
    }
    const controller = new AbortController();
    exploreAbortRef.current = controller;

    setSelectedMapTargetId(null);
    setSelectedZoneId(null);
    setExploreCoords({ lat, lng });
    setExploring(true);
    setExploreError(null);
    if (options?.openTab) {
      setExplorerTab(options.openTab);
    }
    if (options?.zoom) {
      setFocusPoint({ lat, lng, zoom: options.zoom });
    }

    try {
      const data = await exploreKeralaLocation(lat, lng, controller.signal);
      setExploreData(data);
      if (options?.syncDistrict && data.district) {
        setSelectedDistrict(data.district);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setExploreError(err instanceof Error ? err.message : 'Unable to explore this location.');
    } finally {
      setExploring(false);
    }
  };

  const nearbyMarkers: NearbyMapMarker[] = useMemo(() => {
    if (!exploreData) return [];
    return [
      ...exploreData.buildings.slice(0, 6).map((b) => ({
        name: b.name,
        kind: `${b.category} (${b.distanceMeters}m)`,
        lat: b.lat,
        lng: b.lng,
      })),
      ...exploreData.roads.slice(0, 4).map((r) => ({
        name: r.name,
        kind: `Road · ${r.kind} (${r.distanceMeters}m)`,
        lat: r.lat,
        lng: r.lng,
      })),
    ];
  }, [exploreData]);

  const toggleLayer = (key: keyof MapLayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDistrictScopeSelect = (dist: DistrictScope) => {
    setSelectedDistrict(dist);
    setSelectedLocality('');
    setFocusPoint(null);
    setSelectedMapTargetId(null);
    setSelectedZoneId(null);
    setExploreCoords(null);
    setExploreData(null);
  };

  const handleJumpToLocality = (locality: string) => {
    setSelectedLocality(locality);
    if (!locality) {
      setFocusPoint(null);
      return;
    }
    const dist = getDistrictForSector(locality);
    setSelectedDistrict(dist);
    const coords = SECTOR_PRESET_COORDS[locality];
    if (coords) {
      void inspectCoordinates(coords.lat, coords.lng, { zoom: 14, openTab: 'surroundings' });
    }
  };

  const handleSelectSearchResult = (item: GeoSearchResult) => {
    setSearchQuery(item.name);
    setSearchOpen(false);
    setSelectedDistrict(item.district);
    void inspectCoordinates(item.lat, item.lng, {
      zoom: 15,
      openTab: showStreetCoverage ? 'street' : 'surroundings',
    });
  };

  const handleToggleStreetViewMode = () => {
    const next = !showStreetCoverage;
    setShowStreetCoverage(next);
    if (next) {
      setExplorerTab('street');
      if (!exploreCoords && selectedEntity) {
        const c = selectedEntity.data.coordinates;
        void inspectCoordinates(c.lat, c.lng, { zoom: 15, openTab: 'street' });
      } else if (!exploreCoords && selectedZone) {
        void inspectCoordinates(selectedZone.center[0], selectedZone.center[1], {
          zoom: 14,
          openTab: 'street',
        });
      }
    }
  };

  const handleDistrictPinChange = (dist: KeralaDistrict) => {
    setNewDistrict(dist);
    setNewSector(DISTRICT_SUBLOCATIONS[dist][0]);
  };

  const handleStartEmergencyPinHere = (lat: number, lng: number, distHint?: KeralaDistrict | null) => {
    const dist = distHint || (selectedDistrict === 'Wayanad' ? 'Wayanad' : 'Idukki');
    setNewDistrict(dist);
    setNewSector(DISTRICT_SUBLOCATIONS[dist][0]);
    setDraftPin({ lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) });
    setPinMode(false);
  };

  const handleCreatePinIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftPin || !newTitle.trim()) return;

    const created = createIncident({
      title: newTitle,
      hazardType: newHazard,
      severity: newSeverity,
      sector: newSector,
      locationLabel: `${newSector} (${draftPin.lat}, ${draftPin.lng})`,
      coordinates: buildKeralaGeoPoint(draftPin.lat, draftPin.lng),
      affectedCount: newAffected,
      description: newDesc,
    });
    setDraftPin(null);
    setExploreCoords(null);
    setExploreData(null);
    setNewTitle('');
    setNewDesc('');
    setSelectedZoneId(null);
    setSelectedMapTargetId(created.id);
  };

  return (
    <div className="space-y-4">
      {/* Top Google Maps-Style Search, View Modes & Controls Bar */}
      <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-3.5 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Left: Back + Live Kerala Location Search */}
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setActiveSection('overview')}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-slate-200 border border-slate-700 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>

            {/* Search exact locations in Idukki & Wayanad */}
            <div className="relative flex-1 min-w-[230px] max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search any town, road, dam or hospital in Idukki / Wayanad..."
                aria-label="Search exact location in Idukki or Wayanad, Kerala"
                className="w-full min-h-[40px] pl-9 pr-8 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
              {searching && (
                <Loader2
                  className="w-3.5 h-3.5 text-blue-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
              )}

              {searchOpen && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-[#091224] border border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-72 overflow-y-auto">
                  <div className="px-3 py-1.5 bg-[#060D1A] border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Kerala Locations (Idukki &amp; Wayanad)</span>
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <div className="divide-y divide-slate-800/70">
                    {searchResults.map((res) => (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => handleSelectSearchResult(res)}
                        className="w-full text-left px-3 py-2.5 hover:bg-blue-600/15 transition-colors flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{res.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{res.displayName}</div>
                        </div>
                        <span className="text-[11px] font-medium text-blue-400 shrink-0">
                          {res.district}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Map View / Satellite View / Street View + District & Pin Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Map / Satellite Switcher */}
            <div className="flex items-center p-0.5 rounded-lg bg-[#060D1A] border border-slate-800">
              <button
                type="button"
                onClick={() => setTileStyle('dark')}
                className={`min-h-[34px] px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  tileStyle === 'dark' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Dark Map
              </button>
              <button
                type="button"
                onClick={() => setTileStyle('osm')}
                className={`min-h-[34px] px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  tileStyle === 'osm' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Street Map
              </button>
              <button
                type="button"
                onClick={() => setTileStyle('satellite')}
                className={`min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  tileStyle === 'satellite'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Satellite className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Satellite</span>
              </button>
            </div>

            {tileStyle === 'satellite' && (
              <button
                type="button"
                onClick={() => setSatelliteLabels((v) => !v)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  satelliteLabels
                    ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                    : 'bg-[#060D1A] text-slate-400 border-slate-800'
                }`}
              >
                Labels {satelliteLabels ? 'On' : 'Off'}
              </button>
            )}

            {/* 360° / Public Street View Mode */}
            <button
              type="button"
              onClick={handleToggleStreetViewMode}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                showStreetCoverage
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                  : 'bg-[#060D1A] text-slate-300 hover:text-white border-slate-700'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>360° Street View</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPinMode((v) => !v);
                setDraftPin(null);
              }}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                pinMode
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-blue-600 hover:bg-blue-500 text-white'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{pinMode ? 'Click Map to Pin' : 'Pin Emergency'}</span>
            </button>
          </div>
        </div>

        {/* Second Row: District Focus + Local Area Jump + Layer Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 mr-1">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Layers:</span>
            </span>
            {(
              [
                { key: 'incidents', label: 'Emergencies' },
                { key: 'sos', label: 'SOS Alerts' },
                { key: 'teams', label: 'Rescue Teams' },
                { key: 'camps', label: 'Relief Centers' },
                { key: 'proneZones', label: 'Prone Areas' },
                { key: 'floodZones', label: 'Flood Risk' },
                { key: 'landslideZones', label: 'Landslide Zones' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleLayer(item.key)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  layers[item.key]
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                    : 'text-slate-400 hover:text-slate-200 bg-[#060D1A] border border-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-[#060D1A] border border-slate-800">
              {(['All', 'Idukki', 'Wayanad'] as const).map((dist) => (
                <button
                  key={dist}
                  type="button"
                  onClick={() => handleDistrictScopeSelect(dist)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                    selectedDistrict === dist
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {dist === 'All' ? 'Both' : dist}
                </button>
              ))}
            </div>

            <select
              aria-label="Zoom to Kerala local area"
              value={selectedLocality}
              onChange={(e) => handleJumpToLocality(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#060D1A] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-blue-500"
            >
              <option value="">Jump to Local Area...</option>
              {localityOptions.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Leaflet Map + Side Location Explorer / Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 bg-[#081121] border border-slate-800/80 rounded-xl overflow-hidden flex flex-col">
          <LeafletDisasterMap
            incidents={incidents}
            sosReports={sosReports}
            rescueTeams={rescueTeams}
            reliefCamps={reliefCamps}
            layers={layers}
            tileStyle={tileStyle}
            satelliteLabels={satelliteLabels}
            focusDistrict={selectedDistrict}
            focusPoint={focusPoint}
            selectedTargetId={selectedMapTargetId}
            selectedZoneId={selectedZoneId}
            pinMode={pinMode}
            draftCoords={draftPin}
            exploreCoords={exploreCoords}
            nearbyMarkers={nearbyMarkers}
            showStreetCoverage={showStreetCoverage}
            streetCoveragePoints={streetCoveragePoints}
            heightClass="h-[460px] lg:h-[580px]"
            onSelectDistrict={(dist) => handleDistrictScopeSelect(dist)}
            onSelectTarget={(id) => {
              setExploreCoords(null);
              setExploreData(null);
              setSelectedZoneId(null);
              setSelectedMapTargetId(id);
            }}
            onSelectZone={(zoneId) => {
              setExploreCoords(null);
              setExploreData(null);
              setSelectedMapTargetId(null);
              setSelectedZoneId(zoneId);
            }}
            onMapPickCoords={(coords) => {
              setDraftPin(coords);
              setPinMode(false);
            }}
            onExploreMapClick={(coords) => {
              setSearchOpen(false);
              void inspectCoordinates(coords.lat, coords.lng, {
                openTab: showStreetCoverage ? 'street' : 'surroundings',
              });
            }}
            onSelectStreetPoint={(pt) => {
              void inspectCoordinates(pt.lat, pt.lng, {
                zoom: 16,
                openTab: 'street',
                syncDistrict: true,
              });
            }}
          />

          {/* Clear Legend */}
          <div className="px-4 py-2.5 bg-[#060D1A] border-t border-slate-800/80 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-500 ring-1 ring-red-400/70 inline-block" />
              Critical Emergency
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              Landslide / High Risk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" />
              Relief Center
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
              Ready Team
            </span>
            {showStreetCoverage && (
              <span className="inline-flex items-center gap-1.5 text-cyan-300">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 ring-1 ring-white inline-block" />
                Public Street / 360° Coverage ({streetCoveragePoints.length})
              </span>
            )}
            <span className="ml-auto text-slate-400">
              {tileStyle === 'satellite'
                ? 'Esri Satellite + OpenStreetMap · Simulated Demo Data'
                : 'OpenStreetMap + Panoramax · Simulated Demo Data'}
            </span>
          </div>
        </div>

        {/* Right Side Details Panel: Emergency Form OR Location Explorer OR Marker Inspector */}
        <aside className="xl:col-span-4 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 flex flex-col justify-between max-h-[640px] overflow-y-auto">
          {draftPin ? (
            <form onSubmit={handleCreatePinIncident} className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold text-white">
                  Add Pinned Emergency
                </h2>
                <button
                  type="button"
                  onClick={() => setDraftPin(null)}
                  className="p-1.5 text-slate-400 hover:text-white"
                  aria-label="Cancel pin"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs font-mono text-blue-400 tabular-nums">
                Lat {draftPin.lat}, Lng {draftPin.lng}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Emergency Title</label>
                  <input
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Flooded Roadway"
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Type</label>
                    <select
                      value={newHazard}
                      onChange={(e) => setNewHazard(e.target.value as HazardType)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
                    >
                      <option>Landslide</option>
                      <option>Flash Flood</option>
                      <option>River / Dam Surge</option>
                      <option>Slope Collapse</option>
                      <option>Road Cut-off</option>
                      <option>Wildfire</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Severity</label>
                    <select
                      value={newSeverity}
                      onChange={(e) => setNewSeverity(e.target.value as SeverityLevel)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
                    >
                      <option>Critical</option>
                      <option>High</option>
                      <option value="Moderate">Medium</option>
                      <option>Low</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">District (Kerala)</label>
                    <select
                      value={newDistrict}
                      onChange={(e) => handleDistrictPinChange(e.target.value as KeralaDistrict)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
                    >
                      {KERALA_DISTRICTS.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1">Sub-location</label>
                    <select
                      value={newSector}
                      onChange={(e) => setNewSector(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
                    >
                      {DISTRICT_SUBLOCATIONS[newDistrict].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">People Affected</label>
                  <input
                    type="number"
                    min={1}
                    value={newAffected}
                    onChange={(e) => setNewAffected(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Details</label>
                  <textarea
                    rows={3}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="What is happening at this location?"
                    className="w-full px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Emergency to Map</span>
              </button>
            </form>
          ) : exploreCoords ? (
            <LocationExplorerPanel
              coords={exploreCoords}
              data={exploreData}
              loading={exploring}
              error={exploreError}
              activeTab={explorerTab}
              onTabChange={setExplorerTab}
              onClose={() => {
                setExploreCoords(null);
                setExploreData(null);
              }}
              onFocusFeature={(lat, lng) => setFocusPoint({ lat, lng, zoom: 16 })}
              onJumpToCoverage={(lat, lng) => {
                setShowStreetCoverage(true);
                void inspectCoordinates(lat, lng, {
                  zoom: 16,
                  openTab: 'street',
                  syncDistrict: true,
                });
              }}
              onSwitchToSatellite={() => setTileStyle('satellite')}
              onPinEmergency={() =>
                handleStartEmergencyPinHere(
                  exploreCoords.lat,
                  exploreCoords.lng,
                  exploreData?.district
                )
              }
            />
          ) : selectedZone ? (
            <ZoneInspector
              zone={selectedZone}
              onOpenVulnerability={() => setActiveSection('ai-risk')}
              onExploreLocation={() =>
                void inspectCoordinates(selectedZone.center[0], selectedZone.center[1], {
                  zoom: 14,
                  openTab: 'surroundings',
                })
              }
            />
          ) : !selectedEntity ? (
            <div className="h-full flex flex-col justify-center items-start space-y-4 py-6">
              <div className="w-10 h-10 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <MapIcon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-base font-semibold text-white">
                  Explore Any Spot in Idukki &amp; Wayanad
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Search above or click anywhere on the map to inspect nearby roads, buildings, satellite terrain, and real Panoramax street / 360° imagery where available—or tap any emergency, team, or shelter marker.
                </p>
              </div>
              <div className="w-full pt-2 space-y-2 border-t border-slate-800/70">
                <div className="text-[11px] font-medium text-slate-400">Quick Explore Spots</div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Munnar Town (Idukki)', lat: 10.0889, lng: 77.0595 },
                    { label: 'Idukki Dam (Cheruthoni)', lat: 9.8495, lng: 76.9684 },
                    { label: 'Kalpetta 360° Hub (Wayanad)', lat: 11.6178, lng: 76.1690 },
                    { label: 'Meppadi / Chooralmala', lat: 11.5295, lng: 76.1650 },
                  ].map((spot) => (
                    <button
                      key={spot.label}
                      type="button"
                      onClick={() =>
                        void inspectCoordinates(spot.lat, spot.lng, {
                          zoom: 15,
                          openTab: 'surroundings',
                          syncDistrict: true,
                        })
                      }
                      className="text-left px-3 py-2 rounded-lg bg-[#060D1A] hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition-colors"
                    >
                      {spot.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : selectedEntity.kind === 'incident' ? (
            <IncidentInspector
              incident={selectedEntity.data}
              availableTeams={availableTeams}
              onDispatch={(teamId) =>
                dispatchTeamToTarget({ teamId, incidentId: selectedEntity.data.id })
              }
              onStatusChange={(status) => updateIncidentStatus(selectedEntity.data.id, status)}
              onExploreLocation={() =>
                void inspectCoordinates(
                  selectedEntity.data.coordinates.lat,
                  selectedEntity.data.coordinates.lng,
                  { zoom: 15, openTab: 'surroundings' }
                )
              }
            />
          ) : selectedEntity.kind === 'sos' ? (
            <SosInspector
              sos={selectedEntity.data}
              availableTeams={availableTeams}
              onDispatch={(teamId) => dispatchTeamToTarget({ teamId, sosId: selectedEntity.data.id })}
              onResolve={() => updateSosStatus(selectedEntity.data.id, 'Rescued')}
              onExploreLocation={() =>
                void inspectCoordinates(
                  selectedEntity.data.coordinates.lat,
                  selectedEntity.data.coordinates.lng,
                  { zoom: 15, openTab: 'surroundings' }
                )
              }
            />
          ) : selectedEntity.kind === 'team' ? (
            <TeamInspector team={selectedEntity.data} />
          ) : (
            <CampInspector
              camp={selectedEntity.data}
              onExploreLocation={() =>
                void inspectCoordinates(
                  selectedEntity.data.coordinates.lat,
                  selectedEntity.data.coordinates.lng,
                  { zoom: 15, openTab: 'surroundings' }
                )
              }
            />
          )}
        </aside>
      </div>
    </div>
  );
}

function LocationExplorerPanel({
  coords,
  data,
  loading,
  error,
  activeTab,
  onTabChange,
  onClose,
  onFocusFeature,
  onJumpToCoverage,
  onSwitchToSatellite,
  onPinEmergency,
}: {
  coords: { lat: number; lng: number };
  data: GeoExploreResult | null;
  loading: boolean;
  error: string | null;
  activeTab: 'surroundings' | 'street';
  onTabChange: (tab: 'surroundings' | 'street') => void;
  onClose: () => void;
  onFocusFeature: (lat: number, lng: number) => void;
  onJumpToCoverage: (lat: number, lng: number) => void;
  onSwitchToSatellite: () => void;
  onPinEmergency: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-blue-400 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {data?.district ? `${data.district}, Kerala` : 'Location Explorer'} ·{' '}
              <span className="font-mono tabular-nums">
                {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </span>
            </span>
          </div>
          <h2 className="font-display text-base font-semibold text-white mt-1 truncate">
            {loading ? 'Loading OpenStreetMap details...' : data?.placeName || 'Selected Location'}
          </h2>
          {data?.displayName && (
            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{data.displayName}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close location explorer"
          className="p-1.5 text-slate-400 hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Explorer Mode Tabs: Surroundings vs 360° / Street View */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#060D1A] border border-slate-800 rounded-lg">
        <button
          type="button"
          onClick={() => onTabChange('surroundings')}
          className={`min-h-[36px] rounded-md text-xs font-medium transition-colors ${
            activeTab === 'surroundings'
              ? 'bg-blue-600 text-white'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          Roads &amp; Surroundings
        </button>
        <button
          type="button"
          onClick={() => onTabChange('street')}
          className={`min-h-[36px] rounded-md text-xs font-medium transition-colors ${
            activeTab === 'street' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          {data?.streetImagery.coverageStatus === '360-available'
            ? '360° Street View'
            : data?.streetImagery.available
              ? 'Street Photo'
              : 'Street View'}
        </button>
      </div>

      {loading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-5 h-5 text-blue-400 animate-spin" aria-hidden="true" />
          <span>Fetching OpenStreetMap roads, buildings &amp; Panoramax imagery...</span>
        </div>
      ) : error ? (
        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {error}
        </div>
      ) : data ? (
        activeTab === 'street' ? (
          <StreetImageryViewer
            exploreData={data}
            onJumpToPoint={(lat, lng) => onJumpToCoverage(lat, lng)}
            onSwitchToSatellite={onSwitchToSatellite}
          />
        ) : (
          <div className="space-y-4">
            {/* Quick Imagery Availability Callout */}
            <div className="p-3 rounded-lg bg-[#060D1A] border border-slate-800 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-slate-200">
                  {data.streetImagery.coverageStatus === '360-available'
                    ? '360° Street Panorama Available'
                    : data.streetImagery.available
                      ? 'Public Street Photo Available'
                      : 'No Street / 360° Imagery Here'}
                </div>
                <div className="text-[11px] text-slate-400 truncate">
                  {data.streetImagery.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTabChange('street')}
                className="px-2.5 py-1.5 rounded-md bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-medium whitespace-nowrap shrink-0"
              >
                {data.streetImagery.available ? 'Open View' : 'Details'}
              </button>
            </div>

            {/* Nearby Roads */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Route className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Nearby Roads ({data.roads.length})</span>
              </div>
              {data.roads.length === 0 ? (
                <p className="text-xs text-slate-400">No named OSM roads mapped within 2 km.</p>
              ) : (
                <div className="space-y-1">
                  {data.roads.map((road) => (
                    <button
                      key={`${road.name}-${road.distanceMeters}`}
                      type="button"
                      onClick={() => onFocusFeature(road.lat, road.lng)}
                      className="w-full text-left px-2.5 py-1.5 rounded-md bg-[#060D1A] hover:bg-slate-800 border border-slate-800/80 flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <span className="text-slate-200 truncate">{road.name}</span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                        {road.kind} · {road.distanceMeters}m
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Nearby Buildings & Facilities */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Building2 className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                <span>Nearby Buildings &amp; Facilities ({data.buildings.length})</span>
              </div>
              {data.buildings.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No mapped OSM buildings or facilities within 2 km.
                </p>
              ) : (
                <div className="space-y-1">
                  {data.buildings.map((b) => (
                    <button
                      key={`${b.name}-${b.distanceMeters}`}
                      type="button"
                      onClick={() => onFocusFeature(b.lat, b.lng)}
                      className="w-full text-left px-2.5 py-1.5 rounded-md bg-[#060D1A] hover:bg-slate-800 border border-slate-800/80 flex items-center justify-between gap-2 text-xs transition-colors"
                    >
                      <span className="text-slate-200 truncate">{b.name}</span>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                        {b.category} · {b.distanceMeters}m
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Surroundings */}
            {data.surroundings.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Trees className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Surroundings ({data.surroundings.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.surroundings.map((s) => (
                    <button
                      key={`${s.name}-${s.distanceMeters}`}
                      type="button"
                      onClick={() => onFocusFeature(s.lat, s.lng)}
                      className="px-2.5 py-1 rounded-md bg-[#060D1A] hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-300"
                    >
                      {s.name} ({s.distanceMeters}m)
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-slate-800/70 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onPinEmergency}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pin Emergency Here</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToSatellite}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-slate-200 border border-slate-700"
              >
                <Satellite className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Satellite</span>
              </button>
            </div>
          </div>
        )
      ) : null}
    </div>
  );
}

function ZoneInspector({
  zone,
  onOpenVulnerability,
  onExploreLocation,
}: {
  zone: DisasterProneZone;
  onOpenVulnerability: () => void;
  onExploreLocation: () => void;
}) {
  const tierColor =
    zone.classification === 'Critical'
      ? 'text-red-400'
      : zone.classification === 'High'
        ? 'text-amber-400'
        : zone.classification === 'Medium'
          ? 'text-sky-400'
          : 'text-emerald-400';

  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs text-slate-400">
          {zone.district}, Kerala · {zone.dataProvenance}
        </div>
        <h2 className="font-display text-base font-semibold text-white mt-1">{zone.name}</h2>
        <div className={`text-xs font-semibold mt-1 ${tierColor}`}>
          {zone.classification} Vulnerability ({zone.overallVulnerabilityScore}/100)
        </div>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{zone.classificationExplanation}</p>

      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/70 text-xs">
        <div>
          <div className="text-slate-400">Landslide Risk</div>
          <div className="font-mono text-amber-400 font-semibold tabular-nums mt-0.5">
            {zone.landslideRiskScore}/100 ({zone.slopeGradientDeg}° slope)
          </div>
        </div>
        <div>
          <div className="text-slate-400">Flood Risk</div>
          <div className="font-mono text-blue-400 font-semibold tabular-nums mt-0.5">
            {zone.floodRiskScore}/100 ({zone.floodDepthForecastM}m)
          </div>
        </div>
        <div>
          <div className="text-slate-400">Vulnerable Residents</div>
          <div className="font-mono text-white tabular-nums mt-0.5">
            {zone.vulnerableResidents.toLocaleString()} / {zone.totalResidents.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-slate-400">Infrastructure Risk</div>
          <div className="font-mono text-white tabular-nums mt-0.5">
            {zone.infrastructureVulnerabilityScore}/100
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-800/70 space-y-1.5">
        <div className="text-xs font-semibold text-emerald-400">Preventive Actions</div>
        <ul className="space-y-1 text-xs text-slate-300">
          {zone.preventiveActions.slice(0, 3).map((act, idx) => (
            <li key={idx}>• {act}</li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={onExploreLocation}
          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-sky-300 border border-slate-700 transition-colors"
        >
          <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Explore Roads, Buildings &amp; Street View</span>
        </button>
        <button
          type="button"
          onClick={onOpenVulnerability}
          className="w-full min-h-[42px] px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
        >
          Open Full Vulnerability Report
        </button>
      </div>
    </div>
  );
}

function IncidentInspector({
  incident,
  availableTeams,
  onDispatch,
  onStatusChange,
  onExploreLocation,
}: {
  incident: DisasterIncident;
  availableTeams: RescueTeam[];
  onDispatch: (teamId: string) => void;
  onStatusChange: (status: DisasterIncident['status']) => void;
  onExploreLocation: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs text-slate-400">
            {incident.hazardType} · {incident.sector}
          </div>
          <h2 className="font-display text-base font-semibold text-white mt-1">{incident.title}</h2>
        </div>
        <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />
      </div>

      <div className="flex items-center gap-4 text-xs">
        <SeverityText level={incident.severity} />
        <IncidentStatusText status={incident.status} />
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{incident.description}</p>

      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/70 text-xs">
        <div>
          <div className="text-slate-400">Location</div>
          <div className="text-slate-200 font-medium mt-0.5">{incident.locationLabel}</div>
        </div>
        <div>
          <div className="text-slate-400">People Affected</div>
          <div className="font-mono text-slate-200 tabular-nums mt-0.5">
            {incident.affectedCount.toLocaleString()}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onExploreLocation}
        className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-sky-300 border border-slate-700 transition-colors"
      >
        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Explore Nearby Roads &amp; Street View</span>
      </button>

      <div className="pt-3 border-t border-slate-800/70 space-y-2">
        <div className="text-xs font-medium text-slate-400">Update Status</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(['Active', 'Contained', 'Monitoring', 'Resolved'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => onStatusChange(status)}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                incident.status === status
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#060D1A] text-slate-300 border border-slate-800 hover:bg-slate-800'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-slate-800/70 space-y-2">
        <div className="text-xs font-medium text-slate-400">Send a Ready Team</div>
        {availableTeams.length === 0 ? (
          <div className="text-xs text-amber-400">All teams are currently busy.</div>
        ) : (
          <div className="space-y-1.5">
            {availableTeams.map((unit) => (
              <button
                key={unit.id}
                type="button"
                onClick={() => onDispatch(unit.id)}
                className="w-full min-h-[38px] flex items-center justify-between px-3 py-2 rounded-lg text-xs bg-[#060D1A] hover:bg-blue-600/20 border border-slate-800 hover:border-blue-500/40 text-slate-200 transition-colors"
              >
                <span className="font-medium">{unit.name}</span>
                <span className="text-blue-400">{unit.specialty}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function SosInspector({
  sos,
  availableTeams,
  onDispatch,
  onResolve,
  onExploreLocation,
}: {
  sos: SosReport;
  availableTeams: RescueTeam[];
  onDispatch: (teamId: string) => void;
  onResolve: () => void;
  onExploreLocation: () => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs text-slate-400">
          {sos.hazardType} · {sos.sector}
        </div>
        <h2 className="font-display text-base font-semibold text-white mt-1">
          {sos.locationLabel}
        </h2>
      </div>
      <div className="flex items-center gap-4 text-xs">
        <SeverityText level={sos.urgency} />
        <SosStatusText status={sos.status} />
      </div>
      <p className="text-xs text-slate-300 leading-relaxed">{sos.notes}</p>
      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/70 text-xs">
        <div>
          <div className="text-slate-400">From</div>
          <div className="text-slate-200 font-medium mt-0.5">{sos.callerName}</div>
        </div>
        <div>
          <div className="text-slate-400">People Waiting</div>
          <div className="font-mono text-white tabular-nums mt-0.5">{sos.peopleCount}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={onExploreLocation}
        className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-sky-300 border border-slate-700 transition-colors"
      >
        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Explore Nearby Roads &amp; Street View</span>
      </button>

      {sos.status !== 'Rescued' && (
        <div className="pt-3 border-t border-slate-800/70 space-y-2">
          <div className="text-xs font-medium text-slate-400">Send a Ready Team</div>
          {availableTeams.map((unit) => (
            <button
              key={unit.id}
              type="button"
              onClick={() => onDispatch(unit.id)}
              className="w-full min-h-[38px] flex items-center justify-between px-3 py-2 rounded-lg text-xs bg-blue-600 hover:bg-blue-500 text-white transition-colors"
            >
              <span>Send {unit.name}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={onResolve}
            className="w-full min-h-[38px] px-3 py-2 rounded-lg text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 transition-colors"
          >
            Mark People Safe
          </button>
        </div>
      )}
    </div>
  );
}

function TeamInspector({ team }: { team: RescueTeam }) {
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs text-blue-400">{team.specialty}</div>
          <h2 className="font-display text-base font-semibold text-white mt-1">{team.name}</h2>
        </div>
        <Users className="w-5 h-5 text-blue-400 shrink-0" aria-hidden="true" />
      </div>
      <TeamStatusText status={team.status} />
      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-800/70 text-xs">
        <div>
          <div className="text-slate-400">Team Leader</div>
          <div className="text-slate-200 mt-0.5">{team.leadOfficer}</div>
        </div>
        <div>
          <div className="text-slate-400">Team Size</div>
          <div className="font-mono text-slate-200 tabular-nums mt-0.5">{team.personnelCount} people</div>
        </div>
      </div>
      <div className="pt-3 border-t border-slate-800/70 text-xs">
        <div className="text-slate-400 mb-1">Equipment</div>
        <div className="text-slate-200 leading-relaxed">{team.equipmentSummary}</div>
      </div>
    </div>
  );
}

function CampInspector({
  camp,
  onExploreLocation,
}: {
  camp: ReliefCamp;
  onExploreLocation: () => void;
}) {
  const pct = Math.round((camp.currentOccupancy / camp.maxCapacity) * 100);
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs text-slate-400">
            {camp.sector} · Manager: {camp.coordinator}
          </div>
          <h2 className="font-display text-base font-semibold text-white mt-1">{camp.name}</h2>
        </div>
        <Tent className="w-5 h-5 text-sky-400 shrink-0" aria-hidden="true" />
      </div>
      <CampStatusText status={camp.status} />
      <div className="space-y-1.5 pt-2">
        <div className="flex justify-between text-xs">
          <span className="text-slate-400">Shelter Beds Used</span>
          <span className="font-mono text-white tabular-nums">
            {camp.currentOccupancy} / {camp.maxCapacity} ({pct}%)
          </span>
        </div>
        <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
        </div>
        <div className="text-xs text-slate-400 tabular-nums pt-1">
          Medical beds ready:{' '}
          <span className="font-mono text-emerald-400">{camp.medicalBedsAvailable}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onExploreLocation}
        className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-sky-300 border border-slate-700 transition-colors"
      >
        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Explore Nearby Roads &amp; Street View</span>
      </button>

      <div className="pt-3 border-t border-slate-800/70 space-y-2">
        <div className="text-xs font-medium text-slate-300">Food, Water &amp; Medicine</div>
        <div className="space-y-1.5 text-xs">
          {camp.supplies.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2">
              <span className="text-slate-400 truncate">{item.name}</span>
              <span className="font-mono text-slate-200 tabular-nums shrink-0">
                {item.quantity.toLocaleString()} {item.unit}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
