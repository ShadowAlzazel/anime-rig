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

  let canvas = $state<HTMLCanvasElement>();
  let player: Player | undefined;
  let supported = $state(true);
  let selected = $state(characters[0]?.name ?? '');
  let status = $state('starting...');
  let error = $state('');
  let validation = $state<ValidationReport>();
  let importReport = $state<ImportReport>();
  let expressions = $state<{ id: string; label: string; hotkey?: string }[]>([]);
  let extrasNote = $state('');
  let hasMass = $state(false);
  let massAmount = $state(1);
  let follow = $state<FollowMode>('page');
  let idle = $state(true);
  let tracker = $state<FaceTracking>();
  let lipSync = $state<LipSync>();
  let cameraNote = $state('');
  let micNote = $state('');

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
      hasMass = !!player.model?.parts?.some((p) => p.kind === 'mass');
      massAmount = 1;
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
    }
  }

  async function chooseFile(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file) await show(await prepareCharacter(file, file.name));
  }

  onMount(() => {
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

  /** Number keys show the expression with that hotkey; 0 or Escape goes back to neutral. */
  function onKey(event: KeyboardEvent) {
    if (
      !player ||
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLSelectElement
    )
      return;
    if (event.key === '0' || event.key === 'Escape') player.setExpression(null);
    const hit = expressions.find((e) => e.hotkey === event.key);
    if (hit) player.setExpression(hit.id);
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
</script>

<svelte:window onkeydown={onKey} />

<main>
  <h1>anime-rig <small>layered PSD to LivLiv Player</small></h1>

  <section class="stage">
    <canvas bind:this={canvas}></canvas>
    <p class="note">{status}</p>
    {#if error}<p class="note error">{error}</p>{/if}
  </section>

  <section class="panel">
    <fieldset>
      <legend>Character</legend>
      {#if characters.length > 0}
        <select
          bind:value={selected}
          onchange={() => chooseBundled(selected)}
          disabled={!supported}
        >
          {#each characters as c (c.name)}<option value={c.name}>{c.name}</option>{/each}
        </select>
      {/if}
      <label>
        Your own PSD:
        <input type="file" accept=".psd" onchange={chooseFile} disabled={!supported} />
      </label>
      <p class="note">
        Every PSD is checked by the layer validator in your browser before LivLiv sees it. Nothing
        is uploaded.
      </p>
    </fieldset>

    <fieldset>
      <legend>Mouse follow (no camera needed)</legend>
      {#each ['page', 'canvas', 'off'] as const as mode (mode)}
        <button aria-pressed={follow === mode} onclick={() => (follow = mode)}>{mode}</button>
      {/each}
      <button aria-pressed={idle} onclick={() => (idle = !idle)}>idle motion</button>
    </fieldset>

    <fieldset>
      <legend>Expressions and actions</legend>
      {#each expressions as e (e.id)}
        <button onclick={() => player?.setExpression(e.id)}>
          {e.label}{e.hotkey ? ' (' + e.hotkey + ')' : ''}
        </button>
      {/each}
      <button onclick={() => player?.setExpression(null)}>neutral (0)</button>
      {#if extrasNote}<p class="note">{extrasNote}</p>{/if}
      {#if hasMass}
        <label>
          soft mass {massAmount.toFixed(1)}
          <input type="range" min="0" max="2" step="0.1" bind:value={massAmount} />
        </label>
      {/if}
      <div>
        {#each ACTIONS as a (a)}<button onclick={() => player?.act(a)}>{a}</button>{/each}
      </div>
    </fieldset>

    <fieldset>
      <legend>Optional: camera and microphone</legend>
      <button aria-pressed={!!tracker} onclick={toggleCamera} disabled={!supported}>
        {tracker ? 'stop camera' : 'start camera'}
      </button>
      <button aria-pressed={!!lipSync} onclick={toggleMic} disabled={!supported}>
        {lipSync ? 'stop microphone' : 'start microphone'}
      </button>
      <div use:mountVideo={tracker?.video}></div>
      {#if cameraNote}<p class="note">{cameraNote}</p>{/if}
      {#if micNote}<p class="note">{micNote}</p>{/if}
      <p class="note">
        Face tracking runs in your browser but fetches MediaPipe from jsDelivr and its model from
        Google, and MediaPipe sends usage statistics to Google. Self-host them to avoid that (see
        README).
      </p>
    </fieldset>

    <fieldset>
      <legend>Validator report</legend>
      {#if validation}
        <p class="note">
          {summarizeReport(validation)}, {validation.canvas.width}x{validation.canvas.height}px
        </p>
        {#if validation.issues.length > 0}
          <ul class="issues">
            {#each validation.issues as issue, i (i)}
              <li class={issue.severity}>
                [{issue.check}] {issue.message}{issue.layer ? ' (' + issue.layer + ')' : ''}
              </li>
            {/each}
          </ul>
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
    </fieldset>
  </section>
</main>
