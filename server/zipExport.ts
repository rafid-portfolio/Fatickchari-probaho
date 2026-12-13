import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { PortalDatabase } from "../src/types/portal";

const ROOT = process.cwd();

function readProjectFile(relPath: string): string {
  const resolved = path.resolve(ROOT, relPath);
  if (!resolved.startsWith(ROOT + path.sep) || !fs.existsSync(resolved)) {
    return "";
  }
  return fs.readFileSync(resolved, "utf8");
}

function addLocalAssetsToZip(zip: JSZip, folderPrefix: string) {
  const imagesDir = path.resolve(ROOT, "src/assets/images");
  if (fs.existsSync(imagesDir)) {
    const files = fs.readdirSync(imagesDir);
    for (const file of files) {
      const full = path.resolve(imagesDir, file);
      if (full.startsWith(imagesDir + path.sep) && fs.statSync(full).isFile()) {
        zip.file(`${folderPrefix}/src/assets/images/${file}`, fs.readFileSync(full));
      }
    }
  }

  const brandFiles = [
    "public/assets/aistudio/probaho_2effb39a.png",
    "public/assets/aistudio/97579625_140228637580291_7350438005678538752_n_3ec9ea5a.jpg",
    "public/apple-touch-icon.png",
  ];
  for (const rel of brandFiles) {
    const full = path.resolve(ROOT, rel);
    if (full.startsWith(ROOT + path.sep) && fs.existsSync(full)) {
      zip.file(`${folderPrefix}/${rel}`, fs.readFileSync(full));
    }
  }
}

