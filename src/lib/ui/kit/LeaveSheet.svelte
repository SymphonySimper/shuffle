<!--
	The one "leave the table?" question, wherever you can leave: the table
	menu, the showdown screen, and joining another table. Folding asks it too.
-->
<script lang="ts" module>
	/** where you are when you leave, which decides what leaving costs you */
	export type LeaveFrom = 'lobby' | 'hand' | 'seat' | 'watching';
	const TEXT: Record<LeaveFrom, string> = {
		lobby: 'Your seat opens up for someone else.',
		hand: "You fold this hand. Your chips stay in this game; sit down again and they're yours.",
		seat: "Your chips stay in this game. Sit down again and they're yours.",
		watching: "You'll stop watching this game."
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import DealerAvatar from '../table/DealerAvatar.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	let {
		from = 'seat',
		title = 'LEAVE THE TABLE?',
		text,
		label = 'LEAVE',
		icon = 'leave',
		busy = false,
		onleave,
		onclose,
		children,
		stay
	}: {
		from?: LeaveFrom;
		title?: string;
		/** replaces the line picked by `from` */
		text?: string;
		label?: string;
		icon?: IconName;
		busy?: boolean;
		onleave: () => void;
		onclose: () => void;
		/** shown between the heading and the line (a code sign, say) */
		children?: Snippet;
		/** replaces the STAY button */
		stay?: Snippet;
	} = $props();
</script>

<Sheet {onclose}>
	<div class="leave" role="group" aria-label={title}>
		<DealerAvatar face="cry" size={72} />
		<h3>{title}</h3>
		{#if children}{@render children()}{/if}
		<p>{text ?? TEXT[from]}</p>
		<div class="actions">
			<button
				class={['btn-red', label.length > 10 && 'btn-long']}
				disabled={busy}
				onclick={onleave}
			>
				<Icon name={icon} size={24} stroke={2.6} />
				{label}
			</button>
			{#if stay}{@render stay()}{:else}
				<button class="btn-ghost" onclick={onclose}>STAY</button>
			{/if}
		</div>
	</div>
</Sheet>

<style>
	.leave {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 10px var(--gutter) calc(24px + env(safe-area-inset-bottom));
		text-align: center;
	}
	h3 {
		margin: 6px 0 0;
		font: clamp(22px, 6.6vw, 26px) var(--font-chunky);
		letter-spacing: 1px;
		color: #ffcf4a;
		text-shadow: 0 2px 0 #a8650a;
	}
	p {
		margin: 0;
		max-width: 320px;
		font: 700 15px/1.4 var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	.actions {
		align-self: stretch;
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 8px;
	}
</style>
