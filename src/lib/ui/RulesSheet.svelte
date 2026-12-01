<script lang="ts">
	import {
		DEALER_NAME,
		IDLE_END_MS,
		INTEREST_PERCENT,
		loanCap,
		minBet,
		startingStack,
		type Settings
	} from '#lib/rules/client.ts';
	import HandRankings from './kit/HandRankings.svelte';
	import Sheet from './kit/Sheet.svelte';
	import TrayChip from './kit/TrayChip.svelte';
	import PCard from './table/PCard.svelte';

	let {
		settings,
		tab = 'hands',
		onclose
	}: { settings: Settings; tab?: 'hands' | 'rules'; onclose: () => void } = $props();
	let current = $state<'hands' | 'rules'>('hands');
	$effect(() => {
		current = tab;
	});
	const STREETS = [
		{ name: 'Deal', note: '2 each, face down', shown: 0 },
		{ name: 'Flop', note: '3 shared', shown: 3 },
		{ name: 'Turn', note: '1 more', shown: 4 },
		{ name: 'River', note: 'last one', shown: 5 }
	];
	const BOARD = [12 + 13 * 3, 7 + 13 * 2, 2, 7 + 13, 0 + 13 * 3];
</script>

<Sheet title="Rules" {onclose}>
	{#snippet toolbar()}
		<div class="tabs">
			<button class:on={current === 'hands'} onclick={() => (current = 'hands')}>HANDS</button>
			<button class:on={current === 'rules'} onclick={() => (current = 'rules')}>RULES</button>
		</div>
	{/snippet}

	<div class="panes">
		<div
			class="pane"
			class:off={current !== 'hands'}
			aria-hidden={current !== 'hands'}
			inert={current !== 'hands'}
			data-dir="left"
		>
			<HandRankings />
			<p class="foot">Best five of your two + the five on the table. Ties split the pot.</p>
		</div>
		<div
			class="pane"
			class:off={current !== 'rules'}
			aria-hidden={current !== 'rules'}
			inert={current !== 'rules'}
			data-dir="right"
		>
			<section>
				<h3>A hand</h3>
				<div class="streets">
					{#each STREETS as s (s.name)}
						<div class="street">
							<div class="mini">
								{#if s.shown === 0}
									<PCard card={null} w={16} /><PCard card={null} w={16} />
								{:else}
									{#each { length: s.shown } as _, i (i)}<PCard card={BOARD[i]!} w={16} />{/each}
								{/if}
							</div>
							<b>{s.name}</b><small>{s.note}</small>
						</div>
					{/each}
				</div>
				<p>
					A betting round after each{settings.skipPreflop ? ' from the flop on' : ''}. Last one in,
					or the best hand at the end, wins.
				</p>
				<p>
					Same hand? The rest of the best five (the kickers) decide. All five the same splits the
					pot.
				</p>
				<p>
					The <span class="puck">D</span> puck marks the button: betting starts with the player after
					it, and it moves one seat each hand.
				</p>
			</section>

			<section>
				<h3>Your turn</h3>
				<div class="acts">
					<div><span class="pill fold">FOLD</span>give up</div>
					<div><span class="pill call">CHECK</span>pass, no bet yet</div>
					<div><span class="pill call">CALL</span>match the bet</div>
					<div><span class="pill raise">RAISE</span>bet more</div>
				</div>
				<p>
					Hold your cards to peek; flick them away to fold. Bet or Raise opens the bet sheet: pick
					an amount or tap chips, and {DEALER_NAME} makes change.
				</p>
			</section>

			<section>
				<h3>This table</h3>
				<div class="facts">
					<span><TrayChip d={50} size={18} />{startingStack(settings)} each</span>
					<span>{settings.ante ? `Ante ${settings.ante}` : 'No ante'}</span>
					<span>
						{settings.blinds
							? `Blinds ${settings.blinds.small}/${settings.blinds.big}`
							: 'No blinds'}
					</span>
					<span>Min bet {minBet(settings)}</span>
					{#if settings.skipPreflop}<span>Starts at the flop</span>{/if}
				</div>
				<p>A raise is at least the size of the last bet or raise.</p>
			</section>

			<section class="two">
				<div>
					<h3>Loans</h3>
					<ul>
						<li>Broke? Borrow up to {loanCap(settings)} between hands, every time</li>
						<li>{INTEREST_PERCENT}% a hand</li>
						<li>Half of each win's profit pays it back</li>
					</ul>
				</div>
				<div>
					<h3>Votes</h3>
					<ul>
						<li>Kick, skip (60 s wait), end, lock</li>
						<li>Passes at over half yes, or more yes than no at 60 s</li>
						<li>Next hand: once half tap it, the rest get 60 s</li>
						<li>The next hand waits while an end vote is open</li>
						<li>Ends itself after {IDLE_END_MS / 3_600_000} h idle</li>
					</ul>
				</div>
			</section>
		</div>
	</div>
</Sheet>

<style>
	.puck {
		display: inline-block;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: #fff;
		color: #1a0f14;
		font: 11px/18px var(--font-chunky);
		text-align: center;
		box-shadow: 0 2px 0 #b6a789;
	}
	.panes {
		display: grid;
	}
	.pane {
		grid-area: 1 / 1;
		transition:
			opacity 0.2s ease,
			transform 0.24s ease,
			visibility 0s linear 0s;
	}
	.pane.off {
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		transition:
			opacity 0.2s ease,
			transform 0.24s ease,
			visibility 0s linear 0.24s;
	}
	.pane.off[data-dir='left'] {
		transform: translateX(-16px);
	}
	.pane.off[data-dir='right'] {
		transform: translateX(16px);
	}
	.tabs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px;
		padding: 4px;
		border-radius: 14px;
		background: rgba(0, 0, 0, 0.3);
	}
	.tabs button {
		padding: 8px 0;
		border-radius: 10px;
		font: 15px var(--font-chunky);
		letter-spacing: 0.5px;
		color: rgba(255, 255, 255, 0.6);
		background: none;
		border: 0;
	}
	.tabs button.on {
		background: #ffcf4a;
		color: #3a1d00;
	}
	section {
		padding: 10px 12px;
		margin-bottom: 8px;
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.05);
	}
	h3 {
		margin: 0 0 6px;
		font: 16px var(--font-chunky);
		color: #ffcf4a;
		letter-spacing: 0.3px;
	}
	p {
		margin: 6px 0 0;
		font: 600 12.5px/1.4 var(--font-body);
		color: rgba(255, 246, 230, 0.75);
	}
	.streets {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 6px;
	}
	.street {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
		padding: 6px 2px;
		border-radius: 10px;
		background: rgba(0, 0, 0, 0.2);
	}
	.mini {
		display: flex;
		gap: 1px;
		height: 23px;
		align-items: center;
	}
	.street b {
		font: 13px var(--font-chunky);
		color: #fff;
	}
	.street small {
		font: 700 10px var(--font-body);
		color: rgba(255, 255, 255, 0.6);
		text-align: center;
	}
	.acts {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px 10px;
		font: 700 12.5px var(--font-body);
		color: rgba(255, 246, 230, 0.85);
	}
	.acts div {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.pill {
		width: 58px;
		text-align: center;
		padding: 4px 0;
		border-radius: 9px;
		font: 12px var(--font-chunky);
		flex: none;
	}
	.pill.fold {
		color: #ff8a96;
		background: rgba(216, 31, 54, 0.22);
	}
	.pill.call {
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
	}
	.pill.raise {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
	}
	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.facts span {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 10px;
		border-radius: 999px;
		font: 13px var(--font-chunky);
		letter-spacing: 0.3px;
		color: #fff;
		background: rgba(0, 0, 0, 0.25);
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
		font: 600 12px/1.3 var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	li {
		position: relative;
		padding-left: 13px;
	}
	li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.5em;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: #ffcf4a;
	}
	.foot {
		margin-top: 10px;
		text-align: center;
		color: rgba(255, 255, 255, 0.55);
	}
</style>
