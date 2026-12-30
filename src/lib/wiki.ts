/** Places near here that Wikipedia has a page about, and what the page says. */
export interface Sight {
  title: string;
  lat: number;
  lon: number;
  about: string;
  pic: string;
  size: number;
}
export interface Page {
  title: string;
  about: string;
  text: string;
  pic: string;
  url: string;
}
const API = 'https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query&',
  seen = new Map<string, Promise<Sight[]>>(),
  pages = new Map<string, Promise<Page | null>>();
/** Asked once for each square of the map, about 5 km wide. */
export function sights(lat: number, lon: number): Promise<Sight[]> {
  const a = Math.round(lat / 0.04) * 0.04,
    b = Math.round(lon / 0.05) * 0.05,
    k = `${a.toFixed(2)}|${b.toFixed(2)}`;
  let p = seen.get(k);
  if (p) return p;
  p = fetch(
    `${API}generator=geosearch&ggscoord=${a.toFixed(4)}|${b.toFixed(4)}&ggsradius=4000&ggslimit=50&prop=coordinates|description|info|pageimages&piprop=thumbnail&pithumbsize=480&pilimit=50&colimit=50`,
  )
    .then((r) => r.json())
    .then(
      (j: {
        query?: {
          pages: Record<
            string,
            {
              title: string;
              length: number;
              description?: string;
              thumbnail?: { source: string };
              coordinates?: { lat: number; lon: number }[];
            }
          >;
        };
      }) =>
        Object.values(j.query?.pages ?? {})
          .filter(
            (q) =>
              q.coordinates &&
              q.thumbnail &&
              !/^(\d{4}|Death|Murder|Arrest|Killing|Demolition|Battle|List|Assassination|Shooting|Bombing)\b|attack|bombing|massacre|shooting|protest|riot|election|\bfire\b|Inc\.|Limited|Company/i.test(
                q.title,
              ) &&
              !/attack|event|company|film|series|newspaper|person|politician|killing|murder/i.test(
                q.description ?? '',
              ),
          )
          .map((q) => ({
            title: q.title,
            lat: q.coordinates![0].lat,
            lon: q.coordinates![0].lon,
            about: q.description ?? '',
            pic: q.thumbnail!.source,
            size: q.length,
          }))
          .sort((x, y) => y.size - x.size),
    )
    .catch(() => {
      seen.delete(k);
      return [];
    });
  seen.set(k, p);
  return p;
}
export function page(title: string): Promise<Page | null> {
  let p = pages.get(title);
  if (p) return p;
  p = fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  )
    .then((r) => (r.ok ? r.json() : null))
    .then(
      (
        j: {
          title: string;
          description?: string;
          extract?: string;
          thumbnail?: { source: string };
          content_urls?: { desktop: { page: string } };
        } | null,
      ) =>
        j
          ? {
              title: j.title,
              about: j.description ?? '',
              text: j.extract ?? '',
              pic: j.thumbnail?.source ?? '',
              url:
                j.content_urls?.desktop.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
            }
          : null,
    )
    .catch(() => {
      pages.delete(title);
      return null;
    });
  pages.set(title, p);
  return p;
}
export interface Found {
  name: string;
  where: string;
  lat: number;
  lon: number;
  km: number;
}
/** Finds a town, a street or a mountain by its name. */
export async function find(q: string, stop: AbortSignal): Promise<Found[]> {
  const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=7&lang=en`, {
    signal: stop,
  });
  if (!r.ok) throw new Error('search');
  const j = (await r.json()) as {
    features: {
      geometry: { coordinates: [number, number] };
      properties: {
        name?: string;
        city?: string;
        state?: string;
        country?: string;
        type?: string;
        osm_key?: string;
        osm_value?: string;
        street?: string;
        extent?: [number, number, number, number];
      };
    }[];
  };
  return j.features.map((f) => {
    const p = f.properties,
      [lon, lat] = f.geometry.coordinates,
      e = p.extent,
      size = e ? Math.hypot((e[2] - e[0]) * 111 * Math.cos(lat / 57.3), (e[1] - e[3]) * 111) : 0,
      km =
        p.type === 'country'
          ? Math.max(400, size)
          : p.type === 'state' || p.type === 'county'
            ? Math.max(40, size)
            : p.type === 'city'
              ? 7
              : p.osm_key === 'natural'
                ? 14
                : p.type === 'district' || p.type === 'locality'
                  ? 2.6
                  : 0.9;
    return {
      name: p.name ?? p.street ?? 'Place',
      where: [p.city, p.state, p.country].filter((x) => x && x !== p.name).join(', '),
      lat,
      lon,
      km: Math.min(km, 6000),
    };
  });
}
/** Who took a picture and under which licence, from Wikimedia Commons. Null: nobody can say, or it is not free. Then it must not be shown. */
export interface Taken {
  by: string;
  licence: string;
  link: string;
  file: string;
}
const takens = new Map<string, Promise<Taken | null>>();
export function taken(pic: string): Promise<Taken | null> {
  const k = /\/wikipedia\/commons\/(?:thumb\/)?\w\/\w\w\/([^/?]+)/.exec(pic)?.[1];
  if (!k) return Promise.resolve(null);
  let p = takens.get(k);
  if (p) return p;
  const plain = (v?: string) =>
    (new DOMParser().parseFromString(v ?? '', 'text/html').body.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  p = fetch(
    `https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&prop=imageinfo&iiprop=url|extmetadata&iiextmetadatafilter=Artist|Attribution|LicenseShortName|LicenseUrl&titles=File:${k}`,
  )
    .then((r) => r.json())
    .then(
      (j: {
        query?: {
          pages?: Record<
            string,
            { imageinfo?: { descriptionurl: string; extmetadata?: Record<string, { value: string }> }[] }
          >;
        };
      }) => {
        const i = Object.values(j.query?.pages ?? {})[0]?.imageinfo?.[0],
          m = i?.extmetadata,
          licence = plain(m?.LicenseShortName?.value);
        if (!i || !licence) return null;
        const by = plain(m?.Attribution?.value) || plain(m?.Artist?.value) || 'unknown author';
        return {
          by: by.length > 140 ? `${by.slice(0, 138)}…` : by,
          licence,
          link: m?.LicenseUrl?.value ?? '',
          file: i.descriptionurl,
        };
      },
    )
    .catch(() => {
      takens.delete(k);
      return null;
    });
  takens.set(k, p);
  return p;
}
