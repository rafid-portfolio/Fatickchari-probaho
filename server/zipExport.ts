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
          lint: "next lint",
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

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: {
    unoptimized: true,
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
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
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

  // Supabase client for Next.js (NEXT_PUBLIC_*)
  zip.file(
    `${rootFolder}/src/lib/supabaseClient.ts`,
    `import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
      },
    })
  : null;
`
  );

  const dataModule = readProjectFile("src/lib/publicPortalData.ts");
  if (dataModule) {
    zip.file(`${rootFolder}/src/lib/publicPortalData.ts`, dataModule);
  }

  // Next.js Root Layout with next/font/google & favicon
  zip.file(
    `${rootFolder}/src/app/layout.tsx`,
    `import type { Metadata } from "next";
import { Hind_Siliguri, Noto_Sans_Bengali } from "next/font/google";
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

export const metadata: Metadata = {
  title: "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho",
  description:
    "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সত্যনিষ্ঠ বাংলা অনলাইন সংবাদপত্র।",
  icons: {
    icon: "/favicon.jpg",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: "দৈনিক ফটিকছড়ি প্রবাহ — Dainik Fatickchari Probaho",
    description:
      "দৈনিক ফটিকছড়ি প্রবাহ — ফটিকছড়ি, চট্টগ্রাম ও বাংলাদেশের সত্যনিষ্ঠ বাংলা অনলাইন সংবাদপত্র।",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="bn" className={\`\${hindSiliguri.variable} \${notoSans.variable}\`}>
      <body>{children}</body>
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
import { supabase } from "../../lib/supabaseClient";

export function ViewCounter({ articleId }: { articleId: string }) {
  useEffect(() => {
    if (!supabase) return;
    Promise.resolve(supabase.rpc("inc_views", { aid: articleId })).catch(() => undefined);
  }, [articleId]);

  return null;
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
  ];
  for (const rel of portalClientFiles) {
    const content = readProjectFile(rel);
    if (content) {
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
    `import React from "react";
import {
  buildWhatsAppHref,
  formatBanglaBongabdoDate,
  formatDhakaDisplayDate,
  getSafeLink,
  parseCategoriesList,
  PublicSettings,
} from "../../lib/publicPortalData";
import { PortalClientGuards } from "./PortalClientGuards";

interface PortalShellProps {
  settings: PublicSettings;
  activeNav: string;
  initialQuery?: string;
  children: React.ReactNode;
}

export function PortalShell({
  settings,
  activeNav,
  initialQuery = "",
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
            <p className="fp-footer-credit-line">
              {[settings.address, settings.phone ? \`ফোন: \${settings.phone}\` : "", settings.email]
                .filter(Boolean)
                .join(" · ")}
            </p>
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

            <span className="fp-footer-copy">স্বত্ব © ২০২৬ দৈনিক ফটিকছড়ি প্রবাহ</span>
          </div>
        </div>
      </footer>

      <PortalClientGuards />
    </div>
  );
}
`
  );

  // Server-rendered Next.js pages (revalidate = 60)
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
    `import { loadPublicPortalSnapshot } from "../lib/publicPortalData";
import { PortalShell } from "../components/public-portal/PortalShell";
import { NextHomeClientBridge } from "../components/public-portal/NextHomeClientBridge";

export const revalidate = 60;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; q?: string }>;
}) {
  const sp = await searchParams;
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
    `${rootFolder}/src/app/news/[id]/page.tsx`,
    `import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  formatDhakaDisplayDate,
  formatRelativeBanglaTime,
  getDhakaDateKey,
  getExcerpt,
  loadPublicPortalSnapshot,
  loadSinglePublicArticle,
} from "../../../lib/publicPortalData";
import { PortalShell } from "../../../components/public-portal/PortalShell";
import { PortalPhoto } from "../../../components/public-portal/PortalPhoto";
import { PortalAdSlot } from "../../../components/public-portal/PortalAdSlot";
import { ViewCounter } from "../../../components/public-portal/ViewCounter";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const article = await loadSinglePublicArticle(decodeURIComponent(id));
  if (!article) {
    return { title: "সংবাদ পাওয়া যায়নি — দৈনিক ফটিকছড়ি প্রবাহ" };
  }
  const description = getExcerpt(article.body, 155);
  return {
    title: \`\${article.title} — দৈনিক ফটিকছড়ি প্রবাহ\`,
    description,
    openGraph: {
      title: article.title,
      description,
      type: "article",
      images: article.image_url ? [{ url: article.image_url }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      images: article.image_url ? [article.image_url] : undefined,
    },
  };
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const decodedId = decodeURIComponent(id);
  const [article, snapshot] = await Promise.all([
    loadSinglePublicArticle(decodedId),
    loadPublicPortalSnapshot(),
  ]);

  if (!article) {
    notFound();
  }

  const allOther = snapshot.articles.filter((a) => a.id !== article.id);
  const prevArticle = allOther[0] || null;
  const nextArticle = allOther[1] || null;
  const related = allOther.slice(0, 4);

  const paragraphs = article.body
    .split(/\\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const shareText = encodeURIComponent(article.title);

  return (
    <PortalShell settings={snapshot.settings} activeNav={article.category}>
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
            {formatDhakaDisplayDate(getDhakaDateKey(article.created_at))} ·{" "}
            {formatRelativeBanglaTime(article.created_at)}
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
            <a
              href={\`/?q=\${encodeURIComponent("ফটিকছড়ি")}\`}
              className="fp-topic-chip"
            >
              ফটিকছড়ি
            </a>
          </div>

          <div className="fp-share-row">
            <span className="fp-article-topics-label">শেয়ার:</span>
            <a
              href={\`https://www.facebook.com/sharer/sharer.php?quote=\${shareText}\`}
              target="_blank"
              rel="noopener noreferrer"
              className="fp-share-btn fp-share-btn--fb"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
              </svg>
              <span>Facebook</span>
            </a>
            <a
              href={\`https://wa.me/?text=\${shareText}\`}
              target="_blank"
              rel="noopener noreferrer"
              className="fp-share-btn fp-share-btn--wa"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12.04 2a9.93 9.93 0 0 0-8.46 15.16L2 22l4.98-1.53A9.93 9.93 0 1 0 12.04 2Zm5.8 14.07c-.24.68-1.41 1.3-1.95 1.37-.52.07-1.18.1-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5-4.38-5.15-4.58-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.27-.3.6-.38.8-.38h.58c.18 0 .43-.07.67.51.25.6.84 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.17.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.43 1.5.3.15.48.13.66-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.58.35.07.12.07.72-.17 1.4Z" />
              </svg>
              <span>WhatsApp</span>
            </a>
            <a
              href={\`https://www.facebook.com/dialog/send?app_id=966242223397117&link=https://fatickchariprobaho.com/news/\${encodeURIComponent(article.id)}&redirect_uri=https://fatickchariprobaho.com\`}
              target="_blank"
              rel="noopener noreferrer"
              className="fp-share-btn fp-share-btn--msg"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.48 2 2 6.14 2 11.25c0 2.91 1.45 5.5 3.72 7.2V22l3.4-1.87c.91.25 1.88.39 2.88.39 5.52 0 10-4.14 10-9.25S17.52 2 12 2Zm1 12.46-2.54-2.71-4.96 2.71 5.45-5.79 2.6 2.71 4.9-2.71L13 14.46Z" />
              </svg>
              <span>Messenger</span>
            </a>
          </div>
        </div>

        <PortalAdSlot ad={snapshot.ads.article} wrapped />

        {(prevArticle || nextArticle) && (
          <nav className="fp-prev-next" aria-label="পূর্ববর্তী ও পরবর্তী সংবাদ">
            {prevArticle ? (
              <a
                href={\`/news/\${encodeURIComponent(prevArticle.id)}\`}
                className="fp-prev-next-item"
              >
                <span className="fp-prev-next-label">‹ পূর্ববর্তী</span>
                <span className="fp-prev-next-title">{prevArticle.title}</span>
              </a>
            ) : (
              <div />
            )}

            {nextArticle ? (
              <a
                href={\`/news/\${encodeURIComponent(nextArticle.id)}\`}
                className="fp-prev-next-item fp-prev-next-item--right"
              >
                <span className="fp-prev-next-label">পরবর্তী ›</span>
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
                  {item.image_url ? (
                    <a
                      href={\`/news/\${encodeURIComponent(item.id)}\`}
                      className="fp-photo-box fp-ratio-16-10"
                    >
                      <PortalPhoto src={item.image_url} alt={item.title} />
                    </a>
                  ) : (
                    <a
                      href={\`/news/\${encodeURIComponent(item.id)}\`}
                      className="fp-related-text-card"
                    >
                      <span className="fp-cat-lead-kicker">{item.category}</span>
                      <p className="fp-related-excerpt">{getExcerpt(item.body, 95)}</p>
                    </a>
                  )}
                  <h3 className="fp-card-title">
                    <a href={\`/news/\${encodeURIComponent(item.id)}\`}>{item.title}</a>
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
    `${rootFolder}/src/app/epaper/page.tsx`,
    `import {
  getDhakaTodayIso,
  loadPublicPortalSnapshot,
} from "../../lib/publicPortalData";
import { PortalShell } from "../../components/public-portal/PortalShell";
import { NextEPaperClientBridge } from "../../components/public-portal/NextEPaperClientBridge";

export const revalidate = 60;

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

  // Copy logo, favicon, and apple-touch-icon into Next.js public/
  const publicMap: Array<[string, string]> = [
    ["public/logo.png", "public/logo.png"],
    [
      "public/assets/aistudio/97579625_140228637580291_7350438005678538752_n_3ec9ea5a.jpg",
      "public/favicon.jpg",
    ],
    ["public/apple-touch-icon.png", "public/apple-touch-icon.png"],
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
  image_url: string | null;
  status: "draft" | "published";
  published_at: string | null;
  created_at: string;
  updated_at: string;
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

  // Copy shared mobile-admin modules into Next.js src/components/mobile-admin/
  const mobileAdminFiles = [
    "src/components/mobile-admin/helpers.ts",
    "src/components/mobile-admin/AdminIcons.tsx",
    "src/components/mobile-admin/usePWAInstall.ts",
    "src/components/mobile-admin/AdminLoginScreen.tsx",
    "src/components/mobile-admin/StoryEditorSheet.tsx",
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

