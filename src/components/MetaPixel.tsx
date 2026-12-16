"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || "";

/**
 * Optional Meta Pixel loader for Facebook / Instagram Ads optimization.
 * Renders nothing (0 network overhead) unless NEXT_PUBLIC_META_PIXEL_ID is set.
 */
export default function MetaPixel() {
  const pathname = usePathname();

  useEffect(() => {
    if (!PIXEL_ID || pathname.startsWith("/admin")) return;
    const fbq = (window as unknown as { fbq?: (cmd: string, ev: string) => void })
      .fbq;
    if (typeof fbq === "function") {
      try {
        fbq("track", "PageView");
      } catch {
        // ignore
      }
    }
  }, [pathname]);

  if (!PIXEL_ID || !/^\d{5,25}$/.test(PIXEL_ID)) {
    return null;
  }

  return (
    <Script
      id="meta-pixel-init"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${PIXEL_ID}');fbq('track','PageView');`,
      }}
    />
  );
}
