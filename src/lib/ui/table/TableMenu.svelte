<!-- The ☰ sheet: votes, loan, sit out, rules, invite, leave. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { quality, setLowEffects } from '#lib/client/quality.svelte.ts';
	import { setMuted, sound } from '#lib/client/sound.svelte.ts';
	import { SKIP_WAIT_MS, type PublicView } from '#lib/rules/client.ts';
	import Avatar from './Avatar.svelte';

	let {
		roomId,
		code,
		locked,
		view,
		meId,
		avatars,
		canBorrow,
		target = null,
		inLobby = false,
		isCreator = false,
		onclose
	}: {
		roomId: Id<'rooms'>;
		code: string;
		locked: boolean;
		view: PublicView | null;
		meId: string;
		avatars: Map<string, string | null>;
		canBorrow: boolean;
		/** Opened from a seat: preselect that player for kick/skip. */
		target?: string | null;
		/** Before the game: only the creator's lock, invite-free (the code is on the felt), leave. */
		inLobby?: boolean;
		isCreator?: boolean;
		onclose: () => void;
	} = $props();
	async function setLock() {
		onclose();
		await call(api.rooms.setLock, { roomId, locked: !locked });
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
	const skippable = (userId: string) =>
		view?.toAct === userId && Date.now() - (view?.turnStartedAt ?? 0) >= SKIP_WAIT_MS;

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
		} catch {
			/* dismissed */
		}
		onclose();
	}
	async function leave() {
		onclose();
		if (me) await call(api.rooms.standUp, { roomId });
		goto('/');
	}
</script>

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="menu" role="dialog" aria-label="Table menu">
	<div class="grab"></div>
	<div class="grid">
		{#if inLobby}
			{#if isCreator}
				<button class="tile" onclick={setLock}>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<rect x="5" y="11" width="14" height="10" rx="2" /><path
							d={locked ? 'M8 11V7a4 4 0 0 1 8 0' : 'M8 11V7a4 4 0 0 1 7.5-2'}
						/>
					</svg>{locked ? 'Unlock door' : 'Lock door'}
				</button>
			{/if}
		{:else}
			<button
				class="tile"
				class:on={showVotes}
				onclick={() => ((showVotes = !showVotes), (voting = null))}
			>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M9 11l3 3 8-8" /><path
						d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"
					/>
				</svg>Vote
			</button>
			<button class="tile" disabled={!canBorrow} onclick={onclose}>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<ellipse cx="12" cy="6" rx="7" ry="3" /><path
						d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"
					/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
				</svg>{me && me.debt > 0 ? `Owe ${me.debt}` : 'Loan'}
			</button>
			<button
				class="tile"
				disabled={!me}
				onclick={() => act(me?.status === 'sitting_out' ? 'return' : 'sitOut')}
			>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<circle cx="12" cy="12" r="9" /><path d="M10 9v6M14 9v6" />
				</svg>{me?.status === 'sitting_out' ? "I'm back" : 'Sit out'}
			</button>
			<button class="tile" onclick={invite}>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5" />
				</svg>Invite
			</button>
		{/if}
		<button class="tile red" onclick={leave}>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
			</svg>Leave
		</button>
	</div>

	{#if showVotes}
		<div class="sub">
			<button class:on={voting === 'kick'} onclick={() => (voting = 'kick')}>KICK</button>
			<button class:on={voting === 'skip'} onclick={() => (voting = 'skip')}>SKIP</button>
			<button onclick={() => vote('end')}>END</button>
			<button onclick={() => vote(locked ? 'unlock' : 'lock')}>{locked ? 'UNLOCK' : 'LOCK'}</button>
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
		{/if}
	{/if}

	<div class="prefs">
		<label class="pref">
			<span>Sound effects</span>
			<input
				type="checkbox"
				class="switch"
				checked={!sound.muted}
				onchange={(e) => setMuted(!e.currentTarget.checked)}
			/>
		</label>
		<label class="pref">
			<span>Low effects<small>Fewer animations, saves battery</small></span>
			<input
				type="checkbox"
				class="switch"
				checked={quality.low}
				onchange={(e) => setLowEffects(e.currentTarget.checked)}
			/>
		</label>
	</div>
</div>

<style>
	.scrim {
		position: fixed;
		inset: 0;
		background: rgba(8, 2, 12, 0.55);
		z-index: 40;
	}
	.menu {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		max-width: 480px;
		margin: 0 auto;
		padding: 10px 14px calc(18px + env(safe-area-inset-bottom));
		border-radius: 24px 24px 0 0;
		background: #1e0a26;
		border-top: 1.5px solid rgba(255, 255, 255, 0.14);
		z-index: 41;
		color: #fff;
	}
	.grab {
		width: 44px;
		height: 5px;
		border-radius: 3px;
		background: rgba(255, 255, 255, 0.25);
		margin: 0 auto 14px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	.tile {
		height: 84px;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.07);
		border: 1.5px solid rgba(255, 255, 255, 0.1);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 7px;
		color: #fff;
		font: 800 13px var(--font-body);
	}
	.tile svg {
		width: 28px;
		height: 28px;
	}
	.tile.on {
		border-color: #ffcf4a;
		color: #ffcf4a;
	}
	.tile.red {
		color: #ff8a96;
		border-color: rgba(255, 110, 125, 0.35);
	}
	.tile:disabled {
		opacity: 0.35;
	}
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
		border: 1.5px dashed rgba(255, 255, 255, 0.2);
	}
	.sub button.on {
		border-style: solid;
		border-color: #ffcf4a;
		color: #ffcf4a;
	}
	.people {
		display: flex;
		gap: 10px;
		overflow-x: auto;
		margin-top: 12px;
		padding-bottom: 4px;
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
	.person.pick :global(.avatar) {
		box-shadow: 0 0 0 3px #ffcf4a;
	}
	.prefs {
		margin-top: 14px;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.05);
		border: 1.5px solid rgba(255, 255, 255, 0.08);
	}
	.pref {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
	}
	.pref + .pref {
		border-top: 1px solid rgba(255, 255, 255, 0.06);
	}
	.pref span {
		flex: 1;
		font: 16px var(--font-chunky);
		letter-spacing: 0.3px;
		color: #fff;
	}
	.pref small {
		display: block;
		font: 700 11px var(--font-body);
		letter-spacing: 0;
		color: rgba(255, 255, 255, 0.55);
	}
	.switch {
		appearance: none;
		width: 50px;
		height: 30px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.15);
		position: relative;
		transition: background 0.2s;
		flex: none;
		margin: 0;
	}
	.switch::after {
		content: '';
		position: absolute;
		left: 3px;
		top: 3px;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: #fff;
		box-shadow: 0 2px 4px rgba(0, 0, 0, 0.35);
		transition: transform 0.2s;
	}
	.switch:checked {
		background: #3fd68a;
	}
	.switch:checked::after {
		transform: translateX(20px);
	}
</style>
