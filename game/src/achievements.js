// Things to do over a whole career, each worth 1-3 stars (progress.js works them out). What is counted:
//   total: [deeds]   how often these deeds (session.js, deed()) were done, all races together
//   sum: deed        its values added up (seconds in the air)
//   race: deed       how often it was done within one race, the best race so far
//   top: deed        its largest value so far
//   each: [deeds]    how many of these were done at least once
//   without: deed    with total: only when that was not done in the same race
//   of: 'takedowns' | 'signatures' | 'tracks' (won) | 'cars' (won with) | 'full' (tracks with all six stars)
// secret: only its name shows until it is done.
export const ACHIEVEMENTS = [
  { id: 'rookie', name: 'ROOKIE NUMBERS', desc: 'Take down 25 rivals', stars: 1, of: 'takedowns', need: 25 },
  { id: 'crew', name: 'WRECKING CREW', desc: 'Take down 100 rivals', stars: 2, of: 'takedowns', need: 100 },
  { id: 'scrap', name: 'SCRAP DEALER', desc: 'Take down 300 rivals', stars: 3, of: 'takedowns', need: 300 },
  { id: 'domino', name: 'DOMINO DAY', desc: 'Take down 10 rivals in one race', stars: 2, race: 'takedown', need: 10 },
  { id: 'grinder', name: 'DAILY GRIND', desc: 'Pin 10 rivals against a wall', stars: 1, total: ['takedown:GRINDER'], need: 10 },
  { id: 'strike', name: 'AIR SUPERIORITY', desc: 'Hit 3 rivals from the air', stars: 2, total: ['takedown:AIR STRIKE'], need: 3 },
  { id: 'crush', name: 'SOFT LANDING', desc: 'Land on 2 rivals', stars: 2, total: ['takedown:LANDED ON'], need: 2 },
  { id: 'toolbox', name: 'FULL TOOLBOX', desc: 'Take rivals down with all 4 power-ups', stars: 2, each: ['takedown:SHOCKWAVE', 'takedown:RICOCHET TAKEDOWN', 'takedown:STRUCK DOWN', 'takedown:SLICKED'], need: 4 },
  { id: 'train', name: 'MIND THE TRAIN', desc: 'Shove a rival under a train', stars: 3, total: ['takedown:TRAIN WRECK'], need: 1 },
  { id: 'payback', name: 'NOTHING PERSONAL', desc: 'Get payback 10 times', stars: 1, total: ['payback'], need: 10 },
  { id: 'gymnast', name: 'GYMNAST', desc: 'Land 10 spins or barrel rolls', stars: 1, total: ['spin', 'roll', 'donut'], need: 10 },
  { id: 'baker', name: 'BAKER\'S DOZEN', desc: 'Land 13 donuts', stars: 2, total: ['donut'], need: 13 },
  { id: 'flyer', name: 'FREQUENT FLYER', desc: 'Spend 3 minutes in the air', stars: 1, sum: 'air', need: 180, unit: 's' },
  { id: 'chain', name: 'FULL CHAIN', desc: 'Reach a ×5 chain', stars: 1, top: 'chain', need: 5 },
  { id: 'needles', name: 'THREADING NEEDLES', desc: 'Squeeze past 8 rivals in one race', stars: 2, race: 'nearmiss', need: 8 },
  { id: 'fences', name: 'FENCE INSPECTOR', desc: 'Smash through 20 fences', stars: 1, total: ['fence'], need: 20 },
  { id: 'dizzy', name: 'WHICH WAY IS UP', desc: 'Drive 30 loops and corkscrews', stars: 1, total: ['loop', 'corkscrew'], need: 30 },
  { id: 'sights', name: 'SIGHTSEER', desc: 'Find 10 signature spots', stars: 1, of: 'signatures', need: 10 },
  { id: 'guide', name: 'TOUR GUIDE', desc: 'Find 30 signature spots', stars: 3, of: 'signatures', need: 30 },
  { id: 'roadtrip', name: 'ROAD TRIP', desc: 'Win on 5 tracks', stars: 1, of: 'tracks', need: 5 },
  { id: 'world', name: 'WORLD TOUR', desc: 'Win on 11 tracks', stars: 3, of: 'tracks', need: 11 },
  { id: 'garage', name: 'TEST DRIVER', desc: 'Win with all 8 cars', stars: 3, of: 'cars', need: 8 },
  { id: 'full', name: 'PERFECTIONIST', desc: 'Earn all six stars on a track', stars: 2, of: 'full', need: 1 },
  { id: 'more', name: 'JUST ONE MORE', desc: 'Finish 50 races', stars: 1, total: ['finish'], need: 50 },
  { id: 'dummy', name: 'CRASH TEST DUMMY', desc: 'Wreck your own car 50 times', stars: 1, total: ['wreck'], need: 50, secret: true },
  { id: 'pacifist', name: 'AFTER YOU', desc: 'Win a race without a single takedown', stars: 2, total: ['win'], without: 'takedown', need: 1, secret: true },
  { id: 'lastfirst', name: 'WHO NEEDS LAPS 1 AND 2', desc: 'Win after starting the final lap in last place', stars: 3, total: ['last-win'], need: 1, secret: true },
];
export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));
