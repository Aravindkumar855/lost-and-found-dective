import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  QrCode,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useFindIt } from '../context/FindItContext';
import { buildQrMatrix, buildSmartTagSvgString } from '../lib/detectiveExtras';
import { ITEM_CATEGORIES, type ItemCategory } from '../types/findit';

function SmartTagQrPreview({ tagCode }: { tagCode: string }) {
  const matrix = useMemo(() => buildQrMatrix(`findit://tag/${tagCode}`), [tagCode]);
  const cell = 5;

  return (
    <svg
      viewBox={`0 0 ${matrix.length * cell + 12} ${matrix.length * cell + 12}`}
      role="img"
      aria-label={`Safe-Return QR matrix for tag ${tagCode}`}
      className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
    >
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={6 + c * cell}
              y={6 + r * cell}
              width={cell}
              height={cell}
              rx={0.8}
              fill="#0B1120"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function SmartTagsVault() {
  const { smartTags, createSmartTag, scanSmartTag, showToast } = useFindIt();

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('Electronics');
  const [color, setColor] = useState('');
  const [rewardNote, setRewardNote] = useState('Coffee thank-you card for safe campus desk drop-off');
  const [safeInstructions, setSafeInstructions] = useState(
    'Leave at nearest staffed info desk or send an anonymous location ping here.'
  );
  const [creating, setCreating] = useState(false);
  const [tagNameError, setTagNameError] = useState<string | null>(null);
  const [scanFormError, setScanFormError] = useState<string | null>(null);

  const [scanCode, setScanCode] = useState('FND-8M2K4');
  const [scanLocation, setScanLocation] = useState('');
  const [scanNote, setScanNote] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<{
    ownerAlias: string;
    itemName: string;
    safeInstructions: string;
    rewardNote: string;
  } | null>(null);

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itemName.trim().length < 2) {
      const msg = 'Enter an item name (at least 2 characters) to generate a Safe-Return Smart Tag.';
      setTagNameError(msg);
      showToast('error', msg);
      return;
    }
    setTagNameError(null);
    setCreating(true);
    try {
      await createSmartTag({
        itemName: itemName.trim(),
        category,
        color: color.trim(),
        rewardNote: rewardNote.trim(),
        safeInstructions: safeInstructions.trim(),
      });
      setItemName('');
      setColor('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Unable to create Smart Tag.');
    } finally {
      setCreating(false);
    }
  };

  const handleScanTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanCode.trim() || scanLocation.trim().length < 3) {
      const msg = 'Enter a Smart Tag code and approximate found location (at least 3 characters).';
      setScanFormError(msg);
      showToast('error', msg);
      return;
    }
    setScanFormError(null);
    setScanning(true);
    setScanResult(null);
    try {
      const res = await scanSmartTag({
        tagCode: scanCode.trim().toUpperCase(),
        location: scanLocation.trim(),
        note: scanNote.trim(),
      });
      setScanResult(res.ownerMaskedSummary);
      setScanLocation('');
      setScanNote('');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Tag lookup failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleDownloadSvg = (tag: (typeof smartTags)[number]) => {
    const svg = buildSmartTagSvgString({
      tagCode: tag.tagCode,
      itemName: tag.itemName,
      ownerAlias: tag.ownerAlias,
      rewardNote: tag.rewardNote,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `findit-tag-${tag.tagCode.toLowerCase()}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('info', `Downloaded printable Safe-Return tag (${tag.tagCode}.svg).`);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5] mb-1">
            Proactive Loss Prevention · Zero-PII QR Protection
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1120]">
            Safe-Return Smart QR Tags
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Protect everyday valuables before they go missing. Print or attach a Lost &amp; Found Detective QR tag so any finder can ping you instantly without ever seeing your phone number, email, or home address.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3.5 py-2 shrink-0">
          <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0" aria-hidden="true" />
          Anonymous finder ping · Printable offline vector SVG tags
        </div>
      </div>

      {/* Top Two Action Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-label="Generate Safe-Return Smart Tag"
          className="lg:col-span-7 surface-card p-6"
        >
          <div className="flex items-center gap-2 mb-4">
            <QrCode className="w-5 h-5 text-[#4F46E5]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1120]">Generate a Printable Smart Tag</h2>
          </div>

          <form onSubmit={handleCreateTag} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tagItemName" className="block text-xs font-medium text-[#0B1120] mb-1.5">
                  Item Name *
                </label>
                <input
                  id="tagItemName"
                  type="text"
                  required
                  maxLength={140}
                  value={itemName}
                  onChange={(e) => {
                    setItemName(e.target.value);
                    if (tagNameError && e.target.value.trim().length >= 2) {
                      setTagNameError(null);
                    }
                  }}
                  aria-invalid={Boolean(tagNameError)}
                  aria-describedby={tagNameError ? 'tagItemNameError' : undefined}
                  placeholder='e.g., Silver MacBook Pro 14", Camera Bag'
                  className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-lg focus:outline-none ${
                    tagNameError
                      ? 'border-red-400 focus:border-red-500'
                      : 'border-slate-300 focus:border-[#4F46E5]'
                  }`}
                />
                {tagNameError && (
                  <p id="tagItemNameError" role="alert" aria-live="polite" className="text-xs text-red-600 mt-1.5">
                    {tagNameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="tagCategory" className="block text-xs font-medium text-[#0B1120] mb-1.5">
                  Category
                </label>
                <select
                  id="tagCategory"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ItemCategory)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                >
                  {ITEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="tagColor" className="block text-xs font-medium text-[#0B1120] mb-1.5">
                  Color / Finish
                </label>
                <input
                  id="tagColor"
                  type="text"
                  maxLength={60}
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g., Space Gray, Matte Black"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tagReward" className="block text-xs font-medium text-[#0B1120] mb-1.5">
                  Finder Appreciation Note
                </label>
                <input
                  id="tagReward"
                  type="text"
                  maxLength={160}
                  value={rewardNote}
                  onChange={(e) => setRewardNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tagInstructions" className="block text-xs font-medium text-[#0B1120] mb-1.5">
                Safe Drop-Off Instructions (Shown to Finders · No Personal Contact Info)
              </label>
              <input
                id="tagInstructions"
                type="text"
                maxLength={300}
                value={safeInstructions}
                onChange={(e) => setSafeInstructions(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#4F46E5] hover:bg-[#4338CA] rounded-lg transition-colors disabled:opacity-60"
            >
              {creating ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              Generate Safe-Return QR Tag
            </button>
          </form>
        </section>

        {/* Anonymous Finder Scan Portal */}
        <section
          aria-label="Anonymous Finder Scan Portal"
          className="lg:col-span-5 surface-card p-6"
        >
          <div className="flex items-center gap-2 mb-2">
            <Radio className="w-5 h-5 text-[#059669]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1120]">Found a Tagged Item? Ping Owner</h2>
          </div>
          <p className="text-xs text-slate-600 mb-4">
            Enter the code printed on any Lost &amp; Found Detective tag (try{' '}
            <span className="font-mono font-semibold text-[#0B1120]">FND-8M2K4</span>) to trigger an instant encrypted owner alert.
          </p>

          <form onSubmit={handleScanTag} noValidate className="space-y-3.5">
            <div>
              <label htmlFor="scanTagCode" className="block text-xs font-medium text-[#0B1120] mb-1">
                Smart Tag Code *
              </label>
              <input
                id="scanTagCode"
                type="text"
                required
                value={scanCode}
                onChange={(e) => {
                  setScanCode(e.target.value.toUpperCase());
                  if (scanFormError) setScanFormError(null);
                }}
                placeholder="FND-8M2K4"
                className="w-full px-3.5 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="scanLocation" className="block text-xs font-medium text-[#0B1120] mb-1">
                Approximate Found Location *
              </label>
              <input
                id="scanLocation"
                type="text"
                required
                maxLength={180}
                value={scanLocation}
                onChange={(e) => {
                  setScanLocation(e.target.value);
                  if (scanFormError) setScanFormError(null);
                }}
                placeholder="e.g., Central Library 1st Floor Info Desk"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
              />
              {scanFormError && (
                <p role="alert" aria-live="polite" className="text-xs text-red-600 mt-1.5">
                  {scanFormError}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="scanNote" className="block text-xs font-medium text-[#0B1120] mb-1">
                Short Note for Owner (Optional)
              </label>
              <input
                id="scanNote"
                type="text"
                maxLength={300}
                value={scanNote}
                onChange={(e) => setScanNote(e.target.value)}
                placeholder="e.g., Left with the librarian behind the main desk"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:border-[#4F46E5] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={scanning}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1120] hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
            >
              {scanning ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Radio className="w-4 h-4" aria-hidden="true" />
              )}
              Send Anonymous Finder Ping
            </button>
          </form>

          {scanResult && (
            <div className="mt-4 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-[#059669]">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Owner Notified Anonymously · {scanResult.ownerAlias}
              </div>
              <p className="font-medium text-[#0B1120]">{scanResult.itemName}</p>
              <p className="text-slate-700">{scanResult.safeInstructions}</p>
              <p className="text-emerald-800 font-medium">{scanResult.rewardNote}</p>
            </div>
          )}
        </section>
      </div>

      {/* Protected Gear Tag Vault */}
      <section aria-label="Registered Safe-Return Smart Tags" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#0B1120]">
            Registered Smart Tags ({smartTags.length})
          </h2>
          <p className="text-xs text-slate-500">
            Print as stickers or luggage cards · Instant owner alerts on scan
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {smartTags.map((tag) => (
            <article
              key={tag.tagId}
              className="surface-card p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <SmartTagQrPreview tagCode={tag.tagCode} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                    <span className="font-mono font-bold text-[#4F46E5]">{tag.tagCode}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        tag.status === 'pinged' ? 'text-[#059669]' : 'text-slate-600'
                      }`}
                    >
                      {tag.status === 'pinged' ? 'Finder Pinged' : 'Active Shield'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0B1120] leading-snug">
                    {tag.itemName}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {tag.category}
                    {tag.color ? ` · ${tag.color}` : ''} · {tag.scanCount} scan
                    {tag.scanCount === 1 ? '' : 's'}
                  </p>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">
                    {tag.safeInstructions}
                  </p>
                </div>
              </div>

              {tag.lastPingLocation && (
                <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-200 text-xs text-[#0B1120]">
                  <p className="font-semibold text-[#4F46E5]">Latest Finder Ping</p>
                  <p className="mt-0.5 font-medium">{tag.lastPingLocation}</p>
                  {tag.lastPingNote && <p className="text-slate-600 mt-0.5">{tag.lastPingNote}</p>}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadSvg(tag)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1120] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download SVG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScanCode(tag.tagCode);
                    setScanLocation('Central Campus Info Desk');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="text-xs font-semibold text-[#4F46E5] hover:underline whitespace-nowrap"
                >
                  Test Finder Scan →
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
