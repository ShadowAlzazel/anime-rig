/**
 * The layer viewer and physics editor's model: plain data and pure functions, no Svelte and no player.
 *
 * It reads two things that already exist and changes neither the importer nor the validator:
 *   - the PSD's own layer tree (names, groups, hidden extras), for the viewer;
 *   - the LivLiv model.json the importer (plus extras-model.ts) produced, for the LivLiv layers each PSD layer
 *     became and for every physics setting the model carries: tuning, rig.hair springs, rig.chains, rig.parts.
 * Discovery is generic: any numeric physics field on a chain or part is offered, and a part kind this file does
 * not know still lists its numeric fields, so parts added later show up without changes here.
 */
import { readPsd } from 'ag-psd';
import type { Layer } from 'ag-psd';
import '../psd/flatten';
import { roleOf } from '../psd/flatten';
import { parseExtra, swingChainId, MASS_RANGES } from '../psd/extras';

export type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

// ---------------------------------------------------------------- PSD tree

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PsdNode {
  /** unique within the tree: the path of child indices */
  key: string;
  name: string;
  group: boolean;
  /** hidden in the PSD itself */
  hidden: boolean;
  /** a hidden extra this repo reads (expr_*, soft_mass, swing) */
  extra?: 'expr' | 'mass' | 'swing' | 'invalid';
  role: string;
  box?: Box;
  /** small PNG data URL, when pixels were read */
  thumb?: string;
  children: PsdNode[];
}

export interface PsdTree {
  width: number;
  height: number;
  /** top layer first, as Photoshop lists them */
  nodes: PsdNode[];
}

type ThumbMaker = (layer: Layer, box: Box) => string | undefined;

/** The PSD's layer tree, top first, with roles and (optionally) thumbnails. */
export function readPsdTree(bytes: Uint8Array, thumb?: ThumbMaker): PsdTree {
  const psd = readPsd(bytes, {
    useImageData: !!thumb,
    skipCompositeImageData: true,
    skipThumbnail: true,
  });
  const walk = (layers: Layer[] | undefined, path: string, groups: string[]): PsdNode[] =>
    [...(layers ?? [])].reverse().map((l, i) => {
      const name = (l.name ?? '').trim() || 'layer';
      const key = path + i;
      const group = !!l.children;
      const left = l.left ?? 0;
      const top = l.top ?? 0;
      const box = group
        ? undefined
        : { x: left, y: top, w: (l.right ?? left) - left, h: (l.bottom ?? top) - top };
      const extra = group ? undefined : parseExtra(name);
      const node: PsdNode = {
        key,
        name,
        group,
        hidden: !!l.hidden,
        role: group ? 'group' : roleOf(name, groups.join('/')),
        children: group ? walk(l.children, key + '.', [...groups, name]) : [],
      };
      if (box) node.box = box;
      if (extra) node.extra = extra.kind;
      if (thumb && box && box.w > 0 && box.h > 0) {
        const t = thumb(l, box);
        if (t) node.thumb = t;
      }
      return node;
    });
  return { width: psd.width, height: psd.height, nodes: walk(psd.children, '', []) };
}

/** Every node, groups included, depth first. */
export function allNodes(nodes: readonly PsdNode[]): PsdNode[] {
  return nodes.flatMap((n) => [n, ...allNodes(n.children)]);
}

// ---------------------------------------------------------------- PSD layer -> LivLiv layers

export interface ModelLayer {
  id: string;
  group: string;
  role?: string;
  texture?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bones?: string[];
  expression?: string;
  toggle?: string;
}

export function modelLayers(model: Json): ModelLayer[] {
  const layers = Array.isArray(model.layers) ? model.layers : [];
  return layers.filter(isObj).map((l) => ({
    id: String(l.id),
    group: String(l.group ?? ''),
    ...(typeof l.role === 'string' ? { role: l.role } : {}),
    ...(typeof l.texture === 'string' ? { texture: l.texture } : {}),
    x: num(l.x) ?? 0,
    y: num(l.y) ?? 0,
    w: num(l.w) ?? 0,
    h: num(l.h) ?? 0,
    ...(Array.isArray(l.bones) ? { bones: l.bones.map(String) } : {}),
    ...(typeof l.expression === 'string' ? { expression: l.expression } : {}),
    ...(typeof l.toggle === 'string' ? { toggle: l.toggle } : {}),
  }));
}

