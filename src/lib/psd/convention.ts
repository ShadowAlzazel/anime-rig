/**
 * The naming and ordering convention this repo expects from a layered character PSD.
 *
 * Source of truth for NAMES is LivLiv Player 0.7.2: its PSD importer classifies each layer with
 * classifySemanticRole() from '@livliv-dev/player/import' (see flatten.ts), which understands English,
 * Chinese, Japanese and Korean names. We use the snake_case role ids it returns (back_hair, eye_l_iris, ...)
 * as our canonical layer names, because LivLiv maps them to themselves.
 *
 * Source of truth for LIMITS is LivLiv's own limits (API.md "Untrusted files"): canvas 8192 px a side,
 * 512 layers, 64 Mi texels of layer pixels. We add a stricter project policy on top.
 */
import type { Role } from './types';

export const LIMITS = {
  /** LivLiv: canvas of 8192 px a side at most */
  livlivMaxCanvas: 8192,
  /** LivLiv: 512 layers at most */
  livlivMaxLayers: 512,
  /** LivLiv: 64 * 2^20 texels of layer pixels in all */
  livlivMaxTexels: 64 * 2 ** 20,
  /** project policy: keep playground characters light */
  maxCanvas: 4096,
  /** project policy: smaller than this cannot hold a readable face */
  minCanvas: 256,
} as const;

/** Photoshop colour mode 3 = RGB: the only one LivLiv's PSD importer reads. */
export const RGB_COLOR_MODE = 3;
/** LivLiv's PSD importer reads 8 or 16 bits per channel. */
export const SUPPORTED_BIT_DEPTHS = [8, 16] as const;

/** Blend modes LivLiv's PSD importer keeps (norm, mul, scrn, lddg); every other mode becomes normal. */
export const SUPPORTED_BLEND_MODES = ['normal', 'multiply', 'screen', 'linear dodge'] as const;

export const MOUTH_ROLES: Role[] = [
  'mouth_closed',
  'mouth_half',
  'mouth_open',
  'mouth_round',
  'mouth_wide',
  'mouth_smile',
  'mouth_pout',
];

export interface RequiredPart {
  /** short id used in messages */
  id: string;
  /** any one of these roles satisfies the requirement */
  roles: Role[];
  why: string;
}

export const REQUIRED_PARTS: RequiredPart[] = [
  { id: 'back_hair', roles: ['back_hair'], why: 'hair sways behind the head' },
  { id: 'body', roles: ['body'], why: 'the torso the head sits on' },
  { id: 'face', roles: ['face'], why: 'LivLiv finds the head from the face layer' },
  { id: 'eye_l_sclera', roles: ['eye_l_sclera'], why: 'eye white, left; blinks' },
  { id: 'eye_r_sclera', roles: ['eye_r_sclera'], why: 'eye white, right; blinks' },
  { id: 'eye_l_iris', roles: ['eye_l_iris'], why: 'iris, left; the eye follows the pointer' },
  { id: 'eye_r_iris', roles: ['eye_r_iris'], why: 'iris, right; the eye follows the pointer' },
  { id: 'eye_l_lashes', roles: ['eye_l_lashes'], why: 'lashes, left; eyes close onto them' },
  { id: 'eye_r_lashes', roles: ['eye_r_lashes'], why: 'lashes, right; eyes close onto them' },
  { id: 'brow_l', roles: ['brow_l'], why: 'brow, left; brows lift and lower' },
  { id: 'brow_r', roles: ['brow_r'], why: 'brow, right; brows lift and lower' },
  { id: 'mouth', roles: MOUTH_ROLES, why: 'at least one mouth; LivLiv makes the other frames' },
  { id: 'front_hair', roles: ['front_hair'], why: 'bangs sit above the eyes' },
];

