import type { MetadataRoute } from "next";
import { company } from "../lib/company";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${company.url}/` }, { url: `${company.url}/kuntotutkimukset` }];
}
