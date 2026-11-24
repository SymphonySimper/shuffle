<!-- Asks before moving you: one table at a time, so starting or joining another leaves this one. -->
<script lang="ts">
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
	<div class="felt"><span>{from}</span></div>
	<p>
		{#if playing}
			You're still in a game at <b>{from}</b>. Leaving folds your hand and gives up your seat; your
			chips still count when that game ends.
		{:else}
			You're waiting at <b>{from}</b>. You can only sit at one table at a time.
		{/if}
	</p>
	<div class="buttons">
		<button class="yes" class:red={playing} disabled={busy} onclick={onconfirm}>
			{busy ? 'MOVING…' : `LEAVE ${from} & ${action}`}
		</button>
		<a class="stay" href={`/t/${from}`}>Back to {from}</a>
	</div>
</Sheet>

<style>
	.felt {
		width: 120px;
		height: 72px;
		margin: 8px auto 14px;
		border-radius: 999px;
		display: grid;
		place-items: center;
		background: url(/art/felt.webp) center / 100% 100%;
		box-shadow:
			0 0 0 4px #5a3418,
			0 0 0 5.5px #12040a,
			inset 0 0 14px rgba(0, 0, 0, 0.55);
	}
	.felt span {
		font: 21px var(--font-chunky);
		letter-spacing: 3px;
		margin-right: -3px;
		color: rgba(255, 215, 106, 0.92);
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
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
	.yes {
		height: 58px;
		border-radius: 18px;
		font: 20px var(--font-chunky);
		letter-spacing: 0.8px;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow:
			0 5px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.5);
	}
	.yes.red {
		color: #fff;
		background: linear-gradient(#ff5a6a, #d0213a);
		box-shadow: 0 5px 0 #7d1020;
	}
	.yes:disabled {
		opacity: 0.6;
	}
	.stay {
		height: 50px;
		border-radius: 16px;
		display: grid;
		place-items: center;
		font: 17px var(--font-chunky);
		letter-spacing: 0.4px;
		color: #fff;
		background: rgba(255, 255, 255, 0.1);
		text-decoration: none;
	}
</style>
