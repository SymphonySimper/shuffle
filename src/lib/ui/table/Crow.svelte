<!--
	The dealer: a crow in a tuxedo standing behind the far end of the table.
	`part="body"` is drawn behind the table (the rail hides its lower half);
	`part="wing"` is one wing-hand resting on the felt beside the deck.
	The body turns its head to face `facing`, blinks now and then, and
	breathes; a wing flicks once each time `flicks` goes up (one per card dealt)
	and riffles while `shuffling`.
-->
<script lang="ts">
	let {
		part,
		x,
		y,
		facing = 'left',
		side = 'right',
		flicks = 0,
		shuffling = false
	}: {
		part: 'body' | 'wing';
		/** Stage position: body = centre of the rail it stands behind; wing = where the feathers rest. */
		x: number;
		y: number;
		facing?: 'left' | 'right';
		side?: 'left' | 'right';
		flicks?: number;
		shuffling?: boolean;
	} = $props();

	let wingEl = $state<HTMLElement>();
	let seen = 0;
	$effect(() => {
		const n = flicks;
		if (!wingEl || n === seen) return;
		seen = n;
		const dir = side === 'right' ? 1 : -1;
		wingEl.animate(
			[
				{ transform: 'rotate(0deg) translateY(0)' },
				{ transform: `rotate(${-22 * dir}deg) translateY(4px)`, offset: 0.35 },
				{ transform: `rotate(${10 * dir}deg) translateY(-2px)`, offset: 0.7 },
				{ transform: 'rotate(0deg) translateY(0)' }
			],
			{ duration: 260, easing: 'ease-out' }
		);
	});

	// Blink at a relaxed, slightly random pace.
	let blink = $state(false);
	$effect(() => {
		if (part !== 'body') return;
		let t: ReturnType<typeof setTimeout>;
		const next = () => {
			t = setTimeout(
				() => {
					blink = true;
					t = setTimeout(() => ((blink = false), next()), 140);
				},
				2600 + Math.random() * 3200
			);
		};
		next();
		return () => clearTimeout(t);
	});
</script>

