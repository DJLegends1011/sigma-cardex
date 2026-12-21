import {fetchWithProxy} from '/modules/providers/provider-utils.js';
import {catalog,imageRows,checkImage,pictureType,liveOrigins,searchUrl, authorName, previewInfo, pageName, origin, parse, rows, download, asset} from './core.js';

async function request(url, signal, init={}, wait=30000) {
    const deadline=AbortSignal.timeout(wait);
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
        removed:!!c.all_origins_removed, nsfw:!!c.nsfw, live:liveOrigins(data)};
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
    // Comparing a picture takes Cardex far longer than a text search (15 s+ when it is busy).
    const data=await (await request(`${origin}/api/v1/image-search`,signal,{method:'POST',
        headers:{'Content-Type':'application/octet-stream'},body:file},90000)).json();
    imageRows(data,true);
    return data;
}
// The cover itself, for a card dragged onto the search bar. Same-page and proxied covers fetch directly.
export async function pictureFromUrl(url,signal){
    const response=url.startsWith(location.origin)||url.startsWith('data:')
        ?await fetch(url,{signal}):await request(url,signal);
    if(!response.ok)throw new Error('Could not load that picture.');
    const blob=await response.blob();
    const type=pictureType(blob.type||response.headers.get('content-type'),url);
    return new File([blob],'dropped-picture',{type});
}
// Cardex's record for a card slug or a site origin (/api/v1/origins/<source>/<id>); null when it has none.
export async function lookup(target,signal){
    const path=target?.card?`/api/v1/cards/${encodeURIComponent(target.card)}`
        :target?.origin?`/api/v1/origins/${target.origin.split('/').map(encodeURIComponent).join('/')}`:null;
    if(!path)return null;
    try{
        const data=await (await request(origin+path,signal)).json();
        const c=data?.card;
        return c && !c.hidden && !c.unlisted && c.kind==='character'?data:null;
    } catch(error){if(error?.status===404)return null;throw error}
}