/** Roles where more than one layer is almost certainly a mistake (LivLiv expects a single one). */
export const SINGULAR_ROLES: Role[] = [
  'face',
  'body',
  'neck',
  'back_hair',
  'eye_l_sclera',
  'eye_r_sclera',
  'eye_l_iris',
  'eye_r_iris',
  'eye_l_lashes',
  'eye_r_lashes',
  'brow_l',
  'brow_r',
];

/** The side of a role: eye_l_iris -> 'l'. Roles without a side give undefined. */
export function sideOf(role: Role): 'l' | 'r' | undefined {
  const m = /(?:^|_)([lr])(?:_|$)/.exec(role);
  return m ? (m[1] as 'l' | 'r') : undefined;
}

/** eye_l_iris <-> eye_r_iris. Roles without a side give undefined. */
export function counterpartRole(role: Role): Role | undefined {
  const side = sideOf(role);
  if (!side) return undefined;
  const other = side === 'l' ? 'r' : 'l';
  return role.replace(/(^|_)([lr])(_|$)/, (_m, a: string, _s: string, b: string) => a + other + b);
}

export interface ZRule {
  id: string;
  /** layers matching this must sit BELOW (drawn before) layers matching "above" */
  below: (role: Role) => boolean;
  above: (role: Role) => boolean;
  /** only compare layers on the same side (l with l, r with r) */
  sameSide?: boolean;
  why: string;
}

const is =
  (...roles: Role[]) =>
  (role: Role) =>
    roles.includes(role);
const isMouth = (role: Role) => MOUTH_ROLES.includes(role) || role.startsWith('mouth_');
const isEyePart = (role: Role) => /^eye_[lr]_(sclera|iris|lashes)$/.test(role);
const isBrow = (role: Role) => role === 'brow_l' || role === 'brow_r';

export const Z_RULES: ZRule[] = [
  {
    id: 'back-hair-behind-face',
    below: is('back_hair'),
    above: is('face'),
    why: 'back hair is behind the face',
  },
  {
    id: 'back-hair-behind-body',
    below: is('back_hair'),
    above: is('body'),
    why: 'back hair falls behind the shoulders',
  },
  {
    id: 'body-behind-face',
    below: is('body'),
    above: is('face'),
    why: 'the head sits in front of the torso',
  },
  {
    id: 'neck-behind-face',
    below: is('neck'),
    above: is('face'),
    why: 'the chin overlaps the neck',
  },
  {
    id: 'body-behind-clothes',
    below: is('body'),
    above: is('clothes'),
    why: 'clothes cover the body',
  },
  {
    id: 'face-behind-eyes',
    below: is('face'),
    above: isEyePart,
    why: 'eyes are drawn on the face',
  },
  { id: 'face-behind-brows', below: is('face'), above: isBrow, why: 'brows are drawn on the face' },
  {
    id: 'face-behind-mouth',
    below: is('face'),
    above: isMouth,
    why: 'the mouth is drawn on the face',
  },
  {
    id: 'sclera-behind-iris',
    below: (r) => /^eye_[lr]_sclera$/.test(r),
    above: (r) => /^eye_[lr]_iris$/.test(r),
    sameSide: true,
    why: 'the iris sits on the eye white',
  },
  {
    id: 'iris-behind-lashes',
    below: (r) => /^eye_[lr]_iris$/.test(r),
    above: (r) => /^eye_[lr]_lashes$/.test(r),
    sameSide: true,
    why: 'lashes overlap the iris',
  },
  {
    id: 'face-behind-front-hair',
    below: is('face'),
    above: is('front_hair'),
    why: 'bangs hang over the face',
  },
  {
    id: 'eyes-behind-front-hair',
    below: isEyePart,
    above: is('front_hair'),
    why: 'front hair is above the eyes',
  },
  {
    id: 'brows-behind-front-hair',
    below: isBrow,
    above: is('front_hair'),
    why: 'front hair is above the brows',
  },
  {
    id: 'mouth-behind-front-hair',
    below: isMouth,
    above: is('front_hair'),
    why: 'front hair is above the mouth',
  },
];
