<!-- A player's square tile: their Google photo, or their initial on a colour picked from their id. -->
<script lang="ts">
	let {
		name,
		userId,
		photo = null,
		size = 54
	}: { name: string; userId: string; photo?: string | null; size?: number } = $props();

	const hue = $derived([...userId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));
	let broken = $state(false);
</script>

<div
	class="avatar"
	style:width="{size}px"
	style:height="{size}px"
	style:font-size="{size * 0.42}px"
	style:background="linear-gradient(135deg, hsl({hue} 38% 42%), hsl({(hue + 40) % 360} 40% 16%))"
>
	{#if photo && !broken}
		<img src={photo} alt="" referrerpolicy="no-referrer" onerror={() => (broken = true)} />
	{:else}
		{name.slice(0, 1).toUpperCase()}
	{/if}
</div>

<style>
	.avatar {
		position: relative;
		border-radius: 26%;
		border: 2.5px solid #fff;
		box-shadow:
			0 4px 0 rgba(0, 0, 0, 0.35),
			0 8px 14px rgba(0, 0, 0, 0.4);
		display: grid;
		place-items: center;
		font-family: var(--font-chunky);
		color: rgba(255, 255, 255, 0.92);
		overflow: hidden;
	}
	.avatar::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, rgba(255, 255, 255, 0.1), transparent 30%);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
