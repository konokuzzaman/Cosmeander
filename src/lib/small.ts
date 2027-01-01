/** A phone screen, upright or sideways. The same sizes stand in ui.css. */
export const small = matchMedia(
  '(max-width: 600px), (max-height: 520px) and (min-aspect-ratio: 5/4) and (max-width: 1100px)',
);
const CARDS = ['deepinfo', 'holeinfo', 'sysinfo', 'sizeinfo'];
/** On a phone every card starts as one small bar. Once you open one, the next ones open too, until you fold one again. */
let open = false;
/** Shows the planet card as a bar or in full, as you last had it. */
export function foldPanel(panel: HTMLElement) {
  panel.toggleAttribute('data-folded', small.matches && !open);
}
function setCards(to: boolean) {
  open = to;
  for (const id of CARDS) document.getElementById(id)!.classList.toggle('mini', !to);
}
export function smallScreen(coarse: boolean, toast: (t: string) => void) {
  const body = document.body,
    panel = document.getElementById('panel')!;
  if (small.matches) setCards(false);
  small.addEventListener('change', () => {
    setCards(!small.matches || open);
    if (!small.matches) open = false;
  });
  for (const id of CARDS) {
    const n = document.getElementById(id)!;
    n.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (!coarse && !small.matches) return;
      if (t.closest('h2') || (n.classList.contains('mini') && !t.closest('button'))) {
        const to = n.classList.contains('mini');
        if (small.matches) setCards(to);
        else n.classList.toggle('mini', !to);
      }
    });
  }
  document.getElementById('fold')!.addEventListener('click', () => {
    if (small.matches) open = !panel.hasAttribute('data-folded');
  });
  panel.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (!small.matches || t.closest('button')) return;
    if (panel.hasAttribute('data-folded')) {
      open = true;
      panel.removeAttribute('data-folded');
    } else if (t.closest('h2')) {
      open = false;
      panel.setAttribute('data-folded', '');
    }
  });
  document.getElementById('hideBtn')!.onclick = () => {
    body.setAttribute('data-quiet', '');
    toast('Tap the picture to bring the buttons back');
  };
}
