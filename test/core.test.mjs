import test from 'node:test';
import assert from 'node:assert/strict';
const core = await import('../client/core.js').catch(e=>{if(e.code!=='ERR_MODULE_NOT_FOUND') throw e; return {}});
test('search encodes literal input, source, page and safe defaults',()=>{
 assert.equal(typeof core.searchUrl,'function');
 const url=new URL(core.searchUrl({q:'A & B',sources:new Map([['risuai','include']]),page:2}));
 assert.equal(url.origin,'https://cardex.zip');
 assert.deepEqual(Object.fromEntries(url.searchParams),{kind:'character',page:'2',source:'risuai',q:'A & B',nsfw:'exclude'});
 assert.throws(()=>core.searchUrl({sources:new Map([['fake','include']])}));
});
test('restrict card and asset URLs; hide explicit and non-character hits by default',()=>{
 assert.equal(core.parse('https://cardex.zip/c/clockwork-memory-6f8253a1'),'clockwork-memory-6f8253a1');
 assert.equal(core.parse('https://cardex.zip.example/c/card-12345678'),null);
 assert.equal(core.asset('//example.org/t/a.webp'),null);
 const row={slug:'card-12345678',name:'Example',kind:'character',nsfw:false};
 assert.deepEqual(core.rows([row,{...row,nsfw:true},{...row,kind:'lorebook'}],false).map(x=>x.id),[row.slug]);
 assert.equal(core.download({card:{hidden:true},files:[]}),null);
 assert.equal(core.download({card:{all_origins_removed:true},files:[{downloads:{json:'/api/v1/download/'+ 'a'.repeat(64)+'?mode=json'}}]}),null);
});
test('Sigma page names must be scalar, not Cardex attribution objects',()=>{
 assert.equal(core.pageName({top:{name:{value:'『Clockwork Memory』',from:null}}}),'『Clockwork Memory』');
 assert.equal(core.pageName({top:{name:'Title'}}),'Title');
 assert.equal(core.pageName({top:{name:{}},definition:{name:'Fallback'}}),'Fallback');
});
test('use Cardex tag labels, including non-featured tags for exclusions',()=>{
 const [hit]=core.rows([{kind:'character',nsfw:false,slug:'example-12345678',top_tags:[{slug:'template',label:'Template'}],search_tags:[{label:'Template'},{label:'scene'}]}],false);
 assert.deepEqual(hit.tags,['Template']);
 assert.deepEqual(hit.searchTags,['Template','scene']);
});
test('send multi-tag filters by slug and exclude forks',()=>{
 const p=new URL(core.searchUrl({tags:new Map([['steampunk','include'],['game-characters','include'],['female','exclude']]),hideForks:true})).searchParams;
 assert.equal(p.get('tags'),'steampunk,game-characters');
 assert.equal(p.get('not_tags'),'female');assert.equal(p.get('exclude_forks'),'1');
});
test('normalize dates, tag identities and preview metadata, not fabricated Chub ratings',()=>{
 const tag={slug:'game-characters',label:'game characters'};
 const [row]=core.rows([{slug:'card-12345678',kind:'character',nsfw:false,first_seen_at:'2025-04-14',search_tags:[tag]}],false);
 assert.equal(row.archived,'2025-04-14');assert.deepEqual(row.tagOptions,[tag]);
 const j=core.previewInfo({top:{tags:[tag],tagline:{value:'A test'}},card:{token_budget:320},creator:{path:'/u/risuai/example'},lorebook:{total:18},estimated_creation:{at:'2025-04-14'}});
 assert.deepEqual(j.tags,['game characters']);assert.equal(j.tokenCount,320);assert.equal(j.tagline,'A test');assert.equal(j.bookSize,18);
 assert.equal(j.authorUrl,'https://cardex.zip/u/risuai/example');assert.equal(core.previewInfo({creator:{path:'//evil.test'}}).authorUrl,null);
});
test('fresh ZIP install must not silently save without a provider link',()=>{
 assert.throws(()=>core.requireNamespace({namespaces:['chub']}),/Restart/);
 assert.doesNotThrow(()=>core.requireNamespace({namespaces:['chub','cardex']}));
});
test('Botbooru is a mirror, not automatically the original; do not invent links',()=>{
 const url='https://chub.ai/characters/example/slug';
 const bb={source:'botbooru',source_label:'Botbooru',source_specific:{origin:'Chub'},sourced_from_urls:[url],source_url:'https://botbooru.com/character/77720'};
 const original={source:'chub',source_label:'Chub',source_url:url};
 assert.deepEqual(core.provenance([bb,original,original]),[{label:'Chub',url,mirror:false},{label:'Botbooru',url:bb.source_url,mirror:true}]);
 const plain={...bb,source_specific:{origin:'Janitor'},sourced_from_urls:[]};
 assert.deepEqual(core.provenance([plain])[0],{label:'Janitor',url:null,mirror:false});
 assert.equal(core.provenance([{...plain,sourced_from_urls:['javascript:bad','https://janitorai.com.evil.test/characters/xxx']}])[0].url,null);
 assert.equal(core.provenance([{...original,removal:{}}])[0].url,null);
});
test('preview uses host skeletons and provider names stay off grid footers',async()=>{
 const {readFile}=await import('node:fs/promises');
 const src=await readFile(new URL('../client/view.js',import.meta.url),'utf8');
 const preview=await readFile(new URL('../client/preview.js',import.meta.url),'utf8');
 assert.equal(src.includes('Reading character…'),false);
 assert.equal(src.includes('cdx-source'),false);
 assert.ok(preview.includes('skeletonLines('));
});
test('do not confuse a Janitor creator profile with the original card or display a UUID as a name',()=>{
 const name='https://janitorai.com/profiles/01daa0f4-9de1-4f80-91bd-c259a7052569';
 assert.equal(core.authorName(name),'JanitorAI profile');
 assert.equal(core.previewInfo({creator:{name}}).authorUrl,name);
 assert.equal(core.previewInfo({creator:{name:'https://untrusted.test/profiles/name'}}).authorUrl,null);
});
test('catalog uses canonical tags and counts, not duplicate alias rows',()=>{
 const tags=[{slug:'steampunk',label:'Steampunk',card_count:508},{slug:'steampunk',label:'Steampunk',via_alias:true}];
 assert.deepEqual(core.catalog({tags}),[{slug:'steampunk',label:'Steampunk',count:508}]);
 assert.throws(()=>core.catalog({}));
});
test('advanced filters preserve a selected source and reject reversed ranges',()=>{
 const advanced={min_tokens:500,max_tokens:4000,added_after:'2026-01-01',added_before:'2026-02-01'};
 const params=new URL(core.searchUrl({advanced,sources:new Map([['chub','include']]),nsfw:true})).searchParams;
 assert.equal(params.get('min_tokens'),'500');assert.equal(params.get('added_before'),'2026-02-01');assert.equal(params.get('source'),'chub');assert.equal(params.has('nsfw'),false);
 assert.throws(()=>core.searchUrl({advanced:{min_tokens:800,max_tokens:200}}));
});
test('0.15: every Cardex sort, lorebook kind, created dates and archive filters; NSFW stays two-state',()=>{
 const q=o=>new URL(core.searchUrl(o)).searchParams;
 assert.deepEqual(core.SORTS.map(([v])=>v),['','popular','newest','oldest','created_desc','created_asc','name','name_desc','tokens_desc','tokens_asc']);
 for(const [v] of core.SORTS.slice(1))assert.equal(q({sort:v}).get('sort'),v);
 assert.equal(q({sort:''}).has('sort'),false);assert.equal(q({sort:'bogus'}).has('sort'),false);
 assert.equal(q({}).get('kind'),'character');assert.equal(q({withLorebook:true}).get('kind'),'character_lorebook');
 assert.equal(q({nsfw:true}).has('nsfw'),false,'NSFW on shows both');
 assert.equal(q({nsfw:true,onlyNsfw:true}).has('nsfw'),false,'no Only NSFW');
 assert.equal(q({nsfw:false}).get('nsfw'),'exclude');
 const p=q({deleted:{all:true,any:true},advanced:{created_after:'2024-01-01',created_before:'2024-06-30'}});
 assert.equal(p.get('deleted_from_source'),'1');assert.equal(p.get('deleted_from_any_source'),'1');
 assert.equal(p.get('created_after'),'2024-01-01');assert.equal(p.get('created_before'),'2024-06-30');
 assert.equal(q({deleted:{}}).has('deleted_from_source'),false);
 assert.throws(()=>core.searchUrl({advanced:{created_after:'2025-02-01',created_before:'2025-01-01'}}),/date range/);
 assert.throws(()=>core.searchUrl({advanced:{added_after:'2025-02-01',added_before:'2025-01-01'}}),/date range/);
 assert.ok(core.rangesOk({created_after:'2025-01-01'}));assert.ok(core.rangesOk({added_after:'2025-01-01',added_before:'2025-01-01'}));
});
test('0.16: Semantic needs words, drops sort and Search in; Search in scopes Text only',()=>{
 const q=o=>new URL(core.searchUrl(o)).searchParams;
 const sem={mode:'semantic'};
 let p=q({q:'a lighthouse keeper who hates visitors',advanced:sem,sort:'name',fields:['name']});
 assert.equal(p.get('mode'),'semantic');assert.equal(p.has('sort'),false);assert.equal(p.has('fields'),false);
 p=q({q:'',advanced:sem,sort:'name'});
 assert.equal(p.has('mode'),false,'no words, no semantic');assert.equal(p.has('sort'),false,'greyed sort is never sent');
 p=q({q:'knight',advanced:sem,author:'chub/A',tags:new Map([['fantasy','include']]),deleted:{all:true}});
 assert.equal(p.get('mode'),'semantic');assert.equal(p.get('author'),'chub/A');assert.equal(p.get('tags'),'fantasy');assert.equal(p.get('deleted_from_source'),'1');
 assert.equal(p.has('advanced'),false);assert.equal([...p.keys()].includes('mode'),true);
 p=q({q:'lighthouse',fields:['lorebook','name','bogus']});
 assert.equal(p.get('fields'),'name,lorebook','Cardex order, unknown dropped');assert.equal(p.has('mode'),false);
 assert.equal(q({fields:['name']}).has('fields'),false,'no words, no scope');
 assert.equal(q({q:'x',fields:[]}).has('fields'),false);
 assert.deepEqual(core.SEARCH_FIELDS.map(([k])=>k),['name','description','character','lorebook']);
 assert.equal(core.isSemantic(sem,'  '),false);assert.equal(core.isSemantic({},'x'),false);
});
test('the provider declares safe per-account defaults and restores the saved switch',async()=>{
 const {readFile}=await import('node:fs/promises');
 const manifest=JSON.parse(await readFile(new URL('../manifest.json',import.meta.url),'utf8'));
 assert.equal(manifest.settings?.nsfw,false);
 const values=new Map();const settings={get:k=>values.get(k),set:(k,v)=>values.set(k,v)};
 assert.equal(core.contentSetting(settings),false);
 core.contentSetting(settings,true);assert.equal(core.contentSetting(settings),true);
 core.contentSetting(settings,false);assert.equal(core.contentSetting(settings),false);
});test('sources behave like Cardex: one list, include wins, Chub flags only for Chub alone',()=>{
 const p=x=>core.sourceParams(new Map(x.sources),x.chub);
 assert.deepEqual(p({sources:[['chub','include'],['botbooru','include']]}),{source:'chub,botbooru'});
 assert.deepEqual(p({sources:[['chub','exclude'],['botbooru','exclude']]}),{not_source:'chub,botbooru'});
 assert.deepEqual(p({sources:[['chub','include'],['botbooru','exclude']]}),{source:'chub'});
 assert.deepEqual(p({sources:[['chub','include']],chub:{verified:true}}),{source:'chub',chub_verified:'true'});
 assert.deepEqual(p({sources:[['chub','include']],chub:{recommended:true}}),{source:'chub',chub_recommended:'true',chub_verified:'true'});
 assert.deepEqual(p({sources:[['chub','include'],['wyvern','include']],chub:{verified:true}}),{source:'chub,wyvern'});
 assert.deepEqual(p({sources:[['chub','exclude']],chub:{verified:true}}),{not_source:'chub'});
 assert.deepEqual(p({sources:[]}),{});
});
test('picture search: same row shape, closest first, SFW by default, file limits',()=>{
 const tile=(slug,nsfw)=>({tile:{slug,kind:'character',nsfw,name:slug},distance:0,variant:false});
 const data={results:[tile('first-aaaaaaaa',false),tile('second-bbbbbbbb',true),tile('third-cccccccc',false)]};
 assert.deepEqual(core.imageRows(data,false).map(x=>x.id),['first-aaaaaaaa','third-cccccccc']);
 assert.deepEqual(core.imageRows(data,true).map(x=>x.id),['first-aaaaaaaa','second-bbbbbbbb','third-cccccccc']);
 assert.throws(()=>core.imageRows({}));
 assert.throws(()=>core.checkImage({type:'image/svg+xml',size:10}),/PNG/);
 assert.throws(()=>core.checkImage({type:'image/png',size:21*1024*1024}),/20 MB/);
 assert.doesNotThrow(()=>core.checkImage({type:'image/webp',size:15000}));
});
test('dragged cover: link from uri-list or <img>, picture type from header or name',()=>{
 const base='http://127.0.0.1:7788/library.html';
 assert.equal(core.droppedPictureUrl('https://cardex.zip/t/ab.512.webp?v=1','',base),'https://cardex.zip/t/ab.512.webp?v=1');
 assert.equal(core.droppedPictureUrl('#comment\r\nhttps://x.test/a.png','',base),'https://x.test/a.png');
 assert.equal(core.droppedPictureUrl('','<meta><img alt="" src="/api/proxy?url=a&amp;b=1">',base),'http://127.0.0.1:7788/api/proxy?url=a&b=1');
 assert.equal(core.droppedPictureUrl('javascript:alert(1)','',base),null);
 assert.equal(core.droppedPictureUrl('','',base),null);
 assert.equal(core.pictureType('image/webp; q=1','x'),'image/webp');
 assert.equal(core.pictureType('','https://x.test/a.JPG?x'),'image/jpeg');
 assert.equal(core.pictureType('text/html','https://x.test/a'),'text/html');
});
test('download priority: live originals main-first, removed and foreign hosts dropped; removed cards keep the archive',()=>{
 const o=(source,url,removal=null,path='/'+source)=>({source,source_label:source,source_url:url,removal,path});
 const data={main_origin:{path:'/chub'},origins:[
   o('janitorai','https://janitorai.com/characters/437af88b-f84d-4a2b-8850-52828be6db7f'),
   o('chub','https://chub.ai/characters/a/b'),
   o('wyvern','https://wyvern.chat/characters/x',{removed_confirmed_at:'2026-12-21'}),
   o('pygmalion','https://evil.test/characters/x'),
   o('botbooru','https://botbooru.com/character/1')]};
 assert.deepEqual(core.liveOrigins(data).map(x=>x.source),['chub','janitorai','botbooru']);
 assert.deepEqual(core.liveOrigins({}),[]);
 const file={hidden:false,censored:false,downloads:{json:'/api/v1/download/'+'a'.repeat(64)+'?mode=json'}};
 assert.ok(core.download({card:{kind:'character',all_origins_removed:true},files:[file]}));
 assert.equal(core.download({card:{kind:'character',hidden:true},files:[file]}),null);
});
test('find on cardex: the shown picture first, then a row field; placeholders and odd links skipped',()=>{
 const base='http://127.0.0.1:7788/library.html';
 assert.equal(core.resultPicture(['data:image/gif;base64,x','/img/no-portrait.png','https://a.test/p.webp'],{avatarUrl:'https://b.test/x.png'},base),'https://a.test/p.webp');
 assert.equal(core.resultPicture([undefined,''],{avatar_url:'https://b.test/x.png'},base),'https://b.test/x.png');
 assert.equal(core.resultPicture(['/api/proxy/x'],{},base),'http://127.0.0.1:7788/api/proxy/x');
 assert.equal(core.resultPicture(['javascript:alert(1)'],{image:'file:///c'},base),null);
});
test('relink lookup: a card link to the Cardex origin path',()=>{
 const id='437af88b-f84d-4a2b-8850-52828be6db7f';
 assert.deepEqual(core.cardexLookup('https://cardex.zip/c/penny-02ea30e8'),{card:'penny-02ea30e8'});
 assert.deepEqual(core.cardexLookup(`https://janitorai.com/characters/${id}_anna`),{origin:`janitorai/${id}`});
 assert.deepEqual(core.cardexLookup(`https://jannyai.com/characters/${id}_character-anna`),{origin:`janitorai/${id}`});
 assert.deepEqual(core.cardexLookup('https://chub.ai/characters/Anonymous/pokemon-trainer-penny-d9a999c68d6f'),{origin:'chub/Anonymous/pokemon-trainer-penny-d9a999c68d6f'});
 assert.deepEqual(core.cardexLookup('https://botbooru.com/character/105954'),{origin:'botbooru/character/105954'});
 assert.deepEqual(core.cardexLookup('https://character-tavern.com/character/sillylillie2026/serial_designation_v'),{origin:'char_tavern/sillylillie2026/serial_designation_v'});
 assert.deepEqual(core.cardexLookup('https://app.wyvern.chat/characters/_U2Va2VmaULa734r6kYPqJ'),{origin:'wyvern/_U2Va2VmaULa734r6kYPqJ'});
 assert.equal(core.cardexLookup('http://chub.ai/characters/a/b'),null);
 assert.equal(core.cardexLookup('https://evil.test/characters/a/b'),null);
 assert.deepEqual(core.liveOrigins({origins:[{source:'wyvern',source_url:'https://app.wyvern.chat/characters/x',removal:null}]}).map(x=>x.url),['https://app.wyvern.chat/characters/x']);
});

