import React, { useEffect, useRef } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { DEFAULT_MAP_CENTER, isValidCoordinate, roundApproxCoordinate } from '../lib/mapUtils';

const HAS_MAPS_KEY = Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim());

function PickerSync({
  lat,
  lng,
  color,
}: {
  lat: number;
  lng: number;
  color: string;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || !isValidCoordinate(lat, lng)) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);

  useEffect(() => {
    if (!map || !mapsLib || !isValidCoordinate(lat, lng)) return;
    if (circleRef.current) {
      circleRef.current.setMap(null);
      circleRef.current = null;
    }
    const circle = new mapsLib.Circle({
      map,
      center: { lat, lng },
      radius: 220,
      strokeColor: color,
      strokeOpacity: 0.75,
      strokeWeight: 1.8,
      fillColor: color,
      fillOpacity: 0.16,
      clickable: false,
    });
    circleRef.current = circle;
    return () => {
      circle.setMap(null);
      circleRef.current = null;
    };
  }, [map, mapsLib, lat, lng, color]);

  return null;
}

interface Props {
  lat: number;
  lng: number;
  mode: 'lost' | 'found';
  onPickCoordinate: (lat: number, lng: number) => void;
}

/**
 * Interactive Google Map pin picker used in ReportItemForm Step 2 so users can click any real-world
 * area to set the approximate lost/found zone.
 */
export function LocationPickerMap({ lat, lng, mode, onPickCoordinate }: Props) {
  const valid = isValidCoordinate(lat, lng);
  const center = valid ? { lat, lng } : DEFAULT_MAP_CENTER;
  const accentColor = mode === 'lost' ? '#D97706' : '#059669';

  if (!HAS_MAPS_KEY) {
    return null;
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span className="font-medium text-[#0B1120]">
          Interactive Map Pin — Click anywhere on the map to adjust the approximate zone
        </span>
        <span className="font-mono text-[11px] text-slate-500">
          {center.lat.toFixed(4)}, {center.lng.toFixed(4)}
        </span>
      </div>
      <div
        data-testid="report-location-picker-map"
        className="w-full h-[250px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
      >
        <GoogleMap
          defaultCenter={center}
          defaultZoom={14}
          mapId="DEMO_MAP_ID"
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          fullscreenControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
          onClick={(ev) => {
            const clicked = ev.detail.latLng;
            if (!clicked) return;
            onPickCoordinate(
              roundApproxCoordinate(clicked.lat),
              roundApproxCoordinate(clicked.lng)
            );
          }}
        >
          <PickerSync lat={center.lat} lng={center.lng} color={accentColor} />
          <AdvancedMarker position={center} title="Selected Approximate Zone">
            <Pin
              background={accentColor}
              borderColor={mode === 'lost' ? '#92400E' : '#065F46'}
              glyphColor="#FFFFFF"
            />
          </AdvancedMarker>
        </GoogleMap>
      </div>
    </div>
  );
}
