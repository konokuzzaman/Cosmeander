/** The frame around the picture: icons, pop-ups, tabs and short-lived hints. It knows nothing about space. */
const P: Record<string, string> = {
  chute:
    '<path d="M3.500 11a8.500 7.500 0 0 1 17 0zM3.500 11 11 19M20.500 11 13 19M9 11l2.500 8M15 11l-2.500 8"/>',
  down: '<path d="M12 4v15M6 13.500l6 6 6-6"/>',
  up: '<path d="M12 20V5M6 10.500l6-6 6 6"/>',
  back: '<path d="M10 6l-6 6 6 6M4.500 12H20"/>',
  help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.600 9.600a2.500 2.500 0 1 1 3.600 2.300c-.8.4-1.200.9-1.200 1.800M12 16.400v.1"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  eye: '<path d="M2.500 12c5-8 14-8 19 0-5 8-14 8-19 0z"/><circle cx="12" cy="12" r="2.800"/>',
  chat: '<path d="M4 5h16v11.500h-8.500L7 20v-3.500H4z"/><path d="M8 9.200h8M8 12.500h5"/>',
  speed: '<path d="m5 6.500 6.500 5.500L5 17.500zM12.500 6.500 19 12l-6.500 5.500z"/>',
  brush:
    '<path d="M19.500 4.500c-4 1.500-8 5-10 8.500l1.500 1.500c3.500-2 7-6 8.500-10z"/><path d="M8.500 13.500c-2.500 0-3.500 1.800-3.500 3.500 0 1.200-.800 2-1.500 2.500 3 .8 7 .3 7-3.500"/>',
  game: '<path d="M7.500 8h9a4.500 4.500 0 0 1 4.400 5.400l-.6 3a2.300 2.300 0 0 1-4 1L14.500 15h-5l-1.800 2.400a2.300 2.300 0 0 1-4-1l-.6-3A4.500 4.500 0 0 1 7.500 8z"/><path d="M8 10.200v3M6.500 11.700h3M15.500 10.800v.1M17.500 12.600v.1"/>',
  pause: '<path d="M8.500 5.500v13M15.500 5.500v13" stroke-width="2.600"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  live: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  more: '<path d="M5 7h14M5 12h14M5 17h9"/>',
  mute: '<path d="M4 10v4h3.500l4.500 4V6L7.500 10z"/><path d="m15.500 9.500 5 5M20.500 9.500l-5 5"/>',
  wind: '<path d="M3 9h11a2.500 2.500 0 1 0-2.500-2.500M3 13h15a2.500 2.500 0 1 1-2.500 2.500M3 17h7"/>',
  camera: '<path d="M4 8h3.5L9 5.5h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.4"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.700l1-1"/>',
  sound:
    '<path d="M4 10v4h3.500l4.500 4V6L7.500 10z"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  gfx: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500M12 7.600v.1"/>',
  scale: '<path d="M3.500 15.500 15.500 3.500l5 5-12 12z"/><path d="m7 12 2 2M10 9l2.500 2.500M13 6l2 2"/>',
  motion: '<path d="M3 16c3-9 6-9 9 0s6 4 9-6"/><path d="m17.500 10.500 3.500-1 1 3.500"/>',
  car: '<path d="M4 14.500V11h9.500l2-4.500h2"/><path d="M3 14.500h17.500M13.500 11l5 .5 2 3"/><circle cx="7" cy="17" r="2.300"/><circle cx="17" cy="17" r="2.300"/>',
  pin: '<path d="M12 21c-4.500-5-6.500-8-6.500-11a6.500 6.500 0 0 1 13 0c0 3-2 6-6.500 11z"/><circle cx="12" cy="10" r="2.300"/>',
  cloud: '<path d="M7 18.500a4.500 4.500 0 0 1-.500-9 6 6 0 0 1 11.500 1.500 3.800 3.800 0 0 1 0 7.500z"/>',
  person:
    '<circle cx="12" cy="7" r="3.300"/><path d="M5.500 20.500c0-5 2.500-7.500 6.500-7.500s6.500 2.500 6.500 7.500"/>',
  suit: '<rect x="6.500" y="3.500" width="11" height="10" rx="5"/><path d="M8.500 7.500h7v3h-7zM7 13.500 4.500 20.500M17 13.500l2.500 7M9 16h6"/>',
  lamp: '<path d="M9 14.500a5.500 5.500 0 1 1 6 0V17H9zM10 20h4"/>',
  rocket:
    '<path d="M12 2.500c3.500 3 4.500 7 4 11.500H8c-.500-4.500.500-8.500 4-11.500zM8 10l-3 4v3l3-1.500M16 10l3 4v3l-3-1.500M10.500 17v3M13.500 17v3"/><circle cx="12" cy="8.500" r="1.400"/>',
  orbit:
    '<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="9.500" ry="4" transform="rotate(-28 12 12)"/>',
  jump: '<path d="M12 19V6M7 11l5-5 5 5"/>',
  cut: '<circle cx="12" cy="12" r="8.500"/><path d="M12 3.500V12h8.500"/><path d="M12 7.500a4.500 4.500 0 1 0 4.500 4.500"/>',
  core: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2"/><path d="M12 1.500v6M10 5.500l2 2 2-2"/>',
  sat: '<path d="m9 12 3-3 3 3-3 3zM4 7l3-3 3 3-3 3zM14 17l3-3 3 3-3 3zM5 14a5 5 0 0 0 5 5"/>',
  swarm:
    '<circle cx="12" cy="12" r="4"/><path d="M4 6v.1M8 3v.1M15 3.500v.1M20 8v.1M21 14v.1M17 20v.1M10 21v.1M4 17v.1M3 11.500v.1" stroke-width="2.600"/>',
  debris: '<path d="m5 5 4 1-1 3-4-1zM15 4l5 3-3 3-3-3zM4 15l5-1 1 5-4 1zM14 14l3-1 3 4-3 3-4-2z"/>',
  storm:
    '<path d="M7 14.500a4 4 0 0 1-.500-8 6 6 0 0 1 11.500 1 3.600 3.600 0 0 1 0 7"/><path d="m13 11-3 5h4l-3 5"/>',
  low: '<path d="M2.500 19c6-5 13-5 19 0"/><path d="m5 10 15-4-6 7-3-2z"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>',
  walk: '<circle cx="13" cy="4.500" r="1.800"/><path d="m9 21 2.500-6L9 12l1-5 3 .5 1.500 3 3 1M11.500 15l3 2 .500 4M10 7 6.500 9.500 6 12.500"/>',
  compass: '<circle cx="12" cy="12" r="8.500"/><path d="m15.500 8.500-2 5-5 2 2-5z"/>',
  seat: '<path d="M7 3.500h5l1.500 9H18l2 8M7 3.500l2 13h8M6 20.500h9"/>',
  tour: '<path d="M8 5.500v13l10.500-6.500z"/>',
  leave: '<path d="M14 4h5.500v16H14M4 12h10M10 8l4 4-4 4"/>',
  comet: '<circle cx="8" cy="16" r="3.500"/><path d="M11 13 20 4M8 11l7-7M13 16l7-7"/>',
  helmet: '<path d="M4.500 15a7.500 7.500 0 1 1 15 0v2.500h-15z"/><path d="M8 14.500a4 4 0 0 1 8 0z"/>',
  galaxy:
    '<path d="M12 12c0-2 3-2.500 4-.500s-1 5-4.500 5S5.500 13 6.500 9.500 12 4 16 5.500 21 11 20 14M12 12c0 2-3 2.500-4 .500"/>',
  fold: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  ear: '<path d="M4 12h3l2-6 3 12 3-9 2 3h3"/>',
  magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4"/>',
  star: '<path d="m12 3 2.500 6 6.500.500-5 4.200 1.600 6.300L12 16.500 6.400 20 8 13.700 3 9.500 9.500 9z"/>',
  book: '<path d="M4 5c3-1 6-.500 8 1 2-1.500 5-2 8-1v13c-3-1-6-.500-8 1-2-1.500-5-2-8-1zM12 6v13"/>',
  flag: '<path d="M6 21V4c4-2 7 2 12 0v9c-5 2-8-2-12 0"/>',
  tools:
    '<path d="M9 3.500h6M10 3.500v6L4.500 19c-.500 1 0 1.500 1 1.500h13c1 0 1.500-.500 1-1.500L14 9.500v-6M7.500 15h9"/>',
};
/** Icons are drawn as masks, so they always take the colour of the text beside them. */
function icons() {
  const s = document.createElement('style');
  s.textContent = Object.entries(P)
    .map(
      ([k, d]) =>
        `[data-i="${k}"]{--m:url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`)}")}`,
    )
    .join('');
  document.head.append(s);
}
const TEXT: [RegExp, string][] = [
  [/spacesuit/i, 'helmet'],
  [/sunset/i, 'star'],
  [/weather|storm|tornado|plane/i, 'wind'],
  [/by radio/i, 'live'],
  [/month by month/i, 'clock'],
  [/to the moon and back|landing of|land with/i, 'flag'],
  [/dive|caves|under the ice/i, 'low'],
  [/city/i, 'walk'],
  [/eclipse/i, 'star'],
  [/dock|space station/i, 'sat'],
  [/shrink/i, 'search'],
  [/drive/i, 'car'],
  [/build your/i, 'tools'],
  [/time machine/i, 'clock'],
  [/between real stars/i, 'galaxy'],
  [/fall into/i, 'cut'],
  [/scans/i, 'walk'],
  [/supernova/i, 'live'],
  [/sky tonight/i, 'star'],
  [/space flights/i, 'rocket'],
  [/plan your/i, 'orbit'],
  [/3d map/i, 'scale'],
  [/throw/i, 'debris'],
  [/how it turns/i, 'motion'],
  [/beside it/i, 'scale'],
  [/rings/i, 'orbit'],
  [/hammer/i, 'jump'],
  [/listen/i, 'ear'],
  [/how long/i, 'clock'],
  [/habitable/i, 'orbit'],
  [/trojan|kuiper/i, 'swarm'],
  [/streams/i, 'comet'],
  [/bubble|shield/i, 'cut'],
  [/oort/i, 'star'],
  [/^(look inside|close it)/i, 'cut'],
  [/centre/i, 'core'],
  [/^satell/i, 'sat'],
  [/everything in orbit/i, 'swarm'],
  [/debris/i, 'debris'],
  [/storm/i, 'storm'],
  [/low/i, 'low'],
  [/rocket/i, 'rocket'],
  [/outside/i, 'helmet'],
  [/next pass/i, 'comet'],
  [/tour/i, 'tour'],
];
export const iconFor = (t: string) => TEXT.find(([r]) => r.test(t))?.[1] ?? 'compass';

