<!--
	Your bar under the Pile-Up table: your avatar with how many cards you hold,
	the one move that isn't playing a card (DRAW, TAKE the pile-up, KEEP what you
	drew, the next round), or the four colours when you have one to name, and
	reactions. Between rounds a line over it says who's ready and when the deal comes.
-->
<script lang="ts">
	import { COLORS, type Color, type PileLegal } from '#lib/rules/client.ts';
	import Icon from '../kit/Icon.svelte';
	import Avatar from '../table/Avatar.svelte';
	import EmoteBubble from '../table/EmoteBubble.svelte';
	import EmotePicker from '../table/EmotePicker.svelte';
	import Shape from './Shape.svelte';

	let {
		name,
		userId,
		photo,
		count,
		outAt,
		legal,
		colors = false,
		swapping = false,
		between = null,
		status = null,
		away = false,
		out = false,
		busy = false,
		emote = null,
		onaction,
		oncolor,
		oncancel,
		onemote,
		face = $bindable()
	}: {
		name: string;
		userId: string;
		photo: string | null;
		count: number;
		outAt: number;
		legal: PileLegal | null;
		/** name a colour: for the wild card you picked, or the spin that hit you */
		colors?: boolean;
		/** choosing who a 7 swaps with */
		swapping?: boolean;
		/** between rounds: whether you've asked for the next one */
		between?: 'next' | 'ready' | null;
		/** between rounds: who's ready, and when the deal comes */
		status?: string | null;
		away?: boolean;
		/** knocked out of this round */
		out?: boolean;
		busy?: boolean;
		emote?: { id: string; char: string } | null;
		onaction: (kind: 'draw' | 'take' | 'keep' | 'skip' | 'return') => void;
		oncolor: (color: Color) => void;
		oncancel: () => void;
		onemote: (emote: string) => void;
		face?: HTMLElement;
	} = $props();

	let picking = $state(false);
</script>

