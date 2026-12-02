// Apply the same additive change to the reference export and each consumer space.
import { readFile, writeFile } from 'node:fs/promises'

const schemaFile = new URL('../src/typings/storyblok/components/82895/components.json', import.meta.url)
const reference = JSON.parse(await readFile(schemaFile, 'utf8'))
const styleKeys = ['styles', 'styles_tablet', 'styles_mobile', 'styles_hover']

function extend(menu, button) {
  const schema = menu.schema
  const tab = Object.values(schema).find(field => field.type === 'tab' && field.keys?.includes('class_names'))
  if (!tab || !schema.alignment?.options || !button) throw new Error('Unexpected navigation schema')
  schema.trigger_classes ??= { type: 'text', display_name: 'Trigger CSS classes', description: 'Space-separated classes for the top navigation trigger.' }
  if (!tab.keys.includes('trigger_classes')) tab.keys.push('trigger_classes')
  for (const key of styleKeys) {
    if (!button.schema[key]) throw new Error('Missing button style field ' + key)
    schema[key] ??= structuredClone(button.schema[key])
    if (!Object.values(schema).some(field => field.type === 'tab' && field.keys?.includes(key))) tab.keys.push(key)
  }
  for (const [value, name] of [['containerStart', 'Toolbar container left'], ['containerEnd', 'Toolbar container right']]) {
    if (!schema.alignment.options.some(option => option.value === value)) schema.alignment.options.push({ value, name })
  }
}

const args = process.argv.slice(2)
if (args.join(' ') === '--reference') {
  extend(reference.find(c => c.name === 'nav_menu'), reference.find(c => c.name === 'button'))
  await writeFile(schemaFile, JSON.stringify(reference, null, 2) + '\n')
} else {
  const token = process.env.STORYBLOK_MANAGEMENT_TOKEN
  const ids = args.filter(arg => /^\d+$/.test(arg))
  if (!token || !ids.length || args.some(arg => arg !== '--apply' && !ids.includes(arg))) {
    throw new Error('Set STORYBLOK_MANAGEMENT_TOKEN and pass space IDs. Add --apply to write reviewed changes.')
  }
  for (const id of new Set(ids)) {
    const base = 'https://mapi.storyblok.com/v1/spaces/' + id + '/components'
    const headers = { Authorization: token, 'Content-Type': 'application/json' }
    const components = []
    for (let page = 1; ; page++) {
      const res = await fetch(base + '?per_page=100&page=' + page, { headers })
      if (!res.ok) throw new Error('Space ' + id + ': ' + res.status)
      const batch = (await res.json()).components
      components.push(...batch)
      if (batch.length < 100) break
    }
    const menu = components.find(c => c.name === 'nav_menu')
    if (!menu) throw new Error('Space ' + id + ' has no nav_menu')
    const original = JSON.stringify(menu.schema)
    extend(menu, components.find(c => c.name === 'button'))
    if (original === JSON.stringify(menu.schema)) { console.log(id, 'already current'); continue }
    if (!args.includes('--apply')) { console.log(id, 'requires navigation fields'); continue }
    const res = await fetch(base + '/' + menu.id, { method: 'PUT', headers, body: JSON.stringify({ component: { name: menu.name, schema: menu.schema } }) })
    if (!res.ok) throw new Error('Updating space ' + id + ': ' + res.status)
    console.log(id, 'updated')
  }
}
