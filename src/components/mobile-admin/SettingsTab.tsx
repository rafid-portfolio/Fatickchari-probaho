import React, { useCallback, useEffect, useState } from "react";
import { AdminSettings, supabase } from "../../lib/supabaseClient";
import {
  EmergencyServiceItem,
  parseEmergencyServicesJson,
  serializeEmergencyServices,
} from "../../lib/emergencyServices";
import {
  ADMIN_CATEGORIES,
  ADMIN_SECURITY_LOCK_SQL,
  copyTextToClipboard,
  DEFAULT_PUBLIC_SITE_URL,
  isSafeHttpUrlInput,
  parseAdminCategories,
  saveAdminSettingsToSupabase,
} from "./helpers";

interface SettingsTabProps {
  settings: AdminSettings | null;
  userEmail?: string;
  adminLockedInDb?: boolean;
  onAdminLocked?: () => void;
  onSaved: () => Promise<void> | void;
  onToast: (message: string) => void;
  onSignedOut?: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  settings,
  userEmail = "",
  adminLockedInDb = false,
  onAdminLocked,
  onSaved,
  onToast,
  onSignedOut,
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
  const [emergencyList, setEmergencyList] = useState<EmergencyServiceItem[]>(() =>
    parseEmergencyServicesJson(settings?.emergency_services)
  );
  const [newEmName, setNewEmName] = useState("");
  const [newEmCategory, setNewEmCategory] = useState("");
  const [newEmPhone, setNewEmPhone] = useState("");
  const [newEmNote, setNewEmNote] = useState("");
  const [showEmergencySql, setShowEmergencySql] = useState(false);
  const [saving, setSaving] = useState(false);

