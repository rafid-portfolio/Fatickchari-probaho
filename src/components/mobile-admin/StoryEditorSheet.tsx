import React, { useEffect, useRef, useState } from "react";
import { AdminArticle, supabase } from "../../lib/supabaseClient";
import {
  CameraIcon,
  CheckIcon,
  CloseIcon,
  CopyLinkIcon,
  ExternalLinkIcon,
  ShareIcon,
} from "./AdminIcons";
import {
  ADMIN_CATEGORIES,
  buildArticlePermalink,
  copyTextToClipboard,
  shareArticleWithOneClick,
  toBanglaDigits,
  uploadImageToMediaBucket,
} from "./helpers";
import {
  detectCategoryFromText,
  isFacebookUrl,
  isSingleHttpUrl,
  parsePastedNewsText,
} from "../../lib/newsImportParser";

interface StoryEditorSheetProps {
  article: AdminArticle | null;
  categories?: string[];
  siteUrl?: string | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onToast: (message: string) => void;
}

export const StoryEditorSheet: React.FC<StoryEditorSheetProps> = ({
  article,
  categories,
  siteUrl,
  onClose,
  onSaved,
  onToast,
}) => {
  const baseCategories = categories && categories.length > 0 ? categories : [...ADMIN_CATEGORIES];
  const categoryOptions =
    article?.category && !baseCategories.includes(article.category)
      ? [article.category, ...baseCategories]
      : baseCategories;

  const [title, setTitle] = useState(article?.title || "");
  const [category, setCategory] = useState(article?.category || categoryOptions[0]);
  const [body, setBody] = useState(article?.body || "");
  const [imageUrl, setImageUrl] = useState<string | null>(article?.image_url || null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [publishedStory, setPublishedStory] = useState<AdminArticle | null>(null);
  const [publishedFeedbackMsg, setPublishedFeedbackMsg] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);

  const [smartInput, setSmartInput] = useState("");
  const [importingNews, setImportingNews] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!deleteArmed) return;
    const timer = window.setTimeout(() => setDeleteArmed(false), 5000);
    return () => window.clearTimeout(timer);
  }, [deleteArmed]);

  const handleSmartImport = async (overrideInput?: string) => {
    const raw = (overrideInput ?? smartInput).trim();
    if (!raw) {
      onToast("লিংক বা Facebook পোস্টের লেখা পেস্ট করুন");
      return;
    }

    setImportFeedback(null);

    if (!isSingleHttpUrl(raw)) {
      const parsed = parsePastedNewsText(raw, categoryOptions);
      if (parsed.title) setTitle(parsed.title);
      if (parsed.body) setBody(parsed.body);
      if (parsed.categoryHint) setCategory(parsed.categoryHint);

      // If pasted text also includes a non-Facebook news link, try fetching cover photo silently
      if (parsed.firstUrl && !isFacebookUrl(parsed.firstUrl) && !imageUrl) {
        try {
          const resp = await fetch("/api/import-news", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: parsed.firstUrl }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { ok?: boolean; image_url?: string | null };
            if (data.ok && data.image_url) {
              setImageUrl(data.image_url);
            }
          }
        } catch {
          // Ignore silent image enrichment failure
        }
      }

      setImportFeedback({
        ok: true,
        text: "পোস্টের লেখা থেকে শিরোনাম ও খবর বসানো হয়েছে। নিচে দেখে ছবি যোগ করে প্রকাশ করুন।",
      });
      onToast("শিরোনাম ও খবর অটো বসানো হয়েছে");
      return;
    }

    setImportingNews(true);
    try {
      const resp = await fetch("/api/import-news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: raw }),
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        title?: string;
        body?: string;
        image_url?: string | null;
        error?: string;
      };

      if (!resp.ok || !data.ok) {
        const msg =
          data.error ||
          "এই লিংক থেকে অটো খবর আনা যায়নি। পোস্টের লেখাটি কপি করে এখানে পেস্ট করুন।";
        setImportFeedback({ ok: false, text: msg });
        onToast("লিংক থেকে তথ্য পাওয়া যায়নি");
        return;
      }

      if (data.title) setTitle(data.title);
      if (data.body) setBody(data.body);
      if (data.image_url) setImageUrl(data.image_url);
      const catHint = detectCategoryFromText(
        `${data.title || ""}\n${data.body || ""}`,
        categoryOptions
      );
      if (catHint) setCategory(catHint);

      setImportFeedback({
        ok: true,
        text: "লিংক থেকে শিরোনাম, খবর ও ছবি অটো বসানো হয়েছে! প্রয়োজন হলে সামান্য সম্পাদনা করে প্রকাশ করুন।",
      });
      onToast("লিংক থেকে খবর অটো বসানো হয়েছে");
    } catch {
      setImportFeedback({
        ok: false,
        text: "লিংকটি লোড করা যায়নি। পোস্টের লেখাটি কপি করে এই বক্সে পেস্ট করুন।",
      });
      onToast("লিংক লোড ব্যর্থ হয়েছে");
    } finally {
      setImportingNews(false);
    }
  };

  const handleClipboardImagePaste = async (e: React.ClipboardEvent) => {
    if (!supabase || uploadingPhoto) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (!file) continue;
        e.preventDefault();
        setUploadingPhoto(true);
        try {
          const uploadedUrl = await uploadImageToMediaBucket(supabase, file, "articles");
          setImageUrl(uploadedUrl);
          onToast("ক্লিপবোর্ড থেকে ছবি আপলোড হয়েছে");
        } catch (err) {
          onToast(err instanceof Error ? err.message : "ছবি আপলোড ব্যর্থ হয়েছে");
        } finally {
          setUploadingPhoto(false);
        }
        return;
      }
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !supabase) return;

    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadImageToMediaBucket(supabase, file, "articles");
      setImageUrl(uploadedUrl);
      onToast("ছবি আপলোড সম্পন্ন হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "ছবি আপলোড ব্যর্থ হয়েছে");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCopyPermalink = async (targetArticle: { id: string | number; title: string }) => {
    const permalink = buildArticlePermalink(targetArticle.id, siteUrl);
    const ok = await copyTextToClipboard(permalink);
    if (ok) {
      setLinkCopied(true);
      onToast("সংবাদের লিংক কপি হয়েছে");
      window.setTimeout(() => setLinkCopied(false), 2200);
    } else {
      onToast("লিংক কপি করা যায়নি");
    }
  };

  const handleNativeShare = async (targetArticle: { id: string | number; title: string }) => {
    const res = await shareArticleWithOneClick(targetArticle, siteUrl);
    if (res === "copied") {
      setLinkCopied(true);
      onToast("লিংক কপি হয়েছে");
      window.setTimeout(() => setLinkCopied(false), 2200);
    } else if (res === "shared") {
      onToast("সংবাদ শেয়ার হয়েছে");
    }
  };

  const handleSave = async (targetStatus: "draft" | "published") => {
    if (!supabase) return;
    const cleanTitle = title.trim();
    const cleanBody = body.trim();

    if (!cleanTitle || !cleanBody) {
      onToast("শিরোনাম ও খবরের বিস্তারিত লিখুন");
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      let savedRecord: AdminArticle | null = null;
      let successMsg = "";

      if (article) {
        const rawId = String(article.id).trim();
        const dbId: string | number =
          /^\d+$/.test(rawId) && Number.isSafeInteger(Number(rawId))
            ? Number(rawId)
            : rawId;
        const { data, error } = await supabase
          .from("articles")
          .update({
            title: cleanTitle,
            body: cleanBody,
            category,
            image_url: imageUrl,
            status: targetStatus,
            published_at:
              targetStatus === "published" ? article.published_at || nowIso : article.published_at,
          })
          .eq("id", dbId)
          .select("*")
          .single();

        if (error) throw new Error(error.message);
        const rawSaved = (data as AdminArticle) || {
          ...article,
          title: cleanTitle,
          body: cleanBody,
          category,
          image_url: imageUrl,
          status: targetStatus,
        };
        savedRecord = { ...rawSaved, id: String(rawSaved.id) };
        successMsg =
          targetStatus === "published"
            ? article.status === "published"
              ? "খবর আপডেট হয়েছে"
              : "খবর প্রকাশিত হয়েছে"
            : "খসড়া হিসেবে সংরক্ষিত হয়েছে";
      } else {
        const { data, error } = await supabase
          .from("articles")
          .insert({
            title: cleanTitle,
            body: cleanBody,
            category,
            image_url: imageUrl,
            status: targetStatus,
            published_at: targetStatus === "published" ? nowIso : null,
          })
          .select("*")
          .single();

        if (error) throw new Error(error.message);
        const rawSaved = data as AdminArticle;
        savedRecord = { ...rawSaved, id: String(rawSaved.id) };
        successMsg =
          targetStatus === "published" ? "খবর প্রকাশিত হয়েছে" : "খসড়া সংরক্ষিত হয়েছে";
      }

      await onSaved(successMsg);

      if (targetStatus === "published" && savedRecord) {
        setPublishedFeedbackMsg(successMsg);
        setPublishedStory(savedRecord);
        setLinkCopied(false);
      } else {
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "সংরক্ষণ ব্যর্থ হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTap = async () => {
    if (!article || !supabase) return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleting(true);
    try {
      const rawId = String(article.id).trim();
      const dbId: string | number =
        /^\d+$/.test(rawId) && Number.isSafeInteger(Number(rawId))
          ? Number(rawId)
          : rawId;
      const { error } = await supabase.from("articles").delete().eq("id", dbId);
      if (error) throw new Error(error.message);
      await onSaved("খবরটি মুছে ফেলা হয়েছে");
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "খবর মুছে ফেলা যায়নি");
      setDeleteArmed(false);
    } finally {
      setDeleting(false);
    }
  };

  const isEditingPublished = article?.status === "published";

  const renderQuickShareBlock = (target: AdminArticle) => {
    const permalink = buildArticlePermalink(target.id, siteUrl);
    const encodedUrl = encodeURIComponent(permalink);
    const encodedTitle = encodeURIComponent(target.title);
    const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

    return (
      <div className="ma-share-panel">
        <div className="ma-share-url-box">{permalink}</div>

        <button
          type="button"
          className={`ma-btn-primary ${linkCopied ? "ma-btn-success" : ""}`}
          onClick={() => handleCopyPermalink(target)}
        >
          {linkCopied ? <CheckIcon /> : <CopyLinkIcon />}
          <span>{linkCopied ? "লিংক কপি হয়েছে ✓" : "১-ক্লিক লিংক কপি করুন"}</span>
        </button>

        <div className="ma-share-social-grid">
          <a
            href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ma-share-brand-btn ma-share-brand-wa"
          >
            WhatsApp শেয়ার
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
            target="_blank"
            rel="noopener noreferrer"
            className="ma-share-brand-btn ma-share-brand-fb"
          >
            Facebook শেয়ার
          </a>
        </div>

        <div className="ma-share-social-grid">
          {canNativeShare && (
            <button
              type="button"
              className="ma-btn-secondary"
              onClick={() => handleNativeShare(target)}
            >
              <ShareIcon />
              <span>অন্যান্য অ্যাপ</span>
            </button>
          )}
          <a
            href={permalink}
            target="_blank"
            rel="noopener noreferrer"
            className="ma-btn-secondary"
          >
            <ExternalLinkIcon />
            <span>ওয়েবসাইটে দেখুন</span>
          </a>
        </div>
      </div>
    );
  };

  if (publishedStory) {
    return (
      <div className="mobile-admin-sheet" role="dialog" aria-modal="true" aria-label="খবর শেয়ার করুন">
        <header className="ma-sheet-header">
          <div className="ma-sheet-header-inner">
            <button
              type="button"
              className="ma-icon-btn-light"
              onClick={onClose}
              aria-label="বন্ধ করুন"
            >
              <CloseIcon />
            </button>
            <h2 className="ma-sheet-title">খবর শেয়ার করুন</h2>
            <div className="ma-icon-btn-light" aria-hidden="true" />
          </div>
        </header>

        <div className="ma-sheet-body">
          <div className="ma-sheet-container">
            <div className="ma-card ma-publish-success-card">
              <div className="ma-publish-badge-row">
                <span className="ma-badge ma-badge-published">{publishedFeedbackMsg}</span>
                <span className="ma-muted-count">{publishedStory.category}</span>
              </div>
              <h3 className="ma-publish-headline">{publishedStory.title}</h3>
              <p className="ma-muted-note">
                এখন নিচের যেকোনো বাটনে ১-ক্লিক করে সরাসরি সংবাদের পার্মালিংক কপি বা শেয়ার করুন।
              </p>

              {renderQuickShareBlock(publishedStory)}
            </div>
          </div>
        </div>

        <footer className="ma-sheet-footer">
          <div className="ma-sheet-footer-inner ma-sheet-footer-single">
            <button type="button" className="ma-btn-primary" onClick={onClose}>
              সম্পন্ন · তালিকায় ফিরে যান
            </button>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="mobile-admin-sheet" role="dialog" aria-modal="true" aria-label="খবর সম্পাদক">
      <header className="ma-sheet-header">
        <div className="ma-sheet-header-inner">
          <button
            type="button"
            className="ma-icon-btn-light"
            onClick={onClose}
            aria-label="বন্ধ করুন"
          >
            <CloseIcon />
          </button>
          <h2 className="ma-sheet-title">{article ? "খবর সম্পাদনা" : "নতুন খবর"}</h2>
          <div className="ma-icon-btn-light" aria-hidden="true" />
        </div>
      </header>

      <div className="ma-sheet-body" onPaste={handleClipboardImagePaste}>
        <div className="ma-sheet-container">
          {!article && (
            <div className="ma-card ma-import-card">
              <label htmlFor="story-smart-import" className="ma-label">
                লিংক বা Facebook পোস্ট থেকে অটো খবর বসান
              </label>
              <textarea
                id="story-smart-import"
                rows={3}
                className="ma-textarea ma-import-textarea"
                placeholder="যেকোনো নিউজের লিংক অথবা Facebook থেকে কপি করা পোস্টের লেখা এখানে পেস্ট করুন..."
                value={smartInput}
                onChange={(e) => setSmartInput(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData("text");
                  if (pasted && pasted.trim()) {
                    window.setTimeout(() => {
                      void handleSmartImport(pasted);
                    }, 30);
                  }
                }}
              />
              <div className="ma-import-actions">
                <button
                  type="button"
                  className="ma-btn-primary ma-import-btn"
                  onClick={() => void handleSmartImport()}
                  disabled={importingNews}
                >
                  {importingNews ? "খবর আনা হচ্ছে..." : "অটো বসাও"}
                </button>
              </div>
              {importFeedback && (
                <div
                  className={`ma-import-feedback ${
                    importFeedback.ok ? "ma-import-feedback--ok" : ""
                  }`}
                >
                  {importFeedback.text}
                </div>
              )}
            </div>
          )}

          {article && isEditingPublished && (
            <div className="ma-card">
              <div className="ma-ga-header">
                <span className="ma-label ma-cat-header-label">প্রকাশিত লিংক ও শেয়ার</span>
                <span className="ma-muted-count">
                  {toBanglaDigits(Number(article.views || 0))} ভিউ ·{" "}
                  {toBanglaDigits(Number(article.readers || 0))} পাঠক
                </span>
              </div>
              {renderQuickShareBlock(article)}
            </div>
          )}

          <div className="ma-card">
            <input
              ref={fileInputRef}
              id="story-photo-input"
              type="file"
              accept="image/*"
              className="ma-photo-input-hidden"
              onChange={handlePhotoChange}
              disabled={uploadingPhoto}
            />

            {imageUrl ? (
              <div className="ma-photo-preview-box">
                <img src={imageUrl} alt="খবরের ছবি" className="ma-photo-preview-img" />
                <div className="ma-photo-preview-actions">
                  <button
                    type="button"
                    className="ma-photo-action-btn"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingPhoto}
                  >
                    {uploadingPhoto ? "ছবি আপলোড হচ্ছে..." : "ছবি পরিবর্তন করুন"}
                  </button>
                  <button
                    type="button"
                    className="ma-photo-action-btn ma-photo-remove-btn"
                    onClick={() => setImageUrl(null)}
                    disabled={uploadingPhoto}
                  >
                    ছবি সরান
                  </button>
                </div>
              </div>
            ) : (
              <label htmlFor="story-photo-input" className="ma-photo-picker">
                <CameraIcon />
                <span>
                  {uploadingPhoto
                    ? "ছবি ছোট করে আপলোড হচ্ছে..."
                    : "ছবি যোগ করুন (ক্যামেরা বা গ্যালারি)"}
                </span>
              </label>
            )}
          </div>

          <div className="ma-card">
            <label htmlFor="story-title" className="ma-label">
              শিরোনাম
            </label>
            <textarea
              id="story-title"
              className="ma-textarea ma-editor-title-input"
              placeholder="খবরের শিরোনাম লিখুন..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="ma-card">
            <span className="ma-label">বিভাগ নির্বাচন করুন</span>
            <div className="ma-chips-row">
              {categoryOptions.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`ma-chip ${category === cat ? "ma-chip-active" : ""}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="ma-card">
            <label htmlFor="story-body" className="ma-label">
              বিস্তারিত খবর
            </label>
            <textarea
              id="story-body"
              className="ma-textarea ma-editor-body-input"
              placeholder="খবরের বিস্তারিত বিবরণ লিখুন..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>

          {article && (
            <button
              type="button"
              className={`ma-btn-danger-outline ${deleteArmed ? "ma-btn-danger-armed" : ""}`}
              onClick={handleDeleteTap}
              disabled={deleting}
            >
              {deleting
                ? "মুছে ফেলা হচ্ছে..."
                : deleteArmed
                ? "আবার চাপুন, খবরটি মুছে যাবে"
                : "খবরটি মুছুন"}
            </button>
          )}
        </div>
      </div>

      <footer className="ma-sheet-footer">
        <div className="ma-sheet-footer-inner">
          <button
            type="button"
            className="ma-btn-secondary"
            onClick={() => handleSave("draft")}
            disabled={saving || uploadingPhoto}
          >
            খসড়া রাখুন
          </button>
          <button
            type="button"
            className="ma-btn-primary"
            onClick={() => handleSave("published")}
            disabled={saving || uploadingPhoto}
          >
            {saving
              ? "সংরক্ষণ হচ্ছে..."
              : isEditingPublished
              ? "আপডেট ও শেয়ার"
              : "প্রকাশ করুন"}
          </button>
        </div>
      </footer>
    </div>
  );
};
