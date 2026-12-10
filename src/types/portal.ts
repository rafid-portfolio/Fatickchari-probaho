export interface CategoryItem {
  id: string;
  nameBn: string;
  slug: string;
  order: number;
  visible: boolean;
}

export interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  categorySlug: string;
  district: string;
  author: string;
  imageUrl: string;
  videoUrl: string;
  publishedAt: string;
  views: number;
  status: "published" | "draft";
  isBreaking: boolean;
  isFeatured: boolean;
  isTrendingTopic?: string;
}

export type AdPlacement =
  | "top_banner"
  | "mid_leaderboard_728"
  | "mid_rect_336"
  | "article_inline";

export interface Advertisement {
  id: string;
  title: string;
  sponsorName: string;
  placement: AdPlacement;
  imageUrl: string;
  targetUrl: string;
  tagline: string;
  active: boolean;
  clicks: number;
  updatedAt: string;
}

export interface OpinionItem {
  id: string;
  type: "opinion" | "interview";
  title: string;
  authorName: string;
  authorRole: string;
  excerpt: string;
  content: string;
  imageUrl: string;
  publishedAt: string;
}

export interface PhotoGalleryItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  publishedAt: string;
}

export interface SiteSettings {
  channelNameBn: string;
  channelNameEn: string;
  taglineBn: string;
  bengaliDateText: string;
  editorName: string;
  publisherName: string;
  officeAddress: string;
  phone: string;
  email: string;
  copyrightText: string;
  liveTvTitle: string;
  liveTvYoutubeUrl: string;
  liveTvActive: boolean;
  facebookUrl: string;
  youtubeUrl: string;
  xUrl: string;
  linkedinUrl: string;
  trendingTopics: string[];
  showTicker: boolean;
}

export interface PortalData {
  settings: SiteSettings;
  categories: CategoryItem[];
  articles: NewsArticle[];
  ads: Advertisement[];
  opinions: OpinionItem[];
  photos: PhotoGalleryItem[];
}

export interface PortalDatabase extends PortalData {
  schemaVersion?: number;
  adminAuth: {
    passwordHash: string | null;
    updatedAt: string | null;
  };
}
