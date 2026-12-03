<script lang="ts">
  import { keyboardPreferences } from '$lib/keyboardPreferences.svelte';
  let error = $state('');
  const descriptionId = $props.id();
</script>

<label class="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-[var(--radius-md)] bg-[var(--keyboard-card,var(--card))] px-[18px] py-3 text-sm font-sans text-foreground shadow-[var(--shadow-card)] cursor-pointer focus-within:outline-2 focus-within:outline-accent">
  <span>Enable character shortcuts</span>
  <input type="checkbox" role="switch" aria-describedby={descriptionId} checked={keyboardPreferences.enabled} onchange={(event) => {
    try { keyboardPreferences.setEnabled(event.currentTarget.checked); error = ''; }
    catch { event.currentTarget.checked = keyboardPreferences.enabled; error = 'Could not save this preference on this device. Try again.'; }
  }} class="peer sr-only" />
  <span aria-hidden="true" class="relative h-7 w-12 shrink-0 rounded-full bg-muted-foreground/40 peer-checked:bg-[var(--keyboard-on,var(--accent-fill))] after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow-sm peer-checked:after:translate-x-5"></span>
</label>
<p id={descriptionId} class="mt-2 px-1 text-xs font-sans text-muted-foreground leading-relaxed">Shift+N, ?, and G sequences. Saved for this browser/device. Tab, arrows, and Ctrl/Cmd shortcuts remain available.</p>
{#if error}<p role="alert" class="mt-2 text-sm text-destructive">{error}</p>{/if}
