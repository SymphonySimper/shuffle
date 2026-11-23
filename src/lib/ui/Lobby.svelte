<script lang="ts">
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { MAX_SEATS, startingStack, type Settings } from '#lib/rules/client.ts';
	import Dealer from './Dealer.svelte';

	interface Member {
		userId: string;
		name: string;
		avatar: string | null;
		seat: number | null;
		ready: boolean;
	}
	let {
		roomId,
		code,
		settings,
		locked,
		seedReady,
		members,
		me,
		onrules
	}: {
		roomId: Id<'rooms'>;
		code: string;
		settings: Settings;
		locked: boolean;
		seedReady: boolean;
		members: Member[];
		me: { userId: string; seat: number | null; ready: boolean; isCreator: boolean };
		onrules: () => void;
	} = $props();

	const bySeat = $derived(new Map(members.filter((m) => m.seat !== null).map((m) => [m.seat!, m])));
	const seated = $derived(members.filter((m) => m.seat !== null));
	const notReady = $derived(seated.filter((m) => !m.ready).length);

	async function share() {
		const url = `${location.origin}/t/${code}`;
		if (navigator.share)
			await navigator
				.share({ title: 'shuffle', text: `Pull up a chair: ${code}`, url })
				.catch(() => {});
		else {
			await navigator.clipboard?.writeText(url);
			toast('Link copied');
		}
	}
</script>

<div class="flex flex-col items-center gap-4">
	<Dealer pose={seedReady ? 'shuffle' : 'idle'} size={110} />
	<button class="panel flex flex-col items-center px-6 py-3" onclick={share}>
		<span class="text-xs text-ink/60">Table code · tap to share</span>
		<span class="font-mono text-4xl tracking-[0.3em] text-lamp">{code}</span>
	</button>
	<p class="text-sm text-ink/60">
		{startingStack(settings)} chips each · {settings.blinds
			? `blinds ${settings.blinds.small}/${settings.blinds.big}`
			: `ante ${settings.ante}`}{locked ? ' · door locked' : ''}
	</p>

	<div class="grid w-full grid-cols-4 gap-2">
		{#each { length: MAX_SEATS } as _, seat (seat)}
			{@const m = bySeat.get(seat)}
			<button
				class="flex aspect-square flex-col items-center justify-center rounded-2xl border text-xs"
				class:border-lamp={m?.userId === me.userId}
				class:border-brass={!!m && m.userId !== me.userId}
				class:border-ink={!m}
				class:opacity-60={!m}
				disabled={!!m}
				onclick={() => call(api.rooms.takeSeat, { roomId, seat })}
			>
				{#if m}
					{#if m.avatar}<img
							src={m.avatar}
							alt=""
							class="size-8 rounded-full"
							referrerpolicy="no-referrer"
						/>{:else}<span class="text-lg">🙂</span>{/if}
					<span class="max-w-full truncate px-1">{m.name}</span>
					<span class={m.ready ? 'text-lamp' : 'text-ink/40'}>{m.ready ? 'Ready' : '…'}</span>
				{:else}
					<span class="text-ink/50">Sit</span>
				{/if}
			</button>
		{/each}
	</div>

	{#if me.seat !== null}
		<button
			class={me.ready ? 'btn-ghost w-full' : 'btn-brass w-full py-3 text-lg'}
			disabled={!seedReady}
			onclick={() => call(api.rooms.setReady, { roomId, ready: !me.ready })}
		>
			{!seedReady ? 'The dealer is unwrapping a fresh deck…' : me.ready ? 'Not ready' : "I'm ready"}
		</button>
		<p class="text-xs text-ink/50">
			{seated.length < 2
				? 'Need at least two players.'
				: notReady > 0
					? `Waiting on ${notReady} to get ready.`
					: 'Dealing…'}
		</p>
	{:else}
		<p class="text-sm text-ink/60">Pick a seat to play, or just watch.</p>
	{/if}

	<div class="flex flex-wrap justify-center gap-2">
		<button class="btn-ghost text-sm" onclick={onrules}>Rules</button>
		{#if me.isCreator}
			<button
				class="btn-ghost text-sm"
				onclick={() => call(api.rooms.setLock, { roomId, locked: !locked })}
			>
				{locked ? 'Unlock door' : 'Lock door'}
			</button>
		{/if}
		{#if me.seat !== null}
			<button class="btn-ghost text-sm" onclick={() => call(api.rooms.standUp, { roomId })}>
				Stand up
			</button>
		{/if}
	</div>
	{#if members.some((m) => m.seat === null)}
		<p class="text-xs text-ink/50">
			Watching: {members
				.filter((m) => m.seat === null)
				.map((m) => m.name)
				.join(', ')}
		</p>
	{/if}
</div>
