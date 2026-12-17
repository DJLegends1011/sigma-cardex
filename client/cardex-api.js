import {fetchWithProxy} from '/modules/providers/provider-utils.js';
import {catalog,imageRows,checkImage,searchUrl, authorName, previewInfo, pageName, origin, parse, rows, download, asset} from './core.js';

async function request(url, signal, init={}) {
    const deadline=AbortSignal.timeout(30000);
    return fetchWithProxy(url,{...init,signal:signal?AbortSignal.any([deadline,signal]):deadline});
}
export async function search(filters,signal) {
    const data=await (await request(searchUrl(filters),signal)).json();
    return {hits:rows(data.results,filters.nsfw), more:!!data.has_more};
}
const verified=new WeakSet();
export function isDetail(item){return verified.has(item)}
export async function detail(id,signal) {
    if (!id || parse(`${origin}/c/${id}`)!==id) throw new Error('Invalid Cardex link.');
    const data=await (await request(`${origin}/api/v1/cards/${id}`,signal)).json();
    const c=data.card;
    if (!c || c.hidden || c.unlisted || c.kind!=='character' || c.slug!==id) throw new Error('This public character is unavailable.');
    const item={...previewInfo(data),id,name:pageName(data), author:authorName(data.creator?.name),
        source:data.main_origin?.source_label||'', avatar:asset(data.top?.cover?.image?.thumb_url),
        picture:asset(data.top?.cover?.image?.url), definition:data.definition||{}, json:download(data),
        removed:!!c.all_origins_removed, nsfw:!!c.nsfw};
    verified.add(item);
    return item;
}
export async function readCard(item) {
    if (!item.json) throw new Error('No public Cardex export available.');
    const card=await (await request(item.json)).json();
    if (!['chara_card_v2','chara_card_v3'].includes(card?.spec) || !card.data?.name) throw new Error('Invalid character file.');
    const extras=card.data.extensions;
    if (!extras || typeof extras!=='object' || Array.isArray(extras)) card.data.extensions={};
    delete card.data.extensions.cl;
    delete card.data.extensions.cardex;
    return card;
}
export async function portrait(item) {
    const url=item.picture||item.avatar;
    if (!url) return null;
    const r=await request(url);
    if (!r.headers.get('content-type')?.startsWith('image/')) return null;
    return r.arrayBuffer();
}
export async function tagDirectory(q,page,signal){
    const params=new URLSearchParams({page:String(page)});
    if(q)params.set('q',q);
    const data=await (await request(`${origin}/api/v1/tags?${params}`,signal)).json();
    return {tags:catalog(data),more:Number(data.pages)>page};
}// Sends only the picture the reader picked; Cardex says it compares it in memory and does not keep it.
// Answers the raw reply so a NSFW or Features change re-filters it without sending the picture again.
export async function imageSearch(file,signal){
    checkImage(file);
    const data=await (await request(`${origin}/api/v1/image-search`,signal,{method:'POST',
        headers:{'Content-Type':'application/octet-stream'},body:file})).json();
    imageRows(data,true);
    return data;
}
