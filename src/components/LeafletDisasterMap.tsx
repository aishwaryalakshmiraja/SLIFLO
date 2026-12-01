import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { DISTRICT_MAP_VIEWS } from '../data/demoData';
import {
  DISASTER_PRONE_ZONES,
  FLOOD_RISK_POLYGONS,
  LANDSLIDE_RISK_POLYGONS,
} from '../data/vulnerabilityData';
import type { StreetImageryItem } from '../services/geoService';
import type {
  DisasterIncident,
  DistrictScope,
  KeralaDistrict,
  ReliefCamp,
  RescueTeam,
  RiskTier,
  SosReport,
} from '../types/command';

export interface MapLayerVisibility {
  incidents: boolean;
  sos: boolean;
  teams: boolean;
  camps: boolean;
  proneZones: boolean;
  floodZones: boolean;
  landslideZones: boolean;
}

export interface NearbyMapMarker {
  name: string;
  kind: string;
  lat: number;
  lng: number;
}

interface LeafletDisasterMapProps {
  incidents: DisasterIncident[];
  sosReports: SosReport[];
  rescueTeams: RescueTeam[];
  reliefCamps: ReliefCamp[];
  layers: MapLayerVisibility;
  tileStyle?: 'dark' | 'osm' | 'satellite';
  satelliteLabels?: boolean;
  focusDistrict?: DistrictScope;
  focusPoint?: { lat: number; lng: number; zoom?: number } | null;
  selectedTargetId?: string | null;
  selectedZoneId?: string | null;
  pinMode?: boolean;
  draftCoords?: { lat: number; lng: number } | null;
  exploreCoords?: { lat: number; lng: number } | null;
  nearbyMarkers?: NearbyMapMarker[];
  showStreetCoverage?: boolean;
  streetCoveragePoints?: StreetImageryItem[];
  heightClass?: string;
  onSelectDistrict?: (district: KeralaDistrict) => void;
  onSelectTarget?: (id: string) => void;
  onSelectZone?: (zoneId: string) => void;
  onMapPickCoords?: (coords: { lat: number; lng: number }) => void;
  onExploreMapClick?: (coords: { lat: number; lng: number }) => void;
  onSelectStreetPoint?: (item: StreetImageryItem) => void;
}

const KERALA_DISTRICT_ANCHORS: Array<{
  district: KeralaDistrict;
  lat: number;
  lng: number;
  subtitle: string;
}> = [
  {
    district: 'Idukki',
    lat: 9.95,
    lng: 76.92,
    subtitle: 'Munnar · Cheruthoni · Adimali · Thodupuzha',
  },
  {
    district: 'Wayanad',
    lat: 11.63,
    lng: 76.08,
    subtitle: 'Meppadi · Vythiri · Mananthavady · Kalpetta',
  },
];

function tierColor(tier: RiskTier | string): string {
  if (tier === 'Critical') return '#EF4444';
  if (tier === 'High') return '#F59E0B';
  if (tier === 'Medium' || tier === 'Moderate') return '#38BDF8';
  return '#10B981';
}

function isMapReady(map: L.Map | null): map is L.Map {
  if (!map) return false;
  const internal = map as unknown as { _loaded?: boolean; _mapPane?: HTMLElement };
  return Boolean(internal._loaded && internal._mapPane && internal._mapPane.isConnected);
}

