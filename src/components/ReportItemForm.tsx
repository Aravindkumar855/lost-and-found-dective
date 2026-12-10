import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Crosshair,
  ExternalLink,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useFindIt, type SubmitReportResult } from '../context/FindItContext';
import {
  analyzeItemWithAI,
  checkDuplicatesAPI,
  type DuplicatePreviewHit,
} from '../lib/apiClient';
import { validateItemReportInput } from '../lib/matchingEngine';
import { formatApproxZoneCoords, roundApproxCoordinate } from '../lib/mapUtils';
import {
  ITEM_CATEGORIES,
  type ContactPreference,
  type ItemCategory,
} from '../types/findit';
import { ConfidenceRing, ImageWithFallback } from './ui/DesignSystem';
import { PlaceSearchInput, type SelectedPlaceResult } from './PlaceSearchInput';
import { LocationPickerMap } from './LocationPickerMap';

interface Props {
  mode: 'lost' | 'found';
}

const PRESET_ZONES = [
  { label: 'Central University Library, Seattle', location: 'Central University Library', city: 'Seattle', lat: 47.6556, lng: -122.3078 },
  { label: 'Science Quad Courtyard, Seattle', location: 'Science Quad Courtyard', city: 'Seattle', lat: 47.6533, lng: -122.3051 },
  { label: 'Downtown Transit Shelter, Seattle', location: 'Pine Street Transit Shelter', city: 'Seattle', lat: 47.6119, lng: -122.3331 },
  { label: 'Northgate Transit Hub, Seattle', location: 'Northgate Transit Hub', city: 'Seattle', lat: 47.7022, lng: -122.3274 },
  { label: 'Southside Marina Park, Bellevue', location: 'Southside Marina Park', city: 'Bellevue', lat: 47.5812, lng: -122.1955 },
];

