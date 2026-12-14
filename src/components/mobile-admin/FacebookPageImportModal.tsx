import React, { useMemo, useState } from "react";
import { AdminArticle, supabase } from "../../lib/supabaseClient";
import {
  BulkPageParsedPost,
  parseBulkFacebookFeedText,
} from "../../lib/newsImportParser";
import { CloseIcon, ExternalLinkIcon } from "./AdminIcons";
import {
  ADMIN_CATEGORIES,
  saveArticleTagsToSettings,
  toBanglaDigits,
  uploadImageToMediaBucket,
} from "./helpers";

export const DEFAULT_USER_FB_PAGE_URL =
  "https://www.facebook.com/p/%E0%A6%A6%E0%A7%88%E0%A6%A8%E0%A6%BF%E0%A6%95-%E0%A6%AB%E0%A6%9F%E0%A6%BF%E0%A6%95%E0%A6%9B%E0%A7%9C%E0%A6%BF-%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A6%AC%E0%A6%BE%E0%A6%B9-100053302069608/";

const LS_FB_PAGE_URL_KEY = "fp_admin_fb_page_url_v1";
const LS_FB_PAGE_SECRET_KEY = "fp_admin_fb_page_credential_v1";

interface DraftReviewPost extends BulkPageParsedPost {
  selected: boolean;
  alreadyPublished: boolean;
  category: string;
}

interface FacebookPageImportModalProps {
  existingArticles: AdminArticle[];
  categories?: string[];
  defaultFacebookUrl?: string | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onToast: (message: string) => void;
}

