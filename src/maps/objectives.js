// What there is to do on each track besides racing: three objectives, each worth a star (progress.js).
//   { id, name, desc, deed, need = 1 }          done once the deed (session.js, deed()) was done `need` times in one race
//   { id, name, desc, deed, need, best: true }  done once its largest value in one race is at least `need`
import { MAP_DATA } from './layouts.js';

export const OBJECTIVES = {
};
for (const [id, d] of Object.entries(MAP_DATA)) if (d) OBJECTIVES[id] = d.objectives;