test('a creator is Cardex\'s source/handle; their page ignores Sources and keeps the other filters',()=>{
 assert.equal(core.creatorKey('/u/chub/Leech_Of_Society'),'chub/Leech_Of_Society');
 assert.equal(core.creatorKey('https://cardex.zip/u/chub/A%20B/'),'chub/A B');
 assert.equal(core.creatorKey('chub/Leech_Of_Society'),'chub/Leech_Of_Society');
 for(const bad of ['Leech_Of_Society','',null,'//evil.test','/u/chub/%E0%A4%A','https://evil.test/u/chub/a','/u/chub/a/b','/c/x'])assert.equal(core.creatorKey(bad),null,String(bad));
 const p=new URL(core.searchUrl({author:'chub/A&B',sources:new Map([['botbooru','include']]),tags:new Map([['oc','include']]),page:2})).searchParams;
 assert.equal(p.get('author'),'chub/A&B');assert.equal(p.has('source'),false);assert.equal(p.get('tags'),'oc');assert.equal(p.get('nsfw'),'exclude');assert.equal(p.get('page'),'2');
 assert.throws(()=>core.searchUrl({author:'nobody'}));
 const [row]=core.rows([{slug:'card-12345678',kind:'character',nsfw:false,creator:{name:'X',path:'/u/chub/X'}}],false);
 assert.equal(row.creatorKey,'chub/X');
});

