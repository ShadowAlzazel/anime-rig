import type { Check } from '../types';
import { blendMode } from './blend-mode';
import { canvasBounds } from './canvas-bounds';
import { canvasSize } from './canvas-size';
import { colorFormat } from './color-format';
import { extras } from './extras';
import { layerBudget } from './layer-budget';
import { layerState } from './layer-state';
import { lrPairs } from './lr-pairs';
import { requiredParts } from './required-parts';
import { roleMapping } from './role-mapping';
import { zOrder } from './z-order';

/** The registry: add a new check here after creating its file and test. */
export const checks: Check[] = [
  colorFormat,
  canvasSize,
  layerBudget,
  requiredParts,
  roleMapping,
  lrPairs,
  zOrder,
  layerState,
  canvasBounds,
  blendMode,
  extras,
];
