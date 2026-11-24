<!--
	The ☰ drawer, shared by home and the table: a sheet that slides up over a
	dimmed screen, a grid of tiles (passed in), then the device settings.
	Tiles are plain <button class="tile"> / <a class="tile"> inside a
	<div class="grid">; add class "red" for a leave-style action.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { quality, setLowEffects } from '#lib/client/quality.svelte.ts';
	import { setMuted, sound } from '#lib/client/sound.svelte.ts';

	let { label, onclose, children }: { label: string; onclose: () => void; children: Snippet } =
		$props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="menu" role="dialog" aria-label={label}>
	<div class="grab"></div>
	{@render children()}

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
		background: rgba(8, 2, 12, 0.6);
		z-index: 40;
		animation: scrim-in 0.2s ease-out;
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
		box-shadow: 0 -10px 40px rgba(0, 0, 0, 0.45);
		z-index: 41;
		color: #fff;
		animation: menu-in 0.26s cubic-bezier(0.2, 0.9, 0.3, 1);
	}
	.grab {
		width: 44px;
		height: 5px;
		border-radius: 3px;
		background: rgba(255, 255, 255, 0.25);
		margin: 0 auto 14px;
	}
	.menu :global(.grid) {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 10px;
	}
	.menu :global(.tile) {
		height: 84px;
		border: 0;
		border-radius: 18px;
		background: rgba(255, 255, 255, 0.07);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 7px;
		color: #fff;
		font: 800 13px var(--font-body);
		text-decoration: none;
	}
	.menu :global(.tile svg) {
		width: 28px;
		height: 28px;
	}
	.menu :global(.tile.on) {
		background: rgba(255, 207, 74, 0.16);
		color: #ffcf4a;
	}
	.menu :global(.tile.red) {
		color: #ff8a96;
		background: rgba(216, 31, 54, 0.14);
	}
	.menu :global(.tile:disabled) {
		opacity: 0.35;
	}
	/* each setting is its own rounded row, separated by a gap rather than a line */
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
	@keyframes scrim-in {
		from {
			opacity: 0;
		}
	}
	@keyframes menu-in {
		from {
			transform: translateY(100%);
		}
	}
</style>