const overlap = (a: Box, b: Box) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  const inter = w * h;
  return inter / (a.w * a.h + b.w * b.h - inter);
};

/**
 * Which LivLiv layers each PSD layer became. LivLiv names most imported textures after the PSD layer's flat
 * index (textures/psd_<n>.png, bottom first), which gives an exact match; layers it renamed or merged (face,
 * mouth, brows, closed-eye lids) are matched by box overlap, and an expression patch by its expression id.
 */
export function mapPsdToModel(
  tree: PsdTree,
  model: Json,
  mappedRoles: Record<string, string> = {},
): Record<string, string[]> {
  const leaves: { node: PsdNode; index: number }[] = [];
  // flat index counts bottom-to-top, the PSD record order
  const flat = (nodes: readonly PsdNode[]) => {
    for (const n of [...nodes].reverse()) {
      if (n.group) flat(n.children);
      else leaves.push({ node: n, index: leaves.length });
    }
  };
  flat(tree.nodes);
  const layers = modelLayers(model);
  const out: Record<string, string[]> = {};
  for (const { node, index } of leaves) {
    const ids = new Set<string>();
    for (const l of layers) {
      const m = /^textures\/psd_(\d+)\./.exec(l.texture ?? '');
      if (m && Number(m[1]) === index) ids.add(l.id);
    }
    if (node.extra === 'expr') {
      const e = parseExtra(node.name);
      if (e?.kind === 'expr')
        for (const l of layers)
          if (l.expression === e.id && (l.role === 'expr_brows') === e.brows) ids.add(l.id);
    } else if (!node.extra && ids.size === 0 && node.box) {
      const role = node.role;
      for (const l of layers) {
        if (/^textures\/psd_\d+\./.test(l.texture ?? '') || l.expression) continue;
        const mapped = mappedRoles[l.id] ?? '';
        const related =
          mapped === role ||
          mapped.endsWith(':' + role) ||
          (role.startsWith('mouth_') && l.role === 'mouth') ||
          (role.startsWith('brow') && l.id === 'brows') ||
          (role === 'face' && l.id === 'face') ||
          (role.endsWith('_closed') && (l.role ?? '').startsWith('lid_')) ||
          (role === 'eye_l_sclera' && l.role === 'eye_L') ||
          (role === 'eye_r_sclera' && l.role === 'eye_R');
        if (related && overlap(node.box, l) > 0.05) ids.add(l.id);
      }
      // a closed eye LivLiv drew itself (lid_L) sits where the eye is, not where a missing layer was
      if (ids.size === 0 && role.endsWith('_closed'))
        for (const l of layers)
          if (l.role === 'lid_' + (role.includes('_r_') ? 'R' : 'L')) ids.add(l.id);
    }
    out[node.key] = [...ids];
  }
  return out;
}

// ---------------------------------------------------------------- physics discovery

export type TargetKind = 'tuning' | 'hair' | 'chain' | 'part';

export interface ParamSpec {
  /** field name; "k.0" / "k.1" for an entry of a number list */
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  /** LivLiv's default when the model leaves the field out */
  fallback: number;
  hint?: string;
}

export interface PhysicsTarget {
  /** "tuning", "hair:front", "chain:<id>", "part:<id>" */
  id: string;
  kind: TargetKind;
  label: string;
  /** what it moves with / hangs from, for display */
  parent?: string;
  /** LivLiv layer ids this physics bends, when known */
  layers: string[];
  params: ParamSpec[];
  /** current values by key (model value, or LivLiv's default) */
  values: Record<string, number>;
}

const P = (
  key: string,
  label: string,
  min: number,
  max: number,
  step: number,
  fallback: number,
  hint?: string,
): ParamSpec => ({ key, label, min, max, step, fallback, ...(hint ? { hint } : {}) });

