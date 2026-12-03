<!-- App navigation; shadcn has no native tab-bar primitive. -->
<script lang="ts">
  export type TabId = 'home' | 'entries' | 'summary';

  interface Props {
    active: TabId;
    onchange: (tab: TabId) => void;
    height?: number;
  }

  let { active, onchange, height = $bindable(64) }: Props = $props();

  const tabs: { id: TabId; label: string }[] = [
    { id: 'home',    label: 'Home' },
    { id: 'entries', label: 'Entries' },
    { id: 'summary', label: 'Summary' },
  ];
</script>

<div class="tab-bar-outer fixed bottom-[calc(16px+env(safe-area-inset-bottom,0px))] lg:bottom-0 left-0 right-0 z-[90] pointer-events-none flex justify-center pl-[calc(16px+env(safe-area-inset-left,0px))] pr-[calc(16px+env(safe-area-inset-right,0px))] lg:px-0">
  <nav aria-label="Main navigation" bind:offsetHeight={height} class="tab-bar-pill flex items-center gap-1 w-full max-w-[420px] min-h-[64px] p-[5px] rounded-full border border-dock-edge bg-dock/95 backdrop-blur-[20px] shadow-[var(--shadow-dock,var(--shadow-tabbar))] pointer-events-auto lg:max-w-[var(--app-max-width)] lg:h-[52px] lg:min-h-0 lg:p-0 lg:px-6 lg:pb-[env(safe-area-inset-bottom,0px)] lg:rounded-none lg:border-0 lg:bg-dock/90 [@media(prefers-reduced-transparency:reduce)]:bg-dock [@media(prefers-reduced-transparency:reduce)]:backdrop-filter-none contrast-more:bg-dock contrast-more:border-foreground/40 contrast-more:backdrop-filter-none">
    {#each tabs as tab}
      <button
        data-app-navigation={tab.id}
        class="tab-btn group/tab flex-1 min-w-0 min-h-[52px] lg:min-h-11 flex flex-col items-center justify-center gap-[2px] py-[6px] lg:py-0 rounded-full border-0 cursor-pointer touch-manipulation font-sans text-muted-foreground aria-[current=page]:text-foreground max-lg:aria-[current=page]:bg-dock-selected max-lg:active:inset-ring-2 max-lg:active:inset-ring-foreground/25 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
        onclick={() => onchange(tab.id)}
        aria-current={active === tab.id ? 'page' : undefined}
      >
        <span
          class="tab-icon lg:rounded-full lg:px-[14px] lg:py-1 lg:group-aria-[current=page]/tab:bg-dock-selected lg:group-active/tab:inset-ring-2 lg:group-active/tab:inset-ring-foreground/25"
          aria-hidden="true"
        >
          {#if tab.id === 'home'}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 9.5L12 3l9 6.5V21a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1V9.5z"/>
            </svg>
          {:else if tab.id === 'entries'}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="4" y1="7" x2="20" y2="7"/>
              <line x1="4" y1="12" x2="20" y2="12"/>
              <line x1="4" y1="17" x2="14" y2="17"/>
            </svg>
          {:else}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="6"  y1="20" x2="6"  y2="13"/>
              <line x1="12" y1="20" x2="12" y2="4"/>
              <line x1="18" y1="20" x2="18" y2="9"/>
            </svg>
          {/if}
        </span>
        <span class="tab-label font-display text-[clamp(12px,0.75rem,18px)] lg:text-[10px] tracking-[0.2px] mt-[2px] leading-tight text-center [overflow-wrap:anywhere]" class:font-bold={active === tab.id} class:font-medium={active !== tab.id}>{tab.label}</span>
      </button>
    {/each}
  </nav>
</div>
