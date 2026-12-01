<script lang="ts">
  interface Props {
    children?: import('svelte').Snippet;
    right?: import('svelte').Snippet;
  }

  let { children, right }: Props = $props();
</script>

<div class="section-header flex items-center justify-between px-5 pt-[14px] pb-2 label-secondary gap-3">
  <span class="label">{@render children?.()}</span>
  {#if right}
    <span class="right normal-case tracking-normal text-[13px] font-medium text-accent">{@render right()}</span>
  {/if}
</div>
