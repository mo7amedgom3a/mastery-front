/** The ad platforms' pixels, as `GET /api/v1/ad-pixels` returns them (staff edit them in the admin). */
export type AdPlatform = "meta" | "snapchat" | "tiktok" | "x" | "google_ads";

export type AdPixel = {
  platform: AdPlatform;
  pixel_id: string;
  /** X: event ids (`tw-…`). Google Ads: conversion labels. The other platforms name their own events. */
  events?: { [name: string]: string };
};

/** Used only while the API can't be read (down, or not deployed yet). These ids are public. */
export const DEFAULT_AD_PIXELS: AdPixel[] = [
  { platform: "meta", pixel_id: "373844754386137", events: {} },
  { platform: "snapchat", pixel_id: "37bed984-3fe1-4120-840d-c8789fa7a8c3", events: {} },
  { platform: "tiktok", pixel_id: "CC59C6BC77UBH2MMA160", events: {} },
  {
    platform: "x",
    pixel_id: "o3m5r",
    events: { sign_up: "tw-o3m5r-rdw3z", purchase: "tw-o3m5r-okonh", add_to_cart: "tw-o3m5r-rhhkr" },
  },
  {
    platform: "google_ads",
    pixel_id: "AW-16538750283",
    events: { purchase: "x-dCCPPhqqEdEMuapc49", add_to_cart: "5N3BCLbqs6EdEMuapc49" },
  },
];

/** Every host the pixels load a script from; next.config.ts puts them in the CSP. */
export const AD_PIXEL_SCRIPT_HOSTS = [
  "https://connect.facebook.net",
  "https://sc-static.net",
  "https://tr.snapchat.com",
  "https://analytics.tiktok.com",
  "https://static.ads-twitter.com",
  "https://www.googletagmanager.com",
  "https://www.googleadservices.com",
  "https://googleads.g.doubleclick.net",
  "https://www.google.com",
] as const;
