import CoreAPI from '/modules/core-api.js';
import {ProviderBase} from '/modules/providers/provider-interface.js';
import {askSite,cardexLookup,linkFields,liveOrigins,origin,undoFields} from './core.js';
import {lookup,imageSearch,pictureFromUrl} from './cardex-api.js';

const esc=value=>CoreAPI.escapeHtml(String(value??''));

// The character's current site link, read off the server's copy by that site's own provider.
// Markup below: every value from Cardex or the card passes esc(); copy URLs come from checkedUrl (https, known hosts only).
async function linkOf(ctx,id){
    const r=await CoreAPI.apiRequest(`/characters/${encodeURIComponent(id)}`);
    if(!r?.ok)throw new Error('Sigma could not read this character');
    const char={data:(await r.json()).card?.data||{}};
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
            const link=await linkOf(ctx,character.id);
            const found=await findRecord(link,character,ac.signal);
            if(ac.signal.aborted)return;
            if(!found){body.innerHTML='<p class="cdx-relink-status">Cardex has no record of this character, by its link or its picture.</p>';return}
            const {data,how}=found;
            const slug=data.card?.slug;
            const archive=slug?{label:'Cardex archive',url:`${origin}/c/${slug}`,archive:true,target:{provider:CoreAPI.getProvider('cardex'),id:slug}}:null;
            const live=liveOrigins(data).map(o=>({...o,target:view.originalFor(o)}));
            const elsewhere=live.filter(o=>!o.target);
            const copies=[...live.filter(o=>o.target).map(o=>({...o,label:o.target.provider.name})),...(archive?[archive]:[])];
            let now={provider:link.provider,url:link.url},undo=null,busy=false;
            const write=async fields=>{
                const done=await ctx.commands.run('character.update',{id:character.id,fields,source:'cardex'});
                if(!done?.ok)throw Object.assign(new Error(done?.error||'Sigma did not save the link'),{told:done?.told});
            };
            const paint=()=>{
                const linked=c=>c.target.provider===now.provider&&(c.url===now.url||c.target.provider.parseUrl?.(now.url)===c.target.id);
                const rows=copies.map((c,i)=>linked(c)?'':`<div class="cdx-relink-row"><span class="cdx-relink-site">${esc(c.label)}</span>
                    <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer" class="cdx-relink-url">${esc(c.url.replace(/^https:\/\//,''))}</a>
                    <button class="cl-btn ${c.archive?'cl-btn-secondary':'cl-btn-primary'}" data-cdx-relink="${i}"><i class="fa-solid ${c.archive?'fa-box-archive':'fa-link'}"></i> Link this</button></div>`).join('');
                const current=now.url?`Linked now to <b>${esc(now.provider.name)}</b>.`:'Not linked to any site.';
                const matched=how==='picture'&&!undo?' Found on Cardex by its picture, so check it is the same character.':'';
                body.innerHTML=`<div class="cdx-relink-status cdx-relink-now"><span>${current}${matched}</span>${undo?'<button class="cl-btn cl-btn-secondary" data-cdx-undo><i class="fa-solid fa-rotate-left"></i> Undo</button>':''}</div>
                    ${rows||'<p class="cdx-relink-status">Cardex knows no other live copy on a site Sigma can link.</p>'}
                    ${elsewhere.length?`<p class="cdx-relink-hint">Also live on ${esc(elsewhere.map(o=>o.label).join(', '))}, which Sigma has no site for (or you switched off).</p>`:''}
                    <p class="cdx-relink-hint">Link this checks the copy is still up, then links this character to it in place of the old link. The card's text stays as it is.</p>`;
            };
            paint();
            body.onclick=async e=>{
                const button=e.target.closest('[data-cdx-relink],[data-cdx-undo]');
                if(!button||busy)return;
                busy=true;
                const before=button.innerHTML;
                button.disabled=true;
                button.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> '+(undo&&'cdxUndo' in button.dataset?'Undoing…':'Checking…');
                try{
                    if('cdxUndo' in button.dataset){
                        await write(undo.fields);
                        now=undo.link;undo=null;
                        CoreAPI.showToast(now.url?`Linked back to ${now.provider.name}`:'Link removed','info');
                    } else {
                        const copy=copies[button.dataset.cdxRelink],{provider,id}=copy.target;
                        const {metadata,gone,error}=await askSite(copy.target,provider.fetchRemoteCard!==ProviderBase.prototype.fetchRemoteCard);
                        if(ac.signal.aborted)return;
                        if(gone)throw new Error(`That copy is gone from ${provider.name} too`);
                        if(error)throw new Error(`Couldn't check ${provider.name}, so nothing was changed: ${error.message||error}`);
                        // Read again just before the write: Undo must hand back the link as it stands now.
                        const {char,provider:old,url}=await linkOf(ctx,character.id);
                        const back={fields:undoFields(char.data?.extensions,old?.extNamespace,provider.extNamespace),link:{provider:old,url}};
                        await write(linkFields(provider,id,metadata));
                        undo=back;now={provider,url:copy.url};
                        CoreAPI.showToast(`Linked to ${provider.name}`,'success');
                    }
                    if(!ac.signal.aborted)paint();
                } catch(error){
                    if(!error.told)CoreAPI.showToast(error.message,'error',8000);
                    button.disabled=false;button.innerHTML=before;
                } finally {busy=false}
            };
        } catch(error){
            if(!ac.signal.aborted)body.innerHTML=`<p class="cdx-relink-status">Cardex lookup failed: ${esc(error?.message||error)}</p>`;
        }
    };
    ctx.ui.contribute('character.action',{id:'relink',label:'Find a live copy (Cardex)',icon:'fa-link',run:({character})=>open(character)});
}
