import React, { useEffect, useState } from "react";
import { AdminAd, AdminAdSlot, AdminSettings, supabase } from "../../lib/supabaseClient";
import {
  AD_NETWORK_MIGRATION_SQL,
  AD_NETWORK_UNIT_META,
  AD_NETWORK_UNITS_ORDER,
  AdNetworkConfig,
  AdNetworkUnitConfig,
  AdNetworkUnitKey,
  isAdNetworkUnitActive,
  parseAdNetworkConfig,
  serializeAdNetworkConfig,
  validateAdUnitInput,
} from "../../lib/adNetwork";
import { CameraIcon } from "./AdminIcons";
import {
  AD_SLOTS_ORDER,
  AD_SLOT_META,
  copyTextToClipboard,
  isSafeHttpUrlInput,
  saveAdminSettingsToSupabase,
  toBanglaDigits,
  uploadImageToMediaBucket,
} from "./helpers";

interface AdsTabProps {
  ads: AdminAd[];
  settings?: AdminSettings | null;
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

export const AdsTab: React.FC<AdsTabProps> = ({ ads, settings, onSaved, onToast }) => {
  const [drafts, setDrafts] = useState<Record<AdminAdSlot, AdDraft>>(() => buildAdDraftMap(ads));
  const [uploadingSlot, setUploadingSlot] = useState<AdminAdSlot | null>(null);
  const [savingSlot, setSavingSlot] = useState<AdminAdSlot | null>(null);

  const [networkConfig, setNetworkConfig] = useState<AdNetworkConfig>(() =>
    parseAdNetworkConfig(settings?.ad_network_config)
  );
  const [savingNetworkUnit, setSavingNetworkUnit] = useState<AdNetworkUnitKey | "all" | null>(
    null
  );
  const [needsMigrationSql, setNeedsMigrationSql] = useState(false);

  useEffect(() => {
    setDrafts(buildAdDraftMap(ads));
  }, [ads]);

  useEffect(() => {
    setNetworkConfig(parseAdNetworkConfig(settings?.ad_network_config));
  }, [settings?.ad_network_config]);

  const updateNetworkUnit = (
    key: AdNetworkUnitKey,
    patch: Partial<AdNetworkUnitConfig>
  ) => {
    setNetworkConfig((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        ...patch,
      },
    }));
  };

  const persistNetworkConfig = async (
    nextConfig: AdNetworkConfig,
    target: AdNetworkUnitKey | "all"
  ) => {
    if (!supabase) return;

    const keysToValidate =
      target === "all" ? AD_NETWORK_UNITS_ORDER : [target];
    for (const key of keysToValidate) {
      const check = validateAdUnitInput(key, nextConfig[key]);
      if (!check.ok) {
        onToast(check.error || "বিজ্ঞাপনের কোডটি সঠিক নয়");
        return;
      }
    }

    setSavingNetworkUnit(target);
    try {
      const { usedFallback } = await saveAdminSettingsToSupabase(supabase, {
        ad_network_config: serializeAdNetworkConfig(nextConfig),
      });
      if (usedFallback) {
        setNeedsMigrationSql(true);
        onToast("Supabase-এ কলামটি নেই — নিচের SQL একবার রান করে আবার সেভ করুন");
        return;
      }
      setNeedsMigrationSql(false);
      await onSaved();
      if (target === "all") {
        onToast("সব অ্যাড নেটওয়ার্ক সেটিংস সংরক্ষিত হয়েছে");
      } else {
        const meta = AD_NETWORK_UNIT_META[target];
        onToast(
          nextConfig[target].enabled
            ? `${meta.title} চালু ও সংরক্ষিত হয়েছে`
            : `${meta.title} বন্ধ ও সংরক্ষিত হয়েছে`
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "বিজ্ঞাপন কোড সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSavingNetworkUnit(null);
    }
  };

  const activeNetworkCount = AD_NETWORK_UNITS_ORDER.filter((key) =>
    isAdNetworkUnitActive(networkConfig, key)
  ).length;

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
      <section className="ma-card ma-adnet-hero-card">
        <div className="ma-ad-card-header">
          <div>
            <h3 className="ma-ad-title">অ্যাড নেটওয়ার্ক (Adsterra — ৬টি ইউনিট)</h3>
            <p className="ma-adnet-summary">
              সক্রিয়: {toBanglaDigits(activeNetworkCount)} / {toBanglaDigits(AD_NETWORK_UNITS_ORDER.length)}টি ইউনিট
            </p>
          </div>
          <button
            type="button"
            className="ma-btn-primary ma-adnet-save-all"
            onClick={() => persistNetworkConfig(networkConfig, "all")}
            disabled={savingNetworkUnit !== null}
          >
            {savingNetworkUnit === "all" ? "সেভ হচ্ছে..." : "সব সেভ করুন"}
          </button>
        </div>
        <p className="ma-ad-hint">
          Adsterra ড্যাশবোর্ডের প্রতিটি ইউনিটের পাশে <strong>GET CODE</strong> থেকে কোড (আর Smartlink-এর সরাসরি লিংক) কপি করে নিচে বসান। বন্ধ রাখলে ওয়েবসাইটে দেখাবে না।
        </p>

        {needsMigrationSql && (
          <div className="ma-adnet-sql-box">
            <p className="ma-adnet-sql-title">
              Supabase SQL Editor-এ নিচের লাইনটি একবার রান করুন:
            </p>
            <code className="ma-adnet-sql-code">{AD_NETWORK_MIGRATION_SQL}</code>
            <button
              type="button"
              className="ma-photo-action-btn"
              onClick={async () => {
                const ok = await copyTextToClipboard(AD_NETWORK_MIGRATION_SQL);
                onToast(ok ? "SQL কপি হয়েছে" : "কপি করা যায়নি");
              }}
            >
              SQL কপি করুন
            </button>
          </div>
        )}
      </section>

      {AD_NETWORK_UNITS_ORDER.map((key) => {
        const meta = AD_NETWORK_UNIT_META[key];
        const unit = networkConfig[key];
        const isSaving = savingNetworkUnit === key || savingNetworkUnit === "all";
        const isLive = isAdNetworkUnitActive(networkConfig, key);

        return (
          <section key={key} className="ma-card ma-adnet-unit-card">
            <div className="ma-ad-card-header">
              <div className="ma-adnet-unit-head">
                <div className="ma-adnet-unit-title-row">
                  <h3 className="ma-ad-title">{meta.title}</h3>
                  <span className={`ma-adnet-pill ${isLive ? "ma-adnet-pill-on" : ""}`}>
                    {isLive ? "চালু" : "বন্ধ"}
                  </span>
                </div>
                <p className="ma-adnet-unit-ids">
                  {meta.unitName} · ID: {meta.unitId}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={unit.enabled}
                aria-label={`${meta.title} চালু বা বন্ধ`}
                className={`ma-switch ${unit.enabled ? "ma-switch-on" : ""}`}
                onClick={() => updateNetworkUnit(key, { enabled: !unit.enabled })}
              >
                <span className="ma-switch-knob" />
              </button>
            </div>

            <p className="ma-ad-hint">{meta.placementHint}</p>

            {meta.kind === "smartlink" ? (
              <>
                <div className="ma-field">
                  <label htmlFor={`adnet-url-${key}`} className="ma-label">
                    Smartlink URL (GET CODE লিংক)
                  </label>
                  <input
                    id={`adnet-url-${key}`}
                    type="url"
                    className="ma-input ma-mono-input"
                    placeholder={meta.placeholder}
                    value={unit.url || ""}
                    onChange={(e) => updateNetworkUnit(key, { url: e.target.value })}
                  />
                </div>
                <div className="ma-row-2 ma-field">
                  <div>
                    <label htmlFor={`adnet-label-${key}`} className="ma-label">
                      ব্যানারের লেখা
                    </label>
                    <input
                      id={`adnet-label-${key}`}
                      type="text"
                      className="ma-input"
                      placeholder="স্পনসরড অফার দেখুন"
                      value={unit.label || ""}
                      onChange={(e) => updateNetworkUnit(key, { label: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`adnet-cta-${key}`} className="ma-label">
                      বাটনের লেখা
                    </label>
                    <input
                      id={`adnet-cta-${key}`}
                      type="text"
                      className="ma-input"
                      placeholder="দেখুন →"
                      value={unit.cta || ""}
                      onChange={(e) => updateNetworkUnit(key, { cta: e.target.value })}
                    />
                  </div>
                </div>
              </>
            ) : (
              <div className="ma-field">
                <label htmlFor={`adnet-code-${key}`} className="ma-label">
                  {meta.title} কোড (GET CODE পেস্ট করুন)
                </label>
                <textarea
                  id={`adnet-code-${key}`}
                  rows={meta.kind === "banner_iframe" ? 5 : 3}
                  spellCheck={false}
                  className="ma-input ma-mono-input ma-adnet-textarea"
                  placeholder={meta.placeholder}
                  value={unit.code}
                  onChange={(e) => updateNetworkUnit(key, { code: e.target.value })}
                />
              </div>
            )}

            <button
              type="button"
              className="ma-btn-primary"
              onClick={() => persistNetworkConfig(networkConfig, key)}
              disabled={isSaving}
            >
              {savingNetworkUnit === key ? "সংরক্ষণ হচ্ছে..." : `${meta.title} সংরক্ষণ করুন`}
            </button>
          </section>
        );
      })}

      <div className="ma-adnet-divider">
        <span>নিজস্ব ছবি / ব্যানার বিজ্ঞাপন</span>
      </div>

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
