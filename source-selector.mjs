import {SOURCE_IDS} from './multi-source.mjs';
const names={'fitgirl':'FitGirl','skidrow-reloaded':'Skidrow Reloaded'};
const languageText={
 fr:['Sources','Catalogue complet','Catalogue partiel','Données anciennes','Indisponible'],
 en:['Sources','Complete catalog','Partial catalog','Stale data','Unavailable'],
 hi:['स्रोत','पूरा कैटलॉग','आंशिक कैटलॉग','पुराना डेटा','अनुपलब्ध'],
 fil:['Mga source','Kumpletong katalogo','Bahagyang katalogo','Lumang data','Hindi available'],
 'pt-BR':['Fontes','Catálogo completo','Catálogo parcial','Dados desatualizados','Indisponível'],
 ar:['المصادر','كتالوج كامل','كتالوج جزئي','بيانات قديمة','غير متاح'],
 bn:['উৎস','সম্পূর্ণ ক্যাটালগ','আংশিক ক্যাটালগ','পুরোনো ডেটা','অনুপলব্ধ']
};
const labels={complete:1,partial:2,stale:3,unavailable:4};
export const normalizeSelection=values=>SOURCE_IDS.filter(id=>Array.isArray(values)&&values.includes(id));
export function toggleSource(values,id,checked){
 const next=new Set(normalizeSelection(values));if(SOURCE_IDS.includes(id)){if(checked)next.add(id);else next.delete(id);}return normalizeSelection([...next]);
}
export function readSelection(storage,key='orbit.catalogSources'){
 try{const raw=storage.getItem(key);if(raw===null)return ['fitgirl'];return normalizeSelection(JSON.parse(raw));}catch{return ['fitgirl'];}
}
export function writeSelection(storage,values,key='orbit.catalogSources'){
 try{storage.setItem(key,JSON.stringify(normalizeSelection(values)));}catch{}
}
// Does not start any request; callers supply qualified status and rerender results.
export function mountSourceSelector(container,{selected=['fitgirl'],sources=[],locale='fr',onChange=()=>{}}={}){
 let state=normalizeSelection(selected);
 const doc=container.ownerDocument,text=languageText[locale]||languageText.en;
 const fieldset=doc.createElement('fieldset');fieldset.className='source-multi-select';
 const legend=doc.createElement('legend');legend.textContent=text[0];fieldset.append(legend);
 for(const id of SOURCE_IDS){
  const label=doc.createElement('label'),input=doc.createElement('input'),brand=doc.createElement('strong'),status=doc.createElement('small');
  input.type='checkbox';input.value=id;input.checked=state.includes(id);brand.textContent=names[id];
  const info=sources.find(s=>s.source===id),code=info?.status||'unavailable';status.textContent=text[labels[code]||4];status.dataset.status=code;
  label.append(input,brand,status);fieldset.append(label);
  input.addEventListener('change',()=>{state=toggleSource(state,id,input.checked);onChange([...state]);});
 }
 container.replaceChildren(fieldset);
 return {get selected(){return [...state];}};
}
