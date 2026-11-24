<!--
	A table code on a little walnut-framed LED sign: the same amber dot matrix as
	the dealer TV's face. Sized by `size` (its font size; the sign is about 9.4
	by 4.6 of those), so one design serves the game rows, home and the lobby.
-->
<script lang="ts">
	import { dots, GLYPH_H } from './dotFont';

	let {
		code,
		size = 12,
		vt = null,
		dim = false
	}: {
		/** Null shows a dark screen (a table whose code we no longer know). */
		code: string | null;
		size?: number;
		/** View-transition name, so the sign can glide between screens. */
		vt?: string | null;
		/** Lit dots at half strength, for placeholders. */
		dim?: boolean;
	} = $props();

	const text = $derived((code ?? '').padEnd(5).slice(0, Math.max(5, code?.length ?? 0)));
	const grid = $derived(dots(text));
	const on = $derived(grid.filter((d) => d.on));
	const off = $derived(grid.filter((d) => !d.on));
	const w = $derived(text.length * 6 - 1);
</script>

<span
	class="sign"
	class:dim
	style:font-size="{size}px"
	style:view-transition-name={vt}
	role="img"
	aria-label={code ? `Table code ${code}` : 'Table code unknown'}
>
	<span class="screen">
		<svg viewBox="-0.5 -0.5 {w + 1} {GLYPH_H + 1}" aria-hidden="true">
			<g class="off">
				{#each off as d, i (i)}<circle cx={d.x + 0.5} cy={d.y + 0.5} r="0.36" />{/each}
			</g>
			<g class="on">
				{#each on as d, i (i)}<circle cx={d.x + 0.5} cy={d.y + 0.5} r="0.4" />{/each}
			</g>
		</svg>
	</span>
</span>

<style>
	.sign {
		flex: none;
		display: block;
		width: 9.4em;
		height: 4.6em;
		padding: 0.45em;
		border-radius: 0.9em;
		background: url(/art/wood.webp) center / cover;
		box-shadow:
			inset 0 0 0 0.12em rgba(255, 210, 140, 0.25),
			inset 0 0 0 0.3em rgba(40, 16, 4, 0.5),
			0 0.25em 0 #2a1406,
			0 0.5em 0.9em rgba(0, 0, 0, 0.45);
	}
	.screen {
		width: 100%;
		height: 100%;
		border-radius: 0.5em;
		display: grid;
		place-items: center;
		background: radial-gradient(ellipse at 50% 40%, #2a1406, #120703 80%);
		box-shadow:
			inset 0 0 0 0.1em #c9a043,
			inset 0 0.2em 0.6em rgba(0, 0, 0, 0.8);
	}
	svg {
		width: 84%;
		overflow: visible;
	}
	.off {
		fill: rgba(255, 191, 60, 0.08);
	}
	.on {
		fill: #ffc54a;
		filter: drop-shadow(0 0 0.3px rgba(255, 175, 40, 0.95));
	}
	.dim .on {
		opacity: 0.4;
	}
</style>
