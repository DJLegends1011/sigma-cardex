import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {startSigma}=await import(pathToFileURL(resolve(process.argv[2],'tools/extension-kit/index.mjs')));
const sigma=await startSigma({extensions:[fileURLToPath(new URL('../',import.meta.url))]});
try {
 for(const active of [true,false,true]) {
  const res=await sigma.session.enable('cardex',active);
  assert.equal(res.status,200); console.log('Enabled:',active);
 }
 console.log('Test server:',sigma.base);
 if(process.argv.includes('--serve')) await new Promise(done=>{process.once('SIGINT',done);setTimeout(done,1200000).unref()});
} finally {sigma.close()}
