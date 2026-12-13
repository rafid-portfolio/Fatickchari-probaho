import React, { useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "../../lib/supabaseClient";
import { toBanglaDigits, verifyAdminAllowlistAccess } from "./helpers";

interface AdminLoginScreenProps {
  onSuccess: () => void;
  initialMfaRequired?: boolean;
  mfaUserEmail?: string;
}

const LOGIN_GUARD_STORAGE_KEY = "probaho_admin_login_guard_v1";
const MAX_ATTEMPTS_BEFORE_LOCK = 5;

interface LoginGuardState {
  fails: number;
  lockUntil: number;
}

function readLoginGuard(): LoginGuardState {
  try {
    const raw = window.localStorage.getItem(LOGIN_GUARD_STORAGE_KEY);
    if (!raw) return { fails: 0, lockUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<LoginGuardState>;
    return {
      fails: Number(parsed.fails || 0),
      lockUntil: Number(parsed.lockUntil || 0),
    };
  } catch {
    return { fails: 0, lockUntil: 0 };
  }
}

function writeLoginGuard(state: LoginGuardState): void {
  try {
    window.localStorage.setItem(LOGIN_GUARD_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export const AdminLoginScreen: React.FC<AdminLoginScreenProps> = ({
  onSuccess,
  initialMfaRequired = false,
  mfaUserEmail = "",
}) => {
  const [email, setEmail] = useState(mfaUserEmail);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mfaStep, setMfaStep] = useState(initialMfaRequired);
  const [totpCode, setTotpCode] = useState("");
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);

  const [guard, setGuard] = useState<LoginGuardState>(() =>
    typeof window !== "undefined" ? readLoginGuard() : { fails: 0, lockUntil: 0 }
  );
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    setMfaStep(initialMfaRequired);
  }, [initialMfaRequired]);

  useEffect(() => {
    if (mfaUserEmail) setEmail(mfaUserEmail);
  }, [mfaUserEmail]);

  const lockRemainingSec = Math.max(0, Math.ceil((guard.lockUntil - nowTs) / 1000));
  const isLockedOut = lockRemainingSec > 0;

  useEffect(() => {
    if (guard.lockUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      setNowTs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [guard.lockUntil]);

  useEffect(() => {
    if (!mfaStep || !supabase) return;
    let active = true;
    supabase.auth.mfa
      .listFactors()
      .then(({ data }) => {
        if (!active) return;
        const verifiedTotp = (data?.totp || []).find((f) => f.status === "verified");
        setMfaFactorId(verifiedTotp?.id || null);
      })
      .catch(() => {
        if (active) setMfaFactorId(null);
      });
    return () => {
      active = false;
    };
  }, [mfaStep]);

  const recordFailedAttempt = () => {
    const nextFails = guard.fails + 1;
    let nextLockUntil = guard.lockUntil;
    if (nextFails >= MAX_ATTEMPTS_BEFORE_LOCK) {
      const exponent = Math.min(nextFails - MAX_ATTEMPTS_BEFORE_LOCK, 4);
      const waitSec = 30 * Math.pow(2, exponent);
      nextLockUntil = Date.now() + waitSec * 1000;
    }
    const nextState: LoginGuardState = { fails: nextFails, lockUntil: nextLockUntil };
    setGuard(nextState);
    writeLoginGuard(nextState);
    setNowTs(Date.now());
  };

  const resetAttempts = () => {
    const clean: LoginGuardState = { fails: 0, lockUntil: 0 };
    setGuard(clean);
    writeLoginGuard(clean);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (isLockedOut) {
      setErrorMsg(
        `অতিরিক্ত ভুল চেষ্টার কারণে সাময়িক লক। ${toBanglaDigits(lockRemainingSec)} সেকেন্ড পর চেষ্টা করুন।`
      );
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg(
        "সুপাবেজ সংযোগ যুক্ত নেই। .env ফাইলে VITE_SUPABASE_URL ও VITE_SUPABASE_ANON_KEY যোগ করুন।"
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error || !data.session) {
        recordFailedAttempt();
        setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
        return;
      }

      const allowCheck = await verifyAdminAllowlistAccess(
        supabase,
        data.session.user?.email || trimmedEmail
      );
      if (!allowCheck.allowed) {
        await supabase.auth.signOut();
        recordFailedAttempt();
        setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
        return;
      }

      // Check if verified TOTP 2FA is active for this admin account
      const [factorsRes, aalRes] = await Promise.all([
        supabase.auth.mfa.listFactors(),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      const verifiedTotp = (factorsRes.data?.totp || []).find(
        (f) => f.status === "verified"
      );
      if (verifiedTotp && aalRes.data?.currentLevel !== "aal2") {
        resetAttempts();
        setMfaFactorId(verifiedTotp.id);
        setMfaStep(true);
        return;
      }

      resetAttempts();
      onSuccess();
    } catch {
      recordFailedAttempt();
      setErrorMsg("ইমেইল বা পাসওয়ার্ড ভুল");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!supabase) return;

    if (isLockedOut) {
      setErrorMsg(
        `অতিরিক্ত ভুল কোডের কারণে সাময়িক লক। ${toBanglaDigits(lockRemainingSec)} সেকেন্ড পর চেষ্টা করুন।`
      );
      return;
    }

    const code = totpCode.replace(/\s+/g, "").trim();
    if (!/^\d{6}$/.test(code)) {
      setErrorMsg("৬ ডিজিটের সঠিক অথেনটিকেটর কোড দিন।");
      return;
    }

    setSubmitting(true);
    try {
      let factorId = mfaFactorId;
      if (!factorId) {
        const { data } = await supabase.auth.mfa.listFactors();
        const f = (data?.totp || []).find((item) => item.status === "verified");
        factorId = f?.id || null;
      }
      if (!factorId) {
        setErrorMsg("অথেনটিকেটর ফ্যাক্টর পাওয়া যায়নি। আবার লগইন করুন।");
        return;
      }

      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId,
        code,
      });
      if (error) {
        recordFailedAttempt();
        setErrorMsg("কোডটি সঠিক নয় বা মেয়াদ শেষ হয়েছে। আবার চেষ্টা করুন।");
        return;
      }

      resetAttempts();
      onSuccess();
    } catch {
      recordFailedAttempt();
      setErrorMsg("2FA যাচাই করা যায়নি।");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelMfa = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setMfaStep(false);
    setTotpCode("");
    setPassword("");
    setErrorMsg(null);
  };

  return (
    <div className="mobile-admin-root ma-login-page">
      <div className="ma-login-top-band">
        <h1 className="ma-login-top-title">দৈনিক ফটিকছড়ি প্রবাহ</h1>
        <p className="ma-login-top-sub">
          {mfaStep ? "টু-ফ্যাক্টর নিরাপত্তা যাচাই (2FA)" : "সম্পাদকীয় অ্যাডমিন প্যানেল"}
        </p>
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

          {!mfaStep ? (
            <form onSubmit={handlePasswordSubmit}>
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

              {isLockedOut && (
                <div className="ma-error-box">
                  নিরাপত্তার জন্য {toBanglaDigits(lockRemainingSec)} সেকেন্ড অপেক্ষা করুন।
                </div>
              )}

              <button
                type="submit"
                className="ma-btn-primary"
                disabled={submitting || isLockedOut}
              >
                {submitting
                  ? "যাচাই করা হচ্ছে..."
                  : isLockedOut
                  ? `অপেক্ষা করুন (${toBanglaDigits(lockRemainingSec)}সে)`
                  : "লগইন করুন"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit}>
              <p className="ma-muted-note" style={{ marginBottom: 12 }}>
                আপনার Google Authenticator বা অথেনটিকেটর অ্যাপ থেকে ৬ ডিজিটের কোড লিখুন।
              </p>
              <div className="ma-field">
                <label htmlFor="admin-totp-code" className="ma-label">
                  ৬ ডিজিট 2FA কোড
                </label>
                <input
                  id="admin-totp-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="ma-input ma-mono-input"
                  placeholder="123456"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                />
              </div>

              {errorMsg && <div className="ma-error-box">{errorMsg}</div>}

              <button
                type="submit"
                className="ma-btn-primary"
                disabled={submitting || isLockedOut}
              >
                {submitting ? "যাচাই হচ্ছে..." : "2FA যাচাই ও প্রবেশ করুন"}
              </button>

              <button
                type="button"
                className="ma-btn-secondary"
                style={{ width: "100%", marginTop: 10 }}
                onClick={handleCancelMfa}
              >
                অন্য অ্যাকাউন্ট দিয়ে লগইন
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
