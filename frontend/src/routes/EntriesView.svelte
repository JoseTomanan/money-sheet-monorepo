<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { store } from '../lib/store.svelte';
  import type { Entry, AddEntryPayload } from '../lib/types';
  import { CATEGORIES, CATEGORY_ORDER } from '../lib/theme';
  import { darkMode } from '../lib/darkMode.svelte';
  import { groupEntriesByDate, splitRunPositions } from '../lib/groupEntries';
  import { fmtDateShort, dayOfWeek } from '../lib/format';
  import { createEntriesFilter, currentWeekKey } from '../lib/entriesFilter.svelte';
  import { createBulkSelect } from '../lib/bulkSelect.svelte';
  import { entryCountLabel, rowIntent } from '../lib/entrySelection';
  import EntryRow from '../components/entry/EntryRow.svelte';
  import WeekPicker from '../lib/components/ui/week-picker/WeekPicker.svelte';
  import RedistributeSheet from '../components/category/RedistributeSheet.svelte';
  import PageHeader from '../components/ui/PageHeader.svelte';
  import * as Sheet from '$lib/components/ui/sheet';
  import { pageKeyboardAvailable, primaryModifier } from '$lib/keyboard';

  interface Props {
    onopenedit: (entry: Entry) => void;
    onadd: (event: MouseEvent) => void;
    selectedWeek: string;
    onweekchange: (week: string) => void;
    scrollEl: HTMLElement | null;
    scrollTop: number;
    selectMode?: boolean;
    selectionBarHeight?: number;
    onsettings?: () => void;
  }

  let { onopenedit, onadd, selectedWeek, onweekchange, scrollEl, scrollTop, selectMode = $bindable(false), selectionBarHeight = $bindable(56), onsettings = () => {} }: Props = $props();

  let redistOpen = $state(false);
  export function canRedistribute() { return !store.loading && store.hasSnapshot !== false; }
  export function openRedistribution() {
    if (canRedistribute()) redistOpen = true;
  }

  const filter = createEntriesFilter(() => store.entries, () => selectedWeek);

  const categoryNames = $derived(Object.keys(store.categories).sort());

  const bulk = createBulkSelect(
    () =>
      filter.filtered
        .filter(e => e.id >= 0 && !(store.busyIds ?? store.pendingIds).has(e.id) && !store.deletePendingIds.has(e.id))
        .map(e => e.id),
    store.submitDeleteEntries
  );

  // Clear selection whenever select mode exits.
  $effect(() => { if (!selectMode) bulk.clear(); });
  let entryList = $state<HTMLDivElement | null>(null);
  let selectAction = $state<HTMLButtonElement | null>(null);
  let cancelAction = $state<HTMLButtonElement | null>(null);
  let barPresent = $state(selectMode);
  let barShown = $state(selectMode);
  let barMotion = $state(false);
  let knownMode = selectMode;
  let barElement = $state<HTMLDivElement | null>(null);
  let pointerTarget: EventTarget | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;

  function pointerDown(event: PointerEvent) {
    pointerTarget = event.isTrusted ? event.currentTarget : null;
  }
  export function dockCancelPointerDown(event: PointerEvent) { pointerDown(event); }
  export function cancelSelection(event: MouseEvent) { void changeSelectionMode(false, event); }
  function pointerClick(event?: MouseEvent) {
    const result = !!event && event.isTrusted && event.detail > 0 && pointerTarget === event.currentTarget;
    pointerTarget = null;
    return result;
  }
  function settleBar() {
    generation++;
    clearTimeout(timer);
    barMotion = false;
    barPresent = selectMode;
    barShown = selectMode;
  }
  $effect(() => {
    if (selectMode !== knownMode) {
      knownMode = selectMode;
      settleBar();
    }
  });
  onMount(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const settle = () => settleBar();
    window.addEventListener('resize', settle);
    reduced.addEventListener('change', settle);
    return () => { window.removeEventListener('resize', settle); reduced.removeEventListener('change', settle); clearTimeout(timer); generation++; };
  });
  async function changeSelectionMode(value: boolean, event?: MouseEvent) {
    const animate = pointerClick(event) && window.innerWidth < 1024;
    const moveFocus = value
      ? event?.detail === 0 && document.activeElement === selectAction
      : document.activeElement === cancelAction || !!document.activeElement?.closest('.select-bar, [data-dock-cancel]');
    clearTimeout(timer);
    const current = ++generation;
    knownMode = value;
    selectMode = value;
    if (!value) bulk.clear();
    if (!animate) {
      settleBar();
    } else if (value) {
      const wasPresent = barPresent;
      barPresent = true;
      barMotion = true;
      if (!wasPresent) {
        barShown = false;
        await tick();
        if (current !== generation) return;
        // Establish the starting style before retargeting the transition.
        barElement?.getBoundingClientRect();
      }
      barShown = true;
    } else {
      barMotion = true;
      barShown = false;
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 80 : 140;
      timer = setTimeout(() => { if (generation === current) barPresent = false; }, duration);
    }
    if (moveFocus) {
      await tick();
      if (selectMode === value) (value ? (window.innerWidth < 1024 ? document.querySelector<HTMLElement>('[data-dock-cancel]') : cancelAction) : selectAction ?? entryList?.querySelector<HTMLElement>('[data-entry-row]'))?.focus({ preventScroll: true });
    }
  }
  function handleKeyboard(event: KeyboardEvent) {
    pointerTarget = null;
    if (selectMode && barMotion) settleBar();
    if (!pageKeyboardAvailable(event)) return;
    if (selectMode && primaryModifier(event) && !event.shiftKey && event.key.toLowerCase() === 'a') {
      event.preventDefault(); if (!event.repeat) bulk.selectAll(); return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (selectMode && event.key === 'Delete') {
      event.preventDefault();
      if (!event.repeat && bulk.selectedIds.size) bulk.confirmOpen = true;
      return;
    }
    if (selectMode && event.key === 'Escape') {
      event.preventDefault(); if (!event.repeat) void changeSelectionMode(false); return;
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const rows = [...(entryList?.querySelectorAll<HTMLElement>('[data-entry-row]') ?? [])];
    if (!rows.length) return;
    event.preventDefault();
    if (event.repeat) return;
    const index = rows.indexOf(document.activeElement as HTMLElement);
    const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : rows.length - 1)
      : Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
    rows[next].focus();
    rows[next].scrollIntoView?.({ block: 'nearest' });
  }
</script>

<svelte:window onkeydown={handleKeyboard} />

<div class="entries-view p-0">
<!-- Bulk-select action bar: sits above the TabBar when in select mode -->
{#if barPresent}
  <div bind:this={barElement} bind:offsetHeight={selectionBarHeight} inert={!selectMode} aria-hidden={!selectMode} data-shown={barShown} data-motion={barMotion} class="select-bar fixed bottom-[calc(var(--dock-footprint)+env(safe-area-inset-bottom,0px))] lg:bottom-[72px] left-[calc(16px+env(safe-area-inset-left,0px))] right-[calc(16px+env(safe-area-inset-right,0px))] lg:inset-x-0 z-10 flex items-center justify-between gap-3 px-4 py-[10px] bg-card border border-border rounded-xl shadow-[var(--shadow-tabbar)] max-w-[420px] lg:w-full lg:max-w-[var(--app-max-width)] lg:rounded-none mx-auto">
    <span class="font-mono tabular-nums text-[14px] text-muted-foreground font-medium">
      {bulk.selectedIds.size} selected
    </span>
    <button
      class="delete-sel-btn flex items-center gap-[6px] py-[8px] px-[16px] rounded-[var(--radius-md)] border border-[var(--destructive-tint-border-strong)] bg-[var(--destructive-tint-strong)] text-destructive font-sans text-[13px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      disabled={bulk.selectedIds.size === 0}
      onclick={() => { if (selectMode) bulk.confirmOpen = true; }}
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="3 6 5 6 21 6"/>
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
        <path d="M10 11v6"/>
        <path d="M14 11v6"/>
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
      </svg>
      Delete
    </button>
  </div>
{/if}

{#if store.loading || store.hasSnapshot === false}
  <!-- Skeleton -->
  <PageHeader {onsettings}>
    {#snippet context()}<div class="h-[10px] w-[100px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>{/snippet}
    {#snippet title()}<div class="h-[28px] w-[160px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>{/snippet}
  </PageHeader>
  <div class="flex gap-2 px-4 py-3">
    {#each [0, 1, 2] as _}
      <div class="h-[30px] w-[72px] rounded-[var(--radius-pill)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
    {/each}
  </div>
  <div class="mx-4 mb-3">
    <div class="h-[32px] w-[160px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
  </div>
  <div class="card mx-4 overflow-hidden">
    {#each [0, 1, 2, 3, 4, 5] as _}
      <div class="flex items-center gap-3 py-3 px-[14px] border-b border-border last:border-0">
        <div class="h-[10px] w-[40px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite] shrink-0"></div>
        <div class="h-[14px] flex-1 rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite]"></div>
        <div class="h-[14px] w-[56px] rounded-[var(--radius-sm)] bg-border motion-safe:animate-[shimmer_1s_ease-in-out_infinite] shrink-0"></div>
      </div>
    {/each}
  </div>
{:else}
  <PageHeader {onsettings}>
    {#snippet context()}
      <WeekPicker
        weeks={filter.selectableWeeks()}
        currentWeekKey={currentWeekKey()}
        value={selectedWeek}
        onSelect={onweekchange}
      />
    {/snippet}
    {#snippet title()}Entries{/snippet}
    {#snippet meta()}<span class="entry-count font-mono text-[15px] text-muted-foreground font-normal tabular-nums">{filter.filtered.length}</span>{/snippet}
    {#snippet actions()}
      <button
        class="redistribute-btn min-h-11 min-w-11 flex items-center justify-center gap-[6px] font-sans text-[13px] font-medium text-accent bg-transparent border-0 cursor-pointer px-1 self-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent rounded-[var(--radius-sm)] lg:min-h-8 lg:min-w-0"
        onclick={openRedistribution}
        aria-label="Redistribute"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7 16V4m0 0L3 8m4-4 4 4"/>
          <path d="M17 8v12m0 0 4-4m-4 4-4-4"/>
        </svg>
        <span>Redistribute</span>
      </button>
      {#if selectMode}
        <button
          bind:this={cancelAction}
          onpointerdown={pointerDown}
          class="hidden lg:block min-h-11 min-w-11 font-sans text-[13px] font-medium text-muted-foreground bg-transparent border-0 cursor-pointer p-0 self-center lg:min-h-8 lg:min-w-0"
          onclick={(event) => changeSelectionMode(false, event)}
        >Cancel</button>
      {:else}
        <button
          bind:this={selectAction}
          onpointerdown={pointerDown}
          class="min-h-11 min-w-11 flex items-center justify-center font-sans text-[13px] font-medium text-accent bg-transparent border-0 cursor-pointer p-0 self-center lg:min-h-8 lg:min-w-0"
          onclick={(event) => changeSelectionMode(true, event)}
          aria-label="Enter bulk-select mode"
        >Select</button>
      {/if}
    {/snippet}
  </PageHeader>

  {#if selectMode}
    <div class="px-4 lg:px-6">
      <button
        class="font-sans text-[12px] font-semibold bg-transparent border-0 cursor-pointer p-0"
        class:text-accent={!bulk.allSelected}
        class:text-muted-foreground={bulk.allSelected}
        onclick={() => bulk.allSelected ? bulk.clear() : bulk.selectAll()}
      >{bulk.allSelected ? 'Clear all' : 'Select all'}</button>
    </div>
  {/if}

  <div class="entries-body lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:items-start lg:gap-4 lg:px-6">

  <!-- Left column: persistent desktop filters. -->
  <div class="left-col lg:sticky lg:top-0 lg:shrink-0 lg:flex lg:flex-col lg:overflow-y-auto lg:rounded-[var(--radius-lg)] lg:bg-card lg:shadow-[var(--shadow-card)]">

  <!-- Filter bar: sticky glass chrome on mobile, static in the desktop sidebar -->
  <div class="filter-bar sticky top-0 z-[5] flex flex-col gap-[6px] px-4 py-[10px] border-b border-border overflow-hidden filter-bar-glass lg:border-b-0 lg:flex-col lg:gap-1 lg:py-3 lg:px-3 lg:static lg:overflow-visible lg:flex-1 lg:bg-transparent lg:backdrop-blur-none">
    <div class="segmented flex shrink-0 gap-[2px] overflow-x-auto min-w-0" role="radiogroup" aria-label="Direction">
      {#each ([['all', 'All'], ['O', 'Outgoing'], ['I', 'Incoming']] as const) as [val, label]}
        <button
          class="min-h-11 min-w-11 py-1 px-2 rounded-[var(--radius-sm)] border-0 bg-transparent font-sans text-xs font-medium cursor-pointer whitespace-nowrap transition-[color,background] duration-150 lg:min-h-8 lg:min-w-0"
          class:text-accent={filter.filterDir === val}
          class:text-muted-foreground={filter.filterDir !== val}
          role="radio"
          aria-checked={filter.filterDir === val}
          onclick={() => filter.setDirection(val)}
        >{label}</button>
      {/each}
    </div>

    {#if categoryNames.length > 0}
      <div class="filter-sep hidden" aria-hidden="true"></div>
      <div class="cat-row flex gap-[6px] overflow-x-auto min-w-0 lg:flex-col lg:overflow-x-visible lg:gap-[2px]">
        <button
          class="cat-chip-btn min-h-11 min-w-11 shrink-0 flex items-center gap-[5px] py-1 px-2 rounded-[var(--radius-sm)] border-0 bg-transparent font-sans text-xs font-medium cursor-pointer whitespace-nowrap transition-[background,color] duration-150 hover:bg-muted lg:min-h-8 lg:min-w-0 lg:justify-start"
          class:text-accent={filter.filterCat === ''}
          class:text-muted-foreground={filter.filterCat !== ''}
          onclick={() => filter.setCategory('')}
        >
          All
          <span class="chip-count font-mono text-[11px] tabular-nums opacity-[0.65]">{store.entries.filter(e => filter.filterDir === 'all' || e.direction === filter.filterDir).length}</span>
        </button>
        {#each CATEGORY_ORDER as key}
          {#if categoryNames.includes(key) && filter.catCounts[key] > 0}
            {@const c = CATEGORIES[key]}
            <button
              class="cat-chip-btn min-h-11 min-w-11 shrink-0 flex items-center gap-[5px] py-1 px-2 rounded-[var(--radius-sm)] border-0 bg-transparent text-muted-foreground font-sans text-xs font-medium cursor-pointer whitespace-nowrap transition-[background,color] duration-150 hover:bg-muted lg:min-h-8 lg:min-w-0 lg:justify-start"
              class:active={filter.filterCat === key}
              style={filter.filterCat === key ? `color: ${darkMode.current ? c.darkColor : c.color};` : ''}
              onclick={() => filter.setCategory(filter.filterCat === key ? '' : key)}
            >
              <span class="chip-dot size-[6px] rounded-full shrink-0" style="background: {darkMode.current ? c.darkDot : c.dot};"></span>
              {c.label}
              <span class="chip-count font-mono text-[11px] tabular-nums opacity-[0.65]">{filter.catCounts[key]}</span>
            </button>
          {/if}
        {/each}
      </div>
    {/if}

    {#if scrollTop > 0}
      <div class="scroll-shadow absolute -bottom-5 left-0 right-0 h-5 bg-[linear-gradient(to_bottom,var(--border),transparent)] pointer-events-none z-[4] lg:hidden" aria-hidden="true"></div>
    {/if}
  </div>
  </div>

  <!-- Entry list -->
  <div bind:this={entryList} class="entry-list mt-2 mx-4 flex flex-col gap-0 lg:mx-0 lg:mt-0 lg:min-w-0 {selectMode ? 'lg:pb-[140px]' : 'lg:pb-[72px]'}">
    {#if filter.filtered.length === 0}
      {#if !selectMode}
        <button
          class="entry-card add-entry-card standalone flex font-display font-bold text-[13px] tracking-[0.5px] text-accent"
          onclick={onadd}
        >+ ADD ENTRY</button>
      {/if}
    {:else}
      {#each filter.weekGroups as group, wi (group.key)}
        {@const dateGroups = groupEntriesByDate(group.entries)}
        <div class="week-group flex flex-col gap-[8px] mb-4">
          <div class="week-label font-display text-[11px] font-bold tracking-[0.8px] uppercase text-muted-foreground pt-1 pb-[2px] px-[2px]">{group.label}</div>
          {#each dateGroups as dateGroup, di (dateGroup[0].date)}
            {@const isLatestChunk = wi === filter.weekGroups.length - 1 && di === dateGroups.length - 1}
            {@const splitPos = splitRunPositions(dateGroup)}
            <div class="date-group rounded-[var(--radius-md)] shadow-[var(--shadow-card)] overflow-hidden space-y-0.5">
              <h3 class="bg-card px-3 pt-3 pb-1 text-xs font-semibold text-muted-foreground">{dayOfWeek(dateGroup[0].date)}, {fmtDateShort(dateGroup[0].date)}</h3>
              {#each dateGroup as entry, j (entry.id)}
                {@const local = store.localIds.has(entry.id)}
                {@const pending = (store.busyIds ?? store.pendingIds).has(entry.id) || (local && entry.id < 0)}
                {@const deletePending = store.deletePendingIds.has(entry.id)}
                {@const selectable = selectMode && entry.id >= 0 && !pending && !deletePending}
                {@const checked = bulk.selectedIds.has(entry.id)}
                <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                <div
                  data-entry-row={entry.id}
                  class="entry-card flex items-center gap-[10px] py-3 pr-3 pl-3 bg-card rounded-none cursor-pointer"
                  class:pointer-events-none={pending || deletePending}
                  class:cursor-default={pending || deletePending}
                  class:border-border={j > 0}
                  class:border-l-2={local}
                  class:border-local={local}
                  class:bg-[var(--destructive-tint-select)]={selectMode && checked}
                  onclick={() => {
                    const intent = rowIntent(selectMode, selectable, pending, deletePending);
                    if (intent === 'toggle') bulk.toggle(entry.id);
                    else if (intent === 'edit') onopenedit(entry);
                  }}
                  role={selectMode ? 'checkbox' : 'button'}
                  aria-checked={selectMode ? checked : undefined}
                  aria-disabled={pending || deletePending || (local && entry.id < 0)}
                  title={local && entry.id < 0 ? 'This Local Entry must sync before it can be edited or deleted.' : pending || deletePending ? 'This entry is being saved. Other entries remain available.' : undefined}
                  tabindex="0"
                  onkeydown={(e) => {
                    if (!pageKeyboardAvailable(e) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
                    const intent = rowIntent(selectMode, selectable, pending, deletePending);
                    if (intent === 'toggle' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) bulk.toggle(entry.id); }
                    else if (intent === 'edit' && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) onopenedit(entry); }
                  }}
                >
                  <!-- Checkbox indicator in select mode -->
                  {#if selectMode}
                    <div
                      class="checkbox-box shrink-0 size-[18px] rounded-[5px] border-2 flex items-center justify-center transition-[background,border-color] duration-150"
                      class:bg-accent-fill={checked}
                      class:border-accent={checked}
                      class:bg-transparent={!checked}
                      class:border-border={!checked}
                      aria-hidden="true"
                    >
                      {#if checked}
                        <svg class="text-accent-foreground" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                          <polyline points="2 6 5 9 10 3"/>
                        </svg>
                      {/if}
                    </div>
                  {/if}
                  <EntryRow {entry} splitPos={splitPos[j]} {local} />
                </div>
              {/each}
            </div>
            {#if isLatestChunk && !selectMode}
              <button
                class="entry-card add-entry-card standalone flex font-display font-bold text-[13px] tracking-[0.5px] text-accent"
                onclick={onadd}
              >+ ADD ENTRY</button>
            {/if}
          {/each}
        </div>
      {/each}
    {/if}
  </div>
  </div>
{/if}
</div>

<!-- Confirm-delete dialog -->
<Sheet.Root open={bulk.confirmOpen} onOpenChange={(v) => { if (!v) bulk.confirmOpen = false; }} fallbackFocus={() => document.querySelector<HTMLElement>('[aria-label="Enter bulk-select mode"], [data-entry-row]')}>
  <div class="flex justify-center pt-[14px] pb-[10px]">
    <div class="w-9 h-1 rounded-[2px] bg-border"></div>
  </div>
  <Sheet.Header>
    <Sheet.Title>Delete {entryCountLabel(bulk.selectedIds.size)}?</Sheet.Title>
  </Sheet.Header>
  <div class="px-5 pb-2 pt-1">
    <p class="font-sans text-[14px] text-muted-foreground">This action cannot be undone. The selected {bulk.selectedIds.size === 1 ? 'entry' : 'entries'} will be permanently removed.</p>
  </div>
  <div class="px-5 pb-6 flex flex-col gap-2 mt-2">
    <button
      class="w-full py-3 rounded-[var(--radius-md)] border-0 bg-destructive-fill text-white font-sans text-[15px] font-semibold cursor-pointer"
      onpointerdown={pointerDown}
      onclick={(event) => bulk.confirmDelete(() => { void changeSelectionMode(false, event); })}
    >Delete {bulk.selectedIds.size === 1 ? 'entry' : `${bulk.selectedIds.size} entries`}</button>
    <button
      class="w-full py-3 rounded-[var(--radius-md)] border border-border bg-transparent text-foreground font-sans text-[15px] font-medium cursor-pointer"
      onclick={() => (bulk.confirmOpen = false)}
    >Cancel</button>
  </div>
</Sheet.Root>

<RedistributeSheet
  open={redistOpen}
  categories={store.categories}
  onclose={() => (redistOpen = false)}
  onsubmit={(legs: AddEntryPayload[]) => store.submitAddEntry(legs)}
/>

<style>
  .add-entry-card {
    width: 100%;
    border: 0;
    justify-content: center;
    background: color-mix(in srgb, var(--accent) 8%, var(--card));
  }
  .add-entry-card.standalone {
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-card);
  }

  .segmented button:hover:not(.text-accent) { background: var(--muted); }

  /* Glass filter bar is only active below the 1024px composition breakpoint. */
  .filter-bar-glass {
    background: color-mix(in srgb, var(--background) 82%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
  }
  @media (prefers-reduced-transparency: reduce) {
    .filter-bar-glass {
      background: var(--background);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
  }
</style>
