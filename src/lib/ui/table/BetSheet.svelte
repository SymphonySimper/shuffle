<!--
	The bet sheet: every bet, raise and loan is sized here. The amount sits on a
	patch of felt as the chips you'd push (or that Telly spots you), dropped the
	way a hand drops them. It opens empty; presets or chip taps build the pile,
	and sending a bet throws those chips onto the table. The pile only sizes the
	amount: any chip can be tapped, and the server picks which chips leave your
	stack (and makes change when it has to). Telly's loan offer before a hand
	is this sheet in his voice, with the deal's countdown along its top.
-->
<script lang="ts">
	import {
		DEALER_NAME,
		DENOMS,
		INTEREST_PERCENT,
		type Intent,
		type LegalActions,
		type PublicPlayer,
		type PublicView
	} from '#lib/rules/client.ts';
	import { quality } from '#lib/client/quality.svelte.ts';
	import Icon from '../kit/Icon.svelte';
	import TrayChip from '../kit/TrayChip.svelte';
	import { CHIP_COLOR, looksLike, seeded } from './chips';

	let {
		view,
		legal = null,
		borrow = null,
		offer = null,
		me,
		busy,
		onsend,
		onback,
		onsitout,
		el = $bindable()
	}: {
		view: PublicView;
		/** Sizing a bet or raise on your turn. */
		legal?: LegalActions | null;
		/** Sizing a loan between hands: the most Telly will spot you. */
		borrow?: number | null;
		/** Telly's offer before the next hand: the deal waits until `until`. */
		offer?: { until: number } | null;
		me: PublicPlayer;
		busy: boolean;
		onsend: (intent: Intent, thrown: { d: number; from: DOMRect }[]) => void;
		onback: () => void;
		/** Turns the offer down: you sit this hand out. */
		onsitout?: () => void;
		el?: HTMLElement;
	} = $props();

	const round5 = (n: number) => Math.round(n / 5) * 5;
	const loan = $derived(borrow !== null);
	const base = $derived(loan ? 0 : me.streetBet);
	const cap = $derived(loan ? borrow! : legal!.stack);
	const presets = $derived(
		loan
			? [
					{ label: '¼', to: Math.max(5, round5(cap / 4)) },
					{ label: '½', to: Math.max(5, round5(cap / 2)) },
					{ label: '¾', to: Math.max(5, round5((cap * 3) / 4)) },
					{ label: 'MAX', to: cap }
				].map((p) => ({ ...p, to: Math.min(p.to, cap) }))
			: [
					{ label: 'MIN', to: legal!.minTo },
					{
						label: '½ POT',
						to: Math.max(legal!.minTo, round5(view.potValue / 2 + view.currentBet))
					},
					{ label: 'POT', to: Math.max(legal!.minTo, round5(view.potValue + view.currentBet)) },
					{ label: 'ALL IN', to: legal!.maxTo }
				].map((p) => ({ ...p, to: Math.min(p.to, legal!.maxTo) }))
	);

	let pile = $state<{ id: number; d: number }[]>([]);
	let nextId = 0;
	const lay = (ds: number[]) => ds.map((d) => ({ id: nextId++, d }));
	const setTo = (to: number) => (pile = lay(looksLike(to - base)));

	const added = $derived(pile.reduce((s, c) => s + c.d, 0));
	const to = $derived(base + added);
	const allIn = $derived(!loan && added >= cap);
	const ok = $derived(loan ? added > 0 : allIn || (added > 0 && to >= legal!.minTo));
	const what = $derived(loan ? 'Borrow' : allIn ? 'All in' : legal!.canBet ? 'Bet' : 'Raise to');
	const label = $derived.by(() => {
		if (loan && offer) return added ? `TAKE ${added}` : 'TAKE';
		if (loan) return added ? `BORROW ${added}` : 'BORROW';
		const l = legal!;
		if (allIn) return `ALL IN ${l.stack}`;
		if (!added) return l.canBet ? 'BET' : 'RAISE';
		if (to < l.minTo) return `MIN ${l.minTo}`;
		return `${l.canBet ? 'BET' : 'RAISE TO'} ${to}`;
	});

	function add(d: number) {
		if (added + d > cap) return;
		pile.push(...lay([d]));
	}

	let feltEl = $state<HTMLElement>();
	let feltW = $state(320);
	const CHIP = 34;
	const spots = $derived.by(() => {
		const r = seeded(view.turnNo * 7919 + 13);
		const cx = feltW * 0.66;
		const free: { x: number; y: number; k: number }[] = [];
		for (let row = 0; row < 3; row++)
			for (let col = -5; col <= 5; col++) {
				const x = cx + col * 29 + (row % 2 ? 14 : 0);
				const y = 46 + row * 14;
				if (x < feltW * 0.42 || x > feltW - CHIP / 2 - 10) continue;
				free.push({ x, y, k: Math.hypot((x - cx) / 2.2, (y - 60) * 1.8) + r() * 12 });
			}
		free.sort((a, b) => a.k - b.k);
		const out: { x: number; y: number; level: number; rot: number }[] = [];
		for (let i = 0; i < 40; i++) {
			const bases = out.filter((p) => p.level < 2);
			const stack = !free.length || (out.length >= 3 && bases.length && r() < 0.25);
			if (stack && bases.length) {
				const b = bases[Math.floor(r() * bases.length)]!;
				out.push({
					x: b.x + (r() - 0.5) * 10,
					y: b.y + (r() - 0.5) * 5,
					level: b.level + 1,
					rot: r() * 360
				});
			} else {
				const s = free.shift() ?? { x: cx, y: 60 };
				out.push({ x: s.x + (r() - 0.5) * 12, y: s.y + (r() - 0.5) * 6, level: 0, rot: r() * 360 });
			}
		}
		return out;
	});

	function drop(_: Element, { delay = 0 }: { delay?: number }) {
		return {
			delay: quality.low ? 0 : delay,
			duration: quality.low ? 0 : 300,
			css: (t: number) => {
				const u = 1 - t;
				return `transform: translateY(${(-44 * u * u).toFixed(1)}px); opacity: ${Math.min(1, t * 1.6)}`;
			}
		};
	}

	function send() {
		if (!ok || busy) return;
		if (loan) return onsend({ kind: 'borrow', amount: added }, []);
		const l = legal!;
		const thrown = [...(feltEl?.querySelectorAll<HTMLElement>('.lay') ?? [])].map((c) => ({
			d: Number(c.dataset.d),
			from: c.getBoundingClientRect()
		}));
		onsend(
			allIn ? { kind: 'allIn' } : l.canBet ? { kind: 'bet', amount: to } : { kind: 'raise', to },
			thrown
		);
	}
