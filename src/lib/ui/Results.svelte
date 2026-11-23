<script lang="ts">
	import type { PublicView } from '#lib/rules/client.ts';
	let { view }: { view: PublicView } = $props();
	const rows = $derived(
		view.players
			.map((p) => ({
				name: p.name,
				stack: p.stackValue,
				debt: p.debt,
				net: p.stackValue - view.startingStack - p.debt
			}))
			.sort((a, b) => b.net - a.net)
	);
	const dealerNet = $derived(-rows.reduce((a, r) => a + r.net, 0));
	const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
</script>

<section class="panel w-full">
	<h2 class="mb-2 font-display text-xl text-lamp">Last game</h2>
	<table class="w-full text-sm">
		<thead class="text-left text-ink/50">
			<tr>
				<th>Player</th><th class="text-right">Chips</th><th class="text-right">Owes</th><th
					class="text-right"
				>
					Net
				</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as r, i (r.name + i)}
				<tr>
					<td>{i === 0 && r.net > 0 ? '👑 ' : ''}{r.name}</td>
					<td class="text-right font-mono">{r.stack}</td>
					<td class="text-right font-mono">{r.debt || ''}</td>
					<td
						class="text-right font-mono"
						class:text-lamp={r.net > 0}
						class:text-cherry={r.net < 0}
					>
						{sign(r.net)}
					</td>
				</tr>
			{/each}
			<tr class="border-t border-brass/20">
				<td>The Dealer {dealerNet > 0 ? '(loan shark)' : dealerNet < 0 ? '(got stiffed)' : ''}</td>
				<td></td><td></td>
				<td
					class="text-right font-mono"
					class:text-lamp={dealerNet > 0}
					class:text-cherry={dealerNet < 0}
				>
					{sign(dealerNet)}
				</td>
			</tr>
		</tbody>
	</table>
</section>
