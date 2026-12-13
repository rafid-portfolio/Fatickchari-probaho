import React, { useEffect, useState } from "react";
import { AdminAd, AdminAdSlot, supabase } from "../../lib/supabaseClient";
import { CameraIcon } from "./AdminIcons";
import {
  AD_SLOTS_ORDER,
  AD_SLOT_META,
  isSafeHttpUrlInput,
  uploadImageToMediaBucket,
} from "./helpers";

interface AdsTabProps {
  ads: AdminAd[];
  onSaved: () => Promise<void> | void;
  onToast: (message: string) => void;
}

interface AdDraft {
  active: boolean;
  image_url: string | null;
  title: string;
  subtitle: string;
  cta_text: string;
  width: string;
  height: string;
  link: string;
}

function buildAdDraftMap(ads: AdminAd[]): Record<AdminAdSlot, AdDraft> {
  const map = {} as Record<AdminAdSlot, AdDraft>;
  for (const slot of AD_SLOTS_ORDER) {
    const existing = ads.find((item) => item.slot === slot);
    const meta = AD_SLOT_META[slot];
    map[slot] = {
      active: existing ? existing.active : false,
      image_url: existing?.image_url || null,
      title: existing?.title || "",
      subtitle: existing?.subtitle || "",
      cta_text: existing?.cta_text || "",
      width: existing?.width ? String(existing.width) : String(meta.defaultWidth),
      height: existing?.height ? String(existing.height) : String(meta.defaultHeight),
      link: existing?.link || "",
    };
  }
  return map;
}

