import { useEffect, useState } from "react";
import { MobileAdminApp } from "./components/mobile-admin/MobileAdminApp";
import { PublicPortalRouter } from "./components/public-portal/PublicPortalRouter";

function checkIsAdminContext(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return (
    window.location.pathname.startsWith("/admin") ||
    host.includes("probaho-admin")
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(checkIsAdminContext);

  useEffect(() => {
    const onPopState = () => {
      setIsAdminRoute(checkIsAdminContext());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const manifestId = "admin-pwa-manifest";
    const robotsId = "admin-robots-meta";

    if (isAdminRoute) {
      document.title = "ফটিকছড়ি প্রবাহ অ্যাডমিন";
      if (!document.getElementById(manifestId)) {
        const link = document.createElement("link");
        link.id = manifestId;
        link.rel = "manifest";
        link.href = "/admin-manifest.webmanifest";
        document.head.appendChild(link);
      }
      if (!document.getElementById(robotsId)) {
        const meta = document.createElement("meta");
        meta.id = robotsId;
        meta.name = "robots";
        meta.content = "noindex, nofollow";
        document.head.appendChild(meta);
      }
    } else {
      document.getElementById(manifestId)?.remove();
      document.getElementById(robotsId)?.remove();
    }
  }, [isAdminRoute]);

  if (isAdminRoute) {
    return <MobileAdminApp />;
  }

  return <PublicPortalRouter />;
}
