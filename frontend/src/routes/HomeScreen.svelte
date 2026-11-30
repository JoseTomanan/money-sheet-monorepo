<script lang="ts">
  import { store } from '../lib/store.svelte';
  import { CATEGORIES, CATEGORY_ORDER } from '../lib/theme';
  import { darkMode } from '../lib/darkMode.svelte';
  import { fmtDate, dayOfWeek } from '../lib/format';
  import { groupEntriesByDate, recentForDisplay, splitRunPositions } from '../lib/groupEntries';
  import { latestEntryDate } from '../lib/aggregations';
  import SectionHeader from '../components/ui/SectionHeader.svelte';
  import BalanceStatus from '../components/ui/BalanceStatus.svelte';
  import PageHeader from '../components/ui/PageHeader.svelte';
  import EntryRow from '../components/entry/EntryRow.svelte';
  import Money from '../components/ui/Money.svelte';

  interface Props {
    onnavigate: (tab: 'entries' | 'summary') => void;
    onsettings?: () => void;
  }

  let { onnavigate, onsettings = () => {} }: Props = $props();

  const now = new Date();
  const monthLabel = now.toLocaleString('en-PH', { month: 'long', year: 'numeric' });

  const latestDate = $derived(latestEntryDate(store.entries));

  const todayEntries = $derived(recentForDisplay(store.entries, 2));
  const todaySplitPos = $derived(groupEntriesByDate(todayEntries).flatMap(splitRunPositions));

  const latestLabel = $derived(
    latestDate
      ? `${dayOfWeek(latestDate)}, ${fmtDate(latestDate)}`
      : 'Today'
  );

  const greeting = $derived(
    store.config.nickname ? `Hi, ${store.config.nickname}.` : 'Hi!'
  );
</script>

