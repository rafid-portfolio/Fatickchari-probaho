import React, { useEffect } from "react";
import {
  extractExternalScriptsFromSnippet,
  parseAdNetworkConfig,
} from "../../lib/adNetwork";

interface GlobalAdNetworkScriptsProps {
  rawConfig?: string | null;
}

/**
 * Safely mounts enabled site-wide Adsterra scripts (Popunder & Social Bar)
 * strictly on public portal pages (never on /admin).
 * Only valid https:// <script src="..."> URLs extracted from saved config are appended.
 */
export const GlobalAdNetworkScripts: React.FC<GlobalAdNetworkScriptsProps> = ({
  rawConfig,
}) => {
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (window.location.pathname.startsWith("/admin")) return;

    const config = parseAdNetworkConfig(rawConfig);
    const units: Array<{ key: string; enabled: boolean; code: string }> = [
      { key: "popunder", enabled: config.popunder.enabled, code: config.popunder.code },
      { key: "socialBar", enabled: config.socialBar.enabled, code: config.socialBar.code },
    ];

    const appended: HTMLScriptElement[] = [];

    for (const unit of units) {
      if (!unit.enabled) continue;
      const scripts = extractExternalScriptsFromSnippet(unit.code);
      for (const s of scripts) {
        const marker = `fp-adnet-${unit.key}-${s.src}`;
        const alreadyLoaded = Array.from(
          document.querySelectorAll("script[data-fp-adnet]")
        ).some((node) => node.getAttribute("data-fp-adnet") === marker);
        if (alreadyLoaded) {
          continue;
        }
        const el = document.createElement("script");
        el.type = "text/javascript";
        el.src = s.src;
        el.async = s.async !== false;
        if (s.defer) el.defer = true;
        if (s.dataCfAsync) {
          el.setAttribute("data-cfasync", s.dataCfAsync);
        }
        el.setAttribute("data-fp-adnet", marker);
        el.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
        document.body.appendChild(el);
        appended.push(el);
      }
    }

    return () => {
      // Do not forcibly tear down popunder scripts during SPA navigation to prevent duplicate triggers
      void appended;
    };
  }, [rawConfig]);

  return null;
};
