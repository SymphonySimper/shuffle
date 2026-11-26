<!--
	The table itself, tilted away from you: a wooden rail round green felt.
	All in: the felt goes casino red with one gold line.
	What lies on the felt goes in `lying`: drawn flat above the table, each
	thing in a table/Lie (or placed with `project`, like ChipPile), so the
	tilted table stays one picture the phone just moves. `children` go inside
	the 3D table, in felt coordinates: only for what covers the whole felt
	(Pile-Up's direction arrows), as each one is a layer redrawn every frame.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import {
		ORIGIN_X,
		ORIGIN_Y,
		PERSPECTIVE,
		TABLE_CENTRE,
		TABLE_SCALE,
		TABLE_TOP,
		TH,
		TILT_DEG,
		TW
	} from './geometry';

	let {
		red = false,
		children,
		lying
	}: { red?: boolean; children?: Snippet; lying?: Snippet } = $props();
</script>

<div
	class="scene"
	style:perspective="{PERSPECTIVE}px"
	style:perspective-origin="{ORIGIN_X}px {ORIGIN_Y}px"
	style:transform-origin="{TABLE_CENTRE[0]}px {TABLE_CENTRE[1]}px"
	style:transform="scale({TABLE_SCALE})"
>
	<div
		class="tabletop"
		class:deep={!!children}
		style:top="{TABLE_TOP}px"
		style:width="{TW}px"
		style:height="{TH}px"
		style:margin="{-TH / 2}px 0 0 {-TW / 2}px"
		style:transform="rotateX({TILT_DEG}deg)"
	>
		<div class="rail"></div>
		<div class="velvet" class:red class:calm={quality.low}>
			<div class="redfelt"></div>
			<div class="inlay"></div>
		</div>
		{#if children}<div class="plane">{@render children()}</div>{/if}
	</div>
</div>
{#if lying}<div class="lying">{@render lying()}</div>{/if}

<style>
	.scene {
		position: absolute;
		inset: 0;
	}
	.tabletop {
		position: absolute;
		left: 50%;
	}
	.deep {
		transform-style: preserve-3d;
	}
	.rail {
		position: absolute;
		inset: -24px;
		border-radius: 184px;
		background:
			linear-gradient(
				180deg,
				rgba(255, 226, 180, 0.22),
				rgba(255, 226, 180, 0) 22%,
				rgba(0, 0, 0, 0) 70%,
				rgba(0, 0, 0, 0.35)
			),
			url(/art/wood.webp) center / 300px 300px;
		box-shadow:
			0 40px 70px rgba(0, 0, 0, 0.75),
			0 0 0 2px #12040a,
			inset 0 3px 0 rgba(255, 217, 138, 0.55),
			inset 0 -10px 18px rgba(0, 0, 0, 0.5);
	}
	.rail::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 184px;
		box-shadow:
			inset 0 0 0 1.5px rgba(255, 220, 170, 0.35),
			inset 0 0 0 23.5px rgba(20, 8, 0, 0.5);
	}
	.velvet {
		position: absolute;
		inset: 0;
		border-radius: 160px;
		background: url(/art/felt.webp) center / 100% 100%;
	}
	.velvet::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 2px #0a2a1a,
			inset 0 0 36px rgba(0, 0, 0, 0.65);
	}
	.redfelt,
	.inlay {
		position: absolute;
		opacity: 0;
		transition: opacity 0.6s ease;
	}
	.redfelt {
		inset: 0;
		border-radius: inherit;
		isolation: isolate;
		background: radial-gradient(ellipse 70% 60% at 50% 45%, #b3122a 0%, #8a0c20 45%, #5a0614 100%);
	}
	.redfelt::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		background: url(/art/felt.webp) center / 100% 100%;
		mix-blend-mode: luminosity;
		opacity: 0.55;
	}
	.inlay {
		inset: 22px;
		border-radius: 140px;
		border: 2px solid rgba(255, 210, 110, 0.85);
		box-shadow:
			0 0 0 5px rgba(255, 207, 74, 0.12),
			inset 0 0 0 5px rgba(255, 207, 74, 0.12);
	}
	.red .redfelt {
		opacity: 1;
		transition: opacity 1.2s ease 0.5s;
	}
	.red .inlay {
		opacity: 1;
		transition: opacity 0.8s ease 1.3s;
	}
	.calm .redfelt,
	.calm .inlay {
		transition: none;
	}
	.plane {
		position: absolute;
		inset: 0;
		transform-style: preserve-3d;
	}
	.lying {
		position: absolute;
		inset: 0;
		isolation: isolate;
		pointer-events: none;
	}
</style>
