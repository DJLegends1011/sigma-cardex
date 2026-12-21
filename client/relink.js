import CoreAPI from '/modules/core-api.js';
import {cardexLookup,liveOrigins,origin} from './core.js';
import {lookup,imageSearch,pictureFromUrl} from './cardex-api.js';

const esc=value=>CoreAPI.escapeHtml(String(value??''));

// The character's current site link, read by each site's own provider (the grid row may not carry the card: read it whole then).
// Markup below: every value from Cardex or the card passes esc(); copy URLs come from checkedUrl (https, known hosts only).
async function linkOf(ctx,character){
    let char=character;
    if(!char?.data?.extensions){
        const r=await CoreAPI.apiRequest(`/characters/${encodeURIComponent(character.id)}`).catch(()=>null);
        if(r?.ok)char=await r.json().catch(()=>character);
    }
    for(const site of ctx.providers.list()){
        const provider=CoreAPI.getProvider(site.id);
        const info=provider?.getLinkInfo?.(char);
        const url=info&&provider.getCharacterUrl?.(info);
        if(url)return {provider,url,char};
    }
    return {provider:null,url:null,char};
}

// Cardex's record of this character: by its link first, else by its picture (the closest same-picture card).
async function findRecord(link,character,signal){
    const target=link.url&&cardexLookup(link.url);
    if(target){
        const data=await lookup(target,signal);
        if(data)return {data,how:'link'};
    }
    const picture=await pictureFromUrl(new URL(`/thumbs/avatar/${encodeURIComponent(character.id)}`,location.href).href,signal).catch(()=>null);
    if(!picture)return null;
    const best=(await imageSearch(picture,signal))?.results?.[0]?.tile?.slug;
    const data=best?await lookup({card:best},signal):null;
    return data?{data,how:'picture'}:null;
}

export function wireRelink(ctx,view){
    const dialog=ctx.ui.dialog({id:'relink',label:'Find a live copy',icon:'fa-link',className:'cdx-relink-dialog',onClose:()=>run?.abort()});
    let run=null;
    const open=async character=>{
        run?.abort();
        const ac=run=new AbortController();
        const body=dialog.open({title:`Live copies of ${character.name||'this character'}`});
        body.innerHTML='<p class="cdx-relink-status"><i class="fa-solid fa-spinner fa-spin"></i> Looking this character up on Cardex…</p>';
        try{
            const link=await linkOf(ctx,character);
            const found=await findRecord(link,character,ac.signal);
            if(ac.signal.aborted)return;
            if(!found){body.innerHTML='<p class="cdx-relink-status">Cardex has no record of this character, by its link or its picture.</p>';return}
            const {data,how}=found;
            const copies=[],elsewhere=[];
            for(const o of liveOrigins(data)){
                if(o.url===link.url)continue;
                const target=view.originalFor(o);
                (target?copies:elsewhere).push({...o,target});
            }
            const slug=data.card?.slug;
            const archive=slug?`${origin}/c/${slug}`:null;
            const rows=copies.map((c,i)=>`<div class="cdx-relink-row"><span class="cdx-relink-site">${esc(c.target.provider.name)}</span>
                <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer" class="cdx-relink-url">${esc(c.url.replace(/^https:\/\//,''))}</a>
                <button class="cl-btn cl-btn-primary" data-cdx-relink="${i}"><i class="fa-solid fa-link"></i> Link this</button></div>`);
            if(archive && archive!==link.url)rows.push(`<div class="cdx-relink-row"><span class="cdx-relink-site">Cardex archive</span>
                <a href="${esc(archive)}" target="_blank" rel="noopener noreferrer" class="cdx-relink-url">${esc(archive.replace(/^https:\/\//,''))}</a>
                <button class="cl-btn cl-btn-secondary" data-cdx-relink="archive"><i class="fa-solid fa-box-archive"></i> Link this</button></div>`);
            const current=link.url?`Linked now to <b>${esc(link.provider.name)}</b>.`:'Not linked to any site.';
            const matched=how==='picture'?' Found on Cardex by its picture, so check it is the same character.':'';
            body.innerHTML=`<p class="cdx-relink-status">${current}${matched}</p>
                ${rows.length?rows.join(''):'<p class="cdx-relink-status">Cardex knows no other live copy on a site Sigma can link.</p>'}
                ${elsewhere.length?`<p class="cdx-relink-hint">Also live on ${esc(elsewhere.map(o=>o.label).join(', '))}, which Sigma has no site for (or you switched off).</p>`:''}
                <p class="cdx-relink-hint">Link this copies the address and opens Sigma's Link window: press Unlink, paste the address and press Link. The card's text stays as it is.</p>`;
            body.onclick=async e=>{
                const button=e.target.closest('[data-cdx-relink]');
                if(!button)return;
                const key=button.dataset.cdxRelink;
                const pick=key==='archive'?{url:archive,name:'Cardex'}:{url:copies[key].url,name:copies[key].target.provider.name,target:copies[key].target};
                if(pick.target){
                    const before=button.innerHTML;
                    button.disabled=true;button.innerHTML=`<i class="fa-solid fa-spinner fa-spin"></i> Checking ${esc(pick.name)}…`;
                    let card;
                    try{card=await pick.target.provider.fetchRemoteCard({id:pick.target.id,fullPath:pick.target.id})}
                    catch(error){card=undefined;CoreAPI.showToast(`Couldn't check ${pick.name}: ${error?.message||error}. Linking anyway.`,'warning',6000)}
                    finally{button.disabled=false;button.innerHTML=before}
                    if(card===null){CoreAPI.showToast(`That copy is gone from ${pick.name} too`,'error');return}
                }
                try{await navigator.clipboard.writeText(pick.url)}
                catch{CoreAPI.showToast(`Copy this address: ${pick.url}`,'info',15000)}
                await dialog.close({force:true});
                CoreAPI.openProviderLinkModal(link.char);
                CoreAPI.showToast(`Copied the ${pick.name} address. In the Link window: Unlink, paste it, then Link.`,'success',9000);
            };
        } catch(error){
            if(!ac.signal.aborted)body.innerHTML=`<p class="cdx-relink-status">Cardex lookup failed: ${esc(error?.message||error)}</p>`;
        }
    };
    ctx.ui.contribute('character.action',{id:'relink',label:'Find a live copy (Cardex)',icon:'fa-link',run:({character})=>open(character)});
}
