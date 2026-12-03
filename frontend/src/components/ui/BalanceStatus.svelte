<script lang="ts">
  import { store } from '../../lib/store.svelte';
  let { statistics = false, estimated = false }: { statistics?: boolean; estimated?: boolean } = $props();
  const message = $derived(
    statistics && store.hasStats === false
      ? (store.statsPending ? 'Statistics awaiting first update' : 'Statistics unavailable')
      : store.hasSnapshot === false
        ? 'Balances awaiting first update'
        : estimated
          ? 'Estimated balances · awaiting sync'
          : store.balancesStale || (statistics && store.statisticsAwaitingSync)
            ? 'Balances awaiting sync'
            : null
  );
</script>

{#if message}
  <p class="balance-status min-h-4 mx-4 mt-1 mb-2 text-[11px] font-sans text-muted-foreground lg:mx-6" role="status">{message}</p>
{/if}
