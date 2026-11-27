"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// Sends one beacon per page view: on the first load and on every client-side
// route change. No cookies, nothing stored in the browser.
let firstView = true;

export function VisitTracker() {
  const pathname = usePathname();
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || sent.current === pathname) return;
    sent.current = pathname;

    if (pathname === "/tilastot" || pathname.startsWith("/tilastot/")) return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl === true) return;

    // Only the page the visit started on knows where the visitor came from.
    const referrer = firstView ? document.referrer : "";
    firstView = false;

    const body = JSON.stringify({
      p: pathname,
      r: referrer,
      // iPads describe themselves as Macs; touch support tells them apart.
      t: /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 1 : 0
    });

    try {
      const blob = new Blob([body], { type: "text/plain" });
      if (navigator.sendBeacon?.("/api/track", blob)) return;
    } catch {
      // Fall through to fetch.
    }
    fetch("/api/track", {
      method: "POST",
      body,
      keepalive: true,
      credentials: "same-origin",
      headers: { "Content-Type": "text/plain" }
    }).catch(() => {});
  }, [pathname]);

  return null;
}