export async function buildWebsiteZipBuffer(_db?: PortalDatabase): Promise<Buffer> {
  const zip = new JSZip();
  const rootFolder = "dainik-fatickchari-probaho-website";

  zip.file(
    `${rootFolder}/package.json`,
    JSON.stringify(
      {
        name: "dainik-fatickchari-probaho-website",
        private: true,
        version: "1.0.0",
        scripts: {
          dev: "next dev --port 3000",
          build: "next build",
          start: "next start --port 3000",
          lint: "tsc --noEmit",
        },
        dependencies: {
          "@supabase/supabase-js": "^2.120.0",
          next: "^15.3.0",
          react: "^19.0.1",
          "react-dom": "^19.0.1",
        },
        devDependencies: {
          "@types/node": "^22.14.0",
          "@types/react": "^19.0.10",
          "@types/react-dom": "^19.0.4",
          typescript: "^5.8.0",
        },
      },
      null,
      2
    )
  );

  zip.file(
    `${rootFolder}/next.config.ts`,
    `import type { NextConfig } from "next";

const cspHeader = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://*.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' https: data: blob:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.googletagmanager.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "",
    NEXT_PUBLIC_SITE_URL:
      process.env.NEXT_PUBLIC_SITE_URL || process.env.VITE_SITE_URL || "https://probaho-news.vercel.app",
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: cspHeader,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
`
  );

  zip.file(
    `${rootFolder}/tsconfig.json`,
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["dom", "dom.iterable", "esnext"],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          esModuleInterop: true,
          module: "esnext",
          moduleResolution: "bundler",
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: "preserve",
          incremental: true,
          plugins: [{ name: "next" }],
          paths: {
            "@/*": ["./src/*"],
          },
        },
        include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
        exclude: ["node_modules"],
      },
      null,
      2
    )
  );

  zip.file(
    `${rootFolder}/.env.example`,
    `NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SITE_URL=https://probaho-news.vercel.app
NEXT_PUBLIC_GA_MEASUREMENT_ID=
REVALIDATE_SECRET=
`
  );

  const schemaSql = readProjectFile("supabase/schema.sql");
  if (schemaSql) {
    zip.file(`${rootFolder}/supabase/schema.sql`, schemaSql);
  }

  const readmeContent = readProjectFile("README.md");
  if (readmeContent) {
    zip.file(`${rootFolder}/README.md`, readmeContent);
  }

  // Single plain CSS stylesheet (globals.css)
  const portalCss = readProjectFile("src/styles/public-portal.css");
  zip.file(
    `${rootFolder}/src/app/globals.css`,
    `html,
body {
  margin: 0;
  padding: 0;
  background-color: #ffffff;
}

${portalCss}
`
  );

  // Supabase client for Next.js (NEXT_PUBLIC_*) with no-store fetch on server to avoid stale cache 404s
  zip.file(
    `${rootFolder}/src/lib/supabaseClient.ts`,
    `import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const serverNoStoreFetch: typeof fetch = (input, init) => {
  if (typeof window === "undefined") {
    return fetch(input, { ...init, cache: "no-store" });
  }
  return fetch(input, init);
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
      },
      global: {
        fetch: serverNoStoreFetch,
      },
    })
  : null;
`
  );

  let dataModule = readProjectFile("src/lib/publicPortalData.ts");
  if (dataModule) {
    dataModule = dataModule.replace(
      /try\s*\{\s*if\s*\(typeof import\.meta !== "undefined"\)[\s\S]*?\}\s*catch\s*\{[\s\S]*?\}/g,
      ""
    );
    zip.file(`${rootFolder}/src/lib/publicPortalData.ts`, dataModule);
  }

  // Next.js Root Layout with next/font/google, canonical metadataBase, and Organization/WebSite JSON-LD
  zip.file(
    `${rootFolder}/src/app/layout.tsx`,
    `import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Noto_Sans_Bengali } from "next/font/google";
import { getCanonicalSiteUrl, loadPublicPortalSnapshot, serializeJsonLd } from "../lib/publicPortalData";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["500", "600", "700"],
  variable: "--font-serif",
});

const notoSans = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

const siteUrl = getCanonicalSiteUrl();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e60000",
};

export async function generateMetadata(): Promise<Metadata> {
  let gscCode = (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "").trim();
  let resolvedSiteUrl = siteUrl;
  try {
    const snap = await loadPublicPortalSnapshot();
    if (snap.settings.google_site_verification) {
      gscCode = snap.settings.google_site_verification.trim();
    }
    resolvedSiteUrl = getCanonicalSiteUrl(snap.settings.site_url);
  } catch {
    // Use defaults
  }

  return {
    metadataBase: new URL(resolvedSiteUrl),
    title: {
      default: "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho",
      template: "%s — দৈনিক ফটিকছড়ি প্রবাহ",
    },
    description:
      "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সত্যনিষ্ঠ বাংলা অনলাইন সংবাদপত্র।",
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    verification: gscCode ? { google: gscCode } : undefined,
    alternates: {
      canonical: "/",
      types: {
        "application/rss+xml": \`\${resolvedSiteUrl}/rss.xml\`,
      },
    },
    icons: {
      icon: "/favicon.jpg",
      apple: "/apple-touch-icon.png",
    },
    openGraph: {
      title: "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho",
      description:
        "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সত্যনিষ্ঠ বাংলা অনলাইন সংবাদপত্র।",
      type: "website",
      locale: "bn_BD",
      siteName: "দৈনিক ফটিকছড়ি প্রবাহ",
      url: resolvedSiteUrl,
      images: [{ url: \`\${resolvedSiteUrl}/logo.png\`, alt: "দৈনিক ফটিকছড়ি প্রবাহ" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho",
      description:
        "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সত্যনিষ্ঠ বাংলা অনলাইন সংবাদপত্র।",
      images: [\`\${resolvedSiteUrl}/logo.png\`],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsMediaOrganization",
        "@id": \`\${siteUrl}/#organization\`,
        name: "দৈনিক ফটিকছড়ি প্রবাহ",
        alternateName: "Dainik Fatickchari Probaho",
        url: siteUrl,
        logo: {
          "@type": "ImageObject",
          url: \`\${siteUrl}/logo.png\`,
        },
      },
      {
        "@type": "WebSite",
        "@id": \`\${siteUrl}/#website\`,
        url: siteUrl,
        name: "দৈনিক ফটিকছড়ি প্রবাহ",
        inLanguage: "bn",
        publisher: { "@id": \`\${siteUrl}/#organization\` },
        potentialAction: {
          "@type": "SearchAction",
          target: \`\${siteUrl}/?q={search_term_string}\`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };

  return (
    <html lang="bn" className={\`\${hindSiliguri.variable} \${notoSans.variable}\`}>
      <head>
        <script
          async
          src="https://www.googletagmanager.com/gtm.js?id=GTM-P99CKMGB"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: \`window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date());\`,
          }}
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(organizationJsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
`
  );

  // Error, Global Error, and Not-Found UI boundaries (prevent white screens without streaming soft-404s)
  zip.file(
    `${rootFolder}/src/app/not-found.tsx`,
    `import Link from "next/link";

export default function RootNotFound() {
  return (
    <div className="fp-portal">
      <header className="fp-header">
        <div className="fp-wrap fp-header-inner">
          <div />
          <div className="fp-header-center">
            <Link href="/" className="fp-logo-link" aria-label="দৈনিক ফটিকছড়ি প্রবাহ">
              <img src="/logo.png" alt="দৈনিক ফটিকছড়ি প্রবাহ" className="fp-logo-img" />
            </Link>
          </div>
          <div />
        </div>
      </header>
      <main className="fp-wrap fp-main">
        <div className="fp-empty-state">
          <p className="fp-empty-title">সংবাদ বা পাতাটি খুঁজে পাওয়া যায়নি।</p>
          <div className="fp-empty-actions">
            <Link href="/" className="fp-empty-back-btn">
              ← প্রচ্ছদে ফিরে যান
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/error.tsx`,
    `"use client";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="fp-portal">
      <header className="fp-header">
        <div className="fp-wrap fp-header-inner">
          <div />
          <div className="fp-header-center">
            <a href="/" className="fp-logo-link" aria-label="দৈনিক ফটিকছড়ি প্রবাহ">
              <img src="/logo.png" alt="দৈনিক ফটিকছড়ি প্রবাহ" className="fp-logo-img" />
            </a>
          </div>
          <div />
        </div>
      </header>
      <main className="fp-wrap fp-main">
        <div className="fp-empty-state">
          <p className="fp-empty-title">
            সংবাদ লোড করতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে পুনরায় চেষ্টা করুন।
          </p>
          <div className="fp-empty-actions">
            <button type="button" onClick={() => reset()} className="fp-empty-back-btn">
              পুনরায় চেষ্টা করুন
            </button>
            <a href="/" className="fp-empty-back-btn fp-empty-back-btn--outline">
              প্রচ্ছদে ফিরে যান
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/global-error.tsx`,
    `"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="bn">
      <body>
        <div className="fp-portal">
          <main className="fp-wrap fp-main">
            <div className="fp-empty-state">
              <p className="fp-empty-title">
                ওয়েবসাইট লোড করতে সাময়িক সমস্যা হয়েছে।
              </p>
              <div className="fp-empty-actions">
                <button type="button" onClick={() => reset()} className="fp-empty-back-btn">
                  পুনরায় চেষ্টা করুন
                </button>
                <a href="/" className="fp-empty-back-btn fp-empty-back-btn--outline">
                  প্রচ্ছদে ফিরে যান
                </a>
              </div>
            </div>
          </main>
        </div>
      </body>
    </html>
  );
}
`
  );

  // Client interactive helpers for Next.js App Router pages
  zip.file(
    `${rootFolder}/src/components/public-portal/ViewCounter.tsx`,
    `"use client";

import { useEffect } from "react";
import { trackArticleReadAnalytics } from "../../lib/publicPortalData";

export function ViewCounter({ articleId }: { articleId: string }) {
  useEffect(() => {
    trackArticleReadAnalytics(articleId);
  }, [articleId]);

  return null;
}
`
  );

  zip.file(
    `${rootFolder}/src/components/public-portal/NextRetryReloadButton.tsx`,
    `"use client";

import { useRouter } from "next/navigation";

export function NextRetryReloadButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="fp-empty-back-btn"
    >
      পুনরায় চেষ্টা করুন
    </button>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/components/public-portal/NextAnalyticsBridge.tsx`,
    `"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { GoogleAnalyticsTracker } from "./GoogleAnalyticsTracker";

export function NextAnalyticsBridge({
  measurementId,
  article,
}: {
  measurementId?: string;
  article?: { id: string; title: string; category: string } | null;
}) {
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const qs = searchParams?.toString() || "";
  const fullPath = qs ? \`\${pathname}?\${qs}\` : pathname;
  const title = typeof document !== "undefined" ? document.title : "দৈনিক ফটিকছড়ি প্রবাহ";

  return (
    <GoogleAnalyticsTracker
      measurementId={measurementId}
      pagePath={fullPath}
      pageTitle={title}
      article={article}
    />
  );
}
`
  );

  // Client-compatible UI components for Next.js
  const portalClientFiles = [
    "src/components/public-portal/PortalPhoto.tsx",
    "src/components/public-portal/PortalAdSlot.tsx",
    "src/components/public-portal/HeroSlider.tsx",
    "src/components/public-portal/EPaperPageView.tsx",
    "src/components/public-portal/PortalClientGuards.tsx",
    "src/components/public-portal/ArticleShareBar.tsx",
    "src/components/public-portal/GoogleAnalyticsTracker.tsx",
  ];
  for (const rel of portalClientFiles) {
    let content = readProjectFile(rel);
    if (content) {
      if (rel.endsWith("GoogleAnalyticsTracker.tsx")) {
        content = content.replace(
          /try\s*\{\s*if\s*\(typeof import\.meta !== "undefined"\)[\s\S]*?\}\s*catch\s*\{[\s\S]*?\}/g,
          ""
        );
      }
      zip.file(`${rootFolder}/${rel}`, `"use client";\n\n${content}`);
    }
  }

  zip.file(
    `${rootFolder}/src/components/public-portal/NextEPaperClientBridge.tsx`,
    `"use client";

import { useRouter } from "next/navigation";
import { PublicArticle, PublicSettings } from "../../lib/publicPortalData";
import { EPaperPageView } from "./EPaperPageView";

export function NextEPaperClientBridge({
  articles,
  selectedDate,
  settings,
}: {
  articles: PublicArticle[];
  selectedDate: string;
  settings: PublicSettings;
}) {
  const router = useRouter();
  return (
    <EPaperPageView
      articles={articles}
      selectedDate={selectedDate}
      settings={settings}
      onNavigate={(href) => router.push(href)}
    />
  );
}
`
  );

  // Next.js PortalShell (Server-compatible links with native <a> navigation)
  zip.file(
    `${rootFolder}/src/components/public-portal/PortalShell.tsx`,
    `import React, { Suspense } from "react";
import {
  buildWhatsAppHref,
  formatBanglaBongabdoDate,
  formatDhakaDisplayDate,
  getSafeLink,
  parseCategoriesList,
  PublicSettings,
} from "../../lib/publicPortalData";
import { NextAnalyticsBridge } from "./NextAnalyticsBridge";
import { PortalClientGuards } from "./PortalClientGuards";

interface PortalShellProps {
  settings: PublicSettings;
  activeNav: string;
  initialQuery?: string;
  analyticsArticle?: { id: string; title: string; category: string } | null;
  children: React.ReactNode;
}

export function PortalShell({
  settings,
  activeNav,
  initialQuery = "",
  analyticsArticle = null,
  children,
}: PortalShellProps) {
  const todayLabel = formatDhakaDisplayDate();
  const bongabdoLabel = formatBanglaBongabdoDate();
  const navCategories = parseCategoriesList(settings.categories);
  const safeFacebook = getSafeLink(settings.facebook);
  const whatsappHref = buildWhatsAppHref(settings.whatsapp || settings.phone);
  const footerQuickCats = navCategories.slice(0, 3);

  return (
    <div id="portal-top" className="fp-portal">
      <header className="fp-header fp-no-print">
        <div className="fp-wrap fp-header-inner">
          <div className="fp-header-date-col">
            <p className="fp-header-date-line">{todayLabel}</p>
            <p className="fp-header-bongabdo">{bongabdoLabel}</p>
          </div>

          <div className="fp-header-center">
            <a href="/" className="fp-logo-link" aria-label="দৈনিক ফটিকছড়ি প্রবাহ">
              <img
                src="/logo.png"
                alt="দৈনিক ফটিকছড়ি প্রবাহ"
                draggable={false}
                className="fp-logo-img"
              />
            </a>
          </div>

          <div className="fp-header-right">
            <form action="/" method="GET" className="fp-search-form" role="search">
              <input
                type="search"
                name="q"
                defaultValue={initialQuery}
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
              className={\`fp-epaper-header-btn \${activeNav === "ই-পেপার" ? "fp-epaper-header-btn--active" : ""}\`}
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

      <nav className="fp-nav fp-no-print" aria-label="প্রধান মেনু">
        <div className="fp-wrap fp-nav-list">
          <a
            href="/"
            className={\`fp-nav-link \${activeNav === "প্রচ্ছদ" ? "fp-nav-link--active" : ""}\`}
          >
            প্রচ্ছদ
          </a>
          {navCategories.map((cat) => (
            <a
              key={cat}
              href={\`/?c=\${encodeURIComponent(cat)}\`}
              className={\`fp-nav-link \${activeNav === cat ? "fp-nav-link--active" : ""}\`}
            >
              {cat}
            </a>
          ))}
        </div>
      </nav>

      {children}

      <footer className="fp-footer fp-no-print">
        <div className="fp-wrap fp-footer-main">
          <a href="/" className="fp-footer-brand" aria-label="দৈনিক ফটিকছড়ি প্রবাহ">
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
            {[settings.address, settings.phone ? \`ফোন: \${settings.phone}\` : "", settings.email].some(
              Boolean
            ) ? (
              <p className="fp-footer-credit-line">
                {[settings.address, settings.phone ? \`ফোন: \${settings.phone}\` : "", settings.email]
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
                href={\`mailto:\${settings.email}\`}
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
              <a href="/">প্রচ্ছদ</a>
              {footerQuickCats.map((cat) => (
                <a key={cat} href={\`/?c=\${encodeURIComponent(cat)}\`}>
                  {cat}
                </a>
              ))}
              <a href="/epaper">ই-পেপার</a>
            </div>

            <div className="fp-footer-legal">
              <span className="fp-footer-copy">স্বত্ব © ২০২৬ দৈনিক ফটিকছড়ি প্রবাহ</span>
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

      <Suspense fallback={null}>
        <NextAnalyticsBridge
          measurementId={settings.ga_measurement_id}
          article={analyticsArticle}
        />
      </Suspense>
      <PortalClientGuards />
    </div>
  );
}
`
  );

  // Server-rendered Next.js pages (force-dynamic so newly published stories are live immediately without redeploying)
  zip.file(
    `${rootFolder}/src/components/public-portal/NextHomeClientBridge.tsx`,
    `"use client";

import { useRouter } from "next/navigation";
import { PublicPortalSnapshot } from "../../lib/publicPortalData";
import { PublicHomeView } from "./PublicHomeView";

export function NextHomeClientBridge({
  snapshot,
  categoryFilter,
  searchQuery,
}: {
  snapshot: PublicPortalSnapshot;
  categoryFilter: string;
  searchQuery: string;
}) {
  const router = useRouter();
  return (
    <PublicHomeView
      snapshot={snapshot}
      categoryFilter={categoryFilter}
      searchQuery={searchQuery}
      onNavigate={(href) => router.push(href)}
      onRetry={() => router.refresh()}
    />
  );
}
`
  );

  const homeViewContent = readProjectFile("src/components/public-portal/PublicHomeView.tsx");
  if (homeViewContent) {
    zip.file(
      `${rootFolder}/src/components/public-portal/PublicHomeView.tsx`,
      `"use client";\n\n${homeViewContent}`
    );
  }

  zip.file(
    `${rootFolder}/src/app/page.tsx`,
    `import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  extractArticleIdFromInput,
  getArticlePermalinkPath,
  isValidArticleId,
  loadPublicPortalSnapshot,
} from "../lib/publicPortalData";
import { PortalShell } from "../components/public-portal/PortalShell";
import { NextHomeClientBridge } from "../components/public-portal/NextHomeClientBridge";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; q?: string }>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const cat = (sp.c || "").trim();
  const q = (sp.q || "").trim();
  if (cat) {
    return {
      title: cat,
      alternates: { canonical: \`/?c=\${encodeURIComponent(cat)}\` },
    };
  }
  if (q) {
    return {
      title: \`খোঁজার ফলাফল: \${q}\`,
      robots: { index: false, follow: true },
    };
  }
  return { alternates: { canonical: "/" } };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; q?: string; id?: string; p?: string; news?: string }>;
}) {
  const sp = await searchParams;
  const legacyIdRaw = sp.id || sp.p || sp.news;
  const legacyClean = legacyIdRaw ? extractArticleIdFromInput(legacyIdRaw) : null;
  if (legacyClean && isValidArticleId(legacyClean)) {
    redirect(getArticlePermalinkPath(legacyClean));
  }

  const categoryFilter = (sp.c || "").trim();
  const searchQuery = (sp.q || "").trim();
  const snapshot = await loadPublicPortalSnapshot();
  const activeNav = categoryFilter || (searchQuery ? "" : "প্রচ্ছদ");

  return (
    <PortalShell
      settings={snapshot.settings}
      activeNav={activeNav}
      initialQuery={searchQuery}
    >
      <NextHomeClientBridge
        snapshot={snapshot}
        categoryFilter={categoryFilter}
        searchQuery={searchQuery}
      />
    </PortalShell>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/news/page.tsx`,
    `import { redirect } from "next/navigation";
import {
  extractArticleIdFromInput,
  getArticlePermalinkPath,
  isValidArticleId,
} from "../../lib/publicPortalData";

export const dynamic = "force-dynamic";

export default async function NewsIndexRedirect({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; p?: string; news?: string }>;
}) {
  const sp = await searchParams;
  const raw = sp.id || sp.p || sp.news;
  const clean = raw ? extractArticleIdFromInput(raw) : null;
  if (clean && isValidArticleId(clean)) {
    redirect(getArticlePermalinkPath(clean));
  }
  redirect("/");
}
`
  );

  zip.file(
    `${rootFolder}/src/app/news/[id]/not-found.tsx`,
    `import Link from "next/link";

export default function ArticleNotFound() {
  return (
    <div className="fp-portal">
      <header className="fp-header">
        <div className="fp-wrap fp-header-inner">
          <div />
          <div className="fp-header-center">
            <Link href="/" className="fp-logo-link" aria-label="দৈনিক ফটিকছড়ি প্রবাহ">
              <img src="/logo.png" alt="দৈনিক ফটিকছড়ি প্রবাহ" className="fp-logo-img" />
            </Link>
          </div>
          <div />
        </div>
      </header>
      <main className="fp-wrap fp-main">
        <div className="fp-empty-state">
          <p className="fp-empty-title">সংবাদটি খুঁজে পাওয়া যায়নি বা অপসারিত হয়েছে।</p>
          <div className="fp-empty-actions">
            <Link href="/" className="fp-empty-back-btn">
              ← প্রচ্ছদে ফিরে যান
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/news/[id]/error.tsx`,
    `"use client";

export default function ArticleRouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="fp-portal">
      <header className="fp-header">
        <div className="fp-wrap fp-header-inner">
          <div />
          <div className="fp-header-center">
            <a href="/" className="fp-logo-link" aria-label="দৈনিক ফটিকছড়ি প্রবাহ">
              <img src="/logo.png" alt="দৈনিক ফটিকছড়ি প্রবাহ" className="fp-logo-img" />
            </a>
          </div>
          <div />
        </div>
      </header>
      <main className="fp-wrap fp-main">
        <div className="fp-empty-state">
          <p className="fp-empty-title">
            সংবাদটি লোড করতে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।
          </p>
          <div className="fp-empty-actions">
            <button type="button" onClick={() => reset()} className="fp-empty-back-btn">
              পুনরায় চেষ্টা করুন
            </button>
            <a href="/" className="fp-empty-back-btn fp-empty-back-btn--outline">
              প্রচ্ছদে ফিরে যান
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/news/[id]/page.tsx`,
    `import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  extractArticleIdFromInput,
  formatDhakaDisplayDate,
  formatRelativeBanglaTime,
  getArticleCanonicalUrl,
  getArticlePermalinkPath,
  getCanonicalSiteUrl,
  getDhakaDateKey,
  getExcerpt,
  loadPublicPortalSnapshot,
  loadSinglePublicArticleDetailed,
  parseArticleTagsList,
  serializeJsonLd,
  toAbsolutePublicUrl,
} from "../../../lib/publicPortalData";
import { PortalShell } from "../../../components/public-portal/PortalShell";
import { PortalPhoto } from "../../../components/public-portal/PortalPhoto";
import { PortalAdSlot } from "../../../components/public-portal/PortalAdSlot";
import { ViewCounter } from "../../../components/public-portal/ViewCounter";
import { ArticleShareBar } from "../../../components/public-portal/ArticleShareBar";
import { NextRetryReloadButton } from "../../../components/public-portal/NextRetryReloadButton";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const cleanId = extractArticleIdFromInput(id) || id;
  const [{ article, status }, snapshot] = await Promise.all([
    loadSinglePublicArticleDetailed(cleanId),
    loadPublicPortalSnapshot(),
  ]);

  if (!article) {
    return {
      title:
        status === "db_error" || status === "not_configured"
          ? "সংবাদ লোড করা যায়নি"
          : "সংবাদ পাওয়া যায়নি",
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = getCanonicalSiteUrl(snapshot.settings.site_url);
  const canonicalUrl = getArticleCanonicalUrl(article.id, snapshot.settings.site_url);
  const description = getExcerpt(article.body, 155);
  const publishedTime = article.published_at || article.created_at;
  const modifiedTime = article.updated_at || publishedTime;
  const absImage = toAbsolutePublicUrl(article.image_url, siteUrl) || \`\${siteUrl}/logo.png\`;
  const articleTags = parseArticleTagsList(article.tags);
  const seoKeywords = Array.from(
    new Set([
      ...articleTags,
      article.category,
      "ফটিকছড়ি",
      "চট্টগ্রাম",
      "বাংলা সংবাদ",
      "দৈনিক ফটিকছড়ি প্রবাহ",
    ])
  );

  return {
    title: article.title,
    description,
    keywords: seoKeywords,
    alternates: {
      canonical: canonicalUrl,
    },
    authors: [{ name: "নিজস্ব প্রতিবেদক" }],
    openGraph: {
      title: article.title,
      description,
      type: "article",
      url: canonicalUrl,
      siteName: "দৈনিক ফটিকছড়ি প্রবাহ",
      locale: "bn_BD",
      publishedTime,
      modifiedTime,
      section: article.category,
      tags: seoKeywords.slice(0, 10),
      authors: ["নিজস্ব প্রতিবেদক"],
      images: [{ url: absImage, alt: article.title }],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      images: [absImage],
    },
  };
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cleanId = extractArticleIdFromInput(id) || id;
  const [lookup, snapshot] = await Promise.all([
    loadSinglePublicArticleDetailed(cleanId),
    loadPublicPortalSnapshot(),
  ]);

  if (lookup.status === "db_error" || lookup.status === "not_configured") {
    return (
      <PortalShell settings={snapshot.settings} activeNav="প্রচ্ছদ">
        <main className="fp-wrap fp-main">
          <div className="fp-empty-state">
            <p className="fp-empty-title">
              সংযোগ সমস্যার কারণে সংবাদটি লোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।
            </p>
            <div className="fp-empty-actions">
              <NextRetryReloadButton />
              <a href="/" className="fp-empty-back-btn fp-empty-back-btn--outline">
                প্রচ্ছদে ফিরে যান
              </a>
            </div>
          </div>
        </main>
      </PortalShell>
    );
  }

  const article = lookup.article;
  if (!article) {
    notFound();
  }

  const siteUrl = getCanonicalSiteUrl(snapshot.settings.site_url);
  const canonicalUrl = getArticleCanonicalUrl(article.id, snapshot.settings.site_url);
  const absImage = toAbsolutePublicUrl(article.image_url, siteUrl) || \`\${siteUrl}/logo.png\`;
  const publishedIso = article.published_at || article.created_at;
  const modifiedIso = article.updated_at || publishedIso;

  const currentIdx = snapshot.articles.findIndex(
    (a) => String(a.id) === String(article.id)
  );
  const prevArticle =
    currentIdx >= 0
      ? currentIdx + 1 < snapshot.articles.length
        ? snapshot.articles[currentIdx + 1]
        : null
      : snapshot.articles[0] || null;
  const nextArticle =
    currentIdx >= 0
      ? currentIdx - 1 >= 0
        ? snapshot.articles[currentIdx - 1]
        : null
      : snapshot.articles[1] || null;

  const others = snapshot.articles.filter((a) => String(a.id) !== String(article.id));
  const sameCategory = others.filter((a) => a.category === article.category);
  const differentCategory = others.filter((a) => a.category !== article.category);
  const related = [...sameCategory, ...differentCategory].slice(0, 4);

  const paragraphs = article.body
    .split(/\\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const articleTags = parseArticleTagsList(article.tags);
  const seoKeywords = Array.from(
    new Set([
      ...articleTags,
      article.category,
      "ফটিকছড়ি",
      "চট্টগ্রাম",
      "বাংলা সংবাদ",
      "দৈনিক ফটিকছড়ি প্রবাহ",
    ])
  );

  const newsArticleJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": canonicalUrl,
        },
        headline: article.title,
        description: getExcerpt(article.body, 155),
        keywords: seoKeywords.join(", "),
        image: [absImage],
        datePublished: publishedIso,
        dateModified: modifiedIso,
        articleSection: article.category,
        inLanguage: "bn",
        author: {
          "@type": "Person",
          name: "নিজস্ব প্রতিবেদক",
        },
        publisher: {
          "@type": "NewsMediaOrganization",
          name: "দৈনিক ফটিকছড়ি প্রবাহ",
          url: siteUrl,
          logo: {
            "@type": "ImageObject",
            url: \`\${siteUrl}/logo.png\`,
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "প্রচ্ছদ",
            item: siteUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: article.category,
            item: \`\${siteUrl}/?c=\${encodeURIComponent(article.category)}\`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: article.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <PortalShell
      settings={snapshot.settings}
      activeNav={article.category}
      analyticsArticle={{ id: article.id, title: article.title, category: article.category }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(newsArticleJsonLd) }}
      />
      <ViewCounter articleId={article.id} />

      <main className="fp-article-wrap">
        <h1 className="fp-article-title">{article.title}</h1>

        <div className="fp-article-byline">
          <p className="fp-article-reporter">
            নিজস্ব প্রতিবেদক ·{" "}
            <a
              href={\`/?c=\${encodeURIComponent(article.category)}\`}
              className="fp-article-cat"
            >
              {article.category}
            </a>
          </p>
          <p className="fp-article-meta">
            {formatDhakaDisplayDate(getDhakaDateKey(publishedIso))} ·{" "}
            {formatRelativeBanglaTime(publishedIso)}
          </p>
        </div>

        {article.image_url ? (
          <div className="fp-article-photo">
            <PortalPhoto src={article.image_url} alt={article.title} eager />
          </div>
        ) : (
          <div className="fp-article-photo fp-article-photo--fallback" aria-hidden="true">
            <img src="/logo.png" alt="" draggable={false} className="fp-article-fallback-logo" />
            <span className="fp-article-fallback-caption">
              {article.category} · দৈনিক ফটিকছড়ি প্রবাহ
            </span>
          </div>
        )}

        <article className="fp-article-body">
          {paragraphs.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </article>

        <div className="fp-article-footer-row">
          <div className="fp-article-topics">
            <span className="fp-article-topics-label">বিষয়:</span>
            <a
              href={\`/?c=\${encodeURIComponent(article.category)}\`}
              className="fp-topic-chip"
            >
              {article.category}
            </a>
            <a href="/" className="fp-topic-chip">
              সর্বশেষ সংবাদ
            </a>
            {articleTags.map((tag) => (
              <a
                key={tag}
                href={\`/?q=\${encodeURIComponent(tag)}\`}
                className="fp-topic-chip"
              >
                #{tag}
              </a>
            ))}
          </div>

          <ArticleShareBar
            title={article.title}
            articleId={article.id}
            siteUrl={snapshot.settings.site_url}
          />
        </div>

        <PortalAdSlot ad={snapshot.ads.article} wrapped />

        {(prevArticle || nextArticle) && (
          <nav className="fp-prev-next" aria-label="পূর্ববর্তী ও পরবর্তী সংবাদ">
            {prevArticle ? (
              <a
                href={getArticlePermalinkPath(prevArticle.id)}
                className="fp-prev-next-item"
              >
                <span className="fp-prev-next-label">‹ পূর্ববর্তী সংবাদ</span>
                <span className="fp-prev-next-title">{prevArticle.title}</span>
              </a>
            ) : (
              <div />
            )}

            {nextArticle ? (
              <a
                href={getArticlePermalinkPath(nextArticle.id)}
                className="fp-prev-next-item fp-prev-next-item--right"
              >
                <span className="fp-prev-next-label">পরবর্তী সংবাদ ›</span>
                <span className="fp-prev-next-title">{nextArticle.title}</span>
              </a>
            ) : (
              <div />
            )}
          </nav>
        )}

        {related.length > 0 && (
          <section className="fp-sec">
            <h2 className="fp-sec-heading">
              <span>আরও পড়ুন</span>
              <span className="fp-sec-arrow" aria-hidden="true">»</span>
            </h2>
            <div className="fp-grid-4">
              {related.map((item) => (
                <article key={item.id} className="fp-card">
                  <a
                    href={getArticlePermalinkPath(item.id)}
                    className="fp-photo-box fp-ratio-16-10"
                  >
                    <PortalPhoto src={item.image_url} alt={item.title} />
                  </a>
                  <h3 className="fp-card-title">
                    <a href={getArticlePermalinkPath(item.id)}>{item.title}</a>
                  </h3>
                  <p className="fp-meta-time">{formatRelativeBanglaTime(item.created_at)}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </PortalShell>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/news/[id]/[...slug]/page.tsx`,
    `import NewsDetailPage, { generateMetadata } from "../page";

export const dynamic = "force-dynamic";
export { generateMetadata };

export default function NewsDetailWithSlugPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return <NewsDetailPage params={params} />;
}
`
  );

  zip.file(
    `${rootFolder}/src/app/article/[id]/page.tsx`,
    `import { redirect } from "next/navigation";
import { extractArticleIdFromInput, getArticlePermalinkPath } from "../../../lib/publicPortalData";

export const dynamic = "force-dynamic";

export default async function LegacyArticleRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cleanId = extractArticleIdFromInput(id) || id;
  redirect(getArticlePermalinkPath(cleanId));
}
`
  );

  zip.file(
    `${rootFolder}/src/app/epaper/page.tsx`,
    `import type { Metadata } from "next";
import {
  getDhakaTodayIso,
  loadPublicPortalSnapshot,
} from "../../lib/publicPortalData";
import { PortalShell } from "../../components/public-portal/PortalShell";
import { NextEPaperClientBridge } from "../../components/public-portal/NextEPaperClientBridge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ই-পেপার",
  description:
    "দৈনিক ফটিকছড়ি প্রবাহ ডিজিটাল ই-পেপার সংস্করণ — ফটিকছড়ি ও চট্টগ্রামের সংবাদ।",
  alternates: {
    canonical: "/epaper",
  },
};

export default async function EPaperPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const sp = await searchParams;
  const activeDate = (sp.d || "").trim() || getDhakaTodayIso();
  const snapshot = await loadPublicPortalSnapshot();

  return (
    <PortalShell settings={snapshot.settings} activeNav="ই-পেপার">
      <NextEPaperClientBridge
        articles={snapshot.articles}
        selectedDate={activeDate}
        settings={snapshot.settings}
      />
    </PortalShell>
  );
}
`
  );

  // SEO: robots.ts, dynamic sitemap.ts, Google News XML sitemap, and token-verified revalidate endpoint
  zip.file(
    `${rootFolder}/src/app/robots.ts`,
    `import type { MetadataRoute } from "next";
import { getCanonicalSiteUrl } from "../lib/publicPortalData";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getCanonicalSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/news/", "/epaper"],
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: [\`\${siteUrl}/sitemap.xml\`, \`\${siteUrl}/news-sitemap.xml\`, \`\${siteUrl}/rss.xml\`],
  };
}
`
  );

  zip.file(
    `${rootFolder}/src/app/sitemap.ts`,
    `import type { MetadataRoute } from "next";
import { getArticleCanonicalUrl, getCanonicalSiteUrl } from "../lib/publicPortalData";
import { supabase } from "../lib/supabaseClient";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getCanonicalSiteUrl();
  const entries: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      lastModified: new Date(),
      changeFrequency: "always",
      priority: 1.0,
    },
    {
      url: \`\${siteUrl}/epaper\`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  if (!supabase) {
    return entries;
  }

  try {
    const { data, error } = await supabase
      .from("articles")
      .select("id,updated_at,created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(1000);

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (!row.id) continue;
        entries.push({
          url: getArticleCanonicalUrl(String(row.id)),
          lastModified: new Date(row.updated_at || row.created_at || Date.now()),
          changeFrequency: "weekly",
          priority: 0.9,
        });
      }
    }
  } catch {
    // Return base entries cleanly if DB is temporarily unreachable
  }

  return entries;
}
`
  );

  zip.file(
    `${rootFolder}/src/app/news-sitemap.xml/route.ts`,
    `import { NextResponse } from "next/server";
import { getArticleCanonicalUrl } from "../../lib/publicPortalData";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const cutoffIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  let rows: Array<{ id: string | number; title: string; published_at?: string | null; created_at: string }> = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("articles")
        .select("id,title,published_at,created_at")
        .eq("status", "published")
        .gte("created_at", cutoffIso)
        .order("created_at", { ascending: false })
        .limit(500);
      if (!error && Array.isArray(data) && data.length > 0) {
        rows = data;
      } else {
        const fallback = await supabase
          .from("articles")
          .select("id,title,published_at,created_at")
          .eq("status", "published")
          .order("created_at", { ascending: false })
          .limit(50);
        if (!fallback.error && Array.isArray(fallback.data)) {
          rows = fallback.data;
        }
      }
    } catch {
      rows = [];
    }
  }

  const urlsXml = rows
    .map((item) => {
      const loc = escapeXml(getArticleCanonicalUrl(String(item.id)));
      const pubIso = escapeXml(new Date(item.published_at || item.created_at).toISOString());
      const title = escapeXml(item.title.trim());
      return [
        "  <url>",
        \`    <loc>\${loc}</loc>\`,
        "    <news:news>",
        "      <news:publication>",
        "        <news:name>দৈনিক ফটিকছড়ি প্রবাহ</news:name>",
        "        <news:language>bn</news:language>",
        "      </news:publication>",
        \`      <news:publication_date>\${pubIso}</news:publication_date>\`,
        \`      <news:title>\${title}</news:title>\`,
        "    </news:news>",
        "  </url>",
      ].join("\\n");
    })
    .join("\\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    urlsXml,
    "</urlset>",
  ].join("\\n");

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
`
  );

  zip.file(
    `${rootFolder}/src/app/rss.xml/route.ts`,
    `import { NextResponse } from "next/server";
import { getArticleCanonicalUrl, getCanonicalSiteUrl, getExcerpt } from "../../lib/publicPortalData";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const siteUrl = getCanonicalSiteUrl();
  let rows: Array<{
    id: string | number;
    title: string;
    body?: string;
    category?: string;
    published_at?: string | null;
    created_at: string;
  }> = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("articles")
        .select("id,title,body,category,published_at,created_at")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100);
      if (!error && Array.isArray(data)) {
        rows = data;
      }
    } catch {
      rows = [];
    }
  }

  const itemsXml = rows
    .map((item) => {
      const link = escapeXml(getArticleCanonicalUrl(String(item.id), siteUrl));
      const pubDate = escapeXml(new Date(item.published_at || item.created_at).toUTCString());
      const desc = escapeXml(getExcerpt(String(item.body || ""), 220));
      return [
        "    <item>",
        \`      <title>\${escapeXml(item.title.trim())}</title>\`,
        \`      <link>\${link}</link>\`,
        \`      <guid isPermaLink="true">\${link}</guid>\`,
        \`      <pubDate>\${pubDate}</pubDate>\`,
        \`      <category>\${escapeXml(String(item.category || "সংবাদ"))}</category>\`,
        \`      <description>\${desc}</description>\`,
        "    </item>",
      ].join("\\n");
    })
    .join("\\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho</title>",
    \`    <link>\${escapeXml(siteUrl)}</link>\`,
    "    <description>ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সর্বশেষ বাংলা সংবাদ</description>",
    "    <language>bn</language>",
    \`    <atom:link href="\${escapeXml(siteUrl)}/rss.xml" rel="self" type="application/rss+xml" />\`,
    itemsXml,
    "  </channel>",
    "</rss>",
  ].join("\\n");

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
`
  );

  zip.file(
    `${rootFolder}/src/app/api/revalidate/route.ts`,
    `import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { extractArticleIdFromInput, getArticlePermalinkPath, isValidArticleId } from "../../../lib/publicPortalData";

function verifySecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const expected = (process.env.REVALIDATE_SECRET || "").trim();
  if (!expected) {
    return NextResponse.json(
      { ok: false, error: "Revalidation endpoint is not configured." },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const headerSecret = (req.headers.get("x-revalidate-secret") || bearer).trim();

  if (!headerSecret || !verifySecret(headerSecret, expected)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let articleId: string | null = null;
  try {
    const body = (await req.json()) as { articleId?: string };
    const clean = body?.articleId ? extractArticleIdFromInput(String(body.articleId)) : null;
    if (clean && isValidArticleId(clean)) {
      articleId = clean;
    }
  } catch {
    // Allow empty JSON body
  }

  revalidatePath("/", "layout");
  revalidatePath("/epaper");
  revalidatePath("/sitemap.xml");
  if (articleId) {
    revalidatePath(getArticlePermalinkPath(articleId));
  }

  return NextResponse.json({ ok: true, revalidatedAt: new Date().toISOString(), articleId });
}
`
  );

  // Copy logo, favicon, and apple-touch-icon into Next.js public/
  const publicMap: Array<[string, string]> = [
    ["public/logo.png", "public/logo.png"],
    [
      "public/assets/aistudio/97579625_140228637580291_7350438005678538752_n_3ec9ea5a.jpg",
      "public/favicon.jpg",
    ],
    ["public/apple-touch-icon.png", "public/apple-touch-icon.png"],
    ["public/googlef10222a747bd1f99.html", "public/googlef10222a747bd1f99.html"],
  ];
  for (const [srcRel, destRel] of publicMap) {
    const full = path.resolve(ROOT, srcRel);
    if (full.startsWith(ROOT + path.sep) && fs.existsSync(full)) {
      zip.file(`${rootFolder}/${destRel}`, fs.readFileSync(full));
    }
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

export async function buildAdminZipBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  const rootFolder = "dainik-fatickchari-probaho-admin-panel";

  zip.file(
    `${rootFolder}/package.json`,
    JSON.stringify(
      {
        name: "dainik-fatickchari-probaho-admin-pwa",
        private: true,
        version: "1.0.0",
        scripts: {
          dev: "next dev --port 3001",
          build: "next build",
          start: "next start --port 3001",
          lint: "next lint",
        },
        dependencies: {
          "@supabase/supabase-js": "^2.120.0",
          firebase: "^13.5.0",
          next: "^15.3.0",
          react: "^19.0.1",
          "react-dom": "^19.0.1",
        },
        devDependencies: {
          "@types/node": "^22.14.0",
          "@types/react": "^19.0.10",
          "@types/react-dom": "^19.0.4",
          typescript: "^5.8.0",
        },
      },
      null,
      2
    )
  );

  zip.file(
    `${rootFolder}/next.config.ts`,
    `import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "",
  },
};

export default nextConfig;
`
  );

  zip.file(
    `${rootFolder}/tsconfig.json`,
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["dom", "dom.iterable", "esnext"],
          allowJs: true,
          skipLibCheck: true,
          strict: true,
          noEmit: true,
          esModuleInterop: true,
          module: "esnext",
          moduleResolution: "bundler",
          resolveJsonModule: true,
          isolatedModules: true,
          jsx: "preserve",
          incremental: true,
          plugins: [{ name: "next" }],
          paths: {
            "@/*": ["./src/*"],
          },
        },
        include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
        exclude: ["node_modules"],
      },
      null,
      2
    )
  );

  zip.file(
    `${rootFolder}/.env.example`,
    `# Supabase Client Config (never expose SUPABASE_SERVICE_ROLE_KEY in client code)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
`
  );

  const readmeContent = readProjectFile("README.md");
  if (readmeContent) {
    zip.file(`${rootFolder}/README.md`, readmeContent);
  }

  const schemaSql = readProjectFile("supabase/schema.sql");
  if (schemaSql) {
    zip.file(`${rootFolder}/supabase/schema.sql`, schemaSql);
  }

  // Next.js App Router files
  zip.file(
    `${rootFolder}/src/app/manifest.ts`,
    `import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ফটিকছড়ি প্রবাহ অ্যাডমিন",
    short_name: "অ্যাডমিন",
    description: "দৈনিক ফটিকছড়ি প্রবাহ সংবাদ পোর্টালের মোবাইল অ্যাডমিন অ্যাপ",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: "#e60000",
    background_color: "#e60000",
    lang: "bn",
    icons: [
      {
        src: "/pwa-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
`
  );

  zip.file(
    `${rootFolder}/src/app/layout.tsx`,
    `import type { Metadata, Viewport } from "next";
import { Hind_Siliguri, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind",
});

const notoSansBengali = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e60000",
};

export const metadata: Metadata = {
  title: "ফটিকছড়ি প্রবাহ অ্যাডমিন",
  description: "দৈনিক ফটিকছড়ি প্রবাহ সংবাদ পোর্টালের মোবাইল অ্যাডমিন অ্যাপ",
  robots: {
    index: false,
    follow: false,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "অ্যাডমিন",
  },
  icons: {
    icon: "/assets/aistudio/97579625_140228637580291_7350438005678538752_n_3ec9ea5a.jpg",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={\`\${notoSansBengali.variable} \${hindSiliguri.variable}\`}>
      <body>{children}</body>
    </html>
  );
}
`
  );

  zip.file(
    `${rootFolder}/src/app/page.tsx`,
    `import { MobileAdminApp } from "../components/mobile-admin/MobileAdminApp";

export default function AdminHomePage() {
  return <MobileAdminApp />;
}
`
  );

  const cssContent = readProjectFile("src/styles/mobile-admin.css");
  zip.file(
    `${rootFolder}/src/app/globals.css`,
    `html,
body {
  margin: 0;
  padding: 0;
  background-color: #f5f5f7;
}

${cssContent}
`
  );

  // Next.js Supabase client using NEXT_PUBLIC_* env vars
  zip.file(
    `${rootFolder}/src/lib/supabaseClient.ts`,
    `import { createClient, SupabaseClient } from "@supabase/supabase-js";

export interface AdminArticle {
  id: string;
  title: string;
  body: string;
  category: string;
  tags?: string | null;
  image_url: string | null;
  status: "draft" | "published";
  views?: number | null;
  readers?: number | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminDailyStat {
  day: string;
  views: number;
  readers: number;
  updated_at?: string;
}

export type AdminAdSlot = "top" | "mid" | "mid2" | "article" | "side" | "side2";

export interface AdminAd {
  slot: AdminAdSlot;
  active: boolean;
  image_url: string | null;
  title?: string;
  subtitle?: string;
  cta_text?: string;
  width: number | null;
  height: number | null;
  link: string;
  updated_at?: string;
}

export interface AdminSettings {
  id: string;
  ticker: string;
  trending: string;
  categories?: string;
  about: string;
  editor: string;
  address: string;
  email: string;
  phone: string;
  whatsapp?: string;
  facebook: string;
  ga_measurement_id?: string | null;
  ga_property_id?: string | null;
  site_url?: string | null;
  updated_at?: string;
}

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
`
  );

  const gaLibFiles = [
    "src/lib/googleAnalyticsAuth.ts",
    "src/lib/googleAnalyticsApi.ts",
    "src/lib/newsImportParser.ts",
  ];
  for (const rel of gaLibFiles) {
    const content = readProjectFile(rel);
    if (content) {
      zip.file(
        `${rootFolder}/${rel}`,
        rel.endsWith("Auth.ts") ? `"use client";\n\n${content}` : content
      );
    }
  }

  const importApiContent = readProjectFile("api/import-news.ts");
  if (importApiContent) {
    zip.file(
      `${rootFolder}/src/app/api/import-news/route.ts`,
      `import { NextRequest, NextResponse } from "next/server";

${importApiContent
  .replace(/export default async function handler\([\s\S]*$/m, "")
  .trim()}

export async function POST(req: NextRequest) {
  let payload: Record<string, unknown> = {};
  try {
    payload = (await req.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  let statusCode = 200;
  let responseBody: unknown = { ok: false, error: "Import error" };
  const headers: Record<string, string> = {};

  const fakeRes = {
    status(code: number) {
      statusCode = code;
      return fakeRes;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    json(data: unknown) {
      responseBody = data;
    },
  };

  await (async function runHandler(bodyObj: Record<string, unknown>) {
    const rawUrl = String(bodyObj.url || "").trim();
    if (!rawUrl) {
      fakeRes.status(400).json({ ok: false, error: "একটি বৈধ লিংক দিন।" });
      return;
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(rawUrl);
    } catch {
      fakeRes.status(400).json({ ok: false, error: "লিংকটি সঠিক নয়।" });
      return;
    }

    if (targetUrl.protocol !== "http:" && targetUrl.protocol !== "https:") {
      fakeRes.status(400).json({ ok: false, error: "শুধুমাত্র http/https লিংক গ্রহণযোগ্য।" });
      return;
    }

    if (isBlockedPrivateHost(targetUrl.hostname)) {
      fakeRes.status(400).json({ ok: false, error: "এই লিংকটি অনুমোদিত নয়।" });
      return;
    }

    const isFb = isFacebookHostname(targetUrl.hostname);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);

    try {
      const response = await fetch(targetUrl.toString(), {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": isFb
            ? "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"
            : "Mozilla/5.0 (compatible; ProbahoNewsImporter/1.0)",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "bn-BD,bn;q=0.9,en;q=0.8",
        },
      });

      const finalUrl = response.url || targetUrl.toString();
      const isLoginRedirect =
        finalUrl.includes("facebook.com/login") ||
        finalUrl.includes("facebook.com/checkpoint");
      const rawHtml = (await response.text()).slice(0, 1_500_000);

      if (
        isFb &&
        (isLoginRedirect ||
          !response.ok ||
          /<title>\\s*(?:Log in|Log into Facebook|Facebook)\\s*<\\/title>/i.test(rawHtml))
      ) {
        fakeRes.status(200).json({
          ok: false,
          blockedByFacebook: true,
          error:
            "Facebook নিরাপত্তা কারণে সরাসরি লিংক থেকে পোস্ট পড়তে দেয়নি। অনুগ্রহ করে Facebook থেকে পোস্টের লেখা কপি করে এই বক্সেই পেস্ট করুন — সাথে সাথেই শিরোনাম ও খবর বসে যাবে!",
        });
        return;
      }

      const jsonLd = extractJsonLdNews(rawHtml);
      const ogTitle = extractMetaContent(rawHtml, ["og:title", "twitter:title"]);
      const htmlTitleMatch = rawHtml.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i);
      const fallbackTitle = htmlTitleMatch ? stripHtmlTags(htmlTitleMatch[1]) : "";
      const rawTitle = (jsonLd.title || ogTitle || fallbackTitle).trim();

      const ogDesc = extractMetaContent(rawHtml, [
        "og:description",
        "description",
        "twitter:description",
      ]);
      const extractedParagraphs = isFb ? "" : extractArticleParagraphs(rawHtml);
      const rawBody = (jsonLd.body || extractedParagraphs || ogDesc || "").trim();
      const cleaned = cleanImportedServerPayload(rawTitle, rawBody);

      const ogImage = extractMetaContent(rawHtml, [
        "og:image:secure_url",
        "og:image",
        "twitter:image",
      ]);
      const imageUrl = resolveUrlMaybe(jsonLd.image || ogImage, finalUrl);

      if (!cleaned.title && !cleaned.body) {
        fakeRes.status(200).json({
          ok: false,
          blockedByFacebook: isFb,
          error: isFb
            ? "Facebook পোস্টের লেখা পাওয়া যায়নি। পোস্টের লেখাটি কপি করে এখানে পেস্ট করুন।"
            : "এই লিংক থেকে খবরের লেখা পাওয়া যায়নি। অনুগ্রহ করে লেখাটি কপি করে পেস্ট করুন।",
        });
        return;
      }

      fakeRes.setHeader("Cache-Control", "no-store");
      fakeRes.status(200).json({
        ok: true,
        title: cleaned.title,
        body: cleaned.body,
        tags: cleaned.tags,
        image_url: imageUrl,
        source_url: finalUrl,
      });
    } catch {
      fakeRes.status(200).json({
        ok: false,
        blockedByFacebook: isFb,
        error: isFb
          ? "Facebook লিংক থেকে সরাসরি তথ্য আনা যায়নি। পোস্টের লেখাটি কপি করে এই বক্সেই পেস্ট করুন।"
          : "লিংকটি লোড করা যায়নি। লেখাটি কপি করে এখানে পেস্ট করতে পারেন।",
      });
    } finally {
      clearTimeout(timer);
    }
  })(payload);

  return NextResponse.json(responseBody, { status: statusCode, headers });
}
`
    );
  }

  const firebaseCfg = readProjectFile("firebase-applet-config.json");
  if (firebaseCfg) {
    zip.file(`${rootFolder}/firebase-applet-config.json`, firebaseCfg);
  }

  // Copy shared mobile-admin modules into Next.js src/components/mobile-admin/
  const mobileAdminFiles = [
    "src/components/mobile-admin/helpers.ts",
    "src/components/mobile-admin/AdminIcons.tsx",
    "src/components/mobile-admin/usePWAInstall.ts",
    "src/components/mobile-admin/AdminLoginScreen.tsx",
    "src/components/mobile-admin/StoryEditorSheet.tsx",
    "src/components/mobile-admin/AnalyticsTab.tsx",
    "src/components/mobile-admin/AdsTab.tsx",
    "src/components/mobile-admin/SettingsTab.tsx",
    "src/components/mobile-admin/MobileAdminApp.tsx",
  ];

  for (const rel of mobileAdminFiles) {
    let content = readProjectFile(rel);
    if (!content) continue;
    // Strip Vite CSS import from MobileAdminApp (loaded globally in app/layout.tsx)
    content = content.replace('import "../../styles/mobile-admin.css";\n', "");
    // Replace VITE_ env error hint in AdminLoginScreen with NEXT_PUBLIC_
    content = content.replace(
      /VITE_SUPABASE_URL ও VITE_SUPABASE_ANON_KEY/g,
      "NEXT_PUBLIC_SUPABASE_URL ও NEXT_PUBLIC_SUPABASE_ANON_KEY"
    );
    // Add "use client" directive for Next.js App Router interactive modules
    if (!rel.endsWith("helpers.ts")) {
      content = `"use client";\n\n${content}`;
    }
    zip.file(`${rootFolder}/${rel}`, content);
  }

  // Service worker tailored for Next.js root "/"
  const swContent = readProjectFile("public/sw.js")
    .replace('"/admin",', '"/",')
    .replace('"/admin-manifest.webmanifest",\n', "")
    .replace('caches.match("/admin")', 'caches.match("/")');
  zip.file(`${rootFolder}/public/sw.js`, swContent);

  // Copy real generated PNG icons & official brand assets into Next.js public/
  const iconFiles = [
    "public/pwa-192x192.png",
    "public/pwa-512x512.png",
    "public/pwa-maskable-512x512.png",
    "public/apple-touch-icon.png",
    "public/assets/aistudio/probaho_2effb39a.png",
    "public/assets/aistudio/97579625_140228637580291_7350438005678538752_n_3ec9ea5a.jpg",
  ];
  for (const iconRel of iconFiles) {
    const full = path.resolve(ROOT, iconRel);
    if (full.startsWith(ROOT + path.sep) && fs.existsSync(full)) {
      zip.file(`${rootFolder}/${iconRel}`, fs.readFileSync(full));
    }
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

