"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import {
  ALLOWED_PIXEL_HOSTNAME,
  META_PIXEL_ID,
  isAllowedPixelHost,
  trackPageView,
} from "@/lib/analytics/meta-pixel";

export function MetaPixel() {
  const pathname = usePathname();
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    if (!META_PIXEL_ID || !isAllowedPixelHost()) return;
    if (lastTrackedPath.current === null) {
      lastTrackedPath.current = pathname;
      return;
    }
    if (lastTrackedPath.current === pathname) return;
    lastTrackedPath.current = pathname;
    trackPageView();
  }, [pathname]);

  if (!META_PIXEL_ID) return null;

  const initScript = [
    `if(window.location.hostname==='${ALLOWED_PIXEL_HOSTNAME}'){`,
    "!function(f,b,e,v,n,t,s)",
    "{if(f.fbq)return;n=f.fbq=function(){n.callMethod?",
    "n.callMethod.apply(n,arguments):n.queue.push(arguments)};",
    "if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';",
    "n.queue=[];t=b.createElement(e);t.async=!0;",
    "t.src=v;s=b.getElementsByTagName(e)[0];",
    "s.parentNode.insertBefore(t,s)}(window, document,'script',",
    "'https://connect.facebook.net/en_US/fbevents.js');",
    `fbq('init', '${META_PIXEL_ID}');`,
    "fbq('track', 'PageView');",
    "}",
  ].join("");

  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {initScript}
    </Script>
  );
}
