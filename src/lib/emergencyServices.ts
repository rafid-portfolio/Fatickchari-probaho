export interface EmergencyServiceItem {
  id: string;
  name: string;
  category: string;
  phone: string;
  note: string;
}

const BANGLA_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function banglaDigitsToAscii(value: string): string {
  return String(value || "").replace(/[০-৯]/g, (ch) => {
    const idx = BANGLA_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

export function buildEmergencyTelHref(phone: string): string {
  const ascii = banglaDigitsToAscii(phone).trim();
  if (!ascii) return "";
  const hasLeadingPlus = ascii.startsWith("+");
  const digits = ascii.replace(/\D/g, "");
  if (!digits) return "";
  return `tel:${hasLeadingPlus ? "+" : ""}${digits}`;
}

export function parseEmergencyServicesJson(raw?: string | null): EmergencyServiceItem[] {
  const text = String(raw || "").trim();
  if (!text) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    const items: EmergencyServiceItem[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const row = parsed[i];
      if (!row || typeof row !== "object") continue;
      const obj = row as Record<string, unknown>;
      const name = String(obj.name || "").trim();
      const phone = String(obj.phone || "").trim();
      if (!name || !phone) continue;
      const category = String(obj.category || "").trim();
      const note = String(obj.note || "").trim();
      const id = String(obj.id || `em-${i}`).trim() || `em-${i}`;
      items.push({ id, name, category, phone, note });
    }
    return items;
  } catch {
    return [];
  }
}

export function serializeEmergencyServices(items: EmergencyServiceItem[]): string {
  const cleaned = items
    .map((item, idx) => ({
      id: String(item.id || `em-${Date.now()}-${idx}`).trim(),
      name: String(item.name || "").trim(),
      category: String(item.category || "").trim(),
      phone: String(item.phone || "").trim(),
      note: String(item.note || "").trim(),
    }))
    .filter((item) => Boolean(item.name && item.phone));
  return JSON.stringify(cleaned);
}
