<!--
	When a screen fails to load: Telly floats in the lounge looking sorry (T_T),
	or unimpressed (-_-) when the page simply isn't there, with a way out.
	A failed load is usually a stale or half-fetched bundle, so "Try again"
	reloads the page rather than re-running a client navigation.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { quality } from '#lib/client/quality.svelte.ts';
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import { Dealer } from '#lib/ui/table/dealer.svelte.ts';
	import Tv from '#lib/ui/table/Tv.svelte';

	const missing = $derived(page.status === 404);
	const title = $derived(missing ? 'Nothing at this table' : `${DEALER_NAME} dropped the deck`);
	const text = $derived(
		missing
			? `${DEALER_NAME} looked under every chair. This page isn't here.`
			: 'Something went wrong loading this screen. A reload usually sorts it out.'
	);

	const dealer = new Dealer(() => quality.low);
	$effect(() => dealer.show(missing ? 'meh' : 'cry'));
	onMount(() => dealer.start());
</script>

<svelte:head>
	<title>{missing ? 'Not found' : 'Something went wrong'} · shuffle</title>
</svelte:head>

<main class="lounge min-h-dvh">
	<div class="col">
		<div class="box">
			<div class="stage"><Tv {dealer} /></div>
		</div>
		<h1>{title}</h1>
		<p>{text}</p>
		<div class="actions">
			{#if !missing}
				<button class="btn-brass go" onclick={() => location.reload()}>TRY AGAIN</button>
			{/if}
			<a class={[missing ? 'btn-brass' : 'btn-ghost', 'go']} href="/">BACK TO THE LOBBY</a>
		</div>
		<small>Error {page.status}</small>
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
		max-width: 300px;
		margin-top: 28px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.go {
		display: block;
		padding: 14px 20px;
		font-size: 20px;
		letter-spacing: 1px;
		text-align: center;
	}
	small {
		margin-top: 22px;
		font: 700 12px var(--font-body);
		letter-spacing: 1px;
		text-transform: uppercase;
		color: rgba(255, 255, 255, 0.35);
	}
</style>
