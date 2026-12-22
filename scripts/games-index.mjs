// Writes web/games/index.json, the list of routes shown on the home screen.
// GitHub Pages cannot list a folder, so the list is generated at `npm start` and at deployment.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gamesIndex } from '../web/src/core.js';

const dir = new URL('../web/games/', import.meta.url);
const files = readdirSync(dir).filter(name => name.endsWith('.yaml')).map(name => ({ slug: name.slice(0, -5), text: readFileSync(new URL(name, dir), 'utf8') }));
const { games, errors } = gamesIndex(files);
for (const error of errors) console.warn(`games-index: vynechávám ${error}`);
writeFileSync(new URL('index.json', dir), JSON.stringify({ games }, null, 1) + '\n');
console.log(`games-index: ${games.length} her → web/games/index.json`);
