import { isURL } from 'class-validator';

export const PUBLIC_MEDIA_AREAS = [
  'hotels',
  'brands',
  'rooms',
  'destinations',
  'categories',
] as const;
export type PublicMediaArea = (typeof PUBLIC_MEDIA_AREAS)[number];

export const IMAGE_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
} as const;
export type ImageType = (typeof IMAGE_TYPES)[keyof typeof IMAGE_TYPES];

const slug = '[a-z0-9]+(?:-[a-z0-9]+)*';
const publicPath = new RegExp(
  `^/uploads/(${PUBLIC_MEDIA_AREAS.join('|')})/(${slug})/(${slug}\\.(jpg|jpeg|png|webp|avif))$`,
);

const roomPath = new RegExp(
  `^/uploads/(rooms)/(${slug})/(${slug})/(${slug}\\.(jpg|jpeg|png|webp|avif))$`,
);

export function parsePublicMediaPath(value: string) {
  const nested = roomPath.exec(value);
  const parts = nested
    ? [nested[0], nested[1], nested[2], nested[4], nested[5]]
    : publicPath.exec(value);
  if (
    !parts ||
    parts[0] !== value ||
    parts[2].length > 180 ||
    parts[3].length > 180 ||
    (nested && nested[3].length > 180)
  )
    return;
  const [, area, owner, filename, ext] = parts;
  return {
    area: area as PublicMediaArea,
    owner,
    roomType: nested?.[3],
    filename,
    contentType: IMAGE_TYPES[ext as keyof typeof IMAGE_TYPES],
  };
}

export function mediaFilename(
  label: string,
  extension: keyof typeof IMAGE_TYPES,
) {
  const normalized = label
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  if (
    !normalized ||
    normalized.length > 170 ||
    !Object.hasOwn(IMAGE_TYPES, extension)
  )
    throw new Error('Invalid media filename');
  return normalized + '.' + extension;
}

export function isMediaReference(value: unknown, area?: PublicMediaArea) {
  if (typeof value !== 'string') return false;
  const local = parsePublicMediaPath(value);
  return local
    ? !area || area === local.area
    : isURL(value, {
        protocols: ['https'],
        require_protocol: true,
        disallow_auth: true,
      });
}

export function mediaBaseUrl(value: string, environment: string) {
  const url = URL.parse(value);
  if (
    !url ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    return;
  if (url.protocol === 'https:') return url.origin;
  if (
    url.protocol === 'http:' &&
    ['development', 'test'].includes(environment) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
    return url.origin;
}
