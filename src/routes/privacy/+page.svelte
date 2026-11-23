<svelte:head><title>Privacy · shuffle</title></svelte:head>

<main class="mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-5 pt-10 pb-12 text-ink/80">
	<h1 class="font-display text-4xl text-lamp">Privacy</h1>
	<p>shuffle is a card table for a group of friends. No real money, no ads, no tracking.</p>

	<h2 class="text-lg text-ink">What we keep</h2>
	<ul class="list-disc space-y-1 pl-5">
		<li>From Google sign-in: your name, email address and profile picture.</li>
		<li>The tables you join and your game results, for the history and leaderboard.</li>
		<li>A sign-in session in your browser so a refresh keeps you at the table.</li>
	</ul>

	<h2 class="text-lg text-ink">Who can see it</h2>
	<p>
		Other players see your name, picture and play. The person who runs the site can see the
		database, including cards. Data is stored with Convex and the site is served by Vercel. Nothing
		is sold or shared with anyone else.
	</p>

	<h2 class="text-lg text-ink">Deleting it</h2>
	<p>
		Email <a class="text-lamp underline" href="mailto:shuffle-support@p1a.in">
			shuffle-support@p1a.in
		</a>
		and we will delete your account and history.
	</p>

	<a class="btn-ghost mt-4 self-start" href="/">Back to the table</a>
</main>
