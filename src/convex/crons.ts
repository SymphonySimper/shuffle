import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();
crons.daily('end idle games', { hourUTC: 9, minuteUTC: 0 }, internal.games.endIdleGames, {});
crons.daily('prune emotes', { hourUTC: 9, minuteUTC: 10 }, internal.social.pruneEmotes, {});
crons.interval('close idle lobbies', { minutes: 10 }, internal.maintenance.closeIdleLobbies, {});
crons.daily('prune old rooms', { hourUTC: 9, minuteUTC: 20 }, internal.maintenance.pruneRooms, {});
export default crons;
