<script lang="ts">
	import { api } from '#convex/_generated/api.js';
	import type { Id } from '#convex/_generated/dataModel.js';
	import { call } from '#lib/client/call.svelte.ts';
	import { toast } from '#lib/client/toast.svelte.ts';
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

<div class="lobby">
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
	<div class="mid">
		<div class="table">
			<div class="rail"></div>
			<div class="felt">
				<button class="code" onclick={share} aria-label="Share table code {code}">
					<b>{code}</b>
					<small>TAP TO SHARE</small>
				</button>
				<p class="info">
					{startingStack(settings)} chips · {settings.blinds
						? `blinds ${settings.blinds.small}/${settings.blinds.big}`
						: `ante ${settings.ante}`}{locked ? ' · 🔒' : ''}
				</p>
			</div>
			{#each { length: MAX_SEATS } as _, seat (seat)}
				{@const m = bySeat.get(seat)}
				{@const a = Math.PI / 2 + (seat / MAX_SEATS) * Math.PI * 2}
				<button
					class="seat"
					class:mine={m?.userId === me.userId}
					class:empty={!m}
					style:left="{50 + Math.cos(a) * 47}%"
					style:top="{50 + Math.sin(a) * 45}%"
					disabled={!!m}
					onclick={() => call(api.rooms.takeSeat, { roomId, seat })}
					aria-label={m ? m.name : `Sit in seat ${seat + 1}`}
				>
					{#if m}
						<span class="av" class:isready={m.ready}>
							<Avatar name={m.name} userId={m.userId} photo={m.avatar} size={50} />
							{#if m.ready}<i>✓</i>{/if}
						</span>
						<span class="nm">{m.name}</span>
					{:else}
						<span class="plus">+</span>
					{/if}
				</button>
			{/each}
		</div>

		{#if members.some((m) => m.seat === null)}
			<div class="watchers" title="Watching">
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
				{#each members.filter((m) => m.seat === null).slice(0, 6) as m (m.userId)}
					<span class="w">
						<Avatar name={m.name} userId={m.userId} photo={m.avatar} size={26} />
					</span>
				{/each}
				<small>watching</small>
			</div>
		{/if}
	</div>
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
					class="readybtn"
					class:on={me.ready}
					disabled={!seedReady}
					onclick={() => call(api.rooms.setReady, { roomId, ready: !me.ready })}
				>
					{!seedReady ? 'SHUFFLING…' : me.ready ? 'READY ✓' : "I'M READY"}
				</button>
			</div>
		{:else}
			{#if seated.length >= MAX_SEATS}
				<p class="hint">
					Table's full. You're watching.<small>A seat opens when someone stands up.</small>
				</p>
			{:else}
				<p class="hint">Tap a <b>+</b> seat to play, or just watch.</p>
			{/if}
		{/if}
	</div>
</div>

<style>
	.banner {
		align-self: stretch;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 10px 14px;
		border-radius: 18px;
		background: rgba(24, 8, 30, 0.85);
		box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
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
	.watchers {
		display: flex;
		align-items: center;
		gap: 0;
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
	.row {
		align-self: stretch;
		display: flex;
		gap: 10px;
	}
	.row .readybtn {
		flex: 1;
	}
	.stand {
		width: 72px;
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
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
	.hint b {
		color: #ffcf4a;
	}
	.mid {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		width: 100%;
	}
	.lobby {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		padding: 8px 0 0;
	}
	.bottom {
		position: sticky;
		bottom: 0;
		margin-top: auto;
		align-self: stretch;
		display: flex;
		flex-direction: column;
		align-items: center;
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
	/* shrinks with the screen height so the lobby never scrolls */
	.table {
		position: relative;
		height: clamp(230px, calc(100dvh - 336px), 440px);
		aspect-ratio: 400 / 440;
		max-width: 100%;
		margin: 26px 0 6px;
	}
	.rail {
		position: absolute;
		inset: 6.8% 11.5%;
		border-radius: 999px;
		background:
			linear-gradient(180deg, rgba(255, 226, 180, 0.22), rgba(0, 0, 0, 0) 30%, rgba(0, 0, 0, 0.35)),
			url(/art/wood.webp) center / 300px 300px;
		box-shadow:
			0 24px 50px rgba(0, 0, 0, 0.6),
			0 0 0 2px #12040a,
			inset 0 3px 0 rgba(255, 217, 138, 0.5);
	}
	.felt {
		position: absolute;
		inset: 11.8% 17%;
		border-radius: 999px;
		background: url(/art/felt.webp) center / 100% 100%;
		box-shadow:
			inset 0 0 0 2px #0a2a1a,
			inset 0 0 30px rgba(0, 0, 0, 0.6);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
	}
	/* the code is printed on the felt in gold, not a panel */
	.code {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		background: none;
		border: 0;
		padding: 4px 8px;
	}
	.code b {
		/* scales with the table, whose height follows the screen height */
		font: clamp(18px, calc((100dvh - 336px) * 0.085), 38px) / 1 var(--font-chunky);
		letter-spacing: 0.16em;
		margin-right: -0.16em;
		color: #ffd76a;
		text-shadow:
			0 0 10px rgba(255, 200, 80, 0.7),
			0 0 26px rgba(255, 170, 40, 0.4),
			0 3px 0 rgba(90, 50, 0, 0.5);
	}
	.code small {
		font: 12px var(--font-chunky);
		letter-spacing: 2.5px;
		color: rgba(255, 215, 106, 0.55);
	}
	.info {
		margin: 0;
		font: 800 12px var(--font-body);
		color: rgba(255, 246, 230, 0.85);
	}
	.seat {
		position: absolute;
		transform: translate(-50%, -50%);
		width: 84px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		background: none;
		border: 0;
		padding: 0;
		color: #fff;
	}
	.av {
		position: relative;
	}
	.av.isready :global(.avatar) {
		box-shadow:
			0 0 0 3px #3fd68a,
			0 6px 14px rgba(0, 0, 0, 0.4);
	}
	.av i {
		position: absolute;
		right: -7px;
		bottom: -5px;
		width: 22px;
		height: 22px;
		border-radius: 50%;
		background: #159a5a;
		border: 2px solid #fff;
		display: grid;
		place-items: center;
		font: 12px var(--font-chunky);
		font-style: normal;
	}
	.mine .av :global(.avatar) {
		border-color: #ffcf4a;
	}
	.nm {
		max-width: 84px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		padding: 2px 8px;
		border-radius: 9px;
		background: rgba(22, 8, 24, 0.9);
		font: 800 12px var(--font-body);
	}
	.plus {
		width: 50px;
		height: 50px;
		border-radius: 26%;
		border: 2.5px dashed rgba(255, 255, 255, 0.55);
		background: rgba(0, 0, 0, 0.25);
		display: grid;
		place-items: center;
		font: 28px var(--font-chunky);
		color: rgba(255, 255, 255, 0.8);
	}
	.empty:active .plus {
		transform: scale(0.94);
	}
	.readybtn {
		width: 100%;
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
	.readybtn.on {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
		box-shadow:
			0 5px 0 #0c5a33,
			inset 0 3px 0 rgba(255, 255, 255, 0.35);
	}
	.readybtn:disabled {
		opacity: 0.6;
	}
</style>
