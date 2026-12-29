/**
 * Replays the transitions-dev error shake animation on a form element
 * without remounting inputs or losing user input state.
 */
export function triggerErrorShake(element) {
  if (!element) return;
  element.classList.remove('is-shaking');
  void element.offsetWidth;
  element.classList.add('is-shaking');
  window.setTimeout(() => {
    element.classList.remove('is-shaking');
  }, 300);
}
