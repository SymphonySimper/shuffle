<script lang="ts">
	let {
		name,
		userId,
		photo = null,
		size = 54,
		flat = false
	}: {
		name: string;
		userId: string;
		photo?: string | null;
		size?: number;
		/** a thin rim and no drop shadow: avatars in a list or a row of faces */
		flat?: boolean;
	} = $props();

	const hue = $derived([...userId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));
	let broken = $state(false);
</script>

<!--
	Its look can be tuned from outside without reaching in: set --avatar-ring
	(rim colour) or --avatar-shadow on any element around it.
-->
<div
	class="avatar"
	class:flat
	style:width="{size}px"
	style:height="{size}px"
	style:font-size="{size * 0.42}px"
	style:background="linear-gradient(135deg, hsl({hue} 38% 42%), hsl({(hue + 40) % 360} 40% 16%))"
>
	{#if photo && !broken}
		<img
			src={photo}
			alt=""
			draggable="false"
			referrerpolicy="no-referrer"
			onerror={() => (broken = true)}
		/>
	{:else}
		{name.slice(0, 1).toUpperCase()}
	{/if}
</div>

<style>
	.avatar {
		position: relative;
		border-radius: 26%;
		border: 2.5px solid var(--avatar-ring, #fff);
		box-shadow: var(--avatar-shadow, 0 4px 0 rgba(0, 0, 0, 0.35), 0 8px 14px rgba(0, 0, 0, 0.4));
		display: grid;
		place-items: center;
		font-family: var(--font-chunky);
		color: rgba(255, 255, 255, 0.92);
		overflow: hidden;
	}
	.flat {
		flex: none;
		border-width: 2px;
		box-shadow: var(--avatar-shadow, none);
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
