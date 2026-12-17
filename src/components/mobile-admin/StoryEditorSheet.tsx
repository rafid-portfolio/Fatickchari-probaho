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
  saveArticleTagsToSettings,
  saveArticleVideoToSettings,
  shareArticleWithOneClick,
  toBanglaDigits,
  uploadImageToMediaBucket,
} from "./helpers";
import {
  cleanImportedNewsContent,
  detectCategoryFromText,
  formatHashtagsString,
  isFacebookLoginBoilerplate,
  isFacebookUrl,
  isSingleHttpUrl,
  isSystemImportNotice,
  parseHashtagTokens,
  parsePastedNewsText,
  suggestSeoHashtags,
} from "../../lib/newsImportParser";
import { parseVideoEmbedInfo } from "../../lib/videoUtils";
import { PhotocardGeneratorModal } from "./PhotocardGeneratorModal";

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

  const draftStorageKey = `fp_admin_story_draft_v1_${article?.id ? String(article.id) : "new"}`;
  const readRecoveredDraft = (): {
    title?: string;
    category?: string;
    body?: string;
    tagsInput?: string;
    videoUrl?: string;
    imageUrl?: string | null;
    smartInput?: string;
  } | null => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) return null;
      return JSON.parse(raw) as {
        title?: string;
        category?: string;
        body?: string;
        tagsInput?: string;
        videoUrl?: string;
        imageUrl?: string | null;
        smartInput?: string;
      };
    } catch {
      return null;
    }
  };
  const recoveredDraftRef = useRef(readRecoveredDraft());
  const recovered = recoveredDraftRef.current;

  const [title, setTitle] = useState(() => recovered?.title ?? article?.title ?? "");
  const [category, setCategory] = useState(
    () => recovered?.category ?? article?.category ?? categoryOptions[0]
  );
  const [body, setBody] = useState(() => recovered?.body ?? article?.body ?? "");
  const [tagsInput, setTagsInput] = useState(
    () => recovered?.tagsInput ?? article?.tags ?? ""
  );
  const [videoUrl, setVideoUrl] = useState(
    () => recovered?.videoUrl ?? article?.video_url ?? ""
  );
  const [imageUrl, setImageUrl] = useState<string | null>(
    () => (recovered && "imageUrl" in recovered ? recovered.imageUrl ?? null : article?.image_url ?? null)
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [photocardOpen, setPhotocardOpen] = useState(false);

  const [publishedStory, setPublishedStory] = useState<AdminArticle | null>(null);
  const [publishedFeedbackMsg, setPublishedFeedbackMsg] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);

  const [smartInput, setSmartInput] = useState(() => recovered?.smartInput ?? "");
  const [importingNews, setImportingNews] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importedRemoteImgRef = useRef<string | null>(null);

  const clearRecoveredDraft = () => {
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {
      // Ignore storage error
    }
  };

  const handleCloseEditor = () => {
    clearRecoveredDraft();
    onClose();
  };

  useEffect(() => {
    if (publishedStory) {
      clearRecoveredDraft();
      return;
    }
    const hasDraftChanges = article
      ? title !== (article.title || "") ||
        body !== (article.body || "") ||
        tagsInput !== (article.tags || "") ||
        videoUrl !== (article.video_url || "") ||
        category !== (article.category || categoryOptions[0]) ||
        imageUrl !== (article.image_url || null)
      : Boolean(
          title.trim() ||
            body.trim() ||
            tagsInput.trim() ||
            videoUrl.trim() ||
            smartInput.trim() ||
            imageUrl
        );

    try {
      if (!hasDraftChanges) {
        window.localStorage.removeItem(draftStorageKey);
        return;
      }
      const safeImage =
        imageUrl && (!imageUrl.startsWith("data:image/") || imageUrl.length < 450_000)
          ? imageUrl
          : null;
      window.localStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          title,
          category,
          body,
          tagsInput,
          videoUrl,
          imageUrl: safeImage,
          smartInput,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    article,
    body,
    category,
    categoryOptions,
    draftStorageKey,
    imageUrl,
    publishedStory,
    smartInput,
    tagsInput,
    title,
    videoUrl,
  ]);

  const uploadDataUrlToStorage = async (dataUrl: string): Promise<string | null> => {
    if (!supabase || !dataUrl.startsWith("data:image/")) return null;
    try {
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      if (!blob || blob.size === 0) return null;
      const ext = blob.type.includes("png") ? "png" : blob.type.includes("webp") ? "webp" : "jpg";
      const file = new File([blob], `imported-${Date.now()}.${ext}`, {
        type: blob.type || "image/jpeg",
      });
      return await uploadImageToMediaBucket(supabase, file, "articles");
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (!deleteArmed) return;
    const timer = window.setTimeout(() => setDeleteArmed(false), 5000);
    return () => window.clearTimeout(timer);
  }, [deleteArmed]);

  const handleSmartImport = async (overrideInput?: string) => {
    const raw = (overrideInput ?? smartInput)
      .replace(/[\u200B-\u200F\uFEFF]/g, "")
      .trim();
    if (!raw) {
      onToast("লিংক বা Facebook পোস্টের লেখা পেস্ট করুন");
      return;
    }

    setImportFeedback(null);

    let importUrl: string | null = isSingleHttpUrl(raw) ? raw : null;

    if (!importUrl) {
      if (isSystemImportNotice(raw)) {
        setSmartInput("");
        setImportFeedback({
          ok: false,
          text: "এটি আমাদের সিস্টেমের সতর্কবার্তা — খবরের লেখা নয়! সরাসরি Facebook পোস্টটি খুলে মূল লেখা কপি করে এখানে পেস্ট করুন।",
        });
        onToast("মূল Facebook পোস্টের লেখা পেস্ট করুন");
        return;
      }

      if (isFacebookLoginBoilerplate(raw)) {
        setSmartInput("");
        setImportFeedback({
          ok: false,
          text: "এটি Facebook-এর লগ-ইন লেখা, খবরের পোস্ট নয়। Facebook পোস্টের মূল লেখা ও ক্যাপশন কপি করে এখানে পেস্ট করুন।",
        });
        onToast("সঠিক খবরের লেখা পেস্ট করুন");
        return;
      }

      const parsed = parsePastedNewsText(raw, categoryOptions);
      const nonUrlText = raw
        .replace(/https?:\/\/[^\s<>()]+/gi, "")
        .replace(/#[\p{L}\p{M}\p{N}_]{1,60}/gu, "")
        .trim();

      // If pasted content is primarily a link with a short share prefix/label (e.g., "দেখুন https://..."), run full URL import
      if (parsed.firstUrl && nonUrlText.length < 45) {
        importUrl = parsed.firstUrl;
      } else {
        if (parsed.title) setTitle(parsed.title);
        if (parsed.body) setBody(parsed.body);
        if (parsed.tags) setTagsInput(parsed.tags);
        if (parsed.categoryHint) setCategory(parsed.categoryHint);

        // If pasted text also includes a non-Facebook news link, try fetching cover photo silently
        if (parsed.firstUrl && !isFacebookUrl(parsed.firstUrl) && !imageUrl) {
          try {
            const sess = supabase ? (await supabase.auth.getSession()).data.session : null;
            const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
            if (sess?.access_token) {
              reqHeaders.Authorization = `Bearer ${sess.access_token}`;
            }
            const resp = await fetch("/api/import-news", {
              method: "POST",
              headers: reqHeaders,
              body: JSON.stringify({ url: parsed.firstUrl }),
            });
            if (resp.ok) {
              const data = (await resp.json()) as {
                ok?: boolean;
                image_url?: string | null;
                image_data_url?: string | null;
              };
              if (data.ok && (data.image_data_url || data.image_url)) {
                importedRemoteImgRef.current = data.image_url || null;
                if (data.image_data_url) {
                  setImageUrl(data.image_data_url);
                  void uploadDataUrlToStorage(data.image_data_url).then((storedUrl) => {
                    if (storedUrl) {
                      setImageUrl((curr) =>
                        curr && curr.startsWith("data:image/") ? storedUrl : curr
                      );
                    }
                  });
                } else if (data.image_url) {
                  setImageUrl(data.image_url);
                }
              }
            }
          } catch {
            // Ignore silent image enrichment failure
          }
        }

        setImportFeedback({
          ok: true,
          text: "পোস্টের লেখা গুছিয়ে শিরোনাম, বিস্তারিত খবর ও Google SEO হ্যাশট্যাগ অটো বসানো হয়েছে! ছবি যাচাই করে প্রকাশ করুন।",
        });
        onToast("শিরোনাম, খবর ও SEO হ্যাশট্যাগ অটো বসানো হয়েছে");
        return;
      }
    }

    setImportingNews(true);
    try {
      const sess = supabase ? (await supabase.auth.getSession()).data.session : null;
      const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (sess?.access_token) {
        reqHeaders.Authorization = `Bearer ${sess.access_token}`;
      }
      const resp = await fetch("/api/import-news", {
        method: "POST",
        headers: reqHeaders,
        body: JSON.stringify({ url: importUrl }),
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        blockedByFacebook?: boolean;
        title?: string;
        body?: string;
        tags?: string;
        body_truncated?: boolean;
        image_url?: string | null;
        image_data_url?: string | null;
        error?: string;
      };

      const rawCombined = `${data.title || ""}\n${data.body || ""}`.trim();
      const hasRealTitle = Boolean(data.title?.trim()) && !isFacebookLoginBoilerplate(data.title || "");
      const hasRealBody = Boolean(data.body?.trim()) && !isFacebookLoginBoilerplate(data.body || "");
      const gotBoilerplate = Boolean(rawCombined) && !hasRealTitle && !hasRealBody;

      if (!resp.ok || !data.ok || gotBoilerplate) {
        if (gotBoilerplate || data.blockedByFacebook || (resp.ok && !data.ok)) {
          setSmartInput("");
        }
        const msg = gotBoilerplate
          ? "Facebook এই লিংকে লগ-ইন পেজ দেখিয়েছে (নিরাপত্তা সীমা)। পোস্টের মূল লেখাটি কপি করে এই বক্সে পেস্ট করুন এবং ছবিটি কপি/গ্যালারি থেকে যোগ করুন — শিরোনাম, খবর ও হ্যাশট্যাগ অটো বসে যাবে!"
          : data.error ||
            "এই লিংক থেকে অটো খবর আনা যায়নি। পোস্টের লেখাটি কপি করে এখানে পেস্ট করুন।";
        setImportFeedback({ ok: false, text: msg });
        onToast("লিংক থেকে তথ্য পাওয়া যায়নি");
        return;
      }

      const cleaned = cleanImportedNewsContent({
        rawTitle: data.title || "",
        rawBody: data.body || "",
        allowedCategories: categoryOptions,
      });

      if (cleaned.title) setTitle(cleaned.title);
      if (cleaned.body) setBody(cleaned.body);

      const hasImportedImage = Boolean(data.image_data_url || data.image_url);
      importedRemoteImgRef.current = data.image_url || null;
      if (data.image_data_url) {
        setImageUrl(data.image_data_url);
        setUploadingPhoto(true);
        void uploadDataUrlToStorage(data.image_data_url)
          .then((storedUrl) => {
            if (storedUrl) {
              setImageUrl((curr) =>
                curr && curr.startsWith("data:image/") ? storedUrl : curr
              );
            }
          })
          .finally(() => setUploadingPhoto(false));
      } else if (data.image_url) {
        setImageUrl(data.image_url);
      }

      const finalSeoTags = suggestSeoHashtags({
        title: cleaned.title || data.title,
        body: cleaned.body || data.body,
        category: cleaned.categoryHint || category,
        existingTags: formatHashtagsString([
          ...parseHashtagTokens(data.tags),
          ...parseHashtagTokens(cleaned.tags),
        ]),
      });
      if (finalSeoTags) {
        setTagsInput(finalSeoTags);
      }

      const catHint =
        cleaned.categoryHint ||
        detectCategoryFromText(`${cleaned.title}\n${cleaned.body}\n${finalSeoTags}`, categoryOptions);
      if (catHint) setCategory(catHint);

      const bodyTruncated = Boolean(data.body_truncated);
      const isFbUrl = isFacebookUrl(importUrl);
      if (bodyTruncated) {
        setSmartInput("");
      }
      setImportFeedback({
        ok: !bodyTruncated && hasImportedImage,
        text: bodyTruncated
          ? isFbUrl
            ? hasImportedImage
              ? "শিরোনাম, ছবি ও হ্যাশট্যাগ বসেছে — তবে Facebook পুরো বিস্তারিত দেয়নি (অর্ধেক এসেছে)। Facebook পোস্টের পুরো লেখা কপি করে এখানে পেস্ট করুন!"
              : "শিরোনাম ও হ্যাশট্যাগ বসেছে — তবে Facebook পুরো বিস্তারিত ও ছবি দেয়নি। পোস্টের পুরো লেখা কপি করে এখানে পেস্ট করুন ও ছবি যোগ করুন।"
            : hasImportedImage
            ? "শিরোনাম, ছবি ও হ্যাশট্যাগ বসেছে — তবে এই লিংকটি পুরো বিস্তারিত দেয়নি (অর্ধেক এসেছে)। মূল লেখার পুরো অংশ কপি করে এখানে পেস্ট করুন!"
            : "শিরোনাম ও হ্যাশট্যাগ বসেছে — তবে এই লিংকটি পুরো বিস্তারিত ও ছবি দেয়নি। পুরো লেখা কপি করে পেস্ট করুন ও ছবি যোগ করুন।"
          : hasImportedImage
          ? "লিংক থেকে অপ্রয়োজনীয় লেখা বাদ দিয়ে সুন্দরভাবে শিরোনাম, খবর, ছবি ও হ্যাশট্যাগ বসানো হয়েছে!"
          : "শিরোনাম, খবর ও হ্যাশট্যাগ বসানো হয়েছে! এই লিংকে সরাসরি ছবি পাওয়া যায়নি—গ্যালারি থেকে বা কপি করে (Ctrl+V) ছবি যোগ করুন।",
      });
      onToast(
        bodyTruncated
          ? "শিরোনাম বসেছে — পুরো বিস্তারিত কপি করে পেস্ট করুন"
          : hasImportedImage
          ? "লিংক থেকে খবর, ছবি ও হ্যাশট্যাগ বসানো হয়েছে"
          : "খবর ও হ্যাশট্যাগ বসানো হয়েছে (ছবি যোগ করুন)"
      );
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
          importedRemoteImgRef.current = null;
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
      importedRemoteImgRef.current = null;
      setImageUrl(uploadedUrl);
      onToast("ছবি আপলোড সম্পন্ন হয়েছে");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "ছবি আপলোড ব্যর্থ হয়েছে");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCopyPermalink = async (targetArticle: {
    id: string | number;
    title: string;
    category?: string;
  }) => {
    const permalink = buildArticlePermalink(targetArticle, siteUrl);
    const ok = await copyTextToClipboard(encodeURI(permalink));
    if (ok) {
      setLinkCopied(true);
      onToast("সংবাদের লিংক কপি হয়েছে");
      window.setTimeout(() => setLinkCopied(false), 2200);
    } else {
      onToast("লিংক কপি করা যায়নি");
    }
  };

  const handleNativeShare = async (targetArticle: {
    id: string | number;
    title: string;
    category?: string;
  }) => {
    const res = await shareArticleWithOneClick(targetArticle, siteUrl);
    if (res === "copied") {
      setLinkCopied(true);
      onToast("লিংক কপি হয়েছে");
      window.setTimeout(() => setLinkCopied(false), 2200);
    } else if (res === "shared") {
      onToast("সংবাদ শেয়ার হয়েছে");
    }
  };

  const handleAutoSeoTags = () => {
    const suggested = suggestSeoHashtags({
      title,
      body,
      category,
      existingTags: tagsInput,
    });
    setTagsInput(suggested);
    onToast("Google SEO হ্যাশট্যাগ যোগ হয়েছে");
  };

  const handleSave = async (targetStatus: "draft" | "published") => {
    if (!supabase) return;
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    const cleanTags = formatHashtagsString(parseHashtagTokens(tagsInput));
    const cleanVideoInput = videoUrl.trim();

    if (!cleanTitle || !cleanBody) {
      onToast("শিরোনাম ও খবরের বিস্তারিত লিখুন");
      return;
    }

    let normalizedVideoUrl = "";
    if (cleanVideoInput) {
      const parsedVideo = parseVideoEmbedInfo(cleanVideoInput);
      if (!parsedVideo.valid) {
        onToast("সঠিক Facebook ভিডিও/রিল বা YouTube লিংক দিন");
        return;
      }
      normalizedVideoUrl = parsedVideo.originalUrl;
    }

    setSaving(true);
    try {
      let resolvedImageUrl = imageUrl;
      if (resolvedImageUrl && resolvedImageUrl.startsWith("data:image/")) {
        const uploadedUrl = await uploadDataUrlToStorage(resolvedImageUrl);
        resolvedImageUrl = uploadedUrl || importedRemoteImgRef.current || null;
        if (uploadedUrl) {
          setImageUrl(uploadedUrl);
        }
      }

      const nowIso = new Date().toISOString();
      let savedRecord: AdminArticle | null = null;
      let successMsg = "";

      const basePayload = {
        title: cleanTitle,
        body: cleanBody,
        category,
        image_url: resolvedImageUrl,
        status: targetStatus,
        published_at: article
          ? targetStatus === "published"
            ? article.published_at || nowIso
            : article.published_at
          : targetStatus === "published"
          ? nowIso
          : null,
      };

      const isMissingColError = (msg: string | undefined, col: string) =>
        Boolean(msg && new RegExp(col, "i").test(msg) && /(column|schema|cache|exist)/i.test(msg));

      const buildFallbackPayload = (includeTags: boolean, includeVideo: boolean) => ({
        ...basePayload,
        ...(includeTags ? { tags: cleanTags } : {}),
        ...(includeVideo ? { video_url: normalizedVideoUrl } : {}),
      });

      if (article) {
        const rawId = String(article.id).trim();
        const dbId: string | number =
          /^\d+$/.test(rawId) && Number.isSafeInteger(Number(rawId))
            ? Number(rawId)
            : rawId;

        let includeTags = true;
        let includeVideo = true;
        let res = await supabase
          .from("articles")
          .update(buildFallbackPayload(includeTags, includeVideo))
          .eq("id", dbId)
          .select("*")
          .single();

        for (let attempt = 0; attempt < 2 && res.error; attempt++) {
          const msg = res.error.message;
          const missingTags = includeTags && isMissingColError(msg, "tags");
          const missingVideo = includeVideo && isMissingColError(msg, "video_url");
          if (!missingTags && !missingVideo) break;
          if (missingTags) includeTags = false;
          if (missingVideo) includeVideo = false;
          res = await supabase
            .from("articles")
            .update(buildFallbackPayload(includeTags, includeVideo))
            .eq("id", dbId)
            .select("*")
            .single();
        }

        if (res.error) throw new Error(res.error.message);
        const rawSaved = (res.data as AdminArticle) || {
          ...article,
          ...basePayload,
          tags: cleanTags,
          video_url: normalizedVideoUrl,
        };
        savedRecord = {
          ...rawSaved,
          id: String(rawSaved.id),
          tags: cleanTags,
          video_url: normalizedVideoUrl,
        };
        successMsg =
          targetStatus === "published"
            ? article.status === "published"
              ? "খবর আপডেট হয়েছে"
              : "খবর প্রকাশিত হয়েছে"
            : "খসড়া হিসেবে সংরক্ষিত হয়েছে";
      } else {
        let includeTags = true;
        let includeVideo = true;
        let res = await supabase
          .from("articles")
          .insert(buildFallbackPayload(includeTags, includeVideo))
          .select("*")
          .single();

        for (let attempt = 0; attempt < 2 && res.error; attempt++) {
          const msg = res.error.message;
          const missingTags = includeTags && isMissingColError(msg, "tags");
          const missingVideo = includeVideo && isMissingColError(msg, "video_url");
          if (!missingTags && !missingVideo) break;
          if (missingTags) includeTags = false;
          if (missingVideo) includeVideo = false;
          res = await supabase
            .from("articles")
            .insert(buildFallbackPayload(includeTags, includeVideo))
            .select("*")
            .single();
        }

        if (res.error) throw new Error(res.error.message);
        const rawSaved = res.data as AdminArticle;
        savedRecord = {
          ...rawSaved,
          id: String(rawSaved.id),
          tags: cleanTags,
          video_url: normalizedVideoUrl,
        };
        successMsg =
          targetStatus === "published" ? "খবর প্রকাশিত হয়েছে" : "খসড়া সংরক্ষিত হয়েছে";
      }

      if (savedRecord?.id) {
        await Promise.all([
          saveArticleTagsToSettings(supabase, savedRecord.id, cleanTags),
          saveArticleVideoToSettings(supabase, savedRecord.id, normalizedVideoUrl),
        ]);
      }

      await onSaved(successMsg);
      clearRecoveredDraft();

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
      await Promise.all([
        saveArticleTagsToSettings(supabase, rawId, ""),
        saveArticleVideoToSettings(supabase, rawId, ""),
      ]);
      clearRecoveredDraft();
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
    const permalink = buildArticlePermalink(target, siteUrl);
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

              <button
                type="button"
                className="ma-btn-secondary ma-photocard-trigger-btn"
                onClick={() => setPhotocardOpen(true)}
              >
                ফটোকার্ড
              </button>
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

        {photocardOpen && (
          <PhotocardGeneratorModal
            headline={publishedStory.title}
            imageUrl={publishedStory.image_url}
            category={publishedStory.category}
            dateIso={publishedStory.published_at || publishedStory.created_at}
            onClose={() => setPhotocardOpen(false)}
            onToast={onToast}
          />
        )}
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
            onClick={handleCloseEditor}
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
                    const currentTrimmed = smartInput.trim();
                    if (
                      !currentTrimmed ||
                      isSingleHttpUrl(currentTrimmed) ||
                      isSingleHttpUrl(pasted.trim()) ||
                      isSystemImportNotice(pasted)
                    ) {
                      e.preventDefault();
                      setSmartInput(pasted.trim());
                      void handleSmartImport(pasted);
                      return;
                    }
                    const targetEl = e.currentTarget;
                    window.setTimeout(() => {
                      const fullVal = targetEl.value.trim();
                      void handleSmartImport(fullVal || pasted);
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
                <img
                  src={imageUrl}
                  alt="খবরের ছবি"
                  referrerPolicy="no-referrer"
                  className="ma-photo-preview-img"
                />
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
                    onClick={() => {
                      importedRemoteImgRef.current = null;
                      setImageUrl(null);
                    }}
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
            <label htmlFor="story-video-url" className="ma-label">
              ভিডিও লিংক (ঐচ্ছিক)
            </label>
            <input
              id="story-video-url"
              type="url"
              className="ma-input ma-mono-input"
              placeholder="Facebook ভিডিও/রিল অথবা YouTube লিংক দিন..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
            />
            {videoUrl.trim() && (() => {
              const info = parseVideoEmbedInfo(videoUrl);
              if (!info.valid) {
                return (
                  <div className="ma-video-status-note ma-video-status-note--warn">
                    সঠিক Facebook ভিডিও/রিল বা YouTube লিংক দিন।
                  </div>
                );
              }
              if (!info.isEmbeddable) {
                return (
                  <div className="ma-video-status-note ma-video-status-note--warn">
                    এই Facebook লিংকটি সরাসরি এম্বেড করা যায় না — থাম্বনেইল ছবিসহ &ldquo;Facebook-এ দেখুন&rdquo; বোতাম দেখাবে।
                  </div>
                );
              }
              return (
                <div className="ma-video-status-note">
                  {info.provider === "youtube"
                    ? info.isVertical
                      ? "YouTube Shorts শনাক্ত হয়েছে (উল্লম্ব ৯:১৬ প্লেয়ার)"
                      : "YouTube ভিডিও শনাক্ত হয়েছে"
                    : info.isVertical
                    ? "Facebook রিল শনাক্ত হয়েছে (ভিডিওর প্রকৃত মাপ অনুযায়ী প্লেয়ার বসবে)"
                    : "Facebook ভিডিও শনাক্ত হয়েছে"}
                </div>
              );
            })()}
            <p className="ma-muted-note">
              থাম্বনেইল ছবি কার্ড, সোশ্যাল শেয়ার ও SEO-তে ব্যবহৃত হবে; আর্টিকেল পেজে ক্লিক করলে ভিডিও প্লেয়ার লোড হবে।
            </p>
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

          <button
            type="button"
            className="ma-btn-secondary ma-photocard-trigger-btn"
            onClick={() => {
              if (!title.trim()) {
                onToast("ফটোকার্ড তৈরি করতে আগে শিরোনাম লিখুন");
                return;
              }
              setPhotocardOpen(true);
            }}
          >
            ফটোকার্ড
          </button>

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

          <div className="ma-card">
            <div className="ma-cat-header-row">
              <label htmlFor="story-tags" className="ma-label ma-cat-header-label">
                হ্যাশট্যাগ ও Google SEO ট্যাগ
              </label>
              <button
                type="button"
                className="ma-cat-reset-btn"
                onClick={handleAutoSeoTags}
              >
                অটো SEO ট্যাগ
              </button>
            </div>
            <textarea
              id="story-tags"
              rows={2}
              className="ma-textarea ma-tags-input"
              placeholder="#ফটিকছড়ি #চট্টগ্রাম #বাংলাদেশ"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
            />
            {parseHashtagTokens(tagsInput).length > 0 && (
              <div className="ma-tags-preview" aria-label="SEO ট্যাগ প্রিভিউ">
                {parseHashtagTokens(tagsInput).map((tag) => (
                  <span key={tag} className="ma-tag-badge">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
            <p className="ma-muted-note">
              পোস্টের হ্যাশট্যাগগুলো এখানে অটো বসে যাবে এবং Google Search ও News SEO-তে ব্যবহৃত হবে।
            </p>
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

      {photocardOpen && (
        <PhotocardGeneratorModal
          headline={title}
          imageUrl={imageUrl}
          category={category}
          dateIso={article?.published_at || article?.created_at}
          onClose={() => setPhotocardOpen(false)}
          onToast={onToast}
        />
      )}
    </div>
  );
};
