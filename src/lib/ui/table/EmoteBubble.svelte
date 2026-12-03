<!--
	A reaction someone sent, in a speech bubble; its tail points down-left at
	them. The parent places it.
-->
<script lang="ts">
	import { driftOut, popIn } from '../motion';

	let { char }: { char: string } = $props();
</script>

<span class="bubble" in:popIn out:driftOut>{char}</span>

<style>
	.bubble {
		position: relative;
		display: block;
		padding: 4px 8px;
		border-radius: 14px;
		background: #fff;
		font-size: 24px;
		line-height: 1;
		box-shadow: 0 3px 0 rgba(0, 0, 0, 0.3);
		transform: rotate(-5deg);
		pointer-events: none;
	}
	.bubble::after {
		content: '';
		position: absolute;
		/* up into the bubble, behind the emoji, so no shadow shows at the join */
		z-index: -1;
		left: 11px;
		bottom: -7px;
		border: 7px solid transparent;
		border-top: 10px solid #fff;
		border-bottom: 0;
	}
</style>