export function LeafletDisasterMap({
  incidents,
  sosReports,
  rescueTeams,
  reliefCamps,
  layers,
  tileStyle = 'dark',
  satelliteLabels = true,
  focusDistrict = 'All',
  focusPoint = null,
  selectedTargetId,
  selectedZoneId,
  pinMode = false,
  draftCoords = null,
  exploreCoords = null,
  nearbyMarkers = [],
  showStreetCoverage = false,
  streetCoveragePoints = [],
  heightClass = 'h-[480px] lg:h-[560px]',
  onSelectDistrict,
  onSelectTarget,
  onSelectZone,
  onMapPickCoords,
  onExploreMapClick,
  onSelectStreetPoint,
}: LeafletDisasterMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const overlaysRef = useRef<L.LayerGroup | null>(null);
  const hasMountedViewRef = useRef(false);

  const callbacksRef = useRef({
    onSelectDistrict,
    onSelectTarget,
    onSelectZone,
    onMapPickCoords,
    onExploreMapClick,
    onSelectStreetPoint,
    pinMode,
  });
  callbacksRef.current = {
    onSelectDistrict,
    onSelectTarget,
    onSelectZone,
    onMapPickCoords,
    onExploreMapClick,
    onSelectStreetPoint,
    pinMode,
  };

  // Initialize Leaflet.js map (zero API keys, zoomAnimation disabled for stability)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initialView = DISTRICT_MAP_VIEWS[focusDistrict] || DISTRICT_MAP_VIEWS.All;
    const map = L.map(el, {
      center: [initialView.lat, initialView.lng],
      zoom: initialView.zoom,
      minZoom: 7,
      maxZoom: 18,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });

    const tileGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    tileGroupRef.current = tileGroup;
    overlaysRef.current = overlayGroup;
    hasMountedViewRef.current = false;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const coords = {
        lat: Number(e.latlng.lat.toFixed(5)),
        lng: Number(e.latlng.lng.toFixed(5)),
      };
      if (callbacksRef.current.pinMode && callbacksRef.current.onMapPickCoords) {
        callbacksRef.current.onMapPickCoords(coords);
        return;
      }
      callbacksRef.current.onExploreMapClick?.(coords);
    });

    const timer = window.setTimeout(() => {
      if (isMapReady(mapRef.current)) {
        mapRef.current.invalidateSize({ animate: false });
      }
    }, 140);

    const resizeObserver = new ResizeObserver(() => {
      if (isMapReady(mapRef.current)) {
        mapRef.current.invalidateSize({ animate: false });
      }
    });
    resizeObserver.observe(el);

    return () => {
      window.clearTimeout(timer);
      resizeObserver.disconnect();
      mapRef.current = null;
      tileGroupRef.current = null;
      overlaysRef.current = null;
      hasMountedViewRef.current = false;
      try {
        map.stop();
        map.off();
        map.remove();
      } catch {
        // Ignore teardown race if container was detached
      }
    };
  }, []);

  // Switch between OpenStreetMap (Dark / Street) and Esri World Imagery Satellite (free public tiles)
  useEffect(() => {
    const tileGroup = tileGroupRef.current;
    const map = mapRef.current;
    if (!tileGroup || !isMapReady(map)) return;

    tileGroup.clearLayers();

    if (tileStyle === 'satellite') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          attribution:
            'Imagery &copy; Esri, Maxar, Earthstar Geographics · Map Data &copy; OpenStreetMap',
          maxZoom: 18,
          crossOrigin: false,
        }
      ).addTo(tileGroup);

      if (satelliteLabels) {
        L.tileLayer(
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 18, opacity: 0.85, crossOrigin: false }
        ).addTo(tileGroup);
        L.tileLayer(
          'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          { maxZoom: 18, opacity: 0.9, crossOrigin: false }
        ).addTo(tileGroup);
      }
    } else {
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        maxZoom: 18,
        crossOrigin: false,
      }).addTo(tileGroup);
    }
  }, [satelliteLabels, tileStyle]);

  // Single deterministic camera controller
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady(map)) return;

    if (focusPoint) {
      map.setView([focusPoint.lat, focusPoint.lng], focusPoint.zoom ?? 14, { animate: false });
      hasMountedViewRef.current = true;
      return;
    }

    if (selectedZoneId) {
      const zone = DISASTER_PRONE_ZONES.find((z) => z.id === selectedZoneId);
      if (zone && (focusDistrict === 'All' || zone.district === focusDistrict)) {
        map.setView(zone.center, Math.max(map.getZoom(), 11), { animate: false });
        hasMountedViewRef.current = true;
        return;
      }
    }

    if (selectedTargetId) {
      const target =
        incidents.find((i) => i.id === selectedTargetId) ||
        sosReports.find((s) => s.id === selectedTargetId) ||
        rescueTeams.find((t) => t.id === selectedTargetId) ||
        reliefCamps.find((c) => c.id === selectedTargetId);
      if (target && (focusDistrict === 'All' || target.district === focusDistrict)) {
        map.setView([target.coordinates.lat, target.coordinates.lng], Math.max(map.getZoom(), 11), {
          animate: false,
        });
        hasMountedViewRef.current = true;
        return;
      }
    }

    if (!hasMountedViewRef.current) {
      hasMountedViewRef.current = true;
      return;
    }

    const view = DISTRICT_MAP_VIEWS[focusDistrict] || DISTRICT_MAP_VIEWS.All;
    map.setView([view.lat, view.lng], view.zoom, { animate: false });
  }, [
    focusDistrict,
    focusPoint,
    incidents,
    reliefCamps,
    rescueTeams,
    selectedTargetId,
    selectedZoneId,
    sosReports,
  ]);

  // Update cursor when pinMode or explore click is enabled
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.style.cursor = pinMode ? 'crosshair' : onExploreMapClick ? 'pointer' : '';
  }, [onExploreMapClick, pinMode]);

  // Re-render Kerala overlays, street coverage dots, explore pin, and markers
  useEffect(() => {
    const group = overlaysRef.current;
    const map = mapRef.current;
    if (!group || !isMapReady(map)) return;

    group.clearLayers();

    const scopedIncidents =
      focusDistrict === 'All'
        ? incidents
        : incidents.filter((i) => i.district === focusDistrict);
    const scopedSos =
      focusDistrict === 'All'
        ? sosReports
        : sosReports.filter((s) => s.district === focusDistrict);
    const scopedTeams =
      focusDistrict === 'All'
        ? rescueTeams
        : rescueTeams.filter((t) => t.district === focusDistrict);
    const scopedCamps =
      focusDistrict === 'All'
        ? reliefCamps
        : reliefCamps.filter((c) => c.district === focusDistrict);

    // 0. Idukki & Wayanad District Hub Markers
    for (const anchor of KERALA_DISTRICT_ANCHORS) {
      const isFocused = focusDistrict === anchor.district;
      const distIncidentCount = incidents.filter(
        (i) => i.district === anchor.district && i.status !== 'Resolved'
      ).length;
      const icon = L.divIcon({
        className: 'resq-district-icon',
        html: `<div class="resq-district-badge ${isFocused ? 'is-active' : ''}">${anchor.district} (${distIncidentCount})</div>`,
        iconSize: [110, 26],
        iconAnchor: [55, 13],
      });

      const marker = L.marker([anchor.lat, anchor.lng], { icon }).addTo(group);
      marker.bindTooltip(
        `<strong>${anchor.district} District, Kerala</strong><br/>${anchor.subtitle}<br/>Click to focus &amp; zoom`
      );
      marker.on('click', (e) => {
        if (callbacksRef.current.pinMode) return;
        L.DomEvent.stopPropagation(e);
        if (isMapReady(mapRef.current)) {
          const view = DISTRICT_MAP_VIEWS[anchor.district];
          mapRef.current.setView([view.lat, view.lng], view.zoom, { animate: false });
        }
        callbacksRef.current.onSelectDistrict?.(anchor.district);
      });
    }

    // 1. Disaster-Prone Areas in Idukki & Wayanad
    if (layers.proneZones) {
      const zones =
        focusDistrict === 'All'
          ? DISASTER_PRONE_ZONES
          : DISASTER_PRONE_ZONES.filter((z) => z.district === focusDistrict);

      for (const zone of zones) {
        const isSel = selectedZoneId === zone.id;
        const color = tierColor(zone.classification);
        const poly = L.polygon(zone.polygon, {
          color: isSel ? '#60A5FA' : color,
          weight: isSel ? 2.5 : 1.5,
          fillColor: color,
          fillOpacity: isSel ? 0.24 : 0.12,
          dashArray: isSel ? undefined : '4 4',
        }).addTo(group);

        poly.bindTooltip(
          `<strong>${zone.name} (${zone.district})</strong><br/>${zone.classification} Risk (${zone.overallVulnerabilityScore}/100) · Landslide ${zone.landslideRiskScore}% · Flood ${zone.floodRiskScore}% · Simulated`,
          { sticky: true }
        );
        poly.on('click', (e) => {
          if (callbacksRef.current.pinMode) return;
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectZone?.(zone.id);
        });
      }
    }

    // 2. Flood Risk Zones
    if (layers.floodZones) {
      const floods =
        focusDistrict === 'All'
          ? FLOOD_RISK_POLYGONS
          : FLOOD_RISK_POLYGONS.filter((f) => f.district === focusDistrict);

      for (const flood of floods) {
        const color = flood.riskLevel === 'Critical' ? '#2563EB' : '#38BDF8';
        const poly = L.polygon(flood.polygon, {
          color,
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.22,
        }).addTo(group);
        poly.bindTooltip(
          `<strong>${flood.label} (${flood.district})</strong><br/>Expected Depth: ${flood.expectedDepthM}m · ${flood.returnPeriod}`,
          { sticky: true }
        );
      }
    }

    // 3. Landslide Susceptibility Zones
    if (layers.landslideZones) {
      const slides =
        focusDistrict === 'All'
          ? LANDSLIDE_RISK_POLYGONS
          : LANDSLIDE_RISK_POLYGONS.filter((s) => s.district === focusDistrict);

      for (const slide of slides) {
        const color = slide.riskLevel === 'Critical' ? '#F97316' : '#F59E0B';
        const poly = L.polygon(slide.polygon, {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.18,
          dashArray: '5 3',
        }).addTo(group);
        poly.bindTooltip(
          `<strong>${slide.label} (${slide.district})</strong><br/>Slope: ${slide.slopeDegrees}° · ${slide.triggerNote}`,
          { sticky: true }
        );
      }
    }

    // 4. Verified Panoramax Public Street / 360° Imagery Coverage Points
    if (showStreetCoverage && streetCoveragePoints.length > 0) {
      for (const pt of streetCoveragePoints) {
        const m = L.circleMarker([pt.lat, pt.lng], {
          radius: pt.is360 ? 6.5 : 5,
          color: '#FFFFFF',
          weight: 1.5,
          fillColor: pt.is360 ? '#06B6D4' : '#38BDF8',
          fillOpacity: 0.95,
        }).addTo(group);
        m.bindTooltip(
          `<strong>${pt.is360 ? '360° Public Panorama' : 'Public Street Photo'}</strong><br/>Panoramax (${pt.license}) · Click to inspect`
        );
        m.on('click', (e) => {
          if (callbacksRef.current.pinMode) return;
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectStreetPoint?.(pt);
        });
      }
    }

    // 5. Active Emergencies
    if (layers.incidents) {
      for (const inc of scopedIncidents) {
        const isSel = selectedTargetId === inc.id;
        const color = tierColor(inc.severity);
        const baseRadius =
          inc.severity === 'Critical'
            ? 12
            : inc.severity === 'High'
              ? 10
              : inc.severity === 'Moderate'
                ? 8
                : 6;
        const sevLabel = inc.severity === 'Moderate' ? 'Medium' : inc.severity;
        const statusLabel =
          inc.status === 'Active'
            ? 'Happening Now'
            : inc.status === 'Contained'
              ? 'Under Control'
              : inc.status === 'Monitoring'
                ? 'Watching'
                : 'Resolved';

        L.circle([inc.coordinates.lat, inc.coordinates.lng], {
          radius: inc.radiusMeters,
          color,
          weight: 1,
          fillColor: color,
          fillOpacity: 0.14,
        }).addTo(group);

        if (inc.severity === 'Critical') {
          L.circleMarker([inc.coordinates.lat, inc.coordinates.lng], {
            radius: isSel ? 18 : 16,
            color: '#EF4444',
            weight: 1.5,
            dashArray: '3 3',
            fillOpacity: 0,
            interactive: false,
          }).addTo(group);
        }

        const m = L.circleMarker([inc.coordinates.lat, inc.coordinates.lng], {
          radius: isSel ? baseRadius + 2 : baseRadius,
          color: isSel ? '#60A5FA' : '#060D1A',
          weight: isSel ? 3 : 2,
          fillColor: color,
          fillOpacity: inc.status === 'Resolved' ? 0.5 : 0.95,
        }).addTo(group);

        m.bindTooltip(
          `<strong>${inc.title}</strong><br/>${inc.district}, Kerala · ${inc.hazardType} · Severity: ${sevLabel} · ${statusLabel}<br/>People Affected: ${inc.affectedCount.toLocaleString()}`
        );
        m.on('click', (e) => {
          if (callbacksRef.current.pinMode) return;
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectTarget?.(inc.id);
        });
      }
    }

    // 6. SOS Alerts
    if (layers.sos) {
      for (const sos of scopedSos) {
        const isSel = selectedTargetId === sos.id;
        const color =
          sos.status === 'Rescued'
            ? '#10B981'
            : sos.status === 'Dispatched'
              ? '#3B82F6'
              : '#EF4444';
        const urgencyLabel = sos.urgency === 'Moderate' ? 'Medium' : sos.urgency;

        const m = L.circleMarker([sos.coordinates.lat, sos.coordinates.lng], {
          radius: isSel ? 9 : 7,
          color: isSel ? '#FFFFFF' : '#060D1A',
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        }).addTo(group);

        m.bindTooltip(
          `<strong>SOS: ${sos.locationLabel}</strong><br/>${sos.district} · ${urgencyLabel} Urgency · ${sos.peopleCount} people`
        );
        m.on('click', (e) => {
          if (callbacksRef.current.pinMode) return;
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectTarget?.(sos.id);
        });
      }
    }

    // 7. Relief Centers
    if (layers.camps) {
      for (const camp of scopedCamps) {
        const isSel = selectedTargetId === camp.id;
        const m = L.circleMarker([camp.coordinates.lat, camp.coordinates.lng], {
          radius: isSel ? 10 : 8,
          color: isSel ? '#FFFFFF' : '#060D1A',
          weight: 2,
          fillColor: '#0EA5E9',
          fillOpacity: 0.95,
        }).addTo(group);

        m.bindTooltip(
          `<strong>${camp.name} (${camp.district})</strong><br/>${camp.currentOccupancy}/${camp.maxCapacity} beds used · ${camp.medicalBedsAvailable} medical beds`
        );
        m.on('click', (e) => {
          if (callbacksRef.current.pinMode) return;
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectTarget?.(camp.id);
        });
      }
    }

    // 8. Rescue Teams
    if (layers.teams) {
      for (const team of scopedTeams) {
        const isSel = selectedTargetId === team.id;
        const color =
          team.status === 'Available'
            ? '#10B981'
            : team.status === 'En Route'
              ? '#3B82F6'
              : team.status === 'On Scene'
                ? '#F59E0B'
                : '#94A3B8';
        const teamStatusLabel =
          team.status === 'Available'
            ? 'Ready'
            : team.status === 'En Route'
              ? 'On the Way'
              : team.status === 'On Scene'
                ? 'Helping Now'
                : 'Restocking';
        const m = L.circleMarker([team.coordinates.lat, team.coordinates.lng], {
          radius: isSel ? 9 : 6.5,
          color: isSel ? '#FFFFFF' : '#060D1A',
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        }).addTo(group);

        m.bindTooltip(
          `<strong>${team.name}</strong><br/>${team.district} · ${team.specialty} · ${teamStatusLabel}`
        );
        m.on('click', (e) => {
          if (callbacksRef.current.pinMode) return;
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectTarget?.(team.id);
        });
      }
    }

    // 9. Nearby OSM Buildings / Roads around Explored Location
    for (const nm of nearbyMarkers) {
      const m = L.circleMarker([nm.lat, nm.lng], {
        radius: 4.5,
        color: '#060D1A',
        weight: 1.5,
        fillColor: '#A855F7',
        fillOpacity: 0.9,
      }).addTo(group);
      m.bindTooltip(`<strong>${nm.name}</strong><br/>${nm.kind}`);
    }

    // 10. Location Explorer Pin
    if (exploreCoords) {
      L.circle([exploreCoords.lat, exploreCoords.lng], {
        radius: 350,
        color: '#38BDF8',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#38BDF8',
        fillOpacity: 0.08,
        interactive: false,
      }).addTo(group);

      const pin = L.circleMarker([exploreCoords.lat, exploreCoords.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#2563EB',
        fillOpacity: 1,
      }).addTo(group);
      pin.bindTooltip(
        `<strong>Explored Location</strong><br/>${exploreCoords.lat.toFixed(4)}, ${exploreCoords.lng.toFixed(4)}`
      );
    }

    // 11. Draft Pin for Adding Emergency
    if (draftCoords) {
      L.circleMarker([draftCoords.lat, draftCoords.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 2.5,
        fillColor: '#EF4444',
        fillOpacity: 1,
      }).addTo(group);
    }
  }, [
    draftCoords,
    exploreCoords,
    focusDistrict,
    incidents,
    layers,
    nearbyMarkers,
    reliefCamps,
    rescueTeams,
    selectedTargetId,
    selectedZoneId,
    showStreetCoverage,
    sosReports,
    streetCoveragePoints,
  ]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} z-0 rounded-t-xl overflow-hidden ${
        tileStyle === 'dark' ? 'resq-osm-dark' : ''
      }`}
      aria-label="Interactive OpenStreetMap and Satellite disaster map for Idukki and Wayanad, Kerala"
    />
  );
}
