<!--
	After you flick your cards: do you really fold? `FoldAsk.ask()` opens it and
	resolves with the answer; losing your turn while it is open answers no.
-->
<script lang="ts" module>
	export class FoldAsk {
		pending = $state<((yes: boolean) => void) | null>(null);
		ask = () => new Promise<boolean>((yes) => (this.pending = yes));
		answer(yes: boolean) {
			this.pending?.(yes);
			this.pending = null;
		}
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { DEALER_NAME } from '#lib/rules/client.ts';
	import LeaveSheet from '../kit/LeaveSheet.svelte';

	let { asking, legal }: { asking: FoldAsk; legal: { canCheck: boolean } | null } = $props();
	$effect(() => {
		if (!legal) untrack(() => asking.answer(false));
	});
</script>

{#if asking.pending}
	<LeaveSheet
		title="FOLD YOUR HAND?"
		text={legal?.canCheck
			? 'Checking is free: you could stay in for nothing.'
			: `Your cards go back to ${DEALER_NAME}, and what you bet stays in the pot.`}
		label="FOLD"
		icon="close"
		onleave={() => asking.answer(true)}
		onclose={() => asking.answer(false)}
	/>
{/if}
