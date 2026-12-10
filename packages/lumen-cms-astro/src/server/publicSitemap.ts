import type { APIRoute } from 'astro'
import { renderSitemap } from 'lumen-cms-shared/server/sitemap'
import { discoveryPages } from './discoveryPages'

export const GET: APIRoute = async ({ site }) => {
 if (process.env.LUMEN_BUILD_MODE !== 'public') return new Response(null, { status: 404 })
 if (!site) throw new Error('A public site URL is required for the sitemap')
 const pages = await discoveryPages(site)
 const entries = Array.from(pages.values(), ({ url, story }) => ({ url, lastmod: story?.published_at || undefined }))
 return new Response(await renderSitemap(entries, site.origin), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } })
}
