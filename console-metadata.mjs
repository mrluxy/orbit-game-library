// Factual CC0 Wikidata genres, including titles without a Steam/GOG listing.
import {metadataTitles} from './steam-metadata.mjs?v=7.5';
import {referenceGenres} from './reference-metadata.mjs?v=7.4';
import {normalize} from './catalog.mjs?v=7.4';
const key=value=>normalize(value).replace(/[’']/g,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
export function consoleTitles(title){const variants=metadataTitles(title);const last=variants.at(-1)||'';const base=last.replace(/\s+remake\s*\(\d{4}\)\s*$/i,'').trim();return [...new Set([...variants,base].filter(Boolean))];}
export function buildConsoleIndex(data){if(data?.version!==1||data.source!=='Wikidata CC0'||!Array.isArray(data.rows)||data.rows.length>100000)throw Error('Index console invalide');const groups=new Map();for(const row of data.rows){if(!Array.isArray(row)||row.length!==3||typeof row[0]!=='string'||row[0].length>250||!/^Q\d+$/.test(row[1])||!Array.isArray(row[2]))throw Error('Ligne console invalide');const k=key(row[0]),named=referenceGenres(row[2]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(named);}return groups;}
export function consoleGenres(index,title){for(const name of consoleTitles(title)){const list=index?.get(key(name));if(!list?.length)continue;const common=list[0].filter(g=>list.every(x=>x.some(y=>key(y)===key(g))));if(common.length)return common;}return [];}
export function enrichConsoleGenres(game,index){const names=consoleGenres(index,game.title);if(names.length)game.tagNames=[...new Set([...(game.tagNames||[]),...names])];return names;}