/** Feel settings that scale physics (player.setTuning, live, no reload). */
export const TUNING_PARAMS: ParamSpec[] = [
  P('hair', 'Hair swing (all)', 0, 3, 0.05, 1, 'how freely the hair swings'),
  P('hairFront', 'Bangs swing', 0, 3, 0.05, 1, 'the bangs; takes the place of "hair" when set'),
  P('hairBack', 'Back hair swing', 0, 3, 0.05, 1, 'long hair and swinging pieces'),
  P('hairSway', 'Long hair sway', 0, 3, 0.05, 1, 'sideways swing of long hair below the shoulders'),
  P(
    'hairRest',
    'Hair stuck to body',
    0,
    1,
    0.05,
    0,
    'share of the head motion that hair lying on the body gives up to the body',
  ),
  P('hairWave', 'Hair wave', 0, 1.5, 0.05, 0, 'left and right sides move on their own'),
  P('parts', 'Soft parts (all)', 0, 2, 0.05, 1),
  P('partsMass', 'Soft mass bounce', 0, 2, 0.05, 1),
  P('partsCheek', 'Cheek give', 0, 2, 0.05, 1),
  P('partsEar', 'Ear swing', 0, 2, 0.05, 1),
  P('breath', 'Breathing', 0, 3, 0.05, 1),
];

const CHAIN_PARAMS: ParamSpec[] = [
  P(
    'k.0',
    'Stickiness at the root',
    1,
    200,
    1,
    36,
    'spring stiffness of the first joint: higher sticks to the parent',
  ),
  P('k.1', 'Stickiness at the tip', 1, 200, 1, 16, 'spring stiffness of the second joint'),
  P('damp', 'Damping', 0.01, 2, 0.01, 0.28, 'how quickly the swing settles'),
  P('drive', 'Drive', 0, 3, 0.05, 0.75, 'how much motion throws it'),
  P('hang', 'Gravity / hang', 0, 2, 0.05, 0.35),
  P('limit', 'Max swing (px)', 1, 400, 1, 40),
  P('wind', 'Idle wind', 0, 3, 0.05, 0.85),
  P('freq', 'Idle frequency', 0.1, 5, 0.05, 1.4),
];

const PART_PARAMS: Record<string, ParamSpec[]> = {
  mass: [
    P(
      'max',
      'Max swing (px)',
      MASS_RANGES.max![0],
      MASS_RANGES.max![1],
      0.5,
      8,
      'soft limit of the travel',
    ),
    P('hz', 'Spring speed (Hz)', 0.5, 6, 0.05, 2, 'higher follows the body sooner (stiffer)'),
    P('damp', 'Damping', 0.05, 1.5, 0.01, 0.3),
    P('drive', 'Drive', 0, 3, 0.05, 0.5, 'how far the body throwing it moves it'),
    P('side', 'Sideways share', 0, 1.5, 0.05, 1),
    P('lag', 'Lag (s)', 0, 0.3, 0.005, 0.05),
    P('swing', 'Lower-part swing', 0, 0.5, 0.01, 0.12),
    P('squash', 'Squash', 0, 0.5, 0.01, 0.15),
    P('breath', 'Breath lift (px)', 0, 40, 0.5, 0),
    P('talk', 'Talk push', 0, 200, 1, 0),
  ],
  ear: [
    P('hz', 'Spring speed (Hz)', 0.5, 20, 0.1, 5),
    P('damp', 'Damping', 0, 2, 0.01, 0.5),
    P('drive', 'Drive', 0, 20, 0.1, 4),
    P('max_angle', 'Max swing (deg)', 0, 45, 0.5, 12),
    P('hang', 'Gravity / hang', 0, 1, 0.05, 0),
    P('bend', 'Bend', 0.05, 1, 0.05, 1),
  ],
  cheek: [P('hz', 'Spring speed (Hz)', 0.5, 20, 0.1, 5), P('damp', 'Damping', 0.05, 2, 0.01, 0.3)],
};

const HAIR_SPRING_LABELS = [
  'Root stiffness',
  'Root damping',
  'Gain',
  'Tip stiffness',
  'Tip damping',
];

const getPath = (obj: Json, key: string): number | undefined => {
  const [a, b] = key.split('.');
  const v = obj[a as string];
  return b === undefined ? num(v) : Array.isArray(v) ? num(v[Number(b)]) : undefined;
};

function setPath(obj: Json, key: string, value: number): void {
  const [a, b] = key.split('.');
  if (b === undefined) obj[a as string] = value;
  else if (Array.isArray(obj[a as string])) (obj[a as string] as unknown[])[Number(b)] = value;
}

