export const DISPLAY_MODES=Object.freeze(['grid','list','bento']);
export function layoutMode(value){return DISPLAY_MODES.includes(value)?value:'grid';}
