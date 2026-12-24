import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseUpcomingPost,parseUpcomingTitles,buildUpcomingSnapshot,validateUpcomingSnapshot,filterUpcoming} from './upcoming.mjs';
const source='https://example.com/wp-json/wp/v2';
const post={id:12,slug:'upcoming-repacks-10',title:{rendered:'Upcoming Repacks'},modified:'2026-12-24T11:00:00',link:'https://example.com/upcoming-repacks-10/'};
test('select only canonical upcoming announcement, newest revision first',()=>{
 assert.equal(chooseUpcomingPost([{...post,id:13,slug:'latest-repacks'},{...post,id:14,modified:'2026-12-23T12:00:00'},post]).id,12);
 assert.equal(chooseUpcomingPost([{...post,title:{rendered:'My Upcoming Repacks'}}]),null);
});
test('extract only marked titles inside upcoming block; skip duplicates, comments, other content',()=>{
 const html='<h3><!--<span>⇢ Fake</span>--><div><br><span style="color:#339966">⇢ Game &amp; More</span><br><span>⇢ Other, v1.2</span><br><span>⇢ Game &amp; More</span><span>Not a title</span></div></h3><p><span>⇢ Latest game</span></p>';
 assert.deepEqual(parseUpcomingTitles(html),['Game & More','Other, v1.2']);
 assert.throws(()=>parseUpcomingTitles('<p>⇢ Other</p>'));
 const snapshot=buildUpcomingSnapshot({...post,content:{rendered:html}},source);
 assert.deepEqual(validateUpcomingSnapshot(snapshot,source),snapshot);
 assert.throws(()=>validateUpcomingSnapshot({...snapshot,link:'https://elsewhere.com/a'},source));
});
test('search respects accents, sort keeps original positions; default preserves source order',()=>{
 const rows=filterUpcoming(['Zeta','Éclair','Alpha']);
 assert.deepEqual(rows.map(x=>x.title),['Zeta','Éclair','Alpha']);
 assert.deepEqual(filterUpcoming(['Zeta','Éclair','Alpha'],'eclair').map(x=>x.position),[2]);
 assert.deepEqual(filterUpcoming(['Zeta','Éclair','Alpha'],'','title-asc').map(x=>x.position),[3,2,1]);
});
