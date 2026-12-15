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

/**
 * Optional parts LivLiv 0.7.2 recognises (checked by calling classifySemanticRole on each name).
 * None of them is required; when present they are held to the z-order and L/R rules below.
 * Roles are listed as LivLiv returns them, so a layer named "cheek" is blush and "closed eye L" is eye_l_closed.
 */
export const OPTIONAL_PARTS: { role: Role; names: string; note: string }[] = [
  {
    role: 'blush',
    names: 'blush, cheek, cheeks',
    note: 'one layer for both cheeks; LivLiv has no left/right blush',
  },
  { role: 'nose', names: 'nose', note: 'drawn on the face' },
  {
    role: 'eye_l_shine / eye_r_shine',
    names: 'eye_l_shine, shine L, highlight L',
    note: 'eye highlights',
  },
  {
    role: 'eye_l_closed / eye_r_closed',
    names: 'eye_l_closed, closed eye L',
    note: 'closed-eye frames used for blinking',
  },
  {
    role: 'eye_closed_both',
    names: 'eye closed, eye_closed',
    note: 'one closed-eye layer for both eyes',
  },
  { role: 'mouth_teeth', names: 'teeth, mouth_teeth', note: 'inside the mouth' },
  { role: 'mouth_tongue', names: 'tongue, mouth_tongue', note: 'inside the mouth' },
  { role: 'mouth_lip', names: 'lip, lips, mouth_lip', note: 'lip line' },
  {
    role: 'ear_l / ear_r',
    names: 'ear_l, ear L, cat ear L, fox ear',
    note: 'ears, including animal ears',
  },
  { role: 'tail', names: 'tail, tails', note: 'behind everything else' },
  { role: 'side_hair_l / side_hair_r', names: 'side_hair_l, side hair L', note: 'side locks' },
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

/**
 * Roles where more than one layer is almost certainly a mistake (LivLiv expects a single one).
 * Not back_hair: LivLiv 0.7.2's importer gives every back_hair layer group hair_back and never looks one up by role,
 * and long hair split into sections, each on its own swing rope, is a pattern this repo documents
 * (docs/RIGGING-ACCESSORIES-AND-HAIR.md).
 */
export const SINGULAR_ROLES: Role[] = [
  'face',
  'body',
  'neck',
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
const isShine = (role: Role) => /^eye_[lr]_shine$/.test(role);
const isClosedEye = (role: Role) => /^eye_([lr]_closed|closed_both)$/.test(role);
const isEar = (role: Role) => role === 'ear_l' || role === 'ear_r';
const isSideHair = (role: Role) => role === 'side_hair_l' || role === 'side_hair_r';
const isMouthInside = (role: Role) => role === 'mouth_teeth' || role === 'mouth_tongue';
const isFaceDetail = (role: Role) => role === 'blush' || role === 'nose';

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
    id: 'face-behind-blush-nose',
    below: is('face'),
    above: isFaceDetail,
    why: 'blush and the nose are drawn on the face',
  },
  {
    id: 'face-behind-closed-eyes',
    below: is('face'),
    above: isClosedEye,
    why: 'closed eyes are drawn on the face',
  },
  {
    id: 'iris-behind-shine',
    below: (r) => /^eye_[lr]_iris$/.test(r),
    above: isShine,
    sameSide: true,
    why: 'the highlight sits on the iris',
  },
  {
    id: 'shine-behind-lashes',
    below: isShine,
    above: (r) => /^eye_[lr]_lashes$/.test(r),
    sameSide: true,
    why: 'lashes overlap the highlight',
  },
  {
    id: 'closed-eyes-behind-front-hair',
    below: isClosedEye,
    above: is('front_hair'),
    why: 'front hair is above the eyes',
  },
  {
    id: 'shine-behind-front-hair',
    below: isShine,
    above: is('front_hair'),
    why: 'front hair is above the eyes',
  },
  {
    id: 'mouth-inside-behind-front-hair',
    below: isMouthInside,
    above: is('front_hair'),
    why: 'front hair is above the mouth',
  },
  {
    id: 'back-hair-behind-ears',
    below: is('back_hair'),
    above: isEar,
    why: 'ears sit in front of the back hair',
  },
  {
    id: 'ears-behind-front-hair',
    below: isEar,
    above: is('front_hair'),
    why: 'bangs overlap the base of the ears',
  },
  {
    id: 'tail-behind-back-hair',
    below: is('tail'),
    above: is('back_hair'),
    why: 'the tail is behind the hair',
  },
  {
    id: 'tail-behind-body',
    below: is('tail'),
    above: is('body'),
    why: 'the tail is behind the body',
  },
  {
    id: 'face-behind-side-hair',
    below: is('face'),
    above: isSideHair,
    why: 'side locks hang in front of the face',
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
