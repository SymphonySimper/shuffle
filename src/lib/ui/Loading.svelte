<!--
	The wait screen: the dealer TV hovers over a deck and shuffles it with its
	beam while its screen counts the loading dots. Each round is a different
	shuffle (riffle, overhand, cuts, spring, a spinning ring; see shuffles.ts),
	never the same one twice running. It fades in after a beat so a quick load
	never flashes it. Low effects: no beam, no bob, the deck sits still; the
	dots still count.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import type { ShuffleName } from './shuffles';
	import BeamLayer from './table/BeamLayer.svelte';
	import { Dealer, TV_PIVOT } from './table/dealer.svelte';
	import type { Face } from './table/faces';
	import type { Pt } from './table/geometry';
	import ShuffleDeck from './table/ShuffleDeck.svelte';
	import Tv from './table/Tv.svelte';

	let {
		label = 'Shuffling…',
		only
	}: {
		label?: string;
		/** Dev: play just this shuffle. */
		only?: ShuffleName;
	} = $props();

	const H = 290;
	/** The stage is drawn a bit larger than the table's TV. */
	const S = 1.3;
	/** Where the deck sits on the stage, under the TV. */
	const DECK: Pt = [TV_PIVOT[0], 232];
	const dealer = new Dealer(() => quality.low);
	let deck: { aim: () => Pt; cards: () => Element[] } | null = null;

	onMount(() => {
		const stop = dealer.start();
		const dots: Face[] = ['load1', 'load2', 'load3', 'load3'];
		let i = 0;
		const counter = setInterval(() => dealer.show(dots[i++ % dots.length]!), 320);
		dealer.show('load1');
		// reach for the deck once the screen has faded in
		let beam: ReturnType<Dealer['grab']> = null;
		const reach = setTimeout(() => {
			if (!deck) return;
			const { aim, cards } = deck;
			beam = dealer.grab(aim, { quiet: true, halo: 10, power: 0.6, hold: cards });
		}, 350);
		return () => {
			clearInterval(counter);
			clearTimeout(reach);
			dealer.release(beam);
			stop();
		};
	});
</script>

<div class="loading" role="status" aria-live="polite">
	<div class="box" style:height="{H * S}px">
		<div class="stage" style:height="{H}px" style:transform="scale({S})">
			{#if !quality.low}<div
					class="pad"
					style:left="{DECK[0]}px"
					style:top="{DECK[1]}px"
				></div>{/if}
			<ShuffleDeck
				at={DECK}
				loop
				still={quality.low}
				{only}
				onready={(d) => (deck = d)}
				onlook={(x) => dealer.look(DECK[0] + (x - DECK[0]) * 3)}
			/>
			<BeamLayer {dealer} height={H} scale={S} />
			<Tv {dealer} />
		</div>
	</div>
	<p>{label}</p>
</div>

<style>
	.loading {
		flex: 1;
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		overflow: clip;
		animation: in 0.3s ease-out 0.15s both;
	}
	@keyframes in {
		from {
			opacity: 0;
		}
	}
	/* the stage is 412 wide like the table's; only its middle has anything in it */
	.box {
		position: relative;
		width: 200px;
		margin-top: -60px;
	}
	.stage {
		position: absolute;
		top: 0;
		left: 50%;
		width: 412px;
		margin-left: -206px;
		transform-origin: 50% 0;
	}
	/* a soft pool of the beam's light on the floor under the deck */
	.pad {
		position: absolute;
		margin: 18px 0 0 -60px;
		width: 120px;
		height: 26px;
		border-radius: 50%;
		background: radial-gradient(closest-side, rgba(255, 191, 60, 0.28), rgba(255, 191, 60, 0));
	}
	p {
		margin: 0;
		font: 19px var(--font-chunky);
		letter-spacing: 0.5px;
		color: rgba(255, 228, 190, 0.8);
		text-shadow: 0 2px 6px rgba(20, 0, 30, 0.5);
	}
</style>
