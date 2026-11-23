<script lang="ts">
	import { DENOMS, type Chips } from '#lib/rules/client.ts';
	import Chip from './Chip.svelte';

	let {
		chips,
		size = 22,
		onpick
	}: { chips: Chips; size?: number; onpick?: (denomIndex: number) => void } = $props();
</script>

<div class="flex items-end gap-1">
	{#each DENOMS as d, i (d)}
		{#if chips[i]! > 0}
			<svelte:element
				this={onpick ? 'button' : 'div'}
				role={onpick ? 'button' : undefined}
				class="relative flex flex-col items-center"
				onclick={onpick ? () => onpick(i) : undefined}
				aria-label={onpick ? `Toss a ${d}` : undefined}
			>
				<!-- Draw at most 4 chips per column; the count shows the rest. -->
				<div class="flex flex-col-reverse" style:height="{size + Math.min(chips[i]!, 4) * 3}px">
					{#each { length: Math.min(chips[i]!, 4) } as _, k (k)}
						<div style:margin-bottom="{k === 0 ? 0 : -size + 3}px"><Chip denom={d} {size} /></div>
					{/each}
				</div>
				<span class="text-[10px] leading-none text-ink/70">×{chips[i]}</span>
			</svelte:element>
		{/if}
	{/each}
</div>
