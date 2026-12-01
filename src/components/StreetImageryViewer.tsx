import React, { useEffect, useRef, useState } from 'react';
import {
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  MoveHorizontal,
  RotateCcw,
  Satellite,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { GeoExploreResult, StreetImageryItem } from '../services/geoService';

interface StreetImageryViewerProps {
  exploreData: GeoExploreResult;
  onJumpToPoint: (lat: number, lng: number, label: string) => void;
  onSwitchToSatellite: () => void;
}

export function StreetImageryViewer({
  exploreData,
  onJumpToPoint,
  onSwitchToSatellite,
}: StreetImageryViewerProps) {
  const { streetImagery, district } = exploreData;
  const items = streetImagery.items;
  const [activeIndex, setActiveIndex] = useState(0);
  const [panPct, setPanPct] = useState(50);
  const [zoomScale, setZoomScale] = useState(1);
  const [imgError, setImgError] = useState(false);

  const dragRef = useRef<{ dragging: boolean; startX: number; startPan: number }>({
    dragging: false,
    startX: 0,
    startPan: 50,
  });

  useEffect(() => {
    setActiveIndex(0);
    setPanPct(50);
    setZoomScale(1);
    setImgError(false);
  }, [exploreData.lat, exploreData.lng]);

  const current: StreetImageryItem | undefined = items[activeIndex];

  useEffect(() => {
    setImgError(false);
    setPanPct(50);
    setZoomScale(1);
  }, [current?.id]);

  if (!streetImagery.available || !current) {
    const nearest = streetImagery.nearestDistrictCoverage;
    return (
      <div className="rounded-xl bg-[#060D1A] border border-slate-800 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-800/80 border border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
            <CameraOff className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-white">
              Public Street / 360° Imagery Unavailable Here
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">{streetImagery.message}</p>
            <p className="text-[11px] text-slate-400">
              Source checked: OpenStreetMap Panoramax public repository. No simulated or placeholder street photos are shown.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onSwitchToSatellite}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            <Satellite className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Inspect in Satellite View</span>
          </button>

          {nearest && (
            <button
              type="button"
              onClick={() =>
                onJumpToPoint(
                  nearest.lat,
                  nearest.lng,
                  `${district || 'Kerala'} Public ${nearest.is360 ? '360°' : 'Street'} Point`
                )
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#0B1426] hover:bg-slate-800 text-sky-300 border border-slate-700 transition-colors"
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Go to Nearest Public Photo ({(nearest.distanceMeters / 1000).toFixed(1)} km)
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isPano = current.viewType === '360' || current.viewType === 'wide-pano';
  const viewBadgeLabel =
    current.viewType === '360'
      ? '360° Public Panorama'
      : current.viewType === 'wide-pano'
        ? `Wide Street Panorama (${current.fieldOfView}°)`
        : 'Public Street-Level Photo (Non-360°)';

  const headingDeg = Math.round((current.azimuth + (panPct - 50) * 3.6 + 360) % 360);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startPan: panPct,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const sensitivity = isPano ? 0.22 : 0.14;
    const next = Math.max(0, Math.min(100, dragRef.current.startPan - dx * sensitivity));
    setPanPct(next);
  };

  const handlePointerUp = () => {
    dragRef.current.dragging = false;
  };

  return (
    <div className="rounded-xl bg-[#060D1A] border border-slate-800 overflow-hidden space-y-0">
      {/* Top Imagery Status Bar */}
      <div className="px-3.5 py-2.5 bg-[#091224] border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sky-300">{viewBadgeLabel}</span>
          <span className="text-slate-500">·</span>
          <span className="font-mono text-slate-300 tabular-nums">{current.distanceMeters}m from pin</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
          <Compass className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
          <span>{headingDeg}°</span>
        </div>
      </div>

      {/* Interactive Panorama / Street Photo Stage */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative h-[240px] sm:h-[260px] bg-slate-950 overflow-hidden select-none cursor-grab active:cursor-grabbing"
      >
        {imgError ? (
          <div className="h-full flex flex-col items-center justify-center p-4 text-center space-y-2">
            <CameraOff className="w-6 h-6 text-slate-500" aria-hidden="true" />
            <div className="text-xs text-slate-300">
              Could not load this image file from Panoramax right now.
            </div>
            <a
              href={current.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-blue-400 hover:underline inline-flex items-center gap-1"
            >
              <span>Open source record</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        ) : (
          <img
            src={current.imageUrl}
            alt={`${viewBadgeLabel} near ${exploreData.placeName}`}
            draggable={false}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-75"
            style={{
              objectPosition: `${panPct}% 50%`,
              transform: `scale(${zoomScale})`,
            }}
          />
        )}

        {/* Drag Hint & Zoom Controls */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
          <div className="px-2.5 py-1 rounded bg-slate-950/80 border border-slate-700/80 text-[11px] text-slate-200 inline-flex items-center gap-1.5">
            <MoveHorizontal className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
            <span>{isPano ? 'Drag left/right to pan 360°' : 'Drag or zoom street photo'}</span>
          </div>

          <div className="flex items-center gap-1 pointer-events-auto">
            <button
              type="button"
              aria-label="Pan left"
              onClick={() => setPanPct((p) => Math.max(0, p - 15))}
              className="p-1.5 rounded bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Pan right"
              onClick={() => setPanPct((p) => Math.min(100, p + 15))}
              className="p-1.5 rounded bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Zoom in street image"
              onClick={() => setZoomScale((z) => Math.min(2.4, Number((z + 0.3).toFixed(1))))}
              className="p-1.5 rounded bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Zoom out street image"
              onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.3).toFixed(1))))}
              className="p-1.5 rounded bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Reset view"
              onClick={() => {
                setPanPct(50);
                setZoomScale(1);
              }}
              className="p-1.5 rounded bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-200"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Frame Switcher & Attribution */}
      <div className="p-3 space-y-2 text-[11px] text-slate-400">
        {items.length > 1 && (
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="px-2.5 py-1 rounded bg-[#0B1426] hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs"
            >
              Prev Frame
            </button>
            <span className="font-mono text-slate-300 tabular-nums">
              Capture {activeIndex + 1} of {items.length}
            </span>
            <button
              type="button"
              disabled={activeIndex >= items.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(items.length - 1, i + 1))}
              className="px-2.5 py-1 rounded bg-[#0B1426] hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs"
            >
              Next Frame
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Contributor: <strong className="text-slate-200">{current.producer}</strong> ({current.license})
          </span>
          <a
            href={current.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            <span>Panoramax Source</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <div className="font-mono tabular-nums text-slate-500">
          GPS: {current.lat.toFixed(5)}, {current.lng.toFixed(5)}
          {current.capturedAt ? ` · Captured ${current.capturedAt.slice(0, 10)}` : ''}
        </div>
      </div>
    </div>
  );
}