/** Numeric fields of an unknown part kind, offered with a guessed range around their value. */
function genericParams(part: Json): ParamSpec[] {
  const skip = new Set(['kind', 'id']);
  return Object.entries(part)
    .filter(([k, v]) => !skip.has(k) && num(v) !== undefined)
    .map(([k, v]) => {
      const n = v as number;
      const max = Math.max(1, Math.ceil(Math.abs(n) * 3));
      return P(k, k.replace(/_/g, ' '), n < 0 ? -max : 0, max, max / 100, n);
    });
}

/** Every physics target the model carries, in a stable order: feel settings, hair springs, chains, soft parts. */
export function discoverPhysics(
  model: Json,
  tuningNow: Record<string, unknown> = {},
): PhysicsTarget[] {
  const out: PhysicsTarget[] = [];
  const layers = modelLayers(model);
  const rig = isObj(model.rig) ? model.rig : {};
  const parts = Array.isArray(rig.parts) ? rig.parts.filter(isObj) : [];
  const kinds = new Set(parts.map((p) => String(p.kind)));

  const tuningModel = isObj(model.tuning) ? model.tuning : {};
  const snake = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());
  const tParams = TUNING_PARAMS.filter((p) => {
    if (p.key === 'partsMass') return kinds.has('mass');
    if (p.key === 'partsCheek') return kinds.has('cheek');
    if (p.key === 'partsEar') return kinds.has('ear');
    if (p.key === 'parts') return parts.length > 0;
    return true;
  });
  const tValues: Record<string, number> = {};
  for (const p of tParams)
    tValues[p.key] = num(tuningNow[p.key]) ?? num(tuningModel[snake(p.key)]) ?? p.fallback;
  out.push({
    id: 'tuning',
    kind: 'tuning',
    label: 'Motion feel (whole character)',
    layers: [],
    params: tParams,
    values: tValues,
  });

  if (isObj(rig.hair))
    for (const side of ['front', 'back', 'side']) {
      const arr = rig.hair[side];
      if (!Array.isArray(arr)) continue;
      const params = HAIR_SPRING_LABELS.map((label, i) =>
        P(
          String(i),
          label,
          i === 2 ? 0 : 0.01,
          i === 2 ? 3 : 200,
          i === 2 ? 0.05 : 0.5,
          num(arr[i]) ?? 1,
        ),
      );
      const values = Object.fromEntries(params.map((p, i) => [p.key, num(arr[i]) ?? p.fallback]));
      out.push({
        id: 'hair:' + side,
        kind: 'hair',
        label: side + ' hair springs',
        parent: 'head',
        layers: layers.filter((l) => l.group === 'hair_' + side).map((l) => l.id),
        params,
        values,
      });
    }

  for (const c of Array.isArray(rig.chains) ? rig.chains.filter(isObj) : []) {
    const id = String(c.id);
    const bound = layers.filter((l) => l.bones?.includes(id));
    const values: Record<string, number> = {};
    for (const p of CHAIN_PARAMS) values[p.key] = getPath(c, p.key) ?? p.fallback;
    out.push({
      id: 'chain:' + id,
      kind: 'chain',
      label: 'Swinging piece ' + id,
      parent: typeof c.attach === 'string' ? c.attach : (bound[0]?.group ?? 'head'),
      layers: bound.map((l) => l.id),
      params: CHAIN_PARAMS,
      values,
    });
  }

  for (const p of parts) {
    const kind = String(p.kind);
    const id = String(p.id);
    const params = PART_PARAMS[kind] ?? genericParams(p);
    const values: Record<string, number> = {};
    for (const s of params) values[s.key] = getPath(p, s.key) ?? s.fallback;
    const parent =
      kind === 'mass' ? 'body' : kind === 'ear' || kind === 'cheek' ? 'head' : undefined;
    out.push({
      id: 'part:' + id,
      kind: 'part',
      label: (kind === 'mass' ? 'Soft mass ' : kind + ' ') + id,
      ...(parent ? { parent } : {}),
      layers: [],
      params,
      values,
    });
  }
  return out;
}

// ---------------------------------------------------------------- editor state

/** Changed values only: target id -> param key -> value. */
export type PhysicsEdits = Record<string, Record<string, number>>;

