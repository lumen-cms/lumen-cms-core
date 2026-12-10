import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GET } from '../../packages/lumen-cms-astro/src/server/llms'
import { createStaticRoutes } from '../../packages/lumen-cms-shared/src/server/routes'

const mocks = vi.hoisted(() => ({ routes: vi.fn(), stories: vi.fn(), settings: vi.fn() }))
vi.mock('../../packages/lumen-cms-astro/src/server/pages', () => ({ staticRoutes: mocks.routes }))
vi.mock('../../packages/lumen-cms-astro/src/server/linkInventory', () => ({ publishedRouteStories: mocks.stories }))
vi.mock('../../packages/lumen-cms-shared/src/core/utils/initial-props/storyblokDeliveryResolver', () => ({ fetchSettings: mocks.settings }))
const site = new URL('https://example.test')
const get = () => GET({ site } as never)
function story(full_slug: string, locale = 'en', uuid = full_slug, meta_robots = false) {
 return { uuid, full_slug, locale, name: full_slug, content: { meta_title: 'Title ' + full_slug, meta_description: 'About ' + full_slug, meta_robots } }
}
function inventory(stories: ReturnType<typeof story>[]) {
 mocks.stories.mockResolvedValue(stories)
 mocks.routes.mockResolvedValue(createStaticRoutes(stories, { locales: ['en', 'de'], defaultLocale: 'en' }))
}
const link = (url: string, label?: string) => ({ label, link: { linktype: 'url', cached_url: url } })
const byId = { link: { linktype: 'story', id: 'pricing', cached_url: 'stale' } }
beforeEach(() => {
 vi.stubEnv('LUMEN_BUILD_MODE', 'public')
 vi.stubEnv('LUMEN_LOCALES', 'en,de')
 vi.stubEnv('TRAVELS_SLUG', '')
 mocks.settings.mockResolvedValue(null)
})
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks() })

it('renders localized public links from nested menus and drawers in CMS order', async () => {
 vi.stubEnv('PUBLIC_FIELD_LEVEL_TRANSLATION', '1')
 inventory([story('home'), story('pricing'), story('contact'), story('home', 'de'), story('preise', 'de', 'pricing')])
 mocks.settings.mockImplementation(async ({ locale, requestParams }) => {
  expect(requestParams.version).toBe('published')
  return { data: { story: { content: {
   website_title: 'A [site]', multi_toolbar: [{ body: [{ body: [{ body: [{ ...byId, label: locale ? 'Preise' : 'Plans [new]' }] }] }] }],
   drawer_body: [byId, link('/contact#main'), link('https://outside.test/contact')],
  } } } }
 })
 const response = await get()
 expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8')
 expect(await response.text()).toBe([
  '# A \\[site\\]', '', '> About home', '', '## en', '',
  '- [Title home](https://example.test/): About home',
  '- [Plans \\[new\\]](https://example.test/pricing): About pricing',
  '- [Title contact](https://example.test/contact): About contact', '', '## de', '',
  '- [Title home](https://example.test/de): About home',
  '- [Preise](https://example.test/de/preise): About preise',
  '', '## Sitemap', '', '- [Sitemap](https://example.test/sitemap.xml)', '',
 ].join('\n'))
 expect(mocks.settings).toHaveBeenCalledTimes(2)
})

it('omits explicitly linked excluded, protected, hidden and unpublished targets', async () => {
 vi.stubEnv('SITEMAP_IGNORE_PATH', 'foo.bar')
 vi.stubEnv('AUTH_PATH_REQUIRED_ROLES', JSON.stringify([{ path: '/members', roles: ['member'] }]))
 const hidden = ['nested/error-404', 'demo-content/sample', 'foo.bar', 'members/only', 'hidden', 'draft']
 inventory([story('home'), ...hidden.slice(0, -1).map(slug => story(slug, 'en', slug, slug === 'hidden')), story('fooXbar')])
 mocks.settings.mockResolvedValue({ data: { story: { content: { toolbar: [...hidden, 'fooXbar'].map(slug => link('/' + slug)) } } } })
 const text = await (await get()).text()
 for (const slug of hidden) expect(text).not.toContain(slug)
 expect(text).toContain('/fooXbar)')
})

it('uses the hostname and available published homes without navigation or SEO fields', async () => {
 const home = story('home')
 home.content.meta_title = home.content.meta_description = ''
 inventory([home])
 const text = await (await get()).text()
 expect(text).toContain('# example.test\n\n## en\n\n- [home](https://example.test/)\n')
 expect(text).not.toContain('## de')
 expect(text).toContain('/sitemap.xml)')
})

it('returns 404 before CMS access in preview', async () => {
 vi.stubEnv('LUMEN_BUILD_MODE', 'preview')
 expect((await get()).status).toBe(404)
 for (const mock of Object.values(mocks)) expect(mock).not.toHaveBeenCalled()
})
