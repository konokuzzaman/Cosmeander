import * as THREE from 'three';
import { Cockpit, FlightDeck, type Outside, type Panel } from './cockpit';
import { rig } from './hardware';
import { StarDeck } from './stardeck';

/** One cabin serves the launch pad, open space and every landing, so that nothing changes when the view outside does. */
class Cabin {
  simple = new Cockpit();
  deck = new FlightDeck();
  star = new StarDeck();
  get now() {
    return rig.cabin === 'new' && this.star.ready
      ? this.star
      : rig.cabin !== 'simple' && this.deck.ready
        ? this.deck
        : this.simple;
  }
  /** Gets the chosen cabin ready. */
  load(r: THREE.WebGLRenderer) {
    return rig.cabin === 'new'
      ? this.star.load(r)
      : rig.cabin === 'old'
        ? this.deck.load(r)
        : Promise.resolve();
  }
  get scene() {
    return this.now.scene;
  }
  get camera() {
    return this.now.camera;
  }
  open(d: THREE.Vector3) {
    const n = this.now;
    return n instanceof FlightDeck ? n.open(d) : d.z < -0.3;
  }
  update(dt: number, time: number, o: Outside, panel: Panel) {
    this.now.update(dt, time, o, panel);
  }
}
let shared: Cabin | null = null;
export const cabin = () => (shared ??= new Cabin());
