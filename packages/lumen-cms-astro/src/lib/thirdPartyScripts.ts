import type { CmsScript } from 'lumen-cms-shared/scripts'

export function isHubspotLoader(source?: string) {
 try {
  const url = new URL(source || '', 'https://localhost')
  return /^js(?:-[a-z0-9]+)?\.hs-scripts\.com$/.test(url.hostname) && /^\/\d+\.js$/.test(url.pathname)
 } catch { return false }
}

/** Load only Conversations before marketing consent, not the account loader's
 * analytics, ad integrations or automatic non-HubSpot form collection. The
 * native script ID also lets the account loader reuse this instance on consent. */
export function hubspotChatScript(source?: string): CmsScript | undefined {
 if (!isHubspotLoader(source)) return
 const url = new URL(source!, 'https://localhost')
 const hublet = url.hostname.match(/^js-([a-z0-9]+)\./)?.[1] || 'na1'
 return {
  id: 'hubspot-messages-loader',
  src: `https://js${hublet === 'na1' ? '' : `-${hublet}`}.usemessages.com/conversations-embed.js`,
  strategy: 'lazyOnload',
  attributes: {
   'data-consent-category': 'necessary',
   'data-loader': 'hs-scriptloader',
   'data-hsjs-portal': url.pathname.slice(1, -3),
   'data-hsjs-env': 'prod',
   'data-hsjs-hublet': hublet,
  },
 }
}
