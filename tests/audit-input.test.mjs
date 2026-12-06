import {testCases} from './helpers/test-cases.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {Readable} from 'node:stream';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {readAuditInput} from '../scripts/audit-market-data.mjs';
import {publishedSnapshotCharacterLimit} from '../scripts/reuse-pages.mjs';

testCases("감사 입력의 UTF-8 결합과 크기 제한", [
  ['Audit stdin preserves Korean UTF-8 characters split between input chunks', async()=>{
   const text='{"시장":"한국","이름":"로보티즈"}',bytes=Buffer.from(text),chunks=Array.from(bytes,byte=>Buffer.from([byte]));
   assert.equal(await readAuditInput(Readable.from(chunks)),text);
  }],
  ['Audit input accepts published snapshots above the old five-million-character limit and still rejects oversized input', async()=>{
   const input=' '.repeat(5000001);assert.equal((await readAuditInput(Readable.from([Buffer.from(input)]))).length,input.length);
   await assert.rejects(readAuditInput(Readable.from([' '.repeat(publishedSnapshotCharacterLimit+1)])),/크기 초과/);
  }],
]);

test('Audit CLI reaches the actual snapshot analysis for a payload above the old limit',()=>{
 const input=JSON.stringify({padding:' '.repeat(5000001),data:{collected_at_utc:'2026-11-30T07:00:00Z',rows:[]}});
 const result=spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/audit-market-data.mjs',import.meta.url)),'--stdin'],{input,encoding:'utf8',maxBuffer:1000000});
 assert.equal(result.error,undefined);assert.doesNotMatch(result.stderr,/크기 초과/);assert.equal(JSON.parse(result.stdout).us.rows,0);
});
