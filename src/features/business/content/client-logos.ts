/**
 * Client companies for the logo belt (landing «للشركات» band and the business pages). Same list and
 * order as the Sales Academy site (b2b_sites/sales_academy `clientLogos`); the files are its
 * one-tone copies (off-white on transparent, `public/business/clients/`), which CSS inks dark on
 * light sections. Copy new logos from there in the same form.
 */
export type ClientLogo = { name: string; src: string; width: number; height: number };

export const clientLogos: readonly ClientLogo[] = [
  { name: "جفالي", src: "/business/clients/juffali.webp", width: 200, height: 90 },
  { name: "الفنار", src: "/business/clients/alfanar.webp", width: 254, height: 88 },
  { name: "جهينة", src: "/business/clients/juhayna.webp", width: 268, height: 64 },
  { name: "GSK", src: "/business/clients/gsk.webp", width: 154, height: 44 },
  { name: "تبوك الدوائية", src: "/business/clients/tabuk.webp", width: 254, height: 62 },
  { name: "الرومانسية", src: "/business/clients/alromanisiah.webp", width: 208, height: 186 },
  { name: "الروابي للأثاث", src: "/business/clients/alrawabi.webp", width: 316, height: 46 },
  { name: "أدريس", src: "/business/clients/address.webp", width: 254, height: 114 },
  { name: "ملاذ", src: "/business/clients/malaz.webp", width: 204, height: 82 },
  { name: "سعد الدين", src: "/business/clients/saadeddin.webp", width: 136, height: 134 },
  { name: "بيت البيبا", src: "/business/clients/bayt-albeba.webp", width: 144, height: 172 },
  { name: "سنام قاف", src: "/business/clients/snan-qaf.webp", width: 222, height: 74 },
  { name: "C&B Coffee", src: "/business/clients/cb-coffee.webp", width: 192, height: 96 },
  { name: "ليمون", src: "/business/clients/lemon.webp", width: 166, height: 120 },
  { name: "رومز", src: "/business/clients/roomz.webp", width: 174, height: 50 },
  { name: "نقي", src: "/business/clients/naqi.webp", width: 190, height: 90 },
  { name: "أثمال", src: "/business/clients/atmaal.webp", width: 218, height: 64 },
  { name: "رياضة للمحاماة", src: "/business/clients/riada-law.webp", width: 294, height: 74 },
  { name: "الأصول", src: "/business/clients/alosool.webp", width: 120, height: 134 },
  { name: "ناتشورال تاتش", src: "/business/clients/natural-touch.webp", width: 166, height: 84 },
  { name: "عنوان الإضاءة", src: "/business/clients/lighting-address.webp", width: 250, height: 52 },
  { name: "ذي بيوتي سيكرتس", src: "/business/clients/beauty-secrets.webp", width: 242, height: 94 },
  { name: "فايندرا", src: "/business/clients/fayendra.webp", width: 196, height: 46 },
  { name: "المهندس للمقاولات", src: "/business/clients/almohandes.webp", width: 316, height: 66 },
  { name: "MC", src: "/business/clients/mc.webp", width: 154, height: 92 },
  { name: "كحيلان", src: "/business/clients/kaheel.webp", width: 226, height: 104 },
  { name: "ألتفيت", src: "/business/clients/ultivate.webp", width: 234, height: 48 },
  { name: "أصول الحديثة للتمويل", src: "/business/clients/osoul-modern.webp", width: 291, height: 160 },
  { name: "ناتفور", src: "/business/clients/natfur.webp", width: 426, height: 160 },
  { name: "مصدر", src: "/business/clients/masdar.webp", width: 480, height: 75 },
];