export const FacebookPageImportModal: React.FC<FacebookPageImportModalProps> = ({
  existingArticles,
  categories,
  defaultFacebookUrl,
  onClose,
  onSaved,
  onToast,
}) => {
  const categoryOptions = useMemo(
    () => (categories && categories.length > 0 ? categories : [...ADMIN_CATEGORIES]),
    [categories]
  );

  const [mode, setMode] = useState<"sync" | "bulk">("sync");
  const [pageUrl, setPageUrl] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(LS_FB_PAGE_URL_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // Ignore
    }
    const propUrl = String(defaultFacebookUrl || "").trim();
    return propUrl || DEFAULT_USER_FB_PAGE_URL;
  });

  const [credential, setCredential] = useState<string>(() => {
    try {
      return window.localStorage.getItem(LS_FB_PAGE_SECRET_KEY) || "";
    } catch {
      return "";
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  const [bulkRawText, setBulkRawText] = useState("");
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [posts, setPosts] = useState<DraftReviewPost[]>([]);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);

  const existingTitleSet = useMemo(() => {
    const s = new Set<string>();
    for (const art of existingArticles) {
      s.add(String(art.title || "").replace(/\s+/g, " ").trim().toLowerCase());
    }
    return s;
  }, [existingArticles]);

  const toReviewPosts = (rawPosts: BulkPageParsedPost[]): DraftReviewPost[] => {
    return rawPosts.map((p) => {
      const normTitle = p.title.replace(/\s+/g, " ").trim().toLowerCase();
      const dup = existingTitleSet.has(normTitle);
      const validCat =
        p.categoryHint && categoryOptions.includes(p.categoryHint)
          ? p.categoryHint
          : categoryOptions[0];
      return {
        ...p,
        selected: !dup,
        alreadyPublished: dup,
        category: validCat,
      };
    });
  };

  const handleFetchFromApiOrRss = async () => {
    const targetUrl = pageUrl.trim() || DEFAULT_USER_FB_PAGE_URL;
    const cred = credential.trim();

    try {
      window.localStorage.setItem(LS_FB_PAGE_URL_KEY, targetUrl);
      if (cred) {
        window.localStorage.setItem(LS_FB_PAGE_SECRET_KEY, cred);
      } else {
        window.localStorage.removeItem(LS_FB_PAGE_SECRET_KEY);
      }
    } catch {
      // Ignore storage error
    }

    setLoadingPosts(true);
    setFeedback(null);

    try {
      const sess = supabase ? (await supabase.auth.getSession()).data.session : null;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sess?.access_token) {
        headers.Authorization = `Bearer ${sess.access_token}`;
      }

      const isFeedUrl =
        /^https?:\/\//i.test(cred) && !/facebook\.com|fb\.com|fb\.watch/i.test(cred);

      const resp = await fetch("/api/import-fb-page", {
        method: "POST",
        headers,
        body: JSON.stringify({
          pageUrl: targetUrl,
          pageToken: isFeedUrl ? "" : cred,
          feedUrl: isFeedUrl ? cred : "",
          limit: 20,
        }),
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        requiresSetup?: boolean;
        posts?: BulkPageParsedPost[];
        error?: string;
      };

      if (!resp.ok || !data.ok) {
        setFeedback({
          ok: false,
          text:
            data.error ||
            "পেজ থেকে পোস্ট আনা যায়নি। নিচের 'টোকেন ছাড়া বাল্ক পেস্ট' ট্যাব দিয়েও সব পোস্ট ১ ক্লিকে আনতে পারেন।",
        });
        if (data.requiresSetup && !cred) {
          setShowGuide(true);
        }
        return;
      }

      const list = Array.isArray(data.posts) ? data.posts : [];
      if (list.length === 0) {
        setFeedback({
          ok: false,
          text: "এই পেজে নতুন কোনো টেক্সট পোস্ট পাওয়া যায়নি।",
        });
        return;
      }

      const reviewed = toReviewPosts(list);
      setPosts(reviewed);
      const freshCount = reviewed.filter((x) => !x.alreadyPublished).length;
      setFeedback({
        ok: true,
        text: `পেজ থেকে মোট ${toBanglaDigits(reviewed.length)}টি খবর আনা হয়েছে (${toBanglaDigits(freshCount)}টি নতুন)! নিচে দেখে এক ক্লিকে প্রকাশ করুন।`,
      });
      onToast(`${toBanglaDigits(reviewed.length)}টি খবর পাওয়া গেছে`);
    } catch {
      setFeedback({
        ok: false,
        text: "সার্ভারের সাথে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।",
      });
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleParseBulkPaste = () => {
    const raw = bulkRawText.trim();
    if (!raw) {
      onToast("আপনার Facebook পেজ থেকে কপি করা লেখা এখানে পেস্ট করুন");
      return;
    }

    const parsed = parseBulkFacebookFeedText(raw, categoryOptions);
    if (parsed.length === 0) {
      setFeedback({
        ok: false,
        text: "পেস্ট করা লেখায় আলাদা খবরের পোস্ট পাওয়া যায়নি। আপনার Facebook পেজে গিয়ে পোস্টগুলো সিলেক্ট করে কপি করুন।",
      });
      return;
    }

    const reviewed = toReviewPosts(parsed);
    setPosts(reviewed);
    const freshCount = reviewed.filter((x) => !x.alreadyPublished).length;
    setFeedback({
      ok: true,
      text: `${toBanglaDigits(reviewed.length)}টি পোস্ট আলাদা করে সাজানো হয়েছে (${toBanglaDigits(freshCount)}টি নতুন)! চাইলে ছবি যোগ করে এক ক্লিকে প্রকাশ করুন।`,
    });
    onToast(`${toBanglaDigits(reviewed.length)}টি পোস্ট আলাদা করা হয়েছে`);
  };

  const handleCardPhotoUpload = async (postId: string, file?: File | null) => {
    if (!file || !supabase) return;
    setUploadingItemId(postId);
    try {
      const uploadedUrl = await uploadImageToMediaBucket(supabase, file, "articles");
      setPosts((prev) =>
        prev.map((p) => (p.externalId === postId ? { ...p, imageUrl: uploadedUrl } : p))
      );
      onToast("ছবি যুক্ত হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "ছবি আপলোড ব্যর্থ হয়েছে");
    } finally {
      setUploadingItemId(null);
    }
  };

  const selectedPosts = useMemo(() => posts.filter((p) => p.selected), [posts]);

  const mirrorRemoteImageToStorage = async (
    remoteUrl: string | null,
    accessToken?: string
  ): Promise<string | null> => {
    if (!remoteUrl || !supabase) return remoteUrl;
    if (remoteUrl.includes("/storage/v1/object/public/")) return remoteUrl;
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
      const resp = await fetch("/api/import-fb-page", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "mirror_image", imageUrl: remoteUrl }),
      });
      if (!resp.ok) return remoteUrl;
      const json = (await resp.json()) as { ok?: boolean; image_data_url?: string | null };
      if (!json?.image_data_url || !json.image_data_url.startsWith("data:image/")) {
        return remoteUrl;
      }
      const imgResp = await fetch(json.image_data_url);
      const blob = await imgResp.blob();
      if (!blob || blob.size === 0) return remoteUrl;
      const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
      const file = new File([blob], `fb-page-${Date.now()}.${ext}`, {
        type: blob.type || "image/jpeg",
      });
      return await uploadImageToMediaBucket(supabase, file, "articles");
    } catch {
      return remoteUrl;
    }
  };

  const handleBulkSave = async (targetStatus: "published" | "draft") => {
    if (!supabase || selectedPosts.length === 0) {
      onToast("কমপক্ষে একটি খবর নির্বাচন করুন");
      return;
    }

    setPublishing(true);
    let savedCount = 0;
    const nowIso = new Date().toISOString();
    const sessToken = (await supabase.auth.getSession()).data.session?.access_token;

    try {
      for (const item of selectedPosts) {
        const cleanTitle = item.title.trim();
        const cleanBody = item.body.trim();
        if (!cleanTitle || !cleanBody) continue;

        const storedImgUrl = await mirrorRemoteImageToStorage(item.imageUrl, sessToken);

        const payload = {
          title: cleanTitle,
          body: cleanBody,
          category: item.category || categoryOptions[0],
          image_url: storedImgUrl || null,
          status: targetStatus,
          published_at: targetStatus === "published" ? item.publishedAt || nowIso : null,
        };

        const { data: insertedRows, error: insertErr } = await supabase
          .from("articles")
          .insert({ ...payload, tags: item.tags || "" })
          .select("id");

        let createdId: string | null = null;
        if (insertErr) {
          const msg = insertErr.message.toLowerCase();
          if (msg.includes("tags") || msg.includes("column")) {
            const { data: fbRows, error: fbErr } = await supabase
              .from("articles")
              .insert(payload)
              .select("id");
            if (fbErr) continue;
            createdId = fbRows?.[0]?.id ? String(fbRows[0].id) : null;
          } else {
            continue;
          }
        } else {
          createdId = insertedRows?.[0]?.id ? String(insertedRows[0].id) : null;
        }

        if (createdId && item.tags.trim()) {
          await saveArticleTagsToSettings(supabase, createdId, item.tags.trim());
        }
        savedCount += 1;
      }

      if (savedCount === 0) {
        onToast("খবর সংরক্ষণ করা যায়নি");
        return;
      }

      const msg =
        targetStatus === "published"
          ? `${toBanglaDigits(savedCount)}টি খবর এক ক্লিকে প্রকাশিত হয়েছে!`
          : `${toBanglaDigits(savedCount)}টি খবর খসড়া হিসেবে সংরক্ষিত হয়েছে`;
      await onSaved(msg);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="ma-sheet-overlay" role="dialog" aria-modal="true" aria-label="Facebook পেজ ইমপোর্ট">
      <div className="ma-sheet">
        <header className="ma-sheet-header">
          <button
            type="button"
            className="ma-icon-btn-light"
            onClick={onClose}
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
          <h2 className="ma-sheet-title">Facebook পেজ থেকে সব খবর (১ ক্লিক)</h2>
          <div style={{ width: 38 }} aria-hidden="true" />
        </header>

        <div className="ma-sheet-body">
          <div className="ma-sheet-container">
            <div className="ma-chips-row">
              <button
                type="button"
                className={`ma-chip ${mode === "sync" ? "ma-chip-active" : ""}`}
                onClick={() => setMode("sync")}
              >
                অটো সিঙ্ক (API / RSS)
              </button>
              <button
                type="button"
                className={`ma-chip ${mode === "bulk" ? "ma-chip-active" : ""}`}
                onClick={() => setMode("bulk")}
              >
                টোকেন ছাড়া বাল্ক পেস্ট
              </button>
            </div>

            {mode === "sync" ? (
              <div className="ma-card ma-import-card">
                <div className="ma-field">
                  <label className="ma-label" htmlFor="fb-page-url-input">
                    আপনার Facebook পেজের লিংক বা Page ID
                  </label>
                  <input
                    id="fb-page-url-input"
                    type="text"
                    className="ma-input ma-mono-input"
                    value={pageUrl}
                    onChange={(e) => setPageUrl(e.target.value)}
                    placeholder={DEFAULT_USER_FB_PAGE_URL}
                  />
                </div>

                <div className="ma-field">
                  <label className="ma-label" htmlFor="fb-page-cred-input">
                    Facebook Page Access Token অথবা RSS ফিড লিংক
                  </label>
                  <input
                    id="fb-page-cred-input"
                    type="text"
                    className="ma-input ma-mono-input"
                    value={credential}
                    onChange={(e) => setCredential(e.target.value)}
                    placeholder="EAA... (Meta Token) অথবা https://rss.app/feeds/..."
                  />
                  <p className="ma-muted-note">
                    একবার দিয়ে দিলে আপনার ডিভাইসে নিরাপদভাবে সংরক্ষিত থাকবে — এরপর থেকে প্রতিদিন ১ ক্লিকেই পেজের সব নতুন পোস্ট চলে আসবে!
                  </p>
                </div>

                <button
                  type="button"
                  className="ma-btn-primary ma-import-btn"
                  onClick={handleFetchFromApiOrRss}
                  disabled={loadingPosts}
                >
                  {loadingPosts ? "পেজের সব খবর আনা হচ্ছে..." : "পেজের সব খবর আনুন (১ ক্লিক)"}
                </button>

                <div className="ma-manual-toggle-row">
                  <button
                    type="button"
                    className="ma-link-btn ma-manual-toggle-btn"
                    onClick={() => setShowGuide((v) => !v)}
                  >
                    {showGuide ? "গাইড লুকান ▲" : "টোকেন বা RSS কীভাবে পাবেন? (সহজ গাইড) ▼"}
                  </button>
                  <button
                    type="button"
                    className="ma-link-btn ma-manual-toggle-btn"
                    onClick={() => setMode("bulk")}
                  >
                    টোকেন ছাড়াই কপি-পেস্ট করুন ›
                  </button>
                </div>

                {showGuide && (
                  <div className="ma-mfa-box">
                    <div className="ma-sec-subhead">পদ্ধতি ১ (সবচেয়ে সহজ — Meta Graph Token):</div>
                    <p className="ma-muted-note" style={{ marginTop: 0 }}>
                      ১. <strong>developers.facebook.com/tools/explorer</strong>-এ যান।
                      <br />
                      ২. Permissions-এ <code>pages_read_engagement</code> ও <code>pages_show_list</code> যোগ করে Generate Access Token চাপুন।
                      <br />
                      ৩. প্রাপ্ত টোকেনটি উপরের বক্সে পেস্ট করে সেভ করলেই আপনার পেজ (<strong>100053302069608</strong>)-এর সব পোস্ট ও HD ছবি ১ ক্লিকে চলে আসবে!
                    </p>
                    <div className="ma-sec-subhead">পদ্ধতি ২ (কোনো Meta অ্যাপ ছাড়াই — RSS Feed):</div>
                    <p className="ma-muted-note" style={{ marginTop: 0 }}>
                      <strong>rss.app</strong> বা <strong>fetchrss.com</strong>-এ আপনার Facebook পেজের লিংক দিলে একটি RSS লিংক পাবেন। সেই লিংকটি উপরের বক্সে দিলেও ১ ক্লিকে সব খবর অটো আসবে।
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="ma-card ma-import-card">
                <div className="ma-sec-row" style={{ marginBottom: 8 }}>
                  <div className="ma-sec-subhead">একসাথে অনেক পোস্ট কপি করে পেস্ট করুন</div>
                  <a
                    href={pageUrl.trim() || DEFAULT_USER_FB_PAGE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ma-link-btn ma-manual-toggle-btn"
                  >
                    <span>পেজ খুলুন</span>
                    <ExternalLinkIcon />
                  </a>
                </div>
                <p className="ma-muted-note" style={{ marginTop: 0, marginBottom: 10 }}>
                  আপনার Facebook পেজটি খুলে একটু নিচে স্ক্রল করুন, তারপর পুরো পেজ সিলেক্ট করে (<strong>Ctrl+A → Ctrl+C</strong>) বা একাধিক পোস্ট কপি করে নিচে পেস্ট করুন। সিস্টেম অটো সব পোস্ট আলাদা করে শিরোনাম, খবর ও SEO ট্যাগ সাজিয়ে দেবে!
                </p>
                <textarea
                  className="ma-textarea ma-import-textarea"
                  style={{ minHeight: 130 }}
                  value={bulkRawText}
                  onChange={(e) => setBulkRawText(e.target.value)}
                  placeholder="এখানে আপনার Facebook পেজ থেকে কপি করা একসাথে একাধিক পোস্ট পেস্ট করুন..."
                />
                <button
                  type="button"
                  className="ma-btn-primary ma-import-btn"
                  onClick={handleParseBulkPaste}
                >
                  সব খবর আলাদা করে সাজান
                </button>
              </div>
            )}

            {feedback && (
              <div
                className={`ma-import-feedback ${feedback.ok ? "ma-import-feedback--ok" : ""}`}
                style={{ marginTop: 0 }}
              >
                {feedback.text}
              </div>
            )}

            {posts.length > 0 && (
              <div className="ma-stack">
                <div className="ma-section-header">
                  <h3 className="ma-section-title">
                    পাওয়া খবর ({toBanglaDigits(selectedPosts.length)} / {toBanglaDigits(posts.length)} নির্বাচিত)
                  </h3>
                  <button
                    type="button"
                    className="ma-link-btn"
                    onClick={() => {
                      const allSelected = posts.every((p) => p.selected);
                      setPosts((prev) => prev.map((p) => ({ ...p, selected: !allSelected })));
                    }}
                  >
                    {posts.every((p) => p.selected) ? "সব বাদ দিন" : "সব নির্বাচন করুন"}
                  </button>
                </div>

                {posts.map((item) => (
                  <div
                    key={item.externalId}
                    className="ma-card"
                    style={{
                      borderColor: item.selected ? "rgba(230, 0, 0, 0.35)" : "var(--ma-border)",
                      opacity: item.selected ? 1 : 0.72,
                    }}
                  >
                    <div className="ma-sec-row" style={{ marginBottom: 10 }}>
                      <label
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          fontWeight: 700,
                          fontSize: 14,
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setPosts((prev) =>
                              prev.map((p) =>
                                p.externalId === item.externalId ? { ...p, selected: checked } : p
                              )
                            );
                          }}
                          style={{ width: 18, height: 18, accentColor: "#e60000" }}
                        />
                        <span>প্রকাশের জন্য নির্বাচন করুন</span>
                      </label>
                      {item.alreadyPublished && (
                        <span className="ma-badge ma-badge-published">আগেই প্রকাশিত</span>
                      )}
                    </div>

                    <div className="ma-field">
                      <label className="ma-label">শিরোনাম</label>
                      <input
                        type="text"
                        className="ma-input"
                        value={item.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPosts((prev) =>
                            prev.map((p) =>
                              p.externalId === item.externalId ? { ...p, title: val } : p
                            )
                          );
                        }}
                      />
                    </div>

                    <div className="ma-field">
                      <label className="ma-label">বিভাগ</label>
                      <select
                        className="ma-input"
                        value={item.category}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPosts((prev) =>
                            prev.map((p) =>
                              p.externalId === item.externalId ? { ...p, category: val } : p
                            )
                          );
                        }}
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="ma-field">
                      <label className="ma-label">বিস্তারিত</label>
                      <textarea
                        className="ma-textarea"
                        style={{ minHeight: 96 }}
                        value={item.body}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPosts((prev) =>
                            prev.map((p) =>
                              p.externalId === item.externalId ? { ...p, body: val } : p
                            )
                          );
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        flexWrap: "wrap",
                      }}
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          style={{
                            width: 96,
                            height: 60,
                            objectFit: "cover",
                            borderRadius: 8,
                            border: "1px solid var(--ma-border)",
                          }}
                        />
                      ) : (
                        <span className="ma-muted-note" style={{ margin: 0 }}>
                          ছবি নেই (ঐচ্ছিক)
                        </span>
                      )}

                      <label className="ma-cat-reset-btn" style={{ cursor: "pointer" }}>
                        {uploadingItemId === item.externalId
                          ? "আপলোড হচ্ছে..."
                          : item.imageUrl
                          ? "ছবি বদলান"
                          : "ছবি যোগ করুন"}
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          disabled={uploadingItemId === item.externalId}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = "";
                            void handleCardPhotoUpload(item.externalId, f);
                          }}
                        />
                      </label>
                    </div>

                    {item.tags && (
                      <div className="ma-tags-preview" style={{ marginTop: 10 }}>
                        {item.tags
                          .split(/\s+/)
                          .filter(Boolean)
                          .map((t) => (
                            <span key={t} className="ma-tag-badge">
                              {t}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {posts.length > 0 && (
          <footer className="ma-sheet-footer">
            <div className="ma-sheet-footer-inner">
              <button
                type="button"
                className="ma-btn-secondary"
                disabled={publishing || selectedPosts.length === 0}
                onClick={() => void handleBulkSave("draft")}
              >
                {publishing ? "সেভ হচ্ছে..." : `খসড়া (${toBanglaDigits(selectedPosts.length)})`}
              </button>
              <button
                type="button"
                className="ma-btn-primary"
                disabled={publishing || selectedPosts.length === 0}
                onClick={() => void handleBulkSave("published")}
              >
                {publishing
                  ? "প্রকাশ হচ্ছে..."
                  : `এক ক্লিকে প্রকাশ করুন (${toBanglaDigits(selectedPosts.length)}টি)`}
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