<div class="home p-0 pb-[72px]">
{#if store.loading || store.hasSnapshot === false}
  <!-- Skeleton -->
  <PageHeader {onsettings}>
    {#snippet context()}<div class="h-[10px] w-[100px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>{/snippet}
    {#snippet title()}<div class="h-[36px] w-[200px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>{/snippet}
  </PageHeader>
  <div class="home-cols lg:grid lg:grid-cols-[3fr_2fr] lg:items-start lg:gap-4 lg:px-6">
    <div class="home-left">
      <div class="hero-card card mx-4 mt-[14px] pt-5 pb-5 px-[22px] lg:mx-0">
        <div class="h-[8px] w-[60px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
        <div class="h-[44px] w-[180px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite] mt-2"></div>
      </div>
      <div class="px-5 pt-5 pb-2">
        <div class="h-[10px] w-[120px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
      </div>
      <div class="card mx-4 overflow-hidden lg:mx-0">
        {#each [0, 1] as _}
          <div class="flex items-center gap-3 py-3 px-[14px] border-b border-border last:border-0">
            <div class="h-[10px] w-[40px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite] shrink-0"></div>
            <div class="h-[14px] flex-1 rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
            <div class="h-[14px] w-[56px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite] shrink-0"></div>
          </div>
        {/each}
      </div>
    </div>
    <div class="home-right lg:min-h-full">
      <div class="px-5 pt-5 pb-2">
        <div class="h-[10px] w-[100px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
      </div>
      <div class="flex gap-2 pl-4 py-[2px]">
        {#each [0, 1, 2, 3, 4] as _}
          <div class="h-[60px] w-[96px] shrink-0 rounded-[var(--radius-md)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
        {/each}
      </div>
    </div>
  </div>
{:else}
  <!-- Month header -->
  <PageHeader {onsettings}>
    {#snippet context()}{monthLabel}{/snippet}
    {#snippet title()}{greeting}{/snippet}
  </PageHeader>

  <BalanceStatus />
  <div class="home-cols lg:grid lg:grid-cols-[3fr_2fr] lg:items-start lg:gap-4 lg:px-6">
    <!-- Left: hero + latest -->
    <div class="home-left">
      <!-- On Hand hero card -->
      <div class="hero-card card-hero rounded-[var(--radius-lg)] mx-4 mt-[14px] pt-5 pb-5 px-[22px] relative overflow-hidden lg:mx-0">
        <div class="card-label font-display text-[11px] font-semibold tracking-[1.2px] uppercase text-muted-foreground">ON HAND</div>
        <div
          class="hero-amount mt-1 text-right [overflow-wrap:anywhere]"
        >
          <Money value={store.master.onHand} size={32} weight={store.master.onHand < 0 ? 500 : 600} />
        </div>
      </div>

      <!-- Latest-day outgoing -->
      <SectionHeader>
        {#snippet children()}Latest · {latestLabel}{/snippet}
        {#snippet right()}
          <button class="see-all bg-transparent border-0 p-0 cursor-pointer font-sans text-[13px] font-medium text-accent" onclick={() => onnavigate('entries')}>All entries →</button>
        {/snippet}
      </SectionHeader>

      <button class="today-teaser block w-full bg-transparent border-0 p-0 cursor-pointer text-left" onclick={() => onnavigate('entries')} aria-label="Go to entries">
        <div class="today-section card bg-background mx-4 overflow-hidden lg:mx-0" style:background={darkMode.current ? 'var(--card)' : undefined}>
        {#if todayEntries.length === 0}
          <div class="empty p-5 text-center text-muted-foreground text-sm font-sans">No entries yet.</div>
        {:else}
          {#each todayEntries as entry, i (entry.id)}
            {#if (i === 0 && entry.date !== latestDate) || (i > 0 && todayEntries[i - 1].date !== entry.date)}
              <div class="bg-card px-3 pt-3 text-xs font-semibold text-muted-foreground">{dayOfWeek(entry.date)}, {fmtDate(entry.date)}</div>
            {/if}
            <div
              class="today-row flex items-center gap-[10px] py-3 pr-3 pl-3 bg-card" style:margin-top={!darkMode.current && i > 0 ? '2px' : undefined} style:border-top={darkMode.current && i > 0 ? '1px solid var(--border)' : undefined}
            >
              <EntryRow {entry} splitPos={todaySplitPos[i]} local={store.localIds?.has(entry.id) ?? false} />
            </div>
          {/each}
        {/if}
        </div>
      </button>
    </div>

    <!-- Right: category chips -->
    <div class="home-right lg:min-h-full">
      <SectionHeader>
        {#snippet children()}By Category{/snippet}
        {#snippet right()}
          <button class="see-all bg-transparent border-0 p-0 cursor-pointer font-sans text-[13px] font-medium text-accent" onclick={() => onnavigate('summary')}>See all →</button>
        {/snippet}
      </SectionHeader>

      <div class="category-scroll-wrap overflow-x-auto pb-[10px] -mb-[10px] lg:overflow-x-visible lg:pb-2 lg:mb-0">
      <div class="category-scroll flex gap-2 py-[2px] pl-4 lg:grid lg:grid-cols-2 lg:px-0 lg:py-[2px]">
        {#each CATEGORY_ORDER as key}
          {@const c = CATEGORIES[key]}
          {@const budget = store.master.budgets[key] ?? 0}
          <div class="cat-chip shrink-0 py-[10px] px-[14px] rounded-[var(--radius-md)] min-w-[112px] lg:shrink"
            style="background: {darkMode.current ? "var(--card)" : c.pastel}; border: 1px solid color-mix(in srgb, {darkMode.current ? "var(--border)" : c.dot} {darkMode.current ? 100 : 50}%, transparent); box-shadow: var(--shadow-card);">
            <div class="cat-chip-header flex items-center gap-[6px]">
              <span class="cat-dot size-2 rounded-full shrink-0" style="background: {darkMode.current ? c.darkDot : c.dot};"></span>
              <span class="cat-name font-display text-[11px] font-semibold tracking-[0.3px] text-muted-foreground">{c.label}</span>
            </div>
            <div
              class="cat-amount mt-1 text-right whitespace-nowrap"
              style="color: {darkMode.current ? c.darkColor : c.color};"
            >
              <Money value={budget} size={13} weight={500} negColor={false} />
            </div>
          </div>
        {/each}
      </div>
      </div>
    </div>
  </div>
{/if}
</div>

<style>
  .category-scroll::after {
    content: '';
    flex-shrink: 0;
    width: 8px;
  }
  @media (min-width: 1024px) {
    .category-scroll::after { display: none; }
  }
</style>
