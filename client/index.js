import {ProviderBase} from '/modules/providers/provider-interface.js';
import {LorebookView} from '/modules/providers/lorebook-view.js';
import {importFromPng} from '/modules/providers/provider-utils.js';
import {origin,parse,requireNamespace,resultPicture,findOriginal,LOREBOOK_SORTS} from './core.js';
import {detail,isDetail,readCard,portrait,pictureFromUrl,lorebookPage,lorebookBook} from './cardex-api.js';
import {CardexView} from './view.js';
import {wireRelink} from './relink.js';

// Cardex's standalone lorebooks on Sigma's Online Lorebooks switch (core's LorebookView, as DataCat Plus and CharaVault do).
// It shares the character view's NSFW switch, the way Chub's and Botbooru's lorebooks share theirs.
const lorebooks={
    sortOptions:LOREBOOK_SORTS.map(([value,label])=>({value,label})),
    defaultSort:'',
    nsfw:{setting:'ext:cardex:nsfw'},
    fetchPage:options=>lorebookPage(options),
    fetchBook:hit=>lorebookBook(hit),
};

class Cardex extends ProviderBase {
    view=new CardexView(this);
    books=new LorebookView(lorebooks);
    get id(){return 'cardex'}
    get browseView(){return this.view}
    get lorebookView(){return this.books}
    parseUrl(url){return parse(url)}
    getCharacterUrl(link){return link?.id ? `${origin}/c/${encodeURIComponent(link.id)}` : null}
    fetchMetadata(id){return detail(id)}
    async buildPreviewObject(char,link){return this.fetchMetadata(link.id)}
    openPreview(hit){this.view.preview(hit)}
    /** Another extension's import (character.import with options {original:true}) goes where the preview's Import goes. */
    async importOriginal(id,hit,{original,...options}) {
        const item=isDetail(hit) && hit.id===id ? hit : await detail(id);
        const found=await findOriginal(item.live,o=>this.view.originalFor(o),{onCheck:name=>options.onProgress?.(`Checking ${name}`)});
        if(found.target){
            const {provider,id:there}=found.target;
            return {...await provider.importCharacter(there,null,options),importedFrom:provider.name};
        }
        const no=await this.view.refuseArchive(item,found);
        if(no)return {success:false,cancelled:!!no.cancelled,error:no.error||'Import cancelled'};
        return {...await this.importCharacter(id,item,options),importedFrom:'the Cardex archive'};
    }
    async importCharacter(id,hit,options={}) {
        try {
            if(options.original)return await this.importOriginal(id,hit,options);
            const response=await this._coreAPI.apiRequest('/extensions');
            if(!response?.ok) throw new Error('Could not verify Cardex registration. No card was saved.');
            requireNamespace(await response.json());
            options.onProgress?.('Reading Cardex export');
            const item=isDetail(hit) && hit.id===id ? hit : await detail(id);
            const characterCard=await readCard(item);
            this.setLinkInfo(characterCard,{id,pageName:item.name});
            options.onProgress?.('Loading portrait');
            const imageBuffer=await portrait(item).catch(()=>null);
            return await importFromPng({source:this.id,api:this._coreAPI,characterCard,imageBuffer,
                characterName:characterCard.data.name,providerCharId:id,fullPath:id,avatarUrl:item.avatar,
                onExisting:options.onExisting,missing:imageBuffer?[]:['its picture']});
        } catch(e) {return {success:false,error:e.message}}
    }
}
export default {
    async init(ctx) {
        const provider=new Cardex();
        provider.view.settings=ctx.settings;
        provider.view.sites=()=>ctx.providers.list();
        provider.view.onNsfwChange=nsfw=>ctx.events.emit('nsfw',{nsfw});
        ctx.commands.register('nsfw',({value}={})=>provider.view.setNsfw(value),{title:'Read or set Cardex NSFW filter'});
        // Another extension's "show this card" (For You's Cardex picks): Cardex's own preview opens over whatever view the
        // reader is on. Off Online, core's Back closes only the active site's preview, so this one joins the app's overlay
        // stack while it is open: Back and Escape close it where the reader is.
        provider.view.overlayId=ctx.ui.addOverlay({id:'preview',close:()=>provider.view.closePreview(),visible:()=>provider.view.previewOutside});
        ctx.commands.register('preview',hit=>provider.view.previewFor(hit),{title:'Open a Cardex card in Cardex\u2019s preview, over the current view'});
        await ctx.providers.register(provider,{name:'Cardex',extNamespace:'cardex',hosts:['cardex.zip'],
            searchPrefixes:['cardex'],icon:'fa-solid fa-layer-group',iconUrl:'https://cardex.zip/apple-touch-icon.png',dir:null,browseCss:false,
            beta:true,avatarTap:{imgId:'cdxAvatar',dataFull:true}});
        this.view=provider.view;
        // A button on every Online site's results and previews: the same picture on Cardex, in Cardex's own view.
        ctx.ui.contribute('browse.result.action',{id:'find',label:'Find on Cardex',icon:'fa-images',
            run:context=>this.findOnCardex(ctx,provider,context)});
        // The same search from the library, by the character's own picture.
        ctx.ui.contribute('character.action',{id:'find',label:'Find on Cardex by picture',icon:'fa-images',
            run:({character})=>this.findCharacter(ctx,provider,character)});
        wireRelink(ctx,provider.view);
    },
    async findOnCardex(ctx,provider,{hit,providerId,anchor,surface}){
        const {CoreAPI}=ctx;
        const box=anchor?.closest('.browse-card')||anchor?.closest('.modal-overlay');
        const img=box?.querySelector('.browse-card-image img, .browse-char-avatar');
        const url=resultPicture([img?.dataset.full,img?.dataset.src,img?.currentSrc||img?.src],hit,location.href)
            ||resultPicture([CoreAPI.getProvider(providerId)?.getResultAvatarUrl?.(hit)],null,location.href);
        if(!url){CoreAPI.showToast('Cardex: this result has no picture to search with','info');return}
        let picture;
        try{picture=await pictureFromUrl(url)}
        catch{CoreAPI.showToast('Cardex: could not load this picture','error');return}
        // online.open switches Online to Cardex but leaves the other site's preview open over it: close it through that site's own view
        if(providerId!=='cardex' && surface==='preview')CoreAPI.getProvider(providerId)?.browseView?.closePreview?.();
        if(providerId!=='cardex' && !await ctx.commands.run('online.open',{provider:'cardex'})){
            CoreAPI.showToast('Switch Cardex on in Settings › Online to search by picture','info');return;
        }
        if(providerId==='cardex')provider.view.closePreview();
        provider.view.useImage(picture);
    },
    async findCharacter(ctx,provider,character){
        const {CoreAPI}=ctx;
        let picture;
        try{picture=await pictureFromUrl(new URL(`/thumbs/avatar/${encodeURIComponent(character.id)}`,location.href).href)}
        catch{CoreAPI.showToast('Cardex: could not load this character’s picture','error');return}
        if(!await ctx.commands.run('online.open',{provider:'cardex'})){
            CoreAPI.showToast('Switch Cardex on in Settings › Online to search by picture','info');return;
        }
        provider.view.useImage(picture);
    },
    dispose(){this.view?.deactivate()}
};