// @ts-nocheck
/*
 * The HE payment desk, lifted VERBATIM from the owner-approved single-file workbook app
 * (src/index.html — the source of truth). Every calculation, view, category question and dropdown
 * value is unchanged; only two things are swapped: storage (localStorage/claude.use('db') -> a REST
 * store passed in) and mounting (it runs inside a container element, not the whole document). Do not
 * reword labels, reorder screens or change the category questions here — edit the source of truth and
 * re-port if the owner asks.
 *
 * store: { load(): {items:{id:data}, logs:{id:data}, settings}, add(col,data):Promise<id>,
 *          set(col,id,data), remove(col,id), saveSettings(data) }  (col = 'items' | 'logs')
 */
export function mountWorkdesk(host: HTMLElement, store: any, role?: string | null, who?: string | null): () => void {
  const isAdminRole = role === 'admin';
  host.innerHTML = `
  <div class="wd">
    <div class="shell">
      <nav class="side" id="tabs">
        <a href="#dashboard">Dashboard</a><a href="#brs">BRS</a><a href="#calendar">Calendar</a><a href="#schedule">Master</a><a href="#setup">Holidays &amp; settings</a>${isAdminRole ? '<a href="#admin" id="navAdmin">Admin</a>' : ''}
        <button type="button" id="navSync" class="navbtn" data-a="reload" title="Pull the latest entries and balances from the server">↻ Sync</button>
      </nav>
      <div class="side-rz" id="sideRz"></div>
      <div class="main-col">
        <div id="banner" class="band hide" style="padding-bottom:0"><div class="wrap note" id="bannerTxt"></div></div>
        <main id="main" class="band"><div class="wrap"><p class="mute">Loading your payment schedule…</p></div></main>
      </div>
    </div>
    <dialog id="dlg"><form method="dialog" id="dlgForm"><div class="in" id="dlgBody"></div><div id="dlgErr" class="dlgerr hide"></div><div class="ft" id="dlgFt"></div></form></dialog>
    <div id="wdToast" class="wdtoast" role="status" aria-live="polite"></div>
  </div>`;
  const wd = host.querySelector('.wd') as HTMLElement;
  const ac = new AbortController();
  const sig = { signal: ac.signal } as any;

  // Resizable sidebar: drag the handle to set width, remembered per browser.
  const side = wd.querySelector('#tabs') as HTMLElement;
  const rz = wd.querySelector('#sideRz') as HTMLElement;
  const SIDE_MIN = 140, SIDE_MAX = 360;
  const clampSide = (w: number) => Math.min(SIDE_MAX, Math.max(SIDE_MIN, w));
  side.style.width = clampSide(+localStorage.getItem('wd.sideW')! || 180) + 'px';
  let sideDrag = false;
  rz.addEventListener('mousedown', (e) => { sideDrag = true; e.preventDefault(); document.body.style.cursor = 'col-resize'; }, sig);
  window.addEventListener('mousemove', (e: MouseEvent) => {
    if (!sideDrag) return;
    side.style.width = clampSide(e.clientX - wd.getBoundingClientRect().left) + 'px';
  }, sig);
  window.addEventListener('mouseup', () => {
    if (!sideDrag) return;
    sideDrag = false; document.body.style.cursor = '';
    localStorage.setItem('wd.sideW', String(parseInt(side.style.width)));
  }, sig);

  // Mobile stacked-table labels (from the source of truth), scoped to this container.
  const mo = new MutationObserver(() => {
    for (const c of wd.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p: any = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      (c as any).dataset.l = (c as any).closest('table').rows[0].cells[i]?.textContent || '';
    }
  });
  mo.observe(wd, { childList: true, subtree: true });

const S={items:{},logs:{},set:{holidays:[],sat24:true,buffer:10,lead:7,banks:[]},live:false,view:'dashboard',ym:null,sel:null,f:{q:'',cat:'',firm:'',dir:'',st:'active',detail:''},brs:{sheet:'all',bankId:'all',period:'custom'},isAdmin:role==='admin',canEdit:role==='admin'||role==='uploader',me:who||'',admTab:'accounts'};
const T=new Date();T.setHours(0,0,0,0);S.ym=[T.getFullYear(),T.getMonth()];S.sel=T.getDate();
const $=s=>wd.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
const inrS=n=>{n=Math.round(n||0);const a=Math.abs(n);return a>=1e7?'₹'+(n/1e7).toFixed(2)+' Cr':a>=1e5?'₹'+(n/1e5).toFixed(2)+' L':inr(n)};
const MN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
S.brs.from=S.brs.to=ymd(T);
const per=(y,m)=>y+'-'+pad(m+1);
const dim=(y,m)=>new Date(y,m+1,0).getDate();
const pd=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const dd=d=>d.getDate()+' '+MN[d.getMonth()].slice(0,3);
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const days=(a,b)=>Math.round((b-a)/864e5);

/* ---------- calendar rules ---------- */
function holName(d){
  const h=(S.set.holidays||[]).find(x=>x.date===ymd(d));if(h)return h.name||'Holiday';
  if(d.getDay()===0)return 'Sunday';
  if(S.set.sat24&&d.getDay()===6){const w=Math.ceil(d.getDate()/7);if(w===2||w===4)return (w===2?'2nd':'4th')+' Saturday'}
  return '';
}
const back=d=>{let x=new Date(d),g=0;while(holName(x)&&g++<10)x=addD(x,-1);return x};

/* ---------- money logic ---------- */
function logsFor(id){return Object.entries(S.logs).filter(([,l])=>l.item===id).map(([k,l])=>({...l,_id:k})).sort((a,b)=>(b.date||'').localeCompare(a.date||''))}
function expected(it,id){
  if(it.amt!=null&&it.amt!==''&&!isNaN(+it.amt))return{v:+it.amt,basis:'Fixed'};
  if(it.dir==='task')return{v:0,basis:''};
  const L=logsFor(id).filter(l=>l.kind!=='skip'&&+l.amt>0);
  const byPer={};L.forEach(l=>{byPer[l.per]=(byPer[l.per]||0)+ +l.amt});
  const ps=Object.keys(byPer).sort().reverse().slice(0,3);
  if(ps.length)return{v:ps.reduce((s,p)=>s+byPer[p],0)/ps.length,basis:'Avg of last '+ps.length+' bill'+(ps.length>1?'s':''),est:1};
  if(it.est)return{v:+it.est,basis:'Your estimate',est:1};
  return{v:0,basis:'No estimate',est:1,none:1};
}
function occ(y,m){
  const out=[],P=per(y,m),D=dim(y,m);
  for(const[id,it]of Object.entries(S.items)){
    if(it.status!=='active')continue;
    if(it.freq!=='monthly'&&!(it.months||[]).includes(m+1))continue;if(it.end&&P>String(it.end).slice(0,7))continue;if(it.meta&&it.meta.start&&P<String(it.meta.start).slice(0,7))continue;
    const due=new Date(y,m,Math.min(+it.due||1,D));
    let prep=null;
    if(it.dir!=='in'){
      if(it.freq==='monthly'&&it.prep)prep=new Date(y,m,Math.min(+it.prep,D));
      else if(it.dir==='out')prep=addD(due,-(+S.set.lead||7));
      if(prep)prep=back(prep);
    }
    const e=expected(it,id),L=logsFor(id).filter(l=>l.per===P),got=L.filter(l=>l.kind!=='skip').reduce((s,l)=>s+(+l.amt||0),0);
    let st='pending';
    if(L.some(l=>l.kind==='skip'))st='skipped';
    else if(L.some(l=>l.kind==='paid')||(e.v>0&&got>=e.v-0.5))st='done';
    else if(got>0)st='partial';
    else if(it.dir==='task'&&L.length)st='done';
    if((st==='pending'||st==='partial')&&due<T)st=st==='partial'?'partial':'overdue';
    const left=st==='done'||st==='skipped'?0:Math.max(0,e.v-got);
    out.push({id,it,per:P,due,prep,exp:e.v,basis:e.basis,est:e.est,none:e.none,got,left,st,logs:L});
  }
  return out.sort((a,b)=>a.due-b.due||a.it.name.localeCompare(b.it.name));
}
function occRange(a,b){let r=[],y=a.getFullYear(),m=a.getMonth();for(let g=0;g<14;g++){r=r.concat(occ(y,m).filter(o=>o.due>=a&&o.due<=b||(o.st==='overdue'||o.st==='partial')&&o.due<a&&g===0));if(y===b.getFullYear()&&m===b.getMonth())break;m++;if(m>11){m=0;y++}}return r}
const stPill=o=>{const t={done:o.it.dir==='in'?'Received':'Paid',pending:'Pending',overdue:'Overdue',partial:'Part paid',skipped:'Skipped'}[o.st];const c={done:'ok',overdue:'bad',partial:'part',pending:'',skipped:''}[o.st];return`<span class="pill ${c}">${t}</span>`};

/* ---------- BRS: bank reconciliation, ported from the old WorkDesk's lib/brs ----------
 * There is no new record here: a register entry already says which bank account moved, which
 * way, how much, on what date, against which party. A reconciliation statement is that register
 * sorted by bank and date, with a running balance down the side — so this derives, it does not
 * store. Bank accounts have no master table of their own here (unlike the old app's BankAccount),
 * so they live in settings next to holidays, and an entry is matched to one by its free-text
 * Account field (case-insensitive) — the same field the Record payment form already has.
 * ponytail: no statement-import / auto-match yet (the old app's lib/brs/import.ts + filing.ts) —
 * type each account's closing figure into "Balance as per statement" to reconcile by hand. */
const stmtKey=(bankId,asOf)=>bankId+'@'+asOf;
// Short date+time for "who sent it, when" traceability. ms epoch or ISO string in.
const fmtTs=v=>{const d=v?new Date(v):null;return d&&!isNaN(d)?d.toLocaleString('en-IN',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—'};
function typeCode(accType){const m=/\(([^)]+)\)/.exec(accType||'');if(m)return m[1];return{Savings:'SB',Current:'CA',Loan:'LN','Term Deposit':'TD'}[accType]??(accType||'')}
function bankCode(bank){
  const skip=new Set(['of','and','the','limited','ltd','ltd.']),words=(bank||'').split(/\s+/).filter(Boolean);
  const acr=words.find(w=>w.length>=2&&w===w.toUpperCase()&&/^[A-Z]+$/.test(w));
  if(acr)return acr;
  return words.filter(w=>!skip.has(w.toLowerCase())).map(w=>w[0].toUpperCase()).join('')||bank||'';
}
function dayBefore(iso){const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10)}
/** April-to-March. The year a date's financial year started in. */
const fyStartYear=d=>d.getMonth()>=3?d.getFullYear():d.getFullYear()-1;
/** From–to for a quick period pick: this/last month, this/last FY. */
function periodRange(k){
  const y=T.getFullYear(),m=T.getMonth(),d=T.getDate();
  if(k==='today')return[ymd(T),ymd(T)];
  if(k==='tw'){const off=(T.getDay()+6)%7;return[ymd(new Date(y,m,d-off)),ymd(new Date(y,m,d-off+6))]}
  if(k==='tm')return[ymd(new Date(y,m,1)),ymd(T)];
  if(k==='lm')return[ymd(new Date(y,m-1,1)),ymd(new Date(y,m,0))];
  if(k==='tfy'){const sy=fyStartYear(T);return[ymd(new Date(sy,3,1)),ymd(T)]}
  if(k==='lfy'){const sy=fyStartYear(T)-1;return[ymd(new Date(sy,3,1)),ymd(new Date(sy+1,2,31))]}
  return[S.brs.from,S.brs.to];
}
const brsBanks=()=>S.set.banks||[];
const bankFor=name=>brsBanks().find(b=>b.bank.trim().toLowerCase()===(name||'').trim().toLowerCase());
const bankById=id=>id?brsBanks().find(b=>b.id===id):null;
/* Resolve an entry to its registered account: by the stable id stamped at save time, falling back
 * to the account name for entries saved before ids existed. Renames never orphan an entry. */
const bankOf=e=>bankById(e&&e.bankId)||bankFor(e&&e.bank);
/* One-line detail panel for the account picker in the entry dialogs. */
function bankDetail(name){
  const b=bankFor(name);
  if(!b)return name?'<span style="color:var(--mute)">Not a registered BRS account — this entry won\'t show on BRS.</span>':'';
  const bits=[esc(b.firm),esc(b.accType),(b.accNumber?'A/C ••'+esc((b.accNumber||'').slice(-4)):''),(b.odLimit?'OD/CC '+inr(b.odLimit):''),'Bal '+inr(b.balance)+(b.balanceAsOf?' as of '+esc(b.balanceAsOf):'')].filter(Boolean);
  return bits.join(' · ');
}
/* Registered-bank <select> for an entry dialog. Keeps an unregistered current value selectable so
 * editing an older entry never loses its account. */
function bankSelect(id,name,{required=false,empty='— Account —'}={}){
  const bs=brsBanks(),has=bs.some(b=>b.bank===name);
  return`<select name="bank" id="${id}"${required?' required':''}>${required?'':`<option value="">${empty}</option>`}${bs.map(b=>`<option value="${esc(b.bank)}"${b.bank===name?' selected':''}>${esc(b.bank)} · ${esc((b.accNumber||'').slice(-4))}</option>`).join('')}${name&&!has?`<option value="${esc(name)}" selected>${esc(name)} (unregistered)</option>`:''}</select>`;
}
/** Trigger a client-side file download (used by the monthly backup pack). */
function saveFile(content,name,type){const b=new Blob([content],{type:type||'text/plain'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
/** Monthly backup pack: one self-contained, printable HTML file holding the bank reconciliation
 *  sheet, the day-wise entries and the full register for the month. The user saves it to Drive;
 *  the daily auto-backup (server side) is separate. */
function monthPack(y,m){
  const from=ymd(new Date(y,m,1)),to=ymd(new Date(y,m+1,0)),label=MN[m]+' '+y;
  const dayRows=brsDayRows({from,to}),bal=brsBalances(from,to),t=brsTotals(dayRows);
  const monthE=Object.entries(S.logs).filter(([,l])=>l.date>=from&&l.date<=to&&l.kind!=='skip')
    .sort((a,b)=>(a[1].date||'').localeCompare(b[1].date||''));
  const css='<style>body{font-family:system-ui,-apple-system,Arial,sans-serif;color:#101418;margin:24px;font-size:13px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:26px 0 0;border-bottom:2px solid #101418;padding-bottom:4px}table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border:1px solid #e3e7eb;padding:5px 8px;text-align:left;vertical-align:top}th{background:#f4f6f8;font-size:12px}.num{text-align:right}.mute{color:#5b6672}.small{font-size:12px}.pill{font-size:11px;border:1px solid #c7ccd2;border-radius:10px;padding:0 6px}.scroll{overflow:visible}</style>';
  const html='<!doctype html><html><head><meta charset="utf-8"><title>PayDesk — '+esc(label)+'</title>'+css+'</head><body>'
    +'<h1>PayDesk — Month Pack</h1><p class="mute">'+esc(label)+' · '+dd(pd(from))+' — '+dd(pd(to))+' · generated '+esc(new Date().toLocaleString())+'</p>'
    +'<h2>Bank reconciliation (period statement)</h2>'+brsBalancesTable(bal,from,to)
    +'<h2>Day-wise entries</h2>'+brsDayTable(dayRows,null,t)
    +'<h2>Main register — '+monthE.length+' entr'+(monthE.length===1?'y':'ies')+'</h2>'+(monthE.length?logTable(monthE):'<p class="mute">No entries this month.</p>')
    +'</body></html>';
  saveFile(html,'PayDesk-'+MN[m].slice(0,3)+'-'+y+'.html','text/html');
}
/** Every recorded log against a matched bank account — "skip" entries never moved money. */
/* Every entry counts the moment it's saved — there is no approval queue. */
function brsEntries(){return Object.entries(S.logs).filter(([,l])=>l.kind!=='skip'&&bankOf(l)).map(([id,l])=>({id,...l}))}
function brsFacts(b){if(!b)return{accountNo:'',accountTail:'',type:'',firm:'',bank:''};const no=b.accNumber||'';return{accountNo:no,accountTail:no.slice(-4),type:typeCode(b.accType),firm:b.firm||'',bank:bankCode(b.bank)}}
/** What an account held at the close of `asOf`, counted forward from the one balance-as-of
 *  anchor an Admin enters on the account — no separate opening figure to enter or drift from.
 *  Before the anchor date there is nothing to compute from, so it reads as untracked (null). */
function balanceAt(b,entries,asOf){
  if(!b.balanceAsOf||asOf<b.balanceAsOf)return null;
  let n=+b.balance||0;
  for(const e of entries){
    if(bankOf(e)?.id!==b.id||e.date>asOf||e.date<=b.balanceAsOf)continue;
    n+=e.dir==='in'?+e.amt||0:-(+e.amt||0);
  }
  return n;
}
/** The daily sheet: every entry against a bank account, oldest first, as the paper register is written. */
function brsDayRows(filter={}){
  return brsEntries()
    .filter(e=>{const b=bankOf(e);return b&&(!filter.bankAccountId||b.id===filter.bankAccountId)})
    .filter(e=>(!filter.from||e.date>=filter.from)&&(!filter.to||e.date<=filter.to))
    .sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.ts||0)-(b.ts||0))
    .map(e=>{
      const b=bankOf(e),f=brsFacts(b),it=S.items[e.item];
      return{id:e.id,date:e.date,...f,bankAccountId:b.id,
        chequeNo:e.ref||(e.mode==='Cash'?'Cash':'Online'),
        partyName:it?.party||e.desc||'—',
        amountIn:e.dir==='in'?+e.amt||0:0,
        amountOut:e.dir==='in'?0:+e.amt||0,
        narration:e.narration||(it?it.name:e.desc||''),
        remarks:e.rem||''};
    });
}
/** The attention sheet: one row per registered bank account over from–to — what it opened at,
 *  what moved, what it closed at. */
function brsBalances(from,to){
  const entries=brsEntries();
  return brsBanks().map(b=>{
    const moved=entries.filter(e=>bankOf(e)?.id===b.id&&e.date>=from&&e.date<=to);
    const totalIn=moved.reduce((n,e)=>n+(e.dir==='in'?+e.amt||0:0),0),totalOut=moved.reduce((n,e)=>n+(e.dir==='in'?0:+e.amt||0),0);
    const closingBalance=balanceAt(b,entries,to),f=brsFacts(b);
    const opening=balanceAt(b,entries,dayBefore(from));
    const limit=b.odLimit!=null&&b.odLimit!==''?+b.odLimit:null;
    // Used = money out − money in over the range (the day sheet's net draw-down). OD till date used
    // = how much of the limit is drawn to date = limit − opening balance. (Owner's BRS spec, 2026-12-05.)
    return{id:b.id,bank:f.bank,bankFull:b.bank,firm:f.firm,type:f.type,accountNo:b.accNumber,limit,
      openingBalance:opening,totalIn,totalOut,usedAmount:totalOut-totalIn,closingBalance,
      odTillDateUsed:limit==null||opening==null?null:limit-opening,count:moved.length};
  });
}
// Pending rows never move the running balance or the totals — they show for visibility only.
function withRunningBalance(rows,opening){let bal=opening;return rows.map(r=>{if(!r.pending)bal+=r.amountIn-r.amountOut;return{...r,balance:r.pending?null:bal}})}
function brsTotals(rows){const a=rows.filter(r=>!r.pending),totalIn=a.reduce((n,r)=>n+r.amountIn,0),totalOut=a.reduce((n,r)=>n+r.amountOut,0);return{totalIn,totalOut,net:totalIn-totalOut}}

/* ---------- shared bits: view-only popups, the calendar widget, month picker ---------- */
const EYE='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg>';
const viewBtn=(kind,id,label)=>`<button class="eye" type="button" data-a="view" data-k="${kind}:${esc(id)}" title="View details" aria-label="View ${esc(label||'')} details">${EYE}</button>`;
function viewLog(id){
  const l=S.logs[id];if(!l)return;const it=l.item?S.items[l.item]:null;
  const rows=[['For',it?it.name:l.desc],['Date',l.date],['Direction',l.dir==='in'?'Received':'Paid'],['Amount',l.amt?inr(l.amt):''],['Mode',l.mode],['Account',l.bank],['Cheque / UTR',l.ref],['Remarks',l.rem]].filter(([,v])=>v!=null&&v!=='');
  const body=`<h2>${esc(it?it.name:l.desc||'Entry')}</h2><div class="viewg">${rows.map(([k,v])=>`<div class="vr"><span class="mute small">${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>`;
  openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{});
}
function fyLabel(y,m){const sy=m>=3?y:y-1;return`FY${String(sy).slice(2)}-${String(sy+1).slice(2)}`}
function monthDropdown(){
  const[cy,cm]=S.ym,opts=[];
  for(let o=-12;o<=12;o++){let y=cy,m=cm+o;while(m<0){m+=12;y--}while(m>11){m-=12;y++}opts.push([y,m])}
  let html='',fy='';
  opts.forEach(([y,m])=>{
    const f=fyLabel(y,m);
    if(f!==fy){if(fy)html+='</optgroup>';html+=`<optgroup label="${f}">`;fy=f}
    html+=`<option value="${y}-${m}"${y===cy&&m===cm?' selected':''}>${MN[m]} ${y}</option>`;
  });
  html+='</optgroup>';
  return`<select class="monthSel" aria-label="Select month">${html}</select>`;
}
function calGrid(y,m){
  const D=dim(y,m),O=occ(y,m),first=(new Date(y,m,1).getDay()+6)%7;
  const byDue={},byPrep={};O.forEach(o=>{const d=o.due.getDate();(byDue[d]=byDue[d]||[]).push(o);if(o.prep&&o.prep.getMonth()===m&&o.it.dir==='out'&&o.st!=='done')(byPrep[o.prep.getDate()]=byPrep[o.prep.getDate()]||[]).push(o)});
  let cells='';['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(h=>cells+=`<div class="h">${h}</div>`);
  for(let i=0;i<first;i++)cells+='<div class="c x" aria-hidden="true"></div>';
  for(let d=1;d<=D;d++){const dt=new Date(y,m,d),L=byDue[d]||[],hn=holName(dt),o=L.filter(x=>x.it.dir==='out'),i=L.filter(x=>x.it.dir==='in'),pr=byPrep[d]||[];
    const ov=o.some(x=>x.st==='overdue');
    cells+=`<button type="button" class="c${hn?' hol':''}${+dt===+T?' today':''}${S.sel===d?' sel':''}" data-a="day" data-k="${d}" aria-label="${d} ${MN[m]}"><span class="dn">${d}</span>${hn&&hn!=='Sunday'?`<span class="p">${esc(hn)}</span>`:''}
    ${o.length?`<span class="o${ov?' od':''}">${(t=>t?inrS(t)+' · ':'')(o.reduce((s,x)=>s+x.exp,0))}${o.length} due</span>`:''}${i.length?`<span class="i">+${inrS(i.reduce((s,x)=>s+x.exp,0))}</span>`:''}
    ${pr.length?`<span class="p">Prepare ${pr.length}</span>`:''}</button>`}
  return{html:`<div class="cal">${cells}</div>`,byDue,byPrep};
}
function calPanel(y,m,byDue,byPrep){
  const d=S.sel,dt=d?new Date(y,m,d):null;
  if(!d)return'<p class="mute">Pick a day to see what is due, what to prepare and what was recorded.</p>';
  const due=byDue[d]||[],pr=byPrep[d]||[],lg=Object.entries(S.logs).filter(([,l])=>l.date===ymd(dt));
  const hdr=`<h2>${d} ${MN[m]} ${y}${holName(dt)?` <span class="pill">${esc(holName(dt))}</span>`:''}</h2>`;
  if(!due.length&&!pr.length&&!lg.length)return hdr+'<p class="mute">Nothing due on this day.</p>';
  return hdr+`<h3>Due</h3>${tbl(due)}<h3 style="margin-top:18px">Prepare today (cheques / transfers)</h3>${pr.length?tbl(pr):'<p class="mute small">Nothing to prepare.</p>'}
  <h3 style="margin-top:18px">Recorded on this day</h3>${lg.length?logTable(lg):'<p class="mute small">No entries.</p>'}<p><button class="sm" data-a="rec" data-d="${ymd(dt)}">+ Add entry for this day</button></p>`;
}

/* ---------- views ---------- */
const V={};
V.dashboard=()=>{
  const[y,m]=S.ym,O=occ(y,m),out=O.filter(o=>o.it.dir==='out'),inn=O.filter(o=>o.it.dir==='in');
  const sum=(a,k)=>a.reduce((s,o)=>s+o[k],0);
  const adhoc=Object.values(S.logs).filter(l=>!l.item&&(l.date||'').startsWith(per(y,m)));
  const adOut=adhoc.filter(l=>l.dir!=='in').reduce((s,l)=>s+(+l.amt||0),0),adIn=adhoc.filter(l=>l.dir==='in').reduce((s,l)=>s+(+l.amt||0),0);
  const sOut=sum(out,'exp'),pOut=sum(out,'got')+adOut,lOut=sum(out,'left'),sIn=sum(inn,'exp'),gIn=sum(inn,'got')+adIn,lIn=sum(inn,'left');
  const od=out.filter(o=>o.st==='overdue'||o.st==='partial'&&o.due<T);
  const wk=addD(T,7),next=occRange(T,wk).filter(o=>o.it.dir!=='in'&&o.st!=='done'&&o.st!=='skipped');
  const n7=next.filter(o=>o.it.dir==='out').reduce((s,o)=>s+o.left,0);
  const pend=O.filter(o=>o.it.dir==='task'&&o.st!=='done'&&o.st!=='skipped'&&o.due<=T).length;
  const cur=y===T.getFullYear()&&m===T.getMonth();
  const byBank={};out.forEach(o=>{const k=o.it.bank||'Account not set';byBank[k]=byBank[k]||{o:0,i:0};byBank[k].o+=o.left});inn.forEach(o=>{const k=o.it.bank||'Account not set';byBank[k]=byBank[k]||{o:0,i:0};byBank[k].i+=o.left});
  const banks=Object.entries(byBank).filter(([,v])=>v.o||v.i).sort((a,b)=>b[1].o-a[1].o);
  const byCat={};out.forEach(o=>{byCat[o.it.cat]=(byCat[o.it.cat]||0)+o.exp});const cats=Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
  const{html:calHtml,byDue,byPrep}=calGrid(y,m);
  return`<div class="wrap view">
  <div class="row" style="justify-content:space-between"><div class="row">${monthDropdown()}${cur?'':'<button class="sm" data-a="mnow">This month</button>'}</div><button class="pri" data-a="rec">+ Record payment</button></div>
  <h1 style="margin-top:14px"><span class="slab">${inrS(lOut)}</span> still to pay in ${MN[m]}${cur?`, ${inrS(n7)} of it due in the next 7 days`:''}.</h1>
  <p class="mute">${out.length} scheduled payments, ${inn.length} expected receipts. ${od.length?`<b style="color:var(--bad)">${od.length} overdue (${inrS(od.reduce((s,o)=>s+o.left,0))}).</b>`:'Nothing overdue.'}</p>
  <div class="kpis">
   <div class="kpi"><span>To be paid</span><b>${inrS(lOut)}</b></div>
   <div class="kpi"><span>Paid</span><b>${inrS(pOut)}</b></div>
   <div class="kpi"><span>To be received</span><b style="color:var(--in)">${inrS(lIn)}</b></div>
   <div class="kpi"><span>Received</span><b style="color:var(--in)">${inrS(gIn)}</b></div>
   <div class="kpi"><span>Pending tasks as on date</span><b>${pend}</b></div>
  </div>
  <div style="margin:20px 0"><div class="row" style="justify-content:space-between"><h2 style="margin:0">Payment calendar</h2>${monthDropdown()}</div>
  <div class="grid21" style="margin-top:14px">${calHtml}<div class="card daypanel" id="dayPanel">${calPanel(y,m,byDue,byPrep)}</div></div></div>
  <div class="grid2">
   <div><h2>What each account must hold</h2><p class="small mute">Unpaid this month per bank account, with receipts still expected into it.</p>
     ${banks.map(([k,v])=>`<div class="bar compact"><span>${esc(k)}</span><span class="num">${inrS(v.o)}${v.i?` <span style="color:var(--in)">+${inrS(v.i)}</span>`:''}</span></div>`).join('')||'<p class="mute">All settled.</p>'}
     <h2 style="margin-top:24px">Spend by category</h2><p class="small mute">Share of this month's scheduled payments. Variable bills count at their estimate.</p>
     ${pie(cats)}
   </div>
   <div>
     <div class="card n7box"><h2>Next 7 days</h2>
     <ul class="list n7scroll">${next.slice(0,14).map(o=>`<li class="rowclick" data-a="view" data-k="item:${esc(o.id)}"><span class="d">${dd(o.due)}</span><span class="t">${esc(o.it.name)}<small>${esc(o.it.bank||o.it.cat)}${o.prep&&o.it.dir==='out'?' · prepare by '+dd(o.prep):''}</small></span><span class="num">${o.it.dir==='task'?'':o.none?'<span class="pill">no est.</span>':inrS(o.left)}<br>${stPill(o)}</span><button class="sm" data-a="rec" data-k="${o.id}|${o.per}">${o.it.dir==='task'?'Done':'Record'}</button></li>`).join('')||'<li class="mute">Nothing due in the next 7 days.</li>'}</ul>
     ${next.length>14?`<p class="small"><a href="#calendar">${next.length-14} more in the calendar</a></p>`:''}</div>
     <h2 style="margin-top:24px">Insights</h2><ul class="list ins">${insights(O,out,inn).map(t=>`<li>${t}</li>`).join('')}</ul>
   </div>
  </div></div>`;
};
const PAL=[['#101418','#fff'],['#5c5c62','#fff'],['#18181b','#fff'],['#8a8a90','#fff'],['#b9b9bd','#101418'],['#dcdcde','#101418'],['#f0f0f1','#101418']];
function pie(cats){
  const L=cats.filter(c=>c[1]>0),tot=L.reduce((s,c)=>s+c[1],0);if(!tot)return'<p class="mute">No scheduled payments with an amount yet.</p>';
  let S2=L.slice(0,6);if(L.length>6)S2.push(['Other ('+(L.length-6)+')',L.slice(6).reduce((s,c)=>s+c[1],0)]);
  const R=100,C=110;let a=-Math.PI/2,paths='',labs='';
  S2.forEach(([k,v],i)=>{const f=v/tot,a2=a+f*2*Math.PI,[fill,tx]=PAL[i%PAL.length];
    if(f>=0.999)paths+=`<circle cx="${C}" cy="${C}" r="${R}" fill="${fill}"/>`;
    else paths+=`<path d="M${C},${C}L${(C+R*Math.cos(a)).toFixed(2)},${(C+R*Math.sin(a)).toFixed(2)}A${R},${R} 0 ${f>.5?1:0} 1 ${(C+R*Math.cos(a2)).toFixed(2)},${(C+R*Math.sin(a2)).toFixed(2)}Z" fill="${fill}" stroke="var(--bg)" stroke-width="1.5"><title>${esc(k)}: ${Math.round(f*100)}%</title></path>`;
    if(f>=0.06){const mm=(a+a2)/2;labs+=`<text x="${(C+R*.66*Math.cos(mm)).toFixed(1)}" y="${(C+R*.66*Math.sin(mm)+4).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="800" fill="${tx}">${Math.round(f*100)}%</text>`}
    a=a2});
  return`<div class="row" style="align-items:center;gap:20px"><svg viewBox="0 0 220 220" width="200" height="200" role="img" aria-label="Spend by category pie chart" style="flex:none">${paths}${labs}</svg>
  <div style="flex:1 1 200px">${S2.map(([k,v],i)=>`<div class="bar" style="grid-template-columns:14px 1fr auto auto"><i style="width:12px;height:12px;background:${PAL[i%PAL.length][0]}"></i><span>${esc(k)}</span><span class="num">${inrS(v)}</span><b class="num" style="min-width:3.2em">${(v/tot*100).toFixed(v/tot<0.01?1:0)}%</b></div>`).join('')}
  <div class="bar" style="grid-template-columns:14px 1fr auto auto;border-top:1px solid var(--line);margin-top:4px"><span></span><b>Total</b><b class="num">${inrS(tot)}</b><b class="num" style="min-width:3.2em">100%</b></div></div></div>`;
}
function insights(O,out,inn){
  const r=[],[y,m]=S.ym;
  const od=out.filter(o=>o.st==='overdue');if(od.length)r.push(`<b style="color:var(--bad)">${od.length} payment${od.length>1?'s are':' is'} overdue</b>: ${od.slice(0,3).map(o=>esc(o.it.name)).join(', ')}${od.length>3?'…':''}.`);
  const pt=O.filter(o=>o.it.dir==='out'&&o.prep&&o.st==='pending'&&o.prep<=addD(T,2)&&o.prep>=addD(T,-3));if(pt.length)r.push(`<b>${pt.length} cheque${pt.length>1?'s':''}/transfer${pt.length>1?'s':''} to prepare now</b> (${inrS(pt.reduce((s,o)=>s+o.left,0))}) for dues up to ${dd(pt[pt.length-1].due)}.`);
  const ne=out.filter(o=>o.none&&o.st!=='done');if(ne.length)r.push(`<b>${ne.length} variable bills have no estimate</b> (e.g. ${esc(ne[0].it.name)}). Record one month's actuals or set an estimate so the fund plan is complete.`);
  const tot=out.reduce((s,o)=>s+o.exp,0);
  if(out.length){const big=[...out].sort((a,b)=>b.exp-a.exp)[0];r.push(`Largest single outflow: <b>${esc(big.it.name)}</b> ${inrS(big.exp)} on ${dd(big.due)} (${Math.round(big.exp/Math.max(tot,1)*100)}% of the month).`)}
  const sIn=inn.reduce((s,o)=>s+o.exp,0);if(tot)r.push(`Expected rent receipts cover <b>${Math.round(sIn/tot*100)}%</b> of this month's scheduled payments.`);
  const sh=out.filter(o=>o.prep&&o.it.freq==='monthly'&&o.it.prep&&o.prep.getDate()!==Math.min(+o.it.prep,dim(y,m)));
  if(sh.length){const d=sh[0];r.push(`Prepare-by date moves to <b>${dd(d.prep)}</b> for ${sh.length} item${sh.length>1?'s':''} because the usual day falls on a Sunday or bank holiday.`)}
  const pm=m?[y,m-1]:[y-1,11];const PO=occ(...pm).filter(o=>o.it.dir==='out'&&o.est&&o.got>0);
  const jump=PO.filter(o=>{const e=expected(o.it,o.id).v;return e&&Math.abs(o.got-e)/e>0.25});if(jump.length)r.push(`${jump.length} variable bill${jump.length>1?'s':''} last month differed from the average by more than 25% (e.g. ${esc(jump[0].it.name)}: ${inrS(jump[0].got)}).`);
  const up=[];for(let k=0;k<3;k++){const yy=y+Math.floor((m+k)/12),mm=(m+k)%12;occ(yy,mm).filter(o=>o.it.freq!=='monthly'&&o.it.dir==='out'&&o.st!=='done'&&o.due>=T).forEach(o=>up.push(o))}
  if(up.length)r.push(`<b>${up.length} annual / periodic payments in the next 90 days</b> (${inrS(up.reduce((s,o)=>s+o.left,0))}): next is ${esc(up[0].it.name)} on ${dd(up[0].due)}.`);
  const soon=[];for(const it of Object.values(S.items)){if(it.status!=='active'||!it.meta)continue;const mm=it.meta;
    if(it.end){const g=days(T,pd(it.end));if(g>=0&&g<=60)soon.push(`${esc(it.name)} ends ${dd(pd(it.end))}`)}
    if(mm.nextinc){const g=days(T,pd(mm.nextinc));if(g>=0&&g<=30)soon.push(`${esc(it.name)} rent increment ${mm.esc?esc(mm.esc)+'% ':''}on ${dd(pd(mm.nextinc))}`)}
    if(mm.renew){const g=days(T,pd(mm.renew));if(g>=0&&g<=45)soon.push(`${esc(it.name)} renewal ${dd(pd(mm.renew))}`)}}
  if(soon.length)r.push(`<b>Coming up:</b> ${soon.slice(0,4).join('; ')}${soon.length>4?'…':''}.`);
  const rv=Object.values(S.items).filter(i=>i.status==='review').length;if(rv)r.push(`${rv} schedule entries are marked <a href="#schedule" data-a="rev">Needs review</a> and are left out of totals until you confirm them.`);
  return r.length?r:['All clear.'];
}
V.calendar=()=>{
  const[y,m]=S.ym;
  const{html,byDue,byPrep}=calGrid(y,m);
  return`<div class="wrap view"><div class="row" style="justify-content:space-between"><div class="row">${monthDropdown()}</div><span class="small mute">Totals show payments due · count. <span style="color:var(--in)">Grey</span> is money in. Hatched days are bank holidays.</span></div>
  <div style="margin-top:14px">${html}</div>
  <div class="card daypanel" id="dayPanel" style="margin-top:20px">${calPanel(y,m,byDue,byPrep)}</div></div>`;
};
function tbl(L){if(!L.length)return'<p class="mute small">Nothing scheduled.</p>';
  return`<div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Firm</th><th>Account · mode</th><th>Due</th><th class="num">Amount</th><th>Status</th><th></th></tr></thead><tbody>${L.map(o=>`<tr class="rowclick${o.st==='done'?' done':''}" data-a="view" data-k="item:${esc(o.id)}"><td>${esc(o.it.name)}${o.it.ref?`<br><span class="small mute">${esc(o.it.ref)}</span>`:''}</td><td>${esc(o.it.firm)}</td><td>${esc([o.it.bank,o.it.mode].filter(Boolean).join(' · '))}</td><td>${dd(o.due)}</td><td class="num">${o.it.dir==='task'?'':(o.it.dir==='in'?'+':'')+inr(o.exp)}${o.est&&o.it.dir!=='task'?`<br><span class="small mute">${esc(o.basis)}</span>`:''}</td><td>${stPill(o)}</td><td><button class="sm" type="button" data-a="rec" data-k="${o.id}|${o.per}">${o.it.dir==='task'?'Done':'Record'}</button></td></tr>`).join('')}</tbody></table></div>`}

function logTable(E){
  return`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>For</th><th>Mode · ref</th><th>Remarks</th><th class="num">Out</th><th class="num">In</th><th></th></tr></thead><tbody>${E.map(([k,l])=>{const it=S.items[l.item];return`<tr><td>${esc(l.date)}</td><td>${esc(it?it.name:l.desc||'Entry')} ${viewBtn('log',k,it?it.name:(l.desc||'Entry'))}${l.kind==='part'?' <span class="pill part">Part</span>':l.kind==='skip'?' <span class="pill">Skipped</span>':''}<br><span class="small mute">${esc([l.firm||it?.firm,l.bank||it?.bank,it?.cat||l.cat].filter(Boolean).join(' · '))}</span></td><td>${esc([l.mode,l.ref].filter(Boolean).join(' · '))}</td><td>${esc(l.rem)}</td><td class="num">${l.dir!=='in'&&l.amt?inr(l.amt):''}</td><td class="num" style="color:var(--in)">${l.dir==='in'&&l.amt?inr(l.amt):''}</td><td><button class="sm" type="button" data-a="editlog" data-k="${esc(k)}">Edit</button></td></tr>`}).join('')}</tbody></table></div>`}
const banksList=()=>`<datalist id="banks">${[...new Set([...Object.values(S.items).map(i=>i.bank),...brsBanks().map(b=>b.bank)].filter(Boolean))].sort().map(b=>`<option value="${esc(b)}">`).join('')}</datalist>`;

function bankDlg(id){
  if(!S.isAdmin)return;
  const b=id?brsBanks().find(x=>x.id===id):null;
  const v=b||{bank:'',branch:'',accNumber:'',accType:'Current',firm:'',odLimit:'',balance:0,balanceAsOf:ymd(T)};
  const firms=[...new Set(Object.values(S.items).map(i=>i.firm).filter(Boolean))].sort();
  const body=`<h2>${id?'Edit bank account':'Add bank account'}</h2>
  <div class="form">
  <label class="full">Bank<input name="bank" value="${esc(v.bank)}" required list="banks" placeholder="HDFC Bank, Karur Vysya Bank"></label>
  <label>Branch<input name="branch" value="${esc(v.branch)}" placeholder="Dabagardens, Jagadamba"></label>
  <label>Account number<input name="accNumber" value="${esc(v.accNumber)}" required></label>
  <label>Type<input name="accType" list="accTypes" value="${esc(v.accType)}"></label>
  <label>Firm<input name="firm" value="${esc(v.firm)}" list="firms" placeholder="Firm this account belongs to"></label>
  <label>OD / CC limit ₹<input type="number" step="0.01" name="odLimit" value="${esc(v.odLimit)}"></label>
  <label>Balance ₹ <span class="small mute">(closing figure — opening balances for any period are counted forward from this)</span><input type="number" step="0.01" name="balance" value="${esc(v.balance)}" required></label>
  <label>As of<input type="date" name="balanceAsOf" value="${esc(v.balanceAsOf)}" required></label>
  </div><datalist id="accTypes">${['Savings','Current','Overdraft (OD)','Cash Credit (CC)','Loan','Term Deposit'].map(t=>`<option value="${t}">`).join('')}</datalist><datalist id="firms">${firms.map(f=>`<option value="${esc(f)}">`).join('')}</datalist>${banksList()}`;
  openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto">Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(bt,fd)=>{
    const banks=[...brsBanks()];
    if(bt==='del')return confirmDel('this bank account',()=>saveSet({banks:banks.filter(x=>x.id!==id)}));
    const rec={id:id||'b'+Date.now().toString(36),bank:fd.bank,branch:fd.branch||'',accNumber:fd.accNumber,accType:fd.accType,firm:fd.firm,
      odLimit:fd.odLimit===''?null:+fd.odLimit,
      balance:+fd.balance||0,balanceAsOf:fd.balanceAsOf};
    const i=banks.findIndex(x=>x.id===rec.id);
    if(i>=0)banks[i]=rec;else banks.push(rec);
    await saveSet({banks});
  });
}
const BANK_TYPE_ORDER=['OD','CC','CA','SB','LN','TD'];
function brsBalancesTable(rows,from,to){
  const admin=S.isAdmin;
  if(!rows.length)return`<p class="mute">No bank accounts registered yet.${admin?' Add one from the <a href="#admin">Admin</a> tab.':''}</p>`;
  const fb=v=>v==null?'—':inr(v);
  const stmt=S.set.stmt||{};
  const sumOf=rs=>rs.reduce((a,r)=>({limit:a.limit+(r.limit||0),opening:a.opening+(r.openingBalance||0),used:a.used+r.usedAmount,closing:a.closing+(r.closingBalance||0)}),{limit:0,opening:0,used:0,closing:0});
  const grand=sumOf(rows);
  // Group by account type (OD / CA / …) so each type's accounts sit together under one merged Type
  // cell — one continuous table, no banner or subtotal rows. Closing = Opening − Used; Difference =
  // statement − closing (red if off).
  const groups={};rows.forEach(r=>{(groups[r.type]=groups[r.type]||[]).push(r)});
  const keys=Object.keys(groups).sort((a,b)=>{const ia=BANK_TYPE_ORDER.indexOf(a),ib=BANK_TYPE_ORDER.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b)});
  const grouped=keys.length>1;
  let n=0;
  const rowHtml=(r,typeCell=`<td>${esc(r.type)}</td>`)=>{n++;const saved=stmt[stmtKey(r.id,to)],diff=saved&&r.closingBalance!=null?saved.balance-r.closingBalance:null;
    return`<tr><td class="num mute">${n}</td><td><button type="button" class="acctbtn" data-a="brshist" data-k="${r.id}" title="View history of ${esc(r.bankFull)}"><b>${esc(r.bankFull)}</b> ${EYE}</button></td><td>${esc(r.firm)||'—'}</td>${typeCell}<td class="num">${esc(r.accountNo)}</td>
    <td class="num">${r.limit?inr(r.limit):'—'}</td><td class="num">${fb(r.openingBalance)}</td><td class="num">${r.usedAmount?inr(r.usedAmount):'—'}</td><td class="num">${r.odTillDateUsed!=null?inr(r.odTillDateUsed):'—'}</td>
    <td class="num">${saved?`${inr(saved.balance)}${saved.by||saved.notedAt?`<br><span class="small mute">${esc(saved.by||'')}${saved.by&&saved.notedAt?' · ':''}${saved.notedAt?fmtTs(saved.notedAt):''}</span>`:''}`:'—'}</td>
    <td class="num"><b>${fb(r.closingBalance)}</b></td>
    <td class="num">${diff==null?'—':diff===0?'<span class="pill ok">Reconciled</span>':`<b style="color:var(--bad)">Off by ${inr(Math.abs(diff))}</b>`}</td></tr>`};
  const totalRow=(label,s,cls)=>`<tr${cls?` class="${cls}"`:''}><td></td><td colspan="4"><b>${esc(label)}</b></td><td class="num">${s.limit?inr(s.limit):'—'}</td><td class="num">${inr(s.opening)}</td><td class="num">${inr(s.used)}</td><td></td><td></td><td class="num"><b>${inr(s.closing)}</b></td><td></td></tr>`;
  const bodyRows=grouped
    ? keys.map(k=>groups[k].map((r,i)=>rowHtml(r,i?'':`<td class="grpcell" rowspan="${groups[k].length}"><b>${esc(k)}</b></td>`)).join('')).join('')
    : rows.map(r=>rowHtml(r)).join('');
  return`<div class="scroll"><table class="stack brsbal"><thead><tr><th>S. No.</th><th>Bank</th><th>Firm</th><th>Type</th><th>Account No.</th><th class="num">Limit</th><th class="num">Opening balance</th><th class="num">Used amount</th><th class="num">OD till date used amount</th><th class="num">Balance as per statement</th><th class="num">Closing balance</th><th class="num">Difference</th></tr></thead>
  <tbody>${bodyRows}</tbody>
  <tfoot>${totalRow('GRAND TOTAL',grand)}</tfoot>
  </table></div>`;
}
function brsBalancesNote(from,to){
  return`<p class="small mute" style="padding:8px 2px">Opening is each account's close on ${dd(pd(dayBefore(from)))}; closing adds every booked entry up to ${dd(pd(to))} — "—" means that date is before the account's balance-as-of anchor, so nothing is tracked yet.${S.canEdit?' Use <b>Statement balances</b> above to enter each account\'s figure from the bank statement — the Difference column then flags any mismatch.':''}</p>`;
}
function brsDayTable(rows,opening,t){
  if(!rows.length)return'<p class="mute">Nothing booked against a bank account in this range.</p>';
  const running=withRunningBalance(rows,opening??0);
  return`<div class="scroll"><table class="stack"><thead><tr><th>S. No.</th><th>Cheque Date</th><th>Account No.</th><th>Type</th><th>Firm</th><th>Bank</th><th>Cheque No.</th><th>Party Name</th><th class="num">Amount In</th><th class="num">Amount Out</th>${opening!=null?'<th class="num">Balance</th>':''}<th>Narration</th><th>Remarks</th></tr></thead>
  <tbody>${running.map((r,i)=>`<tr><td class="num mute">${i+1}</td><td>${esc(r.date)}</td><td class="num">${esc(r.accountTail)}</td><td>${esc(r.type)}</td><td>${esc(r.firm)}</td><td><b>${esc(r.bank)}</b></td><td>${esc(r.chequeNo)}</td><td>${esc(r.partyName)}</td>
  <td class="num" style="color:var(--in)">${r.amountIn?inr(r.amountIn):''}</td><td class="num">${r.amountOut?inr(r.amountOut):''}</td>${opening!=null?`<td class="num">${inr(r.balance)}</td>`:''}<td class="small mute">${esc(r.narration)}</td><td class="small mute">${esc(r.remarks)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td></td><td><b>TOTAL · ${rows.length} ${rows.length===1?'entry':'entries'}</b></td><td></td><td></td><td></td><td></td><td></td><td></td><td class="num" style="color:var(--in)"><b>${inr(t.totalIn)}</b></td><td class="num"><b>${inr(t.totalOut)}</b></td>${opening!=null?`<td class="num"><b>${inr((opening||0)+t.net)}</b></td>`:''}<td></td><td></td></tr></tfoot>
  </table></div>`;
}
/** Export the BRS view exactly as it is on screen (current tab + account + period) to a CSV the
 *  user saves into their Drive folder — opens as a spreadsheet. The daily pg_dump→Drive backup is
 *  separate and automatic; this is an on-demand readable copy of the chosen slice. */
function brsCsv(){
  const br=S.brs,banks=brsBanks(),todayIso=ymd(T);
  const ranged=br.sheet==='day'||br.sheet==='periodic';
  const from=ranged?br.from:todayIso,to=ranged?br.to:todayIso;
  const q=s=>`"${String(s==null?'':s).replace(/"/g,'""')}"`;
  const title={all:'All Bank Balances',odca:'OD / CA Balances',day:'Day Bank Statement',periodic:'Periodic Statement'}[br.sheet];
  const rangeLbl=from===to?('as on '+to):(from+' to '+to);
  let grid=[],fname='';
  if(ranged){
    const bank=banks.find(b=>b.id===br.bankId),single=br.bankId!=='all';
    const dayRows=brsDayRows({from,to,bankAccountId:single?br.bankId:undefined});
    const opening=single&&bank?balanceAt(bank,brsEntries(),dayBefore(from)):null;
    const running=withRunningBalance(dayRows,opening??0),t=brsTotals(dayRows);
    const hb=opening!=null;
    grid.push(['S.No','Cheque Date','Account No.','Type','Firm','Bank','Cheque No.','Party Name','Amount In','Amount Out',...(hb?['Balance']:[]),'Narration','Remarks']);
    running.forEach((r,i)=>grid.push([i+1,r.date,r.accountTail,r.type,r.firm,r.bank,r.chequeNo,r.partyName,r.amountIn||'',r.amountOut||'',...(hb?[r.balance]:[]),r.narration,r.remarks]));
    grid.push(['','TOTAL','','','','','','',t.totalIn,t.totalOut,...(hb?[(opening||0)+t.net]:[]),'','']);
    fname='PayDesk-'+(br.sheet==='day'?'day':'periodic')+'-'+from+(from!==to?'_to_'+to:'');
  }else{
    let bal=brsBalances(from,to);if(br.sheet==='odca')bal=bal.filter(r=>r.type==='OD'||r.type==='CA');
    const stmt=S.set.stmt||{};
    grid.push(['S.No','Bank','Firm','Type','Account No.','Limit','Opening balance','Used amount','OD till date used amount','Balance as per statement','Closing balance','Difference']);
    bal.forEach((r,i)=>{const saved=stmt[stmtKey(r.id,to)];const diff=saved&&r.closingBalance!=null?saved.balance-r.closingBalance:'';grid.push([i+1,r.bankFull,r.firm,r.type,r.accountNo,r.limit??'',r.openingBalance??'',r.usedAmount,r.odTillDateUsed??'',saved?saved.balance:'',r.closingBalance??'',diff]);});
    const g=bal.reduce((a,r)=>({limit:a.limit+(r.limit||0),opening:a.opening+(r.openingBalance||0),used:a.used+r.usedAmount,closing:a.closing+(r.closingBalance||0)}),{limit:0,opening:0,used:0,closing:0});
    grid.push(['','GRAND TOTAL','','','',g.limit,g.opening,g.used,'','',g.closing,'']);
    fname='PayDesk-balances-'+to;
  }
  const csv='PayDesk — '+title+' ('+rangeLbl+')\r\n\r\n'+grid.map(row=>row.map(q).join(',')).join('\r\n');
  saveFile('﻿'+csv,fname+'.csv','text/csv;charset=utf-8');
  banner('Sheet downloaded — save it to your Drive folder.');setTimeout(()=>banner(''),4000);
}
/** One account's full history as a running register — opened from a BRS balance row. Counts forward
 *  from the balance-as-of anchor, so the last Balance equals the account's current closing figure. */