const pops = () => document.querySelectorAll<HTMLElement>('.pop');
export function closePops(but?: HTMLElement) {
  for (const p of pops())
    if (p !== but && !p.hidden) {
      p.hidden = true;
      document.querySelector(`[data-pop="${p.id}"]`)?.setAttribute('aria-expanded', 'false');
    }
}

export function shell() {
  icons();
  const b = document.body;
  addEventListener(
    'click',
    (e) => {
      const t = e.target as HTMLElement,
        o = t.closest<HTMLElement>('[data-pop]');
      if (o) {
        const p = document.getElementById(o.dataset.pop!)!,
          open = p.hidden;
        closePops(p);
        p.hidden = !open;
        o.setAttribute('aria-expanded', String(open));
        if (open) {
          const r = o.getBoundingClientRect();
          if (p.classList.contains('up'))
            p.style.left = `${Math.max(12, Math.min(innerWidth - p.offsetWidth - 12, r.left + r.width / 2 - p.offsetWidth / 2))}px`;
        }
        return;
      }
      if (!t.closest('.pop') || t.closest('.pop button:not([data-keep])')) closePops();
    },
    true,
  );
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePops();
  });
  // Key hints show for a while when the controls change, then get out of the way.
  let timer = 0,
    was = '';
  const hint = () => {
    b.dataset.hint = '1';
    clearTimeout(timer);
    timer = window.setTimeout(() => delete b.dataset.hint, 11000);
  };
  new MutationObserver(() => {
    const now = [
      b.dataset.stage,
      'pilot' in b.dataset,
      'seat' in b.dataset,
      'landing' in b.dataset,
      'free' in b.dataset,
      'skimfly' in b.dataset,
    ].join();
    if (now !== was) {
      was = now;
      closePops();
      hint();
    }
  }).observe(b, {
    attributes: true,
    attributeFilter: ['data-stage', 'data-pilot', 'data-seat', 'data-landing', 'data-free', 'data-skimfly'],
  });
  addEventListener('keydown', (e) => {
    if (e.key === '?' && !(e.target as HTMLElement).matches('input')) hint();
  });
  // Tabs in the planet card
  const panel = document.getElementById('panel')!;
  panel.querySelector('.tabs')!.addEventListener('click', (e) => {
    const n = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
    if (n) tab(n.dataset.tab!);
  });
  document.getElementById('fold')!.onclick = () => {
    panel.toggleAttribute('data-folded');
  };
}
/** Shows one part of the planet card. */
export function tab(name: string) {
  const p = document.getElementById('panel')!;
  p.dataset.tab = name;
  for (const n of p.querySelectorAll<HTMLElement>('[data-tab]'))
    n.setAttribute('aria-selected', String(n.dataset.tab === name));
  p.querySelector('.inner')!.scrollTop = 0;
}
