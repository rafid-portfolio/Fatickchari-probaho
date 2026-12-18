import React from "react";
import {
  formatRelativeBanglaTime,
  getArticlePermalinkPath,
  getExcerpt,
  parseCategoriesList,
  PublicArticle,
  PublicPortalSnapshot,
} from "../../lib/publicPortalData";
import { isAdNetworkUnitActive, parseAdNetworkConfig } from "../../lib/adNetwork";
import { parseVideoEmbedInfo } from "../../lib/videoUtils";
import { AdNetworkSlot } from "./AdNetworkSlot";
import { HeroSlider } from "./HeroSlider";
import { PortalAdSlot } from "./PortalAdSlot";
import { PortalPhoto } from "./PortalPhoto";

interface PublicHomeViewProps {
  snapshot: PublicPortalSnapshot;
  categoryFilter?: string;
  searchQuery?: string;
  onNavigate: (href: string) => void;
  onRetry?: () => void;
}

export const PublicHomeView: React.FC<PublicHomeViewProps> = ({
  snapshot,
  categoryFilter = "",
  searchQuery = "",
  onNavigate,
  onRetry,
}) => {
  const { articles, popularArticles, ads, settings, dbError } = snapshot;

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  // Filtered view: /?c=ক্যাটাগরি or /?q=খুঁজুন -> 4-column grid
  if (categoryFilter || searchQuery) {
    const qLower = searchQuery.trim().toLowerCase();
    const matched = articles.filter((a) => {
      if (categoryFilter && a.category !== categoryFilter) return false;
      if (qLower) {
        return (
          a.title.toLowerCase().includes(qLower) ||
          a.body.toLowerCase().includes(qLower) ||
          a.category.toLowerCase().includes(qLower) ||
          String(a.tags || "").toLowerCase().includes(qLower)
        );
      }
      return true;
    });

    const headingTitle = categoryFilter
      ? categoryFilter
      : `খোঁজার ফলাফল: "${searchQuery}"`;

    return (
      <main className="fp-wrap fp-main">
        <h1 className="fp-sec-heading">
          <span>{headingTitle}</span>
          <span className="fp-sec-arrow" aria-hidden="true">»</span>
        </h1>

        {matched.length === 0 ? (
          <div className="fp-empty-state">
            <p className="fp-empty-title">কোনো সংবাদ পাওয়া যায়নি।</p>
            <a
              href="/"
              onClick={(e) => handleLink(e, "/")}
              className="fp-empty-back-btn"
            >
              ← প্রচ্ছদে ফিরে যান
            </a>
          </div>
        ) : (
          <div className="fp-grid-4">
            {matched.map((item) => {
              const href = getArticlePermalinkPath(item);
              return (
                <article key={item.id} className="fp-card">
                  <a
                    href={href}
                    onClick={(e) => handleLink(e, href)}
                    className="fp-photo-box fp-ratio-16-10"
                  >
                    <PortalPhoto
                      src={item.image_url}
                      alt={item.title}
                      isVideo={parseVideoEmbedInfo(item.video_url).valid}
                    />
                  </a>
                  <h2 className="fp-card-title">
                    <a href={href} onClick={(e) => handleLink(e, href)}>
                      {item.title}
                    </a>
                  </h2>
                  <p className="fp-meta-time">{formatRelativeBanglaTime(item.created_at)}</p>
                </article>
              );
            })}
          </div>
        )}
      </main>
    );
  }

  // 1. Ticker lines from settings.ticker or latest 8 titles
  const tickerLines = settings.ticker
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const tickerItems =
    tickerLines.length > 0 ? tickerLines : articles.slice(0, 8).map((a) => a.title);

  // 2. Trending chips from settings.trending
  const trendingTags = settings.trending
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

  // 3. Hero data
  const sliderStories = articles.slice(0, 4);
  const latestTabStories = articles.slice(0, 10);
  const popularTabStories =
    popularArticles.length > 0 ? popularArticles.slice(0, 10) : latestTabStories;

  const adNetConfig = parseAdNetworkConfig(settings.ad_network_config);
  const hasBanner300 = isAdNetworkUnitActive(adNetConfig, "banner300x250");
  const sideAd = ads.side?.active && ads.side?.img ? ads.side : undefined;
  const side2Ad = ads.side2?.active && ads.side2?.img ? ads.side2 : undefined;
  const hasSideAds = Boolean(sideAd || side2Ad || hasBanner300);

  // 4. Row of 4 small stories + 8 equal photo cards + video stories
  const stripFour = articles.slice(4, 8);
  const gridEight = articles.slice(8, 16);
  const videoArticles = articles
    .filter((a) => parseVideoEmbedInfo(a.video_url).valid)
    .slice(0, 8);

  const activeCategories = parseCategoriesList(settings.categories);

  // 5. ফটিকছড়ি (1 lead + 2x2) when included in active categories
  const fatikchariList = activeCategories.includes("ফটিকছড়ি")
    ? articles.filter((a) => a.category === "ফটিকছড়ি").slice(0, 5)
    : [];
  const fatikLead = fatikchariList[0] || null;
  const fatikRest = fatikchariList.slice(1, 5);

  // 6. চট্টগ্রাম (centered lead + 2 each side, fallback to layout 5 if < 5)
  const ctgList = activeCategories.includes("চট্টগ্রাম")
    ? articles.filter((a) => a.category === "চট্টগ্রাম").slice(0, 5)
    : [];

  // 7. খেলা (2-col list on #efefef band)
  const sportsList = activeCategories.includes("খেলা")
    ? articles.filter((a) => a.category === "খেলা").slice(0, 6)
    : [];

  // 8. Remaining dynamic category 3-column groups (preserving Admin order)
  const featuredSections = new Set(["ফটিকছড়ি", "চট্টগ্রাম", "খেলা"]);
  const dynamicGroupCats = activeCategories.filter(
    (cat) => !featuredSections.has(cat) && articles.some((a) => a.category === cat)
  );
  const categoryGroups: string[][] = [];
  for (let i = 0; i < dynamicGroupCats.length; i += 3) {
    categoryGroups.push(dynamicGroupCats.slice(i, i + 3));
  }

  const renderSmallPhotoCard = (item: PublicArticle) => {
    const href = getArticlePermalinkPath(item);
    return (
      <article key={item.id} className="fp-card">
        <a
          href={href}
          onClick={(e) => handleLink(e, href)}
          className="fp-photo-box fp-ratio-16-10"
        >
          <PortalPhoto
            src={item.image_url}
            alt={item.title}
            isVideo={parseVideoEmbedInfo(item.video_url).valid}
          />
        </a>
        <h3 className="fp-card-title">
          <a href={href} onClick={(e) => handleLink(e, href)}>
            {item.title}
          </a>
        </h3>
        <p className="fp-meta-time">{formatRelativeBanglaTime(item.created_at)}</p>
      </article>
    );
  };

  const renderCategoryThreeBlock = (cat: string) => {
    const items = articles.filter((a) => a.category === cat).slice(0, 5);
    if (items.length === 0) return null;
    const lead = items[0];
    const rest = items.slice(1, 5);
    const catHref = `/?c=${encodeURIComponent(cat)}`;
    const leadHref = getArticlePermalinkPath(lead);

    return (
      <div key={cat}>
        <h2 className="fp-sec-heading">
          <a href={catHref} onClick={(e) => handleLink(e, catHref)}>
            {cat}
          </a>
          <span className="fp-sec-arrow" aria-hidden="true">»</span>
        </h2>

        {lead.image_url ? (
          <a
            href={leadHref}
            onClick={(e) => handleLink(e, leadHref)}
            className="fp-cat-lead"
          >
            <PortalPhoto
              src={lead.image_url}
              alt={lead.title}
              isVideo={parseVideoEmbedInfo(lead.video_url).valid}
            />
            <span className="fp-photo-scrim" aria-hidden="true" />
            <h3 className="fp-cat-lead-title">{lead.title}</h3>
          </a>
        ) : (
          <a
            href={leadHref}
            onClick={(e) => handleLink(e, leadHref)}
            className="fp-cat-lead fp-cat-lead--editorial"
          >
            <span className="fp-cat-lead-kicker">{cat}</span>
            <h3 className="fp-cat-lead-editorial-title">{lead.title}</h3>
            <p className="fp-cat-lead-editorial-excerpt">
              {getExcerpt(lead.body, 115)}
            </p>
          </a>
        )}

        <div className="fp-cat-list">
          {rest.map((story) => {
            const href = getArticlePermalinkPath(story);
            return (
              <article key={story.id} className="fp-cat-row">
                <a
                  href={href}
                  onClick={(e) => handleLink(e, href)}
                  className="fp-cat-thumb"
                >
                  <PortalPhoto
                    src={story.image_url}
                    alt={story.title}
                    isVideo={parseVideoEmbedInfo(story.video_url).valid}
                  />
                </a>
                <div className="fp-cat-row-body">
                  <h3 className="fp-cat-row-title">
                    <a href={href} onClick={(e) => handleLink(e, href)}>
                      {story.title}
                    </a>
                  </h3>
                  <p className="fp-meta-time">{formatRelativeBanglaTime(story.created_at)}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* 1. Ticker Strip */}
      {tickerItems.length > 0 && (
        <div className="fp-ticker-bar">
          <div className="fp-wrap fp-ticker-inner">
            <span className="fp-ticker-label">শিরোনাম</span>
            <div className="fp-ticker-viewport">
              <div className="fp-ticker-track">
                {[...tickerItems, ...tickerItems].map((line, i) => (
                  <span key={`${i}-${line}`} className="fp-ticker-item">
                    <span className="fp-ticker-dot" aria-hidden="true" />
                    <span>{line}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="fp-wrap fp-main">
        {/* 2. Trending Row */}
        {trendingTags.length > 0 && (
          <div className="fp-trending-row">
            <span className="fp-trending-label">ট্রেন্ডিং:</span>
            {trendingTags.map((tag) => {
              const href = `/?q=${encodeURIComponent(tag)}`;
              return (
                <a
                  key={tag}
                  href={href}
                  onClick={(e) => handleLink(e, href)}
                  className="fp-trending-chip"
                >
                  {tag}
                </a>
              );
            })}
          </div>
        )}

        {/* 3. Hero Grid (1.5fr / 1fr / 300px, or 1.5fr / 1fr if no side ads) */}
        {articles.length === 0 ? (
          <section className="fp-sec-first">
            <div className="fp-empty-state">
              {dbError ? (
                <>
                  <p className="fp-empty-title">
                    সংবাদ লোড করতে সাময়িক সমস্যা হচ্ছে। অনুগ্রহ করে আবার চেষ্টা করুন।
                  </p>
                  {onRetry && (
                    <div className="fp-empty-actions">
                      <button
                        type="button"
                        onClick={onRetry}
                        className="fp-empty-back-btn"
                      >
                        পুনরায় চেষ্টা করুন
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="fp-empty-title">এখনো কোনো সংবাদ প্রকাশিত হয়নি।</p>
              )}
            </div>
          </section>
        ) : (
          <section className="fp-sec-first">
            <div className={`fp-hero-grid ${hasSideAds ? "" : "fp-hero-grid--no-ads"}`}>
              <HeroSlider slides={sliderStories} onNavigate={onNavigate} />

              {/* CSS-only Radio Tabs Box matching slider height */}
              <div className="fp-hero-tabs-box">
                <div className="fp-hero-tabs-inner">
                  <input
                    id="fp-tab-latest"
                    type="radio"
                    name="fp-hero-tab"
                    defaultChecked
                    className="fp-tab-radio"
                  />
                  <input
                    id="fp-tab-popular"
                    type="radio"
                    name="fp-hero-tab"
                    className="fp-tab-radio"
                  />

                  <div className="fp-tab-bar">
                    <label htmlFor="fp-tab-latest" className="fp-tab-label">
                      সর্বশেষ
                    </label>
                    <label htmlFor="fp-tab-popular" className="fp-tab-label">
                      সর্বাধিক পঠিত
                    </label>
                  </div>

                  <div className="fp-tab-panels">
                    <div className="fp-tab-panel fp-tab-panel-latest">
                      {latestTabStories.map((story) => {
                        const href = getArticlePermalinkPath(story);
                        return (
                          <a
                            key={story.id}
                            href={href}
                            onClick={(e) => handleLink(e, href)}
                            className="fp-tab-item"
                          >
                            <span className="fp-red-bullet" aria-hidden="true" />
                            <span>{story.title}</span>
                          </a>
                        );
                      })}
                    </div>

                    <div className="fp-tab-panel fp-tab-panel-popular">
                      {popularTabStories.map((story) => {
                        const href = getArticlePermalinkPath(story);
                        return (
                          <a
                            key={story.id}
                            href={href}
                            onClick={(e) => handleLink(e, href)}
                            className="fp-tab-item"
                          >
                            <span className="fp-red-bullet" aria-hidden="true" />
                            <span>{story.title}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {hasSideAds && (
                <div className="fp-hero-ads">
                  <PortalAdSlot ad={sideAd} />
                  <PortalAdSlot ad={side2Ad} />
                  <AdNetworkSlot rawConfig={settings.ad_network_config} slot="banner300x250" />
                </div>
              )}
            </div>
          </section>
        )}

        <AdNetworkSlot rawConfig={settings.ad_network_config} slot="banner320x50" wrapped />

        {/* 4. Row of 4 small stories, ad top, 2 rows (8) photo cards, ad mid */}
        {stripFour.length > 0 && (
          <section className="fp-sec">
            <div className="fp-grid-4">{stripFour.map(renderSmallPhotoCard)}</div>
          </section>
        )}

        <PortalAdSlot ad={ads.top} wrapped />

        {gridEight.length > 0 && (
          <section className="fp-sec">
            <div className="fp-grid-4">{gridEight.map(renderSmallPhotoCard)}</div>
          </section>
        )}

        <PortalAdSlot ad={ads.mid} wrapped />
        <AdNetworkSlot rawConfig={settings.ad_network_config} slot="nativeBanner" wrapped />

        {videoArticles.length > 0 && (
          <section className="fp-sec">
            <h2 className="fp-sec-heading">
              <span>ভিডিও</span>
              <span className="fp-sec-arrow" aria-hidden="true">»</span>
            </h2>
            <div className="fp-grid-4">{videoArticles.map(renderSmallPhotoCard)}</div>
          </section>
        )}

        {/* 5. ফটিকছড়ি: big lead left + 2x2 right */}
        {fatikLead && (
          <section className="fp-sec">
            <h2 className="fp-sec-heading">
              <a
                href={`/?c=${encodeURIComponent("ফটিকছড়ি")}`}
                onClick={(e) => handleLink(e, `/?c=${encodeURIComponent("ফটিকছড়ি")}`)}
              >
                ফটিকছড়ি
              </a>
              <span className="fp-sec-arrow" aria-hidden="true">»</span>
            </h2>

            <div className="fp-split-2">
              <article>
                <a
                  href={getArticlePermalinkPath(fatikLead)}
                  onClick={(e) => handleLink(e, getArticlePermalinkPath(fatikLead))}
                  className="fp-photo-box fp-ratio-16-10"
                >
                  <PortalPhoto
                    src={fatikLead.image_url}
                    alt={fatikLead.title}
                    isVideo={parseVideoEmbedInfo(fatikLead.video_url).valid}
                  />
                </a>
                <h3 className="fp-lead-title">
                  <a
                    href={getArticlePermalinkPath(fatikLead)}
                    onClick={(e) => handleLink(e, getArticlePermalinkPath(fatikLead))}
                  >
                    {fatikLead.title}
                  </a>
                </h3>
                <p className="fp-excerpt">{getExcerpt(fatikLead.body, 150)}</p>
              </article>

              <div className="fp-grid-2">{fatikRest.map(renderSmallPhotoCard)}</div>
            </div>
          </section>
        )}

        {/* 6. চট্টগ্রাম: centered lead with excerpt + 2 stacked each side (fallback to layout 5 if < 5) */}
        {ctgList.length > 0 && (
          <section className="fp-sec">
            <h2 className="fp-sec-heading">
              <a
                href={`/?c=${encodeURIComponent("চট্টগ্রাম")}`}
                onClick={(e) => handleLink(e, `/?c=${encodeURIComponent("চট্টগ্রাম")}`)}
              >
                চট্টগ্রাম
              </a>
              <span className="fp-sec-arrow" aria-hidden="true">»</span>
            </h2>

            {ctgList.length >= 5 ? (
              <div className="fp-ctg-grid">
                <div className="fp-ctg-side">
                  {ctgList.slice(1, 3).map(renderSmallPhotoCard)}
                </div>

                <article>
                  <a
                    href={getArticlePermalinkPath(ctgList[0])}
                    onClick={(e) => handleLink(e, getArticlePermalinkPath(ctgList[0]))}
                    className="fp-photo-box fp-ratio-16-10"
                  >
                    <PortalPhoto
                      src={ctgList[0].image_url}
                      alt={ctgList[0].title}
                      isVideo={parseVideoEmbedInfo(ctgList[0].video_url).valid}
                    />
                  </a>
                  <h3 className="fp-lead-title">
                    <a
                      href={getArticlePermalinkPath(ctgList[0])}
                      onClick={(e) => handleLink(e, getArticlePermalinkPath(ctgList[0]))}
                    >
                      {ctgList[0].title}
                    </a>
                  </h3>
                  <p className="fp-excerpt">{getExcerpt(ctgList[0].body, 160)}</p>
                </article>

                <div className="fp-ctg-side">
                  {ctgList.slice(3, 5).map(renderSmallPhotoCard)}
                </div>
              </div>
            ) : (
              <div className="fp-split-2">
                <article>
                  <a
                    href={getArticlePermalinkPath(ctgList[0])}
                    onClick={(e) => handleLink(e, getArticlePermalinkPath(ctgList[0]))}
                    className="fp-photo-box fp-ratio-16-10"
                  >
                    <PortalPhoto
                      src={ctgList[0].image_url}
                      alt={ctgList[0].title}
                      isVideo={parseVideoEmbedInfo(ctgList[0].video_url).valid}
                    />
                  </a>
                  <h3 className="fp-lead-title">
                    <a
                      href={getArticlePermalinkPath(ctgList[0])}
                      onClick={(e) => handleLink(e, getArticlePermalinkPath(ctgList[0]))}
                    >
                      {ctgList[0].title}
                    </a>
                  </h3>
                  <p className="fp-excerpt">{getExcerpt(ctgList[0].body, 150)}</p>
                </article>

                <div className="fp-grid-2">{ctgList.slice(1, 5).map(renderSmallPhotoCard)}</div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* 7. খেলা on full-width --band (#efefef) background */}
      {sportsList.length > 0 && (
        <section className="fp-band-section">
          <div className="fp-wrap">
            <h2 className="fp-sec-heading">
              <a
                href={`/?c=${encodeURIComponent("খেলা")}`}
                onClick={(e) => handleLink(e, `/?c=${encodeURIComponent("খেলা")}`)}
              >
                খেলা
              </a>
              <span className="fp-sec-arrow" aria-hidden="true">»</span>
            </h2>

            <div className="fp-sports-grid">
              {sportsList.map((item) => {
                const href = getArticlePermalinkPath(item);
                return (
                  <article key={item.id} className="fp-sports-item">
                    <a
                      href={href}
                      onClick={(e) => handleLink(e, href)}
                      className="fp-sports-thumb"
                    >
                      <PortalPhoto
                        src={item.image_url}
                        alt={item.title}
                        isVideo={parseVideoEmbedInfo(item.video_url).valid}
                      />
                    </a>
                    <div className="fp-sports-body">
                      <h3 className="fp-sports-title">
                        <a href={href} onClick={(e) => handleLink(e, href)}>
                          {item.title}
                        </a>
                      </h3>
                      <p className="fp-excerpt">{getExcerpt(item.body, 110)}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 8. Ad mid2 + Smartlink + rows of 3 category blocks */}
      <div className="fp-wrap fp-main">
        <PortalAdSlot ad={ads.mid2} wrapped />
        <AdNetworkSlot rawConfig={settings.ad_network_config} slot="smartlink" wrapped />

        {categoryGroups.map((group, idx) => (
          <section key={`cat-group-${idx}`} className="fp-sec">
            <div className="fp-cat3-grid">
              {group.map(renderCategoryThreeBlock)}
            </div>
          </section>
        ))}
      </div>
    </>
  );
};