function brsHist(bankId){
  const b=brsBanks().find(x=>x.id===bankId);if(!b)return;
  const f=brsFacts(b),rows=brsDayRows({bankAccountId:bankId}).filter(r=>!b.balanceAsOf||r.date>b.balanceAsOf);
  const running=withRunningBalance(rows,+b.balance||0),closing=balanceAt(b,brsEntries(),ymd(T));
  const tin=rows.reduce((s,r)=>s+r.amountIn,0),tout=rows.reduce((s,r)=>s+r.amountOut,0);
  const body=`<h2>${esc(b.bank)} · ${esc(f.accountTail||b.accNumber)}</h2>
  <p class="small mute">${esc(b.accType)}${b.firm?' · '+esc(b.firm):''} · opened at ${inr(b.balance)} as of ${esc(b.balanceAsOf)}${closing!=null?` · now <b>${inr(closing)}</b>`:''}</p>
  ${rows.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Party</th><th>Cheque / ref</th><th class="num">In</th><th class="num">Out</th><th class="num">Balance</th></tr></thead>
  <tbody>${running.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.partyName)}</td><td>${esc(r.chequeNo)}</td><td class="num" style="color:var(--in)">${r.amountIn?inr(r.amountIn):''}</td><td class="num">${r.amountOut?inr(r.amountOut):''}</td><td class="num">${inr(r.balance)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td><b>${rows.length} ${rows.length===1?'entry':'entries'}</b></td><td></td><td></td><td class="num" style="color:var(--in)"><b>${inr(tin)}</b></td><td class="num"><b>${inr(tout)}</b></td><td class="num"><b>${inr((+b.balance||0)+tin-tout)}</b></td></tr></tfoot></table></div>`
  :'<p class="mute">No entries recorded against this account yet.</p>'}`;
  openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{});
}
/** Manual "balance as per statement" entry, per account, as of `to`. One centred popup so the figure
 *  has a clear home; editable by admin and uploaders; each save stamps who + when for traceability.
 *  Difference vs our closing updates live as you type. */
function stmtDlg(to){
  if(!S.canEdit)return;
  // Our own closing figure and the difference are reconciliation info — Admins see them here, but a
  // non-Admin enters the bank's figure "blind" (just the statement balance), so they don't anchor to us.
  const showClose=S.isAdmin;
  const bal=brsBalances(to,to),stmt=S.set.stmt||{},banksById=Object.fromEntries(brsBanks().map(b=>[b.id,b]));
  if(!bal.length){openDlg('<h2>Balance as per statement</h2><p class="mute">No bank accounts registered yet.</p>','<button value="cancel" class="pri">Close</button>',async()=>{},{mid:true});return}
  const row=r=>{const saved=stmt[stmtKey(r.id,to)],sv=saved?saved.balance:'',cl=r.closingBalance!=null?r.closingBalance:'',diff=saved&&r.closingBalance!=null?saved.balance-r.closingBalance:null,branch=banksById[r.id]?.branch||'';
    return`<tr><td><b>${esc(r.bankFull)}</b></td><td>${esc(branch)||'—'}</td><td>${esc(r.firm)||'—'}</td><td>${esc(r.type)||'—'}</td><td class="num">${esc(r.accountNo)}</td>
    ${showClose?`<td class="num">${r.closingBalance!=null?inr(r.closingBalance):'—'}</td>`:''}
    <td class="num"><input type="number" step="0.01" class="stmtInput" data-bank="${r.id}" data-closing="${cl}" value="${sv}" placeholder="As per bank" style="width:140px;text-align:right"></td>
    ${showClose?`<td class="num stmtDiff">${diff==null?'<span class="mute">—</span>':diff===0?'<span class="pill ok">Reconciled</span>':`<b style="color:var(--bad)">Off by ${inr(Math.abs(diff))}</b>`}</td>`:''}
    <td class="small mute">${saved&&saved.by?esc(saved.by):'—'}${saved&&saved.notedAt?'<br>'+fmtTs(saved.notedAt):''}</td></tr>`};
  const body=`<h2>Balance as per statement</h2>
  <p class="small mute">Enter each account's closing balance from the bank's own statement as on <b>${dd(pd(to))}</b>.${showClose?' The Difference (statement − our closing) updates as you type.':''} Saved with your name and time, and reflected in All Bank Balances.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Bank</th><th>Branch</th><th>Firm</th><th>Type</th><th>Account No.</th>${showClose?'<th class="num">Our closing</th>':''}<th class="num">As per statement</th>${showClose?'<th class="num">Difference</th>':''}<th>Last entered</th></tr></thead>
  <tbody>${bal.map(row).join('')}</tbody></table></div>`;
  openDlg(body,`<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save balances</button>`,async b=>{
    if(b!=='save')return;
    const stmt={...(S.set.stmt||{})};
    dlg.querySelectorAll('.stmtInput').forEach(inp=>{const key=stmtKey(inp.dataset.bank,to),val=inp.value.trim();if(val==='')delete stmt[key];else stmt[key]={balance:+val,notedAt:new Date().toISOString(),by:S.me||''}});
    await saveSet({stmt});
    toast('Statement balances saved.');
  },{mid:true,wide:true});
}
const BRS_TABS=[['all','All'],['odca','OD/CA'],['day','Day statement'],['periodic','Periodic statement']];
const BRS_PERIODS=[['today','Today'],['tw','This week'],['tm','This month'],['lm','Last month'],['tfy','This FY'],['lfy','Last FY'],['custom','Custom range…']];
V.brs=()=>{
  const br=S.brs,banks=brsBanks(),todayIso=ymd(T);
  // All / OD-CA are always today's snapshot; Day and Periodic run on the chosen range.
  const ranged=br.sheet==='day'||br.sheet==='periodic';
  const from=ranged?br.from:todayIso,to=ranged?br.to:todayIso;
  const dayRows=brsDayRows({from,to,bankAccountId:br.bankId==='all'?undefined:br.bankId});
  let bal=brsBalances(from,to);
  if(br.sheet==='odca')bal=bal.filter(r=>r.type==='OD'||r.type==='CA');
  const t=brsTotals(dayRows);
  const netAll=bal.reduce((s,r)=>s+r.closingBalance,0),overdrawn=bal.filter(r=>r.closingBalance<0).length;
  const bank=banks.find(b=>b.id===br.bankId);
  const openingForDay=bank?balanceAt(bank,brsEntries(),dayBefore(from)):null;
  const title={all:'All Bank Balances',odca:'OD / CA Balances',day:'Day Bank Statement',periodic:'Periodic Statement'}[br.sheet];
  return`<div class="wrap view">
  <div class="row" style="justify-content:space-between"><h1 style="margin:0">BRS</h1><div class="row"><button class="pri" type="button" data-a="rec" data-bank="${esc(bank?bank.bank:'')}">+ Add entry</button></div></div>
  <div class="kpis" style="margin-top:12px">
   <div class="kpi"><span>In this range</span><b style="color:var(--in)">${inrS(t.totalIn)}</b></div>
   <div class="kpi"><span>Out this range</span><b>${inrS(t.totalOut)}</b></div>
   <div class="kpi"><span>Net movement</span><b${t.net<0?' style="color:var(--bad)"':''}>${inrS(t.net)}</b></div>
   <div class="kpi"><span>Across all banks</span><b${overdrawn?' style="color:var(--bad)"':''}>${inrS(netAll)}</b></div>
  </div>
  ${(()=>{const showDates=br.sheet==='day'||(br.sheet==='periodic'&&br.period==='custom');return`<div class="brsbar">
   <div class="chips">${BRS_TABS.map(([k,l])=>`<button type="button" class="sm${br.sheet===k?' on':''}" data-a="brssheet" data-k="${k}">${l}</button>`).join('')}</div>
   <select id="brsBank" aria-label="Bank account"><option value="all">All bank accounts</option>${banks.map(b=>`<option value="${b.id}"${br.bankId===b.id?' selected':''}>${esc(b.bank)} · ${esc((b.accNumber||'').slice(-4))}</option>`).join('')}</select>
   ${br.sheet==='periodic'?`<select id="brsPeriodSel" aria-label="Period">${BRS_PERIODS.map(([k,l])=>`<option value="${k}"${br.period===k?' selected':''}>${l}</option>`).join('')}</select>`:''}
   ${showDates?`<input type="date" id="brsFrom" value="${esc(br.from)}" max="${esc(br.to)}" aria-label="From"><span class="small mute">to</span><input type="date" id="brsTo" value="${esc(br.to)}" min="${esc(br.from)}" aria-label="To"><button class="sm" type="button" data-a="brstoday">Today</button>`:''}
   ${!ranged&&S.canEdit?`<button class="pri sm" type="button" data-a="stmtdlg" data-to="${esc(to)}" style="margin-left:auto">Balance as per statement</button>`:''}
  </div>`})()}
  <div class="card" style="padding:0">
   <div class="row" style="justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line)">
    <div class="row" style="gap:10px"><h2 style="margin:0">${title}</h2><span class="small mute num">${from===to?'as on '+dd(pd(to)):dd(pd(from))+' — '+dd(pd(to))}${br.sheet==='day'&&bank?' · '+esc(bank.bank)+' '+esc((bank.accNumber||'').slice(-4)):''}</span></div>
    <div class="row" style="gap:8px"><button class="sm" type="button" data-a="export">Export sheet</button><button class="sm" type="button" data-a="print">Print</button></div>
   </div>
   <div id="brsPrint">${br.sheet==='day'?brsDayTable(dayRows,br.bankId==='all'?null:openingForDay,t):brsBalancesTable(bal,from,to)}</div>
  </div>${banks.length?`<p class="small mute" style="margin-top:8px">${banks.length} account${banks.length!==1?'s':''} registered.</p>`:''}
  </div>`;
};

const detailLabel=i=>[i.ref,i.bank].filter(Boolean).join(' · ');
V.schedule=()=>{
  const f=S.f,all=Object.entries(S.items);
  const cats=[...new Set(all.map(([,i])=>i.cat))].sort(),firms=[...new Set(all.map(([,i])=>i.firm).filter(Boolean))].sort();
  const details=f.cat?[...new Set(all.filter(([,i])=>i.cat===f.cat).map(([,i])=>detailLabel(i)).filter(Boolean))].sort():[];
  const q=f.q.toLowerCase(),L=all.filter(([,i])=>(!f.cat||i.cat===f.cat)&&(!f.detail||detailLabel(i)===f.detail)&&(!f.firm||i.firm===f.firm)&&(!f.dir||i.dir===f.dir)&&(!f.st||i.status===f.st)&&(!q||[i.name,i.party,i.ref,i.bank,i.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>a[1].cat.localeCompare(b[1].cat)||(+a[1].due)-(+b[1].due));
  const fq={monthly:'Monthly',yearly:'Yearly',quarterly:'Quarterly',halfyearly:'Half-yearly'};
  return`<div class="wrap view"><div class="row" style="justify-content:space-between"><h1 style="margin:0">Master</h1><button class="pri" data-a="newitem">+ Add entry</button></div>
  <p class="mute">${all.length} entries · ${all.filter(([,i])=>i.status==='active').length} active · ${all.filter(([,i])=>i.status==='review').length} need review${all.some(([,i])=>i.status==='delete')?` · ${all.filter(([,i])=>i.status==='delete').length} pending deletion`:''}. Only active entries count in the dashboard and calendar.</p>
  <div class="chips" style="margin:14px 0 4px">${['',...cats].map(c=>`<button type="button" class="sm${f.cat===c?' on':''}" data-a="fcat" data-k="${esc(c)}">${c===''?'All':esc(c)}</button>`).join('')}</div>
  <div class="form" style="margin:10px 0"><label>Search<input id="fq" value="${esc(f.q)}" placeholder="Name, payee, account, ref…"></label>
  <label>Firm<input id="ffirm" list="ffirmList" value="${esc(f.firm)}" placeholder="All"></label><datalist id="ffirmList">${firms.map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  <label>Type<select id="fdir"><option value="">All</option><option value="out"${f.dir==='out'?' selected':''}>Payment</option><option value="in"${f.dir==='in'?' selected':''}>Receipt</option><option value="task"${f.dir==='task'?' selected':''}>Follow-up</option></select></label>
  <label>Status<select id="fst"><option value="">All</option><option value="active"${f.st==='active'?' selected':''}>Active</option><option value="review"${f.st==='review'?' selected':''}>Needs review</option><option value="delete"${f.st==='delete'?' selected':''}>Pending deletion</option><option value="closed"${f.st==='closed'?' selected':''}>Closed</option></select></label>
  ${details.length?`<label>${esc(f.cat)} no. / account<select id="fdetail"><option value="">All</option>${details.map(d=>`<option value="${esc(d)}"${f.detail===d?' selected':''}>${esc(d)}</option>`).join('')}</select></label>`:''}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Category</th><th>Firm</th><th>Account · mode</th><th>Due</th><th class="num">Amount</th><th></th></tr></thead><tbody>
  ${L.map(([id,i])=>`<tr class="rowclick" data-a="view" data-k="item:${esc(id)}"><td><b>${esc(i.name)}</b>${i.status!=='active'?` <span class="pill rev">${i.status==='review'?'Needs review':i.status==='delete'?'Pending deletion':'Closed'}</span>`:''}${i.party?`<br><span class="small mute">${esc(i.party)}</span>`:''}${i.ref?`<br><span class="small mute">${esc(i.ref)}</span>`:''}</td><td>${esc(i.cat)}${i.dir==='in'?' <span class="pill in">In</span>':''}</td><td>${esc(i.firm)}</td><td>${esc([i.bank,i.mode].filter(Boolean).join(' · '))}</td><td>${i.freq==='monthly'?'Day '+esc(i.due):esc(fq[i.freq]||i.freq)+': '+esc(i.due)+' '+(i.months||[]).map(x=>MN[x-1]?.slice(0,3)).join(', ')}${i.prep&&i.freq==='monthly'&&i.dir==='out'?`<br><span class="small mute">prepare ${esc(i.prep)}</span>`:''}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):i.dir==='task'?'':`<span class="small mute">As per bill${i.est?'<br>est. '+inr(i.est):''}</span>`}</td><td><button class="sm" type="button" data-a="view" data-k="item:${id}">View</button> <button class="sm" type="button" data-a="edititem" data-k="${id}">Edit</button></td></tr>`).join('')}</tbody></table></div></div>`;
};

V.setup=()=>{
  const H=[...(S.set.holidays||[])].sort((a,b)=>a.date.localeCompare(b.date));
  return`<div class="wrap view"><h1>Holidays &amp; settings</h1><p class="mute">The sheet's rule: if a date falls on a Sunday or holiday, prepare one working day before. These settings drive that rule everywhere.</p>
  <div class="grid2"><div><h2>Bank holidays</h2><form class="row" id="holF"><label style="flex:1 1 140px">Date<input type="date" name="date" required></label><label style="flex:2 1 200px">Name<input name="name" placeholder="Sankranti"></label><button class="pri" style="align-self:flex-end">Add</button></form>
  <ul class="list" style="margin-top:10px">${H.map(h=>`<li><span class="d" style="width:auto">${esc(h.date)}</span><span class="t">${esc(h.name)}</span><button class="sm" type="button" data-a="delhol" data-k="${esc(h.date)}">Remove</button></li>`).join('')||'<li class="mute">No holidays added. Sundays are always treated as holidays.</li>'}</ul></div>
  <div><h2>Rules</h2><form id="setF" class="form" style="grid-template-columns:1fr">
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" name="sat24" style="width:22px;min-height:22px"${S.set.sat24?' checked':''}> Treat 2nd and 4th Saturdays as bank holidays</label>
  <label>Buffer on variable bills (%)<input type="number" name="buffer" min="0" max="100" value="${+S.set.buffer||0}"></label>
  <label>Prepare annual / periodic payments this many days early<input type="number" name="lead" min="0" max="60" value="${+S.set.lead||7}"></label>
  <p><button class="pri">Save settings</button></p></form>
  <h2 style="margin-top:20px">Data</h2><p class="small mute">Copy everything (schedule, payment log, settings) as JSON for a backup.</p><button class="sm" data-a="json">Copy backup JSON</button></div></div></div>`;
};

/** Admin-only: the bank accounts behind BRS. BRS itself stays pure read-only visualisation —
 *  every add / edit / delete of an account, and its balance-as-of anchor, happens here instead. */
V.admin=()=>{
  const banks=brsBanks();
  const pendingEdit=Object.entries(S.items).filter(([,i])=>i.status==='review');
  const pendingDel=Object.entries(S.items).filter(([,i])=>i.status==='delete');
  const pending=pendingEdit.length+pendingDel.length;
  const tab=({accounts:1,needs:1,sync:1}[S.admTab]?S.admTab:'accounts');
  const TABS=[['accounts','Bank accounts'],['needs','Needs approval',pending],['sync','Sync & backup']];

  const accountsBlock=`<p class="mute">Bank accounts behind BRS. Add one here, set its balance as of a date, and BRS counts every entry against it forward from there.</p>
  ${banks.length?`<div class="scroll"><table class="stack"><thead><tr><th>Bank</th><th>Account No.</th><th>Type</th><th>Firm</th><th class="num">OD/CC limit</th><th class="num">Balance</th><th>As of</th><th></th></tr></thead>
  <tbody>${banks.map(b=>`<tr><td><b>${esc(b.bank)}</b></td><td class="num">${esc(b.accNumber)}</td><td>${esc(b.accType)}</td><td>${esc(b.firm)||'—'}</td><td class="num">${b.odLimit?inr(b.odLimit):'—'}</td><td class="num">${inr(b.balance)}</td><td>${esc(b.balanceAsOf)}</td><td><button class="sm" type="button" data-a="editbank" data-k="${b.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="mute">No bank accounts yet. Add one to start tracking it on BRS.</p>'}`;

  const needsBlock=pending?`<div class="card" style="margin:16px 0 0"><p class="small mute" style="margin:0 0 10px">Changes submitted on the Master page by a non-Admin.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Firm</th><th class="num">Amount</th><th>Requested</th><th>Submitted</th><th></th></tr></thead><tbody>
  ${pendingEdit.map(([id,i])=>`<tr><td><b>${esc(i.name)}</b></td><td>${esc(i.firm)}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):'—'}</td><td>New / edit</td><td>${i.hist&&i.hist.length?dd(new Date(i.hist[i.hist.length-1].at)):''}</td><td><button class="sm" type="button" data-a="view" data-k="item:${id}">View</button> <button class="sm" type="button" data-a="edititem" data-k="${id}">Edit</button></td></tr>`).join('')}
  ${pendingDel.map(([id,i])=>`<tr><td><b>${esc(i.name)}</b></td><td>${esc(i.firm)}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):'—'}</td><td>Delete</td><td>${i.hist&&i.hist.length?dd(new Date(i.hist[i.hist.length-1].at)):''}</td><td><button class="sm" type="button" data-a="approvedel" data-k="${id}">Delete</button> <button class="sm" type="button" data-a="rejectdel" data-k="${id}">Restore</button></td></tr>`).join('')}
  </tbody></table></div></div>`:'<p class="mute" style="margin-top:16px">No Master-page changes are waiting for approval.</p>';

  const syncBlock=`${(()=>{const cs=S.contactSync;return`<div class="card" style="margin:16px 0 0"><h2 style="margin:0 0 4px">Contact Master sync</h2>
  <p class="small mute">Parties from TenderDocs, FinancialDocs, PayDesk and the Contact Master are cached here for the pickers (name/party fields). It refreshes automatically once a day. ${cs===undefined?'Checking…':cs===null?'Status unavailable.':cs.configured?`<b>${cs.count}</b> contact${cs.count===1?'':'s'} cached${cs.lastSynced?' · last synced '+new Date(cs.lastSynced).toLocaleString():' · not synced yet'}${cs.lastError?' · last error: '+esc(cs.lastError):''}`:'Sync key not configured — set <code>MyHe__ContactSyncKey</code> on the server.'}</p>
  ${cs&&cs.configured?`<button class="sm" type="button" data-a="syncnow"${cs.syncing?' disabled':''}>${cs.syncing?'Syncing…':'Sync now'}</button>`:''}</div>`})()}
  <div class="card" style="margin:16px 0 0"><h2 style="margin:0 0 4px">Monthly backup</h2>
  <p class="small mute">Download a month pack — the bank reconciliation sheet, the day-wise entries and the full register for the month, as one printable HTML file to keep in your Drive folder. A daily end-of-day copy is also pushed to Drive automatically once the server backup is configured.</p>
  <div class="row" style="gap:8px;align-items:center"><input type="month" id="packMonth" value="${new Date().toISOString().slice(0,7)}" style="width:auto;min-width:160px"><button class="pri sm" type="button" data-a="monthpack">Download month pack</button></div></div>`;

  const body={accounts:accountsBlock,needs:needsBlock,sync:syncBlock}[tab];
  return`<div class="wrap view"><div class="row" style="justify-content:space-between"><h1 style="margin:0">Admin</h1>${tab==='accounts'?'<button class="pri" type="button" data-a="addbank">+ Bank account</button>':''}</div>
  <div class="chips" style="margin:14px 0 4px">${TABS.map(([k,l,n])=>`<button type="button" class="sm${tab===k?' on':''}" data-a="admtab" data-k="${k}">${l}${n?` <span class="pill rev">${n}</span>`:''}</button>`).join('')}</div>
  ${body}
  </div>`;
};

