/** The menu on the left: where you can go, and what you can do there. It stays closed until its button is pressed. */
export interface Item {
  id: string;
  name: string;
  sub?: string;
  icon?: string;
  ball?: string;
  run: () => void;
}
export interface Group {
  name: string;
  items: Item[];
}

export class SideMenu {
  private box: HTMLElement;
  private btn: HTMLButtonElement;
  private open = false;
  private was = '';
  constructor(
    groups: Group[],
    private at: () => string,
  ) {
    const make = <K extends keyof HTMLElementTagNameMap>(t: K, text = '', c = '') => {
      const n = document.createElement(t);
      if (text) n.textContent = text;
      if (c) n.className = c;
      return n;
    };
    this.btn = document.getElementById('sideBtn') as HTMLButtonElement;
    this.box = document.getElementById('side')!;
    for (const g of groups) {
      this.box.append(make('p', g.name, 'cap'));
      const ul = make('div', '', 'list');
      for (const it of g.items) {
        const b = make('button');
        b.dataset.go = it.id;
        if (it.icon) b.dataset.i = it.icon;
        else {
          const s = make('i', '', 'ball');
          s.style.setProperty('--b', it.ball!);
          b.append(s);
        }
        if (it.sub) b.title = it.sub;
        b.append(make('span', it.name));
        b.onclick = () => {
          this.set(false);
          it.run();
        };
        ul.append(b);
      }
      this.box.append(ul);
    }
    this.btn.onclick = () => this.set(!this.open);
    addEventListener(
      'pointerdown',
      (e) => {
        if (this.open && !(e.target as HTMLElement).closest('#side, #sideBtn')) this.set(false);
      },
      true,
    );
    addEventListener('keydown', (e) => {
      const d = document.body.dataset;
      if (e.key === 'Escape' && this.open) {
        this.set(false);
        this.btn.focus();
      }
      if (
        e.code === 'KeyM' &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !(e.target as HTMLElement).matches('input, textarea') &&
        !document.querySelector('dialog[open]') &&
        !('film' in d)
      )
        this.set(!this.open);
    });
    this.set(false);
  }
  private set(on: boolean) {
    this.open = on;
    if (on) {
      document.exitPointerLock?.();
      this.mark();
    }
    document.body.toggleAttribute('data-side', on);
    this.box.inert = !on;
    this.btn.setAttribute('aria-expanded', String(on));
    this.btn.title = on ? 'Close the menu ( M )' : 'Open the menu ( M )';
  }
  private mark() {
    const at = this.at();
    for (const b of this.box.querySelectorAll<HTMLElement>('[data-go]'))
      b.toggleAttribute('aria-current', b.dataset.go === at);
  }
  /** Called for every picture; it only does something when the page has changed. */
  update() {
    const s = document.body.dataset.stage ?? '';
    if (s === this.was) return;
    this.was = s;
    if (this.open) this.set(false);
  }
}
