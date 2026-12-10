import React, { useEffect } from "react";
import { ArrowLeft, Clock, Facebook, MessageCircle, Share2, X } from "lucide-react";
import { Advertisement, CategoryItem, NewsArticle } from "../types/portal";
import { AdSlotBanner } from "./AdSlotBanner";
import { PortalImage } from "./PortalImage";

interface NewsReaderModalProps {
  article: NewsArticle | null;
  categories: CategoryItem[];
  relatedArticles: NewsArticle[];
  ads: Advertisement[];
  apiBaseUrl?: string;
  onSelectArticle: (article: NewsArticle) => void;
  onClose: () => void;
}

export function formatRelativeBanglaTime(isoString: string): string {
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return "আজ";
  const diffHours = Math.max(1, Math.round(Math.abs(Date.now() - ts) / (1000 * 60 * 60)));
  const bnDigits = (n: number) =>
    String(n).replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)] || d);
  if (diffHours < 24) {
    return `${bnDigits(diffHours)} ঘণ্টা আগে`;
  }
  const days = Math.max(1, Math.round(diffHours / 24));
  return `${bnDigits(days)} দিন আগে`;
}

export const NewsReaderModal: React.FC<NewsReaderModalProps> = ({
  article,
  categories,
  relatedArticles,
  ads,
  apiBaseUrl = "",
  onSelectArticle,
  onClose,
}) => {
  useEffect(() => {
    if (!article) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [article, onClose]);

  if (!article) return null;

  const categoryName =
    categories.find((c) => c.slug === article.categorySlug)?.nameBn || article.categorySlug;
  const paragraphs = article.content
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTitle = encodeURIComponent(article.title);

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/55 p-0 sm:p-4 website-protected"
      role="dialog"
      aria-modal="true"
      aria-label={article.title}
      onClick={onClose}
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl overflow-y-auto bg-white text-[#17171a] border border-[#e8e8e8] shadow-xl"
      >
        {/* Top Reading Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#e8e8e8] bg-white/95 backdrop-blur-sm px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-[#17171a] hover:text-[#e60000] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>প্রচ্ছদে ফিরুন</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#e8e8e8] text-[#17171a] hover:border-[#e60000] hover:text-[#e60000] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <article className="px-5 py-7 sm:px-10 sm:py-9">
          <header className="border-b border-[#e8e8e8] pb-5">
            <span className="inline-block bg-[#e60000] text-white px-2.5 py-1 text-xs font-bold">
              {categoryName}
            </span>

            <h1 className="mt-3 font-serif text-2xl sm:text-4xl font-extrabold leading-tight text-[#17171a] [text-wrap:balance]">
              {article.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#6b6b73]">
                <span className="font-semibold text-[#17171a]">{article.author}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#e60000]" />
                  {formatRelativeBanglaTime(article.publishedAt)}
                </span>
              </div>

              {/* Share Buttons: Facebook, WhatsApp, Messenger */}
              <div className="flex items-center gap-2">
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="ফেসবুকে শেয়ার করুন"
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#e8e8e8] px-3 py-2 text-xs font-semibold text-[#17171a] hover:border-[#e60000] hover:text-[#e60000]"
                >
                  <Facebook className="h-3.5 w-3.5" />
                  <span>ফেসবুক</span>
                </a>
                <a
                  href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="হোয়াটসঅ্যাপে শেয়ার করুন"
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#e8e8e8] px-3 py-2 text-xs font-semibold text-[#17171a] hover:border-[#e60000] hover:text-[#e60000]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>হোয়াটসঅ্যাপ</span>
                </a>
                <a
                  href={`https://www.facebook.com/dialog/send?link=${encodedUrl}&app_id=966242223397117&redirect_uri=${encodedUrl}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="মেসেঞ্জারে শেয়ার করুন"
                  className="inline-flex min-h-[44px] items-center gap-1.5 border border-[#e8e8e8] px-3 py-2 text-xs font-semibold text-[#17171a] hover:border-[#e60000] hover:text-[#e60000]"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>মেসেঞ্জার</span>
                </a>
              </div>
            </div>
          </header>

          {article.imageUrl && (
            <figure className="my-6">
              <PortalImage
                src={article.imageUrl}
                alt={article.title}
                className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
              />
            </figure>
          )}

          <div className="max-w-2xl space-y-5 text-[18px] leading-[1.85] text-[#17171a]">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>

          <div className="my-8">
            <AdSlotBanner
              ads={ads}
              placement="article_inline"
              apiBaseUrl={apiBaseUrl}
            />
          </div>

          {relatedArticles.length > 0 && (
            <section className="mt-10 pt-7 border-t border-[#e8e8e8]">
              <div className="border-b border-[#e8e8e8] pb-2 mb-5">
                <h2 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-xl font-bold text-[#17171a]">
                  আরও পড়ুন
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                {relatedArticles.slice(0, 3).map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onSelectArticle(rel)}
                    className="group text-left cursor-pointer"
                  >
                    <PortalImage
                      src={rel.imageUrl}
                      alt={rel.title}
                      className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8] mb-2.5"
                    />
                    <h3 className="font-serif text-sm font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                      {rel.title}
                    </h3>
                    <div className="mt-1 text-xs text-[#6b6b73]">
                      {formatRelativeBanglaTime(rel.publishedAt)}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  );
};
