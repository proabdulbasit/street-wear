/** Les textes facultatifs vides ne demandent aucune traduction. */
export function traductionsManquantes(fr:unknown,nl:unknown,en:unknown):('nl'|'en')[]{if(!String(fr??'').trim())return [];return (['nl','en'] as const).filter(l=>!String(l==='nl'?nl??'':en??'').trim());}
export function texteTraduit(fr:string|null|undefined,nl:string|null|undefined,en:string|null|undefined,langue:'fr'|'nl'|'en'):string{return (langue==='nl'?nl:langue==='en'?en:fr)?.trim()||fr?.trim()||'';}
export function verifierFrancais(fr:unknown,nl:unknown,en:unknown){if(!String(fr??'').trim()&&(String(nl??'').trim()||String(en??'').trim()))throw new Error('Le texte français est obligatoire.');}
