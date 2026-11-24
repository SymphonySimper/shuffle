<!-- Asks before moving you: one table at a time, so starting or joining another leaves this one. -->
<script lang="ts">
	import CodeSign from './kit/CodeSign.svelte';
	import Sheet from './kit/Sheet.svelte';

	let {
		from,
		playing,
		action,
		busy = false,
		onconfirm,
		onclose
	}: {
		/** The code of the table you are at now. */
		from: string;
		/** Seated in a game still running there. */
		playing: boolean;
		/** What the yes button does: "OPEN THIS ONE", "JOIN THIS ONE". */
		action: string;
		busy?: boolean;
		onconfirm: () => void;
		onclose: () => void;
	} = $props();
</script>

<Sheet title="Leave your table?" {onclose}>
	<div class="sign"><CodeSign code={from} size={14} /></div>
	<p>
		{#if playing}
			You're still in a game at <b>{from}</b>. Leaving folds your hand and gives up your seat; your
			chips still count when that game ends.
		{:else}
			You're waiting at <b>{from}</b>. You can only sit at one table at a time.
		{/if}
	</p>
	<div class="buttons">
		<button class={[playing ? 'btn-red' : 'btn-brass', 'yes']} disabled={busy} onclick={onconfirm}>
			{busy ? 'MOVING…' : `LEAVE ${from} & ${action}`}
		</button>
		<a class="btn-ghost" href={`/t/${from}`}>BACK TO {from}</a>
	</div>
</Sheet>

<style>
	.sign {
		display: flex;
		justify-content: center;
		margin: 6px 0 16px;
	}
	p {
		margin: 0 4px 18px;
		text-align: center;
		font: 700 15px/1.4 var(--font-body);
		color: rgba(255, 255, 255, 0.78);
	}
	p b {
		color: #ffcf4a;
		letter-spacing: 1px;
	}
	.buttons {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	/* the label names both tables, so it runs a size smaller than other big buttons */
	.yes {
		font-size: 20px;
		letter-spacing: 0.8px;
	}
</style>
