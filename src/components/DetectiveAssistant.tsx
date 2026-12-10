import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  ImagePlus,
  MapPin,
  Maximize2,
  MessageSquareText,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { sendAssistantMessage } from '../lib/apiClient';
import { EXPO_EASE } from './ui/MotionPrimitives';
import type {
  AssistantCandidateMatch,
  AssistantDraftFields,
  AssistantMessage,
  AssistantQuickAction,
} from '../types/findit';

const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const STARTER_PROMPTS = [
  { label: 'Report & Match', text: 'I lost a dark brown leather wallet near Pine Street today' },
  { label: 'Case Status', text: 'Check my active investigations and matches' },
  { label: 'Safe Handoff', text: 'How does Dual-PIN safe handoff work?' },
  { label: 'Protection', text: 'How do Safe-Return Smart QR Tags protect items?' },
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function buildWelcomeMessage(userName: string, matchCount: number): AssistantMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    content: `Hi ${userName.split(' ')[0]} — I am your Lost & Found Detective AI Co-Pilot. Describe or upload a photo of a lost or found item to search the live catalog, draft your report automatically, or inspect your ${matchCount} active investigation${matchCount === 1 ? '' : 's'}.`,
    timestamp: new Date().toISOString(),
  };
}

export function DetectiveAssistant() {
  const {
    currentUser,
    lostItems,
    foundItems,
    matches,
    setAssistantDraft,
    setSelectedMatchId,
    setView,
    showToast,
  } = useFindIt();

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [latestDraft, setLatestDraft] = useState<AssistantDraftFields | null>(null);
  const [messages, setMessages] = useState<AssistantMessage[]>(() => [
    buildWelcomeMessage(currentUser.name, matches.length),
  ]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const hasSpeechSupport = Boolean(getSpeechRecognitionCtor());
  const totalCatalogCount = lostItems.length + foundItems.length;

  useEffect(() => {
    if (open && (messages.length > 1 || loading)) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, open]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const submitPrompt = async (rawText: string, overrideImage?: string | null) => {
    const text = rawText.trim();
    const imageToSend = overrideImage !== undefined ? overrideImage : attachedImage;
    if ((!text && !imageToSend) || loading) return;

    const displayContent = text || 'Analyze this attached item photo and check for live matches.';
    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: displayContent,
      imagePreviewUrl: imageToSend || undefined,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setAttachedImage(null);
    setLoading(true);

    try {
      const res = await sendAssistantMessage({
        message: text,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        imageDataUrl: imageToSend || undefined,
      });

      const mergedDraft: AssistantDraftFields = {
        ...(latestDraft || {}),
        ...Object.fromEntries(
          Object.entries(res.extractedFields || {}).filter(([, v]) => v !== undefined && v !== '')
        ),
        ...(imageToSend ? { imageDataUrl: imageToSend } : {}),
      };
      if (Object.keys(mergedDraft).length > 0) {
        setLatestDraft(mergedDraft);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
          extractedFields: mergedDraft,
          missingFields: res.missingFields,
          matchedCandidates: res.matchedCandidates || [],
          suggestedActions: res.suggestedActions || [],
          privacyTip: res.privacyTip,
          aiSource: res.aiSource,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'Unable to reach the AI Co-Pilot right now. You can still submit your report directly from the workspace navigation.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPrompt(input);
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      showToast('error', 'Please upload a JPEG, PNG, or WebP photo.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('error', 'Photo must be under 4.5 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleVoiceDictation = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast('info', 'Voice dictation is unavailable in this browser. Type your message or attach a photo instead.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setListening(false);
        showToast('info', 'Voice dictation is blocked or unavailable in this browser. Please type your description.');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
      showToast('info', 'Unable to start voice dictation in this environment. Please type your description.');
    }
  };

  const handlePopulateForm = (overrideType?: 'lost' | 'found') => {
    if (!latestDraft) return;
    const reportType = overrideType || latestDraft.reportType || 'lost';
    setAssistantDraft({ ...latestDraft, reportType });
    setView(reportType === 'found' ? 'report-found' : 'report-lost');
    setOpen(false);
  };

  const handleQuickAction = (action: AssistantQuickAction) => {
    if (action.type === 'populate_form') {
      handlePopulateForm(action.targetView === 'report-found' ? 'found' : 'lost');
      return;
    }
    if (action.type === 'open_match' && action.matchId) {
      setSelectedMatchId(action.matchId);
      setView('dashboard');
      setOpen(false);
      return;
    }
    if (action.targetView) {
      setView(action.targetView);
      setOpen(false);
    }
  };

  const handleInspectCandidate = (cand: AssistantCandidateMatch) => {
    if (cand.linkedMatchId) {
      setSelectedMatchId(cand.linkedMatchId);
      setView('dashboard');
      setOpen(false);
      return;
    }
    setAssistantDraft({
      reportType: cand.reportType === 'found' ? 'lost' : 'found',
      itemName: latestDraft?.itemName || cand.itemName,
      category: cand.category,
      color: latestDraft?.color || cand.color,
      location: latestDraft?.location || cand.location,
      city: latestDraft?.city || cand.city,
      description: latestDraft?.description,
      imageDataUrl: latestDraft?.imageDataUrl,
    });
    setView(cand.reportType === 'found' ? 'report-lost' : 'report-found');
    setOpen(false);
  };

  const handleResetChat = () => {
    setLatestDraft(null);
    setAttachedImage(null);
    setInput('');
    setMessages([buildWelcomeMessage(currentUser.name, matches.length)]);
  };

  const draftSummaryParts = latestDraft
    ? [
        latestDraft.itemName,
        latestDraft.category,
        latestDraft.color,
        latestDraft.location,
        latestDraft.imageDataUrl ? 'Photo attached' : undefined,
      ].filter(Boolean)
    : [];

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40">
      <AnimatePresence mode="wait">
        {!open ? (
          <motion.button
            key="assistant-fab"
            type="button"
            initial={{ opacity: 0, scale: 0.92, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 8 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.2, ease: EXPO_EASE }}
            onClick={() => setOpen(true)}
            aria-label="Open AI Detective Assistant"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 text-xs sm:text-sm font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-xl shadow-lg border border-slate-700/80 transition-colors"
          >
            <MessageSquareText className="w-4 h-4 text-indigo-300" aria-hidden="true" />
            <span>AI Detective</span>
          </motion.button>
        ) : (
          <motion.section
            key="assistant-panel"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.24, ease: EXPO_EASE }}
            aria-label="AI Detective Assistant Chat"
            className={`${
              expanded ? 'w-[420px] sm:w-[540px]' : 'w-[350px] sm:w-[420px]'
            } max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-[width] duration-200 origin-bottom-right`}
          >
          {/* Executive Midnight Navy Header */}
          <div className="px-4 py-3.5 bg-[#0B1120] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#4F46E5] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight truncate">AI Detective Co-Pilot</p>
                <p className="text-[11px] text-slate-300 truncate font-mono tabular-nums">
                  {totalCatalogCount} indexed reports · {matches.length} matches
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                aria-label="Reset conversation"
                title="Reset conversation"
                className="w-7 h-7 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? 'Compact assistant view' : 'Expand assistant view'}
                title={expanded ? 'Compact view' : 'Expand view'}
                className="hidden sm:flex w-7 h-7 rounded-md hover:bg-white/10 items-center justify-center text-slate-300"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Detective Assistant"
                className="w-7 h-7 rounded-md hover:bg-white/10 flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Conversation Feed */}
          <div
            data-lenis-prevent
            className={`p-4 space-y-3.5 overflow-y-auto bg-[#F8FAFC] ${
              expanded ? 'h-[450px]' : 'h-[360px]'
            }`}
          >
            {messages.map((m) => (
              <div key={m.id} className="space-y-2">
                <div
                  className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#4F46E5] text-white ml-8 shadow-xs'
                      : 'bg-white border border-slate-200 text-[#0B1120] mr-4 shadow-2xs'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between gap-2 text-[10px] mb-1 ${
                      m.role === 'user' ? 'text-indigo-100' : 'text-slate-400'
                    }`}
                  >
                    <span className="font-semibold">
                      {m.role === 'user' ? 'You' : 'Lost & Found Detective'}
                    </span>
                    <span className="font-mono">{formatMessageTime(m.timestamp)}</span>
                  </div>

                  {m.imagePreviewUrl && (
                    <div className="mb-2 rounded-lg overflow-hidden border border-white/20 max-w-[180px]">
                      <img
                        src={m.imagePreviewUrl}
                        alt="Attached item for AI analysis"
                        className="w-full h-24 object-cover"
                      />
                    </div>
                  )}
                  <p>{m.content}</p>

                  {m.role === 'assistant' && m.privacyTip && (
                    <p className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-[#059669] flex items-start gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{m.privacyTip}</span>
                    </p>
                  )}

                  {m.role === 'assistant' && m.missingFields && m.missingFields.length > 0 && (
                    <p className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      Helpful to add: {m.missingFields.join(' · ')}
                    </p>
                  )}

                  {m.role === 'assistant' && m.aiSource && (
                    <p className="mt-1.5 text-[10px] font-mono text-slate-400">
                      {m.aiSource === 'gemini-live' ? 'Gemini Vision & Search' : 'Local Detective Engine'}
                    </p>
                  )}
                </div>

                {/* Live Catalog Match Cards */}
                {m.role === 'assistant' && m.matchedCandidates && m.matchedCandidates.length > 0 && (
                  <div className="mr-4 space-y-1.5" aria-label="Live catalog candidate matches">
                    <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 px-1">
                      <Search className="w-3 h-3 text-[#4F46E5]" aria-hidden="true" />
                      Live Catalog Matches Found ({m.matchedCandidates.length})
                    </p>
                    {m.matchedCandidates.map((cand) => (
                      <div
                        key={cand.reportId}
                        className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span
                              className={`font-semibold uppercase ${
                                cand.reportType === 'found' ? 'text-[#059669]' : 'text-[#D97706]'
                              }`}
                            >
                              {cand.reportType}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-mono font-bold text-[#4F46E5] tabular-nums">
                              {cand.similarityScore}% match
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[#0B1120] truncate mt-0.5">
                            {cand.itemName}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3 h-3 shrink-0 text-slate-400" aria-hidden="true" />
                            {cand.location}, {cand.city}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleInspectCandidate(cand)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-[#4F46E5] bg-indigo-50 hover:bg-indigo-100 rounded-md whitespace-nowrap shrink-0"
                        >
                          {cand.linkedMatchId ? 'Inspect' : 'Match It'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Suggested Detective Actions */}
                {m.role === 'assistant' && m.suggestedActions && m.suggestedActions.length > 0 && (
                  <div className="mr-4 flex flex-wrap gap-1.5">
                    {m.suggestedActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => handleQuickAction(act)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1120] bg-white border border-slate-200 hover:border-[#4F46E5] hover:text-[#4F46E5] rounded-lg transition-colors"
                      >
                        <Compass className="w-3 h-3 text-[#4F46E5]" aria-hidden="true" />
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Quick-Start Prompts when fresh */}
            {messages.length === 1 && !loading && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-slate-500 px-1">Suggested questions:</p>
                <div className="grid grid-cols-1 gap-1.5">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.text}
                      type="button"
                      onClick={() => submitPrompt(prompt.text)}
                      className="text-left px-3 py-2 text-xs text-slate-700 bg-white border border-slate-200 hover:border-[#4F46E5] hover:text-[#0B1120] rounded-lg transition-colors"
                    >
                      <span className="text-[10px] font-semibold text-[#4F46E5] uppercase block mb-0.5">
                        {prompt.label}
                      </span>
                      {prompt.text}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Animated Typing Indicator */}
            {loading && (
              <div
                aria-live="polite"
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-500"
              >
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:-0.2s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce [animation-delay:-0.1s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4F46E5] animate-bounce" />
                </span>
                <span>Searching live catalog &amp; analyzing details...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Live Extracted Draft Strip */}
          {latestDraft && draftSummaryParts.length > 0 && (
            <div className="px-4 py-2.5 bg-indigo-50 border-t border-indigo-200 flex items-center justify-between gap-2">
              <div className="text-[11px] text-[#0B1120] truncate">
                <span className="font-semibold text-[#4F46E5] uppercase mr-1">
                  {latestDraft.reportType || 'lost'}
                </span>
                {draftSummaryParts.join(' · ')}
              </div>
              <button
                type="button"
                onClick={() => handlePopulateForm()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-md whitespace-nowrap shrink-0"
              >
                Populate Form
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Pending Photo Preview */}
          {attachedImage && (
            <div className="px-3 pt-2.5 bg-white border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={attachedImage}
                  alt="Pending photo upload"
                  className="w-10 h-10 rounded-md object-cover border border-slate-200 shrink-0"
                />
                <span className="text-[11px] text-slate-600 truncate">
                  Photo ready for Gemini Vision inspection
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                aria-label="Remove attached photo"
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Multimodal + Voice Composer */}
          <form onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoSelect}
              className="hidden"
              aria-label="Upload item photo for AI analysis"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading}
              aria-label="Attach item photo"
              title="Attach item photo for AI analysis"
              className="w-9 h-9 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 disabled:opacity-50"
            >
              <ImagePlus className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleVoiceDictation}
              disabled={loading}
              aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
              title={
                hasSpeechSupport
                  ? listening
                    ? 'Stop voice dictation'
                    : 'Voice dictation'
                  : 'Voice dictation unavailable in this browser'
              }
              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                listening
                  ? 'border-red-300 bg-red-50 text-red-600'
                  : 'border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-slate-600'
              }`}
            >
              {listening ? (
                <MicOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Mic className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Describe an item, upload a photo, or ask about cases..."
              aria-label="Ask AI Detective Assistant"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:bg-white focus:border-[#4F46E5] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !attachedImage)}
              aria-label="Send message to AI Assistant"
              className="w-9 h-9 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] text-white flex items-center justify-center disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
