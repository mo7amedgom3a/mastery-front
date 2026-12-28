import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${siteConfig.name} | ${siteConfig.nameEn}`,
    short_name: siteConfig.name,
    description: siteConfig.shareDescription,
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    display: "standalone",
    background_color: "#17161b",
    theme_color: "#17161b",
    icons: [
      { src: "/brand/ma-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: siteConfig.logo.url, sizes: `${siteConfig.logo.width}x${siteConfig.logo.height}`, type: "image/png" },
      { src: "/brand/ma-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
