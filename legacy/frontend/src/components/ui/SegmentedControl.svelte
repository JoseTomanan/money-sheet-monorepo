<script lang="ts" generics="T extends string">
  import { RadioGroup } from 'bits-ui';

  let { label, options, value, onchange, class: className = '' }: {
    class?: string;
    label: string;
    options: readonly (readonly [T, string])[];
    value: T;
    onchange: (value: T) => void;
  } = $props();
</script>

<RadioGroup.Root aria-label={label} orientation="horizontal" {value}
  onValueChange={(next) => onchange(next as T)}
  class="grid w-full min-w-0 grid-flow-col auto-cols-[minmax(max-content,1fr)] rounded-[var(--radius-md)] bg-[var(--segment-track,var(--muted))] p-1 {className}">
  {#each options as [option, text] (option)}
    <RadioGroup.Item value={option}
      class="min-h-11 min-w-11 rounded-[var(--radius-sm)] border-0 px-2 font-sans text-xs font-semibold whitespace-nowrap cursor-pointer text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent data-[state=checked]:bg-[var(--segment-selected,var(--card))] data-[state=checked]:text-foreground data-[state=checked]:shadow-sm">
      {text}
    </RadioGroup.Item>
  {/each}
</RadioGroup.Root>