{#if part === 'body'}
	<div class="crow" style:left="{x}px" style:top="{y}px" aria-hidden="true">
		<svg viewBox="0 0 240 260" class:right={facing === 'right'} class:blink>
			<defs>
				<linearGradient id="crow-jacket" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#262131" />
					<stop offset="1" stop-color="#0b0910" />
				</linearGradient>
				<linearGradient id="crow-lapelL" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0" stop-color="#120f18" />
					<stop offset=".6" stop-color="#3b3549" />
					<stop offset="1" stop-color="#1a1622" />
				</linearGradient>
				<linearGradient id="crow-lapelR" x1="1" y1="0" x2="0" y2="0">
					<stop offset="0" stop-color="#0f0c14" />
					<stop offset=".6" stop-color="#2c2738" />
					<stop offset="1" stop-color="#15121c" />
				</linearGradient>
				<linearGradient id="crow-vest" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0" stop-color="#1d1925" />
					<stop offset=".5" stop-color="#2a2534" />
					<stop offset="1" stop-color="#16131c" />
				</linearGradient>
				<radialGradient id="crow-head" cx=".6" cy=".3" r=".8">
					<stop offset="0" stop-color="#2b2a3f" />
					<stop offset=".55" stop-color="#15141d" />
					<stop offset="1" stop-color="#09080c" />
				</radialGradient>
				<linearGradient id="crow-sheen" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0" stop-color="#6f86d6" stop-opacity=".55" />
					<stop offset="1" stop-color="#6f86d6" stop-opacity="0" />
				</linearGradient>
				<linearGradient id="crow-beak" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#5d5b66" />
					<stop offset=".35" stop-color="#2f2d36" />
					<stop offset="1" stop-color="#141318" />
				</linearGradient>
				<radialGradient id="crow-eye" cx=".4" cy=".35" r=".7">
					<stop offset="0" stop-color="#3b2a20" />
					<stop offset=".7" stop-color="#140c08" />
					<stop offset="1" stop-color="#050303" />
				</radialGradient>
				<linearGradient id="crow-gold" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stop-color="#ffe27a" />
					<stop offset="1" stop-color="#c98a12" />
				</linearGradient>
				<radialGradient id="crow-gem" cx=".35" cy=".3" r=".75">
					<stop offset="0" stop-color="#ff8a8a" />
					<stop offset=".45" stop-color="#d0142c" />
					<stop offset="1" stop-color="#6a0714" />
				</radialGradient>
				<radialGradient id="crow-glow" cx=".5" cy=".5" r=".5">
					<stop offset="0" stop-color="#8ea0ec" stop-opacity=".42" />
					<stop offset="1" stop-color="#8ea0ec" stop-opacity="0" />
				</radialGradient>
			</defs>
			<g class="breathe">
				<!-- tailcoat: squared shoulders -->
				<path
					d="M42 262 L46 204 Q50 174 76 163 L102 150 L138 150 L164 163 Q190 174 194 204 L198 262 Z"
					fill="url(#crow-jacket)"
				/>
				<path
					d="M56 190 Q64 172 84 162"
					stroke="#4a4560"
					stroke-width="5"
					stroke-linecap="round"
					fill="none"
					opacity=".45"
				/>
				<!-- black vest, white pleated shirt -->
				<path d="M90 150 L150 150 L120 240 Z" fill="url(#crow-vest)" />
				<path d="M104 150 L136 150 L120 196 Z" fill="#f6f3ee" />
				<g stroke="#d6d0c6" stroke-width="1.1">
					<path d="M114 158 L117 188" />
					<path d="M126 158 L123 188" />
					<path d="M120 166 L120 194" />
				</g>
				<circle cx="120" cy="208" r="2.4" fill="#3a3448" />
				<circle cx="120" cy="221" r="2.4" fill="#3a3448" />
				<!-- satin peak lapels -->
				<path
					d="M86 151 L100 151 L122 240 L114 248 L95 198 L72 178 L84 171 Z"
					fill="url(#crow-lapelL)"
				/>
				<path
					d="M154 151 L140 151 L118 240 L126 248 L145 198 L168 178 L156 171 Z"
					fill="url(#crow-lapelR)"
				/>
				<!-- jewel brooch and gold name tag -->
				<circle cx="153" cy="188" r="5.6" fill="url(#crow-gold)" />
				<circle cx="153" cy="188" r="4" fill="url(#crow-gem)" />
				<circle cx="151.6" cy="186.6" r="1.2" fill="#fff" opacity=".8" />
				<rect
					x="152"
					y="200"
					width="30"
					height="9"
					rx="2"
					fill="url(#crow-gold)"
					transform="rotate(-4 167 204)"
				/>
				<text
					x="167"
					y="206.6"
					font-size="5.6"
					font-family="Georgia, serif"
					font-weight="700"
					text-anchor="middle"
					fill="#4a2c00"
					letter-spacing=".6"
					transform="rotate(-4 167 204)"
				>
					CORVUS
				</text>
				<!-- bow tie -->
				<g transform="translate(120 157)">
					<path d="M-3 0 Q-12 -10 -22 -9 Q-26 0 -22 9 Q-12 10 -3 0 Z" fill="#0d0b11" />
					<path d="M3 0 Q12 -10 22 -9 Q26 0 22 9 Q12 10 3 0 Z" fill="#0d0b11" />
					<path
						d="M-19 -5 Q-12 -6 -6 -2"
						stroke="#4e4862"
						stroke-width="1.8"
						fill="none"
						stroke-linecap="round"
					/>
					<path
						d="M19 -5 Q12 -6 6 -2"
						stroke="#4e4862"
						stroke-width="1.8"
						fill="none"
						stroke-linecap="round"
					/>
					<rect x="-5" y="-5.5" width="10" height="11" rx="3.5" fill="#1d1a24" />
				</g>

				<!-- head: a real crow, three-quarters to the left -->
				<g class="head">
					<g transform="translate(124 146) scale(1.1) translate(-124 -140)">
						<!-- shaggy throat hackles over the collar -->
						<path
							d="M100 112 Q93 128 97 143 Q101 137 105 141 Q108 149 113 144 Q117 150 122 144 Q128 149 132 142 Q138 145 141 137 Q146 133 148 122 Z"
							fill="#0e0d13"
						/>
						<!-- beak: massive, culmen curving to a hooked tip -->
						<path
							d="M114 66 Q74 62 40 92 Q30 101 34 108 Q38 104 46 103 Q80 102 116 108 Z"
							fill="url(#crow-beak)"
						/>
						<path d="M116 108 Q80 104 46 104 Q50 112 60 113 Q90 118 112 120 Z" fill="#1a191f" />
						<path
							d="M44 104 Q82 102 108 108"
							stroke="#060508"
							stroke-width="1.8"
							fill="none"
							stroke-linecap="round"
						/>
						<path
							d="M104 70 Q74 70 48 90"
							stroke="#9c99a8"
							stroke-width="2.4"
							fill="none"
							stroke-linecap="round"
							opacity=".55"
						/>
						<!-- skull: flat crown, sleek nape -->
						<path
							d="M104 92 Q100 62 124 53 Q146 46 162 55 Q174 64 173 88 Q173 112 162 124 Q150 134 130 134 Q112 132 104 118 Q100 106 104 92 Z"
							fill="url(#crow-head)"
						/>
						<ellipse
							cx="142"
							cy="61"
							rx="26"
							ry="10"
							fill="url(#crow-glow)"
							transform="rotate(-10 142 61)"
						/>
						<ellipse cx="163" cy="96" rx="9" ry="24" fill="url(#crow-glow)" opacity=".6" />
						<!-- bristles over the base of the beak -->
						<path
							d="M122 60 Q104 60 88 72 Q98 72 102 75 Q92 80 90 88 Q100 85 106 88 Q100 93 100 100 Q110 96 118 92 Z"
							fill="#17161f"
						/>
						<!-- eye: dark, glossy, calm -->
						<circle cx="130" cy="80" r="7.6" fill="#08070a" />
						<circle cx="130" cy="80" r="6.4" fill="url(#crow-eye)" />
						<circle cx="132.4" cy="77.6" r="2.1" fill="#fff" />
						<circle cx="127.6" cy="82.6" r=".9" fill="#fff" opacity=".6" />
						<circle class="lid" cx="130" cy="80" r="8" fill="#121118" />
						<path d="M120 77 Q130 67 142 74 L141 77.5 Q131 72.5 121 80 Z" fill="#121118" />
						<path d="M121 79.5 Q131 72.5 141 77.5" stroke="#3a3850" stroke-width="1" fill="none" />
					</g>
				</g>
			</g>
		</svg>
	</div>
{:else}
	<div
		class="wing"
		class:left={side === 'left'}
		class:riffle={shuffling}
		style:left="{x}px"
		style:top="{y}px"
		aria-hidden="true"
	>
		<div class="flick" bind:this={wingEl}>
			<svg viewBox="0 0 56 62">
				<!-- sleeve over the rail, shirt cuff, gold cufflink -->
				<path d="M12 0 L44 0 L42 15 L14 17 Z" fill="url(#crow-jacket)" />
				<path d="M17 2 L17 14" stroke="#4a4560" stroke-width="2" opacity=".45" />
				<path d="M13 14 L43 12 L44 20 L14 22 Z" fill="#f6f3ee" />
				<circle cx="37" cy="16.6" r="2.2" fill="url(#crow-gold)" />
				<!-- white glove, resting on the felt -->
				<g fill="#f4f2ef" stroke="#c9c3d2" stroke-width="1">
					<rect x="13.5" y="31" width="7.2" height="21" rx="3.6" />
					<rect x="20.6" y="32" width="7.2" height="24" rx="3.6" />
					<rect x="27.7" y="32" width="7.2" height="23" rx="3.6" />
					<rect x="34.8" y="31" width="7" height="19" rx="3.5" />
					<path d="M14 21 Q11 30 14 38 L42 38 Q46 30 43 20 Z" />
				</g>
				<g stroke="#d4cede" stroke-width="1.2" stroke-linecap="round">
					<path d="M22 24 L22.5 33" />
					<path d="M28.5 24 L28.5 34" />
					<path d="M35 24 L34.5 33" />
				</g>
			</svg>
		</div>
	</div>
{/if}

<style>
	.crow {
		position: absolute;
		width: 154px;
		height: 168px;
		margin-left: -77px;
		pointer-events: none;
	}
	.crow svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.breathe {
		animation: breathe 3.2s ease-in-out infinite;
	}
	.head {
		transform-origin: 124px 150px;
		transition: transform 0.22s cubic-bezier(0.3, 0.8, 0.3, 1);
	}
	.right .head {
		transform: scaleX(-1);
	}
	.lid {
		transform-box: fill-box;
		transform-origin: 50% 0;
		transform: scaleY(0);
		transition: transform 0.07s;
	}
	.blink .lid {
		transform: scaleY(1);
	}
	.wing {
		position: absolute;
		width: 34px;
		height: 38px;
		margin: -28px 0 0 -17px;
		pointer-events: none;
		filter: drop-shadow(0 3px 3px rgba(0, 0, 0, 0.45));
	}
	.wing.left {
		transform: scaleX(-1);
	}
	.flick {
		width: 100%;
		height: 100%;
		transform-origin: 50% 10%;
	}
	.flick svg {
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.riffle .flick {
		animation: riffle 0.16s ease-in-out infinite alternate;
	}
	.wing.left.riffle .flick {
		animation-delay: 0.08s;
	}
	@keyframes breathe {
		50% {
			transform: translateY(1.5px);
		}
	}
	@keyframes riffle {
		to {
			transform: rotate(-8deg) translateY(2px);
		}
	}
	:global(.low-effects) .breathe,
	:global(.low-effects) .riffle .flick {
		animation: none;
	}
</style>
