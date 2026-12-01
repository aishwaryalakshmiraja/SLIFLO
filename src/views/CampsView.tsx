import React, { useState } from 'react';
import {
  AlertTriangle,
  Droplets,
  MapPin,
  Minus,
  Pill,
  Plus,
  Tent,
  Utensils,
  X,
} from 'lucide-react';
import {
  DISTRICT_SUBLOCATIONS,
  KERALA_DISTRICTS,
  SECTOR_PRESET_COORDS,
  buildKeralaGeoPoint,
} from '../data/demoData';
import { useCommand } from '../context/CommandContext';
import type { KeralaDistrict } from '../types/command';
import { CampStatusText } from '../components/StatusIndicator';

function sumSuppliesByMatch(
  camps: ReturnType<typeof useCommand>['reliefCamps'],
  matcher: (name: string) => boolean
): number {
  return camps.reduce(
    (sum, camp) =>
      sum +
      camp.supplies
        .filter((s) => matcher(s.name.toLowerCase()))
        .reduce((inner, s) => inner + s.quantity, 0),
    0
  );
}

export function CampsView() {
  const {
    reliefCamps,
    selectedDistrict,
    adjustCampSupply,
    adjustCampOccupancy,
    createReliefCamp,
    setSelectedMapTargetId,
    setActiveSection,
  } = useCommand();

  const defaultDist: KeralaDistrict = selectedDistrict === 'Wayanad' ? 'Wayanad' : 'Idukki';
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [campDistrict, setCampDistrict] = useState<KeralaDistrict>(defaultDist);
  const [sector, setSector] = useState<string>(DISTRICT_SUBLOCATIONS[defaultDist][0]);
  const [coordinator, setCoordinator] = useState('');
  const [maxCapacity, setMaxCapacity] = useState(300);
  const [medicalBeds, setMedicalBeds] = useState(20);
  const [waterLiters, setWaterLiters] = useState(3000);
  const [foodBoxes, setFoodBoxes] = useState(1200);
  const [medicineKits, setMedicineKits] = useState(180);

  const scopedCamps =
    selectedDistrict === 'All'
      ? reliefCamps
      : reliefCamps.filter((c) => c.district === selectedDistrict);

  const totalBeds = scopedCamps.reduce((s, c) => s + c.maxCapacity, 0);
  const totalOccupied = scopedCamps.reduce((s, c) => s + c.currentOccupancy, 0);
  const freeBeds = Math.max(0, totalBeds - totalOccupied);
  const totalMedicalBeds = scopedCamps.reduce((s, c) => s + c.medicalBedsAvailable, 0);
  const totalWater = sumSuppliesByMatch(scopedCamps, (n) => n.includes('water'));
  const totalFood = sumSuppliesByMatch(scopedCamps, (n) => n.includes('meal') || n.includes('food'));
  const totalMedicine = sumSuppliesByMatch(
    scopedCamps,
    (n) => n.includes('med') || n.includes('first aid') || n.includes('insulin') || n.includes('trauma')
  );

  const handleDistrictChange = (nextDist: KeralaDistrict) => {
    setCampDistrict(nextDist);
    setSector(DISTRICT_SUBLOCATIONS[nextDist][0]);
  };

  const handleAddCamp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const baseCoords =
      SECTOR_PRESET_COORDS[sector] || SECTOR_PRESET_COORDS[DISTRICT_SUBLOCATIONS[campDistrict][0]];

    createReliefCamp({
      name: name.trim(),
      sector,
      coordinator: coordinator.trim() || 'Volunteer Lead',
      coordinates: buildKeralaGeoPoint(baseCoords.lat, baseCoords.lng),
      maxCapacity: Math.max(20, maxCapacity),
      medicalBedsAvailable: Math.max(0, medicalBeds),
      waterLiters: Math.max(0, waterLiters),
      foodKits: Math.max(0, foodBoxes),
      medicineKits: Math.max(0, medicineKits),
    });

    setName('');
    setCoordinator('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar with Add Relief Center + Demo Data Notice */}
      <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Food, Water, Medicine &amp; Shelter Tracking{' '}
            {selectedDistrict !== 'All' ? `(${selectedDistrict})` : '(Idukki & Wayanad)'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {scopedCamps.length} open relief centers · {totalMedicalBeds} medical beds ready · Simulated Demo Data
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
        >
          {showAddForm ? (
            <>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Relief Center</span>
            </>
          )}
        </button>
      </div>

      {/* Expandable Add Relief Center Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddCamp}
          className="bg-[#0B1426] border border-slate-700 rounded-xl p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-white">Register a New Relief Center (Kerala)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="camp-name" className="block text-xs text-slate-300 mb-1">
                Center Name
              </label>
              <input
                id="camp-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sulthan Bathery HSS Camp"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label htmlFor="camp-district" className="block text-xs text-slate-300 mb-1">
                District
              </label>
              <select
                id="camp-district"
                value={campDistrict}
                onChange={(e) => handleDistrictChange(e.target.value as KeralaDistrict)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
              >
                {KERALA_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}, Kerala
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="camp-sector" className="block text-xs text-slate-300 mb-1">
                Local Area
              </label>
              <select
                id="camp-sector"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white"
              >
                {DISTRICT_SUBLOCATIONS[campDistrict].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="camp-manager" className="block text-xs text-slate-300 mb-1">
                Manager Name
              </label>
              <input
                id="camp-manager"
                value={coordinator}
                onChange={(e) => setCoordinator(e.target.value)}
                placeholder="e.g. Dr. Anjali Menon"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label htmlFor="camp-beds" className="block text-xs text-slate-300 mb-1">
                Shelter Beds
              </label>
              <input
                id="camp-beds"
                type="number"
                min={20}
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="camp-med-beds" className="block text-xs text-slate-300 mb-1">
                Medical Beds
              </label>
              <input
                id="camp-med-beds"
                type="number"
                min={0}
                value={medicalBeds}
                onChange={(e) => setMedicalBeds(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="camp-food" className="block text-xs text-slate-300 mb-1">
                Food Boxes
              </label>
              <input
                id="camp-food"
                type="number"
                min={0}
                value={foodBoxes}
                onChange={(e) => setFoodBoxes(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="camp-water" className="block text-xs text-slate-300 mb-1">
                Clean Water (L)
              </label>
              <input
                id="camp-water"
                type="number"
                min={0}
                value={waterLiters}
                onChange={(e) => setWaterLiters(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono text-white"
              />
            </div>
            <div>
              <label htmlFor="camp-meds" className="block text-xs text-slate-300 mb-1">
                Medicine Kits
              </label>
              <input
                id="camp-meds"
                type="number"
                min={0}
                value={medicineKits}
                onChange={(e) => setMedicineKits(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#060D1A] border border-slate-700 text-xs font-mono text-white"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[40px] px-5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white"
            >
              Open Relief Center
            </button>
          </div>
        </form>
      )}

      {/* 4 Core Essentials Summary: Shelter, Food, Water, Medicine */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Free Shelter Beds</span>
            <Tent className="w-4 h-4 text-blue-400" aria-hidden="true" />
          </div>
          <div className="font-mono text-2xl font-semibold text-blue-400 tabular-nums mt-1">
            {freeBeds.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            Out of {totalBeds.toLocaleString()} total beds
          </div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Food Meals / Boxes</span>
            <Utensils className="w-4 h-4 text-amber-400" aria-hidden="true" />
          </div>
          <div className="font-mono text-2xl font-semibold text-amber-400 tabular-nums mt-1">
            {totalFood.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Ready for distribution</div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Clean Water (Liters)</span>
            <Droplets className="w-4 h-4 text-sky-400" aria-hidden="true" />
          </div>
          <div className="font-mono text-2xl font-semibold text-sky-400 tabular-nums mt-1">
            {totalWater.toLocaleString()} L
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Safe drinking water</div>
        </div>
        <div className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Medicine &amp; Aid Kits</span>
            <Pill className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          </div>
          <div className="font-mono text-2xl font-semibold text-emerald-400 tabular-nums mt-1">
            {totalMedicine.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            +{totalMedicalBeds} medical beds open
          </div>
        </div>
      </section>

      {/* Relief Centers Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {scopedCamps.map((camp) => {
          const occPct = Math.round((camp.currentOccupancy / camp.maxCapacity) * 100);
          const barColor =
            occPct >= 92 ? 'bg-red-500' : occPct >= 78 ? 'bg-amber-500' : 'bg-blue-500';
          const campFood = camp.supplies
            .filter((s) => s.name.toLowerCase().includes('meal') || s.name.toLowerCase().includes('food'))
            .reduce((sum, s) => sum + s.quantity, 0);
          const campWater = camp.supplies
            .filter((s) => s.name.toLowerCase().includes('water'))
            .reduce((sum, s) => sum + s.quantity, 0);
          const campMeds = camp.supplies
            .filter(
              (s) =>
                s.name.toLowerCase().includes('med') ||
                s.name.toLowerCase().includes('first aid') ||
                s.name.toLowerCase().includes('insulin') ||
                s.name.toLowerCase().includes('trauma')
            )
            .reduce((sum, s) => sum + s.quantity, 0);

          return (
            <section
              key={camp.id}
              className="bg-[#0B1426] border border-slate-800/80 rounded-xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400">
                    {camp.sector} · Manager: {camp.coordinator}
                  </div>
                  <h3 className="font-display text-base font-semibold text-white mt-1 flex items-center gap-2">
                    <Tent className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                    <span>{camp.name}</span>
                  </h3>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <CampStatusText status={camp.status} />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMapTargetId(camp.id);
                      setActiveSection('map');
                    }}
                    className="p-2 rounded-lg text-slate-300 hover:text-white border border-slate-700 hover:bg-slate-800"
                    aria-label={`Show ${camp.name} on map`}
                  >
                    <MapPin className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Beds Used */}
              <div className="space-y-2 pb-4 border-b border-slate-800/70">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-300">
                    Shelter Beds Used:{' '}
                    <strong className="font-mono text-white tabular-nums">
                      {camp.currentOccupancy} / {camp.maxCapacity} ({occPct}%)
                    </strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => adjustCampOccupancy(camp.id, -15)}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-[#060D1A] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200"
                    >
                      -15
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustCampOccupancy(camp.id, 15)}
                      className="min-h-[36px] px-3 py-1 rounded-lg bg-[#060D1A] hover:bg-slate-800 border border-slate-700 text-xs font-mono text-slate-200"
                    >
                      +15 Guests
                    </button>
                  </div>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${Math.min(100, occPct)}%` }}
                  />
                </div>
                <div className="grid grid-cols-4 gap-2 pt-2 text-xs tabular-nums">
                  <div className="bg-[#060D1A] rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <div className="text-[11px] text-slate-400">Free Beds</div>
                    <div className="font-mono text-white font-semibold mt-0.5">
                      {Math.max(0, camp.maxCapacity - camp.currentOccupancy)}
                    </div>
                  </div>
                  <div className="bg-[#060D1A] rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <div className="text-[11px] text-slate-400">Food</div>
                    <div className="font-mono text-amber-400 font-semibold mt-0.5">
                      {campFood.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-[#060D1A] rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <div className="text-[11px] text-slate-400">Water</div>
                    <div className="font-mono text-sky-400 font-semibold mt-0.5">
                      {campWater.toLocaleString()} L
                    </div>
                  </div>
                  <div className="bg-[#060D1A] rounded-lg px-2.5 py-2 border border-slate-800/70">
                    <div className="text-[11px] text-slate-400">Medicine</div>
                    <div className="font-mono text-emerald-400 font-semibold mt-0.5">
                      {campMeds.toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Supplies */}
              <div className="space-y-3">
                <div className="text-xs font-medium text-slate-300">
                  Update Food, Water &amp; Medicine Stock
                </div>
                <div className="divide-y divide-slate-800/60">
                  {camp.supplies.map((item) => {
                    const pct = Math.round((item.quantity / item.targetCapacity) * 100);
                    const isLow = pct < 35;
                    const step = item.quantity >= 1000 ? 250 : 25;

                    return (
                      <div
                        key={item.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-100 truncate">
                              {item.name}
                            </span>
                            {isLow && (
                              <span className="inline-flex items-center gap-1 text-amber-400 font-medium shrink-0">
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Running Low</span>
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-slate-400 tabular-nums mt-0.5">
                            {item.quantity.toLocaleString()} {item.unit} left
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Use ${item.name} at ${camp.name}`}
                            onClick={() => adjustCampSupply(camp.id, item.id, -step)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#060D1A] hover:bg-slate-800 border border-slate-700 text-slate-200"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Add ${item.name} at ${camp.name}`}
                            onClick={() => adjustCampSupply(camp.id, item.id, step)}
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 font-mono"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{step}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
