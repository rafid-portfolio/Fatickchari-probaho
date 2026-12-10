import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Facebook, Search, X } from "lucide-react";
import { NewsArticle, PortalData } from "../types/portal";
import { getSafeHref } from "../utils/url";
import { AdSlotBanner } from "./AdSlotBanner";
import { ChannelLogo } from "./ChannelLogo";
import { EPaperView } from "./EPaperView";
import { formatRelativeBanglaTime, NewsReaderModal } from "./NewsReaderModal";
import { PortalImage } from "./PortalImage";

interface WebsitePortalProps {
  portal: PortalData;
  apiBaseUrl?: string;
  onRefreshPortal?: () => void;
}

const NAV_SLUGS = [
  "fatickchari",
  "chattogram",
  "national",
  "politics",
  "education",
  "sports",
  "economy",
  "international",
  "opinion",
];

export const WebsitePortal: React.FC<WebsitePortalProps> = ({
  portal,
  apiBaseUrl = "",
}) => {
  const { settings, categories, articles, ads, opinions, photos } = portal;

  const [activeView, setActiveView] = useState<string>("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [readingArticle, setReadingArticle] = useState<NewsArticle | null>(null);
  const carouselRef = useRef<HTMLDivElement>(null);

  // Enforce light white theme & block copy/save keyboard shortcuts
  useEffect(() => {
    document.documentElement.classList.remove("dark");

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      if (isInput) return;

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === "c" || key === "x" || key === "s" || key === "u" || key === "a") {
          e.preventDefault();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const publishedArticles = useMemo(
    () => articles.filter((a) => a.status === "published"),
    [articles]
  );

  const navCategories = useMemo(() => {
    const visible = [...categories].filter((c) => c.visible);
    return NAV_SLUGS.map((slug) => visible.find((c) => c.slug === slug)).filter(
      (c): c is NonNullable<typeof c> => Boolean(c)
    );
  }, [categories]);

  const extraCategories = useMemo(() => {
    const visible = [...categories].filter((c) => c.visible);
    return visible.filter((c) => !NAV_SLUGS.includes(c.slug));
  }, [categories]);

  const allNavCategories = useMemo(
    () => [...navCategories, ...extraCategories],
    [navCategories, extraCategories]
  );

  const breakingNews = useMemo(
    () => publishedArticles.filter((a) => a.isBreaking),
    [publishedArticles]
  );

  const leadStory = useMemo(() => {
    return publishedArticles.find((a) => a.isFeatured) || publishedArticles[0] || null;
  }, [publishedArticles]);

  const sideHeroStories = useMemo(() => {
    const rest = publishedArticles.filter((a) => !leadStory || a.id !== leadStory.id);
    return rest.slice(0, 6);
  }, [publishedArticles, leadStory]);

  const leftHeroStories = sideHeroStories.slice(0, 3);
  const rightHeroStories = sideHeroStories.slice(3, 6);

  const stripFourStories = useMemo(() => {
    const usedIds = new Set<string>([
      ...(leadStory ? [leadStory.id] : []),
      ...sideHeroStories.map((s) => s.id),
    ]);
    const remaining = publishedArticles.filter((a) => !usedIds.has(a.id));
    return (remaining.length >= 4 ? remaining : publishedArticles).slice(0, 4);
  }, [publishedArticles, leadStory, sideHeroStories]);

  const getCategoryArticles = (slug: string, count = 4) => {
    const matched = publishedArticles.filter((a) => a.categorySlug === slug);
    return matched.slice(0, count);
  };

  const getCategoryTitle = (slug: string) =>
    categories.find((c) => c.slug === slug)?.nameBn || slug;

  const openArticle = (article: NewsArticle) => {
    setReadingArticle(article);
    fetch(`${apiBaseUrl}/api/public/articles/${encodeURIComponent(article.id)}/view`, {
      method: "POST",
    }).catch(() => {});
  };

  const scrollCarousel = (direction: "left" | "right") => {
    const el = carouselRef.current;
    if (!el) return;
    const offset = Math.round(el.clientWidth * 0.75);
    el.scrollBy({ left: direction === "left" ? -offset : offset, behavior: "smooth" });
  };

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedArticles.filter((a) => {
      if (activeView !== "home" && activeView !== "epaper") {
        if (a.categorySlug !== activeView) return false;
      }
      if (q) {
        const hay = `${a.title} ${a.summary} ${a.content} ${a.district} ${a.author}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [publishedArticles, activeView, searchQuery]);

  const isSearchMode = searchQuery.trim().length > 0;

  return (
    <div
      id="portal-top"
      className="min-h-screen bg-white text-[#17171a] website-protected"
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* HEADER: Centered Logo, Bengali Date Below, Search Box on Right */}
      <header className="no-print bg-white border-b border-[#e8e8e8]">
        <div className="mx-auto max-w-[1220px] px-4 py-4 relative flex flex-col items-center justify-center gap-2.5">
          {/* Desktop Logo & Mobile Logo */}
          <button
            type="button"
            onClick={() => {
              setActiveView("home");
              setSearchQuery("");
            }}
            className="cursor-pointer flex flex-col items-center"
          >
            <div className="hidden min-[861px]:block">
              <ChannelLogo channelNameBn={settings.channelNameBn} />
            </div>
            <div className="min-[861px]:hidden">
              <ChannelLogo channelNameBn={settings.channelNameBn} compact />
            </div>
          </button>

          <p className="text-xs sm:text-sm text-[#6b6b73] text-center font-medium">
            {settings.bengaliDateText}
          </p>

          {/* Search Box: Full-width on mobile (<=860px), Right side on desktop */}
          <div className="w-full min-[861px]:w-64 min-[861px]:absolute min-[861px]:right-4 min-[861px]:top-1/2 min-[861px]:-translate-y-1/2">
            <div className="flex items-center border border-[#e8e8e8] bg-white px-3 min-h-[44px] rounded-sm focus-within:border-[#e60000]">
              <Search className="h-4 w-4 text-[#6b6b73] mr-2 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="সংবাদ খুঁজুন..."
                aria-label="সংবাদ খুঁজুন"
                className="w-full bg-transparent text-[16px] text-[#17171a] placeholder:text-[#6b6b73] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="সার্চ মুছুন"
                  className="p-1 text-[#6b6b73] hover:text-[#e60000] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* STICKY DEEP RED NAV BAR */}
      <nav
        aria-label="প্রধান মেনু"
        className="no-print sticky top-0 z-30 bg-[#b80000] text-white shadow-sm"
      >
        <div className="mx-auto max-w-[1220px] px-2 sm:px-4 flex items-center overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setActiveView("home");
              setSearchQuery("");
            }}
            className={`min-h-[44px] px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeView === "home" && !isSearchMode
                ? "bg-[#e60000]"
                : "hover:bg-[#e60000]/80"
            }`}
          >
            প্রচ্ছদ
          </button>

          {allNavCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveView(cat.slug);
                setSearchQuery("");
              }}
              className={`min-h-[44px] px-3.5 py-2.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === cat.slug && !isSearchMode
                  ? "bg-[#e60000] font-semibold"
                  : "hover:bg-[#e60000]/80"
              }`}
            >
              {cat.nameBn}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setActiveView("epaper");
              setSearchQuery("");
            }}
            className={`min-h-[44px] px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeView === "epaper" && !isSearchMode
                ? "bg-[#e60000]"
                : "hover:bg-[#e60000]/80"
            }`}
          >
            ই-পেপার
          </button>
        </div>
      </nav>

      {/* “সর্বশেষ” TICKER */}
      {settings.showTicker && breakingNews.length > 0 && activeView !== "epaper" && (
        <div className="no-print border-b border-[#e8e8e8] bg-white">
          <div className="mx-auto max-w-[1220px] px-4 flex items-center">
            <div className="bg-[#e60000] text-white px-3 py-1.5 my-1.5 text-xs font-bold whitespace-nowrap shrink-0 rounded-xs">
              সর্বশেষ
            </div>
            <div className="flex-1 overflow-hidden py-2 pl-3">
              <div className="animate-ticker gap-8 text-sm font-medium text-[#17171a]">
                {[...breakingNews, ...breakingNews].map((item, idx) => (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => openArticle(item)}
                    className="inline-flex items-center gap-2 hover:text-[#e60000] cursor-pointer whitespace-nowrap"
                  >
                    <span className="text-[#e60000]">●</span>
                    <span>{item.title}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="mx-auto max-w-[1220px] px-4 py-6 space-y-10">
        {activeView === "epaper" && !isSearchMode ? (
          <EPaperView
            settings={settings}
            categories={categories}
            articles={publishedArticles}
            onSelectArticle={openArticle}
          />
        ) : isSearchMode || activeView !== "home" ? (
          /* SEARCH OR CATEGORY GRID PAGE */
          <section>
            <div className="flex items-center justify-between border-b border-[#e8e8e8] pb-2 mb-6">
              <h1 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-2xl font-extrabold text-[#17171a]">
                {isSearchMode
                  ? `অনুসন্ধান: “${searchQuery.trim()}”`
                  : getCategoryTitle(activeView)}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setActiveView("home");
                  setSearchQuery("");
                }}
                className="min-h-[44px] px-2 text-xs font-semibold text-[#e60000] hover:underline cursor-pointer"
              >
                প্রচ্ছদে ফিরুন
              </button>
            </div>

            {filteredArticles.length === 0 ? (
              <div className="py-16 text-center border border-[#e8e8e8] bg-[#fafafa]">
                <p className="font-serif text-lg text-[#17171a]">
                  কোনো সংবাদ পাওয়া যায়নি।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveView("home");
                    setSearchQuery("");
                  }}
                  className="mt-4 min-h-[44px] bg-[#e60000] text-white px-5 py-2 text-sm font-semibold cursor-pointer"
                >
                  প্রচ্ছদে যান
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 min-[861px]:grid-cols-4 gap-4 sm:gap-6">
                {filteredArticles.map((item) => (
                  <article key={item.id} className="group">
                    <button
                      type="button"
                      onClick={() => openArticle(item)}
                      className="w-full text-left cursor-pointer"
                    >
                      <PortalImage
                        src={item.imageUrl}
                        alt={item.title}
                        className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                      />
                      <h2 className="mt-2.5 font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-3">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-xs text-[#6b6b73]">
                        {formatRelativeBanglaTime(item.publishedAt)}
                      </p>
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          /* HOMEPAGE SECTIONS */
          <>
            {/* 1. 3-COLUMN HERO (Desktop: 3 left + center lead + 3 right; Mobile <=860px: Lead top + 2-col 6 below) */}
            <section aria-label="প্রধান সংবাদ">
              <div className="grid grid-cols-1 min-[861px]:grid-cols-12 gap-6 items-start">
                {/* Center Lead Story (First on mobile, Center 6 cols on desktop) */}
                <div className="order-1 min-[861px]:order-2 min-[861px]:col-span-6">
                  {leadStory && (
                    <button
                      type="button"
                      onClick={() => openArticle(leadStory)}
                      className="group relative block w-full text-left overflow-hidden rounded-sm border border-[#e8e8e8] cursor-pointer"
                    >
                      <PortalImage
                        src={leadStory.imageUrl}
                        alt={leadStory.title}
                        className="aspect-[16/10] min-[861px]:aspect-[16/11] w-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 sm:p-6 pt-16 text-white">
                        <span className="inline-block bg-[#e60000] text-white px-2.5 py-0.5 text-xs font-bold mb-2 rounded-xs">
                          {getCategoryTitle(leadStory.categorySlug)}
                        </span>
                        <h1 className="font-serif text-xl sm:text-3xl font-extrabold leading-snug">
                          {leadStory.title}
                        </h1>
                      </div>
                    </button>
                  )}
                </div>

                {/* Left 3 Stories (Desktop Col 1, Mobile part of 2-col grid below) */}
                <div className="order-2 min-[861px]:order-1 min-[861px]:col-span-3 grid grid-cols-2 min-[861px]:grid-cols-1 gap-4">
                  {leftHeroStories.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openArticle(item)}
                      className="group w-full text-left pb-3 min-[861px]:border-b min-[861px]:border-[#e8e8e8] last:border-b-0 cursor-pointer"
                    >
                      <PortalImage
                        src={item.imageUrl}
                        alt={item.title}
                        className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                      />
                      <h2 className="mt-2 font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-xs text-[#6b6b73]">
                        {formatRelativeBanglaTime(item.publishedAt)}
                      </p>
                    </button>
                  ))}
                </div>

                {/* Right 3 Stories (Desktop Col 3, Mobile 2-col grid) */}
                <div className="order-3 min-[861px]:col-span-3 grid grid-cols-2 min-[861px]:grid-cols-1 gap-4">
                  {rightHeroStories.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openArticle(item)}
                      className="group w-full text-left pb-3 min-[861px]:border-b min-[861px]:border-[#e8e8e8] last:border-b-0 cursor-pointer"
                    >
                      <PortalImage
                        src={item.imageUrl}
                        alt={item.title}
                        className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                      />
                      <h2 className="mt-2 font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                        {item.title}
                      </h2>
                      <p className="mt-1 text-xs text-[#6b6b73]">
                        {formatRelativeBanglaTime(item.publishedAt)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 2. TOP AD BANNER + 4-NEWS STRIP */}
            <section className="space-y-6">
              <AdSlotBanner ads={ads} placement="top_banner" apiBaseUrl={apiBaseUrl} />

              <div className="grid grid-cols-2 min-[861px]:grid-cols-4 gap-4 sm:gap-5">
                {stripFourStories.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openArticle(item)}
                    className="group w-full text-left cursor-pointer"
                  >
                    <PortalImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                    />
                    <h3 className="mt-2 font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#6b6b73]">
                      {formatRelativeBanglaTime(item.publishedAt)}
                    </p>
                  </button>
                ))}
              </div>
            </section>

            {/* 3. RED BAND “সর্বশেষ খবর” SWIPE CAROUSEL */}
            <section className="bg-[#e60000] text-white p-5 sm:p-6">
              <h2 className="font-serif text-xl sm:text-2xl font-extrabold text-center mb-5">
                সর্বশেষ খবর
              </h2>

              <div
                ref={carouselRef}
                className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-2"
              >
                {publishedArticles.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openArticle(item)}
                    className="group shrink-0 w-[72%] sm:w-[44%] min-[861px]:w-[31%] snap-start text-left cursor-pointer"
                  >
                    <PortalImage
                      src={item.imageUrl}
                      alt={item.title}
                      className="aspect-[16/10] w-full object-cover rounded-sm"
                    />
                    <h3 className="mt-2.5 font-serif text-sm sm:text-base font-bold leading-snug text-white group-hover:underline line-clamp-2">
                      {item.title}
                    </h3>
                  </button>
                ))}
              </div>

              {/* Carousel Controls matching PDF Page 3 */}
              <div className="mt-4 flex items-center justify-between gap-4 bg-white/95 px-3 py-1.5 rounded-xs text-[#6b6b73]">
                <button
                  type="button"
                  onClick={() => scrollCarousel("left")}
                  aria-label="বামে সরান"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center hover:text-[#e60000] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="h-1.5 flex-1 bg-[#e8e8e8] rounded-full overflow-hidden">
                  <div className="h-full w-1/3 bg-[#9ca3af] rounded-full" />
                </div>
                <button
                  type="button"
                  onClick={() => scrollCarousel("right")}
                  aria-label="ডানে সরান"
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center hover:text-[#e60000] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            {/* 4. TWO COLUMNS: রাজনীতি (Lead + Thumbnail List) & শিক্ষা (2x2 Grid) */}
            <section className="grid grid-cols-1 min-[861px]:grid-cols-12 gap-8 items-start">
              {/* রাজনীতি */}
              <div className="min-[861px]:col-span-6">
                <div className="flex items-center justify-between border-b border-[#e8e8e8] pb-2 mb-5">
                  <h2 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-xl font-extrabold text-[#17171a]">
                    রাজনীতি
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView("politics")}
                    className="min-h-[44px] px-2 text-xs font-semibold text-[#e60000] hover:underline cursor-pointer"
                  >
                    আরও
                  </button>
                </div>

                {(() => {
                  const politicsList = getCategoryArticles("politics", 4);
                  const fallbackList =
                    politicsList.length > 0 ? politicsList : publishedArticles.slice(0, 3);
                  const polLead = fallbackList[0];
                  const polRest = fallbackList.slice(1, 4);
                  return (
                    <div className="space-y-4">
                      {polLead && (
                        <button
                          type="button"
                          onClick={() => openArticle(polLead)}
                          className="group block w-full text-left cursor-pointer"
                        >
                          <PortalImage
                            src={polLead.imageUrl}
                            alt={polLead.title}
                            className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                          />
                          <h3 className="mt-2.5 font-serif text-lg font-bold leading-snug text-[#17171a] group-hover:text-[#e60000]">
                            {polLead.title}
                          </h3>
                          <p className="mt-1 text-xs text-[#6b6b73]">
                            {formatRelativeBanglaTime(polLead.publishedAt)}
                          </p>
                        </button>
                      )}

                      <div className="divide-y divide-[#e8e8e8] border-t border-[#e8e8e8]">
                        {polRest.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => openArticle(item)}
                            className="group w-full py-3 flex items-center gap-3.5 text-left cursor-pointer"
                          >
                            <PortalImage
                              src={item.imageUrl}
                              alt={item.title}
                              className="w-24 aspect-[16/10] object-cover shrink-0 rounded-sm border border-[#e8e8e8]"
                            />
                            <div className="min-w-0">
                              <h4 className="font-serif text-sm font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                                {item.title}
                              </h4>
                              <p className="mt-1 text-xs text-[#6b6b73]">
                                {formatRelativeBanglaTime(item.publishedAt)}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* শিক্ষা (2x2 Grid) */}
              <div className="min-[861px]:col-span-6">
                <div className="flex items-center justify-between border-b border-[#e8e8e8] pb-2 mb-5">
                  <h2 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-xl font-extrabold text-[#17171a]">
                    শিক্ষা
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveView("education")}
                    className="min-h-[44px] px-2 text-xs font-semibold text-[#e60000] hover:underline cursor-pointer"
                  >
                    আরও
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {(getCategoryArticles("education", 4).length > 0
                    ? getCategoryArticles("education", 4)
                    : publishedArticles.slice(0, 4)
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openArticle(item)}
                      className="group text-left cursor-pointer"
                    >
                      <PortalImage
                        src={item.imageUrl}
                        alt={item.title}
                        className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                      />
                      <h3 className="mt-2 font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#6b6b73]">
                        {formatRelativeBanglaTime(item.publishedAt)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 5. CATEGORY SECTIONS WITH INTERLEAVED ADS */}
            {[
              { slug: "fatickchari", adAfter: null },
              { slug: "chattogram", adAfter: "mid_leaderboard_728" as const },
              { slug: "national", adAfter: null },
              { slug: "sports", adAfter: "mid_rect_336" as const },
              { slug: "economy", adAfter: null },
            ].map(({ slug, adAfter }) => {
              const items = getCategoryArticles(slug, 4);
              const displayItems =
                items.length > 0 ? items : publishedArticles.slice(0, 4);

              return (
                <React.Fragment key={slug}>
                  <section>
                    <div className="flex items-center justify-between border-b border-[#e8e8e8] pb-2 mb-5">
                      <h2 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-xl font-extrabold text-[#17171a]">
                        {getCategoryTitle(slug)}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView(slug)}
                        className="min-h-[44px] px-2 text-xs font-semibold text-[#e60000] hover:underline cursor-pointer"
                      >
                        আরও
                      </button>
                    </div>

                    <div className="grid grid-cols-2 min-[861px]:grid-cols-4 gap-4 sm:gap-5">
                      {displayItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openArticle(item)}
                          className="group w-full text-left cursor-pointer"
                        >
                          <PortalImage
                            src={item.imageUrl}
                            alt={item.title}
                            className="aspect-[16/10] w-full object-cover rounded-sm border border-[#e8e8e8]"
                          />
                          <h3 className="mt-2 font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000] line-clamp-2">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs text-[#6b6b73]">
                            {formatRelativeBanglaTime(item.publishedAt)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>

                  {adAfter && (
                    <AdSlotBanner
                      ads={ads}
                      placement={adAfter}
                      apiBaseUrl={apiBaseUrl}
                    />
                  )}
                </React.Fragment>
              );
            })}

            {/* 6. ছবিঘর (1 Large Photo + 3 Smaller News/Photo Items) */}
            <section>
              <div className="border-b border-[#e8e8e8] pb-2 mb-5">
                <h2 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-xl font-extrabold text-[#17171a]">
                  ছবিঘর
                </h2>
              </div>

              <div className="grid grid-cols-1 min-[861px]:grid-cols-12 gap-6 items-start">
                {/* Big Featured Photo */}
                <div className="min-[861px]:col-span-7">
                  {photos[0] && (
                    <div className="relative overflow-hidden rounded-sm border border-[#e8e8e8]">
                      <PortalImage
                        src={photos[0].imageUrl}
                        alt={photos[0].title}
                        className="aspect-[16/10] w-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-5 pt-16 text-white">
                        <span className="inline-block bg-[#e60000] text-white px-2.5 py-0.5 text-xs font-bold mb-2 rounded-xs">
                          ছবিঘর
                        </span>
                        <h3 className="font-serif text-xl sm:text-2xl font-extrabold leading-snug">
                          {photos[0].title}
                        </h3>
                        <p className="mt-1 text-xs text-white/85 line-clamp-2">
                          {photos[0].caption}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3 Smaller Items on Right */}
                <div className="min-[861px]:col-span-5 space-y-4">
                  {(photos.length > 1 ? photos.slice(1, 4) : []).map((ph) => (
                    <div
                      key={ph.id}
                      className="flex gap-3.5 items-start border-b border-[#e8e8e8] pb-3.5 last:border-b-0 last:pb-0"
                    >
                      <PortalImage
                        src={ph.imageUrl}
                        alt={ph.title}
                        className="w-32 sm:w-36 aspect-[16/10] object-cover shrink-0 rounded-sm border border-[#e8e8e8]"
                      />
                      <div className="min-w-0">
                        <h4 className="font-serif text-sm sm:text-base font-bold leading-snug text-[#17171a]">
                          {ph.title}
                        </h4>
                        <p className="mt-1 text-xs text-[#6b6b73] line-clamp-2">
                          {ph.caption}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* 7. SMALL CATEGORY COLUMNS (আন্তর্জাতিক & মতামত) */}
            <section className="grid grid-cols-1 min-[861px]:grid-cols-2 gap-8 pt-2">
              {[
                { slug: "international", label: "আন্তর্জাতিক" },
                { slug: "opinion", label: "মতামত" },
              ].map(({ slug, label }) => {
                const list = getCategoryArticles(slug, 3);
                const fallbackList =
                  list.length > 0 ? list : publishedArticles.slice(0, 3);

                return (
                  <div key={slug}>
                    <div className="flex items-center justify-between border-b border-[#e8e8e8] pb-2 mb-4">
                      <h2 className="inline-block border-b-2 border-[#e60000] pb-2 -mb-[9px] font-serif text-xl font-extrabold text-[#17171a]">
                        {label}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveView(slug)}
                        className="min-h-[44px] px-2 text-xs font-semibold text-[#e60000] hover:underline cursor-pointer"
                      >
                        আরও
                      </button>
                    </div>

                    <div className="divide-y divide-[#e8e8e8]">
                      {slug === "opinion" &&
                        opinions.slice(0, 2).map((op) => (
                          <div key={op.id} className="py-3">
                            <div className="text-xs font-bold text-[#e60000]">
                              {op.authorName} · {op.authorRole}
                            </div>
                            <h3 className="mt-0.5 font-serif text-base font-bold text-[#17171a]">
                              {op.title}
                            </h3>
                            <p className="mt-1 text-xs text-[#6b6b73] line-clamp-2">
                              {op.excerpt}
                            </p>
                          </div>
                        ))}

                      {fallbackList.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => openArticle(item)}
                          className="group block w-full text-left py-3 cursor-pointer"
                        >
                          <h3 className="font-serif text-base font-bold leading-snug text-[#17171a] group-hover:text-[#e60000]">
                            {item.title}
                          </h3>
                          <p className="mt-1 text-xs text-[#6b6b73]">
                            {formatRelativeBanglaTime(item.publishedAt)}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}
      </main>

      {/* FOOTER: White, Red Top Line, 4 Columns (পরিচয়, বিভাগ, যোগাযোগ, ফেসবুক বোতাম) + Red Copyright Strip */}
      <footer className="no-print mt-12 bg-white border-t-4 border-[#e60000] text-[#17171a]">
        <div className="mx-auto max-w-[1220px] px-4 py-10 grid grid-cols-2 min-[861px]:grid-cols-4 gap-8">
          {/* Col 1: পরিচয় (Full width on mobile <=860px) */}
          <div className="col-span-2 min-[861px]:col-span-1 space-y-3">
            <ChannelLogo channelNameBn={settings.channelNameBn} compact />
            <p className="text-xs leading-relaxed text-[#6b6b73]">
              {settings.taglineBn}। সম্পাদক ও প্রকাশক: {settings.editorName}।
            </p>
          </div>

          {/* Col 2: বিভাগ */}
          <div>
            <h3 className="font-serif text-base font-bold text-[#17171a] mb-3">
              বিভাগ
            </h3>
            <ul className="space-y-1.5 text-sm text-[#6b6b73]">
              {allNavCategories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView(cat.slug);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="hover:text-[#e60000] cursor-pointer py-0.5"
                  >
                    {cat.nameBn}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: যোগাযোগ */}
          <div className="space-y-2 text-xs text-[#6b6b73]">
            <h3 className="font-serif text-base font-bold text-[#17171a] mb-3">
              যোগাযোগ
            </h3>
            <p>{settings.officeAddress}</p>
            <p className="font-mono">ফোন: {settings.phone}</p>
            <p className="font-mono">ইমেইল: {settings.email}</p>
          </div>

          {/* Col 4: ফেসবুক বোতাম */}
          <div className="col-span-2 min-[861px]:col-span-1 space-y-3">
            <h3 className="font-serif text-base font-bold text-[#17171a]">
              সামাজিক মাধ্যম
            </h3>
            <p className="text-xs text-[#6b6b73]">
              তাৎক্ষণিক সংবাদ পেতে আমাদের ফেসবুক পেজে যুক্ত থাকুন।
            </p>
            <a
              href={getSafeHref(settings.facebookUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 bg-[#e60000] text-white px-5 py-2.5 text-xs font-bold hover:bg-[#b80000] transition-colors rounded-sm"
            >
              <Facebook className="h-4 w-4" />
              <span>ফেসবুক পেজ</span>
            </a>
          </div>
        </div>

        {/* Bottom Red Copyright Strip */}
        <div className="bg-[#b80000] text-white text-center px-4 py-3 text-xs font-medium">
          {settings.copyrightText}
        </div>
      </footer>

      {/* Article Reader Page Modal */}
      <NewsReaderModal
        article={readingArticle}
        categories={categories}
        relatedArticles={publishedArticles.filter(
          (a) => readingArticle && a.id !== readingArticle.id
        )}
        ads={ads}
        apiBaseUrl={apiBaseUrl}
        onSelectArticle={openArticle}
        onClose={() => setReadingArticle(null)}
      />
    </div>
  );
};
