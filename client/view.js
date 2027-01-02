import {Filters} from './filters.js';
import {paintPreview,dateText,loadingPreview} from './preview.js';
import CoreAPI from '/modules/core-api.js';
import {BrowseView, libraryCardClass, libraryBadgeHtml, cardTagsHtml, updateNsfwToggleButton} from '/modules/providers/browse-view.js';
import {IMG_PLACEHOLDER,formatNumber,renderBrowseError} from '/modules/providers/provider-utils.js';
import {contentSetting,creatorKey,imageRows,checkImage,droppedPictureUrl,findOriginal,IMAGE_TYPES,SORTS} from './core.js';
import {search, detail, imageSearch, pictureFromUrl} from './cardex-api.js';

const el = suffix => document.getElementById('cdx'+suffix);
const esc = value => CoreAPI.escapeHtml(String(value));
const placeholder = '/img/no-portrait.png';

export class CardexView extends BrowseView {
    filters=new Filters(this);
    get gridElementId(){return 'cdxGrid'}
    get previewModalId(){return 'cdxPreview'}
    // The phone sheet's Sort By reads this when it opens: Sigma's generic sheet has no stand-in of its own, so Semantic names ours.
    get mobileFilterIds(){return {tags:'cdxTagsBtn',filters:'cdxFiltersBtn',sort:this.filters?.semantic?'cdxSortStandIn':'cdxSort',nsfw:'cdxNsfw',refresh:'cdxRefresh'}}
    getSearchInputId(){return 'cdxQuery'}
    // The phone's search sheet says the same as the bar: Semantic wants a description, not keywords.
    getSearchPlaceholder(){return this.filters?.semantic?'Describe the character you want…':'Search Cardex characters…'}
    _getImageGridIds(){return [this.gridElementId]}
    creator=null;
    query='';
    resetSessionState(){this.creator=null;this.query='';this.hits=[];this.more=false;this.clearImage()}
    // One creator's cards on Cardex: the app stashes the search, shows the banner and loads (enterCreatorScope).
    get creatorScope(){
        return {
            bannerId:'cdxCreatorBanner',
            isActive:()=>!!this.creator,
            load:opts=>this.loadInitial(opts),
            clear:()=>{this.controller?.abort();this.busy=false;this.creator=null},
            stash:()=>this.query,
            restore:query=>{this.query=query;const input=el('Query');if(input)input.value=query},
        };
    }
    /** Online's creator door: online.open with a creator, and our own creator links. The id is Cardex's <source>/<handle>. */
    browseCreatorFromManager(creator){
        const key=creatorKey(creator?.id);
        if(!key){
            if(creator?.id||creator?.name)CoreAPI.showToast('Cardex: this creator has no Cardex page to open','info');
            return;
        }
        this.closePreview();
        this.clearImage();
        this.enterCreatorScope(()=>{
            this.creator={key,name:creator.name||key.split('/')[1]};
            this.query='';el('Query').value='';
            el('CreatorName').textContent=this.creator.name;
        });
    }
    hitLinkKey(hit){return hit.id}
    hitMatchName(hit){return {name:hit.name,creator:hit.author,text:hit.subtitle||''}}
    renderFilterBar(){
        this.filters=new Filters(this);
        return `<div class="browse-sort-container"><select class="glass-select" aria-label="Sort characters" id="cdxSort">
            ${SORTS.map(([value,label,icon])=>`<option value="${value}" data-icon="fa-solid ${icon}">${label}</option>`).join('')}</select>
            </div>
            ${this.filters.markup()}
            <button id="cdxNsfw" class="glass-btn nsfw-toggle">SFW</button>
            <button id="cdxRefresh" class="glass-btn icon-only" title="Refresh"><i class="fa-solid fa-rotate"></i></button>`;
    }
    renderView(){
        return `<div class="browse-section">
            <div class="browse-search-bar">
                <div class="browse-search-input-wrapper"><i class="fa-solid fa-search"></i>
                    <input type="search" placeholder="Search Cardex characters…" id="cdxQuery" autocomplete="off" aria-label="Search Cardex">
                    <input type="file" id="cdxImageFile" accept="${IMAGE_TYPES.join(',')}" hidden>
                    <button class="browse-search-clear" id="cdxImageBtn" title="Search by picture (or drop / paste one here)" aria-label="Search by picture"><i class="fa-solid fa-image"></i></button>
                    <button class="browse-search-submit" aria-label="Search" id="cdxSubmit"><i class="fa-solid fa-arrow-right"></i></button>
                </div>
            </div>
            <div id="cdxCreatorBanner" class="browse-author-banner hidden">
                <div class="browse-author-banner-content"><i class="fa-solid fa-user"></i>
                    <span>Showing characters by <strong id="cdxCreatorName"></strong> <span class="browse-author-banner-hint">Sources don’t apply</span></span></div>
                <div class="browse-author-banner-actions"><button id="cdxCreatorClear" class="glass-btn icon-only" title="Clear creator filter" aria-label="Clear creator filter"><i class="fa-solid fa-times"></i></button></div>
            </div>
            <div id="cdxImageBanner" class="browse-author-banner hidden">
                <div class="browse-author-banner-content"><img id="cdxImageThumb" class="cdx-image-thumb" alt="">
                    <span><span id="cdxImageText">Cards with this picture</span> <span class="browse-author-banner-hint">Sources, Tags and Advanced Options don’t apply</span></span></div>
                <div class="browse-author-banner-actions"><button id="cdxImageChange" class="glass-btn" title="Pick another picture"><i class="fa-solid fa-image"></i> <span>Change</span></button>
                    <button id="cdxImageClear" class="glass-btn icon-only" title="Back to text search" aria-label="Back to text search"><i class="fa-solid fa-times"></i></button></div>
            </div>
            <div id="cdxGrid" class="browse-grid"></div>
            <div id="cdxMore" class="browse-load-more" hidden><button class="glass-btn" id="cdxNext">Load more</button></div>
        </div>`;
    }
    init(){
        super.init();
        this.filters.attach();
        CoreAPI.initCustomSelect(el('Sort'));
        this.filters.syncMode();
        this.hits=[];
        this.nsfw=contentSetting(this.settings);
        this.query='';
        updateNsfwToggleButton('cdxNsfw',this.nsfw);
        el('Submit').onclick=()=>{
            const typed=el('Query').value.trim();
            // a typed search leaves the creator; leaving puts the old search back, so the typed one goes in after
            if(this.creator)this.clearCreatorScope({reload:false});
            this.query=el('Query').value=typed;this.clearImage();this.reload();
        };
        el('CreatorClear').onclick=()=>this.clearCreatorScope();
        // a long name pans on click (desktop), as core's sites wire it; once, since the preview stays in the page across re-inits
        const name=el('Name');
        if(name && !name.dataset.cdxTitleScroll){
            name.dataset.cdxTitleScroll='1';
            BrowseView.wireTitleScroll(name,el('Preview'),el('Preview')?.querySelector('.browse-char-modal'));
        }
        this.wireImage();
        el('Query').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();el('Submit').click()}};
        el('Query').onsearch=()=>{if(!el('Query').value && this.query) el('Submit').click()};
        el('Sort').onchange=el('Refresh').onclick=()=>this.reload();
        el('Nsfw').onclick=()=>this.setNsfw(!this.nsfw);
        el('Next').onclick=()=>this.reload({append:true});
        el('Grid').onclick=e=>{
            const id=e.target.closest('[data-cdx]')?.dataset.cdx;
            const hit=this.hits.find(x=>x.id===id);
            if(hit?.creatorKey&&e.target.closest('.browse-card-creator-link')){this.browseCreatorFromManager({id:hit.creatorKey,name:hit.author});return}
            if(hit) this.preview(hit);
        };
        el('Grid').onkeydown=e=>{if(e.target.dataset.cdx && ['Enter',' '].includes(e.key)){e.preventDefault();e.target.click()}};
    }
    canLoadMore(){return this.more && !this.busy}
    hasData(){return !!this.hits?.length}
    // The Lorebooks tab flips the same setting (core's LorebookView writes it directly): coming back, the switch,
    // the grid and cardex.nsfw's followers catch up.
    onActivated(isReEntry){
        const now=contentSetting(this.settings);
        if(now!==this.nsfw){this.nsfw=now;updateNsfwToggleButton('cdxNsfw',now);if(isReEntry)this.reload()}
        if(now!==this.seenNsfw){if(this.seenNsfw!==undefined)this.onNsfwChange?.(now);this.seenNsfw=now}
    }
    setNsfw(value){
        const next=contentSetting(this.settings,typeof value==='boolean'?value:undefined);
        if(typeof value==='boolean'){
            this.nsfw=this.seenNsfw=next;
            if(el('Nsfw')){updateNsfwToggleButton('cdxNsfw',next);this.reload()}
            this.onNsfwChange?.(next);
        }
        return next;
    }
    wireImage(){
        const file=el('ImageFile'),bar=el('Query').closest('.browse-search-input-wrapper');
        el('ImageBtn').onclick=el('ImageChange').onclick=()=>{file.value='';file.click()};
        // Phones search through Sigma's own sheet, which has no room for this, so Features carries it there.
        for(const button of document.querySelectorAll('[data-cdx-picture]')) button.onclick=()=>{
            el('FiltersDropdown').classList.add('hidden');file.value='';file.click();
        };
        file.onchange=()=>file.files[0]&&this.useImage(file.files[0]);
        el('ImageClear').onclick=()=>{this.clearImage();this.reload()};
        el('Query').onpaste=e=>{
            const picture=[...(e.clipboardData?.files||[])].find(f=>f.type.startsWith('image/'));
            if(picture){e.preventDefault();this.useImage(picture)}
        };
        const droppable=types=>['Files','text/uri-list','text/html'].some(type=>types.includes(type));
        bar.ondragover=e=>{if(droppable([...e.dataTransfer.types])){e.preventDefault();e.dataTransfer.dropEffect='copy';bar.classList.add('cdx-drop')}};
        bar.ondragleave=()=>bar.classList.remove('cdx-drop');
        bar.ondrop=async e=>{
            bar.classList.remove('cdx-drop');
            const picture=e.dataTransfer?.files?.[0];
            if(picture){e.preventDefault();this.useImage(picture);return}
            // A cover dragged from this grid, the preview or a browser tab: fetch the picture it points at.
            const url=droppedPictureUrl(e.dataTransfer.getData('text/uri-list'),e.dataTransfer.getData('text/html'),location.href);
            if(!url)return;
            e.preventDefault();
            try{this.useImage(await pictureFromUrl(url))}
            catch{CoreAPI.showToast('Could not load that picture. Save it and pick the file instead.','error')}
        };
    }
    useImage(picture){
        try{checkImage(picture)}catch(error){CoreAPI.showToast(error.message,'error');return}
        if(this.creator)this.clearCreatorScope({reload:false});
        this.clearImage();
        this.image={file:picture,url:URL.createObjectURL(picture),data:null};
        el('ImageThumb').src=this.image.url;
        el('ImageText').textContent='Searching Cardex for this picture…';
        el('ImageBanner').classList.remove('hidden');
        this.reload();
    }
    clearImage(){
        if(this.image)URL.revokeObjectURL(this.image.url);
        this.image=null;
        el('ImageBanner')?.classList.add('hidden');
    }
    async imageHits(signal){
        const image=this.image;
        image.data??=await imageSearch(image.file,signal);
        const hits=imageRows(image.data,this.nsfw);
        return {hits,more:false};
    }
    imageSummary(shown){
        const all=this.image.data?.results?.length||0, hidden=all-shown;
        el('ImageText').textContent=!all?'No Cardex cards use this picture'
            :`${all} card${all===1?'':'s'} with this picture, closest first`+(hidden?` · ${hidden} hidden by SFW or Features`:'');
    }
    async loadInitial({append=false}={}){
        if(append && this.image) return;
        if(append && !this.canLoadMore()) return;
        this.controller?.abort();
        const {signal}=this.controller=new AbortController();
        const page=append?this.page+1:1;
        const grid=el('Grid');
        this.busy=true;
        el('More').hidden=true;
        if(!append){this.hits=[];this.more=false;CoreAPI.renderSkeletonGrid(grid)}
        try {
            const result=this.image?await this.imageHits(signal)
                :await search({author:this.creator?.key,q:this.query,sources:this.filters.sources.picked,chub:this.filters.sources.chub,sort:el('Sort').value,nsfw:this.nsfw,page,tags:this.filters.tags,advanced:this.filters.advanced,...this.filters.params},signal);
            if(signal.aborted||this.showsList) return;

            const excluded=new Set(this.persistentExcludeTags().map(t=>t.toLowerCase()));
            const seen=new Set(this.hits.map(x=>x.id));
            const hits=result.hits.filter(x=>!seen.has(x.id)&&![...x.tags,...x.searchTags].some(t=>excluded.has(t.toLowerCase())));
            await this.probeHits(hits);
            if(signal.aborted||this.showsList) return;
            this.page=page;
            this.more=result.more;
            const visible=hits.filter(x=>this.filters.accepts(x));
            this.hits.push(...visible);
            if(this.image)this.imageSummary(visible.length);
            if(!append||grid.querySelector('.browse-empty-state')) grid.replaceChildren();
            this.paint(visible);
            this.busy=false;
            this.updateLoadMoreVisibility('cdxMore',this.more,this.hasData());
            if(!this.hasData()){this.paintEmpty();el('More').hidden=!this.more}
        } catch(error){
            if(signal.aborted||this.showsList) return;
            // A failed next page keeps the cards in hand; page only moves on success, so the retry asks for the same one.
            if(append){
                CoreAPI.showToast(`Cardex: ${error.message}`,'error');
                el('More').hidden=this.isInfiniteScrollEnabled();
                return;
            }
            if(this.image)el('ImageText').textContent='Picture search failed';
            renderBrowseError(grid,{provider:'cardex',error,message:`Cardex search failed: ${error.message}`,
                flags:{nsfw:this.nsfw,picture:!!this.image},retry:()=>this.reload()});
        } finally {if(!signal.aborted) this.busy=false}
    }
    paintEmpty(){
        const matches=this.image?.data?.results?.length;
        const [icon,title,text]=this.image
            ?matches?['fa-eye-slash','Every match is hidden','Turn on NSFW or loosen Features to see them.']
                :['fa-image','No Cardex cards use this picture','Cropped or edited pictures may not match.']
            :this.creator?['fa-user','No cards to show by this creator','Turn on NSFW, or loosen Tags or Features. Cardex leaves out cards with no picture or under 300 tokens.']
            :this.more?['fa-filter','Nothing on this page passes your filters','Load more, or loosen Features or your Exclude Tags.']
                :['fa-ghost','No matching characters','Try other words, or loosen Sources, Tags or Features.'];
        el('Grid').innerHTML=`<div class="browse-empty-state"><i class="fa-solid ${icon} browse-empty-icon"></i>
            <p class="browse-empty-title">${title}</p><p class="browse-empty-text">${text}</p></div>`;
    }
    paint(hits){
        const grid=el('Grid');
        // Escape remote text and URLs. Badge, tag and link markup comes from Sigma’s own renderers.
        grid.insertAdjacentHTML('beforeend',hits.map(hit=>{
            const linked=this.isHitInLibrary(hit),tier=linked?null:this.possibleMatchTierFor(hit);
            const badges=this.importingBadge(hit)+libraryBadgeHtml(linked,tier);
            return `<div class="${libraryCardClass(linked,tier)}" data-cdx="${esc(hit.id)}" role="button" tabindex="0" title="${esc(hit.subtitle)}"${this.linkKeyAttr(hit)}${this.matchAttr(hit)}>
                <div class="browse-card-image"><img src="${IMG_PLACEHOLDER}" data-src="${esc(hit.avatar||placeholder)}" alt="" decoding="async" referrerpolicy="no-referrer">
                ${hit.nsfw?'<span class="browse-nsfw-badge">NSFW</span>':''}
                ${badges?`<div class="browse-feature-badges">${badges}</div>`:''}
                ${this.resultActionsHtml(hit)}</div>
                <div class="browse-card-body"><div class="browse-card-name">${esc(hit.name)}</div>
                ${!hit.author?'':hit.creatorKey?`<span class="browse-card-creator-link" title="Click to see all characters by ${esc(hit.author)}">${esc(hit.author)}</span>`:`<div class="browse-card-creator">${esc(hit.author)}</div>`}${cardTagsHtml(hit.tags)}</div>
                <div class="browse-card-footer">
                <span class="browse-card-stat" title="Tokens"><i class="fa-solid fa-coins"></i> ${formatNumber(hit.tokens)}</span>
                ${hit.archived?`<span class="browse-card-date" title="First archived"><i class="fa-solid fa-clock"></i> ${esc(dateText(hit.archived))}</span>`:''}</div></div>`;
        }).join(''));
        this.observeImages(grid);
    }
    /** Another extension's list (browse.list) as the grid's results: one page, no more, the search in flight dropped. */
    showResults(rows) {
        this.controller?.abort();
        this.busy=false;
        this.more=false;
        this.clearImage();
        this.hits=[...rows];
        this.rerenderGrid();
        this.updateLoadMoreVisibility('cdxMore',false,this.hasData());
    }
    rerenderGrid(){el('Grid').replaceChildren();this.paint(this.hits)}
    renderModals(){
        return `<div id="cdxPreview" class="modal-overlay hidden"><div class="modal-glass browse-char-modal">
            <div class="modal-header"><div class="browse-char-header-info"><img id="cdxAvatar" class="browse-char-avatar" alt="" referrerpolicy="no-referrer">
            <div><h2 id="cdxName"></h2><p class="browse-char-meta" id="cdxMeta"></p></div></div>
            <div class="modal-controls"><a class="cl-btn cl-btn-secondary" id="cdxOpen" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-arrow-up-right-from-square"></i> Open</a>
            <button class="cl-btn cl-btn-primary" id="cdxImport" title="Import the Cardex copy"><i class="fa-solid fa-download"></i> Import</button>
            <button id="cdxClose" class="close-btn" aria-label="Close">&times;</button></div></div>
            <div class="browse-char-body" id="cdxBody"></div></div></div>`;
    }
    /** The cardex.preview command: {id, name?, avatar?} from another extension. Answers false for an id Cardex can't hold. */
    previewFor({id,name,avatar}={}){
        if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,240}$/.test(id))return false;
        const opening=this.preview({id,name:typeof name==='string'&&name?name:'Cardex card',avatar:typeof avatar==='string'?avatar:''});
        // preview() has shown the modal before its first await: mark it as opened outside Online
        this.previewOutside=true;
        if(this.overlayId && !document.getElementById(this.overlayId)){
            const mark=document.createElement('div');
            mark.id=this.overlayId;mark.hidden=true;
            document.body.appendChild(mark);
        }
        return opening.then(()=>true);
    }
    async preview(hit){
        this.injectModals();
        this.closePreview({swap:true});
        const {signal}=this.previewRequest=new AbortController();
        const modal=el('Preview'),body=el('Body'),button=el('Import');
        // a Variants row swaps the card with the preview open: stop a running name pan first (core's pan stops on a
        // second click), or it ends by writing the old name back
        if(el('Name').querySelector('.browse-title-scroll-inner,.title-scroll-inner'))el('Name').click();
        el('Name').textContent=hit.name;
        const avatar=el('Avatar');
        avatar.src=hit.avatar||placeholder;
        // Full-size cover for the viewer, like Botbooru's: the thumb until the card's detail names the original.
        avatar.dataset.full=hit.picture||'';
        avatar.onclick=e=>{
            if(document.documentElement.classList.contains('cl-mobile'))return; // phones: Sigma's own avatarTap
            if(!hit.avatar)return;
            e.stopPropagation();
            BrowseView.openAvatarViewer(avatar.dataset.full||avatar.src,avatar.src);
        };
        el('Meta').textContent='';
        el('Open').href=this.provider.getCharacterUrl(hit);
        el('Close').onclick=()=>this.closePreview();
        modal.onclick=e=>{if(e.target===modal)this.closePreview()};
        document.addEventListener('keydown',e=>{if(e.key==='Escape')this.closePreview()},{signal});
        button.disabled=true;button.onclick=null;button.innerHTML='<i class="fa-solid fa-download"></i> Import';
        const browse=creator=>this.browseCreatorFromManager(creator);
        if(!hit.definition)loadingPreview(body,hit,browse);
        modal.classList.remove('hidden');
        try {
            const item=hit.definition?hit:await detail(hit.id,signal);
            if(signal.aborted)return;
            if(item.picture)avatar.dataset.full=item.picture;
            paintPreview(body,item,hit,false,browse,{open:copy=>this.preview(copy),nsfw:this.nsfw});
            if(!item.json && !item.live?.length) return;
            const stamp=()=>this.stampImportButton(button,{inLibrary:this.isHitInLibrary(hit),possibleMatch:!!this.possibleMatchTierFor(hit)?.show});
            button.disabled=false;stamp();this.trackPreview(stamp,hit);
            button.title=this.importTitle(item);
            button.onclick=()=>this.importRouted({button,hit,item,signal});
        } catch(error){if(!signal.aborted){body.setAttribute('aria-busy','false');body.textContent=error.message}}
    }
    // Which Sigma site would take this origin: one the reader has on, that imports and reads the link itself.
    originalFor(origin){
        for(const site of this.sites?.()||[]){
            if(!site.listed||site.id==='cardex')continue;
            const provider=CoreAPI.getProvider(site.id);
            if(!provider?.supportsImport||!provider.canHandleUrl?.(origin.url))continue;
            const id=provider.parseUrl?.(origin.url);
            if(id)return {provider,id,origin};
        }
        return null;
    }
    importTitle(item){
        const first=(item.live||[]).map(o=>this.originalFor(o)).find(Boolean);
        if(first)return `Import from ${first.provider.name}${item.json?'; the Cardex archive if it is gone there':''}`;
        return item.json?'Import the Cardex archive':'';
    }
    importCardex({button,hit,item,signal}){
        const info={name:item.name,creator:item.author,fullPath:item.id};
        return this.importFromPreview({button,hit,provider:'cardex',id:item.id,data:item,
            probe:{...info,providerId:'cardex',externalId:item.id},dialog:{...info,avatarUrl:item.avatar||placeholder},
            closePreview:()=>{if(!signal.aborted)this.closePreview()}});
    }
    // Roon's priority: the original through the reader's own provider while it is up; the archive once it is gone.
    // A sign-in failure or an outage is not "gone": the reader decides then.
    async importRouted({button,hit,item,signal}){
        if(button.disabled)return;
        const before=button.innerHTML;
        let found;
        try{
            found=await findOriginal(item.live,origin=>this.originalFor(origin),{signal,onCheck:name=>{
                button.disabled=true;
                button.innerHTML=`<i class="fa-solid fa-spinner fa-spin"></i> Checking ${esc(name)}...`;
            }});
        } finally {if(!signal.aborted&&button.innerHTML.includes('Checking')){button.disabled=false;button.innerHTML=before}}
        if(!found)return null;
        if(found.target){
            const {provider,id}=found.target,info={name:item.name,creator:item.author,fullPath:id};
            return this.importFromPreview({button,hit,provider:provider.id,id,data:null,label:provider.name,
                probe:{...info,providerId:provider.id,externalId:id},
                dialog:{...info,avatarUrl:item.avatar||placeholder,site:provider.name},
                closePreview:()=>{if(!signal.aborted)this.closePreview()}});
        }
        const no=await this.refuseArchive(item,found);
        if(no?.error)CoreAPI.showToast(no.error,'error',8000);
        if(no||signal.aborted)return null;
        return this.importCardex({button,hit,item,signal});
    }
    /** No live original: null when the archive may come in, {error} when there is none, {cancelled} when the reader says no. */
    async refuseArchive(item,{gone,unsure}){
        if(!item.json)return {error:unsure.length?`Could not reach the original (${unsure.join('; ')}), and Cardex has no copy to download.`:'The original is gone and Cardex has no copy to download.'};
        if(unsure.length){
            const go=await CoreAPI.showConfirm({title:'Original site not reachable',
                message:`Couldn't check the original: ${unsure.join('; ')}. That can be a sign-in or an outage, not a removal. Import the Cardex archive instead?`,
                icon:'fa-solid fa-triangle-exclamation',confirmLabel:'Import Cardex archive'});
            return go===true?null:{cancelled:true};
        }
        if(gone.length)CoreAPI.showToast(`Gone from ${gone.join(' and ')}: importing the Cardex archive`,'info');
        return null;
    }
    /** swap: preview() opening the next card; the reader hasn't closed anything, so an outside preview stays outside. */
    closePreview({swap=false}={}){
        if(!swap && this.previewOutside){
            this.previewOutside=false;
            if(this.overlayId)document.getElementById(this.overlayId)?.remove();
        }
        if(this.previewRequest){
            this.previewRequest.abort();this.previewRequest=null;
            const notes=el('CharCreatorNotes');if(notes)CoreAPI.cleanupCreatorNotesContainer(notes);
            CoreAPI.setBrowseAltGreetings(null);
            el('Body')?.replaceChildren();
        }
        this.trackPreview(null);
        el('Preview')?.classList.add('hidden');
    }
    deactivate(){this.filters.cancel();this.controller?.abort();this.busy=false;this.closePreview();super.deactivate()}
}