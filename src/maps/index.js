import coast from './coast.js';
import city from './city.js';
import alpine from './alpine.js';
import snow from './snow.js';
import canyon from './canyon.js';
import jungle from './jungle.js';
import canal from './canal.js';
import space from './space.js';
import airport from './airport.js';
import volcano from './volcano.js';
import mirage from './mirage.js';
import sunken from './sunken.js';
import studio from './studio.js';
import dam from './dam.js';
import toyroom from './toyroom.js';
import coaster from './coaster.js';

coast.weatherLabel ??= 'CLEAR';
city.weatherLabel ??= 'NIGHT';
alpine.weatherLabel ??= 'SUNNY';

export const MAPS = [coast, city, alpine, snow, canyon, jungle, canal, space, airport, volcano, mirage, sunken, studio, dam, toyroom, coaster].filter(Boolean);
export const MAP_BY_ID = Object.fromEntries(MAPS.map((m) => [m.id, m]));
