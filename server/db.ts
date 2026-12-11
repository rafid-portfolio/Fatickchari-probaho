import fs from "fs";
import path from "path";
import { PortalDatabase } from "../src/types/portal";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.resolve(DATA_DIR, "portal-db.json");
const CURRENT_SCHEMA_VERSION = 2;

export function createInitialDatabase(): PortalDatabase {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    adminAuth: {
      passwordHash: null,
      updatedAt: null,
    },
    settings: {
      channelNameBn: "দৈনিক ফটিকছড়ি প্রবাহ",
      channelNameEn: "Dainik Fatickchari Probaho",
      taglineBn: "ফটিকছড়ি ও চট্টগ্রামের সত্যনিষ্ঠ বাংলা অনলাইন সংবাদপত্র",
      bengaliDateText: "",
      editorName: "",
      publisherName: "দৈনিক ফটিকছড়ি প্রবাহ",
      officeAddress: "",
      phone: "",
      email: "",
      copyrightText: "© ২০২৬ দৈনিক ফটিকছড়ি প্রবাহ কর্তৃক সর্বস্বত্ব সংরক্ষিত",
      liveTvTitle: "",
      liveTvYoutubeUrl: "",
      liveTvActive: false,
      facebookUrl: "",
      youtubeUrl: "",
      xUrl: "",
      linkedinUrl: "",
      trendingTopics: [],
      showTicker: true,
    },
    categories: [
      { id: "cat-1", nameBn: "ফটিকছড়ি", slug: "fatickchari", order: 1, visible: true },
      { id: "cat-2", nameBn: "চট্টগ্রাম", slug: "chattogram", order: 2, visible: true },
      { id: "cat-3", nameBn: "জাতীয়", slug: "national", order: 3, visible: true },
      { id: "cat-4", nameBn: "রাজনীতি", slug: "politics", order: 4, visible: true },
      { id: "cat-5", nameBn: "শিক্ষা", slug: "education", order: 5, visible: true },
      { id: "cat-6", nameBn: "খেলা", slug: "sports", order: 6, visible: true },
      { id: "cat-7", nameBn: "অর্থনীতি", slug: "economy", order: 7, visible: true },
      { id: "cat-8", nameBn: "আন্তর্জাতিক", slug: "international", order: 8, visible: true },
      { id: "cat-9", nameBn: "মতামত", slug: "opinion", order: 9, visible: true },
    ],
    articles: [],
    ads: [],
    opinions: [],
    photos: [],
  };
}

export function loadDatabase(): PortalDatabase {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialDatabase();
    saveDatabase(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<PortalDatabase>;
    const fresh = createInitialDatabase();
    if ((parsed.schemaVersion || 1) < CURRENT_SCHEMA_VERSION) {
      const upgraded: PortalDatabase = {
        ...fresh,
        adminAuth: parsed.adminAuth || fresh.adminAuth,
      };
      saveDatabase(upgraded);
      return upgraded;
    }
    return {
      ...fresh,
      ...parsed,
      settings: { ...fresh.settings, ...(parsed.settings || {}) },
      adminAuth: { ...fresh.adminAuth, ...(parsed.adminAuth || {}) },
      categories: Array.isArray(parsed.categories) ? parsed.categories : fresh.categories,
      articles: Array.isArray(parsed.articles) ? parsed.articles : fresh.articles,
      ads: Array.isArray(parsed.ads) ? parsed.ads : fresh.ads,
      opinions: Array.isArray(parsed.opinions) ? parsed.opinions : fresh.opinions,
      photos: Array.isArray(parsed.photos) ? parsed.photos : fresh.photos,
    };
  } catch (err) {
    console.error("Failed to parse portal-db.json, restoring defaults:", err);
    const initial = createInitialDatabase();
    saveDatabase(initial);
    return initial;
  }
}

export function saveDatabase(db: PortalDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const resolved = path.resolve(DB_PATH);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid database write path.");
  }
  const tmpPath = path.resolve(DATA_DIR, `portal-db.${Date.now()}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, resolved);
}