const STEPS = [
  { id: 1, title: 'Item & Photos', short: 'Details' },
  { id: 2, title: 'Time & Location', short: 'Location' },
  { id: 3, title: 'Privacy & Custody', short: 'Verification' },
  { id: 4, title: 'Review & Match', short: 'Review' },
] as const;

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ReportItemForm({ mode }: Props) {
  const {
    submitReport,
    assistantDraft,
    setAssistantDraft,
    setSelectedMatchId,
    openItemDetail,
    setView,
    showToast,
    clearToast,
  } = useFindIt();

  const todayStr = new Date().toISOString().slice(0, 10);
  const isLost = mode === 'lost';

  const [step, setStep] = useState<number>(1);
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Bags and wallets');
  const [description, setDescription] = useState('');
  const [eventDate, setEventDate] = useState(todayStr);
  const [eventTime, setEventTime] = useState('14:00');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState('Seattle');
  const [approxLat, setApproxLat] = useState<number>(47.6556);
  const [approxLng, setApproxLng] = useState<number>(-122.3078);
  const [brand, setBrand] = useState('');
  const [color, setColor] = useState('');
  const [distinguishingFeatures, setDistinguishingFeatures] = useState('');
  const [privateIdentifyingDetails, setPrivateIdentifyingDetails] = useState('');
  const [safeStorageNotes, setSafeStorageNotes] = useState('');
  const [itemCustodyStatus, setItemCustodyStatus] = useState('Safe with Finder');
  const [contactPreference, setContactPreference] = useState<ContactPreference>('in_app');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiPreviewNote, setAiPreviewNote] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<SubmitReportResult | null>(null);

  // Live pre-submission duplicate screening
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);
  const [duplicateHits, setDuplicateHits] = useState<DuplicatePreviewHit[]>([]);
  const [duplicateCheckedOnce, setDuplicateCheckedOnce] = useState(false);
  const [duplicateCheckError, setDuplicateCheckError] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);

  // Reset isolated form state & clear active toasts when mode switches between lost and found
  useEffect(() => {
    setStep(1);
    setItemName('');
    setCategory('Bags and wallets');
    setDescription('');
    setBrand('');
    setColor('');
    setDistinguishingFeatures('');
    setPrivateIdentifyingDetails('');
    setSafeStorageNotes('');
    setImageUrls([]);
    setAiPreviewNote(null);
    setErrors({});
    setSubmissionResult(null);
    setDuplicateHits([]);
    setDuplicateCheckedOnce(false);
    setDuplicateCheckError(false);
    clearToast();
  }, [mode, clearToast]);

  // Absorb draft from AI Detective Assistant if matching mode
  useEffect(() => {
    if (!assistantDraft) return;
    if (assistantDraft.reportType && assistantDraft.reportType !== mode) return;
    if (assistantDraft.itemName) setItemName(assistantDraft.itemName);
    if (assistantDraft.category) setCategory(assistantDraft.category);
    if (assistantDraft.brand) setBrand(assistantDraft.brand);
    if (assistantDraft.color) setColor(assistantDraft.color);
    if (assistantDraft.description) setDescription(assistantDraft.description);
    if (assistantDraft.distinguishingFeatures) setDistinguishingFeatures(assistantDraft.distinguishingFeatures);
    if (assistantDraft.eventDate) setEventDate(assistantDraft.eventDate);
    if (assistantDraft.location) setLocation(assistantDraft.location);
    if (assistantDraft.city) setCity(assistantDraft.city);
    if (assistantDraft.imageDataUrl) {
      setImageUrls((prev) =>
        prev.includes(assistantDraft.imageDataUrl!) ? prev : [assistantDraft.imageDataUrl!, ...prev].slice(0, 5)
      );
    }
    setAssistantDraft(null);
    showToast('info', 'AI Detective Assistant pre-filled your report details.');
  }, [assistantDraft, mode, setAssistantDraft, showToast]);

  // Automatically run live duplicate screening when entering Step 4
  useEffect(() => {
    if (step !== 4 || !itemName.trim()) return;
    let active = true;
    setCheckingDuplicates(true);
    setDuplicateCheckError(false);
    checkDuplicatesAPI({
      reportType: mode,
      itemName,
      category,
      description,
      location,
      city,
      eventDate,
    })
      .then((res) => {
        if (!active) return;
        setDuplicateHits(res.duplicates || []);
        setDuplicateCheckedOnce(true);
        setDuplicateCheckError(false);
      })
      .catch(() => {
        if (!active) return;
        setDuplicateHits([]);
        setDuplicateCheckedOnce(false);
        setDuplicateCheckError(true);
      })
      .finally(() => {
        if (active) setCheckingDuplicates(false);
      });
    return () => {
      active = false;
    };
  }, [step, mode, itemName, category, description, location, city, eventDate]);

  const processFiles = async (files: File[]) => {
    if (files.length === 0) return;

    if (imageUrls.length + files.length > 5) {
      setErrors((prev) => ({ ...prev, imageUrls: 'Maximum 5 images allowed per report.' }));
      return;
    }

    setUploadProgress(15);
    const nextUrls: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        setErrors((prev) => ({
          ...prev,
          imageUrls: 'Only JPEG, PNG, and WebP images are accepted.',
        }));
        setUploadProgress(null);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setErrors((prev) => ({
          ...prev,
          imageUrls: 'Each image must be 5 MB or smaller.',
        }));
        setUploadProgress(null);
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      nextUrls.push(dataUrl);
      setUploadProgress(Math.round(((i + 1) / files.length) * 100));
    }

    setImageUrls((prev) => [...prev, ...nextUrls]);
    setErrors((prev) => {
      const { imageUrls: _removed, ...rest } = prev;
      return rest;
    });
    window.setTimeout(() => setUploadProgress(null), 450);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await processFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    await processFiles(files);
  };

  const handleRunAiPreview = async () => {
    if (description.trim().length < 5 && !imageUrls[0]) {
      setErrors((prev) => ({
        ...prev,
        description: 'Enter at least a short description or upload a photo before running AI extraction.',
      }));
      return;
    }
    clearToast();
    setAnalyzing(true);
    setAiPreviewNote(null);
    try {
      const res = await analyzeItemWithAI({
        itemName,
        description: description || itemName || 'Uploaded item photo',
        category,
        brand,
        color,
        imageDataUrl: imageUrls[0],
      });
      if (res.brand) setBrand(res.brand);
      if (res.color) setColor(res.color);
      if (res.distinguishingCharacteristics) {
        setDistinguishingFeatures(res.distinguishingCharacteristics);
      }
      if (res.suggestedCategory) setCategory(res.suggestedCategory);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.description;
        return next;
      });
      setAiPreviewNote(
        `${res.aiSource === 'gemini-live' ? 'Gemini AI Vision/NLP' : 'Deterministic Engine'}: ${res.summary}`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'AI analysis unavailable right now.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyZone = (zoneIdx: string) => {
    const idx = Number(zoneIdx);
    const zone = PRESET_ZONES[idx];
    if (!zone) return;
    setLocation(zone.location);
    setCity(zone.city);
    setApproxLat(zone.lat);
    setApproxLng(zone.lng);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.location;
      delete next.city;
      return next;
    });
  };

  const handleSelectPlace = (place: SelectedPlaceResult) => {
    setLocation(place.name);
    if (place.city) setCity(place.city);
    setApproxLat(roundApproxCoordinate(place.lat));
    setApproxLng(roundApproxCoordinate(place.lng));
    setErrors((prev) => {
      const next = { ...prev };
      delete next.location;
      delete next.city;
      return next;
    });
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      showToast('error', 'Browser geolocation is not supported on this device.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setApproxLat(roundApproxCoordinate(pos.coords.latitude));
        setApproxLng(roundApproxCoordinate(pos.coords.longitude));
        if (!location.trim()) {
          setLocation('Current GPS Area');
        }
        setLocatingGps(false);
        showToast('success', 'Pinned your current approximate GPS location on the map.');
      },
      (err) => {
        setLocatingGps(false);
        showToast(
          'error',
          err.code === err.PERMISSION_DENIED
            ? 'Location permission declined. Search a place or click directly on the map.'
            : 'Unable to fetch GPS coordinates right now.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const validateCurrentStep = (targetStep: number): boolean => {
    const stepErrors: Record<string, string> = {};
    if (targetStep === 1) {
      if (itemName.trim().length < 3) {
        stepErrors.itemName = 'Please enter a descriptive item name (at least 3 characters).';
      }
      if (description.trim().length < 10) {
        stepErrors.description = 'Please enter a public description of at least 10 characters.';
      }
    } else if (targetStep === 2) {
      if (!eventDate) {
        stepErrors.eventDate = 'Please select the date.';
      }
      if (location.trim().length < 3) {
        stepErrors.location = 'Please enter an approximate area or landmark.';
      }
      if (city.trim().length < 2) {
        stepErrors.city = 'Please enter the city.';
      }
    }

    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      showToast('error', 'Please complete the highlighted fields before continuing.');
      return false;
    }
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(stepErrors).forEach((k) => delete next[k]);
      return next;
    });
    return true;
  };

  const handleNextStep = () => {
    if (!validateCurrentStep(step)) return;
    clearToast();
    setStep((prev) => Math.min(4, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJumpStep = (target: number) => {
    if (target <= step) {
      clearToast();
      setStep(target);
      return;
    }
    // Validate intermediate steps before advancing
    for (let s = step; s < target; s++) {
      if (!validateCurrentStep(s)) return;
    }
    clearToast();
    setStep(target);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step !== 4) {
      return;
    }
    const validation = validateItemReportInput({
      itemName,
      category,
      description,
      eventDate,
      location,
      city,
      brand,
      color,
      distinguishingFeatures,
      privateIdentifyingDetails,
      imageUrls,
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      if (validation.errors.itemName || validation.errors.description || validation.errors.category) {
        setStep(1);
      } else if (validation.errors.eventDate || validation.errors.location || validation.errors.city) {
        setStep(2);
      }
      showToast('error', 'Please fix the highlighted fields before submitting.');
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await submitReport({
        reportType: mode,
        itemName,
        category,
        description,
        imageUrls,
        brand,
        color,
        distinguishingFeatures,
        privateIdentifyingDetails,
        safeStorageNotes: mode === 'found' ? safeStorageNotes : undefined,
        eventDate,
        eventTime,
        location,
        city,
        approxLat,
        approxLng,
        contactPreference,
        itemCustodyStatus: mode === 'found' ? itemCustodyStatus : undefined,
      });
      setSubmissionResult(result);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const progressPct = Math.round((step / STEPS.length) * 100);

  return (
    <div className="max-w-[980px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-24 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5] mb-1">
            {isLost ? 'Lost Item Intake' : 'Found Item Intake'} · Guided AI Reporting
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            {isLost ? 'Report a Lost Item' : 'Report a Found Item'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            {isLost
              ? 'Complete four concise steps so Lost & Found Detective can cross-match your item by vision cues, description, timeline, and proximity.'
              : 'Log a found item safely. Keep private serial numbers or storage notes inside Step 3 so only the true owner can prove ownership.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setView(isLost ? 'report-found' : 'report-lost')}
          className="text-xs font-semibold text-slate-600 hover:text-[#4F46E5] transition-colors whitespace-nowrap shrink-0 self-start sm:self-end"
        >
          Switch to {isLost ? 'Report Found Item' : 'Report Lost Item'} →
        </button>
      </div>

      {/* Post-submission Live AI Match Discovery Result */}
      {submissionResult && (
        <section
          aria-label="AI Match Discovery Results"
          className="surface-card p-6 sm:p-7 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5 text-[#059669]" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0B1120]">
                  Report Indexed ·{' '}
                  <span className="font-mono text-sm text-[#4F46E5]">
                    {submissionResult.report.reportId}
                  </span>
                </h2>
                <p className="text-sm text-slate-600 mt-0.5">
                  AI indexed your {mode} report ({submissionResult.report.aiSource === 'gemini-live' ? 'Gemini AI Vision & NLP' : 'Deterministic Engine'}) and scanned opposite-type listings.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openItemDetail(submissionResult.report.reportId)}
                className="px-3.5 py-2 text-xs font-semibold text-[#0B1120] bg-white border border-slate-200 hover:border-slate-300 rounded-lg whitespace-nowrap"
              >
                View Listing
              </button>
              <button
                type="button"
                onClick={() => setView('dashboard')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg whitespace-nowrap"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {submissionResult.duplicatesFlagged > 0 && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" aria-hidden="true" />
              <span>
                Duplicate Detector noticed high similarity with an existing {mode} report. Your
                submission was preserved and queued for Admin Review rather than deleted.
              </span>
            </div>
          )}

          <div>
            <h3 className="text-sm font-bold text-[#0B1120] mb-3">
              Autonomous Match Candidates ({submissionResult.matchesFound.length})
            </h3>
            {submissionResult.matchesFound.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-600">
                No high-overlap candidates yet. Your report stays active in the matching index and Lost &amp; Found Detective will notify you automatically when a compatible {isLost ? 'found' : 'lost'} listing arrives.
              </div>
            ) : (
              <div className="space-y-3">
                {submissionResult.matchesFound.map((m) => (
                  <div
                    key={m.matchId}
                    className="p-4 rounded-xl border border-slate-200 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <ConfidenceRing score={m.confidenceScore} tier={m.confidenceTier} size={52} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                          <span className="font-mono font-semibold text-[#4F46E5]">
                            {m.investigationId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[#0B1120] capitalize">
                            {m.confidenceTier} confidence
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{m.aiSource === 'gemini-live' ? 'Gemini AI' : 'Deterministic'}</span>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{m.explanation}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMatchId(m.matchId);
                        setView('dashboard');
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
                    >
                      Inspect &amp; Verify
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Multi-Step Progress Header */}
      <div className="surface-card p-4 sm:p-5">
        <div className="flex items-center justify-between text-xs mb-3">
          <span className="font-semibold text-[#0B1120]">
            Step {step} of {STEPS.length} · {STEPS[step - 1].title}
          </span>
          <span className="font-mono text-slate-500 tabular-nums">{progressPct}% complete</span>
        </div>
        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mb-4">
          <div
            className="h-full bg-[#4F46E5] rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <nav aria-label="Report form steps" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const isCompleted = s.id < step;
            const isCurrent = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleJumpStep(s.id)}
                aria-current={isCurrent ? 'step' : undefined}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors ${
                  isCurrent
                    ? 'bg-indigo-50/70 border-[#4F46E5] text-[#0B1120]'
                    : isCompleted
                      ? 'bg-emerald-50/50 border-emerald-200 text-emerald-950 hover:bg-emerald-50'
                      : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full text-xs font-mono font-bold flex items-center justify-center shrink-0 ${
                    isCurrent
                      ? 'bg-[#4F46E5] text-white'
                      : isCompleted
                        ? 'bg-[#059669] text-white'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : s.id}
                </span>
                <span className="text-xs font-semibold truncate sm:hidden">{s.short}</span>
                <span className="text-xs font-semibold truncate hidden sm:inline">{s.title}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Wizard Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="surface-card p-6 sm:p-8 space-y-7"
      >
        {/* STEP 1: ITEM DETAILS & DRAG-AND-DROP PHOTOS */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0B1120]">1. Item Details &amp; Photos</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add clear visual and descriptive details so Lost &amp; Found Detective can index distinguishing cues.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunAiPreview}
                disabled={analyzing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {analyzing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Extract Attributes with AI
              </button>
            </div>

            {aiPreviewNote && (
              <div className="p-3.5 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs text-[#0B1120]">
                {aiPreviewNote}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="itemName" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  Item Name *
                </label>
                <input
                  id="itemName"
                  type="text"
                  required
                  maxLength={140}
                  value={itemName}
                  onChange={(e) => {
                    setItemName(e.target.value);
                    if (errors.itemName) setErrors((p) => ({ ...p, itemName: '' }));
                  }}
                  placeholder={
                    isLost
                      ? 'e.g., Black Ballistic Nylon Laptop Backpack'
                      : 'e.g., Blue Insulated Water Bottle'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
                {errors.itemName && <p className="mt-1 text-xs text-red-600">{errors.itemName}</p>}
              </div>

              <div>
                <label htmlFor="category" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  Category *
                </label>
                <select
                  id="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ItemCategory)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                >
                  {ITEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {errors.category && <p className="mt-1 text-xs text-red-600">{errors.category}</p>}
              </div>

              <div>
                <label htmlFor="brand" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  Brand (Optional)
                </label>
                <input
                  id="brand"
                  type="text"
                  maxLength={100}
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., Aer, Hydro Flask, Apple, Bellroy"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="color" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  Primary Color
                </label>
                <input
                  id="color"
                  type="text"
                  maxLength={60}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g., Matte Black, Cobalt Blue"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="description" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  Detailed Public Description *
                </label>
                <textarea
                  id="description"
                  rows={3}
                  required
                  maxLength={2000}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (errors.description) setErrors((p) => ({ ...p, description: '' }));
                  }}
                  placeholder="Describe shape, material, size, and general appearance. Omit personal phone numbers, ID numbers, or secret verification marks."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
                <div className="flex items-center justify-between mt-1">
                  {errors.description ? (
                    <p className="text-xs text-red-600">{errors.description}</p>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      Visible publicly to help match candidates
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {description.length}/2000
                  </span>
                </div>
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="distinguishingFeatures"
                  className="block text-sm font-medium text-[#0B1120] mb-1.5"
                >
                  {isLost
                    ? 'Distinguishing Characteristics'
                    : 'Visible Characteristics (Safe for Public Preview)'}
                </label>
                <input
                  id="distinguishingFeatures"
                  type="text"
                  maxLength={600}
                  value={distinguishingFeatures}
                  onChange={(e) => setDistinguishingFeatures(e.target.value)}
                  placeholder="e.g., Padded side sleeve, gunmetal zippers, subtle scuff near base"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            </div>

            {/* Drag-and-Drop Photo Uploader */}
            <div className="pt-5 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-[#0B1120]">Item Photographs</h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {imageUrls.length}/5 attached
                </span>
              </div>
              <label
                htmlFor="itemImages"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[#4F46E5] bg-indigo-50/70'
                    : 'border-slate-300 bg-[#F8FAFC] hover:bg-slate-100/70'
                }`}
              >
                {isDragging ? (
                  <UploadCloud className="w-7 h-7 text-[#4F46E5] mb-2" aria-hidden="true" />
                ) : (
                  <ImagePlus className="w-6 h-6 text-[#4F46E5] mb-2" aria-hidden="true" />
                )}
                <span className="text-sm font-semibold text-[#0B1120]">
                  {isDragging ? 'Drop photos to attach' : 'Drag & drop photos or click to browse'}
                </span>
                <span className="text-xs text-slate-500 mt-1">
                  JPEG, PNG, WebP · Up to 5 files, max 5 MB each · Analyzed by Gemini Vision
                </span>
                <input
                  id="itemImages"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>

              {uploadProgress !== null && (
                <div className="mt-3">
                  <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#4F46E5] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                    Processing image preview ({uploadProgress}%)...
                  </p>
                </div>
              )}

              {errors.imageUrls && <p className="mt-2 text-xs text-red-600">{errors.imageUrls}</p>}

              {imageUrls.length > 0 && (
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {imageUrls.map((url, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-[4/3] rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                    >
                      <ImageWithFallback
                        src={url}
                        alt={`Uploaded item preview ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setImageUrls((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove image ${idx + 1}`}
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-[#0B1120]/85 text-white flex items-center justify-center hover:bg-[#0B1120]"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: TIME & APPROXIMATE LOCATION */}
        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#0B1120]">2. Time &amp; Approximate Location</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Use a landmark, campus building, or transit area. Exact street addresses are never required or displayed publicly.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="eventDate" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  {isLost ? 'Date Lost *' : 'Date Found *'}
                </label>
                <input
                  id="eventDate"
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none font-mono"
                />
                {errors.eventDate && <p className="mt-1 text-xs text-red-600">{errors.eventDate}</p>}
              </div>

              <div>
                <label htmlFor="eventTime" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  {isLost ? 'Approximate Time Lost' : 'Approximate Time Found'}
                </label>
                <input
                  id="eventTime"
                  type="time"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none font-mono"
                />
              </div>

              <div className="md:col-span-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-sm font-medium text-[#0B1120]">
                    Search Real Location on Google Maps
                  </label>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    disabled={locatingGps}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors disabled:opacity-60"
                  >
                    {locatingGps ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    Use My Current Location
                  </button>
                </div>

                {Boolean((import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim()) && (
                  <PlaceSearchInput
                    placeholder="Type any landmark, campus, transit station, neighborhood, or city..."
                    ariaLabel="Search real location for report"
                    biasLat={approxLat}
                    biasLng={approxLng}
                    onPlaceSelect={handleSelectPlace}
                  />
                )}

                <LocationPickerMap
                  lat={approxLat}
                  lng={approxLng}
                  mode={mode}
                  onPickCoordinate={(lat, lng) => {
                    setApproxLat(lat);
                    setApproxLng(lng);
                  }}
                />

                <div>
                  <label htmlFor="presetZone" className="block text-xs font-medium text-slate-600 mb-1">
                    Or pick a quick demo zone (Optional)
                  </label>
                  <select
                    id="presetZone"
                    defaultValue=""
                    onChange={(e) => handleApplyZone(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-200 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                  >
                    <option value="">Select a quick demo campus or transit area...</option>
                    {PRESET_ZONES.map((z, idx) => (
                      <option key={z.label} value={idx}>
                        {z.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="location" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  {isLost ? 'Last Known Location *' : 'Approximate Found Location *'}
                </label>
                <input
                  id="location"
                  type="text"
                  required
                  maxLength={200}
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    if (errors.location) setErrors((p) => ({ ...p, location: '' }));
                  }}
                  placeholder="e.g., Central University Library, 2nd Floor"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
                {errors.location && <p className="mt-1 text-xs text-red-600">{errors.location}</p>}
              </div>

              <div>
                <label htmlFor="city" className="block text-sm font-medium text-[#0B1120] mb-1.5">
                  City *
                </label>
                <input
                  id="city"
                  type="text"
                  required
                  maxLength={100}
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    if (errors.city) setErrors((p) => ({ ...p, city: '' }));
                  }}
                  placeholder="e.g., Seattle"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
                {errors.city && <p className="mt-1 text-xs text-red-600">{errors.city}</p>}
              </div>

              <div>
                <label htmlFor="approxLat" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Approx Latitude (Optional)
                </label>
                <input
                  id="approxLat"
                  type="number"
                  step="0.0001"
                  value={approxLat}
                  onChange={(e) => setApproxLat(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="approxLng" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Approx Longitude (Optional)
                </label>
                <input
                  id="approxLng"
                  type="number"
                  step="0.0001"
                  value={approxLng}
                  onChange={(e) => setApproxLng(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: PRIVATE VERIFICATION & CONTACT PREFERENCES */}
        {step === 3 && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Lock className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0B1120]">
                  3. Private Ownership Verification &amp; Contact Preferences
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Protected details are stored server-side and never displayed publicly. Lost &amp; Found Detective uses them strictly to generate and score ownership verification challenges.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="md:col-span-2">
                <label
                  htmlFor="privateIdentifyingDetails"
                  className="block text-sm font-medium text-[#0B1120] mb-1.5"
                >
                  {isLost
                    ? 'Withheld Identifying Details (Contents, Engraving, Hidden Marks)'
                    : 'Withheld Details Only the Owner Would Know (Never Shown Publicly)'}
                </label>
                <textarea
                  id="privateIdentifyingDetails"
                  rows={3}
                  maxLength={1000}
                  value={privateIdentifyingDetails}
                  onChange={(e) => setPrivateIdentifyingDetails(e.target.value)}
                  placeholder="e.g., Red USB-C adapter in front mesh pocket, initials inside lid, lock-screen wallpaper description"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>

              {!isLost && (
                <>
                  <div>
                    <label
                      htmlFor="itemCustodyStatus"
                      className="block text-sm font-medium text-[#0B1120] mb-1.5"
                    >
                      Current Item Custody
                    </label>
                    <select
                      id="itemCustodyStatus"
                      value={itemCustodyStatus}
                      onChange={(e) => setItemCustodyStatus(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                    >
                      <option value="Safe with Finder">Safe with Finder</option>
                      <option value="Held at Campus Security Desk">Held at Campus Security Desk</option>
                      <option value="Turned in to Transit Lost & Found">
                        Turned in to Transit Lost &amp; Found
                      </option>
                      <option value="Held at Venue Reception">Held at Venue Reception</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="safeStorageNotes"
                      className="block text-sm font-medium text-[#0B1120] mb-1.5"
                    >
                      Private Storage Note (Admin &amp; Verified Handoff Only)
                    </label>
                    <input
                      id="safeStorageNotes"
                      type="text"
                      maxLength={500}
                      value={safeStorageNotes}
                      onChange={(e) => setSafeStorageNotes(e.target.value)}
                      placeholder="e.g., Locker #B14 at Library Desk (hidden from public)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                    />
                  </div>
                </>
              )}

              <div className="md:col-span-2">
                <label
                  htmlFor="contactPreference"
                  className="block text-sm font-medium text-[#0B1120] mb-1.5"
                >
                  Safe Contact Preference
                </label>
                <select
                  id="contactPreference"
                  value={contactPreference}
                  onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                >
                  <option value="in_app">In-App Secure Messaging (Recommended)</option>
                  <option value="campus_desk">Campus / Transit Desk Handoff</option>
                  <option value="email_relay">Privacy-Safe Email Relay</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: LIVE DUPLICATE SCREENING + FINAL REVIEW */}
        {step === 4 && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <ClipboardCheck className="w-4 h-4 text-[#4F46E5]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0B1120]">
                  4. Pre-Submission Duplicate Check &amp; Final Review
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Verify your summary below. Submitting automatically runs AI feature indexing and live cross-matching.
              </p>
            </div>

            {/* Live Pre-Submission Duplicate Screening Panel */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0B1120] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#4F46E5]" aria-hidden="true" />
                  Live Duplicate Screening
                </p>
                {checkingDuplicates && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Scanning existing {mode} listings...
                  </span>
                )}
              </div>

              {!checkingDuplicates && duplicateCheckError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-lg p-3"
                >
                  <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Live duplicate screening is temporarily unavailable. Please verify you haven&apos;t already posted this item before submitting.
                  </span>
                </div>
              )}

              {!checkingDuplicates && !duplicateCheckError && duplicateCheckedOnce && duplicateHits.length === 0 && (
                <p className="text-xs text-[#059669] flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  No duplicate {mode} reports detected in the active index. Ready to publish.
                </p>
              )}

              {!checkingDuplicates && duplicateHits.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      We found {duplicateHits.length} similar existing {mode} report
                      {duplicateHits.length === 1 ? '' : 's'}. Review below to avoid duplicate entries—or continue submitting if yours is a distinct item.
                    </span>
                  </div>
                  {duplicateHits.map((hit) => (
                    <div
                      key={hit.existingReportId}
                      className="p-3 rounded-lg bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#D97706] tabular-nums">
                            {hit.similarityScore}% overlap
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{hit.existingReportId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{hit.eventDate}</span>
                        </div>
                        <p className="text-sm font-semibold text-[#0B1120] mt-0.5 truncate">
                          {hit.itemName}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {hit.location}, {hit.city}
                          {hit.reason ? ` · ${hit.reason}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openItemDetail(hit.existingReportId)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 rounded-lg whitespace-nowrap shrink-0"
                      >
                        Inspect Listing
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Structured Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Item Summary
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-base font-bold text-[#0B1120]">{itemName}</p>
                <p className="text-xs text-slate-500">
                  {category} · {brand || 'Unbranded'} · {color || 'Color N/A'}
                </p>
                <p className="text-xs text-slate-700 leading-relaxed pt-1">{description}</p>
                {distinguishingFeatures && (
                  <p className="text-xs text-slate-600">
                    <span className="font-semibold text-[#0B1120]">Features:</span>{' '}
                    {distinguishingFeatures}
                  </p>
                )}
                <p className="text-xs text-slate-500 font-mono">
                  {imageUrls.length} photo{imageUrls.length === 1 ? '' : 's'} attached
                </p>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Location &amp; Privacy
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm font-semibold text-[#0B1120] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#4F46E5] shrink-0" aria-hidden="true" />
                  {location}, {city}
                </p>
                <p className="text-xs font-mono text-slate-500">
                  {eventDate} at {eventTime} · {formatApproxZoneCoords(approxLat, approxLng)}
                </p>
                <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                  <p className="text-slate-600">
                    <span className="font-semibold text-[#0B1120]">Private Verification Info:</span>{' '}
                    {privateIdentifyingDetails.trim()
                      ? 'Protected secret recorded (hidden publicly)'
                      : 'None entered (optional)'}
                  </p>
                  {!isLost && (
                    <p className="text-slate-600">
                      <span className="font-semibold text-[#0B1120]">Custody:</span>{' '}
                      {itemCustodyStatus}
                    </p>
                  )}
                  <p className="text-slate-600">
                    <span className="font-semibold text-[#0B1120]">Contact:</span>{' '}
                    {contactPreference === 'in_app'
                      ? 'In-App Secure Messaging'
                      : contactPreference === 'campus_desk'
                        ? 'Campus / Transit Desk Handoff'
                        : 'Privacy-Safe Email Relay'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Footer Navigation Controls */}
        <div className="pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {step > 1 ? (
            <button
              key="report-prev-step-btn"
              type="button"
              onClick={() => {
                clearToast();
                setStep((prev) => Math.max(1, prev - 1));
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-[#0B1120] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Previous Step
            </button>
          ) : (
            <p className="text-xs text-slate-500">
              All public fields stay free of personal phone numbers or exact addresses.
            </p>
          )}

          {step < 4 ? (
            <button
              key="report-next-step-btn"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                handleNextStep();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Continue to {STEPS[step].short}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              key="report-submit-btn"
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Running AI Investigation...
                </>
              ) : (
                <>
                  {isLost ? 'Submit Lost Report & Search Matches' : 'Submit Found Report & Match Owner'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </>
              )}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
