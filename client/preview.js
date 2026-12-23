import CoreAPI from '/modules/core-api.js';
import {applyTagsClamp,renderAltGreetingsList} from '/modules/providers/browse-view.js';
import {BROWSE_PURIFY_CONFIG,formatNumber,skeletonLines} from '/modules/providers/provider-utils.js';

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
export function loadingPreview(body,hit,browse){
    paintPreview(body,{name:hit.name,author:hit.author,tokenCount:hit.tokens,definition:{},tags:hit.searchTags||hit.tags||[]},hit,true,browse);
}
function showOrigins(container,origins){
    for(const {label,url,mirror} of origins||[]){
        const row=document.createElement('div');row.className='browse-stat';
        const icon=document.createElement('i');icon.className='fa-solid fa-link';
        const text=document.createElement(url?'a':'span');
        text.textContent=`${mirror?'Via':'Origin'}: ${label}`;
        if(url){text.href=url;text.target='_blank';text.rel='noopener noreferrer';text.title=url}
        row.append(icon,text);container.append(row);
    }
}
export function paintPreview(body,item,hit,loading=false,browse=null){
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
    // Only static field definitions and escaped labels enter the template. Card text uses the host's secure renderers below.
    body.innerHTML=`${!loading&&!item.json?`<p>${item.live?.length?'Cardex has no copy to download; Import uses the original site.':'No public card export available.'}</p>`:''}
        ${tagLine?'<div class="browse-char-tagline"><i class="fa-solid fa-quote-left"></i><div class="browse-tagline-text"></div></div>':''}
        <div class="browse-char-meta-grid"><div class="browse-char-stats">${stats.join('')}</div>
        <div class="browse-char-tags">${(item.tags.length?item.tags:hit.tags||[]).map(tag=>`<span class="browse-tag">${esc(tag)}</span>`).join('')}</div></div>
        ${sections.map(([id,,title,icon])=>`<div class="browse-char-section${id==='Examples'?' browse-section-collapsed':''}"><h3 class="browse-section-title" data-section="cdxChar${id}" data-label="${title}" data-icon="fa-solid fa-${icon}" title="Click to expand"><i class="fa-solid fa-${icon}"></i> ${title}${id==='Examples'?'<span class="browse-section-inline-toggle" title="Toggle inline"><i class="fa-solid fa-chevron-down"></i></span>':''}</h3>
        <div id="cdxChar${id}" class="scrolling-text${id==='FirstMsg'?' first-message-preview':''}"></div></div>`).join('')}
        <div class="browse-char-section" id="cdxCharAltGreetingsSection" hidden>
        <h3 class="browse-section-title" data-section="browseAltGreetings" data-label="Alternate Greetings" data-icon="fa-solid fa-comments" title="Click to expand"><i class="fa-solid fa-comments"></i> Alternate Greetings <span class="browse-section-count" id="cdxCharAltGreetingsCount"></span></h3>
        <div id="cdxCharAltGreetings" class="browse-alt-greetings-list"></div></div>`;
    body.setAttribute('aria-busy',String(loading));
    showOrigins(body.querySelector('.browse-char-stats'),item.origins);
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
    body.scrollTop=0;
}