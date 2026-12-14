/** Role names come from LivLiv Player's own classifier (see convention.ts). */
export type Role = string;

export type Severity = 'error' | 'warn';

export interface Issue {
  /** id of the check that raised it */
  check: string;
  severity: Severity;
  message: string;
  /** layer name, when the issue is about one layer */
  layer?: string;
}

/** One pixel layer of a PSD, flattened out of its groups, in z-order (index 0 = bottom). */
export interface FlatLayer {
  index: number;
  name: string;
  /** group path, outermost first, joined with "/" ("" for top level) */
  group: string;
  role: Role;
  /** false when the layer or any ancestor group is hidden */
  visible: boolean;
  /** 0..1 */
  opacity: number;
  blendMode: string;
  left: number;
  top: number;
  width: number;
  height: number;
  /** at least one pixel with alpha > 0 */
  hasPixels: boolean;
}

export interface FlatPsd {
  width: number;
  height: number;
  bitsPerChannel: number;
  /** Photoshop colour mode id; 3 = RGB */
  colorMode: number;
  layers: FlatLayer[];
}

export interface Check {
  id: string;
  description: string;
  run(psd: FlatPsd): Issue[];
}

export interface ValidationReport {
  ok: boolean;
  errors: number;
  warnings: number;
  canvas: { width: number; height: number };
  layerCount: number;
  issues: Issue[];
  /** how LivLiv will classify each layer */
  roles: { layer: string; role: Role }[];
}
