import { expect, it } from 'vitest'
import { hubspotChatScript, isHubspotLoader } from '../../packages/lumen-cms-astro/src/lib/thirdPartyScripts'
it('recognizes regional HubSpot account loaders without matching other resources or lookalike hosts', () => {
 for (const source of ['//js-na1.hs-scripts.com/4063132.js', 'https://js.hs-scripts.com/123.js', 'https://js-eu1.hs-scripts.com/123.js']) expect(isHubspotLoader(source)).toBe(true)
 for (const source of [undefined, 'https://js.hs-scripts.com.evil.test/123.js', 'https://js.hsforms.net/forms/shell.js', '/123.js']) expect(isHubspotLoader(source)).toBe(false)
})

it('creates only the native chat loader with the account region and deduplicating ID', () => {
 for (const [source, hublet, host] of [
  ['//js.hs-scripts.com/4063132.js', 'na1', 'js.usemessages.com'],
  ['https://js-na1.hs-scripts.com/123.js', 'na1', 'js.usemessages.com'],
  ['https://js-eu1.hs-scripts.com/456.js', 'eu1', 'js-eu1.usemessages.com'],
 ]) {
  expect(hubspotChatScript(source)).toMatchObject({
   id: 'hubspot-messages-loader', src: `https://${host}/conversations-embed.js`, strategy: 'lazyOnload',
   attributes: { 'data-consent-category': 'necessary', 'data-hsjs-hublet': hublet, 'data-hsjs-portal': new URL(source, 'https://localhost').pathname.slice(1, -3), 'data-hsjs-env': 'prod' },
  })
 }
 for (const source of [undefined, 'https://js.hs-scripts.com.evil.test/123.js', '/123.js']) expect(hubspotChatScript(source)).toBeUndefined()
})
