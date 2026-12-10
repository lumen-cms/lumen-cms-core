import type { APIRoute } from 'astro'
import type { GlobalStoryblok } from 'lumen-cms-shared/core/typings/generated/components-schema'
import { CONFIG } from 'lumen-cms-shared/core/utils/config'
import { fetchSettings } from 'lumen-cms-shared/core/utils/initial-props/storyblokDeliveryResolver'
import { getLinkAttrs, type LinkType } from '../lib/links'
import { discoveryPages } from './discoveryPages'
import { pageOptions } from './request'

function markdown(value?: string) {
 return (value || '').trim().replace(/\s+/g, ' ').replace(/[\\`*_\[\]<>|~]/g, '\\$&')
}

type NavBlock = { body?: NavBlock[]; link?: LinkType; name?: string; label?: unknown; text?: string }
function* navigation(blocks: readonly NavBlock[]): Generator<{ link: LinkType; label?: string }> {
 for (const block of blocks) {
  if (block.link && ['story', 'url'].includes(block.link.linktype || '')) {
   yield { link: block.link, label: typeof block.label === 'string' ? block.label : block.name || block.text }
  }
  if (Array.isArray(block.body)) yield* navigation(block.body)
 }
}

async function globalSettings(locale: string, defaultLocale: string) {
 const settingsLocale = locale !== defaultLocale || CONFIG.enableLocaleSuffix ? locale : undefined
 const response = await fetchSettings({
  locale: settingsLocale,
  requestParams: {
   version: 'published',
   ...(CONFIG.fieldLevelTranslation && settingsLocale ? { language: settingsLocale } : {}),
  },
 })
 return response?.data?.story?.content as GlobalStoryblok | undefined
}

export const GET: APIRoute = async ({ site }) => {
 if (process.env.LUMEN_BUILD_MODE !== 'public') return new Response(null, { status: 404 })
 if (!site) throw new Error('A public site URL is required for llms.txt')
 const { locales, defaultLocale } = pageOptions()
 const [pages, settings] = await Promise.all([
  discoveryPages(site), Promise.all(locales.map(locale => globalSettings(locale, defaultLocale))),
 ])
 const home = pages.get(site.origin + '/')
 const lines = ['# ' + markdown(settings[0]?.website_title?.trim() || site.hostname)]
 if (home?.story?.content.meta_description) lines.push('', '> ' + markdown(home.story.content.meta_description))

 const seen = new Set<string>()
 for (const [index, locale] of locales.entries()) {
  const root = new URL(locale === defaultLocale ? '/' : '/' + locale, site.origin)
  const links: string[] = []
  function append(url: string, label?: string) {
   const page = pages.get(url)
   if (!page || page.locale !== locale || (!page.story && !page.travel) || seen.has(url)) return
   seen.add(url)
   const title = label?.trim() || page.story?.content.meta_title || page.story?.name || new URL(url).pathname
   const description = markdown(page.story?.content.meta_description)
   const destination = url.replace(/[()]/g, char => char === '(' ? '%28' : '%29')
   links.push(`- [${markdown(title)}](${destination})${description ? ': ' + description : ''}`)
  }
  append(root.href)
  const global = settings[index]
  const rows = global?.multi_toolbar?.filter(row => !row.is_system_bar) || []
  const drawer = global?.drawer_body?.length ? global.drawer_body : rows.length ? [] : global?.toolbar || []
  // A field translation can share both its UUID and its CMS slug with the
  // default language. Qualify that slug before applying the public link rules.
  const storyLinkIndex: Record<string, string> = {}
  for (const { story, locale: language } of pages.values()) {
   if (!story || (process.env.PUBLIC_FIELD_LEVEL_TRANSLATION && language !== locale)) continue
   const slug = story.full_slug
   storyLinkIndex[story.uuid] = language !== defaultLocale && !slug.startsWith(language + '/') ? language + '/' + slug : slug
  }
  for (const { link, label } of navigation([...rows, ...drawer] as NavBlock[])) {
   const id = link.id || link.story?.uuid
   if (link.linktype === 'story' && id && !storyLinkIndex[id]) continue
   const targetLink = link.linktype === 'url' && !link.cached_url ? { ...link, cached_url: link.url } : link
   const { href } = getLinkAttrs(targetLink, {}, { locales, defaultLocale, storyLinkIndex })
   if (!href || /^[?#]/.test(href)) continue
   const target = URL.parse(href, root.href.replace(/\/?$/, '/'))
   if (target?.origin === site.origin) append(site.origin + (target.pathname.replace(/\/+$/, '') || '/'), label)
  }
  if (links.length) lines.push('', '## ' + markdown(locale), '', ...links)
 }
 lines.push('', '## Sitemap', '', `- [Sitemap](${site.origin}/sitemap.xml)`, '')
 return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
