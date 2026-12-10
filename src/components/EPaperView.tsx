import React, { useMemo, useState } from "react";
import { Calendar, Printer } from "lucide-react";
import { CategoryItem, NewsArticle, SiteSettings } from "../types/portal";
import { ChannelLogo } from "./ChannelLogo";
import { PortalImage } from "./PortalImage";

interface EPaperViewProps {
  settings: SiteSettings;
  categories: CategoryItem[];
  articles: NewsArticle[];
  onSelectArticle: (article: NewsArticle) => void;
}

export const EPaperView: React.FC<EPaperViewProps> = ({
  settings,
  categories,
  articles,
  onSelectArticle,
}) => {
  const availableDates = useMemo(() => {
    const set = new Set<string>();
    articles.forEach((a) => {
      if (a.publishedAt) set.add(a.publishedAt.slice(0, 10));
    });
    return Array.from(set).sort().reverse();
  }, [articles]);

  const [selectedDate, setSelectedDate] = useState<string>(
    () => availableDates[0] || "2026-12-10"
  );

  const dayArticles = useMemo(() => {
    const matched = articles.filter((a) => a.publishedAt.startsWith(selectedDate));
    return matched.length > 0 ? matched : articles;
  }, [articles, selectedDate]);

  const hasExactDateMatch = useMemo(
    () => articles.some((a) => a.publishedAt.startsWith(selectedDate)),
    [articles, selectedDate]
  );

  const lead = dayArticles[0] || null;
  const rest = dayArticles.slice(1, 10);

  const getCatName = (slug: string) =>
    categories.find((c) => c.slug === slug)?.nameBn || slug;

  return (
    <section className="space-y-6">
      {/* Control Bar (Hidden in A4 print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#e8e8e8] bg-[#fafafa] p-4">
        <div>
          <h1 className="font-serif text-xl font-bold text-[#17171a]">
            ই-পেপার সংস্করণ (স্বয়ংক্রিয় ৩-কলাম পত্রিকা)
          </h1>
          <p className="text-xs text-[#6b6b73] mt-0.5">
            তারিখ নির্বাচন করে সেদিনের সংবাদের মুদ্রণযোগ্য সংস্করণ দেখুন বা A4 PDF প্রিন্ট করুন
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 border border-[#e8e8e8] bg-white px-3 py-2 min-h-[44px]">
            <Calendar className="h-4 w-4 text-[#e60000]" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-sm text-[#17171a] focus:outline-none bg-transparent"
            />
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 bg-[#e60000] text-white px-4 py-2 text-sm font-semibold hover:bg-[#b80000] transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>প্রিন্ট / PDF</span>
          </button>
        </div>
      </div>

      {!hasExactDateMatch && (
        <div className="no-print border border-[#e8e8e8] bg-[#fff5f5] px-4 py-2.5 text-xs text-[#b80000]">
          নির্বাচিত তারিখে ({selectedDate}) কোনো সংবাদ না থাকায় সর্বশেষ সংস্করণের সংবাদ দেখানো হচ্ছে।
        </div>
      )}

      {/* A4 Broadsheet Newspaper Sheet */}
      <div className="epaper-print-sheet border border-[#e8e8e8] bg-white p-5 sm:p-8 shadow-sm">
        {/* Newspaper Broadsheet Masthead */}
        <div className="border-b-4 border-[#e60000] pb-4 mb-6 text-center">
          <div className="flex justify-center">
            <ChannelLogo channelNameBn={settings.channelNameBn} />
          </div>
          <div className="mt-3 pt-2.5 border-t border-[#e8e8e8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#6b6b73]">
            <span>{settings.bengaliDateText}</span>
            <span className="font-mono">তারিখ: {selectedDate}</span>
            <span>{settings.officeAddress}</span>
          </div>
        </div>

        {/* Lead Story Full-Span on Sheet */}
        {lead && (
          <div className="border-b border-[#e8e8e8] pb-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6">
                <span className="inline-block bg-[#e60000] text-white px-2.5 py-0.5 text-xs font-bold mb-2">
                  {getCatName(lead.categorySlug)}
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl font-extrabold leading-tight text-[#17171a]">
                  <button
                    type="button"
                    onClick={() => onSelectArticle(lead)}
                    className="text-left hover:text-[#e60000] cursor-pointer"
                  >
                    {lead.title}
                  </button>
                </h2>
                <p className="mt-2 text-xs text-[#6b6b73]">
                  {lead.author} · {lead.district}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#17171a]">
                  {lead.content.split(/\n+/)[0] || lead.summary}
                </p>
              </div>
              <div className="md:col-span-6">
                <PortalImage
                  src={lead.imageUrl}
                  alt={lead.title}
                  className="aspect-[16/10] w-full object-cover border border-[#e8e8e8]"
                />
              </div>
            </div>
          </div>
        )}

        {/* 3-Column Newspaper Grid */}
        <div className="epaper-columns grid grid-cols-1 min-[861px]:grid-cols-3 gap-6">
          {rest.map((item) => (
            <article
              key={item.id}
              className="epaper-story-card border-b border-[#e8e8e8] pb-4 mb-2"
            >
              <div className="text-[11px] font-bold text-[#e60000] mb-1">
                {getCatName(item.categorySlug)} · {item.district}
              </div>
              <h3 className="font-serif text-base font-bold leading-snug text-[#17171a]">
                <button
                  type="button"
                  onClick={() => onSelectArticle(item)}
                  className="text-left hover:text-[#e60000] cursor-pointer"
                >
                  {item.title}
                </button>
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#6b6b73] line-clamp-4">
                {item.summary}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
