<!-- Type a friend's table code: a box per letter, JOIN once it's a real code. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { CODE_LENGTH, isValidCode, normalizeCode } from '#lib/rules/client.ts';
	import Icon from '../kit/Icon.svelte';

	let code = $state('');
	const clean = $derived(normalizeCode(code));
	let focused = $state(false);

	function join(e: Event) {
		e.preventDefault();
		if (isValidCode(clean)) goto(`/t/${clean}`);
	}
</script>

<form class="join" onsubmit={join}>
	<div class="boxes" class:typing={focused || !!clean}>
		<input
			id="code"
			bind:value={code}
			maxlength={CODE_LENGTH + 2}
			autocapitalize="characters"
			autocomplete="off"
			spellcheck="false"
			aria-label="Table code"
			onfocus={() => (focused = true)}
			onblur={() => (focused = false)}
		/>
		{#if focused || clean}
			{#each { length: CODE_LENGTH } as _, i (i)}
				<span class="slot" class:filled={!!clean[i]} class:cursor={i === clean.length}>
					{clean[i] ?? ''}
				</span>
			{/each}
		{:else}
			<label for="code" class="prompt">
				<span class="kb"><Icon name="keyboard" size={26} stroke={2} /></span>
				<span>Got a code? <em>Tap to type</em></span>
			</label>
		{/if}
	</div>
	<button
		class="go"
		class:ready={isValidCode(clean)}
		disabled={!isValidCode(clean)}
		aria-label="Join"
	>
		{#if isValidCode(clean)}JOIN{:else}<Icon name="arrow" size={24} stroke={2.6} />{/if}
	</button>
</form>

<style>
	.join {
		display: flex;
		gap: 10px;
	}
	.boxes {
		position: relative;
		flex: 1;
		container-type: inline-size;
		display: flex;
		gap: 6px;
	}
	.boxes input {
		position: absolute;
		inset: 0;
		opacity: 0;
		width: 100%;
		font-size: 16px;
		z-index: 2;
	}
	.boxes {
		min-height: 54px;
	}
	.boxes .slot {
		flex: 1;
		height: 54px;
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.1);
		display: grid;
		place-items: center;
		font: 26px var(--font-chunky);
		color: #ffcf4a;
		pointer-events: none;
	}
	.boxes .slot.filled {
		background: rgba(255, 207, 74, 0.14);
	}
	.boxes:focus-within .slot.cursor {
		box-shadow: inset 0 0 0 2px #fff;
	}
	.prompt {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 0 16px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.1);
		color: #fff;
		pointer-events: none;
	}
	.kb {
		display: grid;
		color: #ffcf4a;
	}
	.prompt span {
		font: 17px var(--font-chunky);
		letter-spacing: 0.3px;
	}
	.prompt em {
		font: 800 13px var(--font-body);
		font-style: normal;
		letter-spacing: 0;
		color: rgba(255, 255, 255, 0.65);
		margin-left: 4px;
		white-space: nowrap;
	}
	@container (max-width: 230px) {
		.prompt em {
			display: none;
		}
	}
	.go {
		width: 78px;
		border-radius: 14px;
		border: 0;
		display: grid;
		place-items: center;
		font: 18px var(--font-chunky);
		color: rgba(255, 255, 255, 0.75);
		background: rgba(255, 255, 255, 0.1);
		transition:
			background 0.2s,
			color 0.2s;
	}
	.go.ready {
		color: #fff;
		background: linear-gradient(#3fd68a, #159a5a);
		box-shadow: 0 4px 0 #0c5a33;
		animation: go-pop 0.3s cubic-bezier(0.2, 1.4, 0.4, 1);
	}
	@keyframes go-pop {
		from {
			transform: scale(0.85);
		}
	}
</style>
