<!-- Peek: a player's rounds won, as a little gold crown badge. -->
<script lang="ts">
	let { n }: { n: number } = $props();
</script>

<span class="wins" aria-label="{n} {n === 1 ? 'round' : 'rounds'} won">
	<svg viewBox="0 0 26 22" aria-hidden="true"><path d="M2 7l6 5 5-9 5 9 6-5-2.5 13h-17z" /></svg>{n}
</span>

<style>
	.wins {
		display: inline-flex;
		align-items: center;
		gap: 2px;
		padding: 2px 5px 1px 4px;
		border-radius: 9px;
		background: linear-gradient(#ffd85a, #f2b22a);
		color: #3a1c00;
		font: 13px/1 var(--font-chunky);
		box-shadow: 0 2px 0 #a8650a;
		white-space: nowrap;
	}
	svg {
		width: 13px;
		height: 11px;
		fill: currentColor;
	}
</style>
