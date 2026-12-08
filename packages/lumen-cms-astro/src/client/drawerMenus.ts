import { onUnmount } from './lifecycle'
import { onReducedMotion, prefersReducedMotion } from './reducedMotion'

export function initializeDrawerMenus(drawer: HTMLDialogElement) {
 const menus = Array.from(drawer.querySelectorAll<HTMLDetailsElement>('details[data-drawer-menu]'))
 const expanded = new Set(menus.filter(menu => menu.open))
 const animations = new Map<HTMLDetailsElement, Animation>()

 const settle = (menu: HTMLDetailsElement) => {
  animations.get(menu)?.cancel()
  animations.delete(menu)
  menu.open = expanded.has(menu)
 }
 const toggle = (menu: HTMLDetailsElement, open: boolean, animate: boolean) => {
  if (animate && open === expanded.has(menu)) return
  const from = animate ? menu.getBoundingClientRect().height : 0
  if (open) expanded.add(menu)
  else expanded.delete(menu)
  // Settle the previous transition before measuring the new intrinsic height.
  settle(menu)
  const panel = menu.querySelector<HTMLElement>(':scope > summary + div')!
  panel.inert = !open
  if (!animate) return
  const to = menu.getBoundingClientRect().height
  if (from === to) return
  menu.open = true
  const animation = menu.animate([
   { height: from + 'px', overflow: 'hidden' },
   { height: to + 'px', overflow: 'hidden' }
  ], { duration: 250, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' })
  animations.set(menu, animation)
  animation.onfinish = () => { if (animations.get(menu) === animation) settle(menu) }
 }

 const click = (event: MouseEvent) => {
  if (!(event.target instanceof Element)) return
  const summary = event.target.closest('summary')
  const menu = summary?.parentElement
  if (!(menu instanceof HTMLDetailsElement) || !menus.includes(menu)) return
  if (event.target.closest('a,button,input,select,textarea')) return
  event.preventDefault()
  const open = !expanded.has(menu)
  const animate = !!menu.animate && !prefersReducedMotion()
  for (const other of menus) {
   if (open) toggle(other, other.contains(menu), animate)
   else if (menu.contains(other)) toggle(other, false, animate)
  }
 }
 drawer.addEventListener('click', click)
 const finishAnimations = () => { for (const menu of animations.keys()) settle(menu) }
 onReducedMotion(drawer, finishAnimations)
 onUnmount(drawer, () => {
  finishAnimations()
  drawer.removeEventListener('click', click)
 })
 return () => {
  for (const menu of menus) toggle(menu, menu.hasAttribute('data-route-open'), false)
 }
}
