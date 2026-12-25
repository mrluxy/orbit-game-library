import test from 'node:test';
import assert from 'node:assert/strict';
import {LANGUAGES,resolveLanguage,chooseLanguage,translate} from './i18n.mjs';
import {MESSAGES} from './locale-messages.mjs';
test('prefer explicit choice, then saved setting, then supported browser language',()=>{
 assert.equal(chooseLanguage({explicit:'ar-SA',saved:'fr',navigatorLanguages:['en-US']}),'ar');
 assert.equal(chooseLanguage({saved:'pt-PT',navigatorLanguages:['en-US']}),'pt-BR');
 assert.equal(chooseLanguage({navigatorLanguages:['de-DE','tl-PH']}),'fil');
 assert.equal(chooseLanguage({navigatorLanguages:['xx-XX']}),'en');
 assert.equal(resolveLanguage('bn-BD'),'bn');
 assert.equal(LANGUAGES.ar.dir,'rtl');
});
test('all supported languages have nonempty UI translations',()=>{
 for(const [key,row] of Object.entries(MESSAGES)){
   assert.equal(row.length,6,key);
   assert.ok(row.every(x=>typeof x==='string'&&x.trim()),key);
 }
 for(const language of Object.keys(LANGUAGES)){
   assert.ok(translate('Tous les jeux',language));
   assert.ok(translate('Rechercher un jeu…',language));
   assert.ok(translate('Captures d’écran',language));
   assert.equal(translate('Actual Game Name: v1.2',language),'Actual Game Name: v1.2');
 }
});
test('translation preserves whitespace, unknown source data and French original',()=>{
 assert.equal(translate(' Tous les jeux ','en'),' All games ');
 assert.equal(translate('Cache · ','pt-BR'),'Cache · ');
 assert.equal(translate('Source: an unknown title','ar'),'Source: an unknown title');
 assert.equal(translate('Date non renseignée','fr'),'Date non renseignée');
});

test('new catalogue source controls have explicit translations in every locale',async()=>{
  const {MESSAGES}=await import('./locale-messages.mjs');
  for(const key of ['Sources visibles','Genre non renseigné','JEUX UNIQUES','Après regroupement des sources','Synchronisation des catalogues…','Sélectionne au moins une source.'])assert.equal(MESSAGES[key].filter(Boolean).length,6,key);
});