/* ---------- dialogs ---------- */
const dlg=$('#dlg');let onSave=null;
dlg.addEventListener('close',()=>dlg.classList.remove('show'),sig);
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()},sig);
function openDlg(body,ft,save,opts){$('#dlgBody').innerHTML=body;$('#dlgFt').innerHTML=ft;$('#dlgErr').classList.add('hide');onSave=save;dlg.classList.toggle('mid',!!(opts&&opts.mid));dlg.classList.toggle('wide',!!(opts&&opts.wide));if(!dlg.open){dlg.showModal();requestAnimationFrame(()=>dlg.classList.add('show'))}}
/* In-dialog red error line (the app banner sits behind the modal backdrop, so it was invisible
 * while a dialog was open). */
function dlgErr(t){const e=$('#dlgErr');if(!e)return;e.textContent=t;e.classList.remove('hide')}
/* Small, semi-transparent bottom toast for quick confirmations ("Sent for approval", "Saved") —
 * replaces the old full-screen success panel. Auto-dismisses; one at a time. */
let toastT;function toast(msg){const el=$('#wdToast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),3500);notify(msg,'ok')}
/* Push an alert to the top-bar bell (lives in the React shell, left of the user icon). Fire-and-forget. */
function notify(msg,kind){try{window.dispatchEvent(new CustomEvent('workdesk:alert',{detail:{msg,kind:kind||'info',at:Date.now(),by:S.me||''}}))}catch(e){}}
$('#dlgForm').addEventListener('submit',async e=>{const v=e.submitter&&e.submitter.value;if(v==='cancel'||!onSave)return;e.preventDefault();const fd=Object.fromEntries(new FormData(e.target));const ok=await onSave(v,fd);if(ok!==false)dlg.close()},sig);
function recDlg(key,date,logId,presetBank){
  let l=logId?{...S.logs[logId]}:null,it=null,o=null;
  if(key){const[id,p]=key.split('|');it=S.items[id];const[yy,mm]=p.split('-').map(Number);o=occ(yy,mm-1).find(x=>x.id===id)}
  if(l&&l.item){it=S.items[l.item]}
  const cur=occ(...S.ym).filter(x=>x.it.dir!=='task'||key);
  const sel=l?l.item||'':o?o.id:'';
  const v=l||{date:date||ymd(T),dir:it?.dir==='in'?'in':'out',amt:o?Math.round(o.left*100)/100||'':'',mode:it?.mode||'',bank:it?.bank||presetBank||'',kind:'paid',per:o?.per||per(...S.ym)};
  const vIn=v.dir==='in'?(v.amt??''):'',vOut=v.dir==='in'?'':(v.amt??'');
  const body=`<h2>${logId?'Edit entry':o?esc(o.it.name):'Record payment'}</h2>${o?`<p class="small mute">${esc(o.it.cat)} · due ${dd(o.due)} · expected ${o.it.dir==='task'?'—':inr(o.exp)}${o.got?' · already recorded '+inr(o.got):''}${o.it.notes?'<br>'+esc(o.it.notes):''}</p>`:''}
  <div class="form">${!o&&!(l&&l.item)?`<label class="full">Party<input name="desc" list="descList" value="${esc(v.desc)}" placeholder="Start typing to search Contact Master…"></label>`:''}
  <input type="hidden" name="item" value="${esc(sel)}">${!o&&!(l&&l.item)?`<p class="small mute full" style="margin:-4px 0 0">One-off entry. To record against a scheduled item, use its <b>Record</b> button on the Dashboard or Master.</p>`:''}
  <label>Date<input type="date" name="date" value="${esc(v.date)}" required></label><label>For month<input type="month" name="per" value="${esc(v.per)}"></label>
  <label>Amount In ₹<input type="number" step="0.01" name="in" value="${esc(vIn)}" placeholder="0" style="text-align:right"></label>
  <label>Amount Out ₹<input type="number" step="0.01" name="out" value="${esc(vOut)}" placeholder="0" style="text-align:right"></label>
  <label>Status<select name="kind"><option value="paid"${v.kind==='paid'?' selected':''}>Paid / received in full</option><option value="part"${v.kind==='part'?' selected':''}>Part payment</option><option value="skip"${v.kind==='skip'?' selected':''}>Not payable this month</option></select></label>
  <label>Mode<input name="mode" list="modes" value="${esc(v.mode)}"></label><label>Account${bankSelect('recBank',v.bank)}</label><label>Cheque no. / UTR<input name="ref" value="${esc(v.ref)}"></label>
  <div class="full small mute" id="bankDetail" style="margin:-2px 0 0">${bankDetail(v.bank)}</div>
  <label class="full">Narration<input name="narration" value="${esc(v.narration)}" placeholder="e.g. Being internal transfer from 1778 A/c to 6299 A/c via RTGS"></label>
  <label class="full">Remarks<textarea name="rem" rows="2">${esc(v.rem)}</textarea></label></div>
  <datalist id="modes">${['Cheque','NEFT','RTGS','UPI','IMPS','SI','Autodebit','Online','Cash','Card'].map(x=>`<option value="${x}">`).join('')}</datalist><datalist id="descList"></datalist>`;
  openDlg(body,`${logId?'<button value="del" class="sm" style="margin-right:auto">Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(b,fd)=>{
    if(b==='del'){return confirmDel('this entry',()=>wr('logs',logId,null))}
    const out=+fd.out||0,inn=+fd.in||0;
    if(out>0&&inn>0){alertMsg('Enter an amount in either Amount Out or Amount In — not both.');return false}
    const dir=inn>0?'in':'out',amt=inn>0?inn:out;
    const d={item:fd.item||'',date:fd.date,per:fd.per||fd.date.slice(0,7),dir,amt,kind:fd.kind,mode:fd.mode,bank:fd.bank,bankId:bankFor(fd.bank)?.id||l?.bankId||'',ref:fd.ref,rem:fd.rem,narration:fd.narration||'',desc:fd.desc||l?.desc||'',ts:l?.ts||Date.now(),by:l?.by||S.me||''};
    if(!d.item&&!d.desc){alertMsg('Add a description for a one-off entry.');return false}
    // No approval queue — every saved entry counts in BRS straight away. `by` keeps who entered it.
    await wr('logs',logId||null,d);
    toast('Entry saved.');
  },{mid:true});loadParties();
}
const CATS={
 'Credit Cards':{dir:'out',due:5,prep:1,mode:'Online',var:1,party:'Card issuer (bank)',name:m=>[m.issuer||'Credit Card',m.holder&&'('+m.holder+')',m.last4&&'•••• '+m.last4].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['issuer','Issuing bank','text','ICICI, HDFC, SBI, Amex'],['holder','Card holder','text','PSM, SBA, PKR'],['last4','Card last 4 digits','last4'],['stmt','Statement date (day)','day'],['limit','Credit limit ₹','num'],['autodebit','Auto-debit set up?','yn']]},
 'EMI':{dir:'out',due:5,prep:4,mode:'SI',var:0,party:'Lender',name:m=>[m.lender,m.ltype,m.asset&&'– '+m.asset].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['lender','Lender','text','KVB, ICICI, HDFC'],['ltype','Loan type','sel',['Home Loan','Property Loan','Car Loan','Business Loan','Godown Loan','Personal Loan','Other']],['asset','Property / vehicle financed','text'],['last4','Loan account last 4 digits','last4'],['sanction','Sanctioned amount ₹','num'],['outstanding','Outstanding principal ₹','num'],['rate','Interest rate % p.a.','num'],['start','First EMI date','date'],['end','Last EMI date','date','end']]},
 'Rent':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Landlord',name:m=>[m.premises||'Rent','rent'].join(' '),
  f:[['premises','Premises / office','text','Hyderabad office, Chennai office'],['start','Lease start','date'],['end','Lease end','date','end'],['esc','Escalation %','num'],['nextinc','Next increment date','date'],['deposit','Security deposit paid ₹','num'],['tds','TDS deducted?','yn']]},
 'Rent Receipt':{dir:'in',due:5,mode:'NEFT',var:0,party:'Tenant',name:m=>'Rent – '+(m.tenant||'Tenant')+(m.premises?' ('+m.premises+')':''),
  f:[['tenant','Tenant name','text'],['premises','Property / location','text','Dabagardens, Jagadamba'],['base','Monthly rent excl. GST ₹','num'],['gst','GST charged?','yn'],['tdsp','TDS % deducted by tenant','num'],['start','Lease start','date'],['end','Lease end','date','end'],['esc','Escalation %','num'],['nextinc','Next increment date','date'],['deposit','Security deposit held ₹','num']]},
 'Maintenance':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Association / society',name:m=>(m.unit||'Flat')+' maintenance',
  f:[['unit','Flat / unit','text','Flat 501 & 601'],['building','Building / complex','text']]},
 'Electricity':{dir:'out',due:15,prep:10,mode:'Cheque',var:1,party:'DISCOM',partyDef:'APEPDCL',name:m=>(m.discom||'APEPDCL')+' – '+(m.premises||'Service '+(m.svc||'')),ref:m=>m.svc,
  f:[['svc','Service (consumer) number','text'],['premises','Premises / floor','text','BRBS 1st floor, Godown 2'],['consumer','Name on bill','text'],['discom','DISCOM','sel',['APEPDCL','APSPDCL','APCPDCL','TGSPDCL','TGNPDCL','Other']],['load','Connected load / category','text','LT-II commercial']]},
 'Telephone':{dir:'out',due:19,prep:15,mode:'Cheque',var:1,party:'Provider',name:m=>(m.provider||'Phone')+' '+(m.number||''),ref:m=>m.number,
  f:[['number','Phone / account number','text'],['provider','Provider','sel',['BSNL','Airtel','Jio','Vi','ACT','Other']],['consumer','Name on bill','text'],['plan','Plan','text']]},
 'Statutory':{dir:'out',due:7,prep:6,mode:'Online',var:1,party:'Department',name:m=>(m.tax||'Statutory')+(m.reg?' – '+m.reg:''),
  f:[['tax','Tax / filing','sel',['TDS','GST payment & 3B','GSTR-1','Professional Tax','Advance Tax','PF','ESI','Other']],['reg','Registration (GSTIN / TAN / PT no.)','text'],['form','Challan / return form','text','ITNS 281, PMT-06']]},
 'Club Bills':{dir:'out',due:5,prep:1,mode:'Cheque',var:1,party:'Club',partyDef:'Waltair Club',name:m=>(m.club||'Waltair Club')+' – '+(m.member||'')+(m.mno?' ('+m.mno+')':''),ref:m=>m.mno,
  f:[['club','Club','text'],['member','Member name','text'],['mno','Membership no.','text'],['bill','Bill received around (day)','day']]},
 'Chits':{dir:'out',due:5,prep:1,mode:'Cheque',var:0,party:'Chit company',name:m=>(m.company||'Chit')+(m.chitno?' – '+m.chitno:''),ref:m=>m.chitno,
  f:[['company','Chit company','text'],['chitno','Chit / group no.','text'],['value','Chit value ₹','num'],['inst','Total instalments','num'],['paid','Instalments paid so far','num'],['end','Last instalment date','date','end'],['prized','Prized (bid) already?','yn']]},
 'Interest':{dir:'out',due:1,prep:1,mode:'Cheque',var:1,party:'Lender',name:m=>'Interest – '+(m.lender||'unsecured loan'),
  f:[['lender','Lender name','text'],['principal','Principal ₹','num'],['rate','Interest rate % p.a.','num'],['tds','TDS on interest?','yn'],['since','Loan taken on','date']]},
 'OD Interest':{dir:'out',due:31,prep:28,mode:'Cheque',var:1,party:'Bank',name:m=>'OD interest – '+(m.bank||''),
  f:[['bank','Bank','text'],['odlimit','OD / CC limit ₹','num'],['rate','Interest rate % p.a.','num'],['renew','Limit renewal date','date']]},
 'Life Insurance':{dir:'out',due:28,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.insurer,m.plan,m.insured&&'– '+m.insured].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['insurer','Insurer','text','LIC of India, HDFC Life'],['plan','Plan name','text'],['insured','Life insured','text'],['last4','Policy no. last 4 digits','last4'],['sa','Sum assured ₹','num'],['nominee','Nominee','text'],['ppt','Last premium date','date','end'],['maturity','Maturity date','date']]},
 'Health Insurance':{dir:'out',due:25,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.insurer||'Health insurance',m.insured&&'– '+m.insured].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['insurer','Insurer','text'],['insured','Persons covered','text'],['last4','Policy no. last 4 digits','last4'],['sa','Sum insured ₹','num'],['renew','Policy end date','date']]},
 'Vehicle Insurance':{dir:'out',due:27,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.vehicle,m.regno,m.owner&&'– '+m.owner].filter(Boolean).join(' '),
  f:[['regno','Registration no.','text','AP39 DZ 1234'],['vehicle','Make / model','text'],['owner','Registered owner','text'],['insurer','Insurer','text'],['cover','Cover','sel',['Comprehensive','Own damage','Third party']],['idv','IDV ₹','num'],['renew','Policy end date','date']]},
 'Property Tax':{dir:'out',due:30,freq:'yearly',months:[4],mode:'Online',var:0,party:'Municipal body',partyDef:'GVMC',name:m=>'Property tax – '+(m.property||m.asn||''),ref:m=>m.asn,
  f:[['asn','Assessment number','text'],['property','Property','text'],['owner','Owner name','text'],['address','Address','text'],['half','Paying half-yearly?','yn']]},
 'Follow-up':{dir:'task',due:1,prep:1,mode:'',var:0,party:'Responsible person',name:m=>m.task||'',
  f:[['task','What has to be done','text'],['who','Who does it','text'],['proof','Proof / output','text','Mail sent, Tally entry, signed register']]},
};
const REFK={Electricity:'svc',Telephone:'number','Club Bills':'mno','Property Tax':'asn',Chits:'chitno'};
const metaFill=(m,i)=>{m=m||{};const r={...m};if(!i)return r;if(REFK[i.cat]&&i.ref&&!r[REFK[i.cat]])r[REFK[i.cat]]=i.ref;
  const nm=i.name||'',l4=(i.ref||'').match(/(\d{4}|XX\d{2})$/);
  if(l4&&!r.last4)r.last4=l4[1];if(i.end&&!r.end)r.end=i.end;return r};
function catFields(cat,m,isNew){
  const p=CATS[cat];if(!p)return'<p class="small mute">No extra details for this category. Pick a listed category to get its questions.</p>';
  return`<h3 style="margin-top:4px">${esc(cat)} details</h3><div class="form">${p.f.map(([k,l,t,x,e])=>{const v=m[k]??'';const n='m_'+k;
    if(t==='sel')return`<label>${l}<input name="${n}" list="dl_${n}" value="${esc(v)}"></label><datalist id="dl_${n}">${x.map(o=>`<option value="${esc(o)}">`).join('')}</datalist>`;
    if(t==='yn')return`<label>${l}<select name="${n}"><option value=""></option><option${v==='Yes'?' selected':''}>Yes</option><option${v==='No'?' selected':''}>No</option></select></label>`;
    if(t==='last4')return`<label>${l}<input name="${n}" value="${esc(v)}" maxlength="4" pattern="(\\d{4}|XX\\d{2})" inputmode="numeric" placeholder="1234"></label>`;
    if(t==='day')return`<label>${l}<input type="number" min="1" max="31" name="${n}" value="${esc(v)}"></label>`;
    if(t==='num')return`<label>${l}<input type="number" step="0.01" name="${n}" value="${esc(v)}"></label>`;
    if(t==='date')return`<label>${l}<input type="date" name="${n}" value="${esc(v)}"></label>`;
    return`<label>${l}<input name="${n}" value="${esc(v)}"${x?` placeholder="${esc(x)}"`:''}></label>`}).join('')}</div>`;
}
function applyPreset(cat,force){
  const p=CATS[cat],F=$('#dlgForm');if(!F)return;
  $('#catBox').innerHTML=catFields(cat,S.dm||{},force);
  const lab=$('#partyLab');if(lab)lab.firstChild.textContent=p?p.party:'Payee / party';
  if(p&&force){const set=(n,v)=>{const el=F.elements[n];if(el&&v!=null)el.value=v};
    set('dir',p.dir);set('freq',p.freq||'monthly');set('due',p.due);set('prep',p.prep??'');set('mode',p.mode);set('months',(p.months||[]).join(','));
    if(p.partyDef&&!F.elements.party.value)set('party',p.partyDef);
    if(p.var)set('amt','');}
  syncDlg();
}
function syncDlg(){const F=$('#dlgForm');if(!F||!F.elements.freq)return;const dir=F.elements.dir.value,fq=F.elements.freq.value;
  const show=(id,on)=>{const e=$('#'+id);if(e)e.classList.toggle('hide',!on)};
  show('fMonths',fq!=='monthly');show('fAmt',dir!=='task');show('fEst',dir!=='task');show('fBank',dir!=='task');show('fMode',dir!=='task');show('fPrep',dir!=='in')}
function itemDlg(id,readOnly){
  const i=id?S.items[id]:{name:'',cat:'',dir:'out',firm:'',bank:'',mode:'',due:5,prep:1,amt:'',est:'',freq:'monthly',months:[],status:'active',notes:'',ref:'',party:''};
  S.dm=metaFill(i.meta,id?i:null);
  const known=Object.keys(CATS),other=[...new Set(Object.values(S.items).map(x=>x.cat))].filter(c=>!known.includes(c)).sort();
  const firms=[...new Set(Object.values(S.items).flatMap(x=>(x.firm||'').split(/,\s*/)).filter(Boolean))].sort();
  const bodyInner=`<h2>${id?readOnly?'View entry':'Edit entry':'New schedule entry'}</h2>
  <div class="form"><label class="full">Category — pick this first; the questions below change to suit it<input name="cat" id="catSel" list="catList" required value="${esc(i.cat)}" placeholder="Choose or type a new category…"></label></div>
  <datalist id="catList">${[...known,...other].map(c=>`<option value="${esc(c)}">`).join('')}</datalist>
  <div id="catBox" class="card" style="margin:14px 0;background:var(--soft);border:0">${i.cat?catFields(i.cat,S.dm):'<p class="small mute">Pick a category to see the questions for it.</p>'}</div>
  <h3>Schedule &amp; payment</h3><div class="form">
  <label class="full">Name<input name="name" value="${esc(i.name)}" placeholder="Leave blank to build it from the details above"></label>
  <label>Type<select name="dir"><option value="out"${i.dir==='out'?' selected':''}>Payment</option><option value="in"${i.dir==='in'?' selected':''}>Receipt</option><option value="task"${i.dir==='task'?' selected':''}>Follow-up task</option></select></label>
  <label>Firm<input name="firm" list="firms" value="${esc(i.firm)}"></label><label id="partyLab">${esc(CATS[i.cat]?.party||'Payee / party')}<input name="party" list="partyList" value="${esc(i.party)}"></label>
  <label id="fBank">Bank account<input name="bank" list="banks" value="${esc(i.bank)}"></label><label id="fMode">Mode<input name="mode" list="modes" value="${esc(i.mode)}"></label>
  <label>Frequency<select name="freq">${[['monthly','Monthly'],['quarterly','Quarterly'],['halfyearly','Half-yearly'],['yearly','Yearly']].map(([k,v])=>`<option value="${k}"${i.freq===k?' selected':''}>${v}</option>`).join('')}</select></label>
  <label id="fMonths">Months (e.g. 3 or 3,6,9,12)<input name="months" value="${esc((i.months||[]).join(','))}"></label>
  <label>Due day (31 = month end)<input type="number" min="1" max="31" name="due" value="${esc(i.due)}" required></label><label id="fPrep">Prepare on day<input type="number" min="1" max="31" name="prep" value="${esc(i.prep)}"></label>
  <label id="fAmt">Fixed amount ₹ (blank = as per bill)<input type="number" step="0.01" name="amt" value="${esc(i.amt)}"></label><label id="fEst">Your estimate ₹ (variable bills)<input type="number" step="0.01" name="est" value="${esc(i.est)}"></label>
  ${S.isAdmin?`<label>Status<select name="status">${[['active','Active'],['review','Needs review'],['closed','Closed']].map(([k,v])=>`<option value="${k}"${i.status===k?' selected':''}>${v}</option>`).join('')}</select></label>`:'<p class="small mute full">Saving sends this for Admin approval — it will show as Needs review until an Admin confirms it.</p>'}
  <label class="full">Notes / standing instructions<textarea name="notes" rows="2">${esc(i.notes)}</textarea></label></div>
  <datalist id="firms">${firms.map(c=>`<option value="${esc(c)}">`).join('')}</datalist><datalist id="partyList"></datalist><datalist id="modes">${['Cheque','NEFT','RTGS','UPI','IMPS','SI','Autodebit','Online','Cash','Card'].map(x=>`<option value="${x}">`).join('')}</datalist>${banksList()}
  ${id?`${(i.hist&&i.hist.length)?`<h3 style="margin-top:16px">Approval history</h3><ul class="list small">${i.hist.slice().reverse().map(h=>`<li>${esc(new Date(h.at).toLocaleString())} — ${esc(h.by)}: ${h.status==='review'?'sent for approval':h.status==='active'?'approved (Active)':h.status==='delete'?'requested deletion':'set to '+esc(h.status)}</li>`).join('')}</ul>`:''}<h3 style="margin-top:16px">History</h3>${logsFor(id).length?logTable(logsFor(id).slice(0,12).map(l=>[l._id,l])):'<p class="small mute">Nothing recorded yet.</p>'}`:''}`;
  const body=readOnly?`<fieldset disabled style="border:0;padding:0;margin:0">${bodyInner}</fieldset>`:bodyInner;
  if(readOnly)openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{});
  else openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto">Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(b,fd)=>{
    if(b==='del'){
      if(S.isAdmin)return confirmDel('“'+i.name+'”',()=>wr('items',id,null));
      return confirmDel('“'+i.name+'”',()=>{
        const hist=[...(i.hist||[]),{at:new Date().toISOString(),by:'Uploader',status:'delete'}];
        wr('items',id,{...i,status:'delete',_prevStatus:i.status,hist});
        alertMsg('Delete requested — sent for Admin approval.');
      },'Sent for Admin approval — it stays until an Admin confirms the delete.');
    }
    const n=v=>v===''||v==null?null:+v;
    const cat=(fd.cat||'').trim();if(!cat){alertMsg('Choose a category.');return false}
    const p=CATS[cat],meta={};for(const[k,v]of Object.entries(fd))if(k.startsWith('m_')&&v!=='')meta[k.slice(2)]=v;
    let name=fd.name.trim();if(!name&&p)name=p.name(meta).trim();if(!name){alertMsg('Give the entry a name.');return false}
    let ref=i.ref||'';if(p&&p.ref){const r=p.ref(meta);if(r)ref=r}
    const ef=p&&p.f.find(f=>f[2]==='date'&&f[3]==='end'),end=(ef&&meta[ef[0]])||'';
    const status=S.isAdmin?fd.status:'review';
    const d={name,cat,dir:fd.dir,firm:fd.firm,party:fd.party,bank:fd.bank,mode:fd.mode,ref,freq:fd.freq,months:fd.months.split(/[ ,]+/).map(Number).filter(x=>x>=1&&x<=12),due:+fd.due,prep:n(fd.prep),amt:n(fd.amt),est:n(fd.est),status,notes:fd.notes,meta,end};
    if(d.freq!=='monthly'&&!d.months.length){alertMsg('Enter the month(s) for a non-monthly entry.');return false}
    d.var=d.amt==null;
    d.hist=[...(i.hist||[]),{at:new Date().toISOString(),by:S.isAdmin?'Admin':'Uploader',status}];
    await wr('items',id||null,d);
    if(!S.isAdmin)alertMsg('Saved and sent for Admin approval.');
  });
  loadParties();syncDlg();
}
function confirmDel(what,fn,note){openDlg(`<h2>Delete ${esc(what)}?</h2><p>${note||'This cannot be undone.'}</p>`,`<button value="cancel">Keep</button><button value="yes" class="pri">Delete</button>`,async b=>{if(b==='yes')await fn()});return false}
function alertMsg(t){if(dlg.open){dlgErr(t);return}banner(t,1);notify(t,'warn');setTimeout(()=>banner(''),5000)}
function banner(t,warn){$('#banner').classList.toggle('hide',!t);$('#bannerTxt').textContent=t;$('#bannerTxt').classList.toggle('warn',!!warn)}

/* ---------- storage (REST-backed) ---------- */
async function wr(col,id,data){
  try{
    const m=col==='logs'?S.logs:S.items;
    if(data===null){await store.remove(col,id);delete m[id];}
    else if(id){await store.set(col,id,data);m[id]=data;}
    else{const newId=await store.add(col,data);m[newId]=data;}
    render();
  }catch(e){alertMsg(e&&e.code==='quota_exceeded'?'Storage is full: delete old register entries to add more.':e&&e.code==='invalid_argument'?'You have view-only access, so changes cannot be saved.':'Could not save: '+(e&&e.message||e))}
}
async function saveSet(p){S.set={...S.set,...p};try{await store.saveSettings(S.set)}catch(e){
  // Optimistic-concurrency clash: another editor saved the shared settings row first. Reload the latest
  // (dropping this stale change) and ask the user to re-apply, instead of silently overwriting them.
  if(e&&e.code==='conflict'){await syncNow();alertMsg('Someone else changed the bank settings while you were editing. Reloaded the latest — please re-apply your change and save again.');return}
  alertMsg((e&&e.message)?'Could not save settings: '+e.message:'Could not save settings.')}render()}

/* Suggest-as-you-type from myHE's Contact Master, merged into the named <datalist> so typing
 * a new value still works even when the shared repo has nothing for it. */
let sugT;const sugQ={};
function suggestTo(datalistId,q){
  clearTimeout(sugT);
  if(!q||q.length<2||q===sugQ[datalistId])return;
  sugQ[datalistId]=q;
  sugT=setTimeout(async()=>{
    const found=await store.suggestContacts(q);
    const dl=$('#'+datalistId);
    if(!dl||!found.length)return;
    const have=new Set([...dl.querySelectorAll('option')].map(o=>o.value));
    dl.innerHTML+=found.map(c=>c.name).filter(n=>n&&!have.has(n)).map(n=>`<option value="${esc(n)}">`).join('');
  },300);
}
/* Fill the party pickers with the whole Contact Master once, so the dropdown shows solidly
 * instead of flickering option-by-option as you type. Cached for the session. */
async function loadParties(){
  try{
    if(!S.parties){const r=await store.suggestContacts('',1000);S.parties=[...new Set((r||[]).map(c=>c.name).filter(Boolean))].sort((a,b)=>a.localeCompare(b));}
    const opts=S.parties.map(n=>`<option value="${esc(n)}">`).join('');
    ['descList','partyList'].forEach(id=>{const dl=$('#'+id);if(dl)dl.innerHTML=opts;});
  }catch(e){}
}
/** Manual refresh — pull the latest entries/settings from the server on demand (the "Sync" nav
 *  button). Replaces the old 10s auto-poll, which raced with saves and added needless load. */
async function syncNow(){
  const sb=$('#navSync');if(sb&&sb.disabled)return;if(sb){sb.disabled=true;sb.textContent='Syncing…'}
  try{const d=await store.load();S.items=d.items||{};S.logs=d.logs||{};if(d.settings)S.set={...S.set,...d.settings};render();toast('Synced.')}
  catch(e){alertMsg('Could not sync: '+((e&&e.message)||e))}
  finally{if(sb){sb.disabled=false;sb.innerHTML='↻ Sync'}}
}
async function boot(){
  try{
    const data=await store.load();
    S.items=data.items||{};S.logs=data.logs||{};if(data.settings)S.set={...S.set,...data.settings};
    S.live=true;banner('');render();
    if(store.contactSyncStatus)store.contactSyncStatus().then(s=>{S.contactSync=s;render()});
  }catch(e){
    S.live=true;const em='Your data could not be reached. '+((e&&e.message)||'')+' You can keep working but changes may not be saved.';banner(em,1);notify(em,'warn');render();
  }
}

/* ---------- render & events ---------- */
let rq=0;function render(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;if(!S.live)return;
  if(dlg.open)return;
  const v=V[S.view]&&(S.view!=='admin'||S.isAdmin)?S.view:'dashboard';wd.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+v));
  // Entries post directly now; the badge counts only Master-page changes still needing review.
  const nav=$('#navAdmin');if(nav){const p=Object.values(S.items).filter(i=>i.status==='review'||i.status==='delete').length;nav.innerHTML='Admin'+(p?` <span class="navbadge">${p>99?'99+':p}</span>`:'')}
  const ae=document.activeElement,aid=ae&&ae.id,pos=ae&&ae.selectionStart;
  $('#main').innerHTML=Object.keys(S.items).length||v==='setup'||v==='brs'||v==='admin'?V[v]():`<div class="wrap"><h1>No schedule yet</h1><p class="mute">Add your first recurring payment or receipt to start.</p><button class="pri" data-a="newitem">+ Add entry</button></div>`;
  if(aid){const el=wd.querySelector('#'+(window.CSS&&CSS.escape?CSS.escape(aid):aid));if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
})}
dlg.addEventListener('close',()=>render(),sig);
function route(){S.view=(location.hash||'#dashboard').slice(1);render()}
window.addEventListener('hashchange',route,sig);
wd.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,k=b.dataset.k;
  if(a==='rev'){S.f.st='review'}
  if(a==='mnow'){S.ym=[T.getFullYear(),T.getMonth()];S.sel=T.getDate();render()}
  else if(a==='day'){S.sel=+k;render();setTimeout(()=>$('#dayPanel')?.scrollIntoView({behavior:'smooth',block:'nearest'}),50)}
  else if(a==='rec'){e.preventDefault();recDlg(k,b.dataset.d,null,b.dataset.bank)}
  else if(a==='editlog'){e.preventDefault();recDlg(null,null,k)}
  else if(a==='view'){e.preventDefault();const i=k.indexOf(':'),kind=k.slice(0,i),vid=k.slice(i+1);kind==='log'?viewLog(vid):itemDlg(vid,true)}
  else if(a==='newitem')itemDlg(null);else if(a==='edititem'){e.preventDefault();itemDlg(k)}
  else if(a==='fcat'){S.f.cat=k;S.f.detail='';render()}
  else if(a==='delhol')saveSet({holidays:(S.set.holidays||[]).filter(h=>h.date!==k)});
  else if(a==='json')copy(JSON.stringify({items:S.items,logs:S.logs,settings:S.set},null,1),'Backup copied to the clipboard.');
  else if(a==='brssheet'){S.brs.sheet=k;render()}
  else if(a==='brsperiod'){S.brs.period=k;if(k!=='custom'){const[f,t]=periodRange(k);S.brs.from=f;S.brs.to=t}render()}
  else if(a==='brstoday'){const tt=ymd(T);S.brs.from=S.brs.to=tt;S.brs.period='custom';render()}
  else if(a==='addbank'){if(S.isAdmin){e.preventDefault();bankDlg(null)}}
  else if(a==='editbank'){if(S.isAdmin){e.preventDefault();bankDlg(k)}}
  else if(a==='approvedel'){if(!S.isAdmin)return;e.preventDefault();const it=S.items[k];confirmDel('“'+(it?.name||'this entry')+'”',()=>wr('items',k,null))}
  else if(a==='rejectdel'){if(!S.isAdmin)return;const it=S.items[k];if(!it)return;const{_prevStatus,...rest}=it;const hist=[...(it.hist||[]),{at:new Date().toISOString(),by:'Admin',status:_prevStatus||'active'}];wr('items',k,{...rest,status:_prevStatus||'active',hist})}
  else if(a==='brshist'){e.preventDefault();brsHist(k)}
  else if(a==='syncnow'){if(!S.isAdmin||!store.syncContacts)return;e.preventDefault();if(S.contactSync)S.contactSync={...S.contactSync,syncing:true};render();store.syncContacts().then(s=>{if(s)S.contactSync=s;render();banner(s?('Contact Master synced — '+s.count+' contacts.'):'Sync failed.');setTimeout(()=>banner(''),4000)})}
  else if(a==='monthpack'){e.preventDefault();const mv=($('#packMonth')&&$('#packMonth').value)||new Date().toISOString().slice(0,7);const[yy,mm]=mv.split('-').map(Number);if(yy&&mm)monthPack(yy,mm-1)}
  else if(a==='reload'){e.preventDefault();syncNow()}
  else if(a==='export'){e.preventDefault();brsCsv()}
  else if(a==='stmtdlg'){e.preventDefault();stmtDlg(b.dataset.to)}
  else if(a==='admtab'){if(S.isAdmin){S.admTab=k;render()}}
  else if(a==='print')printBrs();
},sig);
function copy(t,msg){navigator.clipboard.writeText(t).then(()=>{banner(msg);setTimeout(()=>banner(''),4000)},()=>alertMsg('Copy was blocked by the browser.'))}
/** Print just the #brsPrint table, landscape, nothing else — scoped so it never touches printing
 *  elsewhere in the app. @page can't be selector-scoped, so the landscape rule is a throwaway
 *  <style> added only for this print and removed once the dialog closes. */
function printBrs(){
  const pg=document.createElement('style');
  pg.textContent='@page{size:landscape}';
  document.head.appendChild(pg);
  document.body.classList.add('wd-print-brs');
  const cleanup=()=>{document.body.classList.remove('wd-print-brs');pg.remove();window.removeEventListener('afterprint',cleanup)};
  window.addEventListener('afterprint',cleanup);
  window.print();
}
wd.addEventListener('input',e=>{const id=e.target.id,name=e.target.name;
  if(id==='fq'){S.f.q=e.target.value;render()}
  if(id==='ffirm'){S.f.firm=e.target.value;render()}
  if(id==='catSel'){S.dm={...S.dm};$('#dlgForm').querySelectorAll('[name^=m_]').forEach(x=>{if(x.value)S.dm[x.name.slice(2)]=x.value});applyPreset(e.target.value,true)}
  if(name==='party')suggestTo('partyList',e.target.value);
  if(name==='firm')suggestTo('firms',e.target.value);
  if(name==='desc')suggestTo('descList',e.target.value);
  if(e.target.classList&&e.target.classList.contains('stmtInput')){const tr=e.target.closest('tr'),td=tr&&tr.querySelector('.stmtDiff'),cl=e.target.dataset.closing,v=e.target.value.trim();if(td){if(v===''||cl===''){td.innerHTML='<span class="mute">—</span>'}else{const d=+v-+cl;td.innerHTML=d===0?'<span class="pill ok">Reconciled</span>':'<b style="color:var(--bad)">Off by '+inr(Math.abs(d))+'</b>'}}}},sig);
wd.addEventListener('change',e=>{const t=e.target;
  if(t.classList.contains('monthSel')){const[y,m]=t.value.split('-').map(Number);S.ym=[y,m];S.sel=null;render();return}
  if(t.id==='brsBank'){S.brs.bankId=t.value;render();return}
  if(t.id==='brsPeriodSel'){S.brs.period=t.value;if(t.value!=='custom'){const[f,to]=periodRange(t.value);S.brs.from=f;S.brs.to=to}render();return}
  if(t.id==='brsFrom'){S.brs.from=t.value;if(S.brs.from>S.brs.to)S.brs.to=S.brs.from;S.brs.period='custom';render();return}
  if(t.id==='brsTo'){S.brs.to=t.value;if(S.brs.to<S.brs.from)S.brs.from=S.brs.to;S.brs.period='custom';render();return}
  if(t.id==='recBank'||t.id==='dayBank'){const d=$('#bankDetail');if(d)d.innerHTML=bankDetail(t.value);return}
  if(t.form&&t.form.id==='dlgForm'&&(t.name==='dir'||t.name==='freq')){syncDlg();return}
  const mm={fdir:'dir',fst:'st',fdetail:'detail'}[e.target.id];if(mm){S.f[mm]=e.target.value;render()}},sig);
wd.addEventListener('submit',async e=>{const f=e.target;
  if(f.id==='holF'){e.preventDefault();const d=Object.fromEntries(new FormData(f));saveSet({holidays:[...(S.set.holidays||[]).filter(h=>h.date!==d.date),{date:d.date,name:d.name||'Holiday'}]})}
  if(f.id==='setF'){e.preventDefault();const d=Object.fromEntries(new FormData(f));saveSet({sat24:!!d.sat24,buffer:+d.buffer||0,lead:+d.lead||7})}
},sig);
route();boot();

  return () => { ac.abort(); mo.disconnect(); host.innerHTML = ''; };
}
