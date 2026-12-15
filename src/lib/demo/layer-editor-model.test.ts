import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  swingTargetOf,
  allNodes,
  buildModel,
  currentValue,
  discoverPhysics,
  emptyState,
  exportSettings,
  importSettings,
  mapPsdToModel,
  modelLayers,
  needsReload,
  readPsdTree,
  resetTarget,
  setEdit,
  setHidden,
  softMassLayerName,
  tuningChanges,
  visibilityPatch,
} from './layer-editor-model';
import type { Json } from './layer-editor-model';

const sample = () => new Uint8Array(readFileSync('assets/characters/sample/sample.psd'));

const model = (): Json => ({
  canvas: [1024, 1280],
  tuning: { parts: 1 },
  rig: {
    chains: [
      {
        id: 'ch_psd_3',
        points: [
          [1, 1],
          [2, 2],
        ],
        k: [36, 16],
        damp: 0.28,
        drive: 0.75,
        hang: 0.35,
        wind: 0.85,
        limit: 21,
      },
    ],
    parts: [
      { kind: 'cheek', id: 'cheek_L', center: [1, 1], radius: [2, 2] },
      { kind: 'mass', id: 'soft_mass', lobes: [], max: 14, hz: 2.3, damp: 0.2 },
      { kind: 'x_ribbon', id: 'ribbon', stiffness: 4, label: 'x' },
    ],
  },
  layers: [
    { id: 'psd_0', texture: 'textures/psd_0.png', x: 0, y: 0, w: 10, h: 10, group: 'hair_back' },
    {
      id: 'psd_1',
      texture: 'textures/psd_1.png',
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      group: 'body',
      bones: ['ch_psd_3'],
    },
    {
      id: 'angry',
      texture: 'textures/angry.png',
      x: 0,
      y: 0,
      w: 5,
      h: 5,
      group: 'head',
      role: 'expr',
      expression: 'angry',
    },
  ],
});

describe('PSD tree', () => {
  it('lists the sample top first with roles', () => {
    const tree = readPsdTree(sample());
    expect(tree.nodes.length).toBeGreaterThan(5);
    const leaves = allNodes(tree.nodes).filter((n) => !n.group);
    expect(leaves.some((n) => n.role === 'back_hair')).toBe(true);
  });
});

describe('mapping PSD layers to LivLiv layers', () => {
  it('matches textures named psd_<n> and expression patches by id', () => {
    const tree = {
      width: 10,
      height: 10,
      nodes: [
        {
          key: '2',
          name: 'expr_angry',
          group: false,
          hidden: true,
          extra: 'expr' as const,
          role: 'extra',
          children: [],
        },
        { key: '1', name: 'tail', group: false, hidden: false, role: 'tail', children: [] },
        {
          key: '0',
          name: 'back_hair',
          group: false,
          hidden: false,
          role: 'back_hair',
          children: [],
        },
      ],
    };
    const map = mapPsdToModel(tree, model());
    expect(map['0']).toEqual(['psd_0']);
    expect(map['1']).toEqual(['psd_1']);
    expect(map['2']).toEqual(['angry']);
  });
});

describe('physics discovery', () => {
  it('finds tuning, chains, known and unknown parts', () => {
    const t = discoverPhysics(model());
    expect(t.map((x) => x.id)).toEqual([
      'tuning',
      'chain:ch_psd_3',
      'part:cheek_L',
      'part:soft_mass',
      'part:ribbon',
    ]);
    const chain = t[1]!;
    expect(chain.values['k.0']).toBe(36);
    expect(chain.layers).toEqual(['psd_1']);
    expect(chain.parent).toBe('body');
    expect(t[3]!.values.max).toBe(14);
    expect(t[2]!.values.hz).toBe(5); // LivLiv default when missing
    expect(t[4]!.params.map((p) => p.key)).toEqual(['stiffness']);
    expect(t[0]!.params.some((p) => p.key === 'partsMass')).toBe(true);
    expect(t[0]!.params.some((p) => p.key === 'partsEar')).toBe(false);
  });
});