export interface EditorState {
  physics: PhysicsEdits;
  /** LivLiv layer ids switched off in the viewer */
  hidden: string[];
}

export const emptyState = (): EditorState => ({ physics: {}, hidden: [] });

export function clampParam(spec: ParamSpec, v: number): number {
  if (!Number.isFinite(v)) return spec.fallback;
  const c = Math.min(spec.max, Math.max(spec.min, v));
  return Math.round(c * 1000) / 1000;
}

export function setEdit(
  state: EditorState,
  target: PhysicsTarget,
  key: string,
  value: number,
): EditorState {
  const spec = target.params.find((p) => p.key === key);
  if (!spec) return state;
  const v = clampParam(spec, value);
  const forTarget = { ...(state.physics[target.id] ?? {}) };
  if (Math.abs(v - (target.values[key] ?? spec.fallback)) < 1e-9) delete forTarget[key];
  else forTarget[key] = v;
  const physics = { ...state.physics };
  if (Object.keys(forTarget).length) physics[target.id] = forTarget;
  else delete physics[target.id];
  return { ...state, physics };
}

export function resetTarget(state: EditorState, targetId: string): EditorState {
  const physics = { ...state.physics };
  delete physics[targetId];
  return { ...state, physics };
}

export const resetAll = (): EditorState => emptyState();

/** The value a slider shows: the edit, else the model's value. */
export function currentValue(state: EditorState, target: PhysicsTarget, key: string): number {
  return state.physics[target.id]?.[key] ?? target.values[key] ?? 0;
}

export function setHidden(
  state: EditorState,
  ids: readonly string[],
  hidden: boolean,
): EditorState {
  const set = new Set(state.hidden);
  for (const id of ids) {
    if (hidden) set.add(id);
    else set.delete(id);
  }
  return { ...state, hidden: [...set].sort() };
}

/** True when applying the state needs the model reloaded (rig fields changed), not just setTuning. */
export function needsReload(state: EditorState): boolean {
  return Object.keys(state.physics).some((id) => id !== 'tuning');
}

/** The tuning changes to hand to player.setTuning: every tuning param, edited or back to the model's value. */
export function tuningChanges(
  state: EditorState,
  tuning: PhysicsTarget,
): Record<string, number | undefined> {
  const out: Record<string, number | undefined> = {};
  for (const p of tuning.params) out[p.key] = state.physics.tuning?.[p.key];
  return out;
}

export const VIEW_TOGGLE_PREFIX = 'lv_';
const slotFor = (layerId: string) =>
  VIEW_TOGGLE_PREFIX + layerId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 56);

/**
 * The base model with the physics edits written in, and a viewer toggle slot added to every layer that has no
 * toggle of its own, so the viewer can switch layers off live with player.setToggles().
 */
export function buildModel(
  base: Json,
  state: EditorState,
  targets: readonly PhysicsTarget[],
): Json {
  const model = structuredClone(base);
  const rig = isObj(model.rig) ? model.rig : {};
  for (const t of targets) {
    const edits = state.physics[t.id];
    if (!edits || t.kind === 'tuning') continue;
    if (t.kind === 'hair' && isObj(rig.hair)) {
      const arr = rig.hair[t.id.slice(5)];
      if (Array.isArray(arr)) for (const [k, v] of Object.entries(edits)) arr[Number(k)] = v;
    } else if (t.kind === 'chain' && Array.isArray(rig.chains)) {
      const c = rig.chains.find((c) => isObj(c) && 'chain:' + String(c.id) === t.id);
      if (isObj(c)) for (const [k, v] of Object.entries(edits)) setPath(c, k, v);
    } else if (t.kind === 'part' && Array.isArray(rig.parts)) {
      const p = rig.parts.find((p) => isObj(p) && 'part:' + String(p.id) === t.id);
      if (isObj(p)) for (const [k, v] of Object.entries(edits)) setPath(p, k, v);
    }
  }
  if (Object.keys(rig).length) model.rig = rig;

  const layers = Array.isArray(model.layers) ? model.layers.filter(isObj) : [];
  const toggles = Array.isArray(model.toggles) ? [...model.toggles] : [];
  const ids = new Set(toggles.filter(isObj).map((t) => String(t.id)));
  for (const l of layers) {
    if (typeof l.toggle === 'string') continue;
    const slot = slotFor(String(l.id));
    l.toggle = slot;
    if (!ids.has(slot)) {
      ids.add(slot);
      toggles.push({ id: slot, default: true, label: { en: String(l.id) } });
    }
  }
  model.toggles = toggles;
  const requires = Array.isArray(model.requires) ? model.requires.map(String) : [];
  if (!requires.includes('toggles')) requires.push('toggles');
  model.requires = requires;
  return model;
}

