<!--
	A floating white glove with a shirt cuff, palm down, fingers pointing down
	(drawn like the dealer's own gloves). It has no arm: it appears over a
	player's cards, grips them, carries them to the player and fades away.
	The `.fingers` group curls (scaleY) when it grips; Pickup animates it.
-->
<script lang="ts">
	let { size }: { size: number } = $props();
</script>

<svg class="glove" viewBox="0 0 56 64" style:width="{size}px" style:height="{size * (64 / 56)}px">
	<!-- cuff, seen from above: the opening, the band and a gold cufflink -->
	<path d="M12 9 Q28 3 44 7 L45 18 Q29 15 13 20 Z" fill="#f6f3ee" stroke="#cfc8d6" />
	<ellipse cx="28.4" cy="7.4" rx="15.6" ry="3.4" fill="#ddd6e3" transform="rotate(-4 28.4 7.4)" />
	<circle cx="38" cy="13" r="2.3" fill="#e2a72a" stroke="#a8740c" stroke-width=".6" />
	<g fill="#f4f2ef" stroke="#c4bdcf" stroke-width="1">
		<g class="fingers">
			<rect x="13.5" y="30" width="7.2" height="21" rx="3.6" />
			<rect x="20.6" y="31" width="7.2" height="24" rx="3.6" />
			<rect x="27.7" y="31" width="7.2" height="23" rx="3.6" />
			<rect x="34.8" y="30" width="7" height="19" rx="3.5" />
		</g>
		<!-- thumb, tucked under on the left -->
		<rect x="8" y="23" width="7" height="14" rx="3.5" transform="rotate(20 11.5 23)" />
		<path d="M14 19 Q11 29 14 37 L42 37 Q46 29 43 18 Z" />
	</g>
	<g stroke="#d4cede" stroke-width="1.2" stroke-linecap="round" fill="none">
		<path d="M22 23 L22.5 32" />
		<path d="M28.5 23 L28.5 33" />
		<path d="M35 23 L34.5 32" />
	</g>
</svg>

<style>
	.glove {
		display: block;
		overflow: visible;
		filter: drop-shadow(0 4px 4px rgba(0, 0, 0, 0.4));
	}
	.fingers {
		transform-box: view-box;
		transform-origin: 28px 30px;
	}
</style>
