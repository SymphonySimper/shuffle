<script lang="ts">
	let { denom, size = 28 }: { denom: number; size?: number } = $props();
	const COLORS: Record<number, [string, string]> = {
		5: ['#c8443a', '#f6ead2'],
		10: ['#2f6db5', '#f6ead2'],
		25: ['#2f8a4e', '#f6ead2'],
		50: ['#2a2230', '#d4a93c']
	};
	const [base, edge] = $derived(COLORS[denom] ?? ['#777', '#eee']);
</script>

<span
	class="chip"
	style:--base={base}
	style:--edge={edge}
	style:width="{size}px"
	style:height="{size}px"
	style:font-size="{size * 0.36}px"
>
	{denom}
</span>

<style>
	.chip {
		display: inline-grid;
		place-items: center;
		flex: none;
		border-radius: 9999px;
		color: var(--edge);
		font-weight: 800;
		background:
			radial-gradient(circle, var(--base) 52%, transparent 53%),
			repeating-conic-gradient(var(--edge) 0 15deg, var(--base) 15deg 45deg);
		box-shadow:
			inset 0 0 0 2px rgba(0, 0, 0, 0.35),
			0 2px 0 rgba(0, 0, 0, 0.5);
	}
</style>
