// What each car can do that the others can't: one ability per car (config.js CAR_DEFS), always on, no
// button. Every number that makes up an ability is in this file; the hooks read them off `v.perk` without
// asking which car it is: vehicle.js (kick, flow, rough), shortcut.js (glide), burnout.js (slipstream, near
// misses, side hits, drifts, the flame), session.js (rivals, effects). AI rivals have them too.

// a car without any: what every number means, and the usual rules
export const PLAIN = {
  id: null, name: '', text: '',
  kick: 0, kickTime: 0, kickRest: 0, // m/s2 on top for the first kickTime s of a boost, if the last one is kickRest s ago
  draftRange: 16, draftSide: 1.9, draftGain: 1, // slipstream: reach behind a car and to its side (m), times the boost
  nearMiss: 1, // times the boost
  sideHit: Infinity, sideRam: 1, // a side hit this hard (m/s) wrecks; an AI's side hit wrecks a player at this share of the usual
  flow: 0, flowTime: 1, // share of top speed gained after flowTime s without touching a wall
  driftGain: 1, rough: 1, // times the boost of a drift; share of what sand, snow, ice and water do to it
  wash: 0, washSide: 0, washRange: 0, washWide: 0, // its boost flame: push back and aside (m/s2), reach behind and to the side (m)
  glide: 1, airSteer: 0, // share of the usual gravity in the air; share of the road's width it can steer across up there
};

const ABILITIES = {
  kick: { name: 'KICKSTART', text: 'Every boost begins with a kick', kick: 34, kickTime: 0.45, kickRest: 4 },
  slip: { name: 'SLIPSTREAMER', text: 'Slipstreams from twice as far back', draftRange: 36, draftSide: 2.7, draftGain: 2 },
  daredevil: { name: 'DAREDEVIL', text: 'Near misses pay double boost', nearMiss: 2 },
  ram: { name: 'BATTERING RAM', text: 'A knock from its side wrecks rivals', sideHit: 4, sideRam: 0.6 },
  flow: { name: 'CLEAN RUN', text: 'Faster the longer it avoids the walls', flow: 0.06, flowTime: 12 },
  terrain: { name: 'ALL-TERRAIN', text: 'Loves drifts, shrugs off sand and ice', driftGain: 1.7, rough: 0.25 },
  wash: { name: 'AFTERBURNER', text: 'Boost flame shoves off cars behind it', wash: 26, washSide: 60, washRange: 15, washWide: 2.6 },
  glide: { name: 'GLIDER', text: 'Flies further and steers in the air', glide: 0.78, airSteer: 0.6 },
};

export const abilityOf = (id) => ({ ...PLAIN, ...ABILITIES[id], id });

// how hard a boost flame pushes a car `back` m behind it and `lat` m to its side: 0 (out of it) - 1
export function flamePush(back, lat, perk) {
  if (!perk.wash || back < 2 || back > perk.washRange || Math.abs(lat) > perk.washWide) return 0;
  return 1 - 0.6 * ((back - 2) / (perk.washRange - 2));
}
