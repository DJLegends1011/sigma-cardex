import {sources as names, chubOnly} from './core.js';
import {tagStateButtonHtml, setFilterCount} from '/modules/providers/browse-view.js';

// Source filters as SillyAnonymous suggested: a selector that behaves like the tags one.
// The same rows render in the Sources dropdown and, on phones, inside Features.
const NEXT={neutral:'include',include:'exclude',exclude:'neutral'};
const MIXED='Ignored while any source is included (Cardex takes one list)';
const CHUB_ONLY='Available when Chub is the only included source';

export class Sources {
    picked=new Map();
    chub={verified:false,recommended:false};
    constructor(view){this.view=view}
    button(){
        return `<div class="browse-tags-dropdown-container u-relative">
            <button id="cdxSourcesBtn" class="glass-btn" title="Source filters"><i class="fa-solid fa-layer-group"></i> <span>Sources</span></button>
            <div id="cdxSourcesDropdown" class="dropdown-menu browse-tags-dropdown hidden">${this.body()}</div></div>`;
    }
    body(){
        return `<div class="cdx-sources-head"><div class="dropdown-section-title"><i class="fa-solid fa-layer-group"></i> Sources</div>
                <button class="glass-btn icon-only" data-cdx-sources-clear title="Clear source filters"><i class="fa-solid fa-rotate-left"></i></button></div>
            <div class="browse-tags-list cdx-sources-list" data-cdx-sources aria-label="Cardex sources"></div>
            <hr class="browse-filter-divider">
            ${[['verified','Chub verified','fa-circle-check'],['recommended','Chub recommended','fa-thumbs-up']].map(([key,label,icon])=>
                `<label class="filter-checkbox" data-cdx-chub-row="${key}"><input type="checkbox" data-cdx-chub="${key}"> <i class="fa-solid ${icon}"></i> ${label}</label>`).join('')}`;
    }
    attach(settings){
        this.settings=settings;
        const saved=settings.get('sources');
        if(saved && typeof saved==='object') for(const [id,state] of Object.entries(saved))
            if(Object.hasOwn(names,id) && (state==='include'||state==='exclude')) this.picked.set(id,state);
        const flags=settings.get('chub');
        this.chub={verified:flags?.verified===true,recommended:flags?.recommended===true};
        for(const clear of document.querySelectorAll('[data-cdx-sources-clear]')) clear.onclick=e=>{
            e.stopPropagation();this.picked.clear();this.changed();
        };
        for(const box of document.querySelectorAll('[data-cdx-chub]')) box.onchange=()=>{
            this.chub[box.dataset.cdxChub]=box.checked;this.changed();
        };
        this.paint();
    }
    changed(){
        this.settings.set('sources',Object.fromEntries(this.picked));
        this.settings.set('chub',{...this.chub});
        this.paint();
        this.view.reload();
    }
    paint(){
        const including=[...this.picked.values()].includes('include');
        for(const list of document.querySelectorAll('[data-cdx-sources]')){
            const scroll=list.scrollTop;
            list.replaceChildren(...Object.entries(names).map(([id,label])=>{
                const state=this.picked.get(id)||'neutral';
                const row=document.createElement('div');
                row.className='browse-tag-filter-item';row.dataset.source=id;
                // Safe: tagStateButtonHtml emits fixed host markup for a known state; the label goes in as text.
                row.innerHTML=tagStateButtonHtml(state);
                row.querySelector('button').setAttribute('aria-label',`${label}: ${state}`);
                const text=document.createElement('span');text.className='tag-label';text.textContent=label;
                row.append(text);
                if(state==='exclude'&&including){row.classList.add('browse-option-disabled');row.title=MIXED}
                row.onclick=e=>{
                    e.stopPropagation();
                    const next=NEXT[state];
                    if(next==='neutral')this.picked.delete(id);else this.picked.set(id,next);
                    this.changed();
                };
                return row;
            }));
            list.scrollTop=scroll;
        }
        const chubAlone=chubOnly(this.picked);
        for(const box of document.querySelectorAll('[data-cdx-chub]')){
            box.checked=!!this.chub[box.dataset.cdxChub];
            box.disabled=!chubAlone;
            const row=box.closest('label');
            row.classList.toggle('browse-option-disabled',!chubAlone);
            row.title=chubAlone?'':CHUB_ONLY;
        }
        const count=this.picked.size+(chubAlone?Object.values(this.chub).filter(Boolean).length:0);
        const btn=document.getElementById('cdxSourcesBtn');
        if(btn)setFilterCount(btn,'Sources',count);
    }
}
