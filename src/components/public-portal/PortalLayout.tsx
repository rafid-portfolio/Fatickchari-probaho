import React, { useEffect, useState } from "react";
import {
  buildWhatsAppHref,
  formatBanglaBongabdoDate,
  formatDhakaDisplayDate,
  getSafeLink,
  parseCategoriesList,
  PublicSettings,
} from "../../lib/publicPortalData";
import { GlobalAdNetworkScripts } from "./GlobalAdNetworkScripts";
import { PortalClientGuards } from "./PortalClientGuards";

interface PortalLayoutProps {
  settings: PublicSettings;
  activeNav: string;
  initialQuery?: string;
  onNavigate: (href: string) => void;
  children: React.ReactNode;
}

export const PortalLayout: React.FC<PortalLayoutProps> = ({
  settings,
  activeNav,
  initialQuery = "",
  onNavigate,
  children,
}) => {
  const [searchValue, setSearchValue] = useState(initialQuery);
  const [todayLabel, setTodayLabel] = useState(() => formatDhakaDisplayDate());
  const [bongabdoLabel, setBongabdoLabel] = useState(() => formatBanglaBongabdoDate());

  useEffect(() => {
    setSearchValue(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setTodayLabel(formatDhakaDisplayDate());
    setBongabdoLabel(formatBanglaBongabdoDate());
  }, []);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchValue.trim();
    if (!trimmed) {
      onNavigate("/");
      return;
    }
    onNavigate(`/?q=${encodeURIComponent(trimmed)}`);
  };

  const navCategories = parseCategoriesList(settings.categories);
  const safeFacebook = getSafeLink(settings.facebook);
  const whatsappHref = buildWhatsAppHref(settings.whatsapp || settings.phone);
  const footerQuickCats = navCategories.slice(0, 3);

  return (
    <div id="portal-top" className="fp-portal">
      {/* Header: 3-column broadsheet masthead (Left: Dates, Center: Logo, Right: Search + Dedicated E-Paper Button) */}
      <header className="fp-header fp-no-print">
        <div className="fp-wrap fp-header-inner">
          <div className="fp-header-date-col">
            <p className="fp-header-date-line">{todayLabel}</p>
            <p className="fp-header-bongabdo">{bongabdoLabel}</p>
          </div>

          <div className="fp-header-center">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, "/")}
              className="fp-logo-link"
              aria-label="দৈনিক ফটিকছড়ি প্রবাহ"
            >
              <img
                src="/logo.png"
                alt="দৈনিক ফটিকছড়ি প্রবাহ"
                draggable={false}
                className="fp-logo-img"
              />
            </a>
          </div>

          <div className="fp-header-right">
            <form
              action="/"
              method="GET"
              onSubmit={handleSearchSubmit}
              className="fp-search-form"
              role="search"
            >
              <input
                type="search"
                name="q"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="সংবাদ খুঁজুন..."
                aria-label="সংবাদ খুঁজুন"
                className="fp-search-input"
              />
              <button type="submit" className="fp-search-btn" aria-label="খুঁজুন">
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </button>
            </form>

            <a
              href="/epaper"
              onClick={(e) => handleLinkClick(e, "/epaper")}
              className={`fp-epaper-header-btn ${
                activeNav === "ই-পেপার" ? "fp-epaper-header-btn--active" : ""
              }`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
                <path d="M18 14h-8" />
                <path d="M15 18h-5" />
                <path d="M10 6h8v4h-8V6Z" />
              </svg>
              <span>ই-পেপার</span>
            </a>
          </div>
        </div>
      </header>

      {/* Sticky Deep Red Category Navigation (No E-Paper inside categories) */}
      <nav className="fp-nav fp-no-print" aria-label="প্রধান মেনু">
        <div className="fp-wrap fp-nav-list">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className={`fp-nav-link ${activeNav === "প্রচ্ছদ" ? "fp-nav-link--active" : ""}`}
          >
            প্রচ্ছদ
          </a>

          {navCategories.map((cat) => {
            const href = `/?c=${encodeURIComponent(cat)}`;
            return (
              <a
                key={cat}
                href={href}
                onClick={(e) => handleLinkClick(e, href)}
                className={`fp-nav-link ${activeNav === cat ? "fp-nav-link--active" : ""}`}
              >
                {cat}
              </a>
            );
          })}

          <a
            href="/emergency"
            onClick={(e) => handleLinkClick(e, "/emergency")}
            className={`fp-nav-link ${activeNav === "জরুরি সেবা" ? "fp-nav-link--active" : ""}`}
          >
            জরুরি সেবা
          </a>
        </div>
      </nav>

      {children}

      {/* Footer: Authentic newspaper masthead bar + Facebook/WhatsApp official brand buttons */}
      <footer className="fp-footer fp-no-print">
        <div className="fp-wrap fp-footer-main">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, "/")}
            className="fp-footer-brand"
            aria-label="দৈনিক ফটিকছড়ি প্রবাহ"
          >
            <img
              src="/logo.png"
              alt="দৈনিক ফটিকছড়ি প্রবাহ"
              draggable={false}
              className="fp-footer-logo-img"
            />
          </a>

          <div className="fp-footer-credits">
            {settings.editor && (
              <p className="fp-footer-credit-line">
                <strong>সম্পাদক ও প্রকাশক:</strong> {settings.editor}
              </p>
            )}
            {[settings.address, settings.phone ? `ফোন: ${settings.phone}` : "", settings.email].some(
              Boolean
            ) ? (
              <p className="fp-footer-credit-line">
                {[settings.address, settings.phone ? `ফোন: ${settings.phone}` : "", settings.email]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : !settings.editor ? (
              <p className="fp-footer-credit-line">
                ফটিকছড়ি, চট্টগ্রাম · অনলাইন সংবাদ সংস্করণ
              </p>
            ) : null}
          </div>

          <div className="fp-footer-socials" aria-label="সামাজিক মাধ্যম">
            {safeFacebook && (
              <a
                href={safeFacebook}
                target="_blank"
                rel="noopener noreferrer"
                className="fp-social-pill fp-social-pill--fb"
                aria-label="ফেসবুক পেজ"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
                </svg>
                <span>ফেসবুক</span>
              </a>
            )}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="fp-social-pill fp-social-pill--wa"
                aria-label="হোয়াটসঅ্যাপে যোগাযোগ"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2 22l4.98-1.53A9.93 9.93 0 1 0 12.04 2Zm5.8 14.07c-.24.68-1.41 1.3-1.95 1.37-.52.07-1.18.1-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.38-5.15-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.27-.3.6-.38.8-.38h.58c.18 0 .43-.07.67.51.25.6.84 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.17.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.43 1.5.3.15.48.13.66-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.17 1.4Z" />
                </svg>
                <span>হোয়াটসঅ্যাপ</span>
              </a>
            )}
            {settings.email && (
              <a
                href={`mailto:${settings.email}`}
                className="fp-social-icon"
                aria-label="ইমেইল"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
              </a>
            )}
          </div>
        </div>

        <div className="fp-footer-bottom">
          <div className="fp-wrap fp-footer-bottom-inner">
            <div className="fp-footer-bottom-links">
              <a href="/" onClick={(e) => handleLinkClick(e, "/")}>
                প্রচ্ছদ
              </a>
              {footerQuickCats.map((cat) => (
                <a
                  key={cat}
                  href={`/?c=${encodeURIComponent(cat)}`}
                  onClick={(e) => handleLinkClick(e, `/?c=${encodeURIComponent(cat)}`)}
                >
                  {cat}
                </a>
              ))}
              <a href="/epaper" onClick={(e) => handleLinkClick(e, "/epaper")}>
                ই-পেপার
              </a>
              <a href="/emergency" onClick={(e) => handleLinkClick(e, "/emergency")}>
                জরুরি সেবা
              </a>
            </div>

            <div className="fp-footer-legal">
              <span className="fp-footer-copy">
                স্বত্ব © ২০২৬ দৈনিক ফটিকছড়ি প্রবাহ
              </span>
              <span className="fp-footer-sep" aria-hidden="true">·</span>
              <span className="fp-footer-credit-dev">
                Developed By{" "}
                <a
                  href="https://rafid-ayman.web.app"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="fp-footer-dev-link"
                >
                  S M Rafid Ayman
                </a>
              </span>
            </div>
          </div>
        </div>
      </footer>

      <GlobalAdNetworkScripts rawConfig={settings.ad_network_config} />
      <PortalClientGuards />
    </div>
  );
};
