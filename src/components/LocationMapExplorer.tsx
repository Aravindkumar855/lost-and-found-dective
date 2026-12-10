import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowRight,
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  Loader2,
  MapPin,
  Maximize2,
  Navigation,
  Search,
  Shield,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { haversineKm } from '../lib/matchingEngine';
import {
  computeBoundsLiteral,
  computeMapCenter,
  DEFAULT_MAP_CENTER,
  formatApproxZoneCoords,
  isValidCoordinate,
  type LatLngPoint,
} from '../lib/mapUtils';
import { ITEM_CATEGORIES, type ItemCategory, type ItemReport, type MatchRecord } from '../types/findit';
import { PlaceSearchInput, type SelectedPlaceResult } from './PlaceSearchInput';

const HAS_MAPS_KEY = Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim());

/**
 * Imperatively manages Google Maps Circle (privacy radius) and dashed Polyline (AI match links)
 * using useRef so overlays never trigger React render loops.
 */
function MapGeometryOverlays({
  reports,
  matches,
  selectedReportId,
  onSelectReport,
}: {
  reports: ItemReport[];
  matches: MatchRecord[];
  selectedReportId: string | null;
  onSelectReport: (reportId: string) => void;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const onSelectRef = useRef(onSelectReport);

  useEffect(() => {
    onSelectRef.current = onSelectReport;
  });

  // Render approximate privacy circles (~220m radius) and AI match polylines
  useEffect(() => {
    if (!map || !mapsLib) return;

    // Clear previous overlays cleanly
    for (const c of circlesRef.current) c.setMap(null);
    for (const p of polylinesRef.current) p.setMap(null);
    circlesRef.current = [];
    polylinesRef.current = [];

    const reportById: Record<string, ItemReport> = {};
    for (const r of reports) {
      if (isValidCoordinate(r.approxLat, r.approxLng)) {
        reportById[r.reportId] = r;
      }
    }

    // Approximate radius zones
    for (const r of reports) {
      if (!isValidCoordinate(r.approxLat, r.approxLng)) continue;
      const isSelected = r.reportId === selectedReportId;
      const isLost = r.reportType === 'lost';
      const color = isLost ? '#D97706' : '#059669';

      const circle = new mapsLib.Circle({
        map,
        center: { lat: r.approxLat, lng: r.approxLng },
        radius: isSelected ? 280 : 190,
        strokeColor: isSelected ? '#4F46E5' : color,
        strokeOpacity: isSelected ? 0.9 : 0.45,
        strokeWeight: isSelected ? 2.2 : 1.25,
        fillColor: color,
        fillOpacity: isSelected ? 0.2 : 0.11,
        clickable: true,
        zIndex: isSelected ? 20 : 10,
      });

      circle.addListener('click', () => {
        onSelectRef.current(r.reportId);
      });

      circlesRef.current.push(circle);
    }

    // Dashed AI match pair connectors
    const lineSymbol: google.maps.Symbol = {
      path: 'M 0,-1 0,1',
      strokeOpacity: 0.9,
      scale: 2.5,
    };

    for (const m of matches) {
      const lost = reportById[m.lostReportId];
      const found = reportById[m.foundReportId];
      if (!lost || !found) continue;

      const isHigh = m.confidenceTier === 'high';
      const polyline = new mapsLib.Polyline({
        map,
        path: [
          { lat: lost.approxLat, lng: lost.approxLng },
          { lat: found.approxLat, lng: found.approxLng },
        ],
        geodesic: true,
        strokeOpacity: 0,
        strokeColor: isHigh ? '#4F46E5' : '#64748B',
        icons: [
          {
            icon: { ...lineSymbol, strokeColor: isHigh ? '#4F46E5' : '#64748B' },
            offset: '0',
            repeat: '12px',
          },
        ],
        zIndex: 15,
      });

      polylinesRef.current.push(polyline);
    }

    return () => {
      for (const c of circlesRef.current) c.setMap(null);
      for (const p of polylinesRef.current) p.setMap(null);
      circlesRef.current = [];
      polylinesRef.current = [];
    };
  }, [map, mapsLib, reports, matches, selectedReportId]);

  return null;
}

/**
 * Smoothly handles camera pan/zoom commands from parent actions (selected item, Fit All, My Location, Place Search).
 */
function MapCameraController({
  focusTarget,
  fitPointsTrigger,
  pointsToFit,
}: {
  focusTarget: { lat: number; lng: number; zoom?: number; seq: number } | null;
  fitPointsTrigger: number;
  pointsToFit: LatLngPoint[];
}) {
  const map = useMap();
  const pointsRef = useRef(pointsToFit);

  useEffect(() => {
    pointsRef.current = pointsToFit;
  });

  useEffect(() => {
    if (!map || !focusTarget) return;
    if (!isValidCoordinate(focusTarget.lat, focusTarget.lng)) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    if (focusTarget.zoom !== undefined) {
      map.setZoom(focusTarget.zoom);
    }
  }, [map, focusTarget?.lat, focusTarget?.lng, focusTarget?.zoom, focusTarget?.seq]);

  useEffect(() => {
    if (!map || fitPointsTrigger === 0) return;
    const bounds = computeBoundsLiteral(pointsRef.current);
    if (!bounds) return;
    map.fitBounds(bounds, 48);
  }, [map, fitPointsTrigger]);

  return null;
}

export function LocationMapExplorer() {
  const {
    lostItems,
    foundItems,
    matches,
    selectedReportId: contextSelectedReportId,
    setSelectedMatchId,
    openItemDetail,
    setView,
    showToast,
  } = useFindIt();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ItemCategory>('all');
  const [sinceDate, setSinceDate] = useState('');
  const [activeReportId, setActiveReportId] = useState<string>(
    contextSelectedReportId || 'lost_demo_1'
  );
  const [infoOpenId, setInfoOpenId] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');

  // Real user GPS location (explicitly opt-in via button click)
  const [userLocation, setUserLocation] = useState<LatLngPoint | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);

  // Real-world searched place pin
  const [searchedPlace, setSearchedPlace] = useState<SelectedPlaceResult | null>(null);

  // Camera imperative triggers
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [fitPointsTrigger, setFitPointsTrigger] = useState<number>(0);

  // Sync deep-linked report from Item Detail page ("Explore Approximate Zone on Map")
  useEffect(() => {
    if (!contextSelectedReportId) return;
    setActiveReportId(contextSelectedReportId);
    const all = [...lostItems, ...foundItems];
    const target = all.find((r) => r.reportId === contextSelectedReportId);
    if (target && isValidCoordinate(target.approxLat, target.approxLng)) {
      setFocusTarget({
        lat: target.approxLat,
        lng: target.approxLng,
        zoom: 14,
        seq: Date.now(),
      });
      setInfoOpenId(target.reportId);
    }
  }, [contextSelectedReportId, lostItems, foundItems]);

  const visibleReports = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...lostItems, ...foundItems]
      .filter((r) => r.visibility === 'public')
      .filter((r) => (typeFilter === 'all' ? true : r.reportType === typeFilter))
      .filter((r) => (categoryFilter === 'all' ? true : r.category === categoryFilter))
      .filter((r) => (sinceDate ? r.eventDate >= sinceDate : true))
      .filter((r) => {
        if (!q) return true;
        return (
          r.itemName.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
        );
      });
  }, [lostItems, foundItems, query, typeFilter, categoryFilter, sinceDate]);

  const selectedReport: ItemReport | null =
    visibleReports.find((r) => r.reportId === activeReportId) || visibleReports[0] || null;

  const validPoints = useMemo(() => {
    const pts: LatLngPoint[] = visibleReports
      .filter((r) => isValidCoordinate(r.approxLat, r.approxLng))
      .map((r) => ({ lat: r.approxLat, lng: r.approxLng }));
    if (userLocation) pts.push(userLocation);
    if (searchedPlace) pts.push({ lat: searchedPlace.lat, lng: searchedPlace.lng });
    return pts;
  }, [visibleReports, userLocation, searchedPlace]);

  const initialCenter = useMemo(
    () =>
      selectedReport && isValidCoordinate(selectedReport.approxLat, selectedReport.approxLng)
        ? { lat: selectedReport.approxLat, lng: selectedReport.approxLng }
        : computeMapCenter(validPoints, DEFAULT_MAP_CENTER),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const handleSelectReport = useCallback(
    (reportId: string, openPopup = true) => {
      setActiveReportId(reportId);
      const found = visibleReports.find((r) => r.reportId === reportId);
      if (found && isValidCoordinate(found.approxLat, found.approxLng)) {
        setFocusTarget({
          lat: found.approxLat,
          lng: found.approxLng,
          zoom: 14,
          seq: Date.now(),
        });
        if (openPopup) setInfoOpenId(reportId);
      }
    },
    [visibleReports]
  );

  const handlePlaceSelect = useCallback((place: SelectedPlaceResult) => {
    setSearchedPlace(place);
    setInfoOpenId(null);
    setFocusTarget({
      lat: place.lat,
      lng: place.lng,
      zoom: 14,
      seq: Date.now(),
    });
  }, []);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('error', 'Browser geolocation is not supported on this device.');
      return;
    }
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setUserLocation(coords);
        setFocusTarget({ lat: coords.lat, lng: coords.lng, zoom: 14, seq: Date.now() });
        setLocatingUser(false);
        showToast('success', 'Centered map on your current GPS location.');
      },
      (err) => {
        setLocatingUser(false);
        if (err.code === err.PERMISSION_DENIED) {
          showToast('error', 'Location permission was declined. You can search any city or address instead.');
        } else {
          showToast('error', 'Unable to determine your current location right now.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [showToast]);

  const handleFitAllZones = useCallback(() => {
    setInfoOpenId(null);
    setFitPointsTrigger((c) => c + 1);
  }, []);

  const nearbyOppositeReports = useMemo(() => {
    if (!selectedReport) return [];
    const pool = selectedReport.reportType === 'lost' ? foundItems : lostItems;
    return pool
      .filter((r) => r.visibility === 'public')
      .map((r) => ({
        report: r,
        distanceKm: haversineKm(
          selectedReport.approxLat,
          selectedReport.approxLng,
          r.approxLat,
          r.approxLng
        ),
      }))
      .sort(
        (a, b) =>
          (Number.isNaN(a.distanceKm) ? 999 : a.distanceKm) -
          (Number.isNaN(b.distanceKm) ? 999 : b.distanceKm)
      );
  }, [selectedReport, lostItems, foundItems]);

  const distanceFromUserKm = useMemo(() => {
    if (!userLocation || !selectedReport) return null;
    if (!isValidCoordinate(selectedReport.approxLat, selectedReport.approxLng)) return null;
    return haversineKm(
      userLocation.lat,
      userLocation.lng,
      selectedReport.approxLat,
      selectedReport.approxLng
    );
  }, [userLocation, selectedReport]);

  const infoReport = useMemo(
    () => visibleReports.find((r) => r.reportId === infoOpenId) || null,
    [visibleReports, infoOpenId]
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5] mb-1">
            Interactive Google Maps Explorer · Privacy-Protected Proximity Zones
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            Location Discovery Map
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Explore real-world streets, landmarks, and approximate lost &amp; found zones, search any location globally, or jump to your live GPS position.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3.5 py-2 shrink-0">
          <Shield className="w-4 h-4 text-[#4F46E5] shrink-0" aria-hidden="true" />
          Approximate zones only — exact street addresses stay private.
        </div>
      </div>

      {/* Filters & Real-World Place Search */}
      <div className="surface-card p-4 space-y-3">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-5">
            {HAS_MAPS_KEY ? (
              <PlaceSearchInput
                placeholder="Jump to any real city, campus, transit hub, or address..."
                ariaLabel="Search real-world place on Google Maps"
                biasLat={selectedReport?.approxLat ?? DEFAULT_MAP_CENTER.lat}
                biasLng={selectedReport?.approxLng ?? DEFAULT_MAP_CENTER.lng}
                onPlaceSelect={handlePlaceSelect}
              />
            ) : (
              <div className="text-xs text-slate-500 px-3 py-2 bg-[#F8FAFC] border border-slate-200 rounded-lg">
                Configure Google Maps API key to enable live global place search.
              </div>
            )}
          </div>

          <div className="lg:col-span-4 relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter reports by item, building, or city..."
              aria-label="Filter listed reports"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-[#F8FAFC] border border-slate-200 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3 flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locatingUser}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {locatingUser ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              My Location
            </button>
            <button
              type="button"
              onClick={handleFitAllZones}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0B1120] bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              Fit All
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All Zones' },
                { id: 'lost', label: 'Lost' },
                { id: 'found', label: 'Found' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === t.id
                    ? 'bg-white text-[#0B1120] shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-[#0B1120]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter map by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | ItemCategory)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:border-[#4F46E5] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {ITEM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <label htmlFor="mapSinceDate" className="text-xs text-slate-600">
              Since:
            </label>
            <input
              id="mapSinceDate"
              type="date"
              value={sinceDate}
              onChange={(e) => setSinceDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:border-[#4F46E5] focus:outline-none"
            />
            {sinceDate && (
              <button
                type="button"
                onClick={() => setSinceDate('')}
                className="text-xs font-semibold text-[#4F46E5] hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMapType((prev) => (prev === 'roadmap' ? 'hybrid' : 'roadmap'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
          >
            <Layers className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
            {mapType === 'roadmap' ? 'Satellite View' : 'Map View'}
          </button>

          <span className="ml-auto text-xs text-slate-500 font-mono tabular-nums">
            {visibleReports.length} zone{visibleReports.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Interactive Google Map */}
        <div className="lg:col-span-8 surface-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="flex items-center gap-1.5 font-semibold text-[#0B1120]">
              <Compass className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
              Live Google Maps View · Dashed lines connect active AI match pairs
            </span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] inline-block" />
                Lost Zone
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#059669] inline-block" />
                Found Zone
              </span>
              {userLocation && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
                  You
                </span>
              )}
            </div>
          </div>

          <div
            data-testid="real-google-map-container"
            className="relative w-full h-[440px] sm:h-[520px] bg-slate-100"
          >
            {HAS_MAPS_KEY ? (
              <GoogleMap
                defaultCenter={initialCenter}
                defaultZoom={12}
                mapId="DEMO_MAP_ID"
                mapTypeId={mapType}
                gestureHandling="greedy"
                streetViewControl={false}
                mapTypeControl={false}
                fullscreenControl={true}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
                onClick={() => setInfoOpenId(null)}
              >
                <MapCameraController
                  focusTarget={focusTarget}
                  fitPointsTrigger={fitPointsTrigger}
                  pointsToFit={validPoints}
                />

                <MapGeometryOverlays
                  reports={visibleReports}
                  matches={matches}
                  selectedReportId={selectedReport?.reportId || null}
                  onSelectReport={(id) => handleSelectReport(id, true)}
                />

                {/* Lost & Found Report Markers */}
                {visibleReports.map((r) => {
                  if (!isValidCoordinate(r.approxLat, r.approxLng)) return null;
                  const isSelected = selectedReport?.reportId === r.reportId;
                  const isLost = r.reportType === 'lost';
                  return (
                    <AdvancedMarker
                      key={r.reportId}
                      position={{ lat: r.approxLat, lng: r.approxLng }}
                      title={`${isLost ? 'LOST' : 'FOUND'}: ${r.itemName} (${r.location}, ${r.city})`}
                      zIndex={isSelected ? 50 : 20}
                      onClick={() => handleSelectReport(r.reportId, true)}
                    >
                      <Pin
                        background={isLost ? '#D97706' : '#059669'}
                        borderColor={isSelected ? '#0B1120' : isLost ? '#92400E' : '#065F46'}
                        glyphColor="#FFFFFF"
                        scale={isSelected ? 1.25 : 1}
                      />
                    </AdvancedMarker>
                  );
                })}

                {/* User's Current Real GPS Marker */}
                {userLocation && (
                  <AdvancedMarker
                    position={userLocation}
                    title="Your Current Location"
                    zIndex={60}
                  >
                    <div className="flex flex-col items-center">
                      <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md ring-4 ring-blue-500/25" />
                    </div>
                  </AdvancedMarker>
                )}

                {/* Searched Place Marker */}
                {searchedPlace && (
                  <AdvancedMarker
                    position={{ lat: searchedPlace.lat, lng: searchedPlace.lng }}
                    title={searchedPlace.name}
                    zIndex={55}
                  >
                    <Pin background="#4F46E5" borderColor="#312E81" glyphColor="#FFFFFF" scale={1.1} />
                  </AdvancedMarker>
                )}

                {/* InfoWindow for Active Report */}
                {infoReport && isValidCoordinate(infoReport.approxLat, infoReport.approxLng) && (
                  <InfoWindow
                    position={{ lat: infoReport.approxLat, lng: infoReport.approxLng }}
                    pixelOffset={[0, -34]}
                    onCloseClick={() => setInfoOpenId(null)}
                    maxWidth={260}
                  >
                    <div className="p-1 space-y-1.5 text-[#0B1120]">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#4F46E5]">
                        {infoReport.reportType === 'lost' ? 'Lost Item' : 'Found Item'} ·{' '}
                        {infoReport.category}
                      </p>
                      <p className="text-sm font-bold leading-snug">{infoReport.itemName}</p>
                      <p className="text-xs text-slate-600">
                        {infoReport.location}, {infoReport.city}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {infoReport.eventDate} ·{' '}
                        {formatApproxZoneCoords(infoReport.approxLat, infoReport.approxLng)}
                      </p>
                      <button
                        type="button"
                        onClick={() => openItemDetail(infoReport.reportId)}
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:underline"
                      >
                        View Full Details
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-600">
                <MapPin className="w-8 h-8 text-[#4F46E5] mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#0B1120]">
                  Google Maps API key not configured
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Set VITE_GOOGLE_MAPS_API_KEY in your environment to render live Google Maps tiles and place search.
                </p>
              </div>
            )}
          </div>

          {searchedPlace && (
            <div className="px-4 py-2.5 bg-indigo-50/70 border-t border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 text-[#0B1120]">
                <Navigation className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" aria-hidden="true" />
                <strong>Searched place:</strong> {searchedPlace.formattedAddress} (
                <span className="font-mono">
                  {formatApproxZoneCoords(searchedPlace.lat, searchedPlace.lng)}
                </span>
                )
              </span>
              <button
                type="button"
                onClick={() => setSearchedPlace(null)}
                className="font-semibold text-[#4F46E5] hover:underline"
              >
                Clear Pin
              </button>
            </div>
          )}
        </div>

        {/* Right Panel: Selected Zone + Nearby Haversine Matches */}
        <aside className="lg:col-span-4 space-y-4">
          {selectedReport ? (
            <div className="surface-card p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#4F46E5]">
                  {selectedReport.reportType === 'lost' ? 'Lost Item Zone' : 'Found Item Zone'} ·{' '}
                  {selectedReport.category}
                </p>
                <h2 className="text-lg font-bold text-[#0B1120] mt-1">{selectedReport.itemName}</h2>
                <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  {selectedReport.location}, {selectedReport.city}
                </p>
                <p className="text-xs font-mono text-slate-500 mt-1">
                  Approx: {formatApproxZoneCoords(selectedReport.approxLat, selectedReport.approxLng)}{' '}
                  · {selectedReport.eventDate}
                </p>
                {distanceFromUserKm !== null && Number.isFinite(distanceFromUserKm) && (
                  <p className="text-xs font-medium text-blue-700 mt-1.5">
                    Approx. {distanceFromUserKm.toFixed(2)} km from your current location
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openItemDetail(selectedReport.reportId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1120] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    Open Full Item Details
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectReport(selectedReport.reportId, true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors"
                  >
                    Center on Map
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100">
                <h3 className="text-xs font-bold text-[#0B1120] mb-2.5">
                  Nearby {selectedReport.reportType === 'lost' ? 'Found' : 'Lost'} Reports by Distance
                </h3>
                <div className="space-y-2.5">
                  {nearbyOppositeReports.slice(0, 4).map(({ report, distanceKm }) => {
                    const pairMatch = matches.find(
                      (m) =>
                        (m.lostReportId === selectedReport.reportId &&
                          m.foundReportId === report.reportId) ||
                        (m.foundReportId === selectedReport.reportId &&
                          m.lostReportId === report.reportId)
                    );
                    return (
                      <div
                        key={report.reportId}
                        className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#0B1120] truncate">
                            {report.itemName}
                          </span>
                          <span className="font-mono text-[#4F46E5] font-semibold whitespace-nowrap tabular-nums">
                            {Number.isFinite(distanceKm) ? `${distanceKm.toFixed(2)} km` : 'N/A'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {report.location}, {report.city} · {report.eventDate}
                        </p>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => openItemDetail(report.reportId)}
                            className="text-[11px] font-medium text-slate-600 hover:text-[#0B1120]"
                          >
                            View item
                          </button>
                          {pairMatch && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMatchId(pairMatch.matchId);
                                setView('dashboard');
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4F46E5] hover:underline"
                            >
                              AI Match {pairMatch.confidenceScore}%
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="surface-card p-6 text-sm text-slate-500">
              No reports match the current filters.
            </div>
          )}

          {/* Accessible Location List */}
          <div className="surface-card p-4">
            <h3 className="text-xs font-bold text-[#0B1120] mb-2.5">All Filtered Area Listings</h3>
            <div className="space-y-1 max-h-[240px] overflow-y-auto">
              {visibleReports.map((r) => (
                <button
                  key={r.reportId}
                  type="button"
                  onClick={() => handleSelectReport(r.reportId, true)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                    selectedReport?.reportId === r.reportId
                      ? 'bg-indigo-50 text-[#0B1120] font-semibold'
                      : 'hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="truncate">
                    <span
                      className={
                        r.reportType === 'lost'
                          ? 'text-[#D97706] font-mono mr-1.5'
                          : 'text-[#059669] font-mono mr-1.5'
                      }
                    >
                      {r.reportType === 'lost' ? 'LOST' : 'FOUND'}
                    </span>
                    {r.itemName}
                  </span>
                  <span className="text-slate-500 shrink-0">{r.city}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
