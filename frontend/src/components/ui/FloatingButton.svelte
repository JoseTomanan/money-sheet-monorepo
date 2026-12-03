<!-- App-specific floating control with a shared circular surface. -->
<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';

  let { class: className = '', children, ...buttonProps }: HTMLButtonAttributes = $props();
</script>

<button
  type="button"
  class="flex size-11 shrink-0 items-center justify-center rounded-full border border-dock-edge bg-dock/95 text-foreground shadow-[var(--shadow-dock,var(--shadow-tabbar))] backdrop-blur-[6px] cursor-pointer select-none active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-40 disabled:cursor-not-allowed [@media(prefers-reduced-transparency:reduce)]:bg-dock [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none contrast-more:max-lg:bg-dock contrast-more:max-lg:border-foreground/40 contrast-more:max-lg:backdrop-filter-none {className}"
  {...buttonProps}
>
  {@render children?.()}
</button>
