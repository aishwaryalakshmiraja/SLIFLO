import type { DistrictScope, KeralaDistrict } from '../types/command';

export interface GeoSearchResult {
  id: string;
  name: string;
  displayName: string;
  district: KeralaDistrict;
  category: string;
  lat: number;
  lng: number;
  source: string;
}

export interface StreetImageryItem {
  id: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  viewType: '360' | 'wide-pano' | 'street-photo';
  is360: boolean;
  fieldOfView: number;
  azimuth: number;
  capturedAt: string;
  producer: string;
  license: string;
  imageUrl: string;
  hdUrl: string;
  thumbUrl: string;
  sourceUrl: string;
}

export interface NearbyRoadItem {
  name: string;
  kind: string;
  distanceMeters: number;
  lat: number;
  lng: number;
}

export interface NearbyBuildingItem {
  name: string;
  category: string;
  distanceMeters: number;
  lat: number;
  lng: number;
}

export interface GeoExploreResult {
  lat: number;
  lng: number;
  district: KeralaDistrict | null;
  placeName: string;
  displayName: string;
  address: {
    road: string;
    locality: string;
    taluk: string;
    district: string;
    postcode: string;
  };
  roads: NearbyRoadItem[];
  buildings: NearbyBuildingItem[];
  surroundings: NearbyBuildingItem[];
  streetImagery: {
    available: boolean;
    coverageStatus: '360-available' | 'street-photo-available' | 'unavailable';
    message: string;
    items: StreetImageryItem[];
    nearestDistrictCoverage: StreetImageryItem | null;
  };
  sources: {
    geocoder: string;
    imagery: string;
  };
}

export async function searchKeralaLocations(
  query: string,
  district: DistrictScope,
  signal?: AbortSignal
): Promise<GeoSearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    district,
  });
  const res = await fetch(`/api/geo/search?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error('Could not search locations in Idukki and Wayanad.');
  }
  const data = (await res.json()) as { results?: GeoSearchResult[] };
  return data.results || [];
}

export async function exploreKeralaLocation(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<GeoExploreResult> {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
  });
  const res = await fetch(`/api/geo/explore?${params.toString()}`, { signal });
  if (!res.ok) {
    throw new Error('Could not inspect this location right now.');
  }
  return (await res.json()) as GeoExploreResult;
}

export async function fetchKeralaStreetCoverage(
  district: DistrictScope,
  signal?: AbortSignal
): Promise<StreetImageryItem[]> {
  const params = new URLSearchParams({ district });
  const res = await fetch(`/api/geo/street-coverage?${params.toString()}`, { signal });
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as { points?: StreetImageryItem[] };
  return data.points || [];
}
