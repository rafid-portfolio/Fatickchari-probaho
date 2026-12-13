import React, { useEffect, useState } from "react";
import { AdminSettings, supabase } from "../../lib/supabaseClient";
import {
  ADMIN_CATEGORIES,
  DEFAULT_PUBLIC_SITE_URL,
  parseAdminCategories,
  saveAdminSettingsToSupabase,
} from "./helpers";

interface SettingsTabProps {
  settings: AdminSettings | null;
  onSaved: () => Promise<void> | void;
  onToast: (message: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  onSaved,
  onToast,
}) => {
  const [ticker, setTicker] = useState(settings?.ticker || "");
  const [trending, setTrending] = useState(settings?.trending || "");
  const [categoriesList, setCategoriesList] = useState<string[]>(() =>
    parseAdminCategories(settings?.categories)
  );
  const [newCategoryName, setNewCategoryName] = useState("");
  const [about, setAbout] = useState(settings?.about || "");
  const [editor, setEditor] = useState(settings?.editor || "");
  const [address, setAddress] = useState(settings?.address || "");
  const [email, setEmail] = useState(settings?.email || "");
  const [phone, setPhone] = useState(settings?.phone || "");
  const [whatsapp, setWhatsapp] = useState(settings?.whatsapp || settings?.phone || "");
  const [facebook, setFacebook] = useState(settings?.facebook || "");
  const [siteUrl, setSiteUrl] = useState(
    settings?.site_url || DEFAULT_PUBLIC_SITE_URL
  );
  const [googleSiteVerification, setGoogleSiteVerification] = useState(
    settings?.google_site_verification || ""
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTicker(settings?.ticker || "");
    setTrending(settings?.trending || "");
    setCategoriesList(parseAdminCategories(settings?.categories));
    setAbout(settings?.about || "");
    setEditor(settings?.editor || "");
    setAddress(settings?.address || "");
    setEmail(settings?.email || "");
    setPhone(settings?.phone || "");
    setWhatsapp(settings?.whatsapp || settings?.phone || "");
    setFacebook(settings?.facebook || "");
    setSiteUrl(settings?.site_url || DEFAULT_PUBLIC_SITE_URL);
    setGoogleSiteVerification(settings?.google_site_verification || "");
  }, [settings]);

  const handleAddCategory = () => {
    const clean = newCategoryName.trim().replace(/,/g, "");
    if (!clean) {
      onToast("নতুন ক্যাটাগরির নাম লিখুন");
      return;
    }
    if (categoriesList.includes(clean)) {
      onToast("এই ক্যাটাগরিটি ইতোমধ্যে রয়েছে");
      return;
    }
    setCategoriesList((prev) => [...prev, clean]);
    setNewCategoryName("");
  };

  const handleRenameCategory = (index: number, nextValue: string) => {
    const sanitized = nextValue.replace(/,/g, "");
    setCategoriesList((prev) =>
      prev.map((item, idx) => (idx === index ? sanitized : item))
    );
  };

  const handleMoveCategory = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= categoriesList.length) return;
    setCategoriesList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleDeleteCategory = (index: number) => {
    if (categoriesList.length <= 1) {
      onToast("কমপক্ষে একটি ক্যাটাগরি রাখতে হবে");
      return;
    }
    setCategoriesList((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanedCategories: string[] = [];
    for (const item of categoriesList) {
      const trimmed = item.trim();
      if (trimmed && !cleanedCategories.includes(trimmed)) {
        cleanedCategories.push(trimmed);
      }
    }
    const finalCategories =
      cleanedCategories.length > 0 ? cleanedCategories : [...ADMIN_CATEGORIES];
    setCategoriesList(finalCategories);

    setSaving(true);
    try {
      const { usedFallback } = await saveAdminSettingsToSupabase(supabase, {
        ticker,
        trending: trending.trim(),
        categories: finalCategories.join(", "),
        about: about.trim(),
        editor: editor.trim(),
        address: address.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim(),
        facebook: facebook.trim(),
        site_url: siteUrl.trim().replace(/\/+$/, ""),
        google_site_verification: googleSiteVerification.trim(),
        ga_measurement_id: settings?.ga_measurement_id || "",
        ga_property_id: settings?.ga_property_id || "",
      });

      await onSaved();
      onToast(
        usedFallback
          ? "সেটিংস সেভ হয়েছে (সম্পূর্ণ ফিচারের জন্য schema.sql আপডেট করুন)"
          : "সেটিংস সংরক্ষিত হয়েছে"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সেটিংস সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="ma-stack" onSubmit={handleSave}>
      <section className="ma-card">
        <div className="ma-cat-header-row">
          <label htmlFor="new-category-input" className="ma-label ma-cat-header-label">
            সংবাদের ক্যাটাগরি (যোগ, সম্পাদনা ও ক্রম)
          </label>
          <button
            type="button"
            className="ma-cat-reset-btn"
            onClick={() => setCategoriesList([...ADMIN_CATEGORIES])}
          >
            ডিফল্ট
          </button>
        </div>

        <div className="ma-cat-add-row">
          <input
            id="new-category-input"
            type="text"
            className="ma-input"
            placeholder="নতুন ক্যাটাগরির নাম লিখুন..."
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCategory();
              }
            }}
          />
          <button
            type="button"
            className="ma-cat-add-btn"
            onClick={handleAddCategory}
          >
            যোগ করুন
          </button>
        </div>

        <div className="ma-cat-list">
          {categoriesList.map((cat, idx) => (
            <div key={`cat-${idx}`} className="ma-cat-item">
              <div className="ma-cat-order-btns">
                <button
                  type="button"
                  className="ma-cat-icon-btn"
                  onClick={() => handleMoveCategory(idx, -1)}
                  disabled={idx === 0}
                  aria-label="উপরে তুলুন"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="ma-cat-icon-btn"
                  onClick={() => handleMoveCategory(idx, 1)}
                  disabled={idx === categoriesList.length - 1}
                  aria-label="নিচে নামান"
                >
                  ↓
                </button>
              </div>

              <input
                type="text"
                className="ma-input ma-cat-edit-input"
                value={cat}
                aria-label={`ক্যাটাগরি ${idx + 1}`}
                onChange={(e) => handleRenameCategory(idx, e.target.value)}
              />

              <button
                type="button"
                className="ma-cat-del-btn"
                onClick={() => handleDeleteCategory(idx)}
                aria-label="ক্যাটাগরি মুছুন"
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <p className="ma-muted-note">
          পাবলিক মেনু ও নতুন খবর লেখার ক্যাটাগরি এখান থেকে সরাসরি নিয়ন্ত্রিত হবে। পরিবর্তন শেষে নিচে &quot;সংরক্ষণ করুন&quot; চাপুন।
        </p>
      </section>

      <section className="ma-card">
        <label htmlFor="settings-ticker" className="ma-label">
          সর্বশেষ (ওপরের চলমান লেখা): প্রতি লাইনে একটি করে
        </label>
        <textarea
          id="settings-ticker"
          rows={5}
          className="ma-textarea"
          placeholder="প্রতি লাইনে একটি করে ব্রেকিং শিরোনাম লিখুন..."
          value={ticker}
          onChange={(e) => setTicker(e.target.value)}
        />
      </section>

      <section className="ma-card">
        <label htmlFor="settings-trending" className="ma-label">
          ট্রেন্ডিং টপিক (কমা দিয়ে আলাদা করুন)
        </label>
        <input
          id="settings-trending"
          type="text"
          className="ma-input"
          placeholder="ফটিকছড়ি, নাজিরহাট, ভুজপুর, চট্টগ্রাম"
          value={trending}
          onChange={(e) => setTrending(e.target.value)}
        />
      </section>

      <section className="ma-card">
        <div className="ma-field">
          <label htmlFor="settings-about" className="ma-label">
            আমাদের সম্পর্কে
          </label>
          <textarea
            id="settings-about"
            rows={3}
            className="ma-textarea"
            placeholder="পোর্টাল সম্পর্কে সংক্ষিপ্ত বিবরণ..."
            value={about}
            onChange={(e) => setAbout(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-editor" className="ma-label">
            সম্পাদক
          </label>
          <input
            id="settings-editor"
            type="text"
            className="ma-input"
            placeholder="সম্পাদকের নাম"
            value={editor}
            onChange={(e) => setEditor(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-address" className="ma-label">
            ঠিকানা
          </label>
          <input
            id="settings-address"
            type="text"
            className="ma-input"
            placeholder="অফিসের ঠিকানা"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-email" className="ma-label">
            ইমেইল
          </label>
          <input
            id="settings-email"
            type="email"
            className="ma-input"
            placeholder="news@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-phone" className="ma-label">
            ফোন
          </label>
          <input
            id="settings-phone"
            type="tel"
            className="ma-input"
            placeholder="+880..."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-whatsapp" className="ma-label">
            হোয়াটসঅ্যাপ নম্বর (সরাসরি মেসেজ)
          </label>
          <input
            id="settings-whatsapp"
            type="tel"
            className="ma-input"
            placeholder="+8801812000455"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-facebook" className="ma-label">
            ফেসবুক লিংক
          </label>
          <input
            id="settings-facebook"
            type="url"
            className="ma-input"
            placeholder="https://facebook.com/..."
            value={facebook}
            onChange={(e) => setFacebook(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-site-url" className="ma-label">
            মূল ওয়েবসাইটের ঠিকানা (পার্মালিংক শেয়ারের জন্য)
          </label>
          <input
            id="settings-site-url"
            type="url"
            className="ma-input"
            placeholder={
              typeof window !== "undefined"
                ? window.location.origin
                : "https://yourwebsite.com"
            }
            value={siteUrl}
            onChange={(e) => setSiteUrl(e.target.value)}
          />
        </div>

        <div className="ma-field">
          <label htmlFor="settings-gsc-verify" className="ma-label">
            Google Search Console ভেরিফিকেশন কোড (SEO-এর জন্য ঐচ্ছিক)
          </label>
          <input
            id="settings-gsc-verify"
            type="text"
            className="ma-input"
            placeholder="যেমন: AbCdEf1234567890..."
            value={googleSiteVerification}
            onChange={(e) => setGoogleSiteVerification(e.target.value)}
          />
        </div>
      </section>

      <button type="submit" className="ma-btn-primary" disabled={saving}>
        {saving ? "সংরক্ষণ হচ্ছে..." : "সংরক্ষণ করুন"}
      </button>
    </form>
  );
};
