import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/app", "/treasury", "/key", "/agent", "/activity", "/security", "/documentation", "/evidence", "/roadmap", "/token", "/settings"].map((p) => ({ url: `${BRAND.url}${p}` }));
}
