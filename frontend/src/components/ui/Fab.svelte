<!-- App-specific floating action button; no direct shadcn equivalent. -->
<script lang="ts">
  interface Props {
    disabled: boolean;
    onclick: (event: MouseEvent) => void;
    onpointerdown: (event: PointerEvent) => void;
    onpointermove: (event: PointerEvent) => void;
    onpointerup: (event: PointerEvent) => void;
    onpointercancel: (event: PointerEvent) => void;
  }

  let { disabled, onclick, onpointerdown, onpointermove, onpointerup, onpointercancel }: Props = $props();
</script>

<button
  data-add-fab
  class="fab fixed bottom-[calc(var(--dock-footprint)+env(safe-area-inset-bottom,0px))] right-[var(--mobile-control-edge)] z-[80] flex size-[56px] items-center justify-center rounded-full border border-border bg-dock/95 text-foreground shadow-[var(--shadow-tabbar)] backdrop-blur-[6px] cursor-pointer select-none touch-pan-x touch-pinch-zoom active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-40 disabled:cursor-not-allowed lg:disabled:hidden lg:size-11 lg:bottom-20 lg:right-[calc(max(0px,(100vw-var(--app-max-width))/2)+20px)] lg:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] lg:bg-[var(--fab-fill)] lg:text-accent-foreground lg:shadow-[var(--shadow-fab)] lg:touch-manipulation lg:focus-visible:outline-accent motion-safe:lg:transition-transform motion-safe:lg:duration-150 motion-safe:lg:hover:-translate-y-px motion-safe:lg:active:scale-[0.94] motion-safe:lg:active:opacity-100 motion-reduce:lg:transition-opacity motion-reduce:lg:duration-[80ms] motion-reduce:lg:ease-[var(--ease-out)] [@media(prefers-reduced-transparency:reduce)]:bg-dock [@media(prefers-reduced-transparency:reduce)]:lg:bg-accent-fill [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none contrast-more:max-lg:bg-dock contrast-more:max-lg:border-foreground/40 contrast-more:max-lg:backdrop-filter-none"
  {disabled}
  {onclick}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {onpointercancel}
  onlostpointercapture={onpointercancel}
  aria-label="Add entry"
>
  <svg class="size-6 lg:size-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true">
    <line x1="12" y1="5" x2="12" y2="19"/>
    <line x1="5"  y1="12" x2="19" y2="12"/>
  </svg>
</button>
