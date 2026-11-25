<!--
	Dev only: the wait screen on its own.
	/dev/loading?label=Finding%20the%20table…&only=orbit   (riffle | overhand | cuts | spring | orbit)
-->
<script lang="ts">
	import { page } from '$app/state';
	import Loading from '#lib/ui/Loading.svelte';
	import type { ShuffleName } from '#lib/ui/shuffles.ts';

	const q = page.url.searchParams;
</script>

<main class="lounge">
	<Loading
		label={q.get('label') ?? undefined}
		only={(q.get('only') as ShuffleName | null) ?? undefined}
	/>
</main>

<style>
	main {
		display: flex;
	}
</style>
