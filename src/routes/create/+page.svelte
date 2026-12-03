<script lang="ts">
	import BottomBar from '#lib/ui/kit/BottomBar.svelte';
	import Switch from '#lib/ui/kit/Switch.svelte';
	import TopBar from '#lib/ui/kit/TopBar.svelte';
	import { goto } from '$app/navigation';
	import { api } from '#convex/_generated/api.js';
	import { call } from '#lib/client/call.svelte.ts';
	import {
		ANTE_MAX,
		DEFAULT_SETTINGS,
		OUT_MAX,
		OUT_MIN,
		parseCard,
		PEEK_DEFAULTS,
		peekSummary,
		PILE_DEFAULTS,
		pileSummary,
		rulesSummary,
		START_MAX,
		START_MIN,
		startingChipsFor,
		startingStack,
		validateSettings,
		type GameKind,
		type PeekSettings,
		type PileSettings,
		type Settings
	} from '#lib/rules/client.ts';
	import Face from '#lib/ui/pile/Face.svelte';
	import SwitchTable from '#lib/ui/SwitchTable.svelte';
	import PCard from '#lib/ui/table/PCard.svelte';

	let game = $state<GameKind>('holdem');
	let pileUps = $state(PILE_DEFAULTS.pileUps);
	let sevenZero = $state(PILE_DEFAULTS.sevenZero);
	let spinVictimPicks = $state(PILE_DEFAULTS.spinVictimPicks);
	let outAt = $state(PILE_DEFAULTS.outAt);
	const pile: PileSettings = $derived({
		game: 'pileup',
		pileUps,
		sevenZero,
		spinVictimPicks,
		outAt
	});

	let start = $state(startingStack(DEFAULT_SETTINGS));
	let peekAnte = $state(PEEK_DEFAULTS.ante);
	const peek: PeekSettings = $derived({
		game: 'peek',
		startingChips: startingChipsFor(start),
		ante: peekAnte
	});
	let ante = $state(DEFAULT_SETTINGS.ante);
	let useBlinds = $state(false);
	let showAll = $state(!!DEFAULT_SETTINGS.showAll);
	let skipPreflop = $state(!!DEFAULT_SETTINGS.skipPreflop);
	let small = $state(5);
	let big = $state(10);
	let locked = $state(false);
	let busy = $state(false);

	const settings: Settings = $derived({
		startingChips: startingChipsFor(start),
		ante,
		blinds: useBlinds ? { small, big } : null,
		showAll,
		skipPreflop
	});
	const problem = $derived(game === 'holdem' ? validateSettings(settings) : null);
	const summary = $derived(
		game === 'holdem'
			? (rulesSummary(settings).find((s) => s.title === 'This table')?.lines ?? [])
			: game === 'peek'
				? peekSummary(peek)
				: pileSummary(pile)
	);

	let switching = $state<{ from: string; playing: boolean } | null>(null);

	async function create(leaveOthers = false) {
		busy = true;
		const r = await call(
			api.rooms.create,
			{
				settings: game === 'holdem' ? settings : game === 'peek' ? peek : pile,
				locked,
				leaveOthers
			},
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

<main class="lounge">
	<div class="col column">
		<TopBar title="NEW TABLE" />

		<div class="games" role="radiogroup" aria-label="Game">
			<button
				class="game"
				class:on={game === 'holdem'}
				role="radio"
				aria-checked={game === 'holdem'}
				onclick={() => (game = 'holdem')}
			>
				<span class="art">
					<span class="tilt l"><PCard card={null} w={34} /></span>
					<span class="tilt r"><PCard card={null} w={34} /></span>
				</span>
				<b>POKER</b><small>Texas hold'em</small>
			</button>
			<button
				class="game"
				class:on={game === 'pileup'}
				role="radio"
				aria-checked={game === 'pileup'}
				onclick={() => (game = 'pileup')}
			>
				<span class="art">
					<span class="tilt l"><Face card={{ kind: 'draw', color: 'green', n: 2 }} w={32} /></span>
					<span class="tilt m"><Face card={{ kind: 'draw', color: 'blue', n: 4 }} w={32} /></span>
					<span class="tilt r">
						<Face card={{ kind: 'wildDraw', color: null, n: 10 }} w={34} />
					</span>
				</span>
				<b>PILE-UP</b><small>Shed your hand. No mercy.</small>
			</button>
			<button
				class="game"
				class:on={game === 'peek'}
				role="radio"
				aria-checked={game === 'peek'}
				onclick={() => (game = 'peek')}
			>
				<span class="art">
					<span class="tilt l"><PCard card={null} w={32} /></span>
					<span class="tilt m"><PCard card={parseCard('Kh')} w={32} /></span>
					<span class="tilt r"><PCard card={null} w={34} /></span>
				</span>
				<b>PEEK</b><small>Lowest total wins.</small>
			</button>
		</div>

		{#if game === 'pileup'}
			<section>
				<label class="line">
					<span class="lbl">Pile-ups<small>Stack a draw card on a draw card</small></span>
					<Switch bind:checked={pileUps} />
				</label>
				<label class="line">
					<span class="lbl">
						7 swaps, 0 passes<small>Trade hands with someone, or everyone</small>
					</span>
					<Switch bind:checked={sevenZero} />
				</label>
				<label class="line">
					<span class="lbl">Spin: they pick<small>Whoever gets spun names the colour</small></span>
					<Switch bind:checked={spinVictimPicks} />
				</label>
				<div class="line">
					<span class="lbl">Out at<small>Hold this many cards and you're out</small></span>
					<div class="step">
						<button
							aria-label="Fewer cards"
							onclick={() => (outAt = step(outAt, -5, OUT_MIN, OUT_MAX))}
						>
							−
						</button>
						<span class="num">{outAt}</span>
						<button
							aria-label="More cards"
							onclick={() => (outAt = step(outAt, 5, OUT_MIN, OUT_MAX))}
						>
							+
						</button>
					</div>
				</div>
				<label class="line">
					<span class="lbl">Lock the door<small>Only people already in can join</small></span>
					<Switch bind:checked={locked} />
				</label>
			</section>
		{:else if game === 'peek'}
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
					<span class="lbl">Ante<small>Everyone puts this in each round</small></span>
					<div class="step">
						<button
							aria-label="Lower ante"
							onclick={() => (peekAnte = step(peekAnte, -5, 5, ANTE_MAX))}
						>
							−
						</button>
						<span class="num">{peekAnte}</span>
						<button
							aria-label="Raise ante"
							onclick={() => (peekAnte = step(peekAnte, 5, 5, ANTE_MAX))}
						>
							+
						</button>
					</div>
				</div>
				<label class="line">
					<span class="lbl">Lock the door<small>Only people already in can join</small></span>
					<Switch bind:checked={locked} />
				</label>
			</section>
		{:else}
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
						<button aria-label="Lower ante" onclick={() => (ante = step(ante, -5, 0, 50))}>
							−
						</button>
						<span class="num">{ante}</span>
						<button aria-label="Raise ante" onclick={() => (ante = step(ante, 5, 0, 50))}>+</button>
					</div>
				</div>
				<label class="line">
					<span class="lbl">Blinds<small>Two players post a forced bet instead</small></span>
					<Switch bind:checked={useBlinds} />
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
					<span class="lbl">
						Start at the flop<small>No betting until the first three cards are out</small>
					</span>
					<Switch bind:checked={skipPreflop} />
				</label>
				<label class="line">
					<span class="lbl">
						Show all cards<small>Every hand turns up at the end, folded or not</small>
					</span>
					<Switch bind:checked={showAll} />
				</label>
				<label class="line">
					<span class="lbl">Lock the door<small>Only people already in can join</small></span>
					<Switch bind:checked={locked} />
				</label>
			</section>
		{/if}

		{#if summary.length}
			<div class="summary">
				{#each summary as line, i (i)}<p>{line}</p>{/each}
			</div>
		{/if}

		<BottomBar>
			{#if problem}<p class="err">
					{problem === 'NO_FORCED_BET' ? 'Pick an ante or blinds.' : 'Check the settings.'}
				</p>{/if}
			<button class="btn-brass" disabled={!!problem || busy} onclick={() => create()}>
				{busy ? 'SETTING UP…' : 'OPEN THE TABLE'}
			</button>
		</BottomBar>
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
	.games {
		display: flex;
		gap: 10px;
	}
	.game {
		flex: 1;
		min-width: 0;
		padding: 10px 12px 12px;
		border-radius: 20px;
		text-align: left;
		color: #fff;
		background: rgba(24, 8, 30, 0.88);
		transition: box-shadow 0.2s;
	}
	.game.on {
		box-shadow:
			0 0 0 3px #ffcf4a,
			0 0 18px rgba(255, 200, 60, 0.35);
	}
	.game b {
		display: block;
		font: clamp(16px, 4.6vw, 19px) var(--font-chunky);
		letter-spacing: 0.6px;
	}
	.game small {
		display: block;
		font: 700 12px/1.2 var(--font-body);
		color: rgba(246, 234, 210, 0.7);
	}
	.art {
		display: flex;
		justify-content: center;
		align-items: flex-end;
		height: 58px;
		margin-bottom: 6px;
	}
	.tilt {
		margin: 0 -7px;
	}
	.tilt.l {
		rotate: -12deg;
	}
	.tilt.m {
		translate: 0 -4px;
	}
	.tilt.r {
		rotate: 10deg;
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
	.summary {
		padding: 0 6px;
	}
	.summary p {
		margin: 2px 0;
		font: 700 13px var(--font-body);
		color: rgba(255, 246, 230, 0.75);
	}
	.err {
		margin: 0;
		text-align: center;
		color: #ff8a96;
		font: 700 14px var(--font-body);
	}
</style>
