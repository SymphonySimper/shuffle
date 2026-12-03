<!--
	The bar under a table that has no bet sheet (Pile-Up, Peek): you on the
	left, the game's move in the middle, reactions on the right, fading up out
	of the bottom edge to edge. A line over it (`status`) says who's ready and
	when the deal comes, without moving the table.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../kit/Icon.svelte';
	import EmotePicker from './EmotePicker.svelte';

	let {
		status = null,
		turn = false,
		onemote = null,
		who,
		children,
		over
	}: {
		status?: string | null;
		/** your turn: your ring goes white */
		turn?: boolean;
		/** null: no reactions button (the move needs the room) */
		onemote?: ((emote: string) => void) | null;
		/** you: your avatar and what you hold */
		who: Snippet;
		children: Snippet;
		/** anything that covers the bar from below (a sheet) */
		over?: Snippet;
	} = $props();

	let picking = $state(false);
</script>

<div class="bar">
	{#if status}<p class="status">{status}</p>{/if}
	<div class="row">
		<div class="me" class:turn>{@render who()}</div>
		{@render children()}
		{#if onemote}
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
	{@render over?.()}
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
	.me {
		position: relative;
		flex: none;
		width: 58px;
		display: grid;
		place-items: center;
		--avatar-ring: #ffcf4a;
	}
	.turn {
		--avatar-ring: #fff;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 8px;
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
