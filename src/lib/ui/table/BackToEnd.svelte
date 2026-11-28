<!-- After SEE TABLE, in every game: the trophy in the table's corner brings the round-end screen back. -->
<script lang="ts">
	import Icon from '../kit/Icon.svelte';
	import { fadeIn } from '../motion';

	let { onclick }: { onclick: () => void } = $props();
</script>

<button class="btn-ghost back" aria-label="Back to the results" {onclick} in:fadeIn>
	<Icon name="trophy" size={28} stroke={2.2} />
</button>

<style>
	.back {
		position: absolute;
		z-index: 5;
		top: 10px;
		right: 12px;
		width: 64px;
		padding: 0;
	}
</style>
