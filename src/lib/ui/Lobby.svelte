<!--
	Before the game: the code to share, who's ready, the players in seating
	order, who's watching, and sit / stand / ready at the bottom.
-->
<script lang="ts">
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { MAX_SEATS, startingStack, type Settings } from '#lib/rules/client.ts';
	import Avatar from './table/Avatar.svelte';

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
		me
	}: {
		roomId: Id<'rooms'>;
		code: string;
		settings: Settings;
		locked: boolean;
		seedReady: boolean;
		members: Member[];
		me: { userId: string; seat: number | null; ready: boolean; isCreator: boolean };
	} = $props();

	const seated = $derived(
		members.filter((m) => m.seat !== null).toSorted((a, b) => a.seat! - b.seat!)
	);
	const watchers = $derived(members.filter((m) => m.seat === null));
	const notReady = $derived(seated.filter((m) => !m.ready).length);
	const freeSeats = $derived(
		Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => !seated.some((m) => m.seat === i))
	);
	const sit = () => freeSeats.length && call(api.rooms.takeSeat, { roomId, seat: freeSeats[0]! });

	// The share button itself confirms: "COPIED" in green for a moment.
	let copied = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;
	async function share() {
		const url = `${location.origin}/t/${code}`;
		if (navigator.share) {
			await navigator
				.share({ title: 'shuffle', text: `Pull up a chair: ${code}`, url })
				.catch(() => {});
			return;
		}
		await navigator.clipboard?.writeText(url).catch(() => {});
		copied = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = false), 1600);
	}
</script>

