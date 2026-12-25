import {decode,lookupTitle,normalize} from './catalog.mjs?v=7.7';

function clean(value){
  return decode(value).replace(/[™®]/g,'').replace(/^\s*#\d+\s+[–-]\s+/,'')
    .replace(/\s*(?:\[|\()\s*(?:DODI|KaOs|Xatab|SteamRIP|Tiny ?Repacks|GOG|MULTI\d+|v\s*\d|Build\s+\d).*$/i,'')
    .replace(/[\s.]+(?:v\s*\d+\.\d|build[ .]\d+|MULTI\d+|REPACK-KaOs).*$/i,'')
    .replace(/\s+[–—-]\s+(?:v\s*\d|build\s+\d|update\s+\d|patch\s+(?:from|to|v?\s*\d)).*$/i,'')
    .replace(/\s+\+\s+(?:\d+\s+)?DLCs?\b.*$/i,'').trim();
}
const keyOf=value=>normalize(value).replace(/[’']/g,'').replace(/[^\p{L}\p{N}+]+/gu,' ').trim();
export const canonicalTitle=title=>clean(title);
export function identity(title){
  const cleaned=clean(title), base=keyOf(lookupTitle(cleaned));
  // Preserve distinct releases whose official identity can differ.
  const edition=cleaned.match(/\b(legacy|enhanced|remastered|remaster|remake)\b/i)?.[1]?.toLowerCase();
  return edition&&!base.split(' ').includes(edition)?base+' '+edition:base;
}
