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
