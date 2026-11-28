<script lang="ts">
	import { goto } from '$app/navigation';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { ticking } from '#lib/client/clock.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
	import { SKIP_WAIT_MS } from '#lib/rules/client.ts';
	import LeaveSheet, { type LeaveFrom } from '../kit/LeaveSheet.svelte';
	import MenuSheet from '../kit/MenuSheet.svelte';
	import Tile from '../kit/Tile.svelte';
	import Avatar from './Avatar.svelte';

	/** What the menu needs from either game's table view. */
	interface MenuView {
		phase: string;
		toAct: string | null;
		turnNo: number;
		turnStartedAt: number;
		players: {
			userId: string;
			name: string;
			seat: number | null;
			status: string;
			debt?: number;
			inHand?: boolean;
			folded?: boolean;
		}[];
	}

	let {
		roomId,
		code,
		locked,
		view,
		meId,
		avatars,
		canBorrow,
		loans = true,
		target = null,
		inLobby = false,
		isCreator = false,
		seated = false,
		showAll = null,
		onclose
	}: {
		roomId: Id<'rooms'>;
		code: string;
		locked: boolean;
		view: MenuView | null;
		meId: string;
		avatars: Map<string, string | null>;
		canBorrow: boolean;
		/** the game has Telly's loans (poker) */
		loans?: boolean;
		target?: string | null;
		inLobby?: boolean;
		isCreator?: boolean;
		/** has a seat at the table (in the lobby too) */
		seated?: boolean;
		/** poker: the host's switch to show every hand at the end (null in other games) */
		showAll?: boolean | null;
		onclose: () => void;
	} = $props();
	async function setLock() {
		onclose();
		await call(api.rooms.setLock, { roomId, locked: !locked });
	}
	async function flipShowAll() {
		onclose();
		const on = !showAll;
		if ((await call(api.rooms.setShowAll, { roomId, showAll: on })) !== null)
			toast(on ? 'Every hand shows at the end' : 'Only hands that reach a showdown show', {
				kind: 'info'
			});
	}

	const me = $derived(view?.players.find((p) => p.userId === meId && p.seat !== null) ?? null);
	const others = $derived(
		view?.players.filter(
			(p) => p.seat !== null && p.userId !== meId && p.status !== 'left' && p.status !== 'kicked'
		) ?? []
	);
	let voting = $state<'kick' | 'skip' | null>(null);
	let showVotes = $state(false);
	$effect(() => {
		if (target) {
			showVotes = true;
			voting = 'kick';
		}
	});
	const clock = ticking(1000);
	const skippable = (userId: string) =>
		view?.toAct === userId && clock.now - (view?.turnStartedAt ?? 0) >= SKIP_WAIT_MS;
	/** why nobody can be picked to skip yet, or who can */
	const skipHint = $derived.by(() => {
		const on = others.find((p) => p.userId === view?.toAct);
		if (view?.toAct === meId) return "It's your turn, so there's nobody to skip.";
		if (!on) return "Skip is for whoever's turn it is. Nobody's on the clock right now.";
		const left = Math.ceil((SKIP_WAIT_MS - (clock.now - view!.turnStartedAt)) / 1000);
		return left > 0
			? `${on.name} gets a minute to play first. You can vote to skip them in ${left} s.`
			: `${on.name} has had a minute. Tap them to vote to skip their turn.`;
	});

	async function vote(
		type: 'kick' | 'skip' | 'end' | 'lock' | 'unlock',
		who: string | null = null
	) {
		onclose();
		await call(api.votes.call, { roomId, type, target: who as Id<'users'> | null });
	}
	async function act(kind: 'sitOut' | 'return') {
		onclose();
		if (view) await call(api.games.act, { roomId, turnNo: view.turnNo, intent: { kind } as never });
	}
	async function invite() {
		const url = `${location.origin}/t/${code}`;
		try {
			if (navigator.share)
				await navigator.share({ title: 'Pull up a chair', text: `Table ${code}`, url });
			else await navigator.clipboard.writeText(url);
		} catch {}
		onclose();
	}
	let asking = $state(false);
	let leaving = $state(false);
	const leaveFrom: LeaveFrom = $derived(
		inLobby
			? 'lobby'
			: !me
				? 'watching'
				: view && view.phase !== 'between' && view.phase !== 'ended' && me.inHand && !me.folded
					? 'hand'
					: 'seat'
	);
	async function leave() {
		leaving = true;
		try {
			await call(api.rooms.leaveRoom, { roomId });
		} finally {
			leaving = false;
		}
		onclose();
		goto('/');
	}