export const AdsTab: React.FC<AdsTabProps> = ({ ads, onSaved, onToast }) => {
  const [drafts, setDrafts] = useState<Record<AdminAdSlot, AdDraft>>(() => buildAdDraftMap(ads));
  const [uploadingSlot, setUploadingSlot] = useState<AdminAdSlot | null>(null);
  const [savingSlot, setSavingSlot] = useState<AdminAdSlot | null>(null);

  useEffect(() => {
    setDrafts(buildAdDraftMap(ads));
  }, [ads]);

  const updateDraft = (slot: AdminAdSlot, patch: Partial<AdDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [slot]: {
        ...prev[slot],
        ...patch,
      },
    }));
  };

  const handleImagePick = async (
    slot: AdminAdSlot,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !supabase) return;

    setUploadingSlot(slot);
    try {
      const publicUrl = await uploadImageToMediaBucket(supabase, file, "ads");
      updateDraft(slot, { image_url: publicUrl });
      onToast("বিজ্ঞাপনের ছবি আপলোড হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "ছবি আপলোড ব্যর্থ হয়েছে");
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveSlot = async (slot: AdminAdSlot) => {
    if (!supabase) return;
    const draft = drafts[slot];
    const cleanLink = draft.link.trim();
    if (!isSafeHttpUrlInput(cleanLink, true)) {
      onToast("বিজ্ঞাপনের লিংক অবশ্যই বৈধ http:// বা https:// হতে হবে");
      return;
    }
    const widthNum = Number.parseInt(draft.width, 10);
    const heightNum = Number.parseInt(draft.height, 10);
    const basePayload = {
      slot,
      active: draft.active,
      image_url: draft.image_url,
      width: Number.isFinite(widthNum) && widthNum > 0 ? widthNum : null,
      height: Number.isFinite(heightNum) && heightNum > 0 ? heightNum : null,
      link: cleanLink,
    };

    setSavingSlot(slot);
    try {
      const { error } = await supabase.from("ads").upsert(
        {
          ...basePayload,
          title: draft.title.trim(),
          subtitle: draft.subtitle.trim(),
          cta_text: draft.cta_text.trim(),
        },
        { onConflict: "slot" }
      );

      if (error) {
        const msg = error.message || "";
        if (msg.includes("title") || msg.includes("subtitle") || msg.includes("cta_text")) {
          const fallback = await supabase
            .from("ads")
            .upsert(basePayload, { onConflict: "slot" });
          if (fallback.error) throw new Error(fallback.error.message);
          await onSaved();
          onToast("বিজ্ঞাপন সেভ হয়েছে (লেখা চালু করতে schema.sql আপডেট করুন)");
          return;
        }
        throw new Error(msg);
      }

      await onSaved();
      onToast(draft.active ? "বিজ্ঞাপন চালু ও সংরক্ষিত হয়েছে" : "বিজ্ঞাপন বন্ধ ও সংরক্ষিত হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "বিজ্ঞাপন সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSavingSlot(null);
    }
  };

  return (
    <div className="ma-stack">
      {AD_SLOTS_ORDER.map((slot) => {
        const meta = AD_SLOT_META[slot];
        const draft = drafts[slot];
        const inputId = `ad-photo-${slot}`;
        const isUploading = uploadingSlot === slot;
        const isSaving = savingSlot === slot;

        return (
          <section key={slot} className="ma-card">
            <div className="ma-ad-card-header">
              <h3 className="ma-ad-title">{meta.title}</h3>
              <button
                type="button"
                role="switch"
                aria-checked={draft.active}
                aria-label={`${meta.title} চালু বা বন্ধ`}
                className={`ma-switch ${draft.active ? "ma-switch-on" : ""}`}
                onClick={() => updateDraft(slot, { active: !draft.active })}
              >
                <span className="ma-switch-knob" />
              </button>
            </div>
            <p className="ma-ad-hint">
              {meta.hint} · ছবি অথবা লেখা—যেকোনো একটি বা উভয়ই ব্যবহার করতে পারবেন। বন্ধ রাখলে ওয়েবসাইটে দেখাবে না।
            </p>

            <div className="ma-field">
              <input
                id={inputId}
                type="file"
                accept="image/*"
                className="ma-photo-input-hidden"
                onChange={(e) => handleImagePick(slot, e)}
                disabled={isUploading}
              />

              {draft.image_url ? (
                <div className="ma-photo-preview-box">
                  <img
                    src={draft.image_url}
                    alt={meta.title}
                    className="ma-photo-preview-img"
                  />
                  <div className="ma-photo-preview-actions">
                    <label htmlFor={inputId} className="ma-photo-action-btn">
                      {isUploading ? "আপলোড হচ্ছে..." : "ছবি বদলান"}
                    </label>
                    <button
                      type="button"
                      className="ma-photo-action-btn ma-photo-remove-btn"
                      onClick={() => updateDraft(slot, { image_url: null })}
                      disabled={isUploading}
                    >
                      ছবি সরান
                    </button>
                  </div>
                </div>
              ) : (
                <label htmlFor={inputId} className="ma-photo-picker">
                  <CameraIcon />
                  <span>{isUploading ? "আপলোড হচ্ছে..." : "ছবি আপলোড করুন (ঐচ্ছিক)"}</span>
                </label>
              )}
            </div>

            <div className="ma-field">
              <label htmlFor={`ad-title-${slot}`} className="ma-label">
                বিজ্ঞাপনের শিরোনাম / লেখা (ছবি না দিলে এটি দেখাবে)
              </label>
              <input
                id={`ad-title-${slot}`}
                type="text"
                className="ma-input"
                placeholder="যেমন: ফটিকছড়ির সেরা ডিজিটাল সেবা এখন আপনার হাতের নাগালে"
                value={draft.title}
                onChange={(e) => updateDraft(slot, { title: e.target.value })}
              />
            </div>

            <div className="ma-field">
              <label htmlFor={`ad-sub-${slot}`} className="ma-label">
                বিবরণ (ঐচ্ছিক)
              </label>
              <input
                id={`ad-sub-${slot}`}
                type="text"
                className="ma-input"
                placeholder="সংক্ষিপ্ত তথ্য বা ঠিকানা লিখুন"
                value={draft.subtitle}
                onChange={(e) => updateDraft(slot, { subtitle: e.target.value })}
              />
            </div>

            <div className="ma-row-2 ma-field">
              <div>
                <label htmlFor={`ad-cta-${slot}`} className="ma-label">
                  বাটনের লেখা (ঐচ্ছিক)
                </label>
                <input
                  id={`ad-cta-${slot}`}
                  type="text"
                  className="ma-input"
                  placeholder="বিস্তারিত দেখুন"
                  value={draft.cta_text}
                  onChange={(e) => updateDraft(slot, { cta_text: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor={`ad-link-${slot}`} className="ma-label">
                  লিংক (URL)
                </label>
                <input
                  id={`ad-link-${slot}`}
                  type="url"
                  className="ma-input"
                  placeholder="https://example.com"
                  value={draft.link}
                  onChange={(e) => updateDraft(slot, { link: e.target.value })}
                />
              </div>
            </div>

            <div className="ma-row-2 ma-field">
              <div>
                <label htmlFor={`ad-w-${slot}`} className="ma-label">
                  প্রস্থ (পিক্সেল)
                </label>
                <input
                  id={`ad-w-${slot}`}
                  type="number"
                  inputMode="numeric"
                  className="ma-input"
                  value={draft.width}
                  onChange={(e) => updateDraft(slot, { width: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor={`ad-h-${slot}`} className="ma-label">
                  উচ্চতা (পিক্সেল)
                </label>
                <input
                  id={`ad-h-${slot}`}
                  type="number"
                  inputMode="numeric"
                  className="ma-input"
                  value={draft.height}
                  onChange={(e) => updateDraft(slot, { height: e.target.value })}
                />
              </div>
            </div>

            <button
              type="button"
              className="ma-btn-primary"
              onClick={() => handleSaveSlot(slot)}
              disabled={isSaving || isUploading}
            >
              {isSaving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
            </button>
          </section>
        );
      })}
    </div>
  );
};
