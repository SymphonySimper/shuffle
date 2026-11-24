<!--
	When a screen fails to load: Telly looks sorry (T_T), or unimpressed (-_-)
	when the page simply isn't there. A failed load is usually a stale or
	half-fetched bundle, so "Try again" reloads the page rather than re-running
	a client navigation.
-->
<script lang="ts">
	import { page } from '$app/state';
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import Notice from '#lib/ui/kit/Notice.svelte';

	const missing = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{missing ? 'Not found' : 'Something went wrong'} · shuffle</title>
</svelte:head>

{#if missing}
	<Notice
		face="meh"
		title="Nothing at this table"
		text="{DEALER_NAME} looked under every chair. This page isn't here."
		foot="Error {page.status}"
	>
		<a class="btn-brass" href="/">GO HOME</a>
	</Notice>
{:else}
	<Notice
		face="cry"
		title="{DEALER_NAME} dropped the deck"
		text="Something went wrong loading this screen. A reload usually sorts it out."
		foot="Error {page.status}"
	>
		<button class="btn-brass" onclick={() => location.reload()}>TRY AGAIN</button>
		<a class="btn-ghost" href="/">GO HOME</a>
	</Notice>
{/if}
