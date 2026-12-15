<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Player } from '@livliv-dev/player';
  import { importModel, loadAny } from '@livliv-dev/player/import';
  import type { ImportReport } from '@livliv-dev/player/import';
  import type { FaceTracking } from '@livliv-dev/player/tracking';
  import type { LipSync } from '@livliv-dev/player/voice';
  import {
    characterNameFromPath,
    fetchCharacter,
    prepareCharacter,
    summarizeReport,
  } from './lib/demo/load-character';
  import type { PreparedCharacter } from './lib/demo/load-character';
  import { applyExtras, encodePngInBrowser, readExtraLayers } from './lib/demo/extras-model';
  import { activeExpression, expressionForKey, firstPsd, initialTheme } from './lib/demo/ui-model';
  import type { Theme } from './lib/demo/ui-model';
  import type { ValidationReport } from './lib/psd/types';

  // Every PSD under assets/characters/<name>/ shows up here, built into the bundle as a URL.
  const bundled = import.meta.glob('../assets/characters/*/*.psd', {
    query: '?url',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  const characters = Object.entries(bundled).map(([path, url]) => ({
    name: characterNameFromPath(path),
    url,
  }));

  type FollowMode = 'page' | 'canvas' | 'off';
  const ACTIONS = ['nod', 'shake', 'tilt', 'hop', 'shy'] as const;
  const THEME_KEY = 'anime-rig-theme';

  let canvas = $state<HTMLCanvasElement>();
  let player: Player | undefined;
  let supported = $state(true);
  let selected = $state(characters[0]?.name ?? '');
  let status = $state('starting...');
  let error = $state('');
  let loaded = $state(false);
  let loadedName = $state('');
  let validation = $state<ValidationReport>();
  let importReport = $state<ImportReport>();
  let expressions = $state<{ id: string; label: string; hotkey?: string }[]>([]);
  let active = $state<string | null>(null);
  let extrasNote = $state('');
  let hasMass = $state(false);
  let massAmount = $state(1);
  let follow = $state<FollowMode>('page');
  let idle = $state(true);
  let tracker = $state<FaceTracking>();
  let lipSync = $state<LipSync>();
  let cameraNote = $state('');
  let micNote = $state('');
  let dragging = $state(false);
  let theme = $state<Theme>('light');

  const busy = $derived(status.startsWith('loading') || status === 'starting...');
  const statusDot = $derived(
    error || status.includes('fail') || status.startsWith('not loaded')
      ? 'down'
      : busy
        ? 'busy'
        : loaded
          ? 'up'
          : '',
  );

  async function show(prepared: PreparedCharacter) {
    if (!player) return;
    error = '';
    validation = prepared.report;
    importReport = undefined;
    if (!prepared.report.ok) {
      status = 'not loaded: ' + summarizeReport(prepared.report);
      return;
    }
    status = 'loading ' + prepared.name + '...';
    try {
      // Hidden expr_* / soft_mass layers become native LivLiv expressions and a soft mass (extras-model.ts).
      const extras = readExtraLayers(new Uint8Array(await prepared.file.arrayBuffer()));
      if (extras.length > 0) {
        const imported = await importModel(prepared.file, { name: prepared.name });
        const { files, summary } = await applyExtras(imported, extras, encodePngInBrowser);
        await player.load(files);
        importReport = imported.report;
        extrasNote = 'extras: ' + summary.join(', ');
      } else {
        importReport = (await loadAny(player, prepared.file, { name: prepared.name })).report;
        extrasNote = '';
      }
      expressions = player.expressions.map((e) => ({ id: e.id, label: e.label, hotkey: e.hotkey }));
      active = null;
      hasMass = !!player.model?.parts?.some((p) => p.kind === 'mass');
      massAmount = 1;
      loaded = true;
      loadedName = prepared.name;
      status = prepared.name + ': ' + summarizeReport(prepared.report);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      status = 'load failed';
    }
  }

  async function chooseBundled(name: string) {
    const entry = characters.find((c) => c.name === name);
    if (!entry) return;
    try {
      await show(await fetchCharacter(entry.url, entry.name));
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      if (status === 'starting...') status = 'could not load ' + name;
    }
  }

  async function chooseFile(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file) await show(await prepareCharacter(file, file.name));
  }

  async function loadDropped(files: FileList | null) {
    const file = firstPsd(files);
    if (!file) {
      error = 'drop a .psd file';
      return;
    }
    await show(await prepareCharacter(file, file.name));
  }

  function onDragOver(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    dragging = true;
  }
  function onDragLeave(event: DragEvent) {
    if (event.relatedTarget === null) dragging = false;
  }
  function onDrop(event: DragEvent) {
    event.preventDefault();
    dragging = false;
    if (supported) void loadDropped(event.dataTransfer?.files ?? null);
  }

  function applyTheme(t: Theme) {
    theme = t;
    document.documentElement.dataset.theme = t;
  }
  function toggleTheme() {
    const t = theme === 'dark' ? 'light' : 'dark';
    applyTheme(t);
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      // storage blocked: the pick just isn't remembered
    }
  }

  onMount(() => {
    let saved: string | null;
    try {
      saved = localStorage.getItem(THEME_KEY);
    } catch {
      saved = null;
    }
    applyTheme(initialTheme(saved, matchMedia('(prefers-color-scheme: dark)').matches));

    if (!canvas) return;
    supported = Player.isSupported();
    if (!supported) {
      status = 'WebGL2 is not available in this browser';
      return;
    }
    player = new Player(canvas, { followPointer: 'page' });
    // Dev-only handle for browser smoke tests (Playwright): drive params, blink and the mouth from outside.
    if (import.meta.env.DEV)
      (window as { __animeRig?: { player: Player } }).__animeRig = { player };
    void chooseBundled(selected);

    // Keep the highlighted expression in step with what the player shows (keys, buttons, anything else).
    let frame = 0;
    const sync = () => {
      if (player && loaded) {
        try {
          active = activeExpression(player.getPose().expr);
        } catch {
          // no pose yet
        }
      }
      frame = requestAnimationFrame(sync);
    };
    frame = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(frame);
  });

  onDestroy(() => {
    tracker?.stop();
    lipSync?.stop();
    player?.dispose();
  });

  $effect(() => {
    if (player) player.followPointer = follow === 'off' ? false : follow;
  });
  $effect(() => {
    if (player) player.idle = idle;
  });
  $effect(() => {
    if (player && hasMass) player.setTuning({ ...player.tuning, partsMass: massAmount });
  });

  function showExpression(id: string | null) {
    if (!player) return;
    player.setExpression(id);
    active = id;
  }

  /** Number keys show the expression with that hotkey; 0 or Escape goes back to neutral. */
  function onKey(event: KeyboardEvent) {
    if (
      !player ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement
    )
      return;
    const next = expressionForKey(event.key, expressions);
    if (next !== undefined) showExpression(next);
  }

  /** Svelte action: shows the tracker's camera <video> inside a div, and removes it again when it goes away. */
  function mountVideo(node: HTMLElement, video: HTMLVideoElement | null | undefined) {
    const place = (v: HTMLVideoElement | null | undefined) => {
      node.replaceChildren();
      if (v) {
        v.className = 'preview';
        node.append(v);
      }
    };
    place(video);
    return { update: place, destroy: () => node.replaceChildren() };
  }

  async function toggleCamera() {
    if (!player) return;
    if (tracker) {
      tracker.stop();
      tracker = undefined;
      cameraNote = '';
      return;
    }
    const { startFaceTracking } = await import('@livliv-dev/player/tracking');
    cameraNote = 'starting (first run downloads about 8 MB)...';
    try {
      tracker = await startFaceTracking(player, { remember: 'anime-rig' });
      cameraNote = 'camera on';
    } catch (e) {
      const name = e instanceof Error ? e.name : '';
      cameraNote =
        (name === 'NotAllowedError'
          ? 'camera not allowed'
          : name === 'NotFoundError'
            ? 'no camera found'
            : 'camera failed') + '; playing a demo motion instead';
      tracker = await startFaceTracking(player, { trace: 'synth' });
    }
  }

  async function toggleMic() {
    if (!player) return;
    if (lipSync) {
      lipSync.stop();
      lipSync = undefined;
      micNote = '';
      return;
    }
    const { startLipSync } = await import('@livliv-dev/player/voice');
    try {
      lipSync = await startLipSync(player);
      micNote = 'microphone on: the mouth follows your voice';
    } catch (e) {
      micNote =
        e instanceof Error && e.name === 'NotAllowedError'
          ? 'microphone not allowed'
          : 'microphone failed';
    }
  }

  const byHotkey = (a: { hotkey?: string }, b: { hotkey?: string }) =>
    (a.hotkey ?? 'z').localeCompare(b.hotkey ?? 'z');
