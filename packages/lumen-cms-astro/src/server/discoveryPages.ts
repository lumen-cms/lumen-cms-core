import type { ProjectPageStory } from 'lumen-cms-shared/core/utils/initial-props/storyblokPagesConfig'
import { getAuth0RoleOnPath } from 'lumen-cms-shared/core/utils/auth0/auth0Helpers'
import { publishedRouteStories } from './linkInventory'
import { staticRoutes } from './pages'
import { pageOptions } from './request'
import { travelStaticRoutes } from './travelPages'

interface DiscoveryPage {
 url: string
 locale: string
 story?: ProjectPageStory
 travel?: boolean
}

export async function discoveryPages(site: URL) {
 const options = pageOptions()
 const [routes, stories] = await Promise.all([
  staticRoutes(), publishedRouteStories(options.locales, !!process.env.PUBLIC_FIELD_LEVEL_TRANSLATION),
 ])
 const inventory = new Map(stories.map(story => [
  `${'locale' in story ? story.locale : ''}:${story.full_slug}`, story,
 ]))
 const ignored = (process.env.SITEMAP_IGNORE_PATH || '').split(',').filter(Boolean).concat('demo-content')
 const pages = new Map<string, DiscoveryPage>()
 function add(path: string, locale: string, story?: ProjectPageStory, travel = false) {
  const location = new URL(site.origin)
  location.pathname = path // Preserve trailing spaces in travel slugs.
  if (!pages.has(location.href)) pages.set(location.href, { url: location.href, locale, story, travel })
 }
 const excluded = (slug: string) => /(?:^|\/)error-404(?:\/|$)/.test(slug) || ignored.some(path => slug.includes(path))
 for (const route of routes) {
  const { cmsSlug, locale } = route.props
  if (excluded(cmsSlug) || getAuth0RoleOnPath('/' + cmsSlug, route.props)) continue
  const story = inventory.get(`${locale}:${cmsSlug}`) || inventory.get(`:${cmsSlug}`)
  if (String(story?.content.meta_robots) === 'true') continue
  add('/' + (route.params.slug || ''), locale, story)
 }
 if (process.env.TRAVELS_SLUG) {
  for (const route of await travelStaticRoutes(options)) {
   const { slug } = route.params
   if (!excluded(slug) && !getAuth0RoleOnPath(slug, route.props || options)) {
    add('/' + slug, route.props?.locale || options.defaultLocale, undefined, true)
   }
  }
 }
 return pages
}
