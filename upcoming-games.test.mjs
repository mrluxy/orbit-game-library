import test from 'node:test';
import assert from 'node:assert/strict';
import {safeSteamImage,validateUpcomingGames,upcomingGame} from './upcoming-games.mjs';
const date='2026-12-24T11:00:00Z',image='https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/123/header.jpg?t=123';
const game={appid:123,name:'Example',match:'exact',type:'game',cover:image,screenshots:[{thumb:image,full:image}],genres:['Action'],excerpt:'Example game.'};
test('only still Steam assets for the matched app are accepted',()=>{
 assert.equal(safeSteamImage(image,123),image);
 assert.equal(safeSteamImage(image,124),null);assert.equal(safeSteamImage(image.replace('.jpg','.webm'),123),null);
 assert.equal(safeSteamImage(image.replace('shared.akamai.steamstatic.com','unrelated.example'),123),null);
});
test('index requires exact title/version match or explicitly known edition fallback',()=>{
 const raw={version:1,generatedAt:date,titles:{'Example, v1.2':{checkedAt:date,game},'Other':{checkedAt:date,game},'Example: Gold Edition':{checkedAt:date,game:{...game,match:'base'}},'Missing':{checkedAt:date,game:null}}};
 const index=validateUpcomingGames(raw);
 assert.equal(index.titles['Example, v1.2'].game.appid,123);assert.equal(index.titles.Other,undefined);assert.equal(index.titles['Example: Gold Edition'].game.match,'base');
 const result=upcomingGame({title:'Example, v1.2',position:1},{modified:date,link:'https://example.com/upcoming'},index);
 assert.equal(result.upcoming,true);assert.equal(result.upcomingMeta.appid,123);assert.equal(typeof result.id,'string');assert.equal(result.tags.length,0);
 assert.equal(upcomingGame({title:'Missing',position:2},{modified:date},index).upcomingMeta,null);
});
