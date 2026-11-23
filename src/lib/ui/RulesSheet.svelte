<script lang="ts">
	import { rulesSummary, type Settings } from '#lib/rules/client.ts';
	let { settings, onclose }: { settings: Settings; onclose: () => void } = $props();
	const sections = $derived(rulesSummary(settings));
</script>

<div
	class="fixed inset-x-0 bottom-0 z-40 max-h-[70dvh] overflow-y-auto rounded-t-3xl border-t border-brass/40 bg-smoke/95 p-5 pb-8 shadow-2xl"
>
	<div class="mb-3 flex items-center justify-between">
		<h2 class="font-display text-2xl text-lamp">House rules</h2>
		<button class="btn-ghost px-3 py-1" onclick={onclose}>Close</button>
	</div>
	{#each sections as s (s.title)}
		<section class="mb-4">
			<h3 class="mb-1 font-semibold text-brass">{s.title}</h3>
			{#if s.title.startsWith('Hands')}
				<ol class="list-decimal pl-5 text-sm text-ink/80">
					{#each s.lines as l (l)}<li>{l}</li>{/each}
				</ol>
			{:else}
				{#each s.lines as l (l)}<p class="text-sm text-ink/80">{l}</p>{/each}
			{/if}
		</section>
	{/each}
</div>
