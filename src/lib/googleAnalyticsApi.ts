export interface Ga4PropertySummary {
  propertyId: string;
  displayName: string;
  accountName: string;
}

export interface Ga4DailyMetric {
  day: string;
  activeUsers: number;
  views: number;
  sessions: number;
}

export interface Ga4TopPage {
  path: string;
  title: string;
  views: number;
  activeUsers: number;
}

export interface Ga4LiveReport {
  propertyId: string;
  rangeDays: 7 | 30;
  realtimeActiveUsers: number;
  realtimeViews: number;
  totalActiveUsers: number;
  totalViews: number;
  totalSessions: number;
  avgEngagementSeconds: number;
  daily: Ga4DailyMetric[];
  topPages: Ga4TopPage[];
  fetchedAt: string;
}

export class Ga4ApiError extends Error {
  status: number;
  isUnauthorized: boolean;
  isApiDisabled: boolean;

  constructor(
    message: string,
    status: number,
    isUnauthorized = false,
    isApiDisabled = false
  ) {
    super(message);
    this.name = "Ga4ApiError";
    this.status = status;
    this.isUnauthorized = isUnauthorized;
    this.isApiDisabled = isApiDisabled;
  }
}

export function cleanGa4PropertyId(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "").trim();
  return /^\d{4,20}$/.test(digits) ? digits : "";
}

function formatGaDateToIso(gaDate: string): string {
  const clean = String(gaDate || "").trim();
  if (/^\d{8}$/.test(clean)) {
    return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
  }
  return clean;
}

async function parseGoogleApiError(res: Response, fallback: string): Promise<Ga4ApiError> {
  let rawMessage = fallback;
  try {
    const json = (await res.json()) as {
      error?: {
        message?: string;
        status?: string;
      };
    };
    if (json?.error?.message) {
      rawMessage = json.error.message;
    }
  } catch {
    // Keep fallback
  }

  const lower = rawMessage.toLowerCase();
  const isUnauthorized = res.status === 401;
  const isApiDisabled =
    res.status === 403 &&
    (lower.includes("has not been used in project") ||
      lower.includes("is disabled") ||
      lower.includes("service_disabled") ||
      lower.includes("accessnotconfigured"));

  let friendly = rawMessage;
  if (isUnauthorized) {
    friendly = "Google সেশনের মেয়াদ শেষ হয়েছে — অনুগ্রহ করে আবার Google দিয়ে সংযুক্ত হন।";
  } else if (isApiDisabled) {
    friendly =
      "Google Cloud প্রজেক্টে Google Analytics Admin API এবং Google Analytics Data API চালু করা প্রয়োজন।";
  } else if (res.status === 403) {
    friendly =
      "এই Google অ্যাকাউন্টে নির্বাচিত GA4 Property দেখার অনুমতি নেই বা অ্যাক্সেস সীমিত।";
  }

  return new Ga4ApiError(friendly, res.status, isUnauthorized, isApiDisabled);
}

export async function fetchGa4AccountSummaries(
  accessToken: string
): Promise<Ga4PropertySummary[]> {
  const res = await fetch(
    "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=100",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    throw await parseGoogleApiError(
      res,
      "Google Analytics প্রপার্টি তালিকা লোড করা যায়নি।"
    );
  }

  const payload = (await res.json()) as {
    accountSummaries?: Array<{
      displayName?: string;
      propertySummaries?: Array<{
        property?: string;
        displayName?: string;
      }>;
    }>;
  };

  const results: Ga4PropertySummary[] = [];
  for (const acct of payload.accountSummaries || []) {
    const accountName = String(acct.displayName || "Google Analytics Account");
    for (const prop of acct.propertySummaries || []) {
      const propId = cleanGa4PropertyId(prop.property);
      if (!propId) continue;
      results.push({
        propertyId: propId,
        displayName: String(prop.displayName || `Property ${propId}`),
        accountName,
      });
    }
  }
  return results;
}

