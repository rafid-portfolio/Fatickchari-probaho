import React, { useState } from "react";
import { isSupabaseConfigured, supabase } from "../../lib/supabaseClient";

interface AdminLoginScreenProps {
  onSuccess: () => void;
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({ onSuccess }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg("সুপাবেজ সংযোগ যুক্ত নেই। .env ফাইলে VITE_SUPABASE_URL ও VITE_SUPABASE_ANON_KEY যোগ করুন।");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
        return;
      }
      onSuccess();
    } catch {
      setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mobile-admin-root ma-login-page">
      <div className="ma-login-top-band">
        <h1 className="ma-login-top-title">দৈনিক ফটিকছড়ি প্রবাহ</h1>
        <p className="ma-login-top-sub">সম্পাদকীয় অ্যাডমিন প্যানেল</p>
      </div>

      <div className="ma-login-card-wrap">
        <div className="ma-card ma-login-card">
          <div className="ma-login-brand">
            <img
              src="/assets/aistudio/probaho_2effb39a.png"
              alt="দৈনিক ফটিকছড়ি প্রবাহ"
              className="ma-login-logo-img"
            />
            <div className="ma-login-brand-name">ফটিকছড়ি প্রবাহ অ্যাডমিন</div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="ma-field">
              <label htmlFor="admin-email" className="ma-label">
                ইমেইল
              </label>
              <input
                id="admin-email"
                type="email"
                autoComplete="email"
                className="ma-input"
                placeholder="editor@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="ma-field">
              <label htmlFor="admin-password" className="ma-label">
                পাসওয়ার্ড
              </label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                className="ma-input"
                placeholder="পাসওয়ার্ড লিখুন"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {errorMsg && <div className="ma-error-box">{errorMsg}</div>}

            <button
              type="submit"
              className="ma-btn-primary"
              disabled={submitting}
            >
              {submitting ? "যাচাই করা হচ্ছে..." : "লগইন করুন"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
