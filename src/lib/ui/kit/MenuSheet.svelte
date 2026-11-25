<!-- A menu: a grid of tiles, anything else the page adds, then the app's settings. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { quality, setLowEffects } from '#lib/client/quality.svelte.ts';
	import { setMuted, sound } from '#lib/client/sound.svelte.ts';
	import Sheet from './Sheet.svelte';
	import Switch from './Switch.svelte';

	let {
		label,
		onclose,
		tiles,
		children
	}: { label: string; onclose: () => void; tiles: Snippet; children?: Snippet } = $props();
</script>

<Sheet {label} {onclose}>
	<div class="tiles">{@render tiles()}</div>
	{@render children?.()}

	<div class="prefs">
		<label class="pref">
			<span>Sound effects</span>
			<Switch checked={!sound.muted} onchange={(on) => setMuted(!on)} />
		</label>
		<label class="pref">
			<span>Low effects<small>Fewer animations, saves battery</small></span>
			<Switch checked={quality.low} onchange={setLowEffects} />
		</label>
	</div>
</Sheet>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
		padding-top: 6px;
	}
	.prefs {
		margin-top: 14px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.pref {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.06);
	}
	.pref span {
		flex: 1;
		font: 16px var(--font-chunky);
		letter-spacing: 0.3px;
	}
	.pref small {
		display: block;
		font: 700 11px var(--font-body);
		letter-spacing: 0;
		color: rgba(255, 255, 255, 0.55);
	}
</style>
