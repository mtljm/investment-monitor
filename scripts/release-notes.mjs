import {execFileSync} from 'node:child_process';
const categories=title=>/normaliz|data quality|timestamp|snapshot quality/i.test(title)?'데이터 품질':/MA |moving.average|trend|추세/i.test(title)?'추세 분석':/detail|dialog|responsive|layout|UI|mobile/i.test(title)?'화면 개선':/workflow|schedule|deploy|publish|수집/i.test(title)?'수집·배포':/valuation|fundamental|가치/i.test(title)?'가치 분석':'기능 개선';
export function publicReleaseNotes(input){
 const hash=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
 return {status:input?.status==='ok'?'ok':'unavailable',sha:hash(input?.sha)?input.sha:null,built_at_utc:typeof input?.built_at_utc==='string'?input.built_at_utc:null,commits:(Array.isArray(input?.commits)?input.commits:[]).slice(0,20).filter(c=>hash(c.sha)&&Number.isFinite(Date.parse(c.date))).map(c=>({sha:c.sha,date:c.date,title:String(c.title||'').slice(0,300),category:categories(String(c.title||'')),files:(Array.isArray(c.files)?c.files:[]).slice(0,80).filter(f=>typeof f==='string'&&!f.includes('..')&&f.length<200)}))};
}
export function buildReleaseNotes(options={}){
 const run=options.run||((args)=>execFileSync('git',args,{cwd:options.cwd,encoding:'utf8',maxBuffer:1000000,stdio:['ignore','pipe','ignore']}));
 const built_at_utc=(options.now||new Date()).toISOString();
 try{
  const lines=run(['log','-20','--format=%H%x09%cI%x09%s']).trim().split('\n').filter(Boolean);
  const commits=lines.map(line=>{const [sha,date,...rest]=line.split('\t');if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Git SHA 오류');const files=run(['diff-tree','--no-commit-id','--root','--name-only','-r',sha]).trim().split('\n').filter(Boolean);return {sha,date,title:rest.join('\t'),files};});
  return publicReleaseNotes({status:'ok',sha:commits[0]?.sha,built_at_utc,commits});
 }catch{return publicReleaseNotes({status:'unavailable',sha:process.env.GITHUB_SHA,built_at_utc,commits:[]});}
}
