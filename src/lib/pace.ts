/** Nothing flies faster than light. The rocket goes at up to a fifth of it, and the clock runs faster on long ways, so that hours of flight pass in seconds. */
const TOP = 0.2;
/** `c` is how fast the picture moves, in light speeds. Speed × time always gives exactly the distance flown. */
export function pace(c: number) {
  c = Math.abs(c);
  const v = c / (1 + c / TOP),
    rate = 1 + c / TOP,
    km = v < 0.001;
  const n = (q: number) =>
    q < 10 && Math.abs(q - Math.round(q)) > 0.05 ? q.toFixed(1) : Math.round(q).toLocaleString('en');
  const say = (s: number) => {
    const [k, one, many, short]: [number, string, string, string] =
      s < 100
        ? [1, 'second', 'seconds', 's']
        : s < 5400
          ? [60, 'minute', 'minutes', 'min']
          : s < 129600
            ? [3600, 'hour', 'hours', 'h']
            : s < 3.156e7
              ? [86400, 'day', 'days', 'days']
              : [3.156e7, 'year', 'years', 'years'];
    const q = n(s / k);
    return { long: `${q} ${q === '1' ? one : many}`, short: `${q} ${q === '1' && k > 3600 ? one : short}` };
  };
  const speed = km
      ? `${Math.round(v * 299792).toLocaleString('en')}`
      : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`,
    unit = km ? 'km/s' : 'of light speed',
    on = rate > 1.5,
    t = say(rate);
  return {
    speed,
    unit,
    text: `${speed} ${unit}`,
    time: on ? `1 second here is ${t.long} of flight` : '',
    short: on ? `1 s = ${t.short}` : '',
  };
}
