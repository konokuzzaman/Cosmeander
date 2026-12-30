/** Remembers the places you came from, so that one press brings you back to the last one, with the same view. */
export interface Spot {
  key: string;
  name: string;
  go: () => void;
}
export class WayBack {
  private list: Spot[] = [];
  private cur: Spot | null = null;
  private going = '';
  private until = 0;
  private at = 0;
  onChange: (last: Spot | null) => void = () => {};
  constructor(
    private look: () => Spot | null,
    private run: (f: () => void) => void,
  ) {}
  get last() {
    return this.list[this.list.length - 1] ?? null;
  }
  /** Called just before a place is left: keeps the exact view. */
  keep() {
    const s = this.look();
    if (s && s.key === this.cur?.key) this.cur = s;
  }
  /** Called all the time, while nothing is on its way. */
  tick(now: number) {
    if (now < this.at) return;
    this.at = now + 250;
    const s = this.look();
    if (!s) return;
    if (!this.cur) {
      this.cur = s;
      return;
    }
    if (s.key === this.cur.key) {
      this.cur = s;
      if (this.going === s.key) this.going = '';
      return;
    }
    if (this.going) {
      if (s.key === this.going) {
        this.going = '';
        this.cur = s;
        this.onChange(this.last);
      } else if (now > this.until) this.going = '';
      return;
    }
    if (this.last?.key === s.key) this.list.pop();
    else {
      this.list.push(this.cur);
      if (this.list.length > 24) this.list.shift();
    }
    this.cur = s;
    this.onChange(this.last);
  }
  /** One place back. `out`: leave this kind of place, and not just step to the one before of the same kind. */
  back(out = false) {
    const kind = (k: string) => k.split(':')[0],
      here = this.cur ? kind(this.cur.key) : '';
    let e = this.list.pop();
    while (out && e && kind(e.key) === here) e = this.list.pop();
    this.onChange(this.last);
    if (!e) return false;
    const q = e;
    this.going = q.key;
    this.until = performance.now() + 30000;
    this.run(q.go);
    return true;
  }
}
