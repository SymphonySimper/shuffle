<script lang="ts">
	import { goto } from '$app/navigation';
	import { api } from '#convex/_generated/api.js';
	import { call } from '#lib/client/call.svelte.ts';
	import {
		DEFAULT_SETTINGS,
		DENOMS,
		rulesSummary,
		startingStack,
		validateSettings,
		type Chips,
		type Settings
	} from '#lib/rules/client.ts';
	import Chip from '#lib/ui/Chip.svelte';

	let counts = $state<Chips>([...DEFAULT_SETTINGS.startingChips] as Chips);
	let ante = $state(DEFAULT_SETTINGS.ante);
	let useBlinds = $state(false);
	let small = $state(5);
	let big = $state(10);
	let locked = $state(false);
	let busy = $state(false);

	const settings: Settings = $derived({
		startingChips: [...counts] as Chips,
		ante,
		blinds: useBlinds ? { small, big } : null
	});
	const problem = $derived(validateSettings(settings));
	const summary = $derived(rulesSummary(settings).find((s) => s.title === 'This table'));

	async function create() {
		busy = true;
		const r = await call(api.rooms.create, { settings, locked });
		busy = false;
		if (r) goto(`/t/${r.code}`);
	}

	const step = (n: number, d: number, min: number, max: number) =>
		Math.min(max, Math.max(min, n + d));
</script>

<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-5 py-8">
	<a href="/" class="text-sm text-ink/60">← Back</a>
	<h1 class="font-display text-3xl text-lamp">New poker table</h1>

	<section class="panel flex flex-col gap-3">
		<h2 class="font-semibold">
			Starting chips <span class="text-ink/60">({startingStack(settings)} each)</span>
		</h2>
		{#each DENOMS as d, i (d)}
			<div class="flex items-center justify-between">
				<div class="flex items-center gap-3">
					<Chip denom={d} size={30} /> <span>× {counts[i]}</span>
				</div>
				<div class="flex gap-2">
					<button class="btn-ghost px-3" onclick={() => (counts[i] = step(counts[i]!, -1, 0, 40))}>
						−
					</button>
					<button class="btn-ghost px-3" onclick={() => (counts[i] = step(counts[i]!, 1, 0, 40))}>
						+
					</button>
				</div>
			</div>
		{/each}
	</section>

	<section class="panel flex flex-col gap-3">
		<div class="flex items-center justify-between">
			<span>Ante</span>
			<div class="flex items-center gap-2">
				<button class="btn-ghost px-3" onclick={() => (ante = step(ante, -5, 0, 50))}>−</button>
				<span class="w-8 text-center">{ante}</span>
				<button class="btn-ghost px-3" onclick={() => (ante = step(ante, 5, 0, 50))}>+</button>
			</div>
		</div>
		<label class="flex items-center justify-between">
			<span>Blinds</span>
			<input type="checkbox" bind:checked={useBlinds} class="size-6 accent-brass" />
		</label>
		{#if useBlinds}
			<div class="flex items-center justify-between text-sm">
				<span>Small {small} / Big {big}</span>
				<div class="flex gap-2">
					<button
						class="btn-ghost px-3"
						onclick={() => {
							small = step(small, -5, 5, 50);
							big = Math.max(big, small);
						}}
					>
						−
					</button>
					<button
						class="btn-ghost px-3"
						onclick={() => {
							small = step(small, 5, 5, 50);
							big = Math.max(small * 2, big);
						}}
					>
						+
					</button>
				</div>
			</div>
		{/if}
		<label class="flex items-center justify-between">
			<span>
				Lock the door now <span class="block text-xs text-ink/50">
					Only people already in can join
				</span>
			</span>
			<input type="checkbox" bind:checked={locked} class="size-6 accent-brass" />
		</label>
	</section>

	{#if summary}
		<section class="text-sm text-ink/70">
			{#each summary.lines as line, i (i)}<p>{line}</p>{/each}
		</section>
	{/if}

	<button class="btn-brass py-3 text-lg" disabled={!!problem || busy} onclick={create}>
		{busy ? 'Setting up…' : 'Open the table'}
	</button>
	{#if problem}<p class="text-center text-sm text-cherry">
			{problem === 'NO_FORCED_BET' ? 'Pick an ante or blinds.' : 'Check the settings.'}
		</p>{/if}
</main>
