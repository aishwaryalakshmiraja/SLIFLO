import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface RiskAssessmentBody {
  sector: string;
  hazardType: string;
  severityLevel: string;
  affectedPopulation: number;
  environmentalTelemetry: string;
  infrastructureNotes: string;
  availableUnitsCount: number;
}

interface SitrepBody {
  activeIncidents: Array<{
    id: string;
    title: string;
    hazardType: string;
    severity: string;
    sector: string;
    affectedCount: number;
    status: string;
  }>;
  pendingSosCount: number;
  deployedUnitsCount: number;
  availableUnitsCount: number;
  campOccupancyPercent: number;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'resq-ai-command' });
  });

  const KERALA_HUB_PLACES = [
    { id: 'hub-munnar', name: 'Munnar', displayName: 'Munnar, Devikulam, Idukki, Kerala', district: 'Idukki' as const, category: 'Hill Town', lat: 10.0889, lng: 77.0595 },
    { id: 'hub-cheruthoni', name: 'Cheruthoni / Idukki Dam', displayName: 'Cheruthoni & Idukki Arch Dam, Idukki, Kerala', district: 'Idukki' as const, category: 'Dam & Town', lat: 9.8495, lng: 76.9684 },
    { id: 'hub-adimali', name: 'Adimali', displayName: 'Adimali, NH-85 / NH-185, Idukki, Kerala', district: 'Idukki' as const, category: 'Ghat Town', lat: 10.0114, lng: 76.9562 },
    { id: 'hub-thodupuzha', name: 'Thodupuzha', displayName: 'Thodupuzha Municipality, Idukki, Kerala', district: 'Idukki' as const, category: 'Town Center', lat: 9.8959, lng: 76.7184 },
    { id: 'hub-meppadi', name: 'Meppadi / Chooralmala', displayName: 'Meppadi & Chooralmala Valley, Wayanad, Kerala', district: 'Wayanad' as const, category: 'Valley Settlement', lat: 11.5295, lng: 76.1650 },
    { id: 'hub-vythiri', name: 'Vythiri / Lakkidi', displayName: 'Vythiri & Lakkidi Ghat, Wayanad, Kerala', district: 'Wayanad' as const, category: 'Ghat Corridor', lat: 11.5472, lng: 76.0385 },
    { id: 'hub-mananthavady', name: 'Mananthavady', displayName: 'Mananthavady, Kabini Basin, Wayanad, Kerala', district: 'Wayanad' as const, category: 'Town & River Basin', lat: 11.8014, lng: 76.0044 },
    { id: 'hub-kalpetta', name: 'Kalpetta', displayName: 'Kalpetta District HQ, Wayanad, Kerala', district: 'Wayanad' as const, category: 'District HQ', lat: 11.6085, lng: 76.0830 },
  ];

  const DISTRICT_BBOX: Record<'Idukki' | 'Wayanad', { minLng: number; minLat: number; maxLng: number; maxLat: number }> = {
    Idukki: { minLng: 76.50, minLat: 9.35, maxLng: 77.45, maxLat: 10.42 },
    Wayanad: { minLng: 75.75, minLat: 11.40, maxLng: 76.50, maxLat: 11.98 },
  };

  function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function detectTargetDistrict(text: string, lat: number, lng: number): 'Idukki' | 'Wayanad' | null {
    const lower = text.toLowerCase();
    if (lower.includes('wayanad')) return 'Wayanad';
    if (lower.includes('idukki')) return 'Idukki';
    if (lat >= DISTRICT_BBOX.Wayanad.minLat && lat <= DISTRICT_BBOX.Wayanad.maxLat && lng >= DISTRICT_BBOX.Wayanad.minLng && lng <= DISTRICT_BBOX.Wayanad.maxLng) {
      return 'Wayanad';
    }
    if (lat >= DISTRICT_BBOX.Idukki.minLat && lat <= DISTRICT_BBOX.Idukki.maxLat && lng >= DISTRICT_BBOX.Idukki.minLng && lng <= DISTRICT_BBOX.Idukki.maxLng) {
      return 'Idukki';
    }
    return null;
  }

  interface PanoramaxFeatureRaw {
    id: string;
    geometry?: { coordinates?: [number, number] };
    bbox?: number[];
    links?: Array<{ rel?: string; href?: string }>;
    properties?: Record<string, unknown>;
    assets?: Record<string, { href?: string }>;
  }

  function mapPanoramaxItem(f: PanoramaxFeatureRaw, refLat: number, refLng: number) {
    const coords = f.geometry?.coordinates || (f.bbox ? [f.bbox[0], f.bbox[1]] : [refLng, refLat]);
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    const props = f.properties || {};
    const exif = (props.exif as Record<string, unknown> | undefined) || {};
    const interior = (props['pers:interior_orientation'] as Record<string, unknown> | undefined) || {};
    const rawFov = Number(interior.field_of_view || 0);
    const fullW = Number(exif['Xmp.GPano.FullPanoWidthPixels'] || 0);
    const cropW = Number(exif['Xmp.GPano.CroppedAreaImageWidthPixels'] || 0);
    const proj = String(exif['Xmp.GPano.ProjectionType'] || '').toLowerCase();
    const isFull360 =
      (rawFov >= 350 && (!fullW || !cropW || cropW / fullW >= 0.85)) ||
      (proj === 'equirectangular' && (!fullW || !cropW || cropW / fullW >= 0.85));
    const isWidePano = !isFull360 && (rawFov >= 110 || proj === 'cylindrical' || proj === 'equirectangular');
    const viaLink = f.links?.find((l) => l.rel === 'via')?.href || f.links?.find((l) => l.rel === 'self')?.href;
    const imageUrl =
      f.assets?.sd?.href ||
      f.assets?.hd?.href ||
      (typeof props['geovisio:image'] === 'string' ? props['geovisio:image'] : '');
    const hdUrl = f.assets?.hd?.href || imageUrl;
    const thumbUrl =
      f.assets?.thumb?.href ||
      (typeof props['geovisio:thumbnail'] === 'string' ? props['geovisio:thumbnail'] : imageUrl);

    return {
      id: f.id,
      lat,
      lng,
      distanceMeters: haversineMeters(refLat, refLng, lat, lng),
      viewType: isFull360 ? ('360' as const) : isWidePano ? ('wide-pano' as const) : ('street-photo' as const),
      is360: isFull360,
      fieldOfView: rawFov || (isFull360 ? 360 : 70),
      azimuth: Number(props['view:azimuth'] ?? 0),
      capturedAt: String(props.datetimetz || props.datetime || ''),
      producer: String(props['geovisio:producer'] || 'OpenStreetMap / Panoramax Contributor'),
      license: String(props.license || 'CC-BY-SA-4.0'),
      imageUrl,
      hdUrl,
      thumbUrl,
      sourceUrl: viaLink || `https://api.panoramax.xyz/`,
    };
  }

  app.get('/api/geo/search', async (req, res) => {
    const query = String(req.query.q || '').trim();
    const districtFilter = String(req.query.district || 'All');

    if (!query) {
      const defaults = KERALA_HUB_PLACES.filter(
        (p) => districtFilter === 'All' || p.district === districtFilter
      ).map((p) => ({ ...p, source: 'Kerala Command Directory' }));
      res.json({ results: defaults });
      return;
    }

    const qLower = query.toLowerCase();
    const localMatches = KERALA_HUB_PLACES.filter((p) => {
      if (districtFilter !== 'All' && p.district !== districtFilter) return false;
      return p.name.toLowerCase().includes(qLower) || p.displayName.toLowerCase().includes(qLower);
    }).map((p) => ({ ...p, source: 'Kerala Command Directory' }));

    const scopedQueries =
      districtFilter === 'Idukki'
        ? [`${query}, Idukki, Kerala, India`]
        : districtFilter === 'Wayanad'
          ? [`${query}, Wayanad, Kerala, India`]
          : [`${query}, Idukki, Kerala`, `${query}, Wayanad, Kerala`];

    const seen = new Set<string>();
    const results: Array<{
      id: string;
      name: string;
      displayName: string;
      district: 'Idukki' | 'Wayanad';
      category: string;
      lat: number;
      lng: number;
      source: string;
    }> = [];

    for (const item of localMatches) {
      seen.add(`${item.name.toLowerCase()}-${item.district}`);
      results.push(item);
    }

    try {
      const lookups = await Promise.allSettled(
        scopedQueries.map(async (qStr) => {
          const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(qStr)}&format=json&addressdetails=1&limit=6`;
          const r = await fetch(url, {
            headers: { 'User-Agent': 'RESQ-AI-Kerala-Disaster-Command/1.0' },
            signal: AbortSignal.timeout(5000),
          });
          if (!r.ok) return [];
          return (await r.json()) as Array<{
            place_id: number;
            name?: string;
            display_name: string;
            class?: string;
            type?: string;
            lat: string;
            lon: string;
          }>;
        })
      );

      for (const settled of lookups) {
        if (settled.status !== 'fulfilled') continue;
        for (const item of settled.value) {
          const lat = Number(item.lat);
          const lng = Number(item.lon);
          const dist = detectTargetDistrict(item.display_name, lat, lng);
          if (!dist) continue;
          if (districtFilter !== 'All' && dist !== districtFilter) continue;
          const label = item.name || item.display_name.split(',')[0] || query;
          const key = `${label.toLowerCase()}-${dist}`;
          if (seen.has(key)) continue;
          seen.add(key);
          results.push({
            id: `osm-${item.place_id}`,
            name: label,
            displayName: item.display_name,
            district: dist,
            category: String(item.type || item.class || 'place').replace(/_/g, ' '),
            lat: Number(lat.toFixed(5)),
            lng: Number(lng.toFixed(5)),
            source: 'OpenStreetMap Nominatim',
          });
        }
      }
    } catch {
      // Return local Kerala matches gracefully if upstream OSM search times out
    }

    res.json({ results: results.slice(0, 12) });
  });

  app.get('/api/geo/street-coverage', async (req, res) => {
    const districtFilter = String(req.query.district || 'All');
    const boxes =
      districtFilter === 'Idukki'
        ? [DISTRICT_BBOX.Idukki]
        : districtFilter === 'Wayanad'
          ? [DISTRICT_BBOX.Wayanad]
          : [DISTRICT_BBOX.Idukki, DISTRICT_BBOX.Wayanad];

    try {
      const responses = await Promise.allSettled(
        boxes.map(async (b) => {
          const url = `https://api.panoramax.xyz/api/search?bbox=${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}&limit=30`;
          const r = await fetch(url, { signal: AbortSignal.timeout(5500) });
          if (!r.ok) return [];
          const json = (await r.json()) as { features?: PanoramaxFeatureRaw[] };
          return json.features || [];
        })
      );

      const points: ReturnType<typeof mapPanoramaxItem>[] = [];
      for (const s of responses) {
        if (s.status !== 'fulfilled') continue;
        for (const f of s.value) {
          const mapped = mapPanoramaxItem(f, 10.78, 76.5);
          if (mapped.imageUrl) points.push(mapped);
        }
      }

      res.json({ points });
    } catch {
      res.json({ points: [] });
    }
  });

  app.get('/api/geo/explore', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const delta = 0.024; // ~2.6 km box for Panoramax street imagery
    const revUrl = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&addressdetails=1`;
    const photonUrl = `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=30&radius=2`;
    const panoUrl = `https://api.panoramax.xyz/api/search?bbox=${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat + delta).toFixed(5)}&limit=12`;

    const [revRes, photonRes, panoRes] = await Promise.allSettled([
      fetch(revUrl, {
        headers: { 'User-Agent': 'RESQ-AI-Kerala-Disaster-Command/1.0' },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(photonUrl, {
        headers: { 'User-Agent': 'RESQ-AI-Kerala-Disaster-Command/1.0' },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(panoUrl, { signal: AbortSignal.timeout(5500) }).then((r) => (r.ok ? r.json() : null)),
    ]);

    const revData = revRes.status === 'fulfilled' ? revRes.value : null;
    const displayName: string =
      revData?.display_name || `Coordinates ${lat.toFixed(4)}, ${lng.toFixed(4)}, Kerala, India`;
    const addr = revData?.address || {};
    const detectedDistrict = detectTargetDistrict(displayName, lat, lng);

    const photonFeatures: Array<{
      properties?: {
        osm_id?: number;
        osm_key?: string;
        osm_value?: string;
        name?: string;
        street?: string;
      };
      geometry?: { coordinates?: [number, number] };
    }> = photonRes.status === 'fulfilled' && photonRes.value?.features ? photonRes.value.features : [];

    const roads: Array<{ name: string; kind: string; distanceMeters: number; lat: number; lng: number }> = [];
    const buildings: Array<{ name: string; category: string; distanceMeters: number; lat: number; lng: number }> = [];
    const surroundings: Array<{ name: string; category: string; distanceMeters: number; lat: number; lng: number }> = [];
    const seenRoads = new Set<string>();
    const seenBuildings = new Set<string>();
    const seenSurroundings = new Set<string>();

    for (const feat of photonFeatures) {
      const p = feat.properties;
      const c = feat.geometry?.coordinates;
      if (!p || !c) continue;
      const fLng = Number(c[0]);
      const fLat = Number(c[1]);
      const distM = haversineMeters(lat, lng, fLat, fLng);
      const name = p.name?.trim();
      const key = p.osm_key || '';
      const val = (p.osm_value || '').replace(/_/g, ' ');
      if (!name) continue;

      if (key === 'highway') {
        const rk = name.toLowerCase();
        if (!seenRoads.has(rk)) {
          seenRoads.add(rk);
          roads.push({ name, kind: val || 'road', distanceMeters: distM, lat: fLat, lng: fLng });
        }
      } else if (['building', 'office', 'amenity', 'healthcare', 'shop', 'tourism'].includes(key)) {
        const bk = name.toLowerCase();
        if (!seenBuildings.has(bk)) {
          seenBuildings.add(bk);
          buildings.push({ name, category: val || key, distanceMeters: distM, lat: fLat, lng: fLng });
        }
      } else {
        const sk = name.toLowerCase();
        if (!seenSurroundings.has(sk)) {
          seenSurroundings.add(sk);
          surroundings.push({ name, category: val || key, distanceMeters: distM, lat: fLat, lng: fLng });
        }
      }
    }

    const rawPanoFeatures: PanoramaxFeatureRaw[] =
      panoRes.status === 'fulfilled' && panoRes.value?.features ? panoRes.value.features : [];
    const streetItems = rawPanoFeatures
      .map((f) => mapPanoramaxItem(f, lat, lng))
      .filter((item) => Boolean(item.imageUrl))
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    let nearestDistrictCoverage: ReturnType<typeof mapPanoramaxItem> | null = null;
    if (streetItems.length === 0 && detectedDistrict) {
      try {
        const b = DISTRICT_BBOX[detectedDistrict];
        const fallbackUrl = `https://api.panoramax.xyz/api/search?bbox=${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}&limit=15`;
        const fr = await fetch(fallbackUrl, { signal: AbortSignal.timeout(4500) });
        if (fr.ok) {
          const fJson = (await fr.json()) as { features?: PanoramaxFeatureRaw[] };
          const distCandidates = (fJson.features || [])
            .map((f) => mapPanoramaxItem(f, lat, lng))
            .filter((item) => Boolean(item.imageUrl))
            .sort((a, b) => a.distanceMeters - b.distanceMeters);
          nearestDistrictCoverage = distCandidates[0] || null;
        }
      } catch {
        nearestDistrictCoverage = null;
      }
    }

    const has360 = streetItems.some((i) => i.is360);
    const coverageStatus =
      streetItems.length === 0
        ? ('unavailable' as const)
        : has360
          ? ('360-available' as const)
          : ('street-photo-available' as const);

    res.json({
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      district: detectedDistrict,
      placeName:
        revData?.name ||
        addr.village ||
        addr.town ||
        addr.suburb ||
        addr.road ||
        (detectedDistrict ? `${detectedDistrict}, Kerala` : 'Kerala Location'),
      displayName,
      address: {
        road: addr.road || '',
        locality: addr.suburb || addr.village || addr.town || addr.hamlet || '',
        taluk: addr.county || addr.state_district || '',
        district: detectedDistrict || addr.state_district || '',
        postcode: addr.postcode || '',
      },
      roads: roads.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 8),
      buildings: buildings.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 10),
      surroundings: surroundings.sort((a, b) => a.distanceMeters - b.distanceMeters).slice(0, 8),
      streetImagery: {
        available: streetItems.length > 0,
        coverageStatus,
        message:
          streetItems.length > 0
            ? has360
              ? `Verified 360° street panorama found ${streetItems[0].distanceMeters}m away via OpenStreetMap Panoramax.`
              : `Public street-level photo found ${streetItems[0].distanceMeters}m away via Panoramax (non-360° perspective view).`
            : 'No public 360° or street-level imagery exists within 2.5 km of these exact coordinates in OpenStreetMap Panoramax.',
        items: streetItems,
        nearestDistrictCoverage,
      },
      sources: {
        geocoder: 'OpenStreetMap Nominatim & Photon',
        imagery: 'Panoramax Public Street Imagery (CC-BY-SA-4.0)',
      },
    });
  });

  app.post('/api/ai/risk-assessment', async (req, res) => {
    try {
      const body = req.body as RiskAssessmentBody;
      if (!body || !body.sector || !body.hazardType) {
        res.status(400).json({ error: 'Sector and hazard type are required for risk assessment.' });
        return;
      }

      const ai = getGeminiClient();

      const prompt = [
        `Evaluate the following emergency scenario in Kerala, India (exclusively Idukki or Wayanad district) for RESQ AI:`,
        `Location / Sub-location (Kerala): ${body.sector}`,
        `Disaster Type: ${body.hazardType}`,
        `Reported Severity: ${body.severityLevel || 'High'}`,
        `Affected Population: ${body.affectedPopulation ?? 0}`,
        `Environmental & Monsoon Telemetry: ${body.environmentalTelemetry || 'Heavy Western Ghats monsoon rainfall'}`,
        `Infrastructure & Terrain Notes: ${body.infrastructureNotes || 'Steep Western Ghats ghat roads and valley settlements'}`,
        `Available Standby Rescue Units: ${body.availableUnitsCount ?? 0}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are the Chief Disaster Intelligence Analyst for RESQ AI operating exclusively in Kerala, India (Idukki and Wayanad districts). Prioritize Western Ghats landslide susceptibility, monsoon flash floods, Periyar/Kabini river & dam surges, ghat road cut-offs, and local relief shelter logistics. Classify the incident strictly as Low, Medium, High, or Critical based on disaster type, location vulnerability, severity, and affected population. Never reference locations outside Kerala.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskIndex: {
                type: Type.INTEGER,
                description: 'Composite risk score from 1 to 100.',
              },
              threatClassification: {
                type: Type.STRING,
                description: 'Must be strictly one of: Low, Medium, High, Critical.',
              },
              confidencePercent: {
                type: Type.INTEGER,
                description: 'Model assessment confidence percentage from 60 to 99.',
              },
              escalationWindowHours: {
                type: Type.NUMBER,
                description: 'Estimated hours before primary hazard escalates without intervention.',
              },
              evacuationRadiusKm: {
                type: Type.NUMBER,
                description: 'Recommended exclusion or evacuation perimeter radius in kilometers.',
              },
              executiveSummary: {
                type: Type.STRING,
                description: '2-3 sentence operational summary of the threat and immediate posture.',
              },
              classificationRationale: {
                type: Type.STRING,
                description: 'Clear explanation of why this incident received its Low/Medium/High/Critical rating and numeric risk score.',
              },
              factorBreakdown: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    factor: {
                      type: Type.STRING,
                      description: 'Must be one of: Hazard Intensity, Location Vulnerability, Severity Impact, Population Exposure.',
                    },
                    score: { type: Type.INTEGER, description: 'Sub-score from 0 to 100.' },
                    explanation: { type: Type.STRING, description: '1 concise sentence explaining the sub-score.' },
                  },
                  required: ['factor', 'score', 'explanation'],
                },
                description: 'Exactly 4 factor scores covering Hazard Intensity, Location Vulnerability, Severity Impact, and Population Exposure.',
              },
              resourceEstimates: {
                type: Type.OBJECT,
                properties: {
                  rescuePersonnelRequired: { type: Type.INTEGER },
                  medicalKitsRequired: { type: Type.INTEGER },
                  potableWaterLiters: { type: Type.INTEGER },
                  emergencyShelterBeds: { type: Type.INTEGER },
                  transportVehiclesRequired: { type: Type.INTEGER },
                  logisticsSummary: { type: Type.STRING },
                },
                required: [
                  'rescuePersonnelRequired',
                  'medicalKitsRequired',
                  'potableWaterLiters',
                  'emergencyShelterBeds',
                  'transportVehiclesRequired',
                  'logisticsSummary',
                ],
              },
              recommendedActions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    priority: { type: Type.STRING, description: 'One of: Immediate, Short-Term, Containment.' },
                    action: { type: Type.STRING },
                    ownerRole: { type: Type.STRING },
                    timeframe: { type: Type.STRING },
                  },
                  required: ['priority', 'action', 'ownerRole', 'timeframe'],
                },
                description: '4 prioritized emergency response actions.',
              },
              threatVectors: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 4 cascading hazards or secondary failure risks.',
              },
              recommendedUnits: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    unitType: { type: Type.STRING },
                    quantity: { type: Type.INTEGER },
                    rationale: { type: Type.STRING },
                  },
                  required: ['unitType', 'quantity', 'rationale'],
                },
                description: 'Recommended rescue unit allocation.',
              },
              tacticalProtocol: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '4 ordered, actionable field steps for incident command.',
              },
              criticalSupplies: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 4 highest-priority relief supplies to stage.',
              },
            },
            required: [
              'riskIndex',
              'threatClassification',
              'confidencePercent',
              'escalationWindowHours',
              'evacuationRadiusKm',
              'executiveSummary',
              'classificationRationale',
              'factorBreakdown',
              'resourceEstimates',
              'recommendedActions',
              'threatVectors',
              'recommendedUnits',
              'tacticalProtocol',
              'criticalSupplies',
            ],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received from Gemini risk engine.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({
        assessment: parsed,
        model: 'gemini-4-hydrogen',
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI risk assessment.';
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : message.includes('not configured')
              ? 400
              : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/classify-incidents', async (req, res) => {
    try {
      const incidents = (req.body?.incidents || []) as Array<{
        id: string;
        title: string;
        hazardType: string;
        sector: string;
        severity: string;
        affectedCount: number;
        description: string;
      }>;

      if (!Array.isArray(incidents) || incidents.length === 0) {
        res.status(400).json({ error: 'At least one incident is required for classification.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        'Classify each active disaster incident in Idukki or Wayanad (Kerala, India) strictly as Low, Medium, High, or Critical, assign a 1-100 risk index, explain the rating clearly, and estimate required rescue personnel and top response action:',
        ...incidents.map(
          (inc) =>
            `- ${inc.id} | ${inc.title} | Type: ${inc.hazardType} | Location: ${inc.sector} | Severity: ${inc.severity} | Affected: ${inc.affectedCount} | Context: ${inc.description}`
        ),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are the RESQ AI Disaster Classification Engine for Kerala (Idukki & Wayanad). Return accurate, concise per-incident risk classifications using only Low, Medium, High, or Critical.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              classifications: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    incidentId: { type: Type.STRING },
                    riskIndex: { type: Type.INTEGER },
                    classification: {
                      type: Type.STRING,
                      description: 'Strictly one of: Low, Medium, High, Critical.',
                    },
                    explanation: { type: Type.STRING },
                    topAction: { type: Type.STRING },
                    estimatedPersonnel: { type: Type.INTEGER },
                  },
                  required: [
                    'incidentId',
                    'riskIndex',
                    'classification',
                    'explanation',
                    'topAction',
                    'estimatedPersonnel',
                  ],
                },
              },
            },
            required: ['classifications'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received from Gemini classifier.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({
        classifications: parsed.classifications || [],
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to classify active incidents.';
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : message.includes('not configured')
              ? 400
              : 500;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/sitrep', async (req, res) => {
    try {
      const body = req.body as SitrepBody;
      const ai = getGeminiClient();

      const prompt = [
        `Generate a concise Commander Situation Brief (SITREP) for RESQ AI operations in Kerala, India (Idukki & Wayanad districts):`,
        `Pending SOS Beacons: ${body.pendingSosCount}`,
        `Deployed Rescue Units: ${body.deployedUnitsCount} | Available Units: ${body.availableUnitsCount}`,
        `Regional Relief Camp Occupancy: ${body.campOccupancyPercent}%`,
        `Active Incidents:`,
        ...(body.activeIncidents || []).map(
          (inc) =>
            `- [${inc.id}] ${inc.title} (${inc.hazardType}, ${inc.severity}) in ${inc.sector}, ${inc.affectedCount} affected, status: ${inc.status}`
        ),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are the Chief Operations Officer AI for RESQ AI in Kerala (Idukki and Wayanad). Deliver a crisp, 3-part operational brief focused on landslide/flood rescue and relief coordination.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              posture: { type: Type.STRING, description: 'Current command posture label.' },
              headline: { type: Type.STRING, description: 'Single concise operational headline.' },
              priorities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Top 3 immediate command priorities.',
              },
              resourceWarning: {
                type: Type.STRING,
                description: '1 sentence alert regarding unit or shelter bottlenecks.',
              },
            },
            required: ['posture', 'headline', 'priorities', 'resourceWarning'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received from Gemini SITREP engine.' });
        return;
      }

      res.json({
        sitrep: JSON.parse(rawText),
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate situation brief.';
      res.status(500).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build artifacts not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RESQ AI command server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESQ AI server:', err);
  process.exit(1);
});
