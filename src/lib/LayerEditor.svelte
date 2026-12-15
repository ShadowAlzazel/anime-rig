<script lang="ts">
  import {
    allNodes,
    currentValue,
    resetTarget,
    setEdit,
    setHidden,
    swingTargetOf,
  } from './demo/layer-editor-model';
  import type { EditorState, PhysicsTarget, PsdNode, PsdTree } from './demo/layer-editor-model';

  interface Props {
    tree: PsdTree | undefined;
    /** PSD node key -> LivLiv layer ids */
    mapping: Record<string, string[]>;
    targets: PhysicsTarget[];
    editor: EditorState;
    selected: string | null;
    /** LivLiv layer id -> PSD layer name, for showing what a chain bends */
    layerNames: Record<string, string>;
    softMassName: string;
    fileName: string;
    note: string;
    onchange: (s: EditorState) => void;
    onselect: (key: string | null) => void;
    onhover: (key: string | null) => void;
    onresetall: () => void;
    onexport: () => void;
    onimport: (file: File) => void;
  }
  const {
    tree,
    mapping,
    targets,
    editor,
    selected,
    layerNames,
    softMassName,
    fileName,
    note,
    onchange,
    onselect,
    onhover,
    onresetall,
    onexport,
    onimport,
  }: Props = $props();

  let physicsPick = $state<string>('');
  let copied = $state(false);

  const nodes = $derived(tree ? allNodes(tree.nodes) : []);
  const selectedNode = $derived(nodes.find((n) => n.key === selected));

  /** Physics targets tied to the selected layer: chains that bend it, hair springs of its group, the mass for soft_mass. */
  const tied = $derived.by(() => {
    const n = selectedNode;
    if (!n) return [];
    const ids = new Set(mapping[n.key] ?? []);
    return targets.filter(
      (t) =>
        t.kind !== 'tuning' &&
        (t.layers.some((l) => ids.has(l)) ||
          (n.extra === 'mass' && t.id === 'part:soft_mass') ||
          (n.extra === 'swing' && t.id === swingTargetOf(n.name))),
    );
  });
  const shown = $derived.by(() => {
    const picked = targets.find((t) => t.id === physicsPick);
    if (picked) return [picked];
    return tied.length ? tied : targets.filter((t) => t.kind === 'tuning');
  });

  const idsOf = (n: PsdNode): string[] =>
    n.group ? n.children.flatMap(idsOf) : (mapping[n.key] ?? []);
  const isHidden = (n: PsdNode) => {
    const ids = idsOf(n);
    return ids.length > 0 && ids.every((id) => editor.hidden.includes(id));
  };
  const canToggle = (n: PsdNode) => n.extra !== 'mass' && idsOf(n).length > 0;

  function toggle(n: PsdNode) {
    onchange(setHidden(editor, idsOf(n), !isHidden(n)));
  }
  function pick(key: string) {
    physicsPick = '';
    onselect(selected === key ? null : key);
  }
  const fill = (v: number, min: number, max: number) => ((v - min) / (max - min)) * 100;
  const fmt = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
  const edited = $derived(Object.keys(editor.physics).length + (editor.hidden.length ? 1 : 0));

  async function copyName() {
    try {
      await navigator.clipboard.writeText(softMassName);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch {
      copied = false;
    }
  }
  function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    if (f) onimport(f);
    input.value = '';
  }
</script>

