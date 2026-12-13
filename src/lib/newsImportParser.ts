export interface ParsedSmartNews {
  title: string;
  body: string;
  categoryHint: string | null;
  firstUrl: string | null;
}

const CATEGORY_KEYWORDS: Array<{ category: string; pattern: RegExp }> = [
  { category: "ফটিকছড়ি", pattern: /ফটিকছড়ি|ফটিকছড়ি|নাজিরহাট|ভুজপুর|নানুপুর|মাইজভান্ডার|fatickchari/i },
  { category: "চট্টগ্রাম", pattern: /চট্টগ্রাম|চট্টলা|chattogram|chittagong|কক্সবাজার|রাউজান|হাটহাজারী/i },
  { category: "খেলা", pattern: /ক্রিকেট|ফুটবল|বিশ্বকাপ|খেলা|টাইগার|ম্যাচ|গোল|উইকেট|বিপিএল|আইপিএল/i },
  { category: "রাজনীতি", pattern: /নির্বাচন|বিএনপি|আওয়ামী|জামায়াত|সংসদ|রাজনীতি|প্রার্থী|সমাবেশ|দলীয়/i },
  { category: "শিক্ষা", pattern: /পরীক্ষা|স্কুল|কলেজ|বিশ্ববিদ্যালয়|ভর্তি|শিক্ষার্থী|ফলাফল|এসএসসি|এইচএসসি/i },
  { category: "অর্থনীতি", pattern: /ব্যাংক|টাকা|ডলার|বাজার|দাম|বাণিজ্য|রপ্তানি|বাজেট|শেয়ার/i },
  { category: "আন্তর্জাতিক", pattern: /যুক্তরাষ্ট্র|ভারত|পাকিস্তান|চীন|রাশিয়া|ইউক্রেন|ফিলিস্তিন|গাজা|জাতিসংঘ|ইসরায়েল/i },
  { category: "মতামত", pattern: /মতামত|কলাম|সম্পাদকীয়|বিশ্লেষণ/i },
];

export function detectCategoryFromText(text: string, allowedCategories: string[]): string | null {
  const hay = String(text || "");
  if (!hay.trim()) return null;

  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.pattern.test(hay)) {
      const matched = allowedCategories.find((c) => c === rule.category);
      if (matched) return matched;
    }
  }
  return null;
}

export function isSingleHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return /^https?:\/\/[^\s]+$/i.test(trimmed);
}

export function isFacebookUrl(raw: string): boolean {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase();
    return (
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host === "fb.com" ||
      host.endsWith(".fb.com") ||
      host === "fb.watch"
    );
  } catch {
    return false;
  }
}

export function parsePastedNewsText(
  rawText: string,
  allowedCategories: string[] = []
): ParsedSmartNews {
  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\u200B/g, "")
    .trim();

  const urlMatch = normalized.match(/https?:\/\/[^\s<>()]+/i);
  const firstUrl = urlMatch ? urlMatch[0] : null;

  const lines = normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  // Strip pure hashtag / "see more" noise lines from title candidacy
  const cleanLineForTitle = (line: string) =>
    line
      .replace(/^(?:🔴|⚡|🚨|📢|📰|📌|✅|▶️|👉|▪️|•|\*|-)+\s*/u, "")
      .replace(/^#+\S+(?:\s+#+\S+)*$/g, "")
      .trim();

  let title = "";
  let bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const candidate = cleanLineForTitle(lines[i]);
    if (!candidate || /^https?:\/\//i.test(candidate)) continue;

    if (candidate.length <= 150) {
      title = candidate;
      bodyLines = lines.slice(i + 1);
    } else {
      // Long single paragraph pasted from Facebook: split at first sentence break (। or . or ? or !)
      const sentenceMatch = candidate.match(/^(.{18,140}?[।?!.])\s+([\s\S]+)$/);
      if (sentenceMatch) {
        title = sentenceMatch[1].trim();
        bodyLines = [sentenceMatch[2].trim(), ...lines.slice(i + 1)];
      } else {
        title = `${candidate.slice(0, 110).trim()}...`;
        bodyLines = [candidate, ...lines.slice(i + 1)];
      }
    }
    break;
  }

  // Filter out trailing pure-URL lines or pure-hashtag blocks if body already has content
  const filteredBodyLines = bodyLines.filter((line) => {
    if (/^See more$/i.test(line) || /^আরও দেখুন$/i.test(line)) return false;
    return true;
  });

  const body =
    filteredBodyLines.length > 0 ? filteredBodyLines.join("\n\n") : title;

  const categoryHint = detectCategoryFromText(`${title}\n${body}`, allowedCategories);

  return {
    title,
    body,
    categoryHint,
    firstUrl,
  };
}
