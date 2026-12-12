"""Reference-only contract probe, not an online integration test.
Requires Python Playwright and Chromium. Run:
python qa/r10u/reference-contract-probe.py path/to/ATRIA-5-V2-Clinical-Coherence-R10U-PanelFix.html
The source is never modified; the hook is injected in memory before UI bootstrap.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse
import hashlib
import json

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("html", type=Path)
parser.add_argument("--output", type=Path, default=Path("atria_r10u_contract_results.json"))
parser.add_argument("--chromium", default="/usr/bin/chromium")
args = parser.parse_args()
raw = args.html.read_bytes()
assert hashlib.sha256(raw).hexdigest() == "372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1"
source = raw.decode("utf-8")
anchor = "let n=await Cf({document,window,content:A"
assert source.count(anchor) == 1
hook = """window.__atriaAudit=(()=>{
 const results=[],profiles={};
 const test=(name,fn)=>{try{if(!fn())throw Error('assertion false');results.push({name,pass:true})}catch(e){results.push({name,pass:false,error:String(e)})}};
 for(const c of A.cases.filter(x=>x.clinicalProfiles)){
  const seen=new Set();
  for(let i=0;i<100;i++){
   const uid='audit:'+c.id+':'+i,r=atriaR10.resolve(c,uid);seen.add(r.profile.id);
   test(c.id+' deterministic '+i,()=>JSON.stringify(r)===JSON.stringify(atriaR10.resolve(c,uid)));
   test(c.id+' checkpoint '+i,()=>atriaR10.bind(A,{caseId:c.id,uid},{caseProfile:r.profile}).profile.id===r.profile.id);
   test(c.id+' incompatible checkpoint '+i,()=>{try{atriaR10.bind(A,{caseId:c.id,uid},{caseProfile:{id:'wrong',revision:2}});return false}catch(e){return true}});
  }
  profiles[c.id]=[...seen];
  test(c.id+' all configured variants reached',()=>seen.size===c.clinicalProfiles.profiles.length);
 }
 for(const c of A.cases.filter(x=>x.clinicalRevision==='v2-candidate'))for(const [parent,children] of Object.entries(c.studyPanelCoverage||{})){
  test(c.id+' '+parent+' complete',()=>atriaPanelEvidence.expand(c,children).has(parent));
  for(const absent of children)test(c.id+' '+parent+' missing '+absent,()=>!atriaPanelEvidence.expand(c,children.filter(x=>x!==absent)).has(parent));
  test(c.id+' '+parent+' pending no receipt',()=>!atriaPanelEvidence.fromOrders(c,children.map(id=>({id,status:'pending',result:'test',sourceEventId:'test'}))).has(parent));
  test(c.id+' '+parent+' invalid receipt',()=>!atriaPanelEvidence.fromOrders(c,children.map(id=>({id,status:'done',result:'test'}))).has(parent));
 }
 return {results,profiles};
})();"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=args.chromium, args=["--no-sandbox"])
    page = browser.new_page()
    # No network requests are needed for the inlined reference.
    page.set_content(source.replace(anchor, hook + anchor), wait_until="load")
    page.wait_for_function("window.__atriaAudit !== undefined", timeout=10000)
    data = page.evaluate("window.__atriaAudit")
    browser.close()
results = data["results"]
data["summary"] = {"total": len(results), "passed": sum(r["pass"] for r in results), "failed": sum(not r["pass"] for r in results)}
args.output.write_text(json.dumps(data, ensure_ascii=False, indent=2))
print(data["summary"], data["profiles"])
raise SystemExit(1 if data["summary"]["failed"] else 0)
