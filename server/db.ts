import fs from "fs";
import path from "path";
import { PortalDatabase } from "../src/types/portal";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.resolve(DATA_DIR, "portal-db.json");
const CURRENT_SCHEMA_VERSION = 2;

export function createInitialDatabase(): PortalDatabase {
  const now = new Date().toISOString();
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
      bengaliDateText: "বৃহস্পতিবার, ১০ ডিসেম্বর ২০২৬ · ২৫ অগ্রহায়ণ ১৪৩৩ বঙ্গাব্দ",
      editorName: "মো. রাফিদ আয়মান",
      publisherName: "দৈনিক ফটিকছড়ি প্রবাহ মিডিয়া",
      officeAddress: "বিবিরহাট বাজার রোড, ফটিকছড়ি, চট্টগ্রাম-৪৩৫০",
      phone: "+৮৮০ ১৮১২-০০০৪৫৫",
      email: "editor@fatickchariprobaho.com",
      copyrightText: "© ২০২৬ দৈনিক ফটিকছড়ি প্রবাহ কর্তৃক সর্বস্বত্ব সংরক্ষিত",
      liveTvTitle: "ফটিকছড়ি প্রবাহ লাইভ বুলেটিন",
      liveTvYoutubeUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
      liveTvActive: false,
      facebookUrl: "https://facebook.com",
      youtubeUrl: "https://youtube.com",
      xUrl: "https://x.com",
      linkedinUrl: "https://linkedin.com",
      trendingTopics: [
        "ফটিকছড়ি",
        "নাজিরহাট",
        "চট্টগ্রাম",
        "কলেজ ভর্তি",
        "বই মেলা",
        "কৃষি",
      ],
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
    articles: [
      {
        id: "art-201",
        title: "ফটিকছড়ির পাহাড়ি সড়কে যাতায়াত সহজ হচ্ছে, শুরু হলো সংস্কারকাজ",
        summary:
          "উত্তর ফটিকছড়ির ভুজপুর ও বাগানবাজার এলাকার দুর্গম পাহাড়ি সড়ক প্রশস্তকরণ ও পাকা করণের কাজ আনুষ্ঠানিকভাবে শুরু হয়েছে।",
        content:
          "ফটিকছড়ি উপজেলার দুর্গম পাহাড়ি জনপদের মানুষের দীর্ঘদিনের যাতায়াত ভোগান্তি দূর করতে শুরু হয়েছে ১৮ কিলোমিটার দীর্ঘ সড়কের সংস্কার ও প্রশস্তকরণ কাজ।\n\nউপজেলা প্রকৌশল দপ্তর জানিয়েছে, আধুনিক ড্রেনেজ ব্যবস্থাসহ এই সড়ক নির্মিত হলে চা-বাগান অঞ্চলের উৎপাদিত কৃষিপণ্য ও বাঁশ-কাঠ দ্রুত জেলা শহরে পৌঁছানো সম্ভব হবে। এতে প্রায় দেড় লাখ মানুষের দৈনন্দিন যাতায়াত সময় অর্ধেকে নেমে আসবে।\n\nস্থানীয় জনপ্রতিনিধি ও নাগরিক সমাজ এই উদ্যোগকে স্বাগত জানিয়ে নির্ধারিত সময়ের মধ্যে মানসম্মত কাজ শেষ করার আহ্বান জানিয়েছেন।",
        categorySlug: "fatickchari",
        district: "ফটিকছড়ি",
        author: "নিজস্ব প্রতিবেদক · ফটিকছড়ি",
        imageUrl: "/src/assets/images/hero_urban_energy_1796906692221.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T18:00:00Z",
        views: 5420,
        status: "published",
        isBreaking: true,
        isFeatured: true,
      },
      {
        id: "art-202",
        title: "নাজিরহাট বাজারে অগ্নিকাণ্ডে ক্ষতিগ্রস্ত ব্যবসায়ীদের সহায়তা",
        summary:
          "ক্ষতিগ্রস্ত ক্ষুদ্র ব্যবসায়ীদের দ্রুত ঘুরে দাঁড়াতে উপজেলা প্রশাসন ও স্থানীয় বণিক সমিতির পক্ষ থেকে আর্থিক অনুদান ও সহজ শর্তে ঋণের ঘোষণা দেওয়া হয়েছে।",
        content:
          "ফটিকছড়ির নাজিরহাট বাজারে সাম্প্রতিক অগ্নিকাণ্ডে ক্ষতিগ্রস্ত দোকানদার ও ক্ষুদ্র ব্যবসায়ীদের মাঝে জরুরি আর্থিক সহায়তা বিতরণ করা হয়েছে।\n\nউপজেলা নির্বাহী কর্মকর্তা ক্ষতিগ্রস্ত বাজার পরিদর্শন করে জানান, অগ্নিনির্বাপণ ব্যবস্থা জোরদার করতে বাজারে পানির রিজার্ভার ও ফায়ার হাইড্র্যান্ট স্থাপন করা হবে। পাশাপাশি বণিক সমিতির পক্ষ থেকেও পুনর্বাসন তহবিল গঠন করা হয়েছে।",
        categorySlug: "fatickchari",
        district: "ফটিকছড়ি",
        author: "ফটিকছড়ি প্রতিনিধি",
        imageUrl: "/src/assets/images/feature_financial_district_1796906693962.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T17:00:00Z",
        views: 4280,
        status: "published",
        isBreaking: true,
        isFeatured: false,
      },
      {
        id: "art-203",
        title: "কলেজ ভর্তির আবেদনের সময় বাড়ল",
        summary:
          "উচ্চ মাধ্যমিক শ্রেণিতে অনলাইন ভর্তির প্রথম ধাপের আবেদন প্রক্রিয়ার সময়সীমা আরও পাঁচ দিন বাড়িয়েছে শিক্ষা বোর্ড।",
        content:
          "শিক্ষার্থীদের সুবিধার্থে একাদশ শ্রেণিতে অনলাইন ভর্তি আবেদনের সময়সীমা পাঁচ দিন বৃদ্ধি করেছে মাধ্যমিক ও উচ্চমাধ্যমিক শিক্ষা বোর্ড। যেসব শিক্ষার্থী এখনো পছন্দক্রম জমা দিতে পারেননি, তারা নির্ধারিত পোর্টালে লগইন করে আবেদন সম্পন্ন করতে পারবেন।\n\nফটিকছড়ি ও চট্টগ্রামের বিভিন্ন সরকারি-বেসরকারি কলেজে এ বছর আসন সংখ্যাও বৃদ্ধি করা হয়েছে বলে বোর্ড সূত্রে জানা গেছে।",
        categorySlug: "education",
        district: "চট্টগ্রাম",
        author: "শিক্ষা ডেস্ক",
        imageUrl: "/src/assets/images/feature_cultural_archive_1796906692445.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T16:00:00Z",
        views: 3910,
        status: "published",
        isBreaking: true,
        isFeatured: false,
      },
      {
        id: "art-204",
        title: "চট্টগ্রামে শীতকালীন বই মেলা শুরু শনিবার",
        summary:
          "নগরীর এম এ আজিজ স্টেডিয়াম সংলগ্ন জিমনেশিয়াম চত্বরে সপ্তাহব্যাপী বর্ণাঢ্য শীতকালীন বই মেলা ও সাহিত্য উৎসবের আয়োজন করা হয়েছে।",
        content:
          "চট্টগ্রামের প্রকাশক ও সাহিত্য সংগঠনের যৌথ উদ্যোগে আগামী শনিবার থেকে শুরু হচ্ছে সাত দিনব্যাপী শীতকালীন বই মেলা। মেলায় দেশের শীর্ষস্থানীয় ৬০টিরও বেশি প্রকাশনা প্রতিষ্ঠান অংশ নিচ্ছে।\n\nপ্রতিদিন বিকেল ৩টা থেকে রাত ৯টা পর্যন্ত মেলা সবার জন্য উন্মুক্ত থাকবে। পাশাপাশি থাকবে তরুণ লেখকদের বইয়ের মোড়ক উন্মোচন ও আবৃত্তি সন্ধ্যা।",
        categorySlug: "politics",
        district: "চট্টগ্রাম",
        author: "চট্টগ্রাম ব্যুরো",
        imageUrl: "/src/assets/images/feature_cultural_archive_1796906692445.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T15:00:00Z",
        views: 3250,
        status: "published",
        isBreaking: true,
        isFeatured: false,
      },
      {
        id: "art-205",
        title: "স্থানীয় ফুটবল লিগে ফটিকছড়ির জয়",
        summary:
          "চট্টগ্রাম জেলা প্রথম বিভাগ ফুটবল লিগের উত্তেজনাপূর্ণ ম্যাচে দুর্দান্ত নৈপুণ্য দেখিয়ে ২-০ গোলে জয় পেয়েছে ফটিকছড়ি একাদশ।",
        content:
          "চট্টগ্রাম জেলা ক্রীড়া সংস্থার আয়োজিত প্রথম বিভাগ ফুটবল লিগে দারুণ জয় তুলে নিয়েছে ফটিকছড়ি একাদশ। ম্যাচের প্রথমার্ধেই আক্রমণাত্মক ফুটবল খেলে এগিয়ে যায় ফটিকছড়ি।\n\nদ্বিতীয়ার্ধে পেনাল্টি থেকে দ্বিতীয় গোল করে জয় নিশ্চিত করেন দলের অধিনায়ক। গ্যালারিতে উপস্থিত বিপুল সংখ্যক দর্শক দলকে করতালিতে উৎসাহিত করেন।",
        categorySlug: "sports",
        district: "ফটিকছড়ি",
        author: "ক্রীড়া প্রতিবেদক",
        imageUrl: "/src/assets/images/hero_urban_energy_1796906692221.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T14:00:00Z",
        views: 3120,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-206",
        title: "কৃষকদের জন্য বিনামূল্যে বীজ বিতরণ",
        summary:
          "রবি মৌসুমে ফসল উৎপাদন বাড়াতে ফটিকছড়ির ১৮টি ইউনিয়নের প্রান্তিক কৃষকদের মাঝে উন্নত জাতের ধান ও সবজি বীজ বিতরণ করা হয়েছে।",
        content:
          "কৃষি সম্প্রসারণ অধিদপ্তরের প্রণোদনা কর্মসূচির আওতায় ফটিকছড়ি উপজেলার দুই হাজারেরও বেশি প্রান্তিক কৃষকের হাতে বিনামূল্যে উন্নত জাতের বীজ ও সার তুলে দেওয়া হয়েছে।\n\nউপজেলা কৃষি কর্মকর্তা জানান, এবার ভুট্টা, সরিষা ও শীতকালীন সবজি চাষে কৃষকদের বিশেষ প্রশিক্ষণও দেওয়া হচ্ছে।",
        categorySlug: "fatickchari",
        district: "ফটিকছড়ি",
        author: "কৃষি প্রতিবেদক · ফটিকছড়ি",
        imageUrl: "/src/assets/images/feature_ocean_research_1796906692879.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T13:00:00Z",
        views: 2840,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-207",
        title: "বন্দর এলাকায় নতুন টার্মিনালের কাজ এগোচ্ছে",
        summary:
          "চট্টগ্রাম বন্দরের সক্ষমতা বাড়াতে নির্মিতব্য পতেঙ্গা ও বে-টার্মিনালের অবকাঠামোগত অগ্রগতি পরিদর্শন করেছেন বন্দর কর্তৃপক্ষের শীর্ষ কর্মকর্তারা।",
        content:
          "দেশের আমদানি-রপ্তানি বাণিজ্য আরও দ্রুততর করতে চট্টগ্রাম বন্দরের নতুন কনটেইনার টার্মিনালের নির্মাণকাজ দ্রুত এগিয়ে চলছে। নতুন ক্রেন ও আধুনিক স্ক্যানার সংযোজনের ফলে জাহাজ জট উল্লেখযোগ্যভাবে কমে আসবে বলে আশা করা হচ্ছে।",
        categorySlug: "chattogram",
        district: "চট্টগ্রাম",
        author: "চট্টগ্রাম ডেস্ক",
        imageUrl: "/src/assets/images/feature_ocean_research_1796906692879.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T12:00:00Z",
        views: 2670,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-208",
        title: "শীতের শুরুতে বাজারে সবজির দাম কমেছে",
        summary:
          "স্থানীয়ভাবে শীতকালীন শাকসবজির সরবরাহ বৃদ্ধি পাওয়ায় চট্টগ্রাম ও ফটিকছড়ির কাঁচাবাজারে ক্রেতাদের মাঝে স্বস্তি ফিরেছে।",
        content:
          "শীতের শুরুতেই ফুলকপি, বাঁধাকপি, শিম, মূলা ও টমেটোর ব্যাপক সরবরাহ আসায় সবজির দাম গত সপ্তাহের তুলনায় কেজিপ্রতি ২০ থেকে ৩০ টাকা কমেছে। বিক্রেতারা জানান, সামনে সরবরাহ আরও বাড়লে দাম আরও নাগালে আসবে।",
        categorySlug: "chattogram",
        district: "চট্টগ্রাম",
        author: "বাজার প্রতিবেদক",
        imageUrl: "/src/assets/images/feature_silicon_foundry_1796906692588.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T11:00:00Z",
        views: 2510,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-209",
        title: "সংসদে নতুন বাজেট নিয়ে আলোচনা",
        summary:
          "আগামী অর্থবছরের উন্নয়ন বাজেটে শিক্ষা, স্বাস্থ্য ও গ্রামীণ অবকাঠামো খাতে বরাদ্দ বাড়ানোর বিষয়ে নীতিনির্ধারণী পর্যালোচনা হয়েছে।",
        content:
          "জাতীয় পর্যায়ে আগামী বাজেটের অগ্রাধিকার খাত নির্ধারণে অর্থ মন্ত্রণালয় ও পরিকল্পনা কমিশনের যৌথ পর্যালোচনা বৈঠক অনুষ্ঠিত হয়েছে। মূল্যস্ফীতি নিয়ন্ত্রণ ও কর্মসংস্থান সৃষ্টিই নতুন বাজেটের মূল লক্ষ্য হবে বলে জানানো হয়।",
        categorySlug: "politics",
        district: "ঢাকা",
        author: "রাজনীতি ডেস্ক",
        imageUrl: "/src/assets/images/feature_financial_district_1796906693962.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T10:00:00Z",
        views: 2390,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-210",
        title: "এসএসসি পরীক্ষার্থীদের জন্য বিশেষ নির্দেশনা",
        summary:
          "আসন্ন এসএসসি ও সমমান পরীক্ষাকে কেন্দ্র করে পরীক্ষার্থীদের প্রস্তুতি, কেন্দ্র নিয়মাবলি ও প্রশ্নপত্র কাঠামো নিয়ে নতুন নির্দেশিকা জারি করা হয়েছে।",
        content:
          "আসন্ন এসএসসি পরীক্ষার্থীদের পরীক্ষা শুরুর অন্তত ৩০ মিনিট আগে কেন্দ্রে প্রবেশ নিশ্চিত করতে নির্দেশনা দিয়েছে শিক্ষা মন্ত্রণালয়। একইসাথে শিক্ষার্থীদের মানসিক চাপ কমাতে বিদ্যালয়গুলোতে নিয়মিত মডেল টেস্ট আয়োজনের পরামর্শ দেওয়া হয়েছে।",
        categorySlug: "national",
        district: "ঢাকা",
        author: "জাতীয় ডেস্ক",
        imageUrl: "/src/assets/images/feature_silicon_foundry_1796906692588.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T09:00:00Z",
        views: 2980,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-211",
        title: "উপজেলা পরিষদে উন্নয়ন সভা অনুষ্ঠিত",
        summary:
          "ফটিকছড়ি উপজেলা পরিষদের মাসিক সমন্বয় সভায় গ্রামীণ সড়ক, পানীয় জল ও প্রাথমিক বিদ্যালয় সংস্কার প্রকল্পের অগ্রগতি পর্যালোচনা করা হয়েছে।",
        content:
          "ফটিকছড়ি উপজেলা পরিষদ মিলনায়তনে অনুষ্ঠিত মাসিক উন্নয়ন সমন্বয় সভায় উপজেলার সব দপ্তরের কর্মকর্তা ও ইউনিয়ন পরিষদের প্রতিনিধিরা উপস্থিত ছিলেন। সভায় চলমান প্রকল্পগুলো দ্রুত শেষ করার সিদ্ধান্ত গৃহীত হয়।",
        categorySlug: "fatickchari",
        district: "ফটিকছড়ি",
        author: "ফটিকছড়ি ডেস্ক",
        imageUrl: "/src/assets/images/hero_urban_energy_1796906692221.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T08:00:00Z",
        views: 2140,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-212",
        title: "জাতীয় দলের প্রস্তুতি ম্যাচে জয়",
        summary:
          "চট্টগ্রামের জহুর আহমেদ চৌধুরী স্টেডিয়ামে অনুষ্ঠিত প্রস্তুতি ম্যাচে ব্যাটিং ও বোলিংয়ে দুর্দান্ত পারফরম্যান্সে জয় পেয়েছে বাংলাদেশ জাতীয় ক্রিকেট দল।",
        content:
          "আসন্ন আন্তর্জাতিক সিরিজের আগে চট্টগ্রামে অনুষ্ঠিত প্রস্তুতি ম্যাচে ব্যাটসম্যান ও পেসারদের দারুণ নৈপুণ্যে ৬ উইকেটের বড় জয় পেয়েছে বাংলাদেশ। তরুণ খেলোয়াড়দের পারফরম্যান্সে সন্তোষ প্রকাশ করেছেন প্রধান কোচ।",
        categorySlug: "sports",
        district: "চট্টগ্রাম",
        author: "ক্রীড়া ডেস্ক",
        imageUrl: "/src/assets/images/feature_ocean_research_1796906692879.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T07:30:00Z",
        views: 3420,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-213",
        title: "স্কুলছাত্রদের বৃত্তি পরীক্ষার ফল প্রকাশ",
        summary:
          "প্রাথমিক ও জুনিয়র বৃত্তি পরীক্ষার ফলাফলে এ বছর চট্টগ্রাম ও ফটিকছড়ির শিক্ষার্থীরা উল্লেখযোগ্য সাফল্য অর্জন করেছে।",
        content:
          "চলতি বছরের বৃত্তি পরীক্ষার ফলাফল অনলাইন ও শিক্ষা প্রতিষ্ঠানগুলোর নোটিশ বোর্ডে প্রকাশ করা হয়েছে। ফটিকছড়ির বিভিন্ন সরকারি প্রাথমিক ও মাধ্যমিক বিদ্যালয় থেকে শতাধিক শিক্ষার্থী ট্যালেন্টপুল ও সাধারণ গ্রেডে বৃত্তি পেয়েছে।",
        categorySlug: "education",
        district: "ফটিকছড়ি",
        author: "শিক্ষা প্রতিবেদক",
        imageUrl: "/src/assets/images/feature_cultural_archive_1796906692445.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T07:00:00Z",
        views: 2760,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-214",
        title: "ইউনিয়ন পরিষদে নতুন ভবনের উদ্বোধন",
        summary:
          "জনসেবা মানুষের দোরগোড়ায় পৌঁছে দিতে আধুনিক ডিজিটাল সেন্টারসহ নতুন ইউনিয়ন পরিষদ কমপ্লেক্সের উদ্বোধন করা হয়েছে।",
        content:
          "নবনির্মিত ইউনিয়ন পরিষদ ভবনে জন্মনিবন্ধন, নাগরিক সনদ ও ভূমি সেবা আরও দ্রুত পাওয়া যাবে বলে জানিয়েছেন সংশ্লিষ্টরা।",
        categorySlug: "politics",
        district: "ফটিকছড়ি",
        author: "নিজস্ব প্রতিবেদক",
        imageUrl: "/src/assets/images/feature_financial_district_1796906693962.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T06:30:00Z",
        views: 1920,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-215",
        title: "রপ্তানি আয়ে প্রবৃদ্ধি",
        summary:
          "তৈরি পোশাকের পাশাপাশি চামড়া, কৃষিপণ্য ও তথ্যপ্রযুক্তি খাতের রপ্তানি বাড়ায় দেশের বৈদেশিক মুদ্রা আয়ে ইতিবাচক প্রবৃদ্ধি হয়েছে।",
        content:
          "রপ্তানি উন্নয়ন ব্যুরোর (ইপিবি) সর্বশেষ তথ্যানুযায়ী, চলতি প্রান্তিকে সামগ্রিক রপ্তানি আয় ১২ শতাংশের বেশি বৃদ্ধি পেয়েছে। বিশেষ করে ইউরোপ ও উত্তর আমেরিকার বাজারে অর্ডার বেড়েছে।",
        categorySlug: "economy",
        district: "ঢাকা",
        author: "অর্থনীতি ডেস্ক",
        imageUrl: "/src/assets/images/feature_silicon_foundry_1796906692588.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T06:00:00Z",
        views: 2280,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-216",
        title: "নগরীতে যানজট কমাতে নতুন পরিকল্পনা",
        summary:
          "চট্টগ্রাম মহানগরীর প্রধান সড়কগুলোতে স্মার্ট ট্রাফিক সিগন্যাল ও নির্ধারিত বাস-বে চালুর উদ্যোগ নেওয়া হয়েছে।",
        content:
          "চট্টগ্রাম সিটি কর্পোরেশন ও ট্রাফিক পুলিশের যৌথ সমন্বয়ে মুরাদপুর, ২ নম্বর গেট ও জিইসি মোড়ে যানজট নিরসনে নতুন ট্রাফিক ব্যবস্থাপনা চালু হচ্ছে।",
        categorySlug: "chattogram",
        district: "চট্টগ্রাম",
        author: "নগর প্রতিবেদক",
        imageUrl: "/src/assets/images/hero_urban_energy_1796906692221.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T05:30:00Z",
        views: 2150,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-217",
        title: "বৈশ্বিক জলবায়ু তহবিলে উন্নয়নশীল দেশগুলোর বরাদ্দ বাড়ানোর দাবি",
        summary:
          "উপকূলীয় অঞ্চলের জলবায়ু ক্ষতি মোকাবিলায় সহজ শর্তে আন্তর্জাতিক অর্থায়ন নিশ্চিতের আহ্বান জানিয়েছেন পরিবেশ বিশ্লেষকরা।",
        content:
          "আন্তর্জাতিক জলবায়ু সম্মেলনে বাংলাদেশসহ দক্ষিণ এশিয়ার দেশগুলো জলবায়ু অভিযোজন তহবিল দ্রুত ছাড় করার ওপর জোর দিয়েছে।",
        categorySlug: "international",
        district: "আন্তর্জাতিক",
        author: "আন্তর্জাতিক ডেস্ক",
        imageUrl: "/src/assets/images/feature_ocean_research_1796906692879.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T05:00:00Z",
        views: 1790,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
      {
        id: "art-218",
        title: "মফস্বল সাংবাদিকতায় পেশাদারিত্ব ও নৈতিকতার গুরুত্ব",
        summary:
          "স্থানীয় জনগণের সমস্যা ও সম্ভাবনা তুলে ধরতে বস্তুনিষ্ঠ ও তথ্যনির্ভর আঞ্চলিক সাংবাদিকতার ভূমিকা অপরিসীম।",
        content:
          "ডিজিটাল গণমাধ্যমের যুগে তাৎক্ষণিক সংবাদ প্রকাশের প্রতিযোগিতার মাঝেও তথ্যের সত্যতা যাচাই করা প্রতিটি সংবাদকর্মীর প্রধান দায়িত্ব।",
        categorySlug: "opinion",
        district: "ফটিকছড়ি",
        author: "অধ্যাপক কামরুল হাসান",
        imageUrl: "/src/assets/images/feature_cultural_archive_1796906692445.jpg",
        videoUrl: "",
        publishedAt: "2026-12-10T04:30:00Z",
        views: 1640,
        status: "published",
        isBreaking: false,
        isFeatured: false,
      },
    ],
    ads: [
      {
        id: "ad-top-1",
        title: "নাজিরহাট মা ও শিশু হাসপাতাল এবং ডিজিটাল ডায়াগনস্টিক সেন্টার",
        sponsorName: "নাজিরহাট মেডিক্যাল সার্ভিসেস",
        placement: "top_banner",
        imageUrl: "",
        targetUrl: "https://example.com",
        tagline: "২৪ ঘণ্টা জরুরি বিভাগ, ডিজিটাল এক্স-রে ও বিশেষজ্ঞ চিকিৎসক সেবা · নাজিরহাট, ফটিকছড়ি",
        active: true,
        clicks: 120,
        updatedAt: now,
      },
      {
        id: "ad-mid-728",
        title: "বিজ্ঞাপন ৭২৮×৯০ — হালদা গ্রিন সিটি আবাসিক প্রকল্প",
        sponsorName: "চট্টগ্রাম প্রপার্টিজ লি.",
        placement: "mid_leaderboard_728",
        imageUrl: "",
        targetUrl: "https://example.com",
        tagline: "ফটিকছড়ি ও হাটহাজারী সংযোগ সড়কের পাশে সহজ কিস্তিতে প্লট বুকিং চলছে।",
        active: true,
        clicks: 84,
        updatedAt: now,
      },
      {
        id: "ad-mid-336",
        title: "বিজ্ঞাপন ৩৩৬×২৮০ — প্রবাহ ডিজিটাল ব্রডব্যান্ড",
        sponsorName: "প্রবাহ টেলিকম",
        placement: "mid_rect_336",
        imageUrl: "",
        targetUrl: "https://example.com",
        tagline: "বিবিরহাট, নাজিরহাট ও নানুপুরে সুপার-ফাস্ট ফাইবার অপটিক ইন্টারনেট সংযোগ।",
        active: true,
        clicks: 65,
        updatedAt: now,
      },
      {
        id: "ad-article-1",
        title: "ফটিকছড়ি পৌরসভা নাগরিক সেবা পোর্টাল",
        sponsorName: "ফটিকছড়ি পৌরসভা",
        placement: "article_inline",
        imageUrl: "",
        targetUrl: "https://example.com",
        tagline: "পরিচ্ছন্ন ও আধুনিক ফটিকছড়ি গড়তে অনলাইন নাগরিক সেবা গ্রহণ করুন।",
        active: true,
        clicks: 49,
        updatedAt: now,
      },
    ],
    opinions: [
      {
        id: "op-1",
        type: "opinion",
        title: "ফটিকছড়ির কৃষি অর্থনীতি ও হালদা অববাহিকার টেকসই ভবিষ্যৎ",
        authorName: "অধ্যাপক ড. কামরুল হাসান",
        authorRole: "অর্থনীতিবিদ ও গবেষক",
        excerpt:
          "প্রাকৃতিক সম্পদ রক্ষা করে কীভাবে উত্তর চট্টগ্রামের কৃষি ও চা শিল্পকে রপ্তানিমুখী করা যায়, তার রূপরেখা।",
        content:
          "উত্তর চট্টগ্রামের ফটিকছড়ি কেবল একটি ভৌগোলিক উপজেলা নয়, এটি প্রাকৃতিক সম্পদ, চা-বাগান ও হালদা অববাহিকার এক অনন্য সমন্বয়। আধুনিক কোল্ড স্টোরেজ ও সরাসরি কৃষি-বিপণন চেইন গড়ে তুলতে পারলে এখানকার কৃষকদের আয় দ্বিগুণ করা সম্ভব।",
        imageUrl: "/src/assets/images/feature_cultural_archive_1796906692445.jpg",
        publishedAt: "2026-12-10",
      },
      {
        id: "op-2",
        type: "interview",
        title: "স্থানীয় সাংবাদিকতায় বস্তুনিষ্ঠতা ও তরুণ প্রজন্মের দায়িত্ববোধ",
        authorName: "সিনিয়র সম্পাদক মিজানুর রহমান",
        authorRole: "মুখোমুখি সাক্ষাৎকার",
        excerpt:
          "ডিজিটাল যুগে গুজব প্রতিরোধে আঞ্চলিক সংবাদমাধ্যমগুলোর তথ্য যাচাই ও পেশাদারিত্বের গুরুত্ব নিয়ে বিশেষ আলোচনা।",
        content:
          "তথ্যপ্রযুক্তির দ্রুত প্রসারের ফলে প্রতিটি খবর মুহূর্তেই ছড়িয়ে পড়ে। কিন্তু যাচাই-বাছাই ছাড়া কোনো সংবাদ প্রকাশ করলে সমাজে বিভ্রান্তি তৈরি হয়। আঞ্চলিক সংবাদপত্রগুলোকেই মানুষের আস্থার প্রধান ভিত্তি হয়ে উঠতে হবে।",
        imageUrl: "/src/assets/images/feature_financial_district_1796906693962.jpg",
        publishedAt: "2026-12-10",
      },
    ],
    photos: [
      {
        id: "ph-1",
        title: "কৃষকদের জন্য বিনামূল্যে বীজ বিতরণ",
        caption: "ফটিকছড়ির ১৮টি ইউনিয়নের প্রান্তিক কৃষকদের মাঝে রবি মৌসুমের উন্নত বীজ বিতরণ।",
        imageUrl: "/src/assets/images/feature_ocean_research_1796906692879.jpg",
        publishedAt: "2026-12-10",
      },
      {
        id: "ph-2",
        title: "বন্দর এলাকায় নতুন টার্মিনালের কাজ এগোচ্ছে",
        caption: "চট্টগ্রাম বন্দরের সক্ষমতা বাড়াতে নির্মিতব্য নতুন টার্মিনাল প্রকল্প।",
        imageUrl: "/src/assets/images/hero_urban_energy_1796906692221.jpg",
        publishedAt: "2026-12-10",
      },
      {
        id: "ph-3",
        title: "শীতের শুরুতে বাজারে সবজির দাম কমেছে",
        caption: "সকালে স্থানীয় কৃষিপণ্যের হাটে শীতকালীন সবজির সমারোহ।",
        imageUrl: "/src/assets/images/feature_silicon_foundry_1796906692588.jpg",
        publishedAt: "2026-12-10",
      },
      {
        id: "ph-4",
        title: "সংসদে নতুন বাজেট নিয়ে আলোচনা",
        caption: "আগামী অর্থবছরের উন্নয়ন অগ্রাধিকার নিয়ে নীতিনির্ধারণী বৈঠক।",
        imageUrl: "/src/assets/images/feature_financial_district_1796906693962.jpg",
        publishedAt: "2026-12-10",
      },
    ],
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
