export function getSafeHref(raw: string): string {
  const value = (raw || "").trim();
  if (!value) return "#";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "#";
  } catch {
    return "#";
  }
}

export function getSafeImageSrc(raw: string): string {
  const value = (raw || "").trim();
  if (!value) return "";
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)) {
    return value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function getYoutubeEmbedUrl(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  const idRegex = /^[A-Za-z0-9_-]{11}$/;
  if (idRegex.test(trimmed)) {
    return `https://www.youtube.com/embed/${trimmed}`;
  }
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    let videoId = "";
    if (host === "youtu.be") {
      videoId = url.pathname.replace(/^\//, "").split("/")[0] || "";
    } else if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      if (url.pathname.startsWith("/embed/")) {
        videoId = url.pathname.replace("/embed/", "").split("/")[0] || "";
      } else if (url.pathname.startsWith("/live/")) {
        videoId = url.pathname.replace("/live/", "").split("/")[0] || "";
      } else if (url.pathname.startsWith("/shorts/")) {
        videoId = url.pathname.replace("/shorts/", "").split("/")[0] || "";
      } else {
        videoId = url.searchParams.get("v") || "";
      }
    }
    if (videoId && idRegex.test(videoId)) {
      return `https://www.youtube.com/embed/${videoId}`;
    }
    return "";
  } catch {
    return "";
  }
}
