import React, { useMemo, useState } from 'react';
import { CheckCircle2, Crosshair, MapPin, PhoneCall, Search } from 'lucide-react';
import {
  DISTRICT_SUBLOCATIONS,
  KERALA_DISTRICTS,
  SECTOR_PRESET_COORDS,
  buildKeralaGeoPoint,
} from '../data/demoData';
import { useCommand } from '../context/CommandContext';
import { LeafletDisasterMap } from '../components/LeafletDisasterMap';
import type {
  HazardType,
  KeralaDistrict,
  SeverityLevel,
  SosReport,
  SosStatus,
} from '../types/command';
import { SeverityText, SosStatusText, formatTimeAgo } from '../components/StatusIndicator';

export function SosView() {
  const {
    incidents,
    sosReports,
    rescueTeams,
    reliefCamps,
    selectedDistrict,
    submitSosReport,
    updateSosStatus,
    dispatchTeamToTarget,
    setSelectedMapTargetId,
    setActiveSection,
  } = useCommand();

  const [statusFilter, setStatusFilter] = useState<'All' | SosStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Form state — exclusively Kerala (Idukki & Wayanad)
  const defaultDist: KeralaDistrict = selectedDistrict === 'Wayanad' ? 'Wayanad' : 'Idukki';
  const [formDistrict, setFormDistrict] = useState<KeralaDistrict>(defaultDist);
  const [sector, setSector] = useState<string>(DISTRICT_SUBLOCATIONS[defaultDist][0]);
  const [callerName, setCallerName] = useState('');
  const [contactChannel, setContactChannel] = useState<SosReport['contactChannel']>('Mobile App');
  const [hazardType, setHazardType] = useState<HazardType>('Landslide');
  const [urgency, setUrgency] = useState<SeverityLevel>('Critical');
  const [locationLabel, setLocationLabel] = useState('');
  const [manualLat, setManualLat] = useState<string>(
    String(SECTOR_PRESET_COORDS[DISTRICT_SUBLOCATIONS[defaultDist][0]].lat)
  );
  const [manualLng, setManualLng] = useState<string>(
    String(SECTOR_PRESET_COORDS[DISTRICT_SUBLOCATIONS[defaultDist][0]].lng)
  );
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [peopleCount, setPeopleCount] = useState(2);
  const [injuriesReported, setInjuriesReported] = useState(false);
  const [notes, setNotes] = useState('');
  const [assigningSosId, setAssigningSosId] = useState<string | null>(null);

  const availableTeams = useMemo(
    () => rescueTeams.filter((t) => t.status === 'Available'),
    [rescueTeams]
  );

  const scopedSos = useMemo(() => {
    return selectedDistrict === 'All'
      ? sosReports
      : sosReports.filter((s) => s.district === selectedDistrict);
  }, [selectedDistrict, sosReports]);

  const filteredSos = useMemo(() => {
    return scopedSos.filter((s) => {
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.id.toLowerCase().includes(q) ||
          s.callerName.toLowerCase().includes(q) ||
          s.locationLabel.toLowerCase().includes(q) ||
          s.district.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q) ||
          s.hazardType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scopedSos, searchQuery, statusFilter]);

  const handleDistrictChange = (nextDistrict: KeralaDistrict) => {
    setFormDistrict(nextDistrict);
    const firstLocality = DISTRICT_SUBLOCATIONS[nextDistrict][0];
    setSector(firstLocality);
    const preset = SECTOR_PRESET_COORDS[firstLocality];
    if (preset) {
      setManualLat(String(preset.lat));
      setManualLng(String(preset.lng));
    }
  };

  const handleSectorChange = (nextSector: string) => {
    setSector(nextSector);
    const preset = SECTOR_PRESET_COORDS[nextSector];
    if (preset) {
      setManualLat(String(preset.lat));
      setManualLng(String(preset.lng));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const baseCoords =
      SECTOR_PRESET_COORDS[sector] || SECTOR_PRESET_COORDS[DISTRICT_SUBLOCATIONS[formDistrict][0]];
    const parsedLat = Number(manualLat);
    const parsedLng = Number(manualLng);
    const lat = Number.isFinite(parsedLat) && parsedLat !== 0 ? parsedLat : baseCoords.lat;
    const lng = Number.isFinite(parsedLng) && parsedLng !== 0 ? parsedLng : baseCoords.lng;

    submitSosReport({
      callerName,
      contactChannel,
      hazardType,
      urgency,
      sector,
      locationLabel,
      coordinates: buildKeralaGeoPoint(lat, lng),
      peopleCount,
      injuriesReported,
      notes,
    });

    setCallerName('');
    setLocationLabel('');
    setPeopleCount(2);
    setInjuriesReported(false);
    setNotes('');
    setShowMapPicker(false);
  };

  const filterLabels: Array<{ value: 'All' | SosStatus; label: string }> = [
    { value: 'All', label: 'All' },
    { value: 'Unassigned', label: 'Waiting' },
    { value: 'Verified', label: 'Confirmed' },
    { value: 'Dispatched', label: 'Team Sent' },
    { value: 'Rescued', label: 'Rescued' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Kerala Emergency SOS Form */}
      <section className="lg:col-span-5 bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-1">
          <PhoneCall className="w-5 h-5 text-red-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-white">
            Send an Emergency SOS (Kerala)
          </h2>
        </div>
        <p className="text-xs text-slate-300 mb-5">
          Select Idukki or Wayanad, choose the local area or enter an address/GPS point manually.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="sos-caller" className="block text-xs font-medium text-slate-300 mb-1.5">
              Your Name or Caller Name
            </label>
            <input
              id="sos-caller"
              required
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              placeholder="e.g. Rajesh Nair"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sos-district" className="block text-xs font-medium text-slate-300 mb-1.5">
                District (Kerala Only)
              </label>
              <select
                id="sos-district"
                value={formDistrict}
                onChange={(e) => handleDistrictChange(e.target.value as KeralaDistrict)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {KERALA_DISTRICTS.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}, Kerala
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sos-sector" className="block text-xs font-medium text-slate-300 mb-1.5">
                Local Area in {formDistrict}
              </label>
              <select
                id="sos-sector"
                value={sector}
                onChange={(e) => handleSectorChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                {DISTRICT_SUBLOCATIONS[formDistrict].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sos-hazard" className="block text-xs font-medium text-slate-300 mb-1.5">
                Type of Emergency
              </label>
              <select
                id="sos-hazard"
                value={hazardType}
                onChange={(e) => setHazardType(e.target.value as HazardType)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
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
              <label htmlFor="sos-urgency" className="block text-xs font-medium text-slate-300 mb-1.5">
                How Urgent Is It?
              </label>
              <select
                id="sos-urgency"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as SeverityLevel)}
                className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              >
                <option value="Critical">Critical (Life-threatening)</option>
                <option value="High">High (Urgent)</option>
                <option value="Moderate">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sos-location" className="block text-xs font-medium text-slate-300 mb-1.5">
                Manual Address or Landmark
              </label>
              <input
                id="sos-location"
                required
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="e.g. Chooralmala Ward 9, near school"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="sos-pax" className="block text-xs font-medium text-slate-300 mb-1.5">
                People Needing Help
              </label>
              <input
                id="sos-pax"
                type="number"
                min={1}
                max={500}
                value={peopleCount}
                onChange={(e) => setPeopleCount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="sos-channel" className="block text-xs font-medium text-slate-300 mb-1.5">
              How Was This Sent?
            </label>
            <select
              id="sos-channel"
              value={contactChannel}
              onChange={(e) => setContactChannel(e.target.value as SosReport['contactChannel'])}
              className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option>Mobile App</option>
              <option>112 Helpline</option>
              <option>Satellite Beacon</option>
              <option>Radio Mesh</option>
            </select>
          </div>

          {/* Manual GPS Coordinates + Optional Map Pin Picker */}
          <div className="p-3.5 rounded-lg bg-[#060D1A] border border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-300">
                Manual Coordinates ({formDistrict}, Kerala)
              </span>
              <button
                type="button"
                onClick={() => setShowMapPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-[#0B1426] hover:bg-slate-800 text-blue-300 border border-slate-700"
              >
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showMapPicker ? 'Hide Map Picker' : 'Pick on OpenStreetMap'}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sos-lat" className="block text-[11px] text-slate-400 mb-1">
                  Latitude
                </label>
                <input
                  id="sos-lat"
                  type="number"
                  step="0.0001"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-md bg-[#0B1426] border border-slate-700 text-xs font-mono tabular-nums text-white"
                />
              </div>
              <div>
                <label htmlFor="sos-lng" className="block text-[11px] text-slate-400 mb-1">
                  Longitude
                </label>
                <input
                  id="sos-lng"
                  type="number"
                  step="0.0001"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-md bg-[#0B1426] border border-slate-700 text-xs font-mono tabular-nums text-white"
                />
              </div>
            </div>

            {showMapPicker && (
              <div className="rounded-lg overflow-hidden border border-slate-700">
                <LeafletDisasterMap
                  incidents={incidents}
                  sosReports={sosReports}
                  rescueTeams={rescueTeams}
                  reliefCamps={reliefCamps}
                  focusDistrict={formDistrict}
                  layers={{
                    incidents: true,
                    sos: true,
                    teams: false,
                    camps: true,
                    proneZones: true,
                    floodZones: false,
                    landslideZones: true,
                  }}
                  pinMode={true}
                  draftCoords={{
                    lat: Number(manualLat) || 9.95,
                    lng: Number(manualLng) || 76.92,
                  }}
                  heightClass="h-[220px]"
                  onMapPickCoords={(coords) => {
                    setManualLat(String(coords.lat));
                    setManualLng(String(coords.lng));
                  }}
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-3 py-1 text-sm text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={injuriesReported}
              onChange={(e) => setInjuriesReported(e.target.checked)}
              className="w-4 h-4 rounded border-slate-700 bg-[#060D1A] text-blue-600 focus:ring-blue-500"
            />
            <span>Someone is injured or needs medical care</span>
          </label>

          <div>
            <label htmlFor="sos-notes" className="block text-xs font-medium text-slate-300 mb-1.5">
              What is happening?
            </label>
            <textarea
              id="sos-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe landslide debris, river level, blocked road, or medical needs..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#060D1A] border border-slate-700 text-sm text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-base font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors"
          >
            <PhoneCall className="w-4 h-4" aria-hidden="true" />
            <span>Send Emergency SOS</span>
          </button>
        </form>
      </section>

      {/* Right: Help Requests Queue */}
      <section className="lg:col-span-7 bg-[#0B1426] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-800/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                People Asking for Help {selectedDistrict !== 'All' ? `in ${selectedDistrict}` : '(Idukki & Wayanad)'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                Showing {filteredSos.length} of {scopedSos.length} requests · Simulated Demo Data
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Idukki or Wayanad..."
                className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-lg bg-[#060D1A] border border-slate-800 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {filterLabels.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === tab.value
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#060D1A] text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSos.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No help requests match this filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {filteredSos.map((sos) => {
              const assignedTeam = sos.assignedTeamId
                ? rescueTeams.find((t) => t.id === sos.assignedTeamId)
                : undefined;
              const isAssignOpen = assigningSosId === sos.id;

              return (
                <div key={sos.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-semibold text-blue-400">{sos.district}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-200">{sos.hazardType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sos.sector}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatTimeAgo(sos.createdAt)}</span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-white">
                        {sos.locationLabel}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3">
                      <SeverityText level={sos.urgency} />
                      <SosStatusText status={sos.status} />
                    </div>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed">{sos.notes}</p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
                      <span>
                        From: <strong>{sos.callerName}</strong>
                      </span>
                      <span className="tabular-nums">
                        People: <strong>{sos.peopleCount}</strong>
                      </span>
                      {sos.injuriesReported && (
                        <span className="text-red-400 font-semibold">Medical Help Needed</span>
                      )}
                      {assignedTeam && (
                        <span className="text-blue-400 font-medium">
                          Team: {assignedTeam.name}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {sos.status === 'Unassigned' && (
                        <button
                          type="button"
                          onClick={() => updateSosStatus(sos.id, 'Verified')}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#060D1A] hover:bg-slate-800 text-amber-300 border border-slate-700"
                        >
                          Confirm
                        </button>
                      )}
                      {sos.status !== 'Rescued' && (
                        <button
                          type="button"
                          onClick={() => setAssigningSosId(isAssignOpen ? null : sos.id)}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white"
                        >
                          {isAssignOpen ? 'Cancel' : 'Send a Team'}
                        </button>
                      )}
                      {sos.status === 'Dispatched' && (
                        <button
                          type="button"
                          onClick={() => updateSosStatus(sos.id, 'Rescued')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mark Safe</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMapTargetId(sos.id);
                          setActiveSection('map');
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:text-white border border-slate-700"
                      >
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Map</span>
                      </button>
                    </div>
                  </div>

                  {isAssignOpen && (
                    <div className="pt-3 border-t border-slate-800/70 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-300">Choose an available team:</span>
                      {availableTeams.length === 0 ? (
                        <span className="text-xs text-amber-400">
                          All rescue teams are currently busy.
                        </span>
                      ) : (
                        availableTeams.map((unit) => (
                          <button
                            key={unit.id}
                            type="button"
                            onClick={() => {
                              dispatchTeamToTarget({ teamId: unit.id, sosId: sos.id });
                              setAssigningSosId(null);
                            }}
                            className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium bg-[#101D36] hover:bg-blue-600 text-white border border-slate-700 transition-colors"
                          >
                            {unit.name}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