</script>

<svelte:window
  onkeydown={onKey}
  ondragover={onDragOver}
  ondragleave={onDragLeave}
  ondrop={onDrop}
/>

<div class="app">
  <header class="glass topbar">
    <div class="brand-mark" aria-hidden="true">🎀</div>
    <div class="brand">
      <h1>anime-rig</h1>
      <div class="sub">layered PSD playground · LivLiv Player</div>
    </div>
    <div class="spacer"></div>
    <span class="pill">
      <span class="dot {statusDot}"></span>{loaded ? loadedName : 'no character'}
    </span>
    <button
      class="glass icon-btn"
      type="button"
      onclick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
    >
      {theme === 'dark' ? '☀️' : '🌙'}
    </button>
  </header>

  <div class="layout">
    <section class="stage-col" aria-label="Character stage">
      <div class="glass stage" class:dragging>
        <div class="stage-inner">
          <canvas bind:this={canvas}></canvas>
        </div>
        {#if !loaded && !busy}
          <div class="empty">
            <div class="glass empty-card">
              <div class="big" aria-hidden="true">🧸</div>
              <h2>Drop a character here</h2>
              <p class="note">Drag a layered .psd onto the page, or pick one on the right.</p>
            </div>
          </div>
        {/if}
        {#if dragging}
          <div class="drop-hint">Drop the .psd to load it ✨</div>
        {/if}
      </div>
      <div class="glass status-bar" role="status">
        <span class="dot {statusDot}"></span>
        <span class="text">{status}</span>
        {#if expressions.length > 0}
          <span class="keys">keys <kbd>1</kbd>–<kbd>9</kbd> faces · <kbd>0</kbd> neutral</span>
        {/if}
      </div>
      {#if error}<p class="note error" role="alert">{error}</p>{/if}
    </section>

    <section class="panel" aria-label="Controls">
      <div class="glass card">
        <h2>Character</h2>
        <div class="row">
          {#if characters.length > 0}
            <label>
              <span class="note" style="margin:0 6px 0 0">Bundled:</span>
              <select
                bind:value={selected}
                onchange={() => chooseBundled(selected)}
                disabled={!supported}
              >
                {#each characters as c (c.name)}<option value={c.name}>{c.name}</option>{/each}
              </select>
            </label>
          {/if}
        </div>
        <label class="dropzone" class:dragging>
          <input
            type="file"
            accept=".psd"
            onchange={chooseFile}
            disabled={!supported}
            aria-label="Your own PSD"
          />
          <span class="big" aria-hidden="true">📂</span>
          <span class="main">Choose your own PSD</span>
          <span class="sub">or drop it anywhere on the page</span>
        </label>
        <p class="note">
          Every PSD is checked by the layer validator in your browser before LivLiv sees it. Nothing
          is uploaded.
        </p>
      </div>

      <div class="glass card">
        <h2>
          Expressions
          {#if active}<span class="right">
              showing {expressions.find((e) => e.id === active)?.label ?? active}
            </span>{:else}<span class="right">neutral</span>{/if}
        </h2>
        <div class="expr-grid">
          <button
            class="expr"
            type="button"
            aria-pressed={active === null}
            onclick={() => showExpression(null)}
            disabled={!loaded}
          >
            <span class="name">neutral</span>
            <kbd>0</kbd>
          </button>
          {#each [...expressions].sort(byHotkey) as e (e.id)}
            <button
              class="expr"
              type="button"
              aria-pressed={active === e.id}
              onclick={() => showExpression(e.id)}
            >
              <span class="name">{e.label}</span>
              {#if e.hotkey}<kbd>{e.hotkey}</kbd>{/if}
            </button>
          {/each}
        </div>
        {#if extrasNote}<p class="note">{extrasNote}</p>{/if}
        {#if hasMass}
          <label class="slider">
            <span class="head">
              <span>Soft mass bounce</span><output>{massAmount.toFixed(1)}</output>
            </span>
            <input
              type="range"
              min="0"
              max="2"
              step="0.1"
              bind:value={massAmount}
              style="--fill: {(massAmount / 2) * 100}%"
              aria-label="Soft mass bounce"
            />
          </label>
        {/if}
      </div>

      <div class="glass card">
        <h2>Actions</h2>
        <div class="row">
          {#each ACTIONS as a (a)}
            <button
              class="chip-btn"
              type="button"
              onclick={() => player?.act(a)}
              disabled={!loaded}
            >
              {a}
            </button>
          {/each}
        </div>
      </div>

      <div class="glass card">
        <h2>Motion</h2>
        <div class="row">
          <div class="segmented" role="group" aria-label="Mouse follow (no camera needed)">
            {#each ['page', 'canvas', 'off'] as const as mode (mode)}
              <button type="button" aria-pressed={follow === mode} onclick={() => (follow = mode)}>
                {mode}
              </button>
            {/each}
          </div>
          <button class="chip-btn" type="button" aria-pressed={idle} onclick={() => (idle = !idle)}>
            idle motion
          </button>
        </div>
        <p class="note">Mouse follow works with no camera or microphone.</p>
      </div>

      <div class="glass card">
        <h2>Camera and microphone <span class="right">optional</span></h2>
        <div class="row">
          <button
            class="chip-btn"
            type="button"
            aria-pressed={!!tracker}
            onclick={toggleCamera}
            disabled={!supported}
          >
            {tracker ? 'stop camera' : 'start camera'}
          </button>
          <button
            class="chip-btn"
            type="button"
            aria-pressed={!!lipSync}
            onclick={toggleMic}
            disabled={!supported}
          >
            {lipSync ? 'stop microphone' : 'start microphone'}
          </button>
        </div>
        <div use:mountVideo={tracker?.video}></div>
        {#if cameraNote}<p class="note">{cameraNote}</p>{/if}
        {#if micNote}<p class="note">{micNote}</p>{/if}
        <p class="note">
          Face tracking runs in your browser but fetches MediaPipe from jsDelivr and its model from
          Google, and MediaPipe sends usage statistics to Google. Self-host them to avoid that (see
          README).
        </p>
      </div>

      <div class="glass card">
        <h2>Validator report</h2>
        {#if validation}
          <div class="report-head">
            <span class="badge">
              <span class="dot {validation.ok ? (validation.warnings ? 'busy' : 'up') : 'down'}"
              ></span>
              {summarizeReport(validation)}
            </span>
            <span class="badge">{validation.canvas.width}×{validation.canvas.height}px</span>
            <span class="badge">{validation.layerCount} layers</span>
          </div>
          {#if validation.issues.length > 0}
            <ul class="issues">
              {#each validation.issues as issue, i (i)}
                <li class={issue.severity}>
                  <code>[{issue.check}]</code>
                  {issue.message}{issue.layer ? ' (' + issue.layer + ')' : ''}
                </li>
              {/each}
            </ul>
          {:else}
            <p class="note">No issues: every check passed. ✨</p>
          {/if}
        {:else}
          <p class="note">nothing loaded yet</p>
        {/if}
        {#if importReport}
          <p class="note">
            LivLiv import score {importReport.score}/100, {importReport.outputLayers} layers
            {#if importReport.fixesApplied.length > 0}
              , it also: {importReport.fixesApplied.join('; ')}
            {/if}
          </p>
        {/if}
      </div>
    </section>
  </div>

  <footer class="foot">made with care · PSDs stay in your browser</footer>
</div>
