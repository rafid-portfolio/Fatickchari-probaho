export type AdNetworkUnitKey =
  | "popunder"
  | "nativeBanner"
  | "socialBar"
  | "smartlink"
  | "banner320x50"
  | "banner300x250";

export interface AdNetworkUnitConfig {
  enabled: boolean;
  code: string;
  url?: string;
  label?: string;
  sublabel?: string;
  cta?: string;
}

export type AdNetworkConfig = Record<AdNetworkUnitKey, AdNetworkUnitConfig>;

export interface AdNetworkUnitMeta {
  key: AdNetworkUnitKey;
  title: string;
  unitName: string;
  unitId: string;
  kind: "global_script" | "native_banner" | "smartlink" | "banner_iframe";
  placementHint: string;
  placeholder: string;
  width?: number;
  height?: number;
}

export const AD_NETWORK_UNITS_ORDER: AdNetworkUnitKey[] = [
  "popunder",
  "nativeBanner",
  "socialBar",
  "smartlink",
  "banner320x50",
  "banner300x250",
];

export const AD_NETWORK_UNIT_META: Record<AdNetworkUnitKey, AdNetworkUnitMeta> = {
  popunder: {
    key: "popunder",
    title: "Popunder",
    unitName: "Popunder_1",
    unitId: "32938718",
    kind: "global_script",
    placementHint: "পাবলিক সাইটের সব পাতায় স্বয়ংক্রিয়ভাবে লোড হবে (অ্যাডমিন প্যানেলে চলবে না)",
    placeholder: `<script type="text/javascript" src="https://..."></script>`,
  },
  nativeBanner: {
    key: "nativeBanner",
    title: "Native Banner",
    unitName: "NativeBanner_1",
    unitId: "32938719",
    kind: "native_banner",
    placementHint: "হোমপেজের খবরের মাঝে ও প্রতিটি খবরের নিচে দেখাবে",
    placeholder: `<script async="async" data-cfasync="false" src="https://..."></script>\n<div id="container-..."></div>`,
  },
  socialBar: {
    key: "socialBar",
    title: "Social Bar",
    unitName: "SocialBar_1",
    unitId: "32938720",
    kind: "global_script",
    placementHint: "পাবলিক সাইটের সব পাতায় স্বয়ংক্রিয়ভাবে লোড হবে (অ্যাডমিন প্যানেলে চলবে না)",
    placeholder: `<script type="text/javascript" src="https://..."></script>`,
  },
  smartlink: {
    key: "smartlink",
    title: "Smartlink",
    unitName: "Smartlink_1",
    unitId: "32938721",
    kind: "smartlink",
    placementHint: "হোমপেজ ও খবরের নিচে স্পনসরড ব্যানার বাটন হিসেবে দেখাবে (সরাসরি https:// লিংক দিন)",
    placeholder: "https://...",
  },
  banner320x50: {
    key: "banner320x50",
    title: "Banner 320×50",
    unitName: "320x50_1",
    unitId: "32938722",
    kind: "banner_iframe",
    placementHint: "মোবাইল-ফ্রেন্ডলি ব্যানার — হোমপেজ ও খবরের ভেতরে মাঝে দেখাবে (৩২০ × ৫০)",
    placeholder: `<script type="text/javascript">\n  atOptions = { 'key': '...', 'format': 'iframe', 'height': 50, 'width': 320, 'params': {} };\n</script>\n<script type="text/javascript" src="https://.../invoke.js"></script>`,
    width: 320,
    height: 50,
  },
  banner300x250: {
    key: "banner300x250",
    title: "Banner 300×250",
    unitName: "300x250_1",
    unitId: "32938723",
    kind: "banner_iframe",
    placementHint: "হোমপেজের ডান সাইডবার ও খবরের নিচে দেখাবে (৩০০ × ২৫০)",
    placeholder: `<script type="text/javascript">\n  atOptions = { 'key': '...', 'format': 'iframe', 'height': 250, 'width': 300, 'params': {} };\n</script>\n<script type="text/javascript" src="https://.../invoke.js"></script>`,
    width: 300,
    height: 250,
  },
};

