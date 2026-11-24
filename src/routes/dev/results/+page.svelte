<!--
	Dev only: the game-over results on their own.
	/dev/results?n=4   (2 to 8 players; &house flips the nets so the dealer wins)
-->
<script lang="ts">
	import { page } from '$app/state';
	import Sheet from '#lib/ui/kit/Sheet.svelte';
	import Results, { type ResultRow } from '#lib/ui/Results.svelte';

	const NAMES = ['Bilal', 'Chitra', 'Dev', 'Esha', 'Farah', 'Gopal', 'Hari', 'Isha'];
	const NETS = [420, 180, -60, -150, -200, 40, -90, 10];
	const flip = page.url.searchParams.has('house') ? -1 : 1;
	const n = Math.min(8, Math.max(2, Number(page.url.searchParams.get('n') ?? 4)));
	const players: ResultRow[] = NAMES.slice(0, n).map((name, i) => ({
		userId: `p${i}`,
		name,
		avatar: null,
		stack: 360 + flip * NETS[i]!,
		debt: 0,
		net: flip * NETS[i]!
	}));
</script>

<main class="lounge min-h-dvh">
	<Sheet title="Game over" onclose={() => {}}><Results {players} /></Sheet>
</main>