<div class="bar">
	{#if status}<p class="status">{status}</p>{/if}
	<div class="row">
		<div class="me" class:turn={!!legal} class:knocked={out}>
			<span class="face" bind:this={face}>
				<Avatar {name} {userId} {photo} size={46} />
			</span>
			{#if out}
				<span class="count hot">OUT</span>
			{:else}
				<span
					class="count"
					class:warm={count >= outAt * 0.56}
					class:hot={count >= outAt * 0.8}
					aria-label="You hold {count}"
				>
					{count}
				</span>
			{/if}
			{#if emote}
				<span class="said">
					{#key emote.id}<EmoteBubble char={emote.char} />{/key}
				</span>
			{/if}
		</div>

		{#if colors}
			<div class="swatches">
				{#each COLORS as c (c)}
					<button class="swatch {c}" aria-label={c} disabled={busy} onclick={() => oncolor(c)}>
						<Shape color={c} size="28px" />
					</button>
				{/each}
			</div>
		{:else if swapping}
			<button class="btn-ghost act" onclick={oncancel}>CANCEL</button>
		{:else if legal?.take}
			<button class="btn-red act" disabled={busy} onclick={() => onaction('take')}>
				TAKE <span class="n">{legal.take}</span>
			</button>
		{:else if legal?.keep}
			<button class="btn-ghost act" disabled={busy} onclick={() => onaction('keep')}>
				KEEP IT
			</button>
		{:else if legal?.draw}
			<button
				class="act {legal.playable.length ? 'btn-ghost' : 'btn-brass'}"
				disabled={busy}
				onclick={() => onaction('draw')}
			>
				DRAW
			</button>
		{:else if away}
			<button class="btn-brass act" disabled={busy} onclick={() => onaction('return')}>
				I'M BACK
			</button>
		{:else if between}
			<button
				class="act {between === 'next' ? 'btn-green' : 'btn-ghost'}"
				disabled={busy || between === 'ready'}
				onclick={() => onaction('skip')}
			>
				{between === 'next' ? 'NEXT ROUND' : 'READY'}
			</button>
		{:else}
			<div class="spacer"></div>
		{/if}

		{#if !colors}
			<div class="emotes">
				{#if picking}
					<EmotePicker onpick={(k) => ((picking = false), onemote(k))} />
				{/if}
				<button class="round" aria-label="Emotes" onclick={() => (picking = !picking)}>
					<Icon name="smile" size={22} stroke={2.2} />
				</button>
			</div>
		{/if}
	</div>
</div>

<style>
	.bar {
		position: relative;
		isolation: isolate;
		width: 100%;
		max-width: var(--sheet);
		margin-inline: auto;
		padding: 16px 10px calc(20px + env(safe-area-inset-bottom));
	}
	.bar::before {
		content: '';
		position: absolute;
		inset: 0 auto 0 50%;
		width: 100vw;
		translate: -50% 0;
		z-index: -1;
		pointer-events: none;
		background: linear-gradient(180deg, rgba(20, 6, 26, 0), rgba(20, 6, 26, 0.94) 22px);
	}
	/* over the dock's top edge, so the table doesn't move when a round ends */
	.status {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 100%;
		margin: 0;
		text-align: center;
		font: 800 12px/1.2 var(--font-body);
		letter-spacing: 0.3px;
		color: rgba(255, 246, 230, 0.72);
	}
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.me {
		position: relative;
		flex: none;
		width: 58px;
		display: grid;
		place-items: center;
		--avatar-ring: #ffcf4a;
	}
	.me.turn {
		--avatar-ring: #fff;
	}
	.face {
		display: block;
	}
	.knocked .face {
		filter: grayscale(1) brightness(0.6);
	}
	.count {
		position: absolute;
		right: -6px;
		bottom: -6px;
		min-width: 26px;
		height: 26px;
		padding: 0 6px;
		border-radius: 13px;
		display: grid;
		place-items: center;
		font: 15px/1 var(--font-chunky);
		color: #fff;
		background: #2a1036;
		box-shadow: 0 0 0 2.5px rgba(20, 6, 26, 0.95);
	}
	.count.warm {
		color: #3a1d00;
		background: linear-gradient(#ffb43c, #e07a10);
	}
	.count.hot {
		color: #fff;
		background: linear-gradient(#ff5a6a, #d0213a);
	}
	.said {
		position: absolute;
		left: 40px;
		bottom: 44px;
	}
	.act {
		flex: 1;
		min-width: 0;
		height: 58px;
	}
	.n {
		display: inline-grid;
		place-items: center;
		min-width: 30px;
		height: 30px;
		padding: 0 6px;
		border-radius: 10px;
		background: rgba(0, 0, 0, 0.22);
		font-size: 18px;
	}
	.spacer {
		flex: 1;
		height: 58px;
	}
	.swatches {
		flex: 1;
		display: flex;
		gap: 8px;
	}
	.swatch {
		flex: 1;
		height: 58px;
		border-radius: 18px;
		display: grid;
		place-items: center;
		color: #fff;
		transition: transform 0.1s;
	}
	.swatch:active {
		transform: translateY(3px);
	}
	.swatch.red {
		background: linear-gradient(#ff6b78, #d0213a);
		box-shadow:
			0 6px 0 #7d1020,
			inset 0 3px 0 rgba(255, 255, 255, 0.3);
	}
	.swatch.gold {
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow:
			0 6px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.45);
	}
	.swatch.green {
		background: linear-gradient(#43dc90, #129252);
		box-shadow:
			0 6px 0 #0c5a33,
			inset 0 3px 0 rgba(255, 255, 255, 0.35);
	}
	.swatch.blue {
		background: linear-gradient(#62b0ff, #2a62d8);
		box-shadow:
			0 6px 0 #163a8a,
			inset 0 3px 0 rgba(255, 255, 255, 0.35);
	}
	.emotes {
		position: relative;
		flex: none;
	}
	.round {
		width: 50px;
		height: 50px;
		border-radius: 50%;
		display: grid;
		place-items: center;
		color: #fff;
		background: rgba(255, 255, 255, 0.1);
	}
</style>