  // Security Center states
  const [lockingAdmin, setLockingAdmin] = useState(false);
  const [showSecuritySql, setShowSecuritySql] = useState(false);
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaEnrollData, setMfaEnrollData] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState("");
  const [mfaDisableArmed, setMfaDisableArmed] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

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
    setEmergencyList(parseEmergencyServicesJson(settings?.emergency_services));
  }, [settings]);

  const refreshMfaFactors = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data } = await supabase.auth.mfa.listFactors();
      const verified = (data?.totp || []).find((f) => f.status === "verified");
      setMfaFactorId(verified?.id || null);
    } catch {
      setMfaFactorId(null);
    }
  }, []);

  useEffect(() => {
    void refreshMfaFactors();
  }, [refreshMfaFactors]);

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

  const handleAddEmergency = () => {
    const cleanName = newEmName.trim();
    const cleanPhone = newEmPhone.trim();
    if (!cleanName || !cleanPhone) {
      onToast("সেবার নাম ও ফোন নম্বর দিন");
      return;
    }
    setEmergencyList((prev) => [
      ...prev,
      {
        id: `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        category: newEmCategory.trim(),
        phone: cleanPhone,
        note: newEmNote.trim(),
      },
    ]);
    setNewEmName("");
    setNewEmCategory("");
    setNewEmPhone("");
    setNewEmNote("");
  };

  const handleUpdateEmergency = (
    index: number,
    patch: Partial<EmergencyServiceItem>
  ) => {
    setEmergencyList((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleMoveEmergency = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= emergencyList.length) return;
    setEmergencyList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleDeleteEmergency = (index: number) => {
    setEmergencyList((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanFacebook = facebook.trim();
    const cleanSiteUrl = siteUrl.trim().replace(/\/+$/, "");

    if (!isSafeHttpUrlInput(cleanFacebook, true)) {
      onToast("সঠিক ফেসবুক https:// লিংক দিন");
      return;
    }
    if (!isSafeHttpUrlInput(cleanSiteUrl, true)) {
      onToast("সঠিক ওয়েবসাইট https:// ঠিকানা দিন");
      return;
    }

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

    const nextEmergencyList = [...emergencyList];
    if (newEmName.trim() && newEmPhone.trim()) {
      nextEmergencyList.push({
        id: `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: newEmName.trim(),
        category: newEmCategory.trim(),
        phone: newEmPhone.trim(),
        note: newEmNote.trim(),
      });
      setEmergencyList(nextEmergencyList);
      setNewEmName("");
      setNewEmCategory("");
      setNewEmPhone("");
      setNewEmNote("");
    }
    const serializedEmergency = serializeEmergencyServices(nextEmergencyList);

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
        facebook: cleanFacebook,
        site_url: cleanSiteUrl,
        google_site_verification: googleSiteVerification.trim(),
        ga_measurement_id: settings?.ga_measurement_id || "",
        ga_property_id: settings?.ga_property_id || "",
        emergency_services: serializedEmergency,
      });

      setShowEmergencySql(usedFallback);
      await onSaved();
      onToast(
        usedFallback
          ? "সেটিংস সেভ হয়েছে (জরুরি সেবা ও ভিডিও সংরক্ষণের জন্য নিচের SQL আপডেট করুন)"
          : "সেটিংস সংরক্ষিত হয়েছে"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সেটিংস সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleLockAdminDb = async () => {
    if (!supabase) return;
    setLockingAdmin(true);
    try {
      const { error } = await supabase.rpc("claim_initial_admin");
      if (error) {
        const msg = String(error.message || "").toLowerCase();
        if (msg.includes("claim_initial_admin") || msg.includes("function") || msg.includes("does not exist")) {
          setShowSecuritySql(true);
          onToast("প্রথমে Supabase SQL Editor-এ নিরাপত্তা SQL রান করুন");
          return;
        }
        throw new Error(error.message);
      }
      onAdminLocked?.();
      setShowSecuritySql(false);
      onToast("অ্যাডমিন অ্যাকাউন্ট ডাটাবেসে স্থায়ীভাবে লক হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "অ্যাডমিন লক করা যায়নি");
    } finally {
      setLockingAdmin(false);
    }
  };

  const handleCopySecuritySql = async () => {
    const ok = await copyTextToClipboard(ADMIN_SECURITY_LOCK_SQL);
    onToast(ok ? "নিরাপত্তা SQL কপি হয়েছে" : "SQL কপি করা যায়নি");
  };

  const handleStartMfaEnroll = async () => {
    if (!supabase) return;
    setMfaLoading(true);
    try {
      // Remove any stale unverified TOTP factors before starting a fresh enrollment
      const existing = await supabase.auth.mfa.listFactors();
      for (const f of existing.data?.totp || []) {
        if (f.status !== "verified") {
          await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => undefined);
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Probaho Admin",
      });
      if (error || !data) {
        throw new Error(error?.message || "2FA চালু করা যায়নি");
      }
      setMfaEnrollData({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setMfaVerifyCode("");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "2FA সেটআপ ব্যর্থ হয়েছে");
    } finally {
      setMfaLoading(false);
    }
  };

  const handleConfirmMfaEnroll = async () => {
    if (!supabase || !mfaEnrollData) return;
    const code = mfaVerifyCode.replace(/\s+/g, "").trim();
    if (!/^\d{6}$/.test(code)) {
      onToast("অথেনটিকেটর অ্যাপ থেকে ৬ ডিজিটের কোড লিখুন");
      return;
    }
    setMfaLoading(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: mfaEnrollData.factorId,
        code,
      });
      if (error) {
        throw new Error(error.message);
      }
      setMfaEnrollData(null);
      setMfaVerifyCode("");
      await refreshMfaFactors();
      onToast("২-স্তর নিরাপত্তা (2FA) সফলভাবে চালু হয়েছে!");
    } catch {
      onToast("কোডটি সঠিক নয়। আবার যাচাই করুন।");
    } finally {
      setMfaLoading(false);
    }
  };

  const handleDisableMfa = async () => {
    if (!supabase || !mfaFactorId) return;
    if (!mfaDisableArmed) {
      setMfaDisableArmed(true);
      window.setTimeout(() => setMfaDisableArmed(false), 5000);
      return;
    }
    setMfaLoading(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: mfaFactorId });
      if (error) throw new Error(error.message);
      setMfaFactorId(null);
      setMfaDisableArmed(false);
      onToast("2FA বন্ধ করা হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "2FA বন্ধ করা যায়নি");
    } finally {
      setMfaLoading(false);
    }
  };

  const handleChangePassword = async () => {
    if (!supabase) return;
    if (newPassword.length < 8) {
      onToast("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে");
      return;
    }
    if (newPassword !== confirmPassword) {
      onToast("দুইটি পাসওয়ার্ড মেলেনি");
      return;
    }
    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
      setNewPassword("");
      setConfirmPassword("");
      onToast("পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "পাসওয়ার্ড পরিবর্তন করা যায়নি");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSignOutAllDevices = async () => {
    if (!supabase) return;
    setSigningOutAll(true);
    try {
      await supabase.auth.signOut({ scope: "global" });
      onSignedOut?.();
      onToast("সকল ডিভাইস থেকে লগআউট সম্পন্ন হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সব ডিভাইস থেকে লগআউট ব্যর্থ হয়েছে");
    } finally {
      setSigningOutAll(false);
    }
  };

  return (
    <div className="ma-stack">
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

        <section className="ma-card" aria-label="জরুরি সেবা নম্বরসমূহ">
          <div className="ma-cat-header-row">
            <label htmlFor="em-new-name" className="ma-label ma-cat-header-label">
              জরুরি সেবা নম্বরসমূহ (/emergency পাতা)
            </label>
          </div>

          <div className="ma-stack" style={{ gap: 8, marginBottom: 12 }}>
            <div className="ma-row-2">
              <input
                id="em-new-name"
                type="text"
                className="ma-input"
                placeholder="সেবার নাম (যেমন: ফায়ার সার্ভিস)"
                value={newEmName}
                onChange={(e) => setNewEmName(e.target.value)}
              />
              <input
                type="tel"
                className="ma-input"
                placeholder="ফোন নম্বর"
                value={newEmPhone}
                onChange={(e) => setNewEmPhone(e.target.value)}
              />
            </div>
            <div className="ma-row-2">
              <input
                type="text"
                className="ma-input"
                placeholder="ধরন/এলাকা (ঐচ্ছিক)"
                value={newEmCategory}
                onChange={(e) => setNewEmCategory(e.target.value)}
              />
              <input
                type="text"
                className="ma-input"
                placeholder="সংক্ষিপ্ত তথ্য (ঐচ্ছিক)"
                value={newEmNote}
                onChange={(e) => setNewEmNote(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="ma-btn-secondary"
              onClick={handleAddEmergency}
            >
              + জরুরি নম্বর যোগ করুন
            </button>
          </div>

          {emergencyList.length === 0 ? (
            <p className="ma-muted-note" style={{ marginTop: 0 }}>
              এখনো কোনো জরুরি নম্বর যোগ করা হয়নি। ওপরের ঘরে নাম ও নম্বর লিখে যোগ করুন এবং নিচে &quot;সংরক্ষণ করুন&quot; চাপুন।
            </p>
          ) : (
            <div className="ma-cat-list">
              {emergencyList.map((em, idx) => (
                <div
                  key={em.id}
                  style={{
                    border: "1px solid var(--ma-border)",
                    borderRadius: 10,
                    padding: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    backgroundColor: "#fafafa",
                  }}
                >
                  <div className="ma-cat-item">
                    <div className="ma-cat-order-btns">
                      <button
                        type="button"
                        className="ma-cat-icon-btn"
                        onClick={() => handleMoveEmergency(idx, -1)}
                        disabled={idx === 0}
                        aria-label="উপরে তুলুন"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="ma-cat-icon-btn"
                        onClick={() => handleMoveEmergency(idx, 1)}
                        disabled={idx === emergencyList.length - 1}
                        aria-label="নিচে নামান"
                      >
                        ↓
                      </button>
                    </div>
                    <input
                      type="text"
                      className="ma-input ma-cat-edit-input"
                      value={em.name}
                      placeholder="সেবার নাম"
                      onChange={(e) =>
                        handleUpdateEmergency(idx, { name: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className="ma-cat-del-btn"
                      onClick={() => handleDeleteEmergency(idx)}
                      aria-label="নম্বর মুছুন"
                    >
                      ×
                    </button>
                  </div>
                  <div className="ma-row-2">
                    <input
                      type="tel"
                      className="ma-input ma-cat-edit-input"
                      value={em.phone}
                      placeholder="ফোন নম্বর"
                      onChange={(e) =>
                        handleUpdateEmergency(idx, { phone: e.target.value })
                      }
                    />
                    <input
                      type="text"
                      className="ma-input ma-cat-edit-input"
                      value={em.category}
                      placeholder="ধরন/এলাকা"
                      onChange={(e) =>
                        handleUpdateEmergency(idx, { category: e.target.value })
                      }
                    />
                  </div>
                  <input
                    type="text"
                    className="ma-input ma-cat-edit-input"
                    value={em.note}
                    placeholder="সংক্ষিপ্ত তথ্য (ঐচ্ছিক)"
                    onChange={(e) =>
                      handleUpdateEmergency(idx, { note: e.target.value })
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {showEmergencySql && (
            <div className="ma-sec-sql-wrap" style={{ marginTop: 10 }}>
              <pre className="ma-sql-pre">{`alter table public.settings add column if not exists emergency_services text not null default '[]';\nalter table public.articles add column if not exists video_url text not null default '';`}</pre>
              <button
                type="button"
                className="ma-btn-secondary ma-sql-copy-btn"
                onClick={() =>
                  void copyTextToClipboard(
                    "alter table public.settings add column if not exists emergency_services text not null default '[]';\nalter table public.articles add column if not exists video_url text not null default '';"
                  ).then((ok) =>
                    onToast(ok ? "SQL কপি হয়েছে" : "SQL কপি করা যায়নি")
                  )
                }
              >
                SQL কপি করুন
              </button>
            </div>
          )}

          <p className="ma-muted-note">
            কোনো নম্বর স্বয়ংক্রিয়ভাবে বসানো হয় না—আপনার সংরক্ষিত নম্বরগুলোই ওয়েবসাইটের জরুরি সেবা পাতায় দেখাবে।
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

      {/* Admin Security Center */}
      <section className="ma-card ma-security-card" aria-label="অ্যাডমিন নিরাপত্তা কেন্দ্র">
        <div className="ma-sec-header">
          <div>
            <h3 className="ma-sec-title">অ্যাডমিন নিরাপত্তা কেন্দ্র (Security)</h3>
            {userEmail && <p className="ma-muted-note">লগইন করা অ্যাকাউন্ট: {userEmail}</p>}
          </div>
          <span
            className={`ma-badge ${
              adminLockedInDb ? "ma-badge-published" : "ma-badge-draft"
            }`}
          >
            {adminLockedInDb ? "ডাটাবেস লকড" : "লক প্রয়োজন"}
          </span>
        </div>

        {/* 1. Database Admin Allowlist Lock */}
        <div className="ma-sec-block">
          <div className="ma-sec-subhead">১. অ্যাডমিন অ্যাকাউন্ট লক (Allowlist)</div>
          <p className="ma-muted-note">
            লক চালু করলে আপনার বর্তমান ইমেইল ছাড়া অন্য কেউ কখনোই খবর প্রকাশ, মুছে ফেলা বা অ্যাডমিনে ঢুকতে পারবে না।
          </p>
          {!adminLockedInDb && (
            <button
              type="button"
              className="ma-btn-secondary ma-sec-btn"
              onClick={handleLockAdminDb}
              disabled={lockingAdmin}
            >
              {lockingAdmin ? "লক করা হচ্ছে..." : "আমার ইমেইলে অ্যাডমিন লক করুন"}
            </button>
          )}
          <button
            type="button"
            className="ma-link-btn ma-sec-sql-toggle"
            onClick={() => setShowSecuritySql((v) => !v)}
          >
            {showSecuritySql ? "নিরাপত্তা SQL লুকান" : "Supabase নিরাপত্তা SQL দেখুন"}
          </button>

          {showSecuritySql && (
            <div className="ma-sec-sql-wrap">
              <pre className="ma-sql-pre">{ADMIN_SECURITY_LOCK_SQL}</pre>
              <button
                type="button"
                className="ma-btn-secondary ma-sql-copy-btn"
                onClick={handleCopySecuritySql}
              >
                নিরাপত্তা SQL কপি করুন
              </button>
            </div>
          )}
        </div>

        {/* 2. Two-Factor Authentication (TOTP) */}
        <div className="ma-sec-block">
          <div className="ma-sec-row">
            <div className="ma-sec-subhead">২. টু-ফ্যাক্টর অথেনটিকেশন (2FA)</div>
            <span
              className={`ma-badge ${
                mfaFactorId ? "ma-badge-published" : "ma-badge-draft"
              }`}
            >
              {mfaFactorId ? "2FA চালু আছে" : "চালু নেই"}
            </span>
          </div>
          <p className="ma-muted-note">
            পাসওয়ার্ড চুরি হলেও Google Authenticator কোড ছাড়া কেউ অ্যাডমিনে প্রবেশ করতে পারবে না।
          </p>

          {!mfaFactorId && !mfaEnrollData && (
            <button
              type="button"
              className="ma-btn-secondary ma-sec-btn"
              onClick={handleStartMfaEnroll}
              disabled={mfaLoading}
            >
              {mfaLoading ? "প্রস্তুত হচ্ছে..." : "2FA চালু করুন (Google Authenticator)"}
            </button>
          )}

          {mfaEnrollData && (
            <div className="ma-mfa-box">
              <p className="ma-muted-note" style={{ marginTop: 0 }}>
                ১) Google Authenticator বা Authy অ্যাপ দিয়ে নিচের QR কোড স্ক্যান করুন:
              </p>
              <div className="ma-mfa-qr-wrap">
                <img
                  src={mfaEnrollData.qrCode}
                  alt="2FA QR Code"
                  className="ma-mfa-qr-img"
                />
              </div>
              <div className="ma-share-url-box">সিক্রেট কোড: {mfaEnrollData.secret}</div>
              <button
                type="button"
                className="ma-btn-secondary"
                onClick={() =>
                  copyTextToClipboard(mfaEnrollData.secret).then((ok) =>
                    onToast(ok ? "সিক্রেট কোড কপি হয়েছে" : "কপি করা যায়নি")
                  )
                }
              >
                সিক্রেট কোড কপি করুন
              </button>
              <label htmlFor="mfa-enroll-code" className="ma-label" style={{ marginTop: 6 }}>
                ২) অ্যাপে দেখানো ৬ ডিজিটের কোড লিখুন:
              </label>
              <input
                id="mfa-enroll-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="ma-input ma-mono-input"
                placeholder="123456"
                value={mfaVerifyCode}
                onChange={(e) => setMfaVerifyCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <div className="ma-row-2">
                <button
                  type="button"
                  className="ma-btn-secondary"
                  onClick={() => setMfaEnrollData(null)}
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  className="ma-btn-primary"
                  onClick={handleConfirmMfaEnroll}
                  disabled={mfaLoading}
                >
                  {mfaLoading ? "যাচাই হচ্ছে..." : "2FA নিশ্চিত করুন"}
                </button>
              </div>
            </div>
          )}

          {mfaFactorId && (
            <button
              type="button"
              className="ma-btn-danger ma-sec-btn"
              onClick={handleDisableMfa}
              disabled={mfaLoading}
            >
              {mfaDisableArmed
                ? "আবার চাপুন (2FA নিশ্চিতভাবে বন্ধ হবে)"
                : "2FA বন্ধ করুন"}
            </button>
          )}
        </div>

        {/* 3. Password Change */}
        <div className="ma-sec-block">
          <div className="ma-sec-subhead">৩. অ্যাডমিন পাসওয়ার্ড পরিবর্তন</div>
          <div className="ma-field" style={{ marginTop: 8 }}>
            <label htmlFor="sec-new-pass" className="ma-label">
              নতুন পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)
            </label>
            <input
              id="sec-new-pass"
              type="password"
              autoComplete="new-password"
              className="ma-input"
              placeholder="নতুন শক্তিশালী পাসওয়ার্ড"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="ma-field">
            <label htmlFor="sec-confirm-pass" className="ma-label">
              পাসওয়ার্ড পুনরায় লিখুন
            </label>
            <input
              id="sec-confirm-pass"
              type="password"
              autoComplete="new-password"
              className="ma-input"
              placeholder="পুনরায় পাসওয়ার্ড"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="ma-btn-secondary ma-sec-btn"
            onClick={handleChangePassword}
            disabled={changingPassword}
          >
            {changingPassword ? "আপডেট হচ্ছে..." : "পাসওয়ার্ড পরিবর্তন করুন"}
          </button>
        </div>

        {/* 4. Global Sign Out */}
        <div className="ma-sec-block">
          <div className="ma-sec-subhead">৪. জরুরি সেশন নিয়ন্ত্রণ</div>
          <p className="ma-muted-note">
            অন্য কোনো ফোন বা কম্পিউটারে লগইন খোলা থাকলে এক ক্লিকে সব ডিভাইস থেকে লগআউট করুন (৩০ মিনিট নিষ্ক্রিয় থাকলে অটো লগআউট হবে)।
          </p>
          <button
            type="button"
            className="ma-btn-danger ma-sec-btn"
            onClick={handleSignOutAllDevices}
            disabled={signingOutAll}
          >
            {signingOutAll ? "লগআউট হচ্ছে..." : "সকল ডিভাইস থেকে লগআউট করুন"}
          </button>
        </div>
      </section>
    </div>
  );
};
