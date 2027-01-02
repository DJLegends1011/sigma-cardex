import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// The view needs Sigma's page to boot, so these pin the wiring; the live check exercises it.
const read=async p=>(await readFile(new URL('../'+p,import.meta.url),'utf8')).replace(/\r\n/g,'\n');
const view=await read('client/view.js');
const body=name=>view.match(new RegExp(`\\n    (?:async )?${name}\\([^\\n]*\\{\\n([\\s\\S]*?)\\n    \\}`))?.[1]||'';
test('other extensions\' card buttons sit inside the card picture box',()=>{
 assert.match(body('paint'),/browse-card-image[\s\S]*\$\{this\.resultActionsHtml\(hit\)\}<\/div>\n\s*<div class="browse-card-body">/);
});
test('another extension\'s list takes the grid: search dropped, one page, drawn by our own renderer',()=>{
 const show=body('showResults');
 assert.match(show,/controller\?\.abort\(\)/);assert.match(show,/this\.more=false/);
 assert.match(show,/this\.hits=\[\.\.\.rows\]/);assert.match(show,/rerenderGrid\(\)/);
 assert.equal(body('loadInitial').match(/signal\.aborted\|\|this\.showsList/g)?.length,3);
});
test('empty and failed searches use Sigma\'s own screens; a failed next page keeps the cards',()=>{
 assert.match(body('paintEmpty'),/browse-empty-state[\s\S]*browse-empty-title[\s\S]*browse-empty-text/);
 const load=body('loadInitial');
 assert.match(load,/if\(append\)\{\n\s*CoreAPI\.showToast[\s\S]*?return;\n\s*\}[\s\S]*renderBrowseError\(grid/);
 assert.equal(view.includes('cdxStatus'),false);
});
test('online.open with a creator lands in the app\'s creator scope',()=>{
 assert.match(body('browseCreatorFromManager'),/creatorKey\(creator\?\.id\)[\s\S]*enterCreatorScope\(/);
 assert.match(view,/get creatorScope\(\)\{/);assert.match(view,/search\(\{author:this\.creator\?\.key/);
});
test('publishes cardex.nsfw command and change event for companion extensions',async ()=>{
 const entry=await read('client/index.js');
 assert.match(entry,/ctx\.commands\.register\('nsfw'/);
 assert.match(entry,/ctx\.events\.emit\('nsfw'/);
 assert.match(body('setNsfw'),/contentSetting\(this\.settings[\s\S]*this\.onNsfwChange\?\.\(next\)/);
});
test('publishes cardex.preview: Cardex\'s own preview over any view, closed by Back and Escape through the overlay stack',async ()=>{
 const entry=await read('client/index.js');
 assert.match(entry,/ctx\.commands\.register\('preview',hit=>provider\.view\.previewFor\(hit\)/);
 assert.match(entry,/ctx\.ui\.addOverlay\(\{id:'preview',close:\(\)=>provider\.view\.closePreview\(\),visible:\(\)=>provider\.view\.previewOutside\}\)/);
 const open=body('previewFor');
 assert.match(open,/\^\[a-zA-Z0-9_-\]\{1,240\}\$/);
 assert.match(open,/this\.preview\(\{id,/);assert.match(open,/this\.previewOutside=true/);
 // a Variants swap keeps the preview outside; the reader's own close takes the mark away
 assert.match(body('preview'),/this\.closePreview\(\{swap:true\}\)/);
 assert.match(body('closePreview'),/if\(!swap && this\.previewOutside\)\{[\s\S]*getElementById\(this\.overlayId\)\?\.remove\(\)/);
});
