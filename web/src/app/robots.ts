import type { MetadataRoute } from "next";
import { BASE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/api/v1/media/"], disallow: ["/api/", "/admin", "/account", "/cart", "/sign-in"] }],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