</script>

<div class="betsheet" class:loan bind:this={el}>
	{#if loan && offer}
		<div class="clock" aria-hidden="true">
			<i style:--ms="{Math.max(0, offer.until - Date.now())}ms"></i>
		</div>
		<div class="pitch">
			<h2>BROKE ALREADY?</h2>
			<p>{DEALER_NAME} can spot you. Take some chips, or sit this hand out.</p>
		</div>
		<div class="terms">
			<p>
				<Icon name="rising" size={18} /><span>
					<b>{INTEREST_PERCENT}% a hand</b> added to what you owe
				</span>
			</p>
			<p>
				<Icon name="payback" size={18} /><span><b>Half</b> of every pot you win pays it back</span>
			</p>
		</div>
	{:else}
		<div class="grab" aria-hidden="true"></div>
	{/if}
	<div class="felt" bind:this={feltEl} bind:clientWidth={feltW}>
		<div class="sum">
			<span class="what">{what}</span>
			<span class="num">{added ? to : '–'}</span>
			{#if loan}
				<span class="keep">you'll have <b>{me.stackValue + added}</b></span>
			{:else}
				<span class="keep">you keep <b>{me.stackValue - added}</b></span>
			{/if}
		</div>
		{#if !pile.length}
			<span class="hint">{loan ? 'HOW MUCH?' : 'TAP CHIPS OR PICK AN AMOUNT'}</span>
		{/if}
		{#each pile as c, i (c.id)}
			{@const s = spots[Math.min(i, spots.length - 1)]!}
			<button
				class="lay"
				data-d={c.d}
				aria-label="Take off a {c.d}"
				style:left="{s.x}px"
				style:top="{s.y - s.level * 5}px"
				style:z-index={Math.round(s.y) * 3 + s.level * 100}
				style:--c={CHIP_COLOR[c.d]}
				style:--r="{s.rot}deg"
				disabled={busy}
				onclick={() => pile.splice(i, 1)}
				in:drop={{ delay: Math.min(i, 8) * 35 }}
			>
				<span class="disc">
					<span class="edge" style:transform="translateY(6px)"></span>
					<span class="edge" style:transform="translateY(4px)"></span>
					<span class="edge" style:transform="translateY(2px)"></span>
					<span class="face"><span>{c.d}</span></span>
				</span>
			</button>
		{/each}
	</div>

	<div class="presets">
		{#each presets as p (p.label)}
			<button
				class:on={added > 0 && !allIn && to === p.to}
				disabled={busy}
				onclick={() => setTo(p.to)}
			>
				{p.label}<b>{p.to}</b>
			</button>
		{/each}
	</div>

	{#if !(loan && offer)}
		<div class="adds">
			{#each DENOMS as d (d)}
				<button
					class="add"
					aria-label="Add a {d}"
					disabled={busy || added + d > cap}
					onclick={() => add(d)}
				>
					<TrayChip {d} size={44} />
				</button>
			{/each}
			<button class="clear" disabled={busy || !added} onclick={() => (pile = [])}> CLEAR </button>
		</div>
	{/if}

	{#if loan && !offer}
		<p class="note">
			{DEALER_NAME} spots you. {INTEREST_PERCENT}% a hand; half of each pot's profit pays it back.
		</p>
	{/if}

	<div class="go">
		{#if loan && offer && onsitout}
			<button class="btn-ghost btn-long back out" disabled={busy} onclick={onsitout}>
				SIT OUT
			</button>
		{:else}
			<button class="btn-ghost back" disabled={busy} onclick={onback}>BACK</button>
		{/if}
		<button
			class="btn-green send"
			class:btn-long={label.length > 11}
			disabled={busy || !ok}
			onclick={send}
		>
			{label}
		</button>
	</div>
</div>

<style>
	.betsheet {
		position: relative;
		padding: 12px clamp(8px, 3vw, 12px) calc(20px + env(safe-area-inset-bottom));
		border-radius: 24px 24px 0 0;
		background: #1c0a24;
		box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.5);
		color: #f6ead2;
	}
	.betsheet.loan {
		box-shadow:
			0 -10px 30px rgba(0, 0, 0, 0.5),
			0 -2px 0 rgba(255, 90, 110, 0.35);
	}
	.clock {
		position: absolute;
		left: 24px;
		right: 24px;
		top: 0;
		height: 3px;
		border-radius: 2px;
		overflow: hidden;
		background: rgba(255, 90, 110, 0.18);
	}
	.clock i {
		position: absolute;
		inset: 0;
		background: #ff5a6e;
		transform-origin: left;
		animation: offer-drain var(--ms) linear forwards;
	}
	@keyframes offer-drain {
		to {
			transform: scaleX(0);
		}
	}
	.pitch {
		margin: 6px 4px 10px;
	}
	.pitch h2 {
		margin: 0;
		font: clamp(19px, 5.6vw, 23px) / 1.1 var(--font-chunky);
		letter-spacing: 1px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}
	.pitch p {
		margin: 3px 0 0;
		font: 800 clamp(12px, 3.4vw, 13px) / 1.35 var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	.terms {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin: 0 4px 12px;
	}
	.terms p {
		display: flex;
		align-items: center;
		gap: 9px;
		margin: 0;
		font: 800 clamp(11.5px, 3.3vw, 12.5px) / 1.3 var(--font-body);
		color: rgba(255, 246, 230, 0.72);
	}
	.terms :global(svg) {
		flex: none;
		color: #ff8a96;
	}
	.terms b {
		font: clamp(13px, 3.7vw, 14px) var(--font-chunky);
		font-weight: 400;
		letter-spacing: 0.3px;
		color: #ff8a96;
	}
	/* short phones: the offer gives back room so Telly stays in view above it */
	@media (max-height: 700px) {
		.pitch p {
			display: none;
		}
		.loan .felt {
			height: 98px;
		}
	}
	.grab {
		width: 40px;
		height: 5px;
		border-radius: 3px;
		background: rgba(255, 255, 255, 0.2);
		margin: 0 auto 10px;
	}
	.felt {
		position: relative;
		height: 112px;
		border-radius: 20px;
		overflow: hidden;
		background: radial-gradient(ellipse at 62% 40%, #26985e, #0f5634 85%);
		box-shadow:
			inset 0 0 0 5px #5a3218,
			inset 0 0 0 7px #2e180b,
			inset 0 8px 18px rgba(0, 0, 0, 0.35),
			0 3px 0 #000;
	}
	.sum {
		position: absolute;
		left: clamp(14px, 4.5vw, 20px);
		top: 14px;
		z-index: 400;
		display: flex;
		flex-direction: column;
		gap: 4px;
		pointer-events: none;
	}
	.what {
		font: 800 10px/1 var(--font-body);
		letter-spacing: 1.2px;
		text-transform: uppercase;
		color: rgba(220, 255, 235, 0.75);
	}
	.num {
		font: clamp(40px, 12vw, 52px) / 1 var(--font-chunky);
		color: #ffcf4a;
		text-shadow:
			0 4px 0 #a8650a,
			0 0 24px rgba(255, 207, 74, 0.35);
	}
	.keep {
		margin-top: 2px;
		font: 800 11px/1 var(--font-body);
		color: rgba(220, 255, 235, 0.7);
	}
	.keep b {
		font: 14px/1 var(--font-chunky);
		font-weight: 400;
		color: #e9fff0;
	}
	.lay {
		position: absolute;
		width: 34px;
		height: 34px;
		margin: -17px 0 0 -17px;
		padding: 0;
		border: 0;
		background: none;
	}
	.disc {
		position: absolute;
		inset: 0;
		transform: scaleY(0.74);
	}
	.edge,
	.face {
		position: absolute;
		inset: 0;
		border-radius: 50%;
	}
	.edge {
		background: repeating-conic-gradient(from var(--r), var(--c) 0 48deg, #efe4cf 48deg 60deg);
		filter: brightness(0.72);
	}
	.edge:first-child {
		box-shadow: 0 3px 6px rgba(0, 0, 0, 0.45);
	}
	.face {
		display: grid;
		place-items: center;
		background: var(--chip-line), var(--c);
		box-shadow: 0 0 0 0.5px rgba(10, 4, 6, 0.35);
		font: 12px var(--font-chunky);
		color: #fff;
		text-shadow: 0 1px 0 rgba(0, 0, 0, 0.45);
	}
	.face::before {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: 50%;
		transform: rotate(var(--r));
		background: repeating-conic-gradient(
			from 8deg,
			rgba(255, 255, 255, 0.92) 0 18deg,
			transparent 18deg 60deg
		);
		mask: radial-gradient(circle, transparent 60%, #000 62% 88%, transparent 90%);
	}
	.face span {
		position: relative;
	}
	.hint {
		position: absolute;
		left: 66%;
		top: 50%;
		transform: translate(-50%, -50%);
		width: 44%;
		text-align: center;
		font: 800 10px/1.3 var(--font-body);
		letter-spacing: 1px;
		color: rgba(220, 255, 235, 0.55);
		pointer-events: none;
	}
	.note {
		margin: 10px 4px 0;
		font: 800 11px/1.3 var(--font-body);
		color: rgba(255, 246, 230, 0.75);
	}
	.presets {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 6px;
		margin-top: 12px;
	}
	.presets button {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 3px;
		padding: 7px 0 6px;
		border-radius: 14px;
		font: 11px/1 var(--font-chunky);
		letter-spacing: 0.4px;
		color: rgba(255, 255, 255, 0.75);
		background: rgba(255, 255, 255, 0.07);
	}
	.presets b {
		font: clamp(15px, 4.4vw, 17px) / 1 var(--font-chunky);
		font-weight: 400;
		color: #fff;
	}
	.presets .on {
		background: rgba(255, 207, 74, 0.14);
		box-shadow: inset 0 0 0 2px rgba(255, 207, 74, 0.6);
		color: #ffcf4a;
	}
	.presets .on b {
		color: #ffcf4a;
	}
	.adds {
		display: flex;
		justify-content: space-around;
		align-items: center;
		margin-top: 12px;
	}
	.add {
		padding: 0;
		background: none;
		border: 0;
		transition: transform 0.12s;
	}
	.add:active:not(:disabled) {
		transform: translateY(2px);
	}
	.add:disabled {
		opacity: 0.3;
	}
	.clear {
		padding: 9px 10px;
		border-radius: 12px;
		font: 13px var(--font-chunky);
		letter-spacing: 0.5px;
		color: rgba(255, 246, 230, 0.7);
		background: rgba(255, 255, 255, 0.07);
	}
	.clear:disabled {
		opacity: 0.4;
	}
	.go {
		display: flex;
		gap: 8px;
		margin-top: 14px;
	}
	.back {
		flex: 0.7;
		min-width: 0;
	}
	/* SIT OUT is a longer word than BACK: more of the row, so it keeps its padding */
	.back.out {
		flex: 1;
		padding: 0 12px;
	}
	.send {
		flex: 2;
		min-width: 0;
		white-space: nowrap;
	}
	.send:disabled,
	.back:disabled {
		opacity: 0.5;
	}
</style>
