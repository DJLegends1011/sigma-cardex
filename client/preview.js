import CoreAPI from '/modules/core-api.js';
import {applyTagsClamp,renderAltGreetingsList} from '/modules/providers/browse-view.js';
import {BROWSE_PURIFY_CONFIG,formatNumber,skeletonLines,deferRender} from '/modules/providers/provider-utils.js';
import {readableEntries} from './core.js';
import {lorebookEntries} from './cardex-api.js';

const esc=x=>CoreAPI.escapeHtml(String(x));
const fields=[
    ['CreatorNotes','creator_notes',"Creator's Notes",'feather-pointed'],
    ['Description','description','Description','scroll'],
    ['Personality','personality','Personality','brain'],
    ['Scenario','scenario','Scenario','theater-masks'],
    ['Examples','mes_example','Example Dialogs','comments'],
    ['FirstMsg','first_mes','First Message','message'],
    ['System','system_prompt','System Prompt','terminal'],
    ['PostHistory','post_history_instructions','Post-History Instructions','clock-rotate-left'],
];
export function dateText(raw){
    const date=new Date(raw);
    return raw&&Number.isFinite(date.getTime())?date.toLocaleDateString():'';
}
const placeholders={CreatorNotes:3,Description:3,Scenario:2,Examples:3,FirstMsg:4};
const entriesWord=n=>`${formatNumber(n)} ${n===1?'entry':'entries'}`;
// Core numbers unnamed entries from 1 in each call: the rest of a book keeps counting from where the first page stopped.
const numbered=(entries,from)=>entries.map((e,i)=>e.name||e.comment?e:{...e,name:`Entry ${from+i+1}`});
const moreLabel=book=>`<i class="fa-solid fa-book-open"></i> Show all ${entriesWord(book.total)}`;
// Once the whole book is in, the count is what the reader can open; RisuAI folder headers are named, not counted.
function headText(book){
    const all=book.shown>=book.total, folders=all?book.total-book.entries.length:0;
    return `${book.name||'Embedded lorebook'} · ${entriesWord(all?book.entries.length:book.total)}${folders>0?` · ${formatNumber(folders)} RisuAI ${folders===1?'folder':'folders'} left out`:''}`;
}
/** The rest of a character's lorebook, on the reader's click: Cardex's detail stops at 50 entries. */
async function showAll(node,item){
    const book=item.book,btn=node.querySelector('.cdx-lorebook-more');
    if(!btn||btn.disabled)return;
    btn.disabled=true;btn.innerHTML='<i class="fa-solid fa-spinner fa-spin"></i> Loading';
    try{
        const rest=readableEntries(await lorebookEntries(item.id,book.shown));
        if(!node.isConnected)return;
        // core's renderer escapes every name, key and content (library.js renderLorebookEntryHtml), so its markup is safe to insert
        btn.insertAdjacentHTML('beforebegin',CoreAPI.renderLorebookEntriesHtml(numbered(rest,book.entries.length)));
        book.entries=book.entries.concat(rest);book.shown=book.total;
        const head=node.querySelector('.cdx-lorebook-head');if(head)head.textContent=headText(book);
        btn.remove();
    }catch(error){
        if(!node.isConnected)return;
        btn.disabled=false;btn.innerHTML=moreLabel(book);
        CoreAPI.showToast(`Could not load the rest of the lorebook: ${error.message}`,'error');
    }
}
export function loadingPreview(body,hit,browse){
    paintPreview(body,{name:hit.name,author:hit.author,tokenCount:hit.tokens,definition:{},tags:hit.searchTags||hit.tags||[]},hit,true,browse);
}
function showOrigins(container,origins,browse){
    for(const {label,url,mirror,by} of origins||[]){
        const row=document.createElement('div');row.className='browse-stat';
        const icon=document.createElement('i');icon.className='fa-solid fa-link';
        const text=document.createElement(url?'a':'span');
        text.textContent=`${mirror?'Via':'Origin'}: ${label}`;
        if(url){text.href=url;text.target='_blank';text.rel='noopener noreferrer';text.title=url}
        row.append(icon,text);
        // another account's listing of this card: its name opens that account's cards, like the creator link
        if(by){
            row.append(' · by ');
            if(browse && by.key){
                const a=document.createElement('a');a.href='#';a.className='creator-link cdx-origin-by';
                a.textContent=by.name;a.title='Click to see all characters by this account';
                a.onclick=e=>{e.preventDefault();browse({id:by.key,name:by.name})};row.append(a);
            }else row.append(by.name);
        }
        container.append(row);
    }
}
// Cardex's Variants and Related cards, as rows in core's Related tab look (.related-card), each saying what it changes.
const COPY_SECTIONS=[['variants','Variants','fa-clone','Other cards with the same or nearly the same description. Each row lists what it changes compared with this card.'],
    ['related','Related cards','fa-code-compare','Cards that once matched this one as a variant and have changed since. Each row lists what it changes compared with this card today.']];
