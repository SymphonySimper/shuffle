<!-- An on/off switch; put it inside the <label> that names it. -->
<script lang="ts">
	let {
		checked = $bindable(false),
		onchange
	}: { checked?: boolean; onchange?: (checked: boolean) => void } = $props();
</script>

<input type="checkbox" bind:checked onchange={() => onchange?.(checked)} />

<style>
	input {
		appearance: none;
		flex: none;
		position: relative;
		width: 52px;
		height: 30px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.15);
		transition: background 0.2s;
	}
	input::after {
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
	input:checked {
		background: #3fd68a;
	}
	input:checked::after {
		transform: translateX(22px);
	}
</style>
