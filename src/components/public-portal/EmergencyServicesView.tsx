import React, { useMemo, useState } from "react";
import {
  buildEmergencyTelHref,
  EmergencyServiceItem,
  parseEmergencyServicesJson,
} from "../../lib/emergencyServices";
import { PublicSettings } from "../../lib/publicPortalData";

interface EmergencyServicesViewProps {
  settings: PublicSettings;
  onNavigate: (href: string) => void;
}

export const EmergencyServicesView: React.FC<EmergencyServicesViewProps> = ({
  settings,
  onNavigate,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>("সব");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const services: EmergencyServiceItem[] = useMemo(
    () => parseEmergencyServicesJson(settings.emergency_services),
    [settings.emergency_services]
  );

  const categories = useMemo(() => {
    const unique: string[] = [];
    for (const s of services) {
      if (s.category && !unique.includes(s.category)) {
        unique.push(s.category);
      }
    }
    return unique;
  }, [services]);

  const filtered = useMemo(() => {
    if (selectedCategory === "সব" || !categories.includes(selectedCategory)) {
      return services;
    }
    return services.filter((s) => s.category === selectedCategory);
  }, [services, selectedCategory, categories]);

  const handleCopy = async (item: EmergencyServiceItem) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(item.phone);
      } else {
        const ta = document.createElement("textarea");
        ta.value = item.phone;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === item.id ? null : curr));
      }, 2000);
    } catch {
      // Ignore copy errors
    }
  };

  return (
    <main className="fp-wrap fp-main">
      <div className="fp-em-header">
        <h1 className="fp-sec-heading">
          <span>জরুরি সেবা</span>
          <span className="fp-sec-arrow" aria-hidden="true">
            »
          </span>
        </h1>
        <p className="fp-em-subtitle">
          প্রয়োজনীয় জরুরি যোগাযোগ নম্বরসমূহ — সরাসরি কল করতে নম্বরে ট্যাপ করুন।
        </p>
      </div>

      {categories.length > 1 && (
        <div className="fp-trending-row fp-em-filters" role="tablist" aria-label="সেবার ধরন">
          <button
            type="button"
            className={`fp-em-filter-btn ${
              selectedCategory === "সব" ? "fp-em-filter-btn--active" : ""
            }`}
            onClick={() => setSelectedCategory("সব")}
          >
            সবগুলো
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`fp-em-filter-btn ${
                selectedCategory === cat ? "fp-em-filter-btn--active" : ""
              }`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="fp-empty-state">
          <p className="fp-empty-title">এখনো কোনো জরুরি সেবার নম্বর যুক্ত করা হয়নি।</p>
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onNavigate("/");
            }}
            className="fp-empty-back-btn"
          >
            ← প্রচ্ছদে ফিরে যান
          </a>
        </div>
      ) : (
        <div className="fp-em-grid">
          {filtered.map((item) => {
            const telHref = buildEmergencyTelHref(item.phone);
            const isCopied = copiedId === item.id;
            return (
              <article key={item.id} className="fp-em-card">
                {item.category && <span className="fp-em-cat">{item.category}</span>}
                <h2 className="fp-em-name">{item.name}</h2>
                <div className="fp-em-phone">{item.phone}</div>
                {item.note && <p className="fp-em-note">{item.note}</p>}

                <div className="fp-em-actions">
                  {telHref ? (
                    <a href={telHref} className="fp-em-call-btn">
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                      <span>কল করুন</span>
                    </a>
                  ) : null}

                  <button
                    type="button"
                    className={`fp-em-copy-btn ${isCopied ? "fp-em-copy-btn--copied" : ""}`}
                    onClick={() => void handleCopy(item)}
                  >
                    {isCopied ? "কপি হয়েছে" : "নম্বর কপি"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
};
