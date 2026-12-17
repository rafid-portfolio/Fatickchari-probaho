import React, { useEffect, useState } from "react";
import { AdminSettings, supabase } from "../../lib/supabaseClient";
import {
  EmergencyServiceItem,
  parseEmergencyServicesJson,
  serializeEmergencyServices,
} from "../../lib/emergencyServices";
import { ExternalLinkIcon } from "./AdminIcons";
import {
  copyTextToClipboard,
  DEFAULT_PUBLIC_SITE_URL,
  saveAdminSettingsToSupabase,
  toBanglaDigits,
} from "./helpers";

interface EmergencyTabProps {
  settings: AdminSettings | null;
  siteUrl?: string | null;
  onSaved: () => Promise<void> | void;
  onToast: (message: string) => void;
}

const EMERGENCY_SQL_SNIPPET =
  "alter table public.settings add column if not exists emergency_services text not null default '[]';";

export const EmergencyTab: React.FC<EmergencyTabProps> = ({
  settings,
  siteUrl,
  onSaved,
  onToast,
}) => {
  const [emergencyList, setEmergencyList] = useState<EmergencyServiceItem[]>(() =>
    parseEmergencyServicesJson(settings?.emergency_services)
  );
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNote, setNewNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showSql, setShowSql] = useState(false);

  useEffect(() => {
    setEmergencyList(parseEmergencyServicesJson(settings?.emergency_services));
    setDirty(false);
  }, [settings?.emergency_services]);

  const publicOrigin = (siteUrl || DEFAULT_PUBLIC_SITE_URL).trim().replace(/\/+$/, "");
  const publicEmergencyHref =
    typeof window !== "undefined" ? "/emergency" : `${publicOrigin}/emergency`;

  const persistEmergencyList = async (
    nextList: EmergencyServiceItem[],
    successMessage: string
  ): Promise<boolean> => {
    if (!supabase) return false;
    setSaving(true);
    try {
      const serialized = serializeEmergencyServices(nextList);
      const { usedFallback } = await saveAdminSettingsToSupabase(supabase, {
        emergency_services: serialized,
      });

      if (usedFallback) {
        setShowSql(true);
        onToast("ডাটাবেসে emergency_services কলাম যোগ করতে নিচের SQL রান করুন");
        return false;
      }

      setShowSql(false);
      setDirty(false);
      await onSaved();
      onToast(successMessage);
      return true;
    } catch (err) {
      onToast(err instanceof Error ? err.message : "জরুরি নম্বর সংরক্ষণ ব্যর্থ হয়েছে");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    const cleanPhone = newPhone.trim();
    if (!cleanName || !cleanPhone) {
      onToast("সেবার নাম ও ফোন নম্বর লিখুন");
      return;
    }

    const nextList: EmergencyServiceItem[] = [
      ...emergencyList,
      {
        id: `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        category: newCategory.trim(),
        phone: cleanPhone,
        note: newNote.trim(),
      },
    ];
    setEmergencyList(nextList);
    setNewName("");
    setNewCategory("");
    setNewPhone("");
    setNewNote("");

    await persistEmergencyList(nextList, "নতুন জরুরি নম্বর যুক্ত ও সংরক্ষিত হয়েছে");
  };

  const handleUpdate = (index: number, patch: Partial<EmergencyServiceItem>) => {
    setEmergencyList((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
    setDirty(true);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= emergencyList.length) return;
    setEmergencyList((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setDirty(true);
  };

  const handleDelete = async (index: number) => {
    const nextList = emergencyList.filter((_, idx) => idx !== index);
    setEmergencyList(nextList);
    await persistEmergencyList(nextList, "জরুরি নম্বর মুছে ফেলা হয়েছে");
  };

  const handleSaveChanges = async () => {
    const nextList = [...emergencyList];
    if (newName.trim() && newPhone.trim()) {
      nextList.push({
        id: `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: newName.trim(),
        category: newCategory.trim(),
        phone: newPhone.trim(),
        note: newNote.trim(),
      });
      setEmergencyList(nextList);
      setNewName("");
      setNewCategory("");
      setNewPhone("");
      setNewNote("");
    }
    await persistEmergencyList(nextList, "সকল জরুরি নম্বর সংরক্ষিত হয়েছে");
  };

  return (
    <div className="ma-stack">
      <section className="ma-card">
        <div className="ma-ga-header">
          <div>
            <h2 className="ma-sec-title">জরুরি সেবা নম্বর ব্যবস্থাপনা</h2>
            <p className="ma-muted-note">
              মোট {toBanglaDigits(emergencyList.length)}টি নম্বর সংরক্ষিত · কোনো নম্বর স্বয়ংক্রিয়ভাবে বসানো হয় না।
            </p>
          </div>
          <a
            href={publicEmergencyHref}
            target="_blank"
            rel="noopener noreferrer"
            className="ma-cat-reset-btn ma-em-open-link"
          >
            <span>পাতা দেখুন</span>
            <ExternalLinkIcon />
          </a>
        </div>
      </section>

      <section className="ma-card" aria-label="নতুন জরুরি নম্বর যোগ">
        <form onSubmit={handleAdd} className="ma-stack ma-em-form">
          <span className="ma-label">নতুন জরুরি সেবা যোগ করুন</span>
          <div className="ma-row-2">
            <input
              id="em-tab-name"
              type="text"
              className="ma-input"
              placeholder="সেবার নাম (যেমন: ফায়ার সার্ভিস)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <input
              type="tel"
              className="ma-input"
              placeholder="ফোন নম্বর"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
            />
          </div>
          <div className="ma-row-2">
            <input
              type="text"
              className="ma-input"
              placeholder="ধরন/এলাকা (ঐচ্ছিক)"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
            />
            <input
              type="text"
              className="ma-input"
              placeholder="সংক্ষিপ্ত তথ্য (ঐচ্ছিক)"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="ma-btn-primary"
            disabled={saving}
          >
            {saving ? "সংরক্ষণ হচ্ছে..." : "+ জরুরি নম্বর যোগ ও সংরক্ষণ করুন"}
          </button>
        </form>
      </section>

      <section className="ma-card" aria-label="সংরক্ষিত জরুরি নম্বর তালিকা">
        <div className="ma-cat-header-row">
          <span className="ma-label ma-cat-header-label">সংরক্ষিত নম্বরসমূহ</span>
          {dirty && (
            <button
              type="button"
              className="ma-cat-reset-btn"
              onClick={() => void handleSaveChanges()}
              disabled={saving}
            >
              পরিবর্তন সেভ করুন
            </button>
          )}
        </div>

        {emergencyList.length === 0 ? (
          <p className="ma-muted-note">
            এখনো কোনো জরুরি নম্বর যোগ করা হয়নি। ওপরের ফর্ম থেকে নম্বর যোগ করুন।
          </p>
        ) : (
          <div className="ma-cat-list">
            {emergencyList.map((em, idx) => (
              <div key={em.id} className="ma-em-item-card">
                <div className="ma-cat-item">
                  <div className="ma-cat-order-btns">
                    <button
                      type="button"
                      className="ma-cat-icon-btn"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0 || saving}
                      aria-label="উপরে তুলুন"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="ma-cat-icon-btn"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === emergencyList.length - 1 || saving}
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
                    onChange={(e) => handleUpdate(idx, { name: e.target.value })}
                  />
                  <button
                    type="button"
                    className="ma-cat-del-btn"
                    onClick={() => void handleDelete(idx)}
                    disabled={saving}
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
                    onChange={(e) => handleUpdate(idx, { phone: e.target.value })}
                  />
                  <input
                    type="text"
                    className="ma-input ma-cat-edit-input"
                    value={em.category}
                    placeholder="ধরন/এলাকা"
                    onChange={(e) => handleUpdate(idx, { category: e.target.value })}
                  />
                </div>

                <input
                  type="text"
                  className="ma-input ma-cat-edit-input"
                  value={em.note}
                  placeholder="সংক্ষিপ্ত তথ্য (ঐচ্ছিক)"
                  onChange={(e) => handleUpdate(idx, { note: e.target.value })}
                />
              </div>
            ))}
          </div>
        )}

        {emergencyList.length > 0 && (
          <button
            type="button"
            className={`ma-em-save-btn ${dirty ? "ma-btn-primary" : "ma-btn-secondary"}`}
            onClick={() => void handleSaveChanges()}
            disabled={saving}
          >
            {saving ? "সংরক্ষণ হচ্ছে..." : "সব পরিবর্তন সংরক্ষণ করুন"}
          </button>
        )}
      </section>

      {showSql && (
        <section className="ma-card ma-sql-card">
          <div className="ma-sec-subhead">ডাটাবেস আপডেট প্রয়োজন</div>
          <p className="ma-muted-note">
            Supabase SQL Editor-এ নিচের কমান্ডটি একবার চালালে জরুরি সেবা নম্বর স্থায়ীভাবে সংরক্ষণ হবে:
          </p>
          <pre className="ma-sql-pre">{EMERGENCY_SQL_SNIPPET}</pre>
          <button
            type="button"
            className="ma-btn-secondary ma-sql-copy-btn"
            onClick={() =>
              void copyTextToClipboard(EMERGENCY_SQL_SNIPPET).then((ok) =>
                onToast(ok ? "SQL কপি হয়েছে" : "SQL কপি করা যায়নি")
              )
            }
          >
            SQL কপি করুন
          </button>
        </section>
      )}
    </div>
  );
};