test('link this: only a real answer links, a failure is never gone, and undo restores the old link whole',async()=>{
 const site=o=>({provider:{fetchMetadata:async()=>null,fetchRemoteCard:async()=>null,...o},id:'a/b'});
 assert.deepEqual(await core.askSite(site({fetchMetadata:async()=>({id:7})})),{metadata:{id:7}});
 assert.deepEqual(await core.askSite(site({})),{gone:true});
 assert.equal((await core.askSite(site({}),false)).error.message,'no answer');
 assert.equal((await core.askSite(site({fetchRemoteCard:async()=>{throw new Error('403')}}))).error.message,'403');
 assert.ok((await core.askSite(site({fetchRemoteCard:async()=>({})}))).error);
 const chub={name:'ChubAI',extNamespace:'chub',getListingName:m=>m.name,
  setLinkInfo(c,l){c.data.extensions.chub={id:l.id,full_path:l.fullPath,pageName:l.pageName}},getLinkInfo:c=>c.data.extensions.chub?.id?{}:null};
 assert.deepEqual(core.linkFields(chub,'a/b',{id:7,name:'B'}),{'extensions.chub':{id:7,full_path:'a/b',pageName:'B'},'extensions.cl':null});
 assert.throws(()=>core.linkFields({...chub,getLinkInfo:()=>null},'a/b',{id:7}),/did not accept/);
 const ext={botbooru:{id:5,slug:'x'},cl:{tagline:'t'}};
 assert.deepEqual(core.undoFields(ext,'botbooru','chub'),{'extensions.botbooru':{id:5,slug:'x'},'extensions.cl':{tagline:'t'}});
 assert.deepEqual(core.undoFields({},null,'chub'),{'extensions.chub':null,'extensions.cl':null});
});
test('import looks for a live original first, in order, and says who is gone or silent',async()=>{
 const site=(name,answer)=>({provider:{name,fetchRemoteCard:async()=>{if(answer instanceof Error)throw answer;return answer}},id:name});
 const sites={a:site('A',null),b:site('B',new Error('sign in')),c:site('C',{}),d:site('D',{})};
 const live=['a','x','b','c','d'],asked=[];
 const found=await core.findOriginal(live,o=>sites[o]||null,{onCheck:n=>asked.push(n)});
 assert.equal(found.target,sites.c);assert.deepEqual(found.gone,['A']);assert.deepEqual(found.unsure,['B: sign in']);
 assert.deepEqual(asked,['A','B','C'],'stops at the first one up');
 assert.equal((await core.findOriginal(['a'],o=>sites[o])).target,null);
 assert.equal((await core.findOriginal(undefined,()=>null)).target,null);
 assert.equal(await core.findOriginal(['c'],o=>sites[o],{signal:{aborted:true}}),null);
});
test('0.17 lorebooks tab: search, rows, the newest original file, book shapes',()=>{
 const p=new URL(core.lorebookSearchUrl({q:' vampire ',sort:'popular',page:2})).searchParams;
 assert.deepEqual(Object.fromEntries(p),{kind:'lorebook',page:'2',limit:'48',q:'vampire',sort:'popular',nsfw:'exclude'});
 assert.equal(new URL(core.lorebookSearchUrl({sort:'',nsfw:true})).searchParams.get('sort'),null,'Relevance is Cardex\'s default: no sort sent');
 assert.equal(core.LOREBOOK_SORTS[0][0],'','Relevance first, like the character view');
 const row={slug:'danmachi-lorebook-172f4c9c',kind:'lorebook',nsfw:false,name:'Danmachi lorebook',creator:{name:'Pika_AI'},
  thumb_url:'/t/'+'a'.repeat(64)+'.512.webp?v=1',token_budget:333,top_tags:[{label:'fantasy'}],tagline:'A DanMachi book',first_seen_at:'2026-10-25'};
 const hits=core.lorebookRows([row,{...row,slug:'b-1',nsfw:true},{...row,slug:'c-1',kind:'character'},{...row,slug:'d-1',name:null},{...row,slug:'e-1',name:'Exported'}],false);
 assert.deepEqual(hits.map(h=>h.key),['danmachi-lorebook-172f4c9c','d-1','e-1']);
 assert.equal(hits[0].url,'https://cardex.zip/c/danmachi-lorebook-172f4c9c');assert.equal(hits[0].creator,'Pika_AI');
 assert.equal(hits[0].tokenEstimate,333);assert.equal(hits[0].entryCount,null);assert.deepEqual(hits[0].tags,['fantasy']);
 assert.equal(hits[1].name,'');assert.equal(hits[2].name,'','"Exported" is Chub\'s placeholder, not a name');
 const dl=(sha,orig,at,extra={})=>({kind:'json_lorebook',is_original:orig,first_seen_at:at,downloads:{json:`/api/v1/download/${sha.repeat(64)}?mode=json&tags=${'f'.repeat(64)}`},...extra});
 const card={kind:'lorebook'};
 assert.equal(core.lorebookFile({card,files:[dl('a',true,'2026-10-19'),dl('b',false,'2026-10-30'),dl('c',true,'2026-10-25'),dl('d',true,'2026-11-01',{hidden:true})]}),
  `https://cardex.zip/api/v1/download/${'c'.repeat(64)}?mode=json`);
 assert.equal(core.lorebookFile({card:{kind:'character'},files:[dl('a',true,'x')]}),null);
 assert.equal(core.lorebookFile({card:{kind:'lorebook',hidden:true},files:[dl('a',true,'x')]}),null);
 assert.deepEqual(Object.keys(core.parseBook({entries:[{keys:['a'],content:'x'}]})),['book']);
 assert.deepEqual(Object.keys(core.parseBook({data:{character_book:{entries:[{content:'x'}]}}})),['book']);
 assert.deepEqual(Object.keys(core.parseBook({entries:{0:{key:['a'],content:'x'}}})),['world']);
 assert.equal(core.parseBook({entries:[]}),null);assert.equal(core.parseBook([1]),null);
});
test('0.17 normalized entries: RisuAI folders dropped, position and probability carried',()=>{
 const entries=[{name:'Hestia',keys:['Hestia'],content:'A goddess',position:'1',probability:80,settings_summary:{depth:3,useProbability:true},insertion_order:5},
  {name:'',keys:['\uf000folder:abc'],content:''},{keys:['x'],content:'y',position:0}];
 assert.equal(core.readableEntries(entries).length,2);
 const book=core.bookFromEntries(entries,{name:'Danmachi',scan_depth:3,token_budget:2000});
 assert.equal(book.name,'Danmachi');assert.equal(book.scan_depth,3);assert.equal(book.entries.length,2);
 const [a,b]=book.entries;
 assert.deepEqual([a.comment,a.position,a.extensions.position,a.extensions.probability,a.extensions.useProbability,a.extensions.depth,a.insertion_order],
  ['Hestia','after_char',1,80,true,3,5]);
 assert.deepEqual([b.position,b.extensions.position,b.extensions.probability,b.enabled],['before_char',0,100,true]);
});
test('0.17 a character preview reads its embedded book: first page and total',()=>{
 const info=core.bookInfo({definition:{book:{name:' Lore '}},lorebook:{total:83,entries:[{keys:['a'],content:'x'},{keys:['\uf000folder:'],content:''}]}});
 assert.deepEqual([info.name,info.total,info.shown,info.entries.length],['Lore',83,2,1]);
 assert.deepEqual(core.bookInfo({}),{name:'',total:0,shown:0,entries:[]});
});
test('0.18 variants and related cards say what each copy changes, in Cardex\'s words; SFW drops explicit rows later',()=>{
 const sim=(o)=>({'this-1':o});
 const data={card:{slug:'this-1'},lorebook:{total:208},
  variants:[{slug:'this-1',is_this:true,compare:{tokens:27060,greetings:1}},
   {slug:'copy-2',name:'Copy',nsfw:true,is_main:false,earliest_known:'2025-06-28T00:54:00Z',creator:{name:'nwd',path:'/u/risuai/nwd'},
    origins:[{source:'risuai'},{source:'risuai'}],thumb_url:'/t/'+'c'.repeat(64)+'.512.webp?v=1',lorebook_entries:218,
    differs_in:['name','greetings','lorebook','prompts','notes'],
    compare:{tokens:34952,greetings:35,similarity:sim({greetings:{equal:202,total:218697},lorebook:{equal:202700,total:831202},prompts:{equal:18912,total:26133},notes:{equal:106,total:1062}})}}],
  related:[{slug:'first-3',name:'First',nsfw:false,first:true,creator:{name:'ryou',path:'/u/risuai/ryou'},lorebook_entries:32,
   compare:{tokens:3532,fields:{name:'aa',description:'d1'},similarity:sim({description:{equal:4550,total:5554},nickname:{equal:0,total:7,one_sided:true}})},
   compared_with:{compare:{tokens:25276,fields:{name:'bb',nickname:'n1',description:'d2'}},lorebook_entries:97}}]};
 const all=core.copiesInfo(data,true);
 assert.equal(all.variants.length,1,'this card itself is not a variant');
 const [v]=all.variants;
 assert.deepEqual([v.id,v.author,v.creatorKey,v.source,v.nsfw,v.main],['copy-2','nwd','risuai/nwd','RisuAI',true,false]);
 assert.deepEqual(v.changes,['+34 greetings · 0% same','lorebook: 218 vs 208 entries · 24% same','different system prompt · 72% same','+7,892 tokens','different name','different creator notes · 9% same']);
 const [r]=all.related;
 assert.equal(r.first,true);
 assert.deepEqual(r.changes,['different description · 81% same','−21,744 tokens','different name','no nickname'],'as Cardex\'s page: different name, no nickname');
 assert.equal(core.copiesInfo(data,false).variants.length,0,'NSFW copies drop out on SFW');
 assert.deepEqual(core.copiesInfo({}),{variants:[],related:[]});
});
test('0.18 origin rows name another account that listed the same card, never the creator',()=>{
 const o=(id,h)=>({source:'risuai',source_label:'RisuAI',source_url:`https://realm.risuai.net/character/${id}`,author:{handle:h,display_name:h,path:`/u/risuai/${h}`}});
 const rows=core.provenance([o('a1','ryou'),o('b2','omverma'),o('c3','Anonymous')],'/u/risuai/ryou');
 assert.equal(rows[0].by,undefined);assert.deepEqual(rows[1].by,{name:'omverma',key:'risuai/omverma'});
 assert.deepEqual(rows[2].by,{name:'Anonymous',key:null},'named, not linked: Anonymous is no one account');
});

