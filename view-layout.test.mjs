import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DISPLAY_MODES,layoutMode} from './view-layout.mjs';
test('all three saved modes work and invalid legacy preferences fall back to cards',()=>{
 for(const mode of DISPLAY_MODES)assert.equal(layoutMode(mode),mode);
 assert.equal(layoutMode('wide'),'grid');assert.equal(layoutMode(null),'grid');
 const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
 for(const mode of DISPLAY_MODES)assert.match(html,new RegExp('id="'+mode+'-mode"'));
 assert.doesNotMatch(html,/source-options|sources-open|id="endpoint"/);
});
test('bento and portrait layout rules use distinct responsive dimensions',()=>{
 const css=readFileSync(new URL('./style.css',import.meta.url),'utf8');
 assert.match(css,/\.catalog\.grid \.poster\{height:auto;aspect-ratio:2\/3/);
 assert.match(css,/\.catalog\.bento .+grid-column:span 2;grid-row:span 2/);
 assert.match(css,/\.catalog\.list \.poster \.cover-image\{object-fit:contain/);
});
