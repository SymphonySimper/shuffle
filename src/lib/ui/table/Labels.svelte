<!-- Short words that pop up over the table and drift away: "BUST!", "+50 loan", "SKIPPED". -->
<script lang="ts" module>
	import type { Pt } from './geometry';

	export interface Said {
		id: number;
		text: string;
		at: Pt;
	}

	/** A list of things said, each gone after a couple of seconds. */
	export class Sayings {
		list = $state<Said[]>([]);
		#id = 0;
		say(at: Pt, text: string) {
			const id = ++this.#id;
			this.list.push({ id, text, at });
			setTimeout(() => (this.list = this.list.filter((l) => l.id !== id)), 2200);
		}
	}
</script>

<script lang="ts">
	import { driftOut, popIn } from '../motion';
	import { clampX } from './geometry';

	let { sayings }: { sayings: Sayings } = $props();
</script>

{#each sayings.list as l (l.id)}
	<!-- kept on the stage: a seat at the edge would cut its words off -->
	<div
		class="label"
		style:left="{clampX(l.at[0], l.text.length * 4.6 + 14)}px"
		style:top="{l.at[1] - 44}px"
		in:popIn
		out:driftOut
	>
		{l.text}
	</div>
{/each}

<style>
	.label {
		position: absolute;
		transform: translate(-50%, 0);
		padding: 3px 10px;
		border-radius: 999px;
		background: rgba(22, 8, 24, 0.9);
		color: #ffcf4a;
		font: 14px var(--font-chunky);
		white-space: nowrap;
	}
</style>
