import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { extractCityFromAddress, isMapsQuotaError } from '../lib/mapUtils';

export interface SelectedPlaceResult {
  name: string;
  formattedAddress: string;
  city: string;
  lat: number;
  lng: number;
  placeId?: string;
}

interface Props {
  placeholder?: string;
  ariaLabel?: string;
  biasLat?: number;
  biasLng?: number;
  onPlaceSelect: (place: SelectedPlaceResult) => void;
  className?: string;
}

/**
 * Accessible Places API (New) autocomplete search box built on AutocompleteSuggestion + Place.fetchFields.
 */
export function PlaceSearchInput({
  placeholder = 'Search any real place, address, campus, or city...',
  ariaLabel = 'Search real-world location',
  biasLat,
  biasLng,
  onPlaceSelect,
  className = '',
}: Props) {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState('');
  const [open, setOpen] = useState(false);
  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(
    inputValue,
    biasLat,
    biasLng
  );

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;

      setFetchingDetails(true);
      setDetailError(null);
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
        });

        const loc = place.location;
        if (!loc) {
          setDetailError('Selected place has no map coordinates. Try a nearby landmark.');
          return;
        }

        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const displayName = place.displayName || pred.text.text || 'Selected Location';
        const formattedAddress = place.formattedAddress || pred.text.text || displayName;
        const city = extractCityFromAddress(place.addressComponents, formattedAddress);

        setInputValue(displayName);
        setOpen(false);
        resetSession();
        onPlaceSelect({
          name: displayName,
          formattedAddress,
          city,
          lat,
          lng,
          placeId: pred.placeId,
        });
      } catch (err: unknown) {
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setDetailError('Could not load details for that place. Please try again.');
      } finally {
        setFetchingDetails(false);
      }
    },
    [placesLib, onPlaceSelect, resetSession]
  );

  const showDropdown =
    open && (suggestions.length > 0 || isLoading || Boolean(error) || Boolean(detailError));

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          value={inputValue}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setInputValue(e.target.value);
            setDetailError(null);
            setOpen(true);
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-[#F8FAFC] border border-slate-200 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none text-[#0B1120]"
        />
        {(isLoading || fetchingDetails) ? (
          <Loader2
            className="w-3.5 h-3.5 text-[#4F46E5] animate-spin absolute right-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        ) : (
          inputValue && (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                setDetailError(null);
                resetSession();
              }}
              aria-label="Clear location search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      {showDropdown && (
        <div
          role="listbox"
          aria-label="Location suggestions"
          className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-64 overflow-y-auto"
        >
          {error && (
            <div className="p-3 text-xs text-amber-900 bg-amber-50 flex items-center justify-between gap-2">
              <span>Location suggestions temporarily unavailable.</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold text-[#4F46E5] hover:underline shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {detailError && (
            <div className="p-3 text-xs text-red-700 bg-red-50">{detailError}</div>
          )}

          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text.text}
                type="button"
                role="option"
                onClick={() => {
                  void handleSelectSuggestion(suggestion);
                }}
                className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-indigo-50/70 transition-colors flex items-start gap-2.5 border-b border-slate-100 last:border-b-0"
              >
                <MapPin className="w-3.5 h-3.5 text-[#4F46E5] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="text-[#0B1120] leading-snug">{pred.text.text}</span>
              </button>
            );
          })}

          {!error && isLoading && suggestions.length === 0 && (
            <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4F46E5]" aria-hidden="true" />
              Searching Google Places...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
