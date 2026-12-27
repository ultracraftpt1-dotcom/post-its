/** Ecrã tátil, como o de um telemóvel. */
export const isTouch = () => matchMedia('(pointer: coarse)').matches

let primer: HTMLTextAreaElement | undefined

/**
 * O iPhone só abre o teclado se o foco mudar durante o próprio toque, e o campo
 * da nota só aparece um pouco depois. Este campo invisível abre o teclado já,
 * e a nota fica com ele a seguir.
 */
export function openKeyboard() {
  if (!isTouch()) return
  if (!primer) {
    primer = document.createElement('textarea')
    primer.className = 'keyboard-primer'
    primer.tabIndex = -1
    primer.setAttribute('aria-hidden', 'true')
    document.body.append(primer)
  }
  primer.focus({ preventScroll: true })
}
