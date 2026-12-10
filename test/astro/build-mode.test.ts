import { afterEach, expect, it, vi } from 'vitest'
import { defineLumenConfig } from '../../packages/lumen-cms-astro/config.mjs'

afterEach(() => vi.unstubAllEnvs())
it.each(['public', 'preview'])('selects %s rendering and embeds the mode for serverless requests', mode => {
 vi.stubEnv('LUMEN_BUILD_MODE', mode)
 vi.stubEnv('LUMEN_SAMPLE_ROUTES', '')
 const config = defineLumenConfig({ site: 'https://example.test', locales: ['en', 'de'] })
 const discovery = config.integrations.find(integration => integration.name === 'lumen-discovery')
 const injectRoute = vi.fn()
 discovery.hooks['astro:config:setup']({ injectRoute, addMiddleware: vi.fn() })
 expect(injectRoute).toHaveBeenCalledWith({
  pattern: '/llms.txt', entrypoint: expect.stringMatching(/llms\.ts$/), prerender: mode === 'public',
 })
 expect(config.output).toBe(mode === 'public' ? 'static' : 'server')
 expect(config.vite.define['process.env.LUMEN_BUILD_MODE']).toBe(JSON.stringify(mode))
 if (mode === 'public') {
  expect(config.image.service.build.entrypoint).toMatch(/runtime-url-service\.ts$/)
  expect(config.image.service.runtime.entrypoint).toBe('astro/assets/services/sharp')
 }
})
it('rejects a misspelled mode or a partial public inventory', () => {
 vi.stubEnv('LUMEN_BUILD_MODE', 'publci')
 expect(() => defineLumenConfig({ site: 'https://example.test' })).toThrow('LUMEN_BUILD_MODE')
 vi.stubEnv('LUMEN_BUILD_MODE', 'public')
 vi.stubEnv('LUMEN_SAMPLE_ROUTES', '["/"]')
 expect(() => defineLumenConfig({ site: 'https://example.test' })).toThrow('LUMEN_SAMPLE_ROUTES')
})
it.each([['SSG', 'static', 'public'], ['SSR', 'server', 'preview']])('TARGET=%s overrides legacy configuration', (target, output, mode) => {
 vi.stubEnv('TARGET', target)
 vi.stubEnv('LUMEN_BUILD_MODE', 'public')
 vi.stubEnv('LUMEN_SAMPLE_ROUTES', '')
 const config = defineLumenConfig({ site: 'https://example.test' })
 expect(config.output).toBe(output)
 expect(config.vite.define['process.env.LUMEN_BUILD_MODE']).toBe(JSON.stringify(mode))
})
it('rejects an unknown TARGET', () => {
 vi.stubEnv('TARGET', 'ssg')
 expect(() => defineLumenConfig({ site: 'https://example.test' })).toThrow('TARGET')
})

it('does not allow site-settings defaults to activate Speed Insights', () => {
 vi.stubEnv('LUMEN_SPEED_INSIGHTS', undefined)
 vi.stubEnv('TARGET', 'SSG')
 vi.stubEnv('LUMEN_SAMPLE_ROUTES', '')
 const config = defineLumenConfig({ site: 'https://example.test', environment: { LUMEN_SPEED_INSIGHTS: '1' } })
 expect(config.vite.define['process.env.LUMEN_SPEED_INSIGHTS']).toBe('"0"')
 expect(config.vite.plugins.some(plugin => plugin.name === 'lumen-optional-speed-insights')).toBe(true)
})
