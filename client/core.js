export const origin = 'https://cardex.zip';
export const sources = {
    janitorai:'JanitorAI', chub:'Chub', botbooru:'Botbooru', catbox:'Catbox', pephop:'PepHop',
    caveduck:'Caveduck', crushon:'CrushOn', wyvern:'Wyvern', char_tavern:'Character Tavern',
    risuai:'RisuAI', venusai:'VenusAI', pygmalion:'Pygmalion', webring:'Webring', backyard:'Backyard',
    booru:'booru.plus', generic:'Other', nyaime:'Nyaime', aicc:'AICC',
};
// Cardex takes one list: source=a,b or not_source=a,b. Included sources win over excluded ones.
export function sourceParams(picked=new Map(), chub={}){
    const out={};
    for(const id of picked.keys()) if(!Object.hasOwn(sources,id)) throw new Error('Unknown source');
    const of=state=>[...picked].filter(([,v])=>v===state).map(([id])=>id);
    const include=of('include'), exclude=of('exclude');
    if(include.length) out.source=include.join(',');
    else if(exclude.length) out.not_source=exclude.join(',');
    if(chubOnly(picked)){
        if(chub.recommended) out.chub_recommended='true';
        if(chub.verified||chub.recommended) out.chub_verified='true';
    }
    return out;
}
export function chubOnly(picked=new Map()){
    const include=[...picked].filter(([,v])=>v==='include');
    return include.length===1 && include[0][0]==='chub';
}
// Cardex names a creator <source>/<handle> (its /u/<source>/<handle> pages; search takes the same as author=).
export function creatorKey(value){
    let raw=String(value||'').trim().replace(/^https:\/\/cardex\.zip(?=\/u\/)/,'');
    if(raw.startsWith('/u/')){
        try{raw=decodeURIComponent(raw.slice(3).replace(/\/$/,''))}catch{return null}
    }
    return raw.length<=1000 && /^[\w-]+\/[^\/\\?#\s][^\/\\?#]*$/.test(raw)?raw:null;
}
// Cardex's own sorts and labels (GET /api/v1/capabilities). '' leaves the server's default: relevance with words, newest added without.
export const SORTS=[
    ['','Relevance','fa-magnifying-glass'],['popular','Popular','fa-fire'],
    ['newest','Newest added','fa-calendar-plus'],['oldest','Oldest added','fa-hourglass'],
    ['created_desc','Newest created','fa-feather'],['created_asc','Oldest created','fa-feather-pointed'],
    ['name','Name, A to Z','fa-arrow-down-a-z'],['name_desc','Name, Z to A','fa-arrow-up-z-a'],
    ['tokens_desc','Most tokens','fa-coins'],['tokens_asc','Fewest tokens','fa-coins'],
];
const DATE_RANGES=[['added_after','added_before'],['created_after','created_before']];
// Cardex's "Search in" fields and labels (capabilities: fields). They scope Text search only.
export const SEARCH_FIELDS=[['name','Name','fa-signature'],['description','Tagline and description','fa-align-left'],
    ['character','Character definition','fa-user-pen'],['lorebook','Lorebook, creator and tags','fa-book-open']];
/** Advanced Options' Search mode: Semantic searches by meaning, needs words, orders by closeness (no sort) and stops at 240 results. */
export function isSemantic(advanced={},q=''){return advanced.mode==='semantic'&&!!q.trim()}
export function searchUrl({author='', q='', sources:picked=new Map(), chub={}, page=1, nsfw=false, sort='', tags=new Map(), hideForks=false, withLorebook=false, deleted={}, fields=[], advanced={}}) {
    const params = new URLSearchParams({kind:withLorebook?'character_lorebook':'character', page:String(page)});
    // A creator belongs to one source: the Sources choice would only empty their page.
    if(author){
        if(!creatorKey(author)) throw new Error('Unknown Cardex creator.');
        params.set('author',author);
    }
    else for(const [key,value] of Object.entries(sourceParams(picked,chub))) params.set(key,value);
    if (q.trim()) params.set('q',q.trim());
    // The mode alone decides what applies, so a greyed sort is never sent: with no words Cardex just lists its default order.
    const semanticMode=advanced.mode==='semantic';
    if(isSemantic(advanced,q)) params.set('mode','semantic');
    else if(!semanticMode&&q.trim()){
        const scoped=SEARCH_FIELDS.map(([key])=>key).filter(key=>fields.includes(key));
        if(scoped.length) params.set('fields',scoped.join(','));
    }
    for (const [state,key] of [['include','tags'],['exclude','not_tags']]) {
        const selected=[...tags].filter(([,v])=>v===state).map(([slug])=>slug);
        if(selected.length) params.set(key,selected.join(','));
    }
    for(const key of ['min_tokens','max_tokens',...DATE_RANGES.flat()]){
        if(advanced[key])params.set(key,String(advanced[key]));
    }
    if(advanced.max_tokens && Number(advanced.min_tokens)>Number(advanced.max_tokens))throw new Error('Minimum tokens exceeds maximum.');
    if(!rangesOk(advanced))throw new Error('Check the date range.');
    if(hideForks) params.set('exclude_forks','1');
    // Cardex's two archive filters: gone from every site it knows, or from at least one.
    if(deleted.all) params.set('deleted_from_source','1');
    if(deleted.any) params.set('deleted_from_any_source','1');
    // Sigma's switch has two states, like every Online site: SFW only, or everything (never nsfw=only).
    if (!nsfw) params.set('nsfw','exclude');
    if (!semanticMode && sort && SORTS.some(([value])=>value===sort)) params.set('sort',sort);
    return `${origin}/api/v1/search?${params}`;
}
/** Each after/before pair the right way round; one side alone is fine. Dates are YYYY-MM-DD, so text order is date order. */
export function rangesOk(advanced={}){
    return DATE_RANGES.every(([after,before])=>!advanced[after]||!advanced[before]||advanced[after]<=advanced[before]);
}
const slug = /^[a-zA-Z0-9_-]{1,240}$/;
export function parse(value) {
    try {
        const url = new URL(value);
        return url.origin === origin ? url.pathname.match(/^\/c\/([\w-]{1,240})\/?$/)?.[1] || null : null;
    } catch { return null; }
}
export function asset(path) {
    return /^\/(?:t|i)\/[a-f0-9]{64}(?:\.\d+)?\.(?:png|webp|jpe?g|gif|avif)(?:\?v=\d+)?$/i.test(path) ? origin+path : null;
}
function labels(tags) {
    return Array.isArray(tags)?tags.map(t=>t?.label||t).filter(t=>typeof t==='string'):[];
}
export function rows(list, nsfw) {
    if (!Array.isArray(list)) throw new Error('Cardex did not return a character list.');
    return list.filter(x=>x?.kind==='character' && x.slug && slug.test(x.slug) && (nsfw || x.nsfw===false))
        .map(x=>({id:x.slug, name:String(x.name||'Unnamed'), author:authorName(x.creator?.name), creatorKey:creatorKey(x.creator?.path),
            archived:x.first_seen_at, forks:Number(x.fork_count)||0, removed:!!x.all_origins_removed,
            tagOptions:(x.search_tags||x.top_tags||[]).filter(t=>typeof t?.slug==='string'&&typeof t.label==='string'),
            tags:labels(x.top_tags),searchTags:labels(x.search_tags||x.top_tags),
            subtitle:String(x.tagline||''), avatar:asset(x.thumb_url), nsfw:!!x.nsfw,
            source:(x.sources||[]).map(s=>Object.hasOwn(sources,s)?sources[s]:s).join(', '), tokens:Number(x.token_budget)||0}));
}
export function download(detail) {
    const c=detail?.card;
    // A card gone from every site is what the archive is for: its copy stays importable.
    if (!c || c.hidden || c.unlisted || c.kind!=='character') return null;
    for (const f of detail.files||[]) {
        const path=f.downloads?.json;
        // Cardex's Cloudflare answers the tags= variant with 403 for Sigma's proxy (seen 2026-12-20); the plain export carries the same card.
        if (!f.hidden && !f.censored && /^\/api\/v1\/download\/[a-f0-9]{64}\?mode=json(?:&tags=[a-f0-9]{64})?$/.test(path)) return origin+path.replace(/&tags=[a-f0-9]{64}$/,'');
    }
    return null;
}
// Cardex's standalone lorebooks (kind=lorebook) for Sigma's Lorebooks tab: the character view's ten sorts, Relevance first
// (with no words Cardex lists its default order, as the character view does).
export const LOREBOOK_SORTS=SORTS;
export function lorebookSearchUrl({q='',sort='',nsfw=false,page=1,limit=48}={}){
    const params=new URLSearchParams({kind:'lorebook',page:String(page),limit:String(limit)});
    if(q.trim())params.set('q',q.trim());
    if(sort && SORTS.some(([value])=>value===sort))params.set('sort',sort);
    if(!nsfw)params.set('nsfw','exclude');
    return `${origin}/api/v1/search?${params}`;
}
// Chub names an export "Exported" and some rows carry no name: the view says Untitled until the book's own page names it.
function bookName(value){
    const name=typeof value==='string'?value.trim():'';
    return name && name!=='Exported'?name:'';
}
/** Search rows as LorebookView hits (core's adapter shape). Rows carry no entry count; the preview counts the fetched book. */
export function lorebookRows(list,nsfw){
    if(!Array.isArray(list)) throw new Error('Cardex did not return a lorebook list.');
    return list.filter(x=>x?.kind==='lorebook' && x.slug && slug.test(x.slug) && (nsfw || x.nsfw===false))
        .map(x=>({id:x.slug, key:x.slug, path:x.slug, url:`${origin}/c/${x.slug}`, name:bookName(x.name),
            creator:authorName(x.creator?.name), description:'', tagline:String(x.tagline||''), cover:asset(x.thumb_url)||'',
            entryCount:null, tokenEstimate:Number(x.token_budget)||null, wordCount:null, tags:labels(x.top_tags),
            nsfw:!!x.nsfw, createdAt:x.first_seen_at||null, stats:{}}));
}
/** The newest original lorebook file Cardex keeps (it holds every advanced field), as the plain export like download(). */
export function lorebookFile(detail){
    const c=detail?.card;
    if(!c || c.hidden || c.unlisted || c.kind!=='lorebook') return null;
    const files=(detail.files||[]).filter(f=>f && !f.hidden && !f.censored && f.kind==='json_lorebook'
        && /^\/api\/v1\/download\/[a-f0-9]{64}\?mode=json(?:&tags=[a-f0-9]{64})?$/.test(f.downloads?.json));
    const newest=(a,b)=>(b.is_original===true)-(a.is_original===true) || String(b.first_seen_at||'').localeCompare(String(a.first_seen_at||''));
    const file=files.sort(newest)[0];
    return file?origin+file.downloads.json.replace(/&tags=[a-f0-9]{64}$/,''):null;
}
/** A downloaded lorebook file as core's shelf takes it: a V2 book (entries array) or a native world (entries object); else null. */
export function parseBook(doc){
    if(!doc || typeof doc!=='object' || Array.isArray(doc)) return null;
    const book=doc.character_book||doc.data?.character_book||doc;
    if(Array.isArray(book?.entries) && book.entries.length) return {book};
    if(doc.entries && typeof doc.entries==='object' && !Array.isArray(doc.entries) && Object.keys(doc.entries).length) return {world:doc};
    return null;
}
// RisuAI folders arrive as entries with a private-use "\uf000folder:" key and no text: nothing to read or import.
const folder=e=>!String(e?.content||'').trim() && (e?.keys||[]).some(k=>String(k).startsWith('\uf000'));
/** Cardex's normalized entries (its /lorebook pages), less RisuAI folders. */
export function readableEntries(entries){
    return Array.isArray(entries)?entries.filter(e=>e && typeof e==='object' && !folder(e)):[];
}
/** The normalized entries as a V2 book: the fallback when no original file parses. */
export function bookFromEntries(entries,meta={}){
    return {name:meta.name||'', description:meta.description||'', scan_depth:Number(meta.scan_depth)||undefined,
        token_budget:Number(meta.token_budget)||undefined, recursive_scanning:!!meta.recursive_scanning,
        entries:readableEntries(entries).map((e,i)=>({id:i, keys:Array.isArray(e.keys)?e.keys:[],
            secondary_keys:Array.isArray(e.secondary_keys)?e.secondary_keys:[], content:String(e.content||''), comment:String(e.name||''),
            enabled:e.enabled!==false, constant:!!e.constant, selective:!!e.selective, case_sensitive:!!e.case_sensitive,
            insertion_order:Number.isFinite(Number(e.insertion_order))?Number(e.insertion_order):100,
            priority:Number.isFinite(Number(e.priority))?Number(e.priority):10,
            // Cardex keeps the source's world position (0 before the character, 1 after, 2+ the other slots); core reads extensions.position first
            position:Number(e.position)===0||e.position==='before_char'?'before_char':'after_char',
            extensions:{...(Number.isInteger(Number(e.position))&&e.position!==''&&e.position!=null?{position:Number(e.position)}:{}),
                probability:Number.isFinite(Number(e.probability))?Number(e.probability):100,
                useProbability:!!e.settings_summary?.useProbability, depth:Number(e.settings_summary?.depth)||4}}))};
}
/** A character's embedded lorebook as the preview reads it: Cardex's detail holds the first 50 entries of `total`. */
export function bookInfo(data){
    const entries=readableEntries(data?.lorebook?.entries);
    return {name:String(data?.definition?.book?.name||'').trim(), total:Number(data?.lorebook?.total)||0,
        shown:Array.isArray(data?.lorebook?.entries)?data.lorebook.entries.length:0, entries};
}
export function pageName(data) {
    const name=data.top?.name;
    return [name?.value,name,data.definition?.name].find(x=>typeof x==='string' && x.trim())||'Unnamed';
}
// Cardex's words for what a copy changes, as its card page lists them ("different description · 81% same").
const FIELD_WORDS={name:'name',nickname:'nickname',description:'description',greetings:'first message',notes:'creator notes',
    prompts:'system prompt',lorebook:'lorebook',extensions:'extensions',assets:'pictures',personality:'personality',scenario:'scenario',examples:'examples'};
const fieldWord=f=>FIELD_WORDS[f]||String(f).replace(/_/g,' ');
const signed=n=>`${n>0?'+':'−'}${Math.abs(n).toLocaleString('en-US')}`;
const pct=v=>Number(v?.total)>0?Math.floor(Number(v.equal)/Number(v.total)*100):null;
/**
 * What one copy changes against this card, in Cardex's order and words: each changed text field with how much is still
 * the same, greeting and lorebook counts, then the token difference. `base` is this card's own compare block.
 */
export function copyChanges(row,base={}){
    const sim=row?.compare?.similarity||{}, mine=sim[base.slug]||Object.values(sim)[0]||{};
    const out=[];
    const mineFields=row?.compare?.fields||{}, baseFields=base.fields||{};
    // a field only one side has: Cardex says "no nickname" (this copy lacks it), never a percentage
    const oneSided=f=>mine[f]?.one_sided;
    const fields=new Set([...(row?.differs_in||[]),...Object.keys(mine).filter(f=>Number(mine[f]?.total)>0 && Number(mine[f].equal)<Number(mine[f].total)),
        // related rows carry no differs_in: the name shows only in the field fingerprints
        ...['name','nickname'].filter(f=>(mineFields[f]||baseFields[f]) && mineFields[f]!==baseFields[f] && Object.keys(baseFields).length)]);
    const greetings=Number(row?.compare?.greetings), baseGreetings=Number(base.greetings);
    for(const f of ['description','greetings','lorebook','prompts','personality','scenario','examples']){
        if(!fields.has(f))continue;
        const same=pct(mine[f]), tail=same==null?'':` · ${same}% same`;
        if(f==='greetings' && greetings && baseGreetings && greetings!==baseGreetings) out.push(`${signed(greetings-baseGreetings)} greetings${tail}`);
        else if(f==='lorebook' && row?.lorebook_entries!=null && base.book!=null && Number(row.lorebook_entries)!==Number(base.book))
            out.push(`lorebook: ${Number(row.lorebook_entries)} vs ${Number(base.book)} entries${tail}`);
        else out.push(`different ${fieldWord(f)}${tail}`);
    }
    const tokens=Number(row?.compare?.tokens)-Number(base.tokens);
    if(Number.isFinite(tokens) && tokens) out.push(`${signed(tokens)} tokens`);
    if(fields.has('name'))out.push('different name');
    for(const f of fields) if(['nickname','notes','extensions','assets'].includes(f)){
        if(oneSided(f)||(f==='nickname'&&!mineFields[f]!==!baseFields[f])){out.push(`${mineFields[f]?'adds a':'no'} ${fieldWord(f)}`);continue}
        const same=pct(mine[f]); out.push(`different ${fieldWord(f)}${same==null?'':` · ${same}% same`}`);
    }
    return out;
}
function copyRow(x,base){
    return {id:x.slug, name:String(x.name||'').trim()||'Unnamed', author:authorName(x.creator?.name), creatorKey:creatorKey(x.creator?.path),
        source:(x.origins||[]).map(o=>sources[o?.source]||o?.source).filter(Boolean).filter((s,i,a)=>a.indexOf(s)===i).join(', ')||sources[x.creator?.source]||'',
        avatar:asset(x.thumb_url), nsfw:!!x.nsfw, date:x.earliest_known||x.estimated_creation?.at||null, changes:copyChanges(x,base)};
}
/**
 * Cardex's Variants (other cards with the same or a nearly identical description) and Related cards (were a variant once,
 * changed since), each row saying what it changes compared with this card. Explicit rows drop out on SFW, like every list here.
 * (Who else posted the card is on the Origin rows: Cardex's others_list only names those listings.)
 */
export function copiesInfo(data,nsfw=false){
    const self=data?.card?.slug;
    const ok=x=>x && typeof x.slug==='string' && slug.test(x.slug) && x.slug!==self && (nsfw || x.nsfw===false);
    const me=(data?.variants||[]).find?.(x=>x?.is_this);
    const variantBase={slug:self,...(me?.compare||{}),book:me?.lorebook_entries??data?.lorebook?.total};
    const variants=(Array.isArray(data?.variants)?data.variants:[]).filter(x=>ok(x)&&!x.is_this)
        .map(x=>({...copyRow(x,variantBase), main:!!x.is_main}));
    const related=(Array.isArray(data?.related)?data.related:[]).filter(ok).map(x=>({...copyRow(x,
        {slug:self,...(x.compared_with?.compare||{}),book:x.compared_with?.lorebook_entries??data?.lorebook?.total}), first:!!x.first}));
    return {variants,related};
}
function janitorProfile(value){
    return typeof value==='string' && /^https:\/\/janitorai\.com\/profiles\/[a-z0-9_-]+\/?$/i.test(value)?value:null;
}
export function authorName(value){
    return janitorProfile(value)?'JanitorAI profile':String(value||'');
}
export function previewInfo(data) {
    const path=data.creator?.path;
    const text=data.top?.tagline;
    return {
        origins:provenance(data.origins,path), creatorKey:creatorKey(path),
        uploader:data.origins?.find?.(o=>o.source==='botbooru')?.author?.display_name||'',
        authorUrl:typeof path==='string' && /^\/u\/[\w-]+\/[^/\\?#]+$/.test(path)?origin+path:janitorProfile(data.creator?.name),
        tokenCount:Number(data.card?.token_budget)||0, bookSize:Number(data.lorebook?.total)||0,
        date:data.estimated_creation?.at||data.card?.first_seen_at,
        tags:labels(data.card?.tags||data.top?.tags), tagline:typeof text==='string'?text:text?.value||'',
        forks:Number(data.card?.fork_count)||0,
    };
}
export function requireNamespace(inventory) {
    if(!Array.isArray(inventory?.namespaces)) throw new Error('Cannot verify Sigma provider links. Check your Sigma version and connection.');
    if(!inventory.namespaces.includes('cardex')) throw new Error('Restart the Sigma server once after installing Cardex, then refresh this tab to enable linked imports.');
}
// A supplied source URL is shown, or handed to a Sigma provider's own parseUrl (which accepts only its own
// pages); it is never fetched as-is or stored as a library link.
const sites={janitorai:['janitorai.com'],chub:['chub.ai','characterhub.org'],botbooru:['botbooru.com'],
    risuai:['realm.risuai.net','risuai.net'],crushon:['crushon.ai'],char_tavern:['character-tavern.com'],
    pygmalion:['pygmalion.chat'],wyvern:['wyvern.chat','app.wyvern.chat'],pephop:['pephop.ai'],caveduck:['caveduck.io'],
    venusai:['venuschat.ai'],backyard:['backyard.ai'],catbox:['files.catbox.moe'],booru:['booru.plus']};
function checkedUrl(raw,site){
    try {
        const u=new URL(raw);
        if(u.protocol!=='https:'||u.username||u.password||u.port||!Object.hasOwn(sites,site)||!sites[site].includes(u.hostname.replace(/^www\./,''))) return null;
        if(/^\/(?:profiles?|users?)(?:\/|$)/i.test(u.pathname)||u.pathname==='/') return null;
        return u.href;
    } catch {return null}
}
export function provenance(origins=[],creatorPath=''){
    const rows=[];
    const main=creatorKey(creatorPath);
    // Cardex's other listings of the same card name who posted them (its byline's "RisuAI · 5" list): kept when it isn't the creator
    const poster=o=>{
        const key=creatorKey(o?.author?.path), name=String(o?.author?.display_name||o?.author?.handle||'').trim();
        if(!key || !name || key===main)return {};
        // "Anonymous" is the site's name for no account: say it, but don't open everyone's anonymous cards as one person's
        return {by:{name,key:/^anonymous$/i.test(name)?null:key}};
    };
    const put=(label,url,mirror=false,extra={})=>{
        if(!label || rows.some(x=>url ? x.url===url : x.label===label))return;
        rows.push({label,url,mirror,...extra});
    };
    if(!Array.isArray(origins))return rows;
    for(const o of origins){
        if(o?.source && o.source!=='botbooru')put(o.source_label||o.source,o.removal?null:checkedUrl(o.source_url,o.source),false,poster(o));
    }
    for(const o of origins.filter(x=>x?.source==='botbooru')){
        const declared=o.source_specific?.origin;
        const name=typeof declared==='string'?declared.trim():'';
        const key=name.toLowerCase().replace(/[^a-z0-9]/g,'');
        const site=({janitor:'janitorai',chubai:'chub',charactertavern:'char_tavern',risu:'risuai'})[key]||key;
        const urls=Array.isArray(o.sourced_from_urls)?o.sourced_from_urls:[];
        if(name && site!=='botbooru' && !origins.some(x=>x?.source===site)){
            const url=urls.map(raw=>checkedUrl(raw,site)).find(Boolean)||null;
            put(name,o.removal?null:url);
        }
        put('Botbooru',o.removal?null:checkedUrl(o.source_url,'botbooru'),rows.some(x=>!x.mirror && x.label!=='Botbooru'));
    }
    return rows;
}
export function catalog(data){
    if(!Array.isArray(data?.tags))throw new Error('Cardex tag directory unavailable.');
    const unique=new Map();
    for(const t of data.tags){
        if(typeof t?.slug!=='string'||!t.slug||typeof t.label!=='string'||unique.has(t.slug))continue;
        unique.set(t.slug,{slug:t.slug,label:t.label,count:Number.isFinite(t.card_count)?t.card_count:null});
    }
    return [...unique.values()];
}
export function contentSetting(settings,value){
    if(typeof value==='boolean')settings.set('nsfw',value);
    return settings.get('nsfw')===true;
}// Picture search (cardex.zip "By image"): the same row shape, closest match first.
export const IMAGE_TYPES=['image/png','image/jpeg','image/gif','image/webp'];
export const IMAGE_MAX=20*1024*1024;
export function checkImage(file){
    if(!file||!IMAGE_TYPES.includes(file.type))throw new Error('Pick a PNG, JPEG, GIF or WebP picture.');
    if(file.size>IMAGE_MAX)throw new Error('That picture is over Cardex’s 20 MB limit.');
    return file;
}
export function imageRows(data,nsfw){
    if(!Array.isArray(data?.results))throw new Error('Cardex did not return picture matches.');
    return rows(data.results.map(x=>x?.tile),nsfw);
}
// A picture dragged from a page (a card's cover) arrives as a link, not a file.
export function droppedPictureUrl(uriList,html,base){
    const link=String(uriList||'').split(/\r?\n/).find(line=>line&&!line.startsWith('#'))
        ||String(html||'').match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g,'&');
    if(!link||link.startsWith('data:')&&!link.startsWith('data:image/'))return null;
    try{const url=new URL(link,base);return /^(https?|data):$/.test(url.protocol)?url.href:null}catch{return null}
}
export function pictureType(contentType,url){
    const type=String(contentType||'').split(';')[0].trim().toLowerCase();
    if(IMAGE_TYPES.includes(type))return type;
    const ext=String(url).split(/[?#]/)[0].match(/\.(png|jpe?g|gif|webp)$/i)?.[1]?.toLowerCase();
    return ext?(ext==='jpg'?'image/jpeg':`image/${ext}`):type||'application/octet-stream';
}
// Roon's download priority: the live originals Cardex knows, main one first; removed listings never.
export function liveOrigins(data){
    const list=Array.isArray(data?.origins)?data.origins:[];
    const main=data?.main_origin?.path;
    const out=[];
    for(const o of [...list].sort((a,b)=>Number(b?.path===main)-Number(a?.path===main))){
        if(!o||o.removal||o.serves_card===false)continue;
        const url=checkedUrl(o.source_url,o.source);
        if(url&&!out.some(x=>x.url===url))out.push({source:o.source,label:o.source_label||o.source,url});
    }
    return out;
}
// The picture a result shows, for "Find on Cardex": the one drawn on the card or preview first (what the
// reader pressed beside), else a row field the sites use for it. Only web or same-page links.
const pictureKeys=['avatarUrl','avatar_url','avatar','imageUrl','image_url','image','thumbnailUrl','thumbnail','thumb_url','cover','coverUrl','picture','portrait'];
export function resultPicture(shown,hit,base){
    const ok=raw=>{
        if(typeof raw!=='string'||!raw||raw.startsWith('data:')||/\/img\/no-portrait\.png$/.test(raw))return null;
        try{const url=new URL(raw,base);return /^https?:$/.test(url.protocol)?url.href:null}catch{return null}
    };
    for(const raw of shown||[]){const url=ok(raw);if(url)return url}
    for(const key of pictureKeys){const url=ok(hit?.[key]);if(url)return url}
    return null;
}
// Relinking: where Cardex files a library card's current link. A Cardex link is its card; a site's page
// is one of Cardex's origins (/api/v1/origins/<source>/<id>), JannyAI's mirror under JanitorAI's id.
export function cardexLookup(raw){
    let u;try{u=new URL(raw)}catch{return null}
    if(u.protocol!=='https:')return null;
    const host=u.hostname.replace(/^www\./,''),p=u.pathname;
    let m;
    if(host==='cardex.zip'&&(m=p.match(/^\/c\/([\w-]{1,240})\/?$/)))return {card:m[1]};
    const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
    const rules=[
        [['janitorai.com','jannyai.com'],new RegExp(`^/characters?/(${uuid})`,'i'),x=>`janitorai/${x[1].toLowerCase()}`],
        [['chub.ai','characterhub.org'],/^\/(?:characters\/)?([^/]+)\/([^/]+)\/?$/,x=>`chub/${x[1]}/${x[2]}`],
        [['botbooru.com'],/^\/(?:character|posts?)\/(\d+)/,x=>`botbooru/character/${x[1]}`],
        [['character-tavern.com'],/^\/character\/([^/]+)\/([^/]+)/,x=>`char_tavern/${x[1]}/${x[2]}`],
        [['pygmalion.chat'],new RegExp(`^/characters?/(${uuid})`,'i'),x=>`pygmalion/${x[1]}`],
        [['wyvern.chat','app.wyvern.chat'],/^\/characters?\/([\w-]+)/,x=>`wyvern/${x[1]}`],
        [['realm.risuai.net'],new RegExp(`^/character/(${uuid})`,'i'),x=>`risuai/${x[1]}`],
    ];
    for(const [hosts,re,make] of rules)if(hosts.includes(host)&&(m=p.match(re)))return {origin:make(m)};
    return null;
}
// Roon's priority: the first live original one of the reader's own sites still serves. {target} when there is one,
// with the sites that say it's gone and the ones that couldn't be asked; null when the reader left meanwhile.
export async function findOriginal(live,originalFor,{signal,onCheck}={}){
    const gone=[],unsure=[];
    for(const origin of live||[]){
        const target=originalFor(origin);
        if(!target)continue;
        const name=target.provider.name;
        onCheck?.(name);
        let card;
        try{card=await target.provider.fetchRemoteCard({id:target.id,fullPath:target.id})}
        catch(error){if(signal?.aborted)return null;unsure.push(`${name}: ${error?.message||error}`);continue}
        if(signal?.aborted)return null;
        if(card)return {target,gone,unsure};
        gone.push(name);
    }
    return {target:null,gone,unsure};
}
// The site's own record of a copy: {metadata}, or {gone} when it says so, or {error} when it can't be asked.
export async function askSite({provider,id},knowsGone=true){
    let error;
    const metadata=await Promise.resolve().then(()=>provider.fetchMetadata(id)).catch(e=>{error=e;return null});
    if(metadata)return {metadata};
    // Several sites answer null for a failure too, so only fetchRemoteCard's null counts as gone, and only from a site that has its own.
    if(!knowsGone)return {error:error||new Error('no answer')};
    try{return await provider.fetchRemoteCard({id,fullPath:id})===null?{gone:true}:{error:error||new Error('no answer')}}
    catch(e){return {error:e}}
}

// The fields Sigma's own Link window writes: the new site's link, which replaces the old one, and the old fallback names cleared.
export function linkFields(provider,id,metadata){
    const draft={data:{extensions:{}}};
    provider.setLinkInfo(draft,{id:metadata.id??id,fullPath:id,pageName:provider.getListingName?.(metadata)||null});
    if(!provider.getLinkInfo(draft))throw new Error(`${provider.name} did not accept this copy`);
    return {[`extensions.${provider.extNamespace}`]:draft.data.extensions[provider.extNamespace],'extensions.cl':null};
}

// What puts the link back as it was: the old link whole, or the new one removed when there was none.
export function undoFields(ext,oldNs,newNs){
    const old=oldNs&&ext?.[oldNs];
    return {...(old?{[`extensions.${oldNs}`]:structuredClone(old)}:{[`extensions.${newNs}`]:null}),
        'extensions.cl':ext?.cl?structuredClone(ext.cl):null};
}
