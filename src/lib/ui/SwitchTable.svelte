<script lang="ts">
	import CodeSign from './kit/CodeSign.svelte';
	import LeaveSheet from './kit/LeaveSheet.svelte';

	let {
		from,
		playing,
		action,
		busy = false,
		onconfirm,
		onclose
	}: {
		from: string;
		playing: boolean;
		action: string;
		busy?: boolean;
		onconfirm: () => void;
		onclose: () => void;
	} = $props();
</script>

<LeaveSheet
	title="LEAVE YOUR TABLE?"
	text={playing
		? "You're still in a game there. Leaving folds your hand and gives up your seat; your chips still count when that game ends."
		: "You're waiting there. You can only sit at one table at a time."}
	label={busy ? 'MOVING…' : `LEAVE & ${action}`}
	{busy}
	onleave={onconfirm}
	{onclose}
>
	<CodeSign code={from} size={14} />
	{#snippet stay()}
		<a class="btn-ghost" href={`/t/${from}`}>BACK TO MY TABLE</a>
	{/snippet}
</LeaveSheet>
