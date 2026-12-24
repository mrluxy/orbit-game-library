import fs from 'node:fs';
import {buildSnapshot,validateSnapshot} from '../popularity.mjs';
const [cachePath,chartPath,outputPath]=process.argv.slice(2);
const catalogue=JSON.parse(fs.readFileSync(cachePath,'utf8'));
const chart=JSON.parse(fs.readFileSync(chartPath,'utf8'));
const snapshot=validateSnapshot(buildSnapshot(catalogue.posts,chart));
if(!snapshot.matchedApps)throw new Error('No matches: refuse to publish empty chart');
fs.writeFileSync(outputPath,JSON.stringify(snapshot)+'\n');
console.log(snapshot.matchedApps+' distinct apps / '+snapshot.rows.length+' catalogue entries matched');