describe('edits', () => {
  const targets = () => discoverPhysics(model());
  it('sets, clamps, and forgets a value put back to the model value', () => {
    const chain = targets()[1]!;
    let s = setEdit(emptyState(), chain, 'damp', 5);
    expect(s.physics['chain:ch_psd_3']!.damp).toBe(2);
    s = setEdit(s, chain, 'k.0', 80);
    expect(currentValue(s, chain, 'k.0')).toBe(80);
    s = setEdit(s, chain, 'damp', 0.28);
    expect(s.physics['chain:ch_psd_3']!.damp).toBeUndefined();
    expect(needsReload(s)).toBe(true);
    s = resetTarget(s, 'chain:ch_psd_3');
    expect(s.physics).toEqual({});
  });

  it('tuning edits do not need a reload and become setTuning changes', () => {
    const tuning = targets()[0]!;
    const s = setEdit(emptyState(), tuning, 'hair', 1.5);
    expect(needsReload(s)).toBe(false);
    expect(tuningChanges(s, tuning).hair).toBe(1.5);
    expect(tuningChanges(s, tuning).breath).toBeUndefined();
  });

  it('writes edits into a copy of the model and adds viewer toggles', () => {
    const base = model();
    const ts = targets();
    let s = setEdit(emptyState(), ts[1]!, 'k.1', 60);
    s = setEdit(s, ts[3]!, 'max', 30);
    s = setEdit(s, ts[0]!, 'hair', 2);
    const m = buildModel(base, s, ts);
    const rig = m.rig as { chains: { k: number[] }[]; parts: Json[] };
    expect(rig.chains[0]!.k).toEqual([36, 60]);
    expect(rig.parts[1]!.max).toBe(30);
    expect((base.rig as { chains: { k: number[] }[] }).chains[0]!.k).toEqual([36, 16]);
    expect(m.requires).toEqual(['toggles']);
    expect(modelLayers(m).every((l) => l.toggle?.startsWith('lv_'))).toBe(true);
    s = setHidden(s, ['psd_1'], true);
    expect(visibilityPatch(base, s.hidden)).toEqual({
      lv_psd_0: true,
      lv_psd_1: false,
      lv_angry: true,
    });
  });
});

describe('settings files', () => {
  it('round-trips and drops unknown entries', () => {
    const ts = discoverPhysics(model());
    let s = setEdit(emptyState(), ts[3]!, 'hz', 3);
    s = setHidden(s, ['psd_0'], true);
    const text = JSON.stringify(exportSettings('a.psd', s));
    const back = importSettings(text, ts, ['psd_0', 'psd_1']);
    expect(back.state).toEqual(s);
    expect(back.psd).toBe('a.psd');
    const odd = JSON.stringify({
      format: 'anime-rig-layer-editor',
      version: 1,
      physics: { 'part:gone': { hz: 1 }, 'part:soft_mass': { nope: 1, damp: 0.5 } },
      hidden: ['zzz', 'psd_1'],
    });
    const r = importSettings(odd, ts, ['psd_0', 'psd_1']);
    expect(r.dropped).toBe(3);
    expect(r.state.hidden).toEqual(['psd_1']);
    expect(() => importSettings('{"a":1}', ts, [])).toThrow();
  });
});

describe('soft_mass layer name', () => {
  it('replaces edited numbers and keeps the rest', () => {
    const name = 'soft_mass max=14 hz=2.3 damp=0.2 top=640:720 pin=860,700,880,1000,20,90';
    expect(softMassLayerName(name, { max: 30, drive: 1.25 })).toBe(
      'soft_mass max=30 hz=2.3 damp=0.2 top=640:720 pin=860,700,880,1000,20,90 drive=1.25',
    );
    expect(softMassLayerName(undefined, { hz: 2 })).toBe('soft_mass hz=2');
  });
});

describe('swing markers', () => {
  it('point at the rig.chains entry their swing extra compiles to', () => {
    expect(swingTargetOf('swing cape_l attach=body hz=1.0:0.7 root=top')).toBe('chain:sw_cape_l');
    expect(swingTargetOf('swing back_hair_l_out')).toBe('chain:sw_back_hair_l_out');
    expect(swingTargetOf('soft_mass max=14')).toBeUndefined();
  });
  it('the editor lists a swung layer as a chain bound to that layer', () => {
    const model: Json = {
      layers: [{ id: 'psd_3', texture: 'textures/psd_3.png', bones: ['sw_cape_l'] }],
      rig: {
        chains: [
          {
            id: 'sw_cape_l',
            attach: 'body',
            k: [40, 18],
            damp: 0.3,
            points: [
              [0, 0],
              [0, 100],
            ],
          },
        ],
      },
    };
    const t = discoverPhysics(model, {}).find((x) => x.id === 'chain:sw_cape_l');
    expect(t?.layers).toEqual(['psd_3']);
    expect(t?.parent).toBe('body');
  });
});
