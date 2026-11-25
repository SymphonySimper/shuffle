<!-- Signed out: a fan of cards and a few chips over the name. -->
<script lang="ts">
	import TrayChip from '../kit/TrayChip.svelte';
	import PCard from '../table/PCard.svelte';

	const ACE_SPADES = 3 * 13 + 12;
	const KING_HEARTS = 2 * 13 + 11;
</script>

<div class="hero" aria-hidden="true">
	<div class="fan">
		<div class="c c1"><PCard card={null} w={74} /></div>
		<div class="c c2"><PCard card={KING_HEARTS} w={74} /></div>
		<div class="c c3"><PCard card={ACE_SPADES} w={74} /></div>
	</div>
	<div class="chips">
		<span class="k1"><TrayChip d={50} size={40} /></span>
		<span class="k2"><TrayChip d={25} size={40} /></span>
		<span class="k3"><TrayChip d={5} size={40} /></span>
	</div>
</div>

<style>
	.hero {
		position: relative;
		width: 220px;
		height: 170px;
	}
	@media (max-height: 700px) {
		.hero {
			scale: 0.72;
			margin-block: -24px;
		}
	}
	@media (max-height: 560px) {
		.hero {
			display: none;
		}
	}
	.fan {
		position: absolute;
		left: 50%;
		top: 0;
	}
	.c {
		position: absolute;
		transform-origin: 50% 120%;
		left: -37px;
	}
	.c1 {
		transform: rotate(-16deg);
	}
	.c2 {
		transform: rotate(-2deg) translateY(-6px);
	}
	.c3 {
		transform: rotate(13deg);
		animation: wiggle 3.2s ease-in-out infinite;
	}
	.chips {
		position: absolute;
		left: 50%;
		bottom: 0;
	}
	.chips span {
		position: absolute;
	}
	.k1 {
		left: -76px;
		bottom: 4px;
		transform: rotate(-12deg);
	}
	.k2 {
		left: 36px;
		bottom: 10px;
		transform: rotate(10deg);
	}
	.k3 {
		left: 56px;
		bottom: -6px;
		transform: rotate(-20deg);
	}
	@keyframes wiggle {
		50% {
			transform: rotate(16deg) translateY(-3px);
		}
	}
</style>
