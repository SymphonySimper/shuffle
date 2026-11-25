<!-- A row of overlapping faces, with "+N" for the ones left out. -->
<script lang="ts">
	import Avatar from '../table/Avatar.svelte';

	let {
		people,
		size = 26,
		more = 0
	}: {
		people: { userId: string; name: string; photo: string | null }[];
		size?: number;
		/** how many more there are than `people` shows */
		more?: number;
	} = $props();
</script>

<span class="faces" style:--overlap="{-Math.round(size * 0.3)}px">
	{#each people as p (p.userId)}
		<span class="face"><Avatar name={p.name} userId={p.userId} photo={p.photo} {size} flat /></span>
	{/each}
	{#if more > 0}<em>+{more}</em>{/if}
</span>

<style>
	.faces {
		flex: none;
		display: flex;
		align-items: center;
	}
	.face + .face {
		margin-left: var(--overlap);
	}
	em {
		margin-left: 6px;
		font: 13px var(--font-chunky);
		font-style: normal;
		color: rgba(255, 255, 255, 0.7);
	}
</style>
