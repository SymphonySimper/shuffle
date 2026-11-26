<!-- The pot's total, glowing on the felt; it jumps when chips land in it. -->
<script lang="ts">
	import { gsap } from 'gsap';
	import { untrack } from 'svelte';
	import { quality } from '#lib/client/quality.svelte.ts';
	import Num from '../kit/Num.svelte';
	import { POT_LABEL } from './geometry';
	import { playOnGpu } from './gpu';
	import Lie from './Lie.svelte';

	let { value }: { value: number } = $props();

	let el = $state<HTMLElement>();
	const jump = gsap.parseEase('elastic.out(1,.45)');
	let was = 0;
	$effect(() => {
		const v = value;
		untrack(() => {
			if (v > was && was > 0 && el && !quality.low)
				playOnGpu(el, (t) => ({ transform: `scale(${(1.16 - 0.16 * jump(t)).toFixed(4)})` }), 600);
			was = v;
		});
	});
</script>

<Lie u={POT_LABEL[0]} v={POT_LABEL[1]}>
	<div class="pot"><span bind:this={el}><Num {value} /></span></div>
</Lie>

<style>
	.pot {
		position: absolute;
		left: 0;
		top: 0;
		transform: translate(-50%, -50%);
		color: #ffd76a;
		font: 60px/1 var(--font-chunky);
		letter-spacing: 2px;
		white-space: nowrap;
		text-shadow:
			0 0 10px rgba(255, 200, 80, 0.75),
			0 0 26px rgba(255, 170, 40, 0.45),
			0 3px 0 rgba(90, 50, 0, 0.5);
	}
	span {
		display: inline-block;
	}
</style>