<div class="lobby">
	<button class="codecard" class:copied onclick={share} aria-label="Share table code {code}">
		<span class="felt">
			<b>{code}</b>
		</span>
		<span class="meta">
			<small>TABLE CODE{locked ? ' · 🔒' : ''}</small>
			<span>
				{startingStack(settings)} chips · {settings.blinds
					? `blinds ${settings.blinds.small}/${settings.blinds.big}`
					: `ante ${settings.ante}`}
			</span>
			<em class:ok={copied}>
				{#if copied}
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="3"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M5 12l5 5 9-10" />
					</svg>
					LINK COPIED
				{:else}
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.4"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M4 12v7h16v-7M12 3v12M7 8l5-5 5 5" />
					</svg>
					SHARE
				{/if}
			</em>
		</span>
	</button>

	<div class="banner" class:go={seated.length >= 2 && notReady === 0}>
		{#if seated.length < 2}
			<b>WAITING FOR PLAYERS</b><span>Need at least two at the table</span>
		{:else if notReady > 0}
			<b>{seated.length - notReady} / {seated.length} READY</b>
			<div class="pips">
				{#each seated as m (m.userId)}<i class:on={m.ready}></i>{/each}
			</div>
		{:else}
			<b>DEALING…</b><span>Everyone's in</span>
		{/if}
	</div>

	<ul class="players" class:two={seated.length > 5} aria-label="Players, in seating order">
		{#each seated as m (m.userId)}
			<li class:me={m.userId === me.userId}>
				<Avatar name={m.name} userId={m.userId} photo={m.avatar} size={40} />
				<span class="nm">{m.name}</span>
				{#if m.userId === me.userId}<span class="you">YOU</span>{/if}
				<span class="state" class:ready={m.ready}>
					{#if m.ready}
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="3"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M5 12l5 5 9-10" />
						</svg>
						<span class="lbl">READY</span>
					{:else}
						<span class="lbl">WAITING</span><span class="dot"></span>
					{/if}
				</span>
			</li>
		{/each}
		{#if freeSeats.length}
			<li class="open">
				<span class="plus">+</span>
				<span class="nm">{freeSeats.length} open seat{freeSeats.length === 1 ? '' : 's'}</span>
			</li>
		{/if}
	</ul>

	{#if watchers.length}
		<div class="watchers">
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.2"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z" /><circle
					cx="12"
					cy="12"
					r="3"
				/>
			</svg>
			{#each watchers.slice(0, 6) as m (m.userId)}
				<span class="w"><Avatar name={m.name} userId={m.userId} photo={m.avatar} size={26} /></span>
			{/each}
			<small>{watchers.length > 6 ? `+${watchers.length - 6} ` : ''}watching</small>
		</div>
	{/if}

	<div class="bottom">
		{#if me.seat !== null}
			<div class="row">
				<button
					class="stand"
					aria-label="Stand up"
					onclick={() => call(api.rooms.standUp, { roomId })}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2.4"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
					</svg>
					<span>STAND</span>
				</button>
				<button
					class="main"
					class:on={me.ready}
					disabled={!seedReady}
					onclick={() => call(api.rooms.setReady, { roomId, ready: !me.ready })}
				>
					{!seedReady ? 'SHUFFLING…' : me.ready ? 'READY ✓' : "I'M READY"}
				</button>
			</div>
		{:else if freeSeats.length}
			<button class="main" aria-label="Sit in seat {freeSeats[0]! + 1}" onclick={sit}>
				TAKE A SEAT
			</button>
		{:else}
			<p class="hint">
				Table's full. You're watching.<small>A seat opens when someone stands up.</small>
			</p>
		{/if}
	</div>
</div>

<style>
	.lobby {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 8px 0 0;
	}
	.codecard {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 10px 14px 10px 10px;
		border: 0;
		border-radius: 20px;
		text-align: left;
		color: #fff;
		background: rgba(24, 8, 30, 0.85);
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
	}
	.codecard .felt {
		view-transition-name: felt;
		flex: none;
		width: 150px;
		height: 74px;
		border-radius: 999px;
		display: grid;
		place-items: center;
		background: url(/art/felt.webp) center / 100% 100%;
		box-shadow:
			0 0 0 5px #5a3418,
			0 0 0 6.5px #12040a,
			inset 0 0 16px rgba(0, 0, 0, 0.55);
	}
	.codecard .felt b {
		font: 28px var(--font-chunky);
		letter-spacing: 4px;
		margin-right: -4px;
		color: #ffd76a;
		text-shadow:
			0 0 10px rgba(255, 200, 80, 0.6),
			0 2px 0 rgba(90, 50, 0, 0.5);
	}
	.meta {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 3px;
	}
	.meta small {
		font: 800 10px var(--font-body);
		letter-spacing: 1.4px;
		color: rgba(255, 255, 255, 0.55);
	}
	.meta > span {
		font: 800 13px var(--font-body);
		color: rgba(255, 246, 230, 0.85);
	}
	.meta em {
		align-self: flex-start;
		margin-top: 4px;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 4px 10px;
		border-radius: 999px;
		font: 12px var(--font-chunky);
		font-style: normal;
		letter-spacing: 0.6px;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
	}
	.meta em.ok {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
		animation: pop 0.3s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	.codecard {
		outline: none;
		-webkit-tap-highlight-color: transparent;
		transition: transform 0.12s;
	}
	.codecard:active {
		transform: scale(0.98);
	}
	.codecard:focus-visible {
		box-shadow: 0 0 0 3px #ffcf4a;
	}
	.copied .felt {
		animation: glow 0.6s ease-out;
	}
	@keyframes pop {
		from {
			transform: scale(0.8);
		}
	}
	@keyframes glow {
		30% {
			box-shadow:
				0 0 0 5px #5a3418,
				0 0 0 6.5px #12040a,
				0 0 24px 8px rgba(63, 214, 138, 0.6),
				inset 0 0 16px rgba(0, 0, 0, 0.55);
		}
	}
	.meta em svg {
		width: 13px;
		height: 13px;
	}
	.banner {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 10px 14px;
		border-radius: 18px;
		background: rgba(24, 8, 30, 0.85);
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3);
	}
	.banner.go {
		background: rgba(21, 154, 90, 0.35);
	}
	.banner b {
		font: 22px/1 var(--font-chunky);
		letter-spacing: 1px;
		color: #ffcf4a;
	}
	.banner.go b {
		color: #7fe6b0;
	}
	.banner span {
		font: 800 12px var(--font-body);
		color: rgba(255, 255, 255, 0.65);
	}
	.pips {
		display: flex;
		gap: 6px;
	}
	.pips i {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.18);
	}
	.pips i.on {
		background: #3fd68a;
	}
	.players {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.players li {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 8px 12px 8px 8px;
		border-radius: 16px;
		background: rgba(24, 8, 30, 0.75);
	}
	.players li.me {
		background: rgba(255, 207, 74, 0.14);
	}
	.players :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
		flex: none;
	}
	.nm {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 18px var(--font-chunky);
		letter-spacing: 0.3px;
		color: #fff;
	}
	.you {
		padding: 2px 8px;
		border-radius: 999px;
		font: 11px var(--font-chunky);
		letter-spacing: 0.8px;
		color: #3a1d00;
		background: #ffcf4a;
	}
	.state {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 10px;
		border-radius: 999px;
		font: 12px var(--font-chunky);
		letter-spacing: 0.6px;
		color: rgba(255, 255, 255, 0.6);
		background: rgba(255, 255, 255, 0.08);
	}
	.state.ready {
		color: #fff;
		background: #159a5a;
	}
	.state svg {
		width: 13px;
		height: 13px;
	}
	/* six or more: two compact columns so a full table fits without scrolling */
	.players.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
	}
	.two li {
		gap: 8px;
		padding: 6px 8px 6px 6px;
	}
	.two :global(.avatar) {
		width: 32px !important;
		height: 32px !important;
		font-size: 14px !important;
	}
	.two .nm {
		font-size: 15px;
	}
	.two .you,
	.two .state .lbl {
		display: none;
	}
	.two .state {
		padding: 4px;
	}
	.dot {
		display: none;
		width: 13px;
		height: 13px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.2);
	}
	.two .dot {
		display: block;
	}
	.two .plus {
		width: 32px;
		height: 32px;
		font-size: 18px;
	}
	.players li.open {
		background: rgba(255, 255, 255, 0.04);
	}
	.open .nm {
		font-size: 15px;
		color: rgba(255, 255, 255, 0.55);
	}
	.plus {
		width: 40px;
		height: 40px;
		display: grid;
		place-items: center;
		border-radius: 26%;
		border: 2px dashed rgba(255, 255, 255, 0.3);
		font: 22px var(--font-chunky);
		color: rgba(255, 255, 255, 0.5);
	}
	.watchers {
		align-self: center;
		display: flex;
		align-items: center;
		padding: 5px 12px 5px 10px;
		border-radius: 999px;
		background: rgba(22, 8, 24, 0.75);
		color: rgba(255, 255, 255, 0.7);
	}
	.watchers svg {
		width: 18px;
		height: 18px;
		margin-right: 8px;
	}
	.watchers .w + .w {
		margin-left: -7px;
	}
	.watchers :global(.avatar) {
		border-width: 2px;
		box-shadow: none;
	}
	.watchers small {
		margin-left: 8px;
		font: 800 12px var(--font-body);
	}
	.bottom {
		position: sticky;
		bottom: 0;
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 14px 0 calc(12px + env(safe-area-inset-bottom));
		isolation: isolate;
	}
	/* the fade spans the whole screen width, not just the centred column */
	.bottom::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: 100vw;
		transform: translateX(-50%);
		background: linear-gradient(180deg, rgba(30, 8, 48, 0), rgba(30, 8, 48, 0.92) 26px);
		z-index: -1;
		pointer-events: none;
	}
	.row {
		display: flex;
		gap: 10px;
	}
	.row .main {
		flex: 1;
	}
	.main {
		height: 60px;
		border-radius: 18px;
		border: 0;
		font: 22px var(--font-chunky);
		letter-spacing: 0.5px;
		color: #3a1d00;
		background: linear-gradient(#ffe066, #ffb21e);
		box-shadow:
			0 5px 0 #a8650a,
			inset 0 3px 0 rgba(255, 255, 255, 0.5);
	}
	.main.on {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
		box-shadow:
			0 5px 0 #0c5a33,
			inset 0 3px 0 rgba(255, 255, 255, 0.35);
	}
	.main:disabled {
		opacity: 0.6;
	}
	.stand {
		width: 72px;
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		border: 0;
		border-radius: 18px;
		color: #fff;
		background: rgba(22, 8, 24, 0.85);
		box-shadow: 0 5px 0 rgba(0, 0, 0, 0.4);
	}
	.stand svg {
		width: 22px;
		height: 22px;
	}
	.stand span {
		font: 12px var(--font-chunky);
		letter-spacing: 0.6px;
	}
	.hint {
		margin: 0 0 6px;
		font: 18px var(--font-chunky);
		letter-spacing: 0.3px;
		color: #fff;
		text-align: center;
	}
	.hint small {
		display: block;
		margin-top: 4px;
		font: 800 12px var(--font-body);
		letter-spacing: 0;
		color: rgba(255, 255, 255, 0.6);
	}
</style>
