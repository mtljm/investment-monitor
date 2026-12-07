import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeDashboardHistories,encodeDashboardHistories} from '../scripts/dashboard-history.mjs';

test('Dashboard HTML histories round trip across markets while preserving null and absent fields',()=>{
 const row={symbol:'TEST',history:[{time:1,close:123.456789,low:null},{time:2,close:120,volume:0}]};
 const data={
  rows:[row,{symbol:'EMPTY',history:[]}],
  asia:{rows:[row]},etf_watch:{rows:[row]},three_low:{rows:[row]},
  research_revision:'test',
 };
 const encoded=encodeDashboardHistories(data);
 assert.deepEqual(encoded.rows[0].history.close,[123.456789,120]);
 assert.deepEqual(encoded.rows[0].history.low,[null,'']);
 assert.deepEqual(encoded.rows[0].history.volume,['',0]);
 assert.deepEqual(decodeDashboardHistories(JSON.parse(JSON.stringify(encoded))),data);
 assert.equal(decodeDashboardHistories(data),data);
 assert.throws(()=>decodeDashboardHistories({...encoded,chart_history_encoding:2}),/일봉 저장 형식/);
 encoded.rows[0].history.time.pop();
 assert.throws(()=>decodeDashboardHistories(encoded),/일봉 저장 열 길이/);
});
