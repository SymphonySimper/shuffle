<!--
	A full screen that tells you something instead of showing a page: an error,
	a table you can't get into, a new version, a browser that can't sign in.
	Telly floats in the lounge with a face that fits, over a heading, a line of
	text and the way(s) on. Every such screen uses this, so they all look alike.
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import { Dealer } from '../table/dealer.svelte';
	import type { Face } from '../table/faces';
	import Tv from '../table/Tv.svelte';

	let {
		face = 'idle',
		title,
		text,
		foot,
		children
	}: {
		/** Telly's face: cry when something broke, meh when it simply isn't there. */
		face?: Face;
		title: string;
		text?: string;
		/** Small print under the buttons (an error code). */
		foot?: string;
		/** The buttons, biggest first: btn-brass for the way on, btn-ghost for the way out. */
		children?: Snippet;
	} = $props();

	const dealer = new Dealer(() => quality.low);
	$effect(() => dealer.show(face));
	onMount(() => dealer.start());
</script>

<main class="lounge min-h-dvh">
	<div class="col">
		<div class="box">
			<div class="stage"><Tv {dealer} /></div>
		</div>
		<h1>{title}</h1>
		{#if text}<p>{text}</p>{/if}
		{#if children}<div class="actions">{@render children()}</div>{/if}
		{#if foot}<small>{foot}</small>{/if}
	</div>
</main>

<style>
	.col {
		position: relative;
		z-index: 1;
		max-width: 420px;
		min-height: 100dvh;
		margin: 0 auto;
		padding: 24px 16px calc(24px + env(safe-area-inset-bottom));
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}
	/* the TV's stage is 412 wide; only its middle has the TV. Tall enough that the
	   TV's floor shadow lands in the gap under it, not on the heading. */
	.box {
		position: relative;
		width: 220px;
		height: 250px;
	}
	.stage {
		position: absolute;
		top: -30px;
		left: 50%;
		width: 412px;
		height: 200px;
		margin-left: -206px;
		transform: scale(1.45);
		transform-origin: 50% 0;
	}
	h1 {
		margin: 0;
		font: 32px/1.05 var(--font-chunky);
		letter-spacing: 0.5px;
		color: #ffcf4a;
		text-shadow: 0 3px 0 #a8650a;
		text-wrap: balance;
	}
	p {
		margin: 12px 0 0;
		max-width: 300px;
		font: 700 16px/1.4 var(--font-body);
		color: rgba(255, 246, 230, 0.8);
		text-wrap: pretty;
	}
	.actions {
		width: 100%;
		max-width: 320px;
		margin-top: 28px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	small {
		margin-top: 22px;
		font: 700 12px var(--font-body);
		letter-spacing: 1px;
		text-transform: uppercase;
		color: rgba(255, 255, 255, 0.35);
	}
</style>