function copyRowHtml(row){
    const meta=[row.author&&`by ${row.author}`,row.source,row.date&&dateText(row.date)&&`since ${dateText(row.date)}`].filter(Boolean).join(' · ');
    const changes=row.changes.length?row.changes.join('  ↔  '):'same text';
    const pills=[row.main&&['fa-crown','Main','Cardex\'s main copy'],row.first&&['fa-flag','Came first','Posted before this card'],
        row.nsfw&&['fa-fire','NSFW','Marked NSFW']].filter(Boolean)
        .map(([icon,label,title])=>`<span class="related-pill cdx-copy-pill" title="${esc(title)}"><i class="fa-solid ${icon}"></i> ${esc(label)}</span>`).join('');
    return `<div class="related-card" role="button" tabindex="0" data-cdx-copy="${esc(row.id)}" title="${esc(row.changes.join('\n')||'Same text')}">
        <span class="related-card-avatar-wrap"><img class="related-card-avatar" alt="" loading="lazy" decoding="async"></span>
        <div class="related-card-info"><div class="related-card-name">${esc(row.name)}</div>
        ${meta?`<div class="related-card-creator">${esc(meta)}</div>`:''}<div class="related-card-reasons">${esc(changes)}</div></div>
        ${pills?`<div class="related-card-side"><div class="related-score-pills">${pills}</div></div>`:''}</div>`;
}
function showCopies(body,copies,{open,nsfw}={}){
    for(const [key] of COPY_SECTIONS){
        const list=body.querySelector(`#cdxChar${key}`);
        if(!list)continue;
        const rows=(copies?.[key]||[]).filter(r=>nsfw||!r.nsfw);
        // only static text and escaped Cardex fields go in (copyRowHtml escapes every value)
        list.innerHTML=rows.map(copyRowHtml).join('');
        list.querySelectorAll('.related-card').forEach((card,i)=>{
            const row=rows[i],wrap=card.querySelector('.related-card-avatar-wrap'),img=wrap.querySelector('img');
            img.onload=()=>wrap.classList.add('loaded');
            img.onerror=()=>{img.onerror=null;img.src='/img/no-portrait.png'};
            img.src=row.avatar||'/img/no-portrait.png';
            const go=()=>open?.({id:row.id,name:row.name,author:row.author,creatorKey:row.creatorKey,avatar:row.avatar,nsfw:row.nsfw,tags:[]});
            card.onclick=go;
            card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
        });
    }
}
export function paintPreview(body,item,hit,loading=false,browse=null,{open=null,nsfw=false}={}){
    const d=item.definition, name=item.name;
    const author=item.author||hit.author;
    const tagLine=loading?'':item.tagline;
    const date=dateText(item.date||hit.archived);
    const greetings=Array.isArray(d.alternate_greetings)?d.alternate_greetings.filter(x=>typeof x==='string'&&x.trim()):[];
    const meta=document.getElementById('cdxMeta');
    meta.replaceChildren();
    if(author){
        if(author!=='JanitorAI profile')meta.append('by ');
        const key=item.creatorKey||hit.creatorKey;
        if(key&&browse){
            const a=document.createElement('a');a.href='#';a.className='creator-link browse-meta-identity';
            a.textContent=author;a.title='Click to see all characters by this creator';
            a.onclick=e=>{e.preventDefault();browse({id:key,name:author})};meta.append(a);
        }else meta.append(author);
        if(item.authorUrl){
            const a=document.createElement('a');a.href=item.authorUrl;a.className='creator-external-link';
            a.target='_blank';a.rel='noopener noreferrer';a.title='Open the creator’s profile';
            const icon=document.createElement('i');icon.className='fa-solid fa-external-link';a.append(icon);meta.append(' ',a);
        }
    }
    if(item.uploader && item.uploader!==author)meta.append(`${author?' · ':''}uploaded by ${item.uploader}`);
    const stats=[];
    if(item.tokenCount) stats.push(`<div class="browse-stat"><i class="fa-solid fa-message"></i> ${formatNumber(item.tokenCount)} tokens</div>`);
    if(date) stats.push(`<div class="browse-stat"><i class="fa-solid fa-calendar"></i> ${esc(date)}</div>`);
    if(greetings.length) stats.push(`<div class="browse-stat"><i class="fa-solid fa-comment-dots"></i> ${greetings.length+(d.first_mes?1:0)} greetings</div>`);
    if(item.bookSize) stats.push(`<div class="browse-stat" title="${Number(item.bookSize)} entries"><i class="fa-solid fa-book"></i> Lorebook</div>`);
    if(item.forks) stats.push(`<div class="browse-stat"><i class="fa-solid fa-code-fork"></i> ${formatNumber(item.forks)} forks</div>`);
    const sections=fields.filter(([id,key])=>loading?Object.hasOwn(placeholders,id):typeof d[key]==='string'&&d[key].trim());
    const book=!loading&&item.book?.total>0?item.book:null;
    const copyCount=key=>loading?0:(item.copies?.[key]||[]).filter(r=>nsfw||!r.nsfw).length;
    // Only static field definitions and escaped labels enter the template. Card text uses the host's secure renderers below.
    body.innerHTML=`${!loading&&!item.json?`<p>${item.live?.length?'Cardex has no copy to download; Import uses the original site.':'No public card export available.'}</p>`:''}
        ${tagLine?'<div class="browse-char-tagline"><i class="fa-solid fa-quote-left"></i><div class="browse-tagline-text"></div></div>':''}
        <div class="browse-char-meta-grid"><div class="browse-char-stats">${stats.join('')}</div>
        <div class="browse-char-tags">${(item.tags.length?item.tags:hit.tags||[]).map(tag=>`<span class="browse-tag">${esc(tag)}</span>`).join('')}</div></div>
        ${sections.map(([id,,title,icon])=>`<div class="browse-char-section${id==='Examples'?' browse-section-collapsed':''}"><h3 class="browse-section-title" data-section="cdxChar${id}" data-label="${title}" data-icon="fa-solid fa-${icon}" title="Click to expand"><i class="fa-solid fa-${icon}"></i> ${title}${id==='Examples'?'<span class="browse-section-inline-toggle" title="Toggle inline"><i class="fa-solid fa-chevron-down"></i></span>':''}</h3>
        <div id="cdxChar${id}" class="scrolling-text${id==='FirstMsg'?' first-message-preview':''}"></div></div>`).join('')}
        <div class="browse-char-section" id="cdxCharAltGreetingsSection" hidden>
        <h3 class="browse-section-title" data-section="browseAltGreetings" data-label="Alternate Greetings" data-icon="fa-solid fa-comments" title="Click to expand"><i class="fa-solid fa-comments"></i> Alternate Greetings <span class="browse-section-count" id="cdxCharAltGreetingsCount"></span></h3>
        <div id="cdxCharAltGreetings" class="browse-alt-greetings-list"></div></div>
        ${COPY_SECTIONS.filter(([key])=>copyCount(key)).map(([key,label,icon,about])=>`<div class="browse-char-section" id="cdxChar${key}Section">
        <h3 class="browse-section-title" data-section="cdxChar${key}" data-label="${label}" data-icon="fa-solid ${icon}" title="${about}"><i class="fa-solid ${icon}"></i> ${label} <span class="browse-section-count">(${copyCount(key)})</span></h3>
        <div id="cdxChar${key}" class="related-cards cdx-copies"></div></div>`).join('')}
        ${book?`<div class="browse-char-section" id="cdxCharLorebookSection">
        <h3 class="browse-section-title" data-section="cdxCharLorebook" data-label="Lorebook" data-icon="fa-solid fa-book" title="Click to expand"><i class="fa-solid fa-book"></i> Lorebook</h3>
        <div id="cdxCharLorebook" class="scrolling-text"></div></div>`:''}`;
    body.setAttribute('aria-busy',String(loading));
    showOrigins(body.querySelector('.browse-char-stats'),item.origins,browse);
    if(!loading)showCopies(body,item.copies,{open,nsfw});
    if(tagLine)body.querySelector('.browse-tagline-text').innerHTML=CoreAPI.sanitizeTaglineHtml(String(tagLine),name);
    const tags=body.querySelector('.browse-char-tags');requestAnimationFrame(()=>{if(tags.isConnected)applyTagsClamp(tags)});
    for(const [id,key] of sections){
        const node=body.querySelector('#cdxChar'+id);
        if(loading){node.innerHTML=skeletonLines(placeholders[id]);continue}
        const text=d[key];
        if(id==='CreatorNotes')CoreAPI.renderCreatorNotesSecure(text,name,node);
        else if(id==='Description'||id==='Personality')CoreAPI.renderCardHtmlSecure(text,name,node);
        else {
            node.dataset.fullContent=text;
            node.innerHTML=CoreAPI.safePurify(CoreAPI.formatRichText(text,name,true),BROWSE_PURIFY_CONFIG);
        }
    }
    renderAltGreetingsList('cdx',greetings,name);
    if(book){
        // As JanitorAI's preview does: a head line, then core's entry renderer, deferred because a big book is a lot of markup.
        const node=body.querySelector('#cdxCharLorebook');
        const head=`<div class="cdx-lorebook-head">${esc(headText(book))}</div>`;
        const more=book.total>book.shown?`<button type="button" class="glass-btn cdx-lorebook-more">${moreLabel(book)}</button>`:'';
        const list=book.entries.length?CoreAPI.renderLorebookEntriesHtml(numbered(book.entries,0)):'';
        deferRender(node,()=>head+(list||(more?'':'<p class="browse-status-note">Nothing readable in this lorebook.</p>'))+more);
        node.onclick=e=>{if(e.target.closest('.cdx-lorebook-more'))showAll(node,item)};
    }
    body.scrollTop=0;
}