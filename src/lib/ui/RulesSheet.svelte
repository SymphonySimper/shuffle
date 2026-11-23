<!-- Rules in two tabs: the hand rankings, and how this table plays. -->
<script lang="ts">
	import { rulesSummary, type Settings } from '#lib/rules/client.ts';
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
	const sections = $derived(rulesSummary(settings));
	const line = (title: string) => sections.find((s) => s.title === title)?.lines ?? [];
	const STREETS = [
		{ name: 'Deal', note: 'Two cards each, face down', shown: 0 },
		{ name: 'Flop', note: 'Three shared cards', shown: 3 },
		{ name: 'Turn', note: 'A fourth', shown: 4 },
		{ name: 'River', note: 'A fifth, then showdown', shown: 5 }
	];
	const BOARD = [12 + 13 * 3, 7 + 13 * 2, 2, 7 + 13, 0 + 13 * 3];
</script>

<Sheet title={current === 'hands' ? 'Hand rankings' : 'How to play'} {onclose}>
	<div class="tabs">
		<button class:on={current === 'hands'} onclick={() => (current = 'hands')}>HANDS</button>
		<button class:on={current === 'rules'} onclick={() => (current = 'rules')}>RULES</button>
	</div>

	{#if current === 'hands'}
		<HandRankings />
		<p class="foot">
			Best five cards from your two plus the five on the table. Ties split the pot.
		</p>
	{:else}
		<section>
			<h3>A hand, start to finish</h3>
			<div class="streets">
				{#each STREETS as s (s.name)}
					<div class="street">
						<div class="mini">
							{#if s.shown === 0}
								<PCard card={null} w={22} /><PCard card={null} w={22} />
							{:else}
								{#each { length: 5 } as _, i (i)}
									{#if i < s.shown}<PCard card={BOARD[i]!} w={22} />{:else}<span class="gap"
										></span>{/if}
								{/each}
							{/if}
						</div>
						<b>{s.name}</b><small>{s.note}</small>
					</div>
				{/each}
			</div>
			<p>
				Everyone gets a turn to bet after each step. Last one standing, or the best hand at the end,
				takes the pot.
			</p>
		</section>

		<section>
			<h3>On your turn</h3>
			<div class="acts">
				<div><span class="pill fold">FOLD</span>Give up this hand.</div>
				<div><span class="pill call">CHECK</span>Pass, when nobody has bet.</div>
				<div><span class="pill call">CALL</span>Match the bet in front of you.</div>
				<div><span class="pill raise">RAISE</span>Bet more. Everyone has to answer.</div>
			</div>
			<p>Hold your face-down cards to peek at them. Let go and they hide again.</p>
		</section>

		<section>
			<h3>Chips and change</h3>
			<div class="chips">
				<TrayChip d={5} size={34} /><TrayChip d={10} size={34} /><TrayChip
					d={25}
					size={34}
				/><TrayChip d={50} size={34} />
			</div>
			<p>
				Tap or flick chips from your tray to throw them in; tap one on the felt to take it back.
				Throw more than you owe and the dealer gives change: a 50 for a 45 call gets 5 back.
			</p>
		</section>

		<section>
			<h3>This table</h3>
			{#each line('This table') as l (l)}<p>{l}</p>{/each}
		</section>

		<section>
			<h3>Loans</h3>
			{#each line('Loans') as l (l)}<p>{l}</p>{/each}
		</section>

		<section>
			<h3>Votes</h3>
			{#each line('Votes') as l (l)}<p>{l}</p>{/each}
		</section>
	{/if}
</Sheet>

<style>
	.tabs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 6px;
		padding: 4px;
		margin-bottom: 14px;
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
		padding: 12px 14px;
		margin-bottom: 12px;
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.05);
		border: 1.5px solid rgba(255, 255, 255, 0.08);
	}
	h3 {
		margin: 0 0 8px;
		font: 18px var(--font-chunky);
		color: #ffcf4a;
		letter-spacing: 0.3px;
	}
	p {
		margin: 6px 0 0;
		font: 600 13.5px/1.45 var(--font-body);
		color: rgba(255, 246, 230, 0.85);
	}
	.streets {
		display: grid;
		gap: 8px;
	}
	.street {
		display: grid;
		grid-template-columns: 132px 52px 1fr;
		align-items: center;
		gap: 8px;
	}
	.mini {
		display: flex;
		gap: 3px;
	}
	.gap {
		width: 22px;
		height: 31px;
		border-radius: 4px;
		border: 1.5px dashed rgba(255, 230, 160, 0.3);
	}
	.street b {
		font: 15px var(--font-chunky);
	}
	.street small {
		font: 700 12px var(--font-body);
		color: rgba(255, 255, 255, 0.65);
	}
	.acts {
		display: grid;
		gap: 8px;
		font: 600 13.5px var(--font-body);
		color: rgba(255, 246, 230, 0.85);
	}
	.acts div {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.pill {
		width: 74px;
		text-align: center;
		padding: 5px 0;
		border-radius: 10px;
		font: 14px var(--font-chunky);
		flex: none;
	}
	.pill.fold {
		color: #ff8a96;
		border: 1.5px solid rgba(255, 110, 125, 0.7);
		background: rgba(216, 31, 54, 0.18);
	}
	.pill.call {
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
	}
	.pill.raise {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
	}
	.chips {
		display: flex;
		gap: 10px;
	}
	.foot {
		margin-top: 12px;
		text-align: center;
		color: rgba(255, 255, 255, 0.6);
	}
</style>
