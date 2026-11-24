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
	import TrayChip from '#lib/ui/kit/TrayChip.svelte';
	import SwitchTable from '#lib/ui/SwitchTable.svelte';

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

	/** Set when you are at another table: we ask before leaving it. */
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
</script>

<main class="lounge min-h-dvh">
	<div class="col">
		<header>
			<a href="/" class="ib" aria-label="Back">
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="#fff"
					stroke-width="2.6"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M15 5l-7 7 7 7" />
				</svg>
			</a>
			<h1>NEW TABLE</h1>
		</header>

		<section>
			<div class="head">
				<h2>Starting chips</h2>
				<b>{startingStack(settings)} each</b>
			</div>
			{#each DENOMS as d, i (d)}
				<div class="line">
					<TrayChip {d} size={40} />
					<span class="x">× {counts[i]}</span>
					<div class="step">
						<button
							aria-label="Fewer {d}s"
							onclick={() => (counts[i] = step(counts[i]!, -1, 0, 40))}
						>
							−
						</button>
						<button aria-label="More {d}s" onclick={() => (counts[i] = step(counts[i]!, 1, 0, 40))}>
							+
						</button>
					</div>
				</div>
			{/each}
		</section>

		<section>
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
			<button class="open" disabled={!!problem || busy} onclick={() => create()}>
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
		position: relative;
		z-index: 1;
		max-width: 420px;
		min-height: 100dvh;
		margin: 0 auto;
		padding: 14px 16px 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	header {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	h1 {
		margin: 0;
		font: 30px var(--font-chunky);
		color: #ffcf4a;
		letter-spacing: 1px;
		text-shadow: 0 3px 0 #a8650a;
	}
	.ib {
		width: 40px;
		height: 40px;
		border-radius: 13px;
		background: rgba(22, 8, 24, 0.8);
		display: grid;
		place-items: center;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.4);
	}
	.ib svg {
		width: 20px;
		height: 20px;
	}
	section {
		padding: 6px 14px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.88);
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding: 8px 0 4px;
	}
	h2 {
		margin: 0;
		font: 18px var(--font-chunky);
		color: #fff;
	}
	.head b {
		font: 18px var(--font-chunky);
		color: #ffcf4a;
	}
	.line {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
	}
	.head + .line,
	section > .line:first-child {
		border-top: 0;
	}
	.x {
		font: 22px var(--font-chunky);
		color: #fff;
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
		min-width: 30px;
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
	/* the fade spans the whole screen width, not just the centred column */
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
	.open {
		height: 64px;
		border-radius: 20px;
		border: 0;
		font: 24px var(--font-chunky);
		letter-spacing: 1px;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow:
			0 6px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.5);
	}
	.open:disabled {
		opacity: 0.5;
	}
	.err {
		margin: 0;
		text-align: center;
		color: #ff8a96;
		font: 700 14px var(--font-body);
	}
</style>
