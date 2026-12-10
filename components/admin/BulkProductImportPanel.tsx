'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardPaste,
  Copy,
  Layers,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import type { Category, Product } from '@/types/database';
import { getOptimizedCloudinaryUrl } from '@/lib/cloudinary';
import {
  DEFAULT_PDP_CONFIG,
  serializeDescriptionWithPdpConfig,
} from '@/lib/pdp-config';
import {
  BULK_COPY_PASTE_SAMPLE,
  parseBulkProductList,
  slugifyProductName,
  type BulkProductDraft,
} from '@/lib/product-bulk-parser';

interface BulkProductImportPanelProps {
  categories: Category[];
  existingProducts: Product[];
  initialText?: string;
  onClose: () => void;
  onSaved: (summaryMessage: string, keepOpen?: boolean) => Promise<void>;
}

export function BulkProductImportPanel({
  categories,
  existingProducts,
  initialText = '',
  onClose,
  onSaved,
}: BulkProductImportPanelProps) {
  const [rawText, setRawText] = useState(initialText);
  const [drafts, setDrafts] = useState<BulkProductDraft[]>(() =>
    initialText.trim()
      ? parseBulkProductList(initialText, categories, existingProducts)
      : []
  );
  const [copiedSample, setCopiedSample] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [uploadingDraftId, setUploadingDraftId] = useState<string | null>(null);
  const [panelNotice, setPanelNotice] = useState('');

  const handleParseText = (text: string) => {
    setRawText(text);
    setPanelNotice('');
    if (!text.trim()) {
      setDrafts([]);
      return;
    }
    const parsed = parseBulkProductList(text, categories, existingProducts);
    setDrafts(parsed);
  };

  const handleCopyBulkSample = async () => {
    try {
      await navigator.clipboard.writeText(BULK_COPY_PASTE_SAMPLE);
      setCopiedSample(true);
      setTimeout(() => setCopiedSample(false), 2000);
    } catch {
      setRawText(BULK_COPY_PASTE_SAMPLE);
      handleParseText(BULK_COPY_PASTE_SAMPLE);
    }
  };

  const updateDraft = (tempId: string, patch: Partial<BulkProductDraft>) => {
    setDrafts((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item;
        const next = { ...item, ...patch };
        if (patch.name !== undefined && !item.existingId) {
          next.slug = slugifyProductName(patch.name);
        }
        next.errorMsg = !next.name.trim() ? 'Missing Product Name' : undefined;
        return next;
      })
    );
  };

  const moveDraft = (index: number, direction: 'up' | 'down') => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= drafts.length) return;
    const clone = [...drafts];
    const [moved] = clone.splice(index, 1);
    clone.splice(target, 0, moved);
    setDrafts(clone);
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const setAllPublished = (published: boolean) => {
    setDrafts((prev) => prev.map((d) => ({ ...d, is_published: published })));
  };

  const handleUploadRowImages = async (
    tempId: string,
    files: FileList | null
  ) => {
    if (!files || files.length === 0) return;
    setUploadingDraftId(tempId);
    try {
      const uploaded: BulkProductDraft['images'] = [];
      for (let i = 0; i < files.length; i++) {
        const fd = new FormData();
        fd.append('file', files[i]);
        fd.append('folder', 'adyora/products');
        const res = await fetch('/api/admin/cloudinary', {
          method: 'POST',
          body: fd,
        });
        const data = await res.json();
        if (res.ok && data.secure_url) {
          uploaded.push({
            cloudinary_public_id: data.public_id,
            image_url: data.secure_url,
            alt_text: '',
          });
        }
      }
      if (uploaded.length > 0) {
        setDrafts((prev) =>
          prev.map((d) =>
            d.tempId === tempId
              ? { ...d, images: [...d.images, ...uploaded] }
              : d
          )
        );
      }
    } finally {
      setUploadingDraftId(null);
    }
  };

  const pendingValidDrafts = drafts.filter(
    (d) => d.status !== 'saved' && d.name.trim().length > 0
  );
  const validDraftsCount = pendingValidDrafts.length;

  const handleSaveAllInOrder = async () => {
    const validDrafts = pendingValidDrafts;
    if (validDrafts.length === 0) {
      setPanelNotice('No unsaved valid products left to save.');
      return;
    }

    setSavingBulk(true);
    setPanelNotice('');
    setSaveProgress({ done: 0, total: validDrafts.length });

    const supabase = createClient();
    const baseTimeMs = Date.now();
    let createdCount = 0;
    let updatedCount = 0;
    let failedCount = 0;

    // Preserve exact pasted order in `/admin/products` (which sorts `created_at DESC`):
    // Product #1 gets newest timestamp (`baseTime + (N-1)*1000ms`), Product #N gets `baseTime`
    for (let i = 0; i < validDrafts.length; i++) {
      const draft = validDrafts[i];
      setDrafts((prev) =>
        prev.map((d) =>
          d.tempId === draft.tempId ? { ...d, status: 'saving', errorMsg: undefined } : d
        )
      );

      try {
        const slug =
          draft.slug.trim() ||
          slugifyProductName(draft.name) ||
          `adyora-item-${baseTimeMs}-${i + 1}`;
        const sku =
          draft.sku.trim() || `ADY-${String(baseTimeMs).slice(-4)}-${i + 1}`;

        const sizesArray = draft.sizesText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        const cleanColours = draft.colours.filter(
          (c) => c?.name && !/^[*•\-—\s]+$/.test(c.name.trim())
        );

        const serializedDescription = serializeDescriptionWithPdpConfig(
          draft.description.trim(),
          DEFAULT_PDP_CONFIG
        );

        // Staggered timestamp ensures exact 1 -> N ordering in created_at DESC lists
        const orderedIso = new Date(
          baseTimeMs + (validDrafts.length - 1 - i) * 1000
        ).toISOString();

        const payload = {
          name: draft.name.trim(),
          slug,
          sku,
          description: serializedDescription,
          category_id: draft.category_id || null,
          selling_price: Number(draft.selling_price) || 0,
          original_price: draft.original_price
            ? Number(draft.original_price)
            : null,
          cost_price: Number(draft.cost_price) || 0,
          stock_quantity: Number(draft.stock_quantity) || 0,
          sizes: sizesArray,
          colours: cleanColours,
          is_published: draft.is_published,
          is_featured: draft.is_featured,
          is_new_arrival: draft.is_new_arrival,
          is_best_seller: draft.is_best_seller,
          is_sale: draft.is_sale,
          seo_title: draft.seo_title.trim(),
          seo_description: draft.seo_description.trim(),
          updated_at: orderedIso,
        };

        let targetId = draft.existingId;
        if (!targetId) {
          const safeSlug = slug.replace(/"/g, '');
          const safeSku = sku.replace(/"/g, '');
          const { data: existingRows } = await supabase
            .from('products')
            .select('id')
            .or(`slug.eq."${safeSlug}",sku.eq."${safeSku}"`)
            .limit(1);
          if (existingRows && existingRows.length > 0) {
            targetId = existingRows[0].id;
          }
        }

        if (targetId) {
          const { error } = await supabase
            .from('products')
            .update(payload)
            .eq('id', targetId);
          if (error) throw error;
          updatedCount++;
        } else {
          const { data: created, error } = await supabase
            .from('products')
            .insert({ ...payload, created_at: orderedIso })
            .select('id')
            .single();
          if (error || !created) throw error || new Error('Insert failed');
          targetId = created.id;
          createdCount++;
        }

        // Attach uploaded images if any were added for this draft
        if (targetId && draft.images.length > 0) {
          await supabase
            .from('product_images')
            .delete()
            .eq('product_id', targetId);
          await supabase.from('product_images').insert(
            draft.images.map((img, imgIdx) => ({
              product_id: targetId,
              variant_id: null,
              cloudinary_public_id: img.cloudinary_public_id,
              image_url: img.image_url,
              alt_text: img.alt_text || draft.name.trim(),
              display_order: imgIdx + 1,
              focal_x: 50,
              focal_y: 50,
            }))
          );
        }

        setDrafts((prev) =>
          prev.map((d) =>
            d.tempId === draft.tempId ? { ...d, status: 'saved', errorMsg: undefined } : d
          )
        );
      } catch (err: unknown) {
        failedCount++;
        const supaErr = err as { message?: string };
        setDrafts((prev) =>
          prev.map((d) =>
            d.tempId === draft.tempId
              ? {
                  ...d,
                  status: 'error',
                  errorMsg:
                    supaErr?.message ||
                    (err instanceof Error ? err.message : 'Save failed'),
                }
              : d
          )
        );
      }

      setSaveProgress({ done: i + 1, total: validDrafts.length });
    }

    const summary =
      failedCount === 0
        ? `✓ Bulk import complete! Saved ${createdCount} new & updated ${updatedCount} existing product(s) in exact order.`
        : `Bulk import finished: ${createdCount} created, ${updatedCount} updated, ${failedCount} failed (see red rows below).`;

    setSavingBulk(false);

    if (failedCount === 0) {
      await onSaved(summary, false);
    } else {
      setPanelNotice(summary);
      await onSaved(summary, true);
    }
  };

  return (
    <div className="border-2 border-[#0066FF] bg-white p-6 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E5E5] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center bg-[#0066FF] text-white">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-[#080808]">
              Bulk Copy-Paste Product Import (Preserves Exact Order)
            </h2>
            <p className="text-[11px] text-neutral-500">
              Paste 2, 10, or 50+ products using the exact same format — they auto-split on every{' '}
              <code className="bg-neutral-100 px-1 font-bold text-[#080808]">PRODUCT NAME:</code>{' '}
              and save directly to your Products list in the exact same order.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-neutral-400 hover:text-[#080808]"
          aria-label="Close bulk import"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Paste Controls & Textarea */}
      <div className="border border-dashed border-[#0066FF]/40 bg-[#F4F4F4]/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#080808]">
            <Sparkles className="h-3.5 w-3.5 text-[#0066FF]" />
            Paste Multiple Products Below
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyBulkSample}
              className="inline-flex items-center gap-1.5 border border-[#E5E5E5] bg-white px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#080808] hover:border-[#080808]"
            >
              <Copy className="h-3 w-3" />
              <span>{copiedSample ? 'Copied Bulk Format!' : 'Copy Bulk Format'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleParseText(BULK_COPY_PASTE_SAMPLE)}
              className="inline-flex items-center gap-1.5 bg-[#0066FF] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-[#080808]"
            >
              <ClipboardPaste className="h-3 w-3" />
              <span>Load 2-Product Sample</span>
            </button>
          </div>
        </div>

        <textarea
          rows={7}
          value={rawText}
          onChange={(e) => handleParseText(e.target.value)}
          placeholder={`Paste multiple products one after another in the same format:\n\nPRODUCT NAME:\nProduct 1 Name\n...\n\n---\n\nPRODUCT NAME:\nProduct 2 Name\n...`}
          className="w-full border border-[#E5E5E5] bg-white p-3 font-mono text-xs focus:border-[#0066FF] focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="font-bold text-neutral-600">
            {drafts.length > 0
              ? `✓ Detected ${drafts.length} product${drafts.length === 1 ? '' : 's'} in exact pasted order.`
              : 'Separate products with `---` or simply start each new product with `PRODUCT NAME:`.'}
          </span>
          {rawText.trim() && (
            <button
              type="button"
              onClick={() => handleParseText('')}
              className="font-bold uppercase text-red-600 hover:underline"
            >
              Clear Text
            </button>
          )}
        </div>
      </div>

      {panelNotice && (
        <div className="border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900">
          {panelNotice}
        </div>
      )}

      {/* Parsed Queue Preview & Inline Quick Edit */}
      {drafts.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black uppercase tracking-wider text-[#080808]">
              Import Queue ({validDraftsCount} Ready) — Exact Save Order
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase">
              <button
                type="button"
                onClick={() => setAllPublished(true)}
                className="border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-emerald-800 hover:bg-emerald-100"
              >
                Set All Live
              </button>
              <button
                type="button"
                onClick={() => setAllPublished(false)}
                className="border border-neutral-300 bg-neutral-100 px-2.5 py-1 text-neutral-700 hover:bg-neutral-200"
              >
                Set All Draft (Add Photos Later)
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5]">
            {drafts.map((draft, idx) => (
              <div
                key={draft.tempId}
                className={`p-3.5 text-xs ${
                  draft.status === 'saved'
                    ? 'bg-emerald-50/60'
                    : draft.status === 'error' || draft.errorMsg
                    ? 'bg-red-50/60'
                    : 'bg-white'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bg-[#080808] px-2 py-0.5 text-[10px] font-black text-white">
                      #{idx + 1}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                        draft.existingId
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-blue-100 text-[#0066FF]'
                      }`}
                    >
                      {draft.existingId ? 'Update Existing' : 'New Product'}
                    </span>
                    {draft.status === 'saved' && (
                      <span className="inline-flex items-center gap-1 bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                        <Check className="h-3 w-3" /> Saved
                      </span>
                    )}
                    {draft.status === 'saving' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0066FF]">
                        <Loader2 className="h-3 w-3 animate-spin" /> Saving...
                      </span>
                    )}
                    {draft.errorMsg && (
                      <span className="text-[11px] font-bold text-red-600">
                        {draft.errorMsg}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0 || savingBulk}
                      onClick={() => moveDraft(idx, 'up')}
                      title="Move up"
                      className="border border-[#E5E5E5] p-1 text-neutral-600 hover:border-[#080808] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === drafts.length - 1 || savingBulk}
                      onClick={() => moveDraft(idx, 'down')}
                      title="Move down"
                      className="border border-[#E5E5E5] p-1 text-neutral-600 hover:border-[#080808] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={savingBulk}
                      onClick={() => removeDraft(draft.tempId)}
                      title="Remove from batch"
                      className="border border-red-200 p-1 text-red-600 hover:bg-red-50 disabled:opacity-30"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Editable Row Fields */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                  <div className="lg:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-neutral-500">
                      Name *
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      disabled={savingBulk}
                      onChange={(e) =>
                        updateDraft(draft.tempId, { name: e.target.value })
                      }
                      className="mt-0.5 w-full border border-[#E5E5E5] bg-white px-2.5 py-1.5 text-xs font-bold focus:border-[#0066FF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500">
                      SKU *
                    </label>
                    <input
                      type="text"
                      value={draft.sku}
                      disabled={savingBulk}
                      onChange={(e) =>
                        updateDraft(draft.tempId, { sku: e.target.value })
                      }
                      className="mt-0.5 w-full border border-[#E5E5E5] bg-white px-2.5 py-1.5 text-xs focus:border-[#0066FF] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500">
                      Category
                    </label>
                    <select
                      value={draft.category_id}
                      disabled={savingBulk}
                      onChange={(e) =>
                        updateDraft(draft.tempId, { category_id: e.target.value })
                      }
                      className="mt-0.5 w-full border border-[#E5E5E5] bg-white px-2 py-1.5 text-xs focus:border-[#0066FF] focus:outline-none"
                    >
                      <option value="">Uncategorized</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500">
                      Price (₹) / Orig
                    </label>
                    <div className="mt-0.5 flex gap-1">
                      <input
                        type="number"
                        min={0}
                        value={draft.selling_price}
                        disabled={savingBulk}
                        onChange={(e) =>
                          updateDraft(draft.tempId, {
                            selling_price: Number(e.target.value) || 0,
                          })
                        }
                        className="w-1/2 border border-[#E5E5E5] bg-white px-2 py-1.5 text-xs font-bold focus:border-[#0066FF] focus:outline-none"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="MRP"
                        value={draft.original_price}
                        disabled={savingBulk}
                        onChange={(e) =>
                          updateDraft(draft.tempId, {
                            original_price: e.target.value,
                          })
                        }
                        className="w-1/2 border border-[#E5E5E5] bg-white px-2 py-1.5 text-xs text-neutral-500 focus:border-[#0066FF] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-neutral-500">
                      Stock &amp; Status
                    </label>
                    <div className="mt-0.5 flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        value={draft.stock_quantity}
                        disabled={savingBulk}
                        onChange={(e) =>
                          updateDraft(draft.tempId, {
                            stock_quantity: Number(e.target.value) || 0,
                          })
                        }
                        className="w-16 border border-[#E5E5E5] bg-white px-2 py-1.5 text-xs font-bold focus:border-[#0066FF] focus:outline-none"
                      />
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.is_published}
                          disabled={savingBulk}
                          onChange={(e) =>
                            updateDraft(draft.tempId, {
                              is_published: e.target.checked,
                            })
                          }
                          className="accent-[#080808]"
                        />
                        <span>Live</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Compact Meta + Optional Photo Upload Row */}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-[11px] text-neutral-500">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Sizes: <strong className="text-neutral-700">{draft.sizesText}</strong>
                    </span>
                    {draft.colours.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        Colours:{' '}
                        {draft.colours.map((c, ci) => (
                          <span
                            key={ci}
                            className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-700"
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-neutral-300"
                              style={{ backgroundColor: c.hex || '#080808' }}
                            />
                            {c.name}
                          </span>
                        ))}
                      </span>
                    )}
                    {draft.description && (
                      <span className="text-emerald-700 font-semibold">
                        ✓ Description &amp; SEO mapped
                      </span>
                    )}
                  </div>

                  {/* Optional Quick Photo Upload right inside queue */}
                  <div className="flex items-center gap-2">
                    {draft.images.map((img, i) => (
                      <img
                        key={i}
                        src={getOptimizedCloudinaryUrl(img.image_url, { width: 400 })}
                        alt={draft.name}
                        className="h-7 w-6 object-cover border border-neutral-300"
                      />
                    ))}
                    <label className="inline-flex cursor-pointer items-center gap-1 border border-[#E5E5E5] bg-white px-2 py-1 text-[10px] font-bold uppercase text-neutral-700 hover:border-[#080808]">
                      {uploadingDraftId === draft.tempId ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Upload className="h-3 w-3" />
                      )}
                      <span>
                        {draft.images.length > 0
                          ? `+ Photos (${draft.images.length})`
                          : 'Add Photos (Optional)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={savingBulk || uploadingDraftId === draft.tempId}
                        onChange={(e) =>
                          handleUploadRowImages(draft.tempId, e.target.files)
                        }
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Bulk Save Action Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E5E5] pt-4">
            <p className="text-[11px] text-neutral-500">
              {saveProgress
                ? `Progress: ${saveProgress.done} / ${saveProgress.total} processed...`
                : 'Products will be saved in exact #1 → #' +
                  drafts.length +
                  ' order. You can edit or add photos anytime afterwards.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={savingBulk}
                onClick={onClose}
                className="border border-[#E5E5E5] px-4 py-2.5 text-xs font-bold uppercase text-neutral-600 hover:border-[#080808]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingBulk || validDraftsCount === 0}
                onClick={handleSaveAllInOrder}
                className="inline-flex items-center gap-2 bg-[#080808] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-[#0066FF] disabled:opacity-50 transition"
              >
                {savingBulk ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>
                  {savingBulk
                    ? `Saving ${saveProgress?.done || 0}/${saveProgress?.total || validDraftsCount}...`
                    : `Save All ${validDraftsCount} Products in Order`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