export async function fetchGa4MeasurementIdForProperty(
  accessToken: string,
  propertyId: string
): Promise<string | null> {
  const cleanId = cleanGa4PropertyId(propertyId);
  if (!cleanId) return null;

  try {
    const res = await fetch(
      `https://analyticsadmin.googleapis.com/v1beta/properties/${cleanId}/dataStreams`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (!res.ok) return null;

    const data = (await res.json()) as {
      dataStreams?: Array<{
        type?: string;
        webStreamData?: {
          measurementId?: string;
        };
      }>;
    };

    const webStream = (data.dataStreams || []).find(
      (stream) =>
        stream.type === "WEB_DATA_STREAM" && stream.webStreamData?.measurementId
    );
    return webStream?.webStreamData?.measurementId || null;
  } catch {
    return null;
  }
}

interface Ga4RunReportResponse {
  rows?: Array<{
    dimensionValues?: Array<{ value?: string }>;
    metricValues?: Array<{ value?: string }>;
  }>;
}

export async function fetchGa4FullReport(
  accessToken: string,
  propertyId: string,
  rangeDays: 7 | 30 = 7
): Promise<Ga4LiveReport> {
  const cleanId = cleanGa4PropertyId(propertyId);
  if (!cleanId) {
    throw new Ga4ApiError("সঠিক GA4 Property ID নির্বাচন করুন।", 400);
  }

  const startDate = rangeDays === 30 ? "29daysAgo" : "6daysAgo";
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const [realtimeRes, overviewRes, topPagesRes] = await Promise.all([
    fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${cleanId}:runRealtimeReport`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          metrics: [{ name: "activeUsers" }, { name: "screenPageViews" }],
        }),
      }
    ),
    fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${cleanId}:runReport`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          dateRanges: [{ startDate, endDate: "today" }],
          dimensions: [{ name: "date" }],
          metrics: [
            { name: "activeUsers" },
            { name: "screenPageViews" },
            { name: "sessions" },
            { name: "userEngagementDuration" },
          ],
          orderBys: [{ dimension: { dimensionName: "date" } }],
          limit: 31,
        }),
      }
    ),
    fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${cleanId}:runReport`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          dateRanges: [{ startDate, endDate: "today" }],
          dimensions: [{ name: "pagePath" }, { name: "pageTitle" }],
          metrics: [{ name: "screenPageViews" }, { name: "activeUsers" }],
          orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
          limit: 10,
        }),
      }
    ),
  ]);

  if (!overviewRes.ok) {
    throw await parseGoogleApiError(
      overviewRes,
      "Google Analytics রিপোর্ট লোড করা যায়নি।"
    );
  }

  let realtimeActiveUsers = 0;
  let realtimeViews = 0;
  if (realtimeRes.ok) {
    const rtData = (await realtimeRes.json()) as Ga4RunReportResponse;
    for (const row of rtData.rows || []) {
      realtimeActiveUsers += Number(row.metricValues?.[0]?.value || 0);
      realtimeViews += Number(row.metricValues?.[1]?.value || 0);
    }
  }

  const overviewData = (await overviewRes.json()) as Ga4RunReportResponse;
  const daily: Ga4DailyMetric[] = [];
  let totalActiveUsers = 0;
  let totalViews = 0;
  let totalSessions = 0;
  let totalEngagementSec = 0;

  for (const row of overviewData.rows || []) {
    const rawDate = row.dimensionValues?.[0]?.value || "";
    const activeUsers = Number(row.metricValues?.[0]?.value || 0);
    const views = Number(row.metricValues?.[1]?.value || 0);
    const sessions = Number(row.metricValues?.[2]?.value || 0);
    const engagementSec = Number(row.metricValues?.[3]?.value || 0);

    totalActiveUsers += activeUsers;
    totalViews += views;
    totalSessions += sessions;
    totalEngagementSec += engagementSec;

    if (rawDate) {
      daily.push({
        day: formatGaDateToIso(rawDate),
        activeUsers,
        views,
        sessions,
      });
    }
  }

  const topPages: Ga4TopPage[] = [];
  if (topPagesRes.ok) {
    const topData = (await topPagesRes.json()) as Ga4RunReportResponse;
    for (const row of topData.rows || []) {
      const path = String(row.dimensionValues?.[0]?.value || "/");
      const title = String(row.dimensionValues?.[1]?.value || path);
      const views = Number(row.metricValues?.[0]?.value || 0);
      const activeUsers = Number(row.metricValues?.[1]?.value || 0);
      topPages.push({ path, title, views, activeUsers });
    }
  }

  return {
    propertyId: cleanId,
    rangeDays,
    realtimeActiveUsers,
    realtimeViews,
    totalActiveUsers,
    totalViews,
    totalSessions,
    avgEngagementSeconds:
      totalActiveUsers > 0 ? Math.round(totalEngagementSec / totalActiveUsers) : 0,
    daily,
    topPages,
    fetchedAt: new Date().toISOString(),
  };
}
