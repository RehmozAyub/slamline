// What there is to do on each track besides racing: three objectives, each worth a star (progress.js).
//   { id, name, desc, deed, need = 1 }          done once the deed (session.js, deed()) was done `need` times in one race
//   { id, name, desc, deed, need, best: true }  done once its largest value in one race is at least `need`
//   { id, name, desc, deed, under }             done when its value is at most `under` (a lap time)
//   ... without: '<deed>'                       and only while that was not done in this race
import { MAP_DATA } from './layouts.js';

export const OBJECTIVES = {
  coast: [
    { id: 'cliffspin', name: 'CLIFF DANCER', desc: 'Drift off the cliff jump and land a flat spin', deed: 'spin' },
    { id: 'lighthouse', name: 'LIGHTS OUT', desc: 'Take a rival down by the lighthouse', deed: 'sig:landmark' },
    { id: 'unarmed', name: 'BARE HANDS', desc: 'Win without using a power-up', deed: 'win', without: 'power' },
  ],
  city: [
    { id: 'wall', name: 'WALLFLOWER', desc: 'Ride the neon wall twice in one race', deed: 'wallride', need: 2 },
    { id: 'ratrun', name: 'RAT RUN', desc: 'Take 5 shortcuts in one race', deed: 'shortcut', need: 5 },
    { id: 'nightshift', name: 'NIGHT SHIFT', desc: 'Take down 8 rivals in one race', deed: 'takedown', need: 8 },
  ],
  alpine: [
    { id: 'skidonut', name: 'APRES-SKI', desc: 'Hold the drift off the ski jump and land a donut', deed: 'donut' },
    { id: 'slalom', name: 'SLALOM', desc: 'Drift 8 times in one race', deed: 'drift', need: 8 },
    { id: 'peak', name: 'PEAK TIME', desc: 'Drive a lap in under 43 seconds', deed: 'lap', under: 43 },
  ],
  snow: [
    { id: 'bobsleigh', name: 'BOBSLEIGH TEAM', desc: 'Stay up on the bobsleigh wall for 1.5 seconds', deed: 'wallride', need: 1.5, best: true },
    { id: 'skating', name: 'SKATING LESSON', desc: 'Take a rival down on the frozen lake', deed: 'sig:landmark' },
    { id: 'coldblood', name: 'COLD BLOOD', desc: 'Win without a single crash', deed: 'win', without: 'wreck' },
  ],
  canyon: [
    { id: 'gorge', name: 'MIND THE GAP', desc: 'Fly the broken bridge 3 times in one race', deed: 'jump', need: 3 },
    { id: 'wanted', name: 'WANTED', desc: 'Get your own back on a rival who wrecked you', deed: 'payback' },
    { id: 'highnoon', name: 'HIGH NOON', desc: 'Take down 6 rivals before you crash even once', deed: 'takedown', need: 6, without: 'wreck' },
  ],
  jungle: [
    { id: 'machete', name: 'MACHETE', desc: 'Smash through 2 fences in one race', deed: 'fence', need: 2 },
    { id: 'mudslide', name: 'MUDSLIDE', desc: 'Send a rival sliding on your oil', deed: 'takedown:SLICKED' },
    { id: 'king', name: 'KING OF THE JUNGLE', desc: 'Lead for 80 seconds in one race', deed: 'lead', need: 80, best: true },
  ],
  canal: [
    { id: 'narrow', name: 'NARROW STREETS', desc: 'Squeeze past 5 rivals in one race', deed: 'nearmiss', need: 5 },
    { id: 'dutchman', name: 'FLYING DUTCHMAN', desc: 'Get airborne 8 times in one race', deed: 'air', need: 8 },
    { id: 'chain', name: 'BICYCLE CHAIN', desc: 'Reach a ×5 chain', deed: 'chain', need: 5, best: true },
  ],
  space: [
    { id: 'spacedonut', name: 'RINGS OF SUGAR', desc: 'Land a donut in low gravity', deed: 'donut' },
    { id: 'billiards', name: 'SPACE BILLIARDS', desc: 'Hit 2 rivals with ricochets in one race', deed: 'takedown:RICOCHET TAKEDOWN', need: 2 },
    { id: 'escape', name: 'ESCAPE VELOCITY', desc: 'Reach 350 km/h', deed: 'speed', need: 350, best: true },
  ],
  airport: [
    { id: 'jetwash', name: 'JET WASH', desc: 'Ride behind a jet on its take-off run', deed: 'blast' },
    { id: 'dutyfree', name: 'DUTY FREE', desc: 'Pick up 26 boost rings in one race', deed: 'boost', need: 26 },
    { id: 'longhaul', name: 'LONG HAUL', desc: 'Win without taking a shortcut', deed: 'win', without: 'shortcut' },
  ],
  volcano: [
    { id: 'eruption', name: 'SHOCK THERAPY', desc: 'Shockwave 3 rivals in one race', deed: 'takedown:SHOCKWAVE', need: 3 },
    { id: 'loopexit', name: 'LOOP LANDLORD', desc: 'Take a rival down as they leave the loop', deed: 'sig:landmark' },
    { id: 'hotlap', name: 'HOT LAP', desc: 'Drive a lap in under 56 seconds', deed: 'lap', under: 56 },
  ],
  mirage: [
    { id: 'dunes', name: 'DUNE SURFER', desc: 'Ride the dune wall on all 3 laps', deed: 'wallride', need: 3 },
    { id: 'spender', name: 'BIG SPENDER', desc: 'Use 6 power-ups in one race', deed: 'power', need: 6 },
    { id: 'whirlwind', name: 'WHIRLWIND', desc: 'Land 3 donuts in one race', deed: 'donut', need: 3 },
  ],
};
for (const [id, d] of Object.entries(MAP_DATA)) if (d) OBJECTIVES[id] = d.objectives;
