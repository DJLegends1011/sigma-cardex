import {tagDirectory} from './cardex-api.js';
import {Sources} from './sources.js';
import {rangesOk,SEARCH_FIELDS} from './core.js';
import {formatNumber} from '/modules/providers/provider-utils.js';
import CoreAPI from '/modules/core-api.js';
import {featureFilterState, renderFeatureFilterItems, libraryFeatureRows, activeFeatureRows, featurePasses,
    tagStateButtonHtml, countActiveFeatures, setFilterCount, setFeatureRowsDisabled, syncSortStandIn} from '/modules/providers/browse-view.js';

const el = id => document.getElementById('cdx'+id);
// Advanced Options: Cardex's own labels. Created is the card's date on its source; added is when Cardex archived it.
const RANGES=[['min_tokens','Min Tokens','text-width'],['max_tokens','Max Tokens','text-width'],
    ['added_after','Added after','calendar-day'],['added_before','Added before','calendar-day'],
    ['created_after','Created after','feather'],['created_before','Created before','feather']];
// Rows that answer each other: turning one on turns the other off.
const OPPOSITES={hideRemoved:'deletedAll',deletedAll:'hideRemoved'};
const fieldKey=key=>'in'+key[0].toUpperCase()+key.slice(1);
const SEMANTIC_NOTE='Semantic search reads the whole card and orders by closeness';
// Sigma's stand-in for "no sort applies" (Botbooru's uploader view, Chub's timeline): the sort hides, a greyed order takes its place.
const CLOSEST=Object.freeze({label:'Closest match',icon:'fa-solid fa-brain',title:'Semantic search orders by closeness, so the sort doesn\'t apply'});
export class Filters {
    tags=new Map();
    selected=new Map();
    stars=new Map();
    advanced={};
    items=[];
    constructor(view){
        this.view=view;
        this.sources=new Sources(view);
        this.table=[
            {key:'hideForks',id:'cdxHideForks',section:'content',label:'Hide forks',icon:'fa-code-fork'},
            {key:'hideRemoved',id:'cdxHideRemoved',section:'content',label:'Hide removed listings',icon:'fa-eye-slash',exclude:x=>x.removed},
            {key:'withLorebook',id:'cdxWithLorebook',section:'content',label:'Characters with a lorebook',icon:'fa-book',labelTitle:'Only characters whose card carries a lorebook, embedded or attached by the source'},
            {key:'deletedAll',id:'cdxDeletedAll',section:'archive',label:'Deleted from all sources',icon:'fa-box-archive',labelTitle:'Cards that survive only in the Cardex archive'},
            {key:'deletedAny',id:'cdxDeletedAny',section:'archive',label:'Deleted from a source',icon:'fa-link-slash',labelTitle:'Cards removed from at least one site Cardex knows'},
            // A checkbox, not a dropdown: Sigma 1.8.0's custom select hides the menu it sits in when opened (Chub's Sort Direction does the same).
            {key:'semantic',id:'cdxSemantic',section:'mode',label:'Semantic (by meaning)',icon:'fa-brain',labelTitle:'Describe the character you want; Cardex finds cards by meaning, closest first, up to 240'},
            // Text search only; none ticked searches everywhere, as on Cardex.
            ...SEARCH_FIELDS.map(([key,label,icon])=>({key:fieldKey(key),id:'cdxIn'+key,section:'searchin',label,icon,labelTitle:`Match your words in ${label.toLowerCase()} only (Text search)`})),
            ...libraryFeatureRows('cdx',()=>view,x=>!view.isHitInLibrary(x)&&view.possibleMatchTierFor(x)?.show),
        ];
        this.state=featureFilterState(this.table);
    }
    /** The Features choices searchUrl sends to Cardex. */
    get params(){
        const s=this.state;
        return {hideForks:s.hideForks,withLorebook:s.withLorebook,deleted:{all:s.deletedAll,any:s.deletedAny},
            fields:SEARCH_FIELDS.map(([key])=>key).filter(key=>s[fieldKey(key)])};
    }
    get semantic(){return this.advanced.mode==='semantic'}
    /** Semantic has no sort and no Search in: the sort gives way to Sigma's stand-in, Search in rows grey with the reason. */
    syncMode(){
        const on=this.semantic,sort=document.getElementById('cdxSort');
        if(sort?._customSelect){
            sort._customSelect.container.classList.toggle('hidden',on);
            syncSortStandIn(sort,on?CLOSEST:null,[CLOSEST]);
            // named, so the phone's filter sheet can show it while Semantic is on (see the view's mobileFilterIds)
            const standIn=sort.closest('.browse-sort-container')?.querySelector('select.browse-sort-standin');
            if(standIn)standIn.id='cdxSortStandIn';
        }
        setFeatureRowsDisabled(this.table.filter(f=>f.section==='searchin'),on,SEMANTIC_NOTE);
        const q=document.getElementById('cdxQuery');
        if(q)q.placeholder=on?'Describe the character you want…':'Search Cardex characters…';
    }
    /** Set one row from code (an opposite switched off), keeping its checkbox and the badge in step. */
    setFeature(key,on){
        this.state[key]=on;
        const box=document.getElementById(this.table.find(f=>f.key===key).id);
        if(box)box.checked=on;
        setFilterCount(el('FiltersBtn'),'Features',countActiveFeatures(this.table,this.state));
    }
    markup(){
        return `${this.sources.button()}
            <div class="browse-tags-dropdown-container u-relative">
            <button id="cdxTagsBtn" class="glass-btn" title="Tag filters"><i class="fa-solid fa-tags"></i> <span>Tags</span></button>
            <div id="cdxTagsDropdown" class="dropdown-menu browse-tags-dropdown hidden">
                <div class="browse-tags-search-row"><input type="search" id="cdxTagsSearch" placeholder="Search tags…" autocomplete="off">
                    <button class="glass-btn icon-only" id="cdxTagsClear" title="Clear tag filters"><i class="fa-solid fa-rotate-left"></i></button></div>
                <div class="browse-tags-list" id="cdxTagsList" aria-label="Cardex tags"></div>
                <hr class="browse-filter-divider">
                <div class="dropdown-section-title"><i class="fa-solid fa-gear"></i> Advanced Options</div>
                ${RANGES.map(([key,label,icon])=>`<div class="browse-advanced-option">
                    <label for="cdx${key}"><i class="fa-solid fa-${icon}"></i> ${label}</label>
                    <input id="cdx${key}" data-cdx-range="${key}" class="glass-input-small" ${key.endsWith('tokens')?'type="number" min="0" step="1" placeholder="Any"':'type="date"'}></div>`).join('')}
                <div id="cdxRangeError" role="alert" hidden></div>
            </div></div>
            <div class="browse-more-filters u-relative">
            <button id="cdxFiltersBtn" class="glass-btn" title="Filter by character features"><i class="fa-solid fa-sliders"></i> <span>Features</span></button>
            <div id="cdxFiltersDropdown" class="dropdown-menu browse-features-dropdown hidden">
                <div class="cdx-sources-mobile">
                    <button class="glass-btn cdx-picture-mobile" data-cdx-picture title="Find Cardex cards that use the same picture"><i class="fa-solid fa-image"></i> Search by picture</button>
                    <hr class="browse-filter-divider">${this.sources.body()}<hr class="browse-filter-divider"></div>
                ${renderFeatureFilterItems([{key:'content',title:'Content:'},{key:'archive',title:'Archive:'},{key:'mode',title:'Search mode:'},{key:'searchin',title:'Search in:'},{key:'library',title:'Library:'}],this.table)}
            </div></div>`;
    }
    attach(){
        const pairs=['Sources','Tags','Filters'].map(key=>({dropdownId:`cdx${key}Dropdown`,buttonId:`cdx${key}Btn`}));
        for(const pair of pairs){
            const menu=document.getElementById(pair.dropdownId);
            document.getElementById(pair.buttonId).onclick=e=>{
                e.stopPropagation();
                const open=menu.classList.contains('hidden');
                CoreAPI.closeAllTopbarDropdowns(pair.dropdownId);
                for(const p of pairs) document.getElementById(p.dropdownId).classList.toggle('hidden',p!==pair||!open);
                if(open&&menu===el('TagsDropdown')){if(!this.items.length)this.load();el('TagsSearch').focus()}
            };
            menu.onclick=e=>e.stopPropagation();
        }
        this.view._registerDropdownDismiss(pairs);
        const prefs=this.view.settings;
        this.advanced={...prefs.get('advanced')};
        this.state.semantic=this.semantic;
        this.view.wireFeatureFilters(this.table,this.state,f=>{
            const on=this.state[f.key];
            // Search mode is saved with Advanced Options, so it survives a reload like them.
            if(f.key==='semantic'){
                const next={...this.advanced};if(on)next.mode='semantic';else delete next.mode;
                this.advanced=next;prefs.set('advanced',next);this.syncMode();
            }
            if(on&&OPPOSITES[f.key]&&this.state[OPPOSITES[f.key]])this.setFeature(OPPOSITES[f.key],false);
            this.view.reload();
        },{
            badge:()=>setFilterCount(el('FiltersBtn'),'Features',countActiveFeatures(this.table,this.state))});
        this.sources.attach(prefs);
        const saved=prefs.get('starredTags');
        for(const t of Array.isArray(saved)?saved:[])if(t?.slug&&t.label)this.stars.set(t.slug,t);
        const fields=[...el('TagsDropdown').querySelectorAll('[data-cdx-range]')];
        for(const field of fields){
            field.value=this.advanced[field.dataset.cdxRange]||'';
            field.onchange=()=>{
                const next=this.advanced.mode?{mode:this.advanced.mode}:{};
                for(const f of fields)if(f.value)next[f.dataset.cdxRange]=f.type==='number'?f.valueAsNumber:f.value;
                const bad=fields.some(f=>!f.validity.valid)||next.min_tokens>next.max_tokens||!rangesOk(next);
                el('RangeError').hidden=!bad;
                if(bad){el('RangeError').textContent='Check token and date ranges.';return}
                this.advanced=next;prefs.set('advanced',next);this.badge();this.syncMode();this.view.reload();
            };
        }
        this.badge();
        el('TagsSearch').oninput=()=>{
            this.cancel();this.items=[];el('TagsList').textContent='Searching…';
            this.timer=setTimeout(()=>this.load(),250);
        };
        el('TagsSearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('TagsList').querySelector('.browse-tag-state-btn')?.click()}};
        // Same as Botbooru: Clear resets tag filters only; saved Advanced Options stay.
        el('TagsClear').onclick=()=>{
            this.tags.clear();this.selected.clear();el('TagsSearch').value='';
            this.badge();this.load();this.view.reload();
        };
    }
    accepts(x){return featurePasses(x,activeFeatureRows(this.table,this.state))}
    badge(){setFilterCount(el('TagsBtn'),'Tags',this.tags.size)}
    cancel(){clearTimeout(this.timer);this.controller?.abort()}
    async load(page=1){
        this.cancel();
        const {signal}=this.controller=new AbortController();
        const list=el('TagsList'), q=el('TagsSearch').value.trim();
        if(page===1){this.items=[];list.textContent='Loading tags…';list.scrollTop=0}
        try{
            const result=await tagDirectory(q,page,signal);
            if(signal.aborted||!list.isConnected)return;
            this.items.push(...result.tags);
            this.more=result.more;this.page=page;this.paint();
        }catch(error){
            if(signal.aborted)return;
            const retry=document.createElement('button');retry.className='glass-btn';retry.textContent='Retry loading tags';
            retry.title=error.message;retry.onclick=()=>this.load(page);
            if(page===1)list.replaceChildren();else list.lastElementChild?.remove();list.append(retry);
        }
    }
    paint(){
        const list=el('TagsList'),q=el('TagsSearch').value.trim(),scroll=list.scrollTop;
        const entries=q?new Map():new Map([...this.selected,...this.stars]);
        for(const t of this.items)entries.set(t.slug,t);
        const fragment=document.createDocumentFragment();
        for(const [id,tag] of entries){
            const row=document.createElement('div');row.className='browse-tag-filter-item';row.dataset.tag=id;
            const state=this.tags.get(id)||'neutral';
            // The host renders only a fixed state; external labels use textContent.
            row.innerHTML=tagStateButtonHtml(state);
            const text=document.createElement('span');text.className='tag-label';text.textContent=tag.label;text.title=tag.label;
            const count=document.createElement('span');count.className='cdx-count';
            if(Number.isFinite(tag.count)){count.textContent=formatNumber(tag.count);count.title=`${tag.count.toLocaleString()} cards across Cardex`}
            const star=document.createElement('button');star.className='cdx-star';
            const icon=document.createElement('i');star.append(icon);
            const sync=()=>{
                const on=this.stars.has(id);star.setAttribute('aria-pressed',String(on));
                star.title=on?'Unpin from Cardex favorites':'Pin in Cardex favorites';
                star.setAttribute('aria-label',`${star.title}: ${tag.label}`);icon.className=`fa-${on?'solid':'regular'} fa-star`;
            };
            sync();star.onclick=e=>{
                e.stopPropagation();if(this.stars.has(id))this.stars.delete(id);else this.stars.set(id,tag);
                this.view.settings.set('starredTags',[...this.stars.values()]);sync();
            };
            row.append(text,count,star);
            row.querySelector('button').setAttribute('aria-label',`${tag.label}: ${state}`);
            row.onclick=()=>{
                if(state==='exclude'){this.tags.delete(id);this.selected.delete(id)}
                else {this.tags.set(id,state==='include'?'exclude':'include');this.selected.set(id,tag)}
                this.badge();this.paint();this.view.reload();
            };
            fragment.append(row);
        }
        if(this.more){
            const next=document.createElement('button');next.className='glass-btn';next.textContent='More tags';
            next.onclick=()=>{next.disabled=true;this.load(this.page+1)};fragment.append(next);
        }
        list.replaceChildren(fragment);list.scrollTop=scroll;
        if(!list.childElementCount)list.textContent='No matching Cardex tags.';
    }
}
