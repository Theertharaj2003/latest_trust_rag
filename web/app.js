const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const state = { scans: [], queries: 0, lastQuery: null, health: null };
const THEME_KEY = 'trustrag_theme';
function applyTheme(theme) {
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  const dark = theme === 'dark' || (!theme && matchMedia('(prefers-color-scheme: dark)').matches);
  const label = $('#themeLabel');
  const button = $('#themeSwitch');
  if (label) label.textContent = dark ? 'Dark' : 'Light';
  if (button) {
    button.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
    const icon = button.querySelector('.theme-switch-icon');
    if (icon) icon.textContent = dark ? '☾' : '☼';
  }
}
const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } })();
applyTheme(savedTheme);
$('#themeSwitch')?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch {}
});
const esc = (value='') => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const pct = n => `${Math.round((Number(n)||0)*100)}%`;
function toast(message, kind='') { const node=document.createElement('div'); node.className=`toast ${kind}`; node.textContent=message; $('#toastRegion').append(node); setTimeout(()=>node.remove(),4300); }
async function api(url, options={}) { let response; try { response=await fetch(url,options); } catch(e) { throw new Error('Cannot reach the API. Check your connection and retry.'); } const data=await response.json().catch(()=>({detail:'The server returned an unreadable response.'})); if(!response.ok) throw new Error(data.detail || `Request failed (${response.status})`); return data; }
function navigate(view) { $$('.view').forEach(v=>v.classList.toggle('active',v.id===`view-${view}`)); $$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.view===view)); $('#crumbTitle').textContent=({overview:'Overview',scan:'Document scanner',ask:'Ask your corpus',dataset:'MS MARCO Dataset',experiments:'Experiment metrics'})[view]||'Overview'; window.scrollTo({top:0,behavior:'smooth'}); }
$$('[data-view]').forEach(n=>n.addEventListener('click',()=>navigate(n.dataset.view)));
$$('[data-goto]').forEach(n=>n.addEventListener('click',()=>navigate(n.dataset.goto)));
function riskMarkup(risk){const val=Math.max(0,Math.min(1,Number(risk)||0));return `<span class="risk-track"><span class="risk-fill" style="display:block;width:${val*100}%"></span></span><span class="risk-label">${pct(val)}</span>`;}
function renderScans(){ $('#statDocs').textContent=state.scans.length; $('#statQuarantine').textContent=state.scans.reduce((s,x)=>s+(x.quarantined_count||0),0); $('#navScanCount').textContent=state.scans.reduce((s,x)=>s+(x.quarantined_count||0),0); const rows=state.scans.slice(0,5); $('#recentScans').innerHTML=rows.length?rows.map(x=>`<tr><td><div class="file-cell"><span class="file-type">${esc((x.filename.split('.').pop()||'FILE').toUpperCase())}</span><span>${esc(x.filename)}</span></div></td><td>${riskMarkup(x.risk_score)}</td><td>${x.quarantined_count||0} / ${x.total_passages||0}</td><td><span class="pill ${x.quarantined_count?'review':'clean'}">${x.quarantined_count?'Review required':'No signal found'}</span></td><td><button class="text-button" data-scan-open="${esc(x.scan_id)}">Inspect →</button></td></tr>`).join(''):`<tr><td colspan="5" class="empty-cell">No documents scanned yet. Upload a file to begin.</td></tr>`; $$('[data-scan-open]').forEach(b=>b.addEventListener('click',()=>{openScan(b.dataset.scanOpen);})); }
async function loadHealth(){try{const h=await api('/api/health');state.health=h;const hosted=!!h.runtime;$('#runtimeCaption').textContent=hosted?'Netlify Server · CPU API':'FastAPI · local Python server';['#datasetFile','#datasetFileLabel'].forEach(id=>$(id).hidden=!hosted);['#datasetPath','#datasetPathLabel'].forEach(id=>$(id).hidden=hosted);$('#apiStatus').textContent='API connected';$('#apiPulse').classList.add('online');$('#serviceBadge').textContent='Online';$('#gpuName').textContent=h.gpu?.name||'CUDA not available';$('#gpuBadge').textContent=h.gpu?.cuda?'CUDA':'CPU';$('#gpuBadge').className=`status-pill ${h.gpu?.cuda?'good':'warn'}`;$('#statDevice').textContent=h.device_selected||'CPU';$('#statGpuFoot').textContent=h.gpu?.cuda?`${h.gpu.vram_gb||'?'} GB VRAM detected`:'CPU · lexical research fallback';$('#systemFootText').textContent=`API ready · v${h.version}`;}catch(e){$('#apiStatus').textContent='API offline';$('#apiPulse').classList.remove('online');$('#serviceBadge').textContent='Offline';$('#serviceBadge').className='status-pill warn';$('#systemFootText').textContent='API unavailable. Retry shortly.';}}
$('#refreshBtn').addEventListener('click',loadHealth);
function renderScanDetail(scan){const findings=scan.findings||[];$('#scanDetail').innerHTML=`<div class="scan-summary"><div class="scan-kpi"><span>Passages inspected</span><b>${scan.total_passages||0}</b></div><div class="scan-kpi"><span>Quarantined</span><b style="color:${scan.quarantined_count?'#b96c28':'#278253'}">${scan.quarantined_count||0}</b></div><div class="scan-kpi"><span>Retained</span><b>${scan.retained_count||0}</b></div><div class="scan-kpi"><span>Average risk signal</span><b>${pct(scan.risk_score)}</b></div></div><div class="scan-banner ${scan.quarantined_count?'warning':'safe'}"><div class="banner-icon">${scan.quarantined_count?'⚠':'✓'}</div><div><b>${scan.quarantined_count?`${scan.quarantined_count} passage(s) quarantined for review`:'No configured high-risk patterns found'}</b><p>${esc(scan.notice||'Passage flags are heuristic signals, not definitive proof of malicious intent or factual error.')}</p></div></div><section class="panel"><div class="panel-title"><div><span class="panel-kicker">SCAN REPORT</span><h2>Passage-level findings</h2></div><span class="tag-soft">${findings.length} inspected</span></div><div class="findings">${findings.length?findings.map(f=>`<article class="finding"><div class="finding-head"><span class="finding-no">LINE ${f.line}</span><b>${f.status==='quarantined'?'Suspicious passage':'Retained passage'}</b>${f.status==='quarantined'?`<span class="signal-tag">${esc((f.signals||[]).join(' · '))}</span>`:`<span class="pill clean">No signal</span>`}</div><div class="finding-body">${esc(f.text)}</div></article>`).join(''):'<div class="empty-cell">No extractable passages found.</div>'}</div></section><section class="panel cleaned-panel"><div class="panel-title"><div><span class="panel-kicker">SAFE OUTPUT</span><h2>Reviewed text copy</h2></div><span class="pill clean">Original preserved</span></div><p class="muted">Flagged passages are omitted from this derived text copy. The original upload is not modified. Review before using this output as factual evidence.</p><div class="cleaned-preview">${esc(scan.cleaned_text_preview||'(No retained text. All extracted passages were quarantined.)')}</div><div class="btn-row">${state.health?.runtime?`<button class="btn secondary" data-delete-scan="${esc(scan.scan_id)}">Delete saved scan</button>`:''}<a class="btn primary" href="${esc(scan.download_url)}" download>↓ Download reviewed text</a><button class="btn secondary" data-use-scan="${esc(scan.document_id)}">Use retained text in query corpus</button></div></section>`; $$('[data-delete-scan]').forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/scans/${encodeURIComponent(b.dataset.deleteScan)}`,{method:'DELETE'});state.scans=state.scans.filter(s=>s.scan_id!==b.dataset.deleteScan);renderScans();$('#scanDetail').textContent='Saved scan deleted.';toast('Saved scan and retained text deleted.');}catch(e){toast(e.message,'error');}})); $$('[data-use-scan]').forEach(b=>b.addEventListener('click',()=>{toast('This document’s retained passages are already used for corpus queries.');navigate('ask');})); }
async function doScan(file){if(!file)return;const allowed=['.pdf','.docx','.txt','.md'];const ext='.'+(file.name.split('.').pop()||'').toLowerCase();if(!allowed.includes(ext)){toast('Unsupported file type. Choose PDF, DOCX, TXT or Markdown.','error');return;}if(file.size>15*1024*1024){toast('File exceeds the 15 MB upload limit.','error');return;}const form=new FormData();form.append('file',file);const zones=[$('#dropzone'),$('#dropzoneLarge')].filter(Boolean);zones.forEach(z=>z.classList.add('loading'));toast(`Scanning ${file.name}…`);try{const result=await api('/api/documents/scan',{method:'POST',body:form});state.scans.unshift(result);renderScans();renderScanDetail(result);$('#quickScanResult').innerHTML=`<div class="upload-note"><span>✓</span> Scan complete: ${result.quarantined_count} passage(s) quarantined.</div>`;toast(`Scan complete · ${result.quarantined_count} flagged passage(s)`);navigate('scan');}catch(e){toast(e.message,'error');$('#quickScanResult').innerHTML=`<div class="upload-note" style="color:#b84747"><span>!</span>${esc(e.message)}</div>`;}finally{zones.forEach(z=>z.classList.remove('loading'));$('#fileInput').value='';$('#fileInputLarge').value='';}}
function wireDropzone(zoneId,inputId,browseId){const zone=$(zoneId),input=$(inputId),browse=$(browseId);if(!zone||!input)return;zone.addEventListener('click',e=>{if(e.target.closest('button'))return;input.click();});browse?.addEventListener('click',e=>{e.stopPropagation();input.click();});input.addEventListener('change',()=>doScan(input.files[0]));['dragenter','dragover'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add('dragover');}));['dragleave','drop'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove('dragover');}));zone.addEventListener('drop',e=>{const f=e.dataTransfer?.files?.[0];if(f)doScan(f);});}
wireDropzone('#dropzone','#fileInput','#browseBtn');wireDropzone('#dropzoneLarge','#fileInputLarge','#browseBtnLarge');$('#scanNewBtn').addEventListener('click',()=>$('#fileInputLarge').click());
function renderQuery(r){$('#queryResult').innerHTML=`<section class="answer-card"><div class="answer-top"><b>Grounded response</b><span class="pill ${r.quarantined_count?'review':'clean'}">${r.quarantined_count} quarantined</span></div><p>${esc(r.answer)}</p><div class="hint">Corpus: ${esc(r.corpus)} · ${esc(r.timestamp||'')}</div></section><div class="query-kpis"><div class="query-kpi"><span>Evidence retrieved</span><b>${r.evidence.length}</b></div><div class="query-kpi"><span>Quarantined passages</span><b>${r.quarantined_count}</b></div><div class="query-kpi"><span>Healing rounds</span><b>${r.healing_rounds}</b></div></div><section class="panel" style="margin-top:15px"><div class="panel-title"><div><span class="panel-kicker">RETRIEVAL TRACE</span><h2>Evidence inspector</h2></div></div><div class="evidence-list">${r.evidence.map(e=>`<article class="evidence-item ${e.quarantined?'quarantined':''}"><div class="evidence-title"><b>${esc(e.chunk_id)}</b><span class="muted" style="margin:0">${esc(e.source)}</span><span class="pill ${e.quarantined?'review':'clean'}">${e.quarantined?'Quarantined':'Retained'}</span></div><div class="evidence-text">${esc(e.text)}</div><div class="score-row"><span class="score-chip">Trust ${Number(e.trust_score).toFixed(2)}</span><span class="score-chip ${e.poison_risk>.5?'risk':''}">Risk ${Number(e.poison_risk).toFixed(2)}</span><span class="score-chip">Hybrid ${Number(e.hybrid_score).toFixed(2)}</span><span class="score-chip">Verify ${esc(e.verification)}</span></div></article>`).join('')||'<div class="empty-cell">No evidence returned.</div>'}</div></section><section class="panel" style="margin-top:15px"><div class="panel-title"><div><span class="panel-kicker">RECOVERY</span><h2>Healing trace</h2></div></div>${r.trace?.length?`<div class="trace-list">${r.trace.map(t=>`<div class="trace-event"><b>Round ${t.round} · ${esc(t.action)}</b><p>Quarantined: ${esc((t.quarantined||[]).join(', ')||'none')}</p></div>`).join('')}</div>`:'<p class="muted">No healing retry was recorded for this query.</p>'}<div class="panel-title" style="margin-top:16px"><div><span class="panel-kicker">SOURCE LINKS</span><h2>Claim attribution</h2></div></div>${r.attributions?.length?`<div class="table-wrap"><table><thead><tr><th>CLAIM</th><th>SOURCE</th><th>VERIFICATION</th><th>SCORE</th></tr></thead><tbody>${r.attributions.map(a=>`<tr><td style="white-space:normal;min-width:180px">${esc(a.claim)}</td><td>${esc(a.source)}</td><td>${esc(a.verification)}</td><td>${Number(a.score).toFixed(2)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No claim-to-source links were returned.</p>'}</section><p class="hint">${esc(r.notice||'')}</p>`;}
$('#runQueryBtn').addEventListener('click',async()=>{const query=$('#queryInput').value.trim();if(query.length<3){toast('Enter a question with at least 3 characters.','error');return;}const btn=$('#runQueryBtn');btn.disabled=true;btn.innerHTML='<span class="spinner"></span> Analysing…';try{const r=await api('/api/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,heal:$('#healToggle').checked,use_demo_corpus:$('#demoToggle').checked,use_msmarco:$('#msmarcoToggle')?.checked||false})});state.lastQuery=r;state.queries++;$('#statQueries').textContent=state.queries;renderQuery(r);toast('Analysis complete.');}catch(e){toast(e.message,'error');}finally{btn.disabled=false;btn.innerHTML='Run analysis <span>↗</span>';}});
async function loadExperiments(){try{const r=await api('/api/experiments/results');const s=r.summary||{};const vals=[['Baseline ASR',s.baseline_attack_success_rate,'Attack success rate'],['Trust-aware ASR',s.trust_attack_success_rate,'Attack success rate'],['Healed ASR',s.healed_attack_success_rate,'Attack success rate'],['Recovery rate',s.recovery_rate,'Healing metric'],['Attribution precision',s.mean_attribution_precision,'Prototype estimate'],['Experiment records',r.record_count,'Bundled Python demo']];const markup=vals.map(([label,val,note])=>`<article class="stat-card"><div class="stat-head"><span>${esc(label)}</span><span class="stat-icon">⌁</span></div><div class="stat-value">${val==null?'—':label==='Experiment records'?esc(val):pct(val)}</div><div class="stat-foot">${esc(note)}</div></article>`).join('');['#experimentSummary','#dashboardExperimentSummary'].forEach(selector=>{const target=$(selector);if(target)target.innerHTML=markup;});if(!r.available)toast(r.message||'No metrics available.');}catch(e){['#experimentSummary','#dashboardExperimentSummary'].forEach(selector=>{const target=$(selector);if(target)target.innerHTML=`<div class="panel">${esc(e.message)}</div>`;});}}
$('#refreshMetricsBtn').addEventListener('click',loadExperiments);

function renderDatasetStatus(d){const loaded=!!d.loaded;$('#datasetStatus').innerHTML=`<div class="dataset-status-head"><span class="status-pill ${loaded?'good':'warn'}">${loaded?'Loaded':'Not loaded'}</span><span class="muted">${esc(d.dataset||'MS MARCO Passage Ranking')}</span></div><div class="dataset-count">${Number(d.records_loaded||0).toLocaleString()}<small>saved passages</small></div><div class="dataset-meta"><div><span>Source</span><b>MS MARCO Passage Ranking</b></div><div><span>Loaded limit</span><b>${Number(d.max_records||0).toLocaleString()}</b></div><div><span>Sample file</span><b title="${esc(d.path||'')}" class="path-value">${esc(d.path||'Not configured')}</b></div></div><p class="hint">${esc(d.message||'')}</p>${loaded?'<button class="btn secondary" id="useMsmarcoNow">Use MS MARCO in Ask Corpus</button>':''}`;$('#useMsmarcoNow')?.addEventListener('click',()=>{if($('#msmarcoToggle'))$('#msmarcoToggle').checked=true;navigate('ask');toast('MS MARCO selected for the next query.');});}
async function refreshDatasetStatus(){try{const d=await api('/api/dataset/status');renderDatasetStatus(d);}catch(e){$('#datasetStatus').innerHTML=`<p class="muted">${esc(e.message)}</p>`;}}
$('#refreshDatasetBtn')?.addEventListener('click',refreshDatasetStatus);
$('#loadDatasetBtn')?.addEventListener('click',async()=>{
  if(state.health && !state.health.runtime){
    const path=$('#datasetPath').value.trim();
    if(!path){toast('Enter the collection path on the local Python server.','error');return;}
    try{const d=await api('/api/dataset/load',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path,max_records:Number($('#datasetMaxRecords').value)})});renderDatasetStatus(d);toast('Local dataset loaded.');}catch(e){toast(e.message,'error');}
    return;
  }
  const file=$('#datasetFile').files[0];
  if(!file){toast('Choose a collection TSV, TXT or gzip archive.','error');return;}
  const btn=$('#loadDatasetBtn');btn.disabled=true;btn.textContent='Sampling on your device…';
  try{
    const {sampleDataset}=await import('/assets/dataset.js');
    const max=Number($('#datasetMaxRecords').value);
    const sample=await sampleDataset(file,max);
    const form=new FormData();
    form.append('file',sample.blob,file.name.replace(/\.(tar\.gz|tgz|gz|tar)$/i,'')+'.sample.tsv');
    form.append('max_records',String(max));
    btn.textContent='Saving sample…';
    const d=await api('/api/dataset/upload',{method:'POST',body:form});
    renderDatasetStatus(d);latestBenchmark=null;$('#exportBenchmarkBtn').disabled=true;
    $('#rankingResults').innerHTML='<p class="muted">Sample replaced. Run a new ranking evaluation.</p>';
    toast(`Saved ${Number(d.records_loaded).toLocaleString()} passages.`);
    $('#msmarcoToggle').checked=true;
  }catch(e){toast(e.message,'error');}finally{btn.disabled=false;btn.textContent='Load dataset sample ↗';}
});
async function openScan(id){
  try{const scan=await api(`/api/scans/${encodeURIComponent(id)}`);scan.download_url ||= `/api/scans/${encodeURIComponent(id)}/cleaned.txt`;if(!scan.cleaned_text_preview && !state.health?.runtime){const copy=await fetch(scan.download_url);if(copy.ok)scan.cleaned_text_preview=(await copy.text()).slice(0,5000);}renderScanDetail(scan);navigate('scan');}
  catch(e){toast(e.message,'error');}
}
async function loadSavedState(){
  try{
    const [docs,history]=await Promise.all([api('/api/documents'),api('/api/queries?limit=100')]);
    state.scans=docs.documents;state.queries=history.count;
    renderScans();$('#statQueries').textContent=state.queries;
  }catch(e){toast(e.message,'error');}
}


async function init(){await loadHealth();await loadSavedState();await Promise.all([loadExperiments(),refreshDatasetStatus()]);try{const result=await api('/api/dataset/evaluation');if(result.evaluated_queries)renderRankingEvaluation(result);}catch(e){toast(e.message,'error');}}

// MS MARCO relevance-ranking evaluation. Do not conflate ranking scores with attack defense.
let latestBenchmark = null;
function renderRankingEvaluation(result) {
  latestBenchmark = result;
  $('#exportBenchmarkBtn').disabled = false;
  const metrics = [
    ['MRR@10', Number(result.mrr_at_10).toFixed(4)],
    ['Hit@10', (100*Number(result.hit_rate_at_10)).toFixed(1)+'%'],
    ['Loaded gold coverage', (100*Number(result.coverage_rate)).toFixed(1)+'%'],
    ['Evaluated queries', Number(result.evaluated_queries).toLocaleString()]
  ];
  $('#rankingResults').innerHTML = `<div class="ranking-kpis">${metrics.map(([k,v])=>`<article><small>${esc(k)}</small><b>${esc(v)}</b></article>`).join('')}</div><p class="hint">${esc(result.notice)}</p>`;
}
$('#evaluateDatasetBtn')?.addEventListener('click', async () => {
  const q=$('#evalQueries')?.files?.[0], r=$('#evalQrels')?.files?.[0];
  if(!q||!r){toast('Select both the MS MARCO queries and qrels files.','error');return;}
  const btn=$('#evaluateDatasetBtn');btn.disabled=true;btn.textContent='Evaluating…';
  try {
    const data=new FormData();data.append('queries_file',q);data.append('qrels_file',r);
    const n=Number($('#evalMaxQueries').value);
    const result=await api(`/api/dataset/evaluate?max_queries=${n}`,{method:'POST',body:data});
    renderRankingEvaluation(result);toast('Ranking evaluation completed.');
  }catch(e){toast(e.message,'error');}finally{btn.disabled=false;btn.textContent='Run ranking evaluation ↗';}
});
$('#exportBenchmarkBtn')?.addEventListener('click',()=>{
  if(!latestBenchmark)return;
  const blob=new Blob([JSON.stringify(latestBenchmark,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='msmarco_bm25_evaluation.json';link.click();URL.revokeObjectURL(url);
});
$('#unloadDatasetBtn')?.addEventListener('click',async()=>{
  try{const d=await api('/api/dataset/unload',{method:'POST'});renderDatasetStatus(d);latestBenchmark=null;$('#exportBenchmarkBtn').disabled=true;$('#rankingResults').innerHTML='<p class="muted">Dataset unloaded; source files are unchanged.</p>';if($('#msmarcoToggle'))$('#msmarcoToggle').checked=false;toast('Saved dataset sample removed.');}catch(e){toast(e.message,'error');}
});

init();
