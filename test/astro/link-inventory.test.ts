import { beforeEach, expect, it, vi } from 'vitest'
const fetchStories = vi.hoisted(() => vi.fn())
vi.mock('../../packages/lumen-cms-shared/src/core/utils/initial-props/storyblokPagesConfig', () => ({ getAllStoriesOfProject: fetchStories }))
import { clearPublishedLinkInventory, publishedLinkStories, publishedLinkIndex, publishedRouteStories } from '../../packages/lumen-cms-astro/src/server/linkInventory'
beforeEach(() => { clearPublishedLinkInventory(); fetchStories.mockReset() })
it('requests every field translation and retains its rendering locale', async () => {
 fetchStories.mockImplementation(async params => [{ uuid: 'id', full_slug: params.language === 'de' ? 'preise' : 'pricing' }])
 expect(await publishedRouteStories(['en', 'de'], true)).toEqual([
  { uuid: 'id', full_slug: 'pricing', locale: 'en' },
  { uuid: 'id', full_slug: 'preise', locale: 'de' },
 ])
 expect(fetchStories.mock.calls.map(([params]) => params.language)).toEqual([undefined, 'de'])
 expect(fetchStories.mock.calls.every(([params]) => params.version === 'published')).toBe(true)
})
it('shares the published inventory across route enumeration and UUID lookup', async () => {
 fetchStories.mockResolvedValue([{ uuid: 'id', full_slug: 'renamed' }])
 const [stories, index] = await Promise.all([publishedLinkStories(), publishedLinkIndex()])
 expect(stories[0].full_slug).toBe('renamed')
 expect(index).toEqual({ id: 'renamed' })
 expect(fetchStories).toHaveBeenCalledOnce()
 const excluded = fetchStories.mock.calls[0][0].excluding_fields.split(',')
 expect(excluded).toContain('body')
 expect(excluded).not.toContain('meta_description')
 expect(excluded).not.toContain('meta_title')
 expect(fetchStories).toHaveBeenCalledWith({ excluding_fields: expect.any(String), version: 'published', filter_query: { component: { in: 'page,news,event' } } })
})
it('isolates translated inventories and retries failed delivery instead of caching a false empty result', async () => {
 fetchStories.mockRejectedValueOnce(new Error('offline'))
 await expect(publishedLinkIndex('de')).rejects.toThrow('offline')
 fetchStories.mockResolvedValueOnce([{ uuid: 'id', full_slug: 'de/neu' }]).mockResolvedValueOnce([{ uuid: 'id', full_slug: 'en/new' }])
 expect(await publishedLinkIndex('de')).toEqual({ id: 'de/neu' })
 expect(await publishedLinkIndex('en')).toEqual({ id: 'en/new' })
 expect(fetchStories).toHaveBeenCalledTimes(3)
 expect(fetchStories.mock.calls.at(-1)?.[0].language).toBe('en')
})

it('loads the translated inventory when a domain serves a non-default CMS language at its root', async () => {
 vi.stubEnv('PUBLIC_ENABLE_LOCALE_SUFFIX', 'true')
 try {
  fetchStories.mockResolvedValue([{ uuid: 'item', full_slug: 'buy-ebook' }])
  expect(await publishedRouteStories(['en'], true)).toEqual([{ uuid: 'item', full_slug: 'buy-ebook', locale: 'en' }])
  expect(fetchStories.mock.calls[0][0].language).toBe('en')
 } finally { vi.unstubAllEnvs() }
})
