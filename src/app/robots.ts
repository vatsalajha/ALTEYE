import type { MetadataRoute } from "next";
/** Search results are left out of search engines: the filters make endless addresses. Records, firms and offices are open to them. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/moderate", "/records?", "/report?", "/map?"] } };
}
