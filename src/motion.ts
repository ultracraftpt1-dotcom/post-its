import { useLayoutEffect, type RefObject } from 'react'

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Muda o ecrã com uma transição do próprio navegador. O tipo fica em
 * `data-nav`, para o CSS escolher a animação. Sem suporte, muda logo.
 */
export function transition(kind: 'open' | 'close' | 'list', update: () => void) {
  if (!document.startViewTransition || reducedMotion()) return update()
  const root = document.documentElement
  root.dataset.nav = kind
  const running = document.startViewTransition(update)
  running.ready.catch(() => {})
  running.finished
    .catch(() => {})
    .finally(() => {
      if (root.dataset.nav === kind) delete root.dataset.nav
    })
}

/**
 * O React retira os elementos de imediato. Isto deixa no lugar uma cópia
 * inerte, que encolhe e desaparece.
 */
export function useVanish(
  ref: RefObject<HTMLElement | null>,
  enabled: RefObject<boolean>,
  target: (el: HTMLElement) => HTMLElement | null = (el) => el,
) {
  useLayoutEffect(() => {
    const el = ref.current && target(ref.current)
    return () => {
      if (!el?.parentElement || !enabled.current || reducedMotion()) return
      const ghost = el.cloneNode(true) as HTMLElement
      ghost.inert = true
      ghost.removeAttribute('data-id')
      ghost.classList.remove('react-flow__node')
      ghost.classList.add('ghost')
      el.parentElement.append(ghost)
      const inner = (ghost.firstElementChild ?? ghost) as HTMLElement
      inner.animate(
        { opacity: 0, scale: 0.85 },
        { duration: 180, easing: 'ease-in', fill: 'forwards' },
      ).onfinish = () => ghost.remove()
    }
    // O elemento é sempre o mesmo durante a vida do componente.
  }, [])
}
