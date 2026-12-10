export type NewsCategory = "World" | "Economy" | "Science" | "Culture" | "Policy";

export interface Article {
  id: string;
  kicker: string;
  category: NewsCategory;
  title: string;
  deck: string;
  author: string;
  date: string;
  readTime: string;
  imageUrl?: string;
  figureCaption: string;
  pullQuote: string;
  paragraphs: string[];
  keyTakeaways: string[];
}

export interface KeyMetric {
  label: string;
  value: string;
  context: string;
}

export interface NewsEdition {
  editionTitle: string;
  editionSubtitle: string;
  documentScope: string;
  keyMetrics: KeyMetric[];
  leadStory: Article;
  secondaryFeatures: Article[];
  wireDispatches: Article[];
}

export interface SavedEditionRecord {
  id: string;
  sourceFileName: string;
  analyzedAt: string;
  language: "English" | "Bengali";
  edition: NewsEdition;
}