{#snippet rows(list: PsdNode[], depth: number)}
  <ul
    class="ltree"
    role={depth === 0 ? 'tree' : 'group'}
    aria-label={depth === 0 ? 'PSD layers' : undefined}
  >
    {#each list as n (n.key)}
      <li
        role="treeitem"
        aria-selected={selected === n.key}
        aria-expanded={n.group ? true : undefined}
      >
        <div
          class="lrow"
          class:extra={!!n.extra}
          class:sel={selected === n.key}
          class:off={isHidden(n)}
          style="--depth: {depth}"
        >
          {#if canToggle(n)}
            <button
              class="eye"
              type="button"
              aria-pressed={!isHidden(n)}
              aria-label={(isHidden(n) ? 'Show ' : 'Hide ') + n.name}
              title={isHidden(n) ? 'Show' : 'Hide'}
              onclick={() => toggle(n)}
            >
              {isHidden(n) ? '◌' : '◉'}
            </button>
          {:else}
            <span class="eye none" aria-hidden="true">
              {n.extra === 'mass' || n.extra === 'swing' ? '◦' : ''}
            </span>
          {/if}
          <button
            class="lpick"
            type="button"
            aria-pressed={selected === n.key}
            onclick={() => pick(n.key)}
            onpointerenter={() => onhover(n.key)}
            onpointerleave={() => onhover(null)}
            onfocus={() => onhover(n.key)}
            onblur={() => onhover(null)}
          >
            {#if n.group}
              <span class="thumb folder" aria-hidden="true">▸</span>
            {:else if n.thumb}
              <img class="thumb" src={n.thumb} alt="" />
            {:else}
              <span class="thumb" aria-hidden="true"></span>
            {/if}
            <span class="lname" title={n.name}>{n.name}</span>
            {#if n.extra}
              <span class="tag extra-tag">
                hidden extra · {n.extra === 'mass'
                  ? 'soft mass'
                  : n.extra === 'expr'
                    ? 'expression'
                    : n.extra === 'swing'
                      ? 'swing'
                      : 'invalid'}
              </span>
            {:else if !n.group}
              <span class="tag">{n.role}</span>
              {#if (mapping[n.key] ?? []).length === 0}<span class="tag muted">not drawn</span>{/if}
            {/if}
          </button>
        </div>
        {#if n.group && n.children.length}{@render rows(n.children, depth + 1)}{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<div class="glass card layers-card">
  <h2>
    Layers
    {#if tree}<span class="right">{nodes.filter((n) => !n.group).length} layers</span>{/if}
  </h2>
  {#if tree}
    {@render rows(tree.nodes, 0)}
    <p class="note">
      Hover or pick a layer to outline it on the stage. The eye switches it off in the player only;
      the PSD is never changed. Hidden extras (expression patches, the soft mass marker) are
      read-only information.
    </p>
  {:else}
    <p class="note">nothing loaded yet</p>
  {/if}
</div>

<div class="glass card physics-card">
  <h2>
    Physics editor
    {#if edited}<span class="right">edited</span>{/if}
  </h2>
  {#if targets.length}
    <label class="pick-row">
      <span class="note" style="margin:0">Edit:</span>
      <select bind:value={physicsPick} aria-label="Physics part to edit">
        <option value="">
          {selectedNode ? 'follow the selected layer' : 'motion feel (whole character)'}
        </option>
        {#each targets as t (t.id)}<option value={t.id}>{t.label}</option>{/each}
      </select>
    </label>
    {#if selectedNode && !physicsPick && tied.length === 0}
      <p class="note">
        "{selectedNode.name}" has no physics of its own in this model, so the whole-character motion
        feel is shown.
      </p>
    {/if}

    {#each shown as t (t.id)}
      <section class="ptarget" aria-label={t.label}>
        <div class="phead">
          <strong>{t.label}</strong>
          {#if t.parent}<span class="tag">attached to {t.parent}</span>{/if}
          <button
            class="chip-btn small"
            type="button"
            onclick={() => onchange(resetTarget(editor, t.id))}
          >
            reset
          </button>
        </div>
        {#if t.layers.length}
          <p class="note bends">
            bends: {t.layers.map((l) => layerNames[l] ?? l).join(', ')}
          </p>
        {/if}
        {#each t.params as p (p.key)}
          {@const v = currentValue(editor, t, p.key)}
          <label class="slider compact">
            <span class="head">
              <span title={p.hint ?? ''}>{p.label}</span><output>{fmt(v)}</output>
            </span>
            <input
              type="range"
              min={p.min}
              max={p.max}
              step={p.step}
              value={v}
              style="--fill: {fill(v, p.min, p.max)}%"
              aria-label={t.label + ': ' + p.label}
              data-target={t.id}
              data-param={p.key}
              oninput={(e) =>
                onchange(
                  setEdit(editor, t, p.key, Number((e.currentTarget as HTMLInputElement).value)),
                )}
            />
          </label>
        {/each}
        {#if t.id === 'part:soft_mass' && softMassName}
          <div class="paste">
            <span class="note" style="margin:0">Layer name to paste back into the PSD:</span>
            <code data-soft-mass-name>{softMassName}</code>
            <button class="chip-btn small" type="button" onclick={copyName}>
              {copied ? 'copied' : 'copy'}
            </button>
          </div>
        {/if}
      </section>
    {/each}

    <div class="row actions">
      <button class="chip-btn" type="button" onclick={onresetall}>reset everything</button>
      <button class="chip-btn" type="button" onclick={onexport}>export JSON</button>
      <label class="chip-btn file-btn">
        import JSON
        <input
          type="file"
          accept="application/json,.json"
          onchange={importFile}
          aria-label="Import physics settings JSON"
        />
      </label>
    </div>
    <p class="note">
      Changes apply live and are remembered in this browser for {fileName || 'this PSD'}. Nothing is
      written to the PSD; export the JSON to keep or share a tuning.
    </p>
    {#if note}<p class="note" role="status">{note}</p>{/if}
  {:else}
    <p class="note">nothing loaded yet</p>
  {/if}
</div>

<style>
  .ltree {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .layers-card .ltree[role='tree'] {
    max-height: 420px;
    overflow: auto;
    padding-right: 4px;
  }
  .lrow {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 6px 2px calc(6px + var(--depth) * 16px);
    border-radius: 12px;
    transition: background var(--motion);
  }
  .lrow:hover,
  .lrow:focus-within {
    background: var(--chip);
  }
  .lrow.sel {
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--accent-1) 45%, transparent),
      color-mix(in srgb, var(--accent-2) 45%, transparent)
    );
  }
  .lrow.extra .lname {
    font-style: italic;
    color: var(--soft);
  }
  .lrow.off .lname,
  .lrow.off .thumb {
    opacity: 0.45;
  }
  .eye {
    flex: none;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
    font-size: 15px;
    line-height: 1;
    color: var(--ink);
  }
  .eye:hover {
    background: var(--glass-strong);
  }
  .eye.none {
    display: inline-block;
    text-align: center;
    color: var(--soft);
  }
  .lpick {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 3px 4px;
    border: none;
    background: transparent;
    cursor: pointer;
    text-align: left;
    font-size: 13.5px;
  }
  .thumb {
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    object-fit: contain;
    background: var(--chip);
    border: 1px solid var(--edge);
  }
  .thumb.folder {
    display: grid;
    place-items: center;
    background: transparent;
    border-color: transparent;
    color: var(--soft);
  }
  .lname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tag {
    flex: none;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: var(--chip);
    border: 1px solid var(--edge);
    color: var(--soft);
    white-space: nowrap;
  }
  .extra-tag {
    border-style: dashed;
  }
  .tag.muted {
    opacity: 0.7;
  }
  .pick-row {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .pick-row select {
    flex: 1;
    min-width: 0;
  }
  .ptarget {
    padding: 10px 12px 12px;
    margin-top: 10px;
    border-radius: var(--radius-inner);
    background: var(--chip);
    border: 1px solid var(--edge);
  }
  .phead {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 14px;
  }
  .phead .chip-btn {
    margin-left: auto;
  }
  .chip-btn.small {
    padding: 3px 10px;
    font-size: 12px;
  }
  .bends {
    margin: 4px 0 0;
  }
  .slider.compact {
    margin-top: 8px;
  }
  .paste {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
  }
  .paste code {
    flex: 1 1 100%;
    font-size: 12px;
    padding: 6px 8px;
    border-radius: 10px;
    background: var(--glass-strong);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .actions {
    margin-top: 14px;
  }
  .file-btn {
    cursor: pointer;
    position: relative;
  }
  .file-btn input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .file-btn:focus-within {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }
</style>
