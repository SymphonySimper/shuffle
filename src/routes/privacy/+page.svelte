<script lang="ts">
	import TopBar from '#lib/ui/kit/TopBar.svelte';
</script>

<svelte:head><title>Privacy · shuffle</title></svelte:head>

<main class="lounge min-h-dvh">
	<div class="col">
		<TopBar title="PRIVACY" />
		<p class="lead">
			shuffle is a card table for a group of friends. No real money, no ads, no tracking.
		</p>

		<section>
			<h2>What we keep</h2>
			<ul>
				<li>From Google sign-in: your name, email address and profile picture.</li>
				<li>The tables you join and your game results, for the history and leaderboard.</li>
				<li>A sign-in session in your browser so a refresh keeps you at the table.</li>
			</ul>
		</section>

		<section>
			<h2>Who can see it</h2>
			<p>
				Other players see your name, picture and play. The person who runs the site can see the
				database, including cards. Data is stored with Convex and the site is served by Vercel.
				Nothing is sold or shared with anyone else.
			</p>
		</section>

		<section>
			<h2>Deleting it</h2>
			<p>
				Email <a href="mailto:shuffle-support@p1a.in">shuffle-support@p1a.in</a> and we will delete your
				account and history.
			</p>
		</section>
	</div>
</main>

<style>
	.col {
		position: relative;
		z-index: 1;
		max-width: 420px;
		margin: 0 auto;
		padding: 14px 16px calc(28px + env(safe-area-inset-bottom));
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.lead {
		margin: 4px 6px 0;
		font: 700 16px/1.45 var(--font-body);
		color: rgba(255, 246, 230, 0.85);
	}
	section {
		padding: 14px 16px 16px;
		border-radius: 20px;
		background: rgba(24, 8, 30, 0.88);
	}
	h2 {
		margin: 0 0 8px;
		font: 19px var(--font-chunky);
		letter-spacing: 0.3px;
		color: #ffcf4a;
	}
	p,
	li {
		margin: 0;
		font: 700 15px/1.45 var(--font-body);
		color: rgba(255, 246, 230, 0.8);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	li {
		position: relative;
		padding-left: 18px;
	}
	/* a little brass chip for a bullet */
	li::before {
		content: '';
		position: absolute;
		left: 2px;
		top: 0.5em;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: #ffcf4a;
		box-shadow: 0 2px 0 #a8650a;
	}
	a {
		color: #ffcf4a;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	/* selectable, so the address can be copied */
	p,
	li,
	a {
		-webkit-user-select: text;
		user-select: text;
	}
</style>