export function createEmptyAdNetworkConfig(): AdNetworkConfig {
  return {
    popunder: { enabled: false, code: "" },
    nativeBanner: { enabled: false, code: "" },
    socialBar: { enabled: false, code: "" },
    smartlink: {
      enabled: false,
      code: "",
      url: "",
      label: "স্পনসরড অফার দেখুন",
      sublabel: "বিজ্ঞাপন",
      cta: "দেখুন →",
    },
    banner320x50: { enabled: false, code: "" },
    banner300x250: { enabled: false, code: "" },
  };
}

function normalizeUnit(
  raw: unknown,
  fallback: AdNetworkUnitConfig
): AdNetworkUnitConfig {
  if (!raw || typeof raw !== "object") return { ...fallback };
  const obj = raw as Record<string, unknown>;
  return {
    enabled: Boolean(obj.enabled),
    code: typeof obj.code === "string" ? obj.code : "",
    url: typeof obj.url === "string" ? obj.url : fallback.url,
    label: typeof obj.label === "string" ? obj.label : fallback.label,
    sublabel: typeof obj.sublabel === "string" ? obj.sublabel : fallback.sublabel,
    cta: typeof obj.cta === "string" ? obj.cta : fallback.cta,
  };
}

export function parseAdNetworkConfig(raw?: string | null): AdNetworkConfig {
  const base = createEmptyAdNetworkConfig();
  const str = String(raw || "").trim();
  if (!str) return base;
  try {
    const parsed = JSON.parse(str) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return base;
    for (const key of AD_NETWORK_UNITS_ORDER) {
      base[key] = normalizeUnit(parsed[key], base[key]);
    }
    return base;
  } catch {
    return base;
  }
}

export function serializeAdNetworkConfig(config: AdNetworkConfig): string {
  return JSON.stringify(config);
}

export interface ParsedExternalScript {
  src: string;
  async: boolean;
  defer: boolean;
  dataCfAsync?: string;
}

export function normalizeSafeHttpsScriptUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;
  if (/^(?:javascript|vbscript|data):/i.test(trimmed)) return null;
  const candidate = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return null;
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname.endsWith(".local")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeSafeSmartlinkUrl(rawUrl?: string | null): string | null {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("//")) return null;
  if (/^(?:javascript|vbscript|data):/i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractExternalScriptsFromSnippet(snippet: string): ParsedExternalScript[] {
  const srcText = String(snippet || "");
  if (!srcText.trim()) return [];
  const scripts: ParsedExternalScript[] = [];
  const seen = new Set<string>();
  const tagRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(srcText)) !== null) {
    const attrs = match[1] || "";
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const rawSrc = srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || "";
    const safeSrc = normalizeSafeHttpsScriptUrl(rawSrc);
    if (!safeSrc || seen.has(safeSrc)) continue;
    seen.add(safeSrc);

    const hasAsync = /\basync(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i.test(attrs);
    const hasDefer = /\bdefer(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i.test(attrs);
    const cfMatch = attrs.match(/\bdata-cfasync\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const dataCfAsync = cfMatch?.[1] || cfMatch?.[2] || cfMatch?.[3];

    scripts.push({
      src: safeSrc,
      async: hasAsync,
      defer: hasDefer,
      ...(dataCfAsync === "false" || dataCfAsync === "true" ? { dataCfAsync } : {}),
    });
  }
  return scripts;
}

export function extractNativeContainerId(snippet: string): string | null {
  const match = String(snippet || "").match(
    /<div\b[^>]*\bid\s*=\s*(?:"([a-zA-Z0-9_-]{3,120})"|'([a-zA-Z0-9_-]{3,120})')/i
  );
  return match?.[1] || match?.[2] || null;
}

export interface ParsedBannerAtOptions {
  key: string;
  format: "iframe";
  width: number;
  height: number;
  invokeSrc: string;
}

export function parseBannerAtOptions(
  snippet: string,
  defaultWidth: number,
  defaultHeight: number
): ParsedBannerAtOptions | null {
  const text = String(snippet || "");
  if (!text.trim()) return null;

  const scripts = extractExternalScriptsFromSnippet(text);
  const invokeSrc = scripts[0]?.src || "";
  if (!invokeSrc) return null;

  const keyMatch = text.match(/['"]?key['"]?\s*:\s*['"]([a-zA-Z0-9_-]{12,80})['"]/i);
  if (!keyMatch?.[1]) return null;

  const widthMatch = text.match(/['"]?width['"]?\s*:\s*(\d{2,4})/i);
  const heightMatch = text.match(/['"]?height['"]?\s*:\s*(\d{2,4})/i);

  const width = widthMatch ? Math.min(1200, Math.max(50, Number(widthMatch[1]))) : defaultWidth;
  const height = heightMatch ? Math.min(1000, Math.max(40, Number(heightMatch[1]))) : defaultHeight;

  return {
    key: keyMatch[1],
    format: "iframe",
    width,
    height,
    invokeSrc,
  };
}

export function validateAdUnitInput(
  key: AdNetworkUnitKey,
  unit: AdNetworkUnitConfig
): { ok: boolean; error?: string } {
  const meta = AD_NETWORK_UNIT_META[key];
  if (meta.kind === "smartlink") {
    const rawUrl = String(unit.url || "").trim();
    if (!rawUrl) {
      if (unit.enabled) {
        return { ok: false, error: `${meta.title}-এর বৈধ https:// লিংক দিন।` };
      }
      return { ok: true };
    }
    if (!normalizeSafeSmartlinkUrl(rawUrl)) {
      return { ok: false, error: `${meta.title}-এর লিংক অবশ্যই http:// বা https:// হতে হবে।` };
    }
    return { ok: true };
  }

  const rawCode = String(unit.code || "").trim();
  if (!rawCode) {
    if (unit.enabled) {
      return { ok: false, error: `${meta.title}-এর GET CODE স্ক্রিপ্টটি পেস্ট করুন।` };
    }
    return { ok: true };
  }

  if (/javascript:|vbscript:|data:text\/html/i.test(rawCode)) {
    return { ok: false, error: `${meta.title}-এর কোডে অননুমোদিত লিংক পাওয়া গেছে।` };
  }

  if (meta.kind === "banner_iframe") {
    const parsed = parseBannerAtOptions(rawCode, meta.width || 300, meta.height || 250);
    if (!parsed) {
      const scripts = extractExternalScriptsFromSnippet(rawCode);
      if (scripts.length === 0) {
        return {
          ok: false,
          error: `${meta.title}-এর সঠিক Adsterra <script> কোড (atOptions ও https:// invoke.js) পেস্ট করুন।`,
        };
      }
    }
    return { ok: true };
  }

  const scripts = extractExternalScriptsFromSnippet(rawCode);
  if (scripts.length === 0) {
    return {
      ok: false,
      error: `${meta.title}-এর কোডে কোনো বৈধ https:// <script src="..."> পাওয়া যায়নি।`,
    };
  }
  return { ok: true };
}

export function buildBannerIframeSrcDoc(
  unit: AdNetworkUnitConfig,
  defaultWidth: number,
  defaultHeight: number
): string | null {
  const parsed = parseBannerAtOptions(unit.code, defaultWidth, defaultHeight);
  if (parsed) {
    const safeOptions = JSON.stringify({
      key: parsed.key,
      format: parsed.format,
      height: parsed.height,
      width: parsed.width,
      params: {},
    }).replace(/</g, "\\u003c");
    const safeSrc = parsed.invokeSrc.replace(/"/g, "&quot;");
    return `<!doctype html><html><head><meta charset="utf-8" /><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;width:100%;height:100%;}</style></head><body><script type="text/javascript">atOptions=${safeOptions};</script><script type="text/javascript" src="${safeSrc}"></script></body></html>`;
  }

  const scripts = extractExternalScriptsFromSnippet(unit.code);
  if (scripts.length === 0) return null;
  const tags = scripts
    .map((s) => {
      const attrs = [
        `src="${s.src.replace(/"/g, "&quot;")}"`,
        s.async ? "async" : "",
        s.defer ? "defer" : "",
        s.dataCfAsync ? `data-cfasync="${s.dataCfAsync}"` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `<script type="text/javascript" ${attrs}></script>`;
    })
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8" /><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;width:100%;height:100%;}</style></head><body>${tags}</body></html>`;
}

export function isAdNetworkUnitActive(
  config: AdNetworkConfig,
  key: AdNetworkUnitKey
): boolean {
  const unit = config[key];
  if (!unit || !unit.enabled) return false;
  if (key === "smartlink") {
    return Boolean(normalizeSafeSmartlinkUrl(unit.url));
  }
  return extractExternalScriptsFromSnippet(unit.code).length > 0;
}

export const AD_NETWORK_MIGRATION_SQL = `alter table public.settings add column if not exists ad_network_config text not null default '';`;
