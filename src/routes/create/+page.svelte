<script lang="ts">
	import TopBar from '#lib/ui/kit/TopBar.svelte';
	import { goto } from '$app/navigation';
	import { api } from '#convex/_generated/api.js';
	import { call } from '#lib/client/call.svelte.ts';
	import {
		DEFAULT_SETTINGS,
		rulesSummary,
		START_MAX,
		START_MIN,
		startingChipsFor,
		startingStack,
		validateSettings,
		type Settings
	} from '#lib/rules/client.ts';
	import SwitchTable from '#lib/ui/SwitchTable.svelte';

	let start = $state(startingStack(DEFAULT_SETTINGS));
	let ante = $state(DEFAULT_SETTINGS.ante);
	let useBlinds = $state(false);
	let small = $state(5);
	let big = $state(10);
	let locked = $state(false);
	let busy = $state(false);

	const settings: Settings = $derived({
		startingChips: startingChipsFor(start),
		ante,
		blinds: useBlinds ? { small, big } : null
	});
	const problem = $derived(validateSettings(settings));
	const summary = $derived(rulesSummary(settings).find((s) => s.title === 'This table'));

	let switching = $state<{ from: string; playing: boolean } | null>(null);

	async function create(leaveOthers = false) {
		busy = true;
		const r = await call(
			api.rooms.create,
			{ settings, locked, leaveOthers },
			{
				onError: (code, data) => {
					if (code !== 'IN_ANOTHER_TABLE') return false;
					switching = { from: String(data.table), playing: !!data.playing };
					return true;
				}
			}
		);
		busy = false;
		if (r) {
			switching = null;
			goto(`/t/${r.code}`);
		}
	}

	const step = (n: number, d: number, min: number, max: number) =>
		Math.min(max, Math.max(min, n + d));
	/** Starting chips move in 50s, landing on round amounts. */
	const stepStart = (up: boolean) =>
		Math.min(
			START_MAX,
			Math.max(START_MIN, up ? Math.floor(start / 50) * 50 + 50 : Math.ceil(start / 50) * 50 - 50)
		);
</script>

<main class="lounge min-h-dvh">
	<div class="col column">
		<TopBar title="NEW TABLE" />

		<section>
			<div class="line">
				<span class="lbl">Starting chips<small>What everyone sits down with</small></span>
				<div class="step">
					<button aria-label="Fewer chips" onclick={() => (start = stepStart(false))}>−</button>
					<span class="num">{start}</span>
					<button aria-label="More chips" onclick={() => (start = stepStart(true))}>+</button>
				</div>
			</div>
			<div class="line">
				<span class="lbl">Ante<small>Everyone puts this in each hand</small></span>
				<div class="step">
					<button aria-label="Lower ante" onclick={() => (ante = step(ante, -5, 0, 50))}>−</button>
					<span class="num">{ante}</span>
					<button aria-label="Raise ante" onclick={() => (ante = step(ante, 5, 0, 50))}>+</button>
				</div>
			</div>
			<label class="line">
				<span class="lbl">Blinds<small>Two players post a forced bet instead</small></span>
				<input type="checkbox" class="switch" bind:checked={useBlinds} />
			</label>
			{#if useBlinds}
				<div class="line">
					<span class="lbl">Small {small} · Big {big}</span>
					<div class="step">
						<button
							aria-label="Smaller blinds"
							onclick={() => {
								small = step(small, -5, 5, 50);
								big = Math.max(big, small);
							}}
						>
							−
						</button>
						<button
							aria-label="Bigger blinds"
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
			<label class="line">
				<span class="lbl">Lock the door<small>Only people already in can join</small></span>
				<input type="checkbox" class="switch" bind:checked={locked} />
			</label>
		</section>

		{#if summary}
			<div class="summary">
				{#each summary.lines as line, i (i)}<p>{line}</p>{/each}
			</div>
		{/if}

		<div class="bottom">
			{#if problem}<p class="err">
					{problem === 'NO_FORCED_BET' ? 'Pick an ante or blinds.' : 'Check the settings.'}
				</p>{/if}
			<button class="btn-brass" disabled={!!problem || busy} onclick={() => create()}>
				{busy ? 'SETTING UP…' : 'OPEN THE TABLE'}
			</button>
		</div>
	</div>
	{#if switching}
		<SwitchTable
			from={switching.from}
			playing={switching.playing}
			action="OPEN THIS ONE"
			{busy}
			onconfirm={() => create(true)}
			onclose={() => (switching = null)}
		/>
	{/if}
</main>

<style>
	.col {
		min-height: 100dvh;
		padding-top: 14px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	section {
		padding: 6px 14px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.88);
	}
	.line {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
	}
	.lbl {
		flex: 1;
		font: 17px var(--font-chunky);
		color: #fff;
	}
	.lbl small {
		display: block;
		font: 700 12px var(--font-body);
		color: rgba(255, 255, 255, 0.55);
	}
	.step {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.step button {
		width: 42px;
		height: 42px;
		border-radius: 50%;
		font: 24px/1 var(--font-chunky);
		color: #fff;
		background: rgba(255, 255, 255, 0.08);
	}
	.step button:active {
		transform: scale(0.92);
	}
	.num {
		min-width: 56px;
		text-align: center;
		font: 22px var(--font-chunky);
		color: #ffcf4a;
	}
	.switch {
		appearance: none;
		width: 54px;
		height: 32px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.15);
		position: relative;
		transition: background 0.2s;
		flex: none;
	}
	.switch::after {
		content: '';
		position: absolute;
		left: 3px;
		top: 3px;
		width: 26px;
		height: 26px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 2px 4px rgba(0, 0, 0, 0.35);
		transition: transform 0.2s;
	}
	.switch:checked {
		background: #3fd68a;
	}
	.switch:checked::after {
		transform: translateX(22px);
	}
	.summary {
		padding: 0 6px;
	}
	.summary p {
		margin: 2px 0;
		font: 700 13px var(--font-body);
		color: rgba(255, 246, 230, 0.75);
	}
	.bottom {
		position: sticky;
		bottom: 0;
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 14px 0 calc(12px + env(safe-area-inset-bottom));
		isolation: isolate;
	}
	.bottom::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: 100vw;
		transform: translateX(-50%);
		background: linear-gradient(180deg, rgba(30, 8, 48, 0), rgba(30, 8, 48, 0.92) 26px);
		z-index: -1;
		pointer-events: none;
	}
	.err {
		margin: 0;
		text-align: center;
		color: #ff8a96;
		font: 700 14px var(--font-body);
	}
</style>
