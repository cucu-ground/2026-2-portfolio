import type { MetadataRoute } from 'next';
import { getProjects } from '@/lib/portfolio';
import { siteUrl } from '@/lib/site';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const projects = await getProjects();
  return [
    { url: `${siteUrl}/`, lastModified: now, priority: 1 },
    ...projects.map((p) => ({ url: `${siteUrl}/projects/${p.slug}`, lastModified: now, priority: 0.8 })),
    { url: `${siteUrl}/activity`, lastModified: now, priority: 0.7 },
    { url: `${siteUrl}/guestbook`, lastModified: now, priority: 0.5 },
  ];
}