/** setToggles patch for the viewer slots: hidden layers off (a layer with its own toggle keeps its own slot). */
export function visibilityPatch(base: Json, hidden: readonly string[]): Record<string, boolean> {
  const off = new Set(hidden);
  const patch: Record<string, boolean> = {};
  for (const l of modelLayers(base)) {
    if (l.toggle) continue;
    patch[slotFor(l.id)] = !off.has(l.id);
  }
  return patch;
}

// ---------------------------------------------------------------- save, load, paste-back

export const SETTINGS_FORMAT = 'anime-rig-layer-editor';

export interface SettingsFile {
  format: typeof SETTINGS_FORMAT;
  version: 1;
  psd: string;
  physics: PhysicsEdits;
  hidden: string[];
}

export function exportSettings(psd: string, state: EditorState): SettingsFile {
  return {
    format: SETTINGS_FORMAT,
    version: 1,
    psd,
    physics: JSON.parse(JSON.stringify(state.physics)) as PhysicsEdits,
    hidden: [...state.hidden],
  };
}

/** Reads an exported settings file, dropping anything malformed or unknown to the loaded model. */
export function importSettings(
  text: string,
  targets: readonly PhysicsTarget[],
  layerIds: readonly string[],
): { state: EditorState; psd?: string; dropped: number } {
  const data: unknown = JSON.parse(text);
  if (!isObj(data) || data.format !== SETTINGS_FORMAT || data.version !== 1)
    throw new Error('not an anime-rig layer editor settings file');
  let state = emptyState();
  let dropped = 0;
  if (isObj(data.physics))
    for (const [tid, edits] of Object.entries(data.physics)) {
      const t = targets.find((t) => t.id === tid);
      if (!t || !isObj(edits)) {
        dropped++;
        continue;
      }
      for (const [k, v] of Object.entries(edits)) {
        if (typeof v !== 'number' || !t.params.some((p) => p.key === k)) {
          dropped++;
          continue;
        }
        state = setEdit(state, t, k, v);
      }
    }
  const known = new Set(layerIds);
  const hidden = Array.isArray(data.hidden) ? data.hidden.filter((h) => typeof h === 'string') : [];
  state = setHidden(
    state,
    hidden.filter((h) => known.has(h)),
    true,
  );
  dropped += hidden.filter((h) => !known.has(h)).length;
  return { state, ...(typeof data.psd === 'string' ? { psd: data.psd } : {}), dropped };
}

export const storageKey = (psd: string) => 'anime-rig-layer-editor:' + psd;

const fmt = (n: number) => String(Math.round(n * 1000) / 1000);

/**
 * The soft_mass layer name that reproduces the mass as tuned: the PSD's own name with the edited numbers
 * replaced, and edited settings it did not name added, so settings the editor does not show (top, pin, head)
 * are kept as they were.
 */
export function softMassLayerName(
  originalName: string | undefined,
  edits: Record<string, number> = {},
): string {
  const tokens = (originalName ?? 'soft_mass').trim().split(/\s+/).slice(1);
  const seen = new Set<string>();
  const out = tokens.map((tok) => {
    const key = tok.split('=')[0] as string;
    seen.add(key);
    return key in edits && !tok.includes(',') && !tok.includes(':')
      ? key + '=' + fmt(edits[key] as number)
      : tok;
  });
  for (const key of Object.keys(MASS_RANGES)) {
    const v = edits[key];
    if (!seen.has(key) && v !== undefined) out.push(key + '=' + fmt(v));
  }
  return ['soft_mass', ...out].join(' ');
}

/** The physics target a hidden swing marker (swing <layer> k=v ...) drives, by the marker's PSD layer name. */
export function swingTargetOf(name: string): string | undefined {
  const e = parseExtra(name);
  return e?.kind === 'swing' ? 'chain:' + swingChainId(e.settings.target) : undefined;
}
