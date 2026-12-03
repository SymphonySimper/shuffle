<!--
	Your power's plate: the table steps back and a plate slides up over its
	bottom half, with the players you can reach along its top. The one picked
	has their four on the plate (`children`), each over the one of yours with
	the same number. Taps outside the plate do nothing.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cubicIn, cubicOut } from 'svelte/easing';
	import { quality } from '#lib/client/quality.svelte.ts';
	import { fadeIn, fadeOut } from '../motion';
	import Avatar from '../table/Avatar.svelte';
	import { STAGE_W } from '../table/geometry';
	import { mineAt, MINE_W, PLATE_TABS_Y, PLATE_TOP } from './geometry';

	let {
		box,
		hint,
		who,
		on,
		onpick,
		children
	}: {
		/** the whole box around the stage, in the stage's units */
		box: { left: number; top: number; width: number; height: number };
		hint: string;
		who: { userId: string; name: string; photo: string | null }[];
		on: string;
		/** null while the pick is settled (after you've looked) */
		onpick: ((userId: string) => void) | null;
		/** the picked one's four, riding up with the plate */
		children: Snippet;
	} = $props();

	/** up behind the page's top bar too, which sits over the table */
	const OVER_TOP = 300;
	const gap = $derived(Math.min(78, (STAGE_W - 24) / Math.max(1, who.length)));
	const tabX = (i: number) => STAGE_W / 2 + (i - (who.length - 1) / 2) * gap;

	function slide(_: Element, { back }: { back: boolean }) {
		return {
			duration: quality.low ? 0 : back ? 200 : 280,
			easing: back ? cubicIn : cubicOut,
			css: (t: number) => `transform: translateY(${((1 - t) * 340).toFixed(1)}px)`
		};
	}
</script>

<div class="layer">
	<div
		class="dim"
		style:left="{box.left}px"
		style:top="{box.top - OVER_TOP}px"
		style:width="{box.width}px"
		style:height="{box.height + OVER_TOP}px"
		in:fadeIn
		out:fadeOut
	></div>
	<div class="plate" in:slide={{ back: false }} out:slide={{ back: true }}>
		<div
			class="sheet"
			style:left="{box.left}px"
			style:top="{PLATE_TOP}px"
			style:width="{box.width}px"
			style:height="{box.top + box.height - PLATE_TOP}px"
		></div>
		{#each who as p, i (p.userId)}
			<button
				class="who"
				class:on={p.userId === on}
				style:left="{tabX(i)}px"
				style:top="{PLATE_TABS_Y}px"
				style:--w="{gap - 4}px"
				aria-label="{p.name}'s cards"
				aria-pressed={p.userId === on}
				disabled={!onpick}
				onclick={() => onpick?.(p.userId)}
			>
				<Avatar name={p.name} userId={p.userId} photo={p.photo} size={36} flat />
				<span class="name">{p.name}</span>
			</button>
		{/each}
		<span class="you" style:top="{mineAt(0)[1] - MINE_W * 0.7 - 12}px">YOU</span>
		{@render children()}
	</div>
	<p class="hint" style:top="{PLATE_TOP - 24}px" in:fadeIn out:fadeOut>{hint}</p>
</div>

<style>
	.layer {
		position: absolute;
		inset: 0;
		z-index: 3;
	}
	.dim {
		position: absolute;
		background: rgba(10, 0, 16, 0.5);
		pointer-events: auto;
	}
	.plate {
		position: absolute;
		inset: 0;
	}
	.sheet {
		position: absolute;
		border-radius: 24px 24px 0 0;
		background: #18081e;
		box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.5);
		pointer-events: auto;
	}
	.sheet::before {
		content: '';
		position: absolute;
		left: 50%;
		top: 8px;
		width: 44px;
		height: 5px;
		margin-left: -22px;
		border-radius: 3px;
		background: rgba(255, 240, 220, 0.22);
	}
	.who {
		position: absolute;
		translate: -50% -18px;
		width: var(--w);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
		padding: 0;
		border: 0;
		background: none;
		pointer-events: auto;
		cursor: pointer;
		opacity: 0.55;
		color: #f6e7c8;
		--avatar-ring: rgba(255, 246, 230, 0.35);
		transition: opacity 0.15s;
	}
	.who.on {
		opacity: 1;
		color: #ffcf4a;
		--avatar-ring: #ffd23a;
		--avatar-shadow: 0 0 14px 3px rgba(255, 205, 60, 0.6);
	}
	.who:disabled {
		cursor: default;
	}
	.name {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 12px/1.1 var(--font-chunky);
		letter-spacing: 0.4px;
	}
	.you {
		position: absolute;
		left: 18px;
		translate: 0 -50%;
		font: 12px/1 var(--font-chunky);
		letter-spacing: 1px;
		color: rgba(246, 231, 200, 0.55);
	}
	.hint {
		position: absolute;
		left: 50%;
		translate: -50% -50%;
		margin: 0;
		padding: 6px 16px;
		border-radius: 16px;
		background: rgba(18, 6, 26, 0.9);
		font: 13px/1.2 var(--font-chunky);
		letter-spacing: 1px;
		color: #ffcf4a;
		white-space: nowrap;
	}
</style>
