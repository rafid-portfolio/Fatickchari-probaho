import React, { useEffect, useRef, useState } from "react";
import { AdminArticle, supabase } from "../../lib/supabaseClient";
import { CameraIcon, CloseIcon } from "./AdminIcons";
import { ADMIN_CATEGORIES, uploadImageToMediaBucket } from "./helpers";

interface StoryEditorSheetProps {
  article: AdminArticle | null;
  categories?: string[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void> | void;
  onToast: (message: string) => void;
}

export const StoryEditorSheet: React.FC<StoryEditorSheetProps> = ({
  article,
  categories,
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

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!deleteArmed) return;
    const timer = window.setTimeout(() => setDeleteArmed(false), 5000);
    return () => window.clearTimeout(timer);
  }, [deleteArmed]);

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
      if (article) {
        const { error } = await supabase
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
          .eq("id", article.id);

        if (error) throw new Error(error.message);
        await onSaved(
          targetStatus === "published"
            ? article.status === "published"
              ? "খবর আপডেট হয়েছে"
              : "খবর প্রকাশিত হয়েছে"
            : "খসড়া হিসেবে সংরক্ষিত হয়েছে"
        );
      } else {
        const { error } = await supabase.from("articles").insert({
          title: cleanTitle,
          body: cleanBody,
          category,
          image_url: imageUrl,
          status: targetStatus,
          published_at: targetStatus === "published" ? nowIso : null,
        });

        if (error) throw new Error(error.message);
        await onSaved(
          targetStatus === "published" ? "খবর প্রকাশিত হয়েছে" : "খসড়া সংরক্ষিত হয়েছে"
        );
      }
      onClose();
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
      const { error } = await supabase.from("articles").delete().eq("id", article.id);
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

      <div className="ma-sheet-body">
        <div className="ma-sheet-container">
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
              ? "আপডেট করুন"
              : "প্রকাশ করুন"}
          </button>
        </div>
      </footer>
    </div>
  );
};