</script>

{#if asking}
	<LeaveSheet
		from={leaveFrom}
		text={inLobby && !seated ? "You'll leave this table's lobby." : undefined}
		busy={leaving}
		onleave={leave}
		{onclose}
	/>
{:else}
	<MenuSheet label="Table menu" {onclose}>
		{#snippet tiles()}
			{#if inLobby}
				{#if isCreator}
					<Tile icon={locked ? 'unlock' : 'lock'} onclick={setLock}>
						{locked ? 'Unlock door' : 'Lock door'}
					</Tile>
				{/if}
			{:else}
				<Tile
					icon="vote"
					on={showVotes}
					onclick={() => ((showVotes = !showVotes), (voting = null))}
				>
					Vote
				</Tile>
				{#if loans}
					<Tile icon="coins" disabled={!canBorrow} onclick={onclose}>
						{me?.debt ? `Owe ${me.debt}` : 'Loan'}
					</Tile>
				{/if}
				<Tile
					icon="pause"
					disabled={!me}
					onclick={() => act(me?.status === 'sitting_out' ? 'return' : 'sitOut')}
				>
					{me?.status === 'sitting_out' ? "I'm back" : 'Sit out'}
				</Tile>
				<Tile icon="share" onclick={invite}>Invite</Tile>
			{/if}
			{#if isCreator && showAll !== null}
				<Tile icon="watch" on={showAll} onclick={flipShowAll}>
					{showAll ? 'All shown' : 'Show all'}
				</Tile>
			{/if}
			<Tile icon="leave" red onclick={() => (asking = true)}>Leave</Tile>
		{/snippet}

		{#if showVotes}
			<div class="sub">
				<button class:on={voting === 'kick'} onclick={() => (voting = 'kick')}>KICK</button>
				<button class:on={voting === 'skip'} onclick={() => (voting = 'skip')}>SKIP</button>
				<button onclick={() => vote('end')}>END</button>
				<button onclick={() => vote(locked ? 'unlock' : 'lock')}>
					{locked ? 'UNLOCK' : 'LOCK'}
				</button>
			</div>
			{#if voting}
				<div class="people">
					{#each others as p (p.userId)}
						{@const ok = voting === 'kick' || skippable(p.userId)}
						<button
							class="person"
							class:pick={p.userId === target}
							disabled={!ok}
							onclick={() => vote(voting!, p.userId)}
						>
							<Avatar
								name={p.name}
								userId={p.userId}
								photo={avatars.get(p.userId) ?? null}
								size={40}
							/>
							<span>{p.name}</span>
						</button>
					{/each}
				</div>
				{#if voting === 'skip'}<p class="why">{skipHint}</p>{/if}
			{/if}
		{/if}
	</MenuSheet>
{/if}

<style>
	.sub {
		margin-top: 12px;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
	}
	.sub button {
		padding: 9px 0;
		border-radius: 12px;
		font: 14px var(--font-chunky);
		letter-spacing: 0.4px;
		color: #fff;
		background: rgba(255, 255, 255, 0.06);
	}
	.sub button.on {
		background: rgba(255, 207, 74, 0.16);
		color: #ffcf4a;
	}
	.people {
		display: flex;
		gap: 10px;
		overflow-x: auto;
		/* room for the picked ring, which the scroll box would clip */
		margin: 8px -4px 0;
		padding: 4px 4px 8px;
	}
	.person {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		background: none;
		border: 0;
		color: #fff;
		font: 800 11px var(--font-body);
	}
	.person:disabled {
		opacity: 0.3;
	}
	.person.pick {
		--avatar-shadow: 0 0 0 3px #ffcf4a;
	}
	.why {
		margin: 2px 2px 0;
		font: 700 13px/1.35 var(--font-body);
		color: rgba(255, 246, 230, 0.78);
	}
</style>
