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
import flatpickr from 'flatpickr';
import 'flatpickr/dist/flatpickr.min.css';
import { animate, stagger } from 'motion';
// iPhone-style calendar on every date field. altInput shows d/m/Y; the real input keeps ISO so all
// money logic is untouched. Re-run after each render/dialog; one shared list since main & dialog never coexist.
let _fps=[];
function pick(root,stat){_fps.forEach(p=>{try{p.destroy()}catch(e){}});_fps=[];if(!root)return;const ins=flatpickr(root.querySelectorAll('input[type=date]:not([readonly])'),{altInput:true,allowInput:true,altInputClass:'fpalt',altFormat:'d M Y',dateFormat:'Y-m-d',static:!!stat,onChange:(d,s,i)=>i.input.dispatchEvent(new Event('change',{bubbles:true}))});_fps=Array.isArray(ins)?ins:ins?[ins]:[];}
export function mountWorkdesk(host: HTMLElement, store: any, role?: string | null, who?: string | null): () => void {
  const isAdminRole = role === 'admin';
  host.innerHTML = `
  <div class="wd">
    <div class="shell">
      <nav class="tabs" id="tabs">
        <a href="#dashboard" title="Dashboard"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/></svg><span class="navlbl">Dashboard</span></a><a href="#calendar" title="Calendar"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M16 2.5v4M8 2.5v4M3 9.5h18M7.5 13h.01M12 13h.01M16.5 13h.01M7.5 17h.01M12 17h.01"/></svg><span class="navlbl">Calendar</span></a><a href="#brs" title="BRS"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V9.5M19 21V9.5M9.5 21v-5h5v5M4 9.5l8-5.5 8 5.5"/></svg><span class="navlbl">BRS</span></a><a href="#schedule" title="Master"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg><span class="navlbl">Master</span></a><a href="#cheques" title="Cheque register"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2.5v19l2.3-1.4 2.3 1.4 2.3-1.4 2.3 1.4 2.3-1.4 2.2 1.4v-19l-2.2 1.4-2.3-1.4-2.3 1.4L12.9 2.5 10.6 3.9 8.3 2.5 6 3.9Z"/><path d="M8 9h8M8 13h8"/></svg><span class="navlbl">Cheque register</span></a><a href="#setup" title="Holidays &amp; settings"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="17" rx="2"/><path d="M16 2.5v4M8 2.5v4M3 9.5h18"/></svg><span class="navlbl">Holidays &amp; settings</span></a>${isAdminRole ? '<a href="#admin" id="navAdmin" title="Admin"><svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg><span class="navlbl">Admin</span></a>' : ''}
      </nav>
      <div class="main-col">
        <div id="banner" class="band hide" style="padding-bottom:0"><div class="wrap note" id="bannerTxt"></div></div>
        <main id="main" class="band"><div class="wrap"><p class="mute">Loading your payment schedule…</p></div></main>
      </div>
    </div>
    <dialog id="dlg"><form method="dialog" id="dlgForm"><button type="button" id="dlgX" aria-label="Close" title="Close">&times;</button><div class="in" id="dlgBody"></div><div id="dlgErr" class="dlgerr hide"></div><div class="ft" id="dlgFt"></div></form></dialog>
    <div id="wdToast" class="wdtoast" role="status" aria-live="polite"></div>
  </div>`;
  const wd = host.querySelector('.wd') as HTMLElement;
  const ac = new AbortController();
  const sig = { signal: ac.signal } as any;

  // Mobile stacked-table labels (from the source of truth), scoped to this container.
  const mo = new MutationObserver(() => {
    for (const c of wd.querySelectorAll('.stack td:not([data-l])')) {
      let i = 0, p: any = c; while ((p = p.previousElementSibling)) i += p.colSpan;
      (c as any).dataset.l = (c as any).closest('table').rows[0].cells[i]?.textContent || '';
    }
  });
  mo.observe(wd, { childList: true, subtree: true });

const S={items:{},logs:{},set:{holidays:[],sat24:true,buffer:10,lead:7,banks:[],odAlert:85},live:false,view:'dashboard',ym:null,sel:null,f:{q:'',cat:'',firm:'',ptype:'',st:'',detail:''},brs:{sheet:'all',bankId:'all',type:'all',period:'custom'},cheq:{bank:'all',sort:'date',dir:'desc'},proj:{days:30},isAdmin:role==='admin',canEdit:role==='admin'||role==='uploader',canApprove:role==='admin'||role==='approver',me:who||'',admTab:'accounts'};
const T=new Date();T.setHours(0,0,0,0);S.ym=[T.getFullYear(),T.getMonth()];S.sel=T.getDate();
const $=s=>wd.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr=n=>'₹'+Math.round(n||0).toLocaleString('en-IN');
const inrS=n=>{n=Math.round(n||0);const a=Math.abs(n);return a>=1e7?'₹'+(n/1e7).toFixed(2)+' Cr':a>=1e5?'₹'+(n/1e5).toFixed(2)+' L':inr(n)};
// Display an ISO date (YYYY-MM-DD) as DD/MM/YYYY. Form inputs keep ISO; this is for read-only display only.
const dmy=s=>{if(!s)return'';const p=String(s).split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:s};
// Maker-checker approval queue hidden "for now" — flip to true to restore the whole flow.
const APPROVALS=false;
// Reconciliation in integer paise: float noise reconciles exactly, a real gap (even ₹1) always shows.
const diffPaise=(saved,closing)=>Math.round((+saved||0)*100)-Math.round((+closing||0)*100);
const diffAmt=p=>{p=Math.abs(p);return p%100===0?inr(p/100):'₹'+(p/100).toFixed(2)};
const diffHtml=p=>p===0?'<span class="pill ok">Reconciled</span>':`<b style="color:var(--bad)">${p>0?'−':'+'}${diffAmt(p)}</b>`;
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
  if(it.est)return{v:+it.est,basis:'As per bill',est:1};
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
function typeCode(accType){const m=/\(([^)]+)\)/.exec(accType||'');if(m)return m[1];return{Savings:'SB',Current:'CA',Loan:'LN','Term Deposit':'TD',Escrow:'ES'}[accType]??(accType||'')}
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
/* An account reads the same everywhere: "HDFC Bank - 50200012341778". A firm can hold two
 * accounts at one bank, and the bank name alone cannot tell them apart. */
const bankLabel=b=>b?b.bank+(b.accNumber?' - '+b.accNumber:''):'';
/* A schedule entry stores that label, so resolve it back to the account: the exact label
 * first, then any string carrying the account number (hand-typed ones like "KVB-1432…-CA"),
 * then the bare bank name, which is how entries were saved before the number was shown. */
const bankFor=name=>{const s=(name||'').trim().toLowerCase();if(!s)return undefined;const bs=brsBanks();
  return bs.find(b=>bankLabel(b).trim().toLowerCase()===s)
    ||bs.find(b=>b.accNumber&&s.includes(String(b.accNumber).toLowerCase()))
    ||bs.find(b=>b.bank.trim().toLowerCase()===s)};
const bankById=id=>id?brsBanks().find(b=>b.id===id):null;
/* Resolve an entry to its registered account: by the stable id stamped at save time, falling back
 * to the account name for entries saved before ids existed. Renames never orphan an entry. */
const bankOf=e=>bankById(e&&e.bankId)||bankFor(e&&e.bank);
/* One-line detail panel for the account picker in the entry dialogs. */
function bankDetail(name){
  const b=bankFor(name);
  if(!b)return name?'<span style="color:var(--mute)">Not a registered BRS account — this entry won\'t show on BRS.</span>':'';
  const bits=[esc(b.firm),esc(b.accType),(b.accNumber?'A/C '+esc(maskAcc(b.accNumber)):''),(b.odLimit?'OD/CC '+inr(b.odLimit):''),'Bal '+inr(b.balance)+(b.balanceAsOf?' as of '+esc(b.balanceAsOf):'')].filter(Boolean);
  return bits.join(' · ');
}
/* Registered-bank <select> for an entry dialog. Keeps an unregistered current value selectable so
 * editing an older entry never loses its account. */
/* A closed list is a real dropdown: you pick what exists, you do not type and hope. A value
 * already saved on an entry that is no longer offered is kept as its own option, so opening an
 * old entry never silently rewrites it. */
function pickList(name,cur,opts,{required=false,empty='— Select —',id=''}={}){
  const v=cur==null?'':String(cur),known=opts.includes(v);
  return`<select name="${name}"${id?` id="${id}"`:''}${required?' required':''}>`
    +`<option value=""${v?'':' selected'}>${esc(empty)}</option>`
    +opts.map(o=>`<option value="${esc(o)}"${o===v?' selected':''}>${esc(o)}</option>`).join('')
    +(v&&!known?`<option value="${esc(v)}" selected>${esc(v)} — not in the list</option>`:'')
    +`</select>`;
}
function bankSelect(id,sel,{required=false,empty='— Account —'}={}){
  const bs=brsBanks(),cur=sel||'',match=bs.find(b=>b.id===cur)||bs.find(b=>b.bank===cur);
  return`<select name="bank" id="${id}"${required?' required':''}><option value=""${match?'':' selected'}>${esc(empty)}</option>${bs.map(b=>`<option value="${esc(b.id)}"${match&&b.id===match.id?' selected':''}>${esc(bankLabel(b))}${b.firm?' · '+esc(b.firm):''}</option>`).join('')}${cur&&!match?`<option value="${esc(cur)}" selected>${esc(cur)} (unregistered)</option>`:''}</select>`;
}
/* Master schedule picker: reads "firm - type - account number", but the option VALUE stays the canonical
 * bankLabel so entries already saved keep matching and bankFor still resolves them. */
function bankItemSelect(cur){const bs=brsBanks(),v=cur==null?'':String(cur),known=bs.some(b=>bankLabel(b)===v);
  const txt=b=>[b.firm,typeCode(b.accType),b.accNumber].filter(Boolean).join(' - ')||bankLabel(b);
  return`<select name="bank"><option value=""${v?'':' selected'}>— Select account —</option>`
    +bs.map(b=>`<option value="${esc(bankLabel(b))}"${bankLabel(b)===v?' selected':''}>${esc(txt(b))}</option>`).join('')
    +(v&&!known?`<option value="${esc(v)}" selected>${esc(v)} — not in the list</option>`:'')+`</select>`;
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
/* Maker-checker: an Uploader's entry is `status:'pending'` until an Approver/Admin releases it. Pending
 * money is excluded from balances (balanceAt/brsBalances); it only shows — flagged — in the day sheet.
 * Legacy entries have no `status`, so they count as approved and existing data keeps reconciling. */
function brsEntries(includePending){return Object.entries(S.logs).filter(([,l])=>l.kind!=='skip'&&bankOf(l)&&(includePending||l.status!=='pending')).map(([id,l])=>({id,...l}))}
function pendingLogs(){return Object.entries(S.logs).filter(([,l])=>l.status==='pending').map(([id,l])=>({id,...l})).sort((a,b)=>(b.ts||0)-(a.ts||0))}
// Account numbers run ~16 digits; show only the last 4, the rest masked with bullets (••••••••1234).
/* A beginner hint on a field label. Native title tooltip, so no JS and no popover code.
 * ponytail: title tooltips do not show on touch — swap for a click popover if the desk goes to tablets. */
// data-help, NOT data-tip: the app-wide [data-tip]::after tooltip in styles.css (0.3s delay, clipped
// inside dialogs) would otherwise fire a second time on top of our floating .wd-tip bubble.
const info=t=>`<span class="ihelp" tabindex="0" data-help="${esc(t)}" aria-label="${esc(t)}">i</span>`;
const maskAcc=no=>{no=String(no==null?'':no);return no?'••••'+no.slice(-4):''};
function brsFacts(b){if(!b)return{accountNo:'',accountTail:'',accountMask:'',type:'',firm:'',bank:''};const no=b.accNumber||'';return{accountNo:no,accountTail:no.slice(-4),accountMask:maskAcc(no),type:typeCode(b.accType),firm:b.firm||'',bank:bankCode(b.bank)}}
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
  return brsEntries(true)
    .filter(e=>{const b=bankOf(e);return b&&(!filter.bankAccountId||b.id===filter.bankAccountId)})
    .filter(e=>(!filter.from||e.date>=filter.from)&&(!filter.to||e.date<=filter.to))
    .sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.ts||0)-(b.ts||0))
    .map(e=>{
      const b=bankOf(e),f=brsFacts(b),it=S.items[e.item];
      return{id:e.id,date:e.date,...f,bankAccountId:b.id,pending:e.status==='pending',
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
function brsBalances(from,to,snapshot){
  const entries=brsEntries();
  return brsBanks().map(b=>{
    const closingBalance=balanceAt(b,entries,to),f=brsFacts(b);
    // Snapshot (All / OD-CA): opening = the account's own configured opening; the period spans its whole
    // tracked life (anchor → to), so Used = lifetime draw-down and Closing = Opening − Used exactly.
    // Periodic / Day: opening = close of the day before `from`; the period is [from,to].
    const opening=snapshot?(b.balanceAsOf?(+b.balance||0):null):balanceAt(b,entries,dayBefore(from));
    const inPeriod=e=>bankOf(e)?.id===b.id&&e.date<=to&&(snapshot?(b.balanceAsOf&&e.date>b.balanceAsOf):e.date>=from);
    const moved=entries.filter(inPeriod);
    const totalIn=moved.reduce((n,e)=>n+(e.dir==='in'?+e.amt||0:0),0),totalOut=moved.reduce((n,e)=>n+(e.dir==='in'?0:+e.amt||0),0);
    const limit=b.odLimit!=null&&b.odLimit!==''?+b.odLimit:null;
    // OD till date used = how much of the facility is drawn right now = max(0, −closing) for OD/CC only.
    return{id:b.id,bank:f.bank,bankFull:b.bank,firm:f.firm,type:f.type,accountNo:b.accNumber,limit,
      openingBalance:opening,totalIn,totalOut,usedAmount:totalOut-totalIn,closingBalance,
      odTillDateUsed:(f.type==='OD'||f.type==='CC')?Math.max(0,-closingBalance):null,count:moved.length};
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
  const rows=[['For',it?it.name:l.desc],['Date',dmy(l.date)],['Direction',l.dir==='in'?'Received':'Paid'],['Amount',l.amt?inr(l.amt):''],['Mode',l.mode],['Account',l.bank],['Cheque / UTR',l.ref],['Remarks',l.rem]].filter(([,v])=>v!=null&&v!=='');
  const body=`<h2>${esc(it?it.name:l.desc||'Entry')}</h2><div class="viewg">${rows.map(([k,v])=>`<div class="vr"><span class="mute small">${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>`;
  openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{});
}
function fyLabel(y,m){const sy=m>=3?y:y-1;return`FY${String(sy).slice(2)}-${String(sy+1).slice(2)}`}
function monthDropdown(){
  const[cy,cm]=S.ym,opts=[];
  for(let o=-24;o<=24;o++){let y=cy,m=cm+o;while(m<0){m+=12;y--}while(m>11){m-=12;y++}opts.push([y,m])}
  let html='',fy='';
  opts.forEach(([y,m])=>{
    const f=fyLabel(y,m);
    if(f!==fy){if(fy)html+='</optgroup>';html+=`<optgroup label="${f}">`;fy=f}
    html+=`<option value="${y}-${m}"${y===cy&&m===cm?' selected':''}>${MN[m]} ${y}</option>`;
  });
  html+='</optgroup>';
  return`<select class="monthSel" aria-label="Select month">${html}</select>`;
}
function calHeader(y,m){
  return`<div class="calhdr"><div class="calhdr-t"><h2>Payment calendar</h2><div class="callegend"><span class="lg pay">Payable</span><span class="lg rcv">Receivable</span></div></div>
  <div class="calnav"><button class="calarrow" type="button" data-a="mprev" aria-label="Previous month">‹</button>${monthDropdown()}<button class="calarrow" type="button" data-a="mnext" aria-label="Next month">›</button></div></div>`;
}
function calGrid(y,m){
  const D=dim(y,m),O=occ(y,m),first=(new Date(y,m,1).getDay()+6)%7;
  const byDue={},byPrep={};O.forEach(o=>{const d=o.due.getDate();(byDue[d]=byDue[d]||[]).push(o);if(o.prep&&o.prep.getMonth()===m&&o.it.dir==='out'&&o.st!=='done')(byPrep[o.prep.getDate()]=byPrep[o.prep.getDate()]||[]).push(o)});
  const P=per(y,m),byLog={};Object.values(S.logs).forEach(l=>{if((l.date||'').startsWith(P)){const n=+l.date.slice(8,10);(byLog[n]=byLog[n]||[]).push(l)}});
  let cells='';['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(h=>cells+=`<div class="h">${h}</div>`);
  const pm=m===0?11:m-1,py=m===0?y-1:y,pD=dim(py,pm);                                            // trailing days of the previous month, greyed
  for(let i=0;i<first;i++)cells+=`<div class="c x" aria-hidden="true"><span class="dn">${pD-first+1+i}</span></div>`;
  for(let d=1;d<=D;d++){const dt=new Date(y,m,d),L=byDue[d]||[],hn=holName(dt),o=L.filter(x=>x.it.dir==='out'),i=L.filter(x=>x.it.dir==='in'),pr=byPrep[d]||[];
    const ov=o.some(x=>x.st==='overdue'),tk=tasksOn(ymd(dt)),tkOpen=tk.filter(x=>!x.done).length,oTot=o.reduce((s,x)=>s+x.exp,0);
    const rc=byLog[d]||[],rcO=rc.filter(l=>l.dir!=='in').reduce((s,l)=>s+(+l.amt||0),0),rcI=rc.filter(l=>l.dir==='in').reduce((s,l)=>s+(+l.amt||0),0),rcB=[];
    if(rcO)rcB.push('−'+inrS(rcO));if(rcI)rcB.push('+'+inrS(rcI));
    cells+=`<button type="button" class="c${hn?' hol':''}${o.length?' due-out':''}${+dt===+T?' today':''}${S.sel===d?' sel':''}" data-a="day" data-k="${d}" aria-label="${d} ${MN[m]}"><span class="dn">${d}</span>${hn&&hn!=='Sunday'?`<span class="p">${esc(hn)}</span>`:''}
    ${o.length?`<span class="o${ov?' od':''}">${oTot?'−'+inrS(oTot):o.length+' due'}</span>`:''}${i.length?`<span class="i">+${inrS(i.reduce((s,x)=>s+x.exp,0))}</span>`:''}${rc.length?`<span class="rc">✓ ${rcB.join(' ')||rc.length+' recorded'}</span>`:''}
    ${pr.length?`<span class="p">Prepare ${pr.length}</span>`:''}${tk.length?`<span class="tk${tkOpen?'':' done'}">${tkOpen?'☐ '+tkOpen+' task'+(tkOpen>1?'s':''):'☑ done'}</span>`:''}</button>`}
  const used=first+D,trail=(7-used%7)%7;                                                          // leading days of the next month, greyed
  for(let i=1;i<=trail;i++)cells+=`<div class="c x" aria-hidden="true"><span class="dn">${i}</span></div>`;
  return{html:`<div class="cal">${cells}</div>`,byDue,byPrep};
}
function calPanel(y,m,byDue,byPrep){
  const d=S.sel,dt=d?new Date(y,m,d):null;
  if(!d)return'<p class="mute">Pick a day to see what is due, what to prepare and what was recorded.</p>';
  const due=byDue[d]||[],pr=byPrep[d]||[],lg=Object.entries(S.logs).filter(([,l])=>l.date===ymd(dt)),tk=tasksOn(ymd(dt));
  const isT=+dt===+T,items=due.length+pr.length+lg.length+tk.length;
  const hdr=`<div class="daypanel-hd"><div class="dayttl"><h2>${d} ${MN[m]} ${y}</h2><p class="mute small">${items} item${items===1?'':'s'}${isT?' · Today':''}${holName(dt)?' · '+esc(holName(dt)):''}</p></div>`
  +`<div class="dayacts"><button class="sm" type="button" data-a="rec" data-d="${ymd(dt)}">+ Entry</button>${S.canEdit?`<button class="sm" type="button" data-a="tasknew" data-d="${ymd(dt)}">+ Task</button>`:''}</div></div>`;
  const taskBlock=!tk.length?'':`<h3>My tasks</h3>${`<ul class="list">${tk.map(t=>`<li><span class="t"${t.done?' style="text-decoration:line-through;opacity:.55"':''}>${esc(t.title)}${t.note?`<br><small class="mute">${esc(t.note)}</small>`:''}</span><span>${S.canEdit?`<button class="sm" data-a="taskdone" data-k="${t.id}">${t.done?'Undo':'Done'}</button> <button class="sm" data-a="task" data-k="${t.id}">Edit</button>`:''}</span></li>`).join('')}</ul>`}`;
  if(!due.length&&!pr.length&&!lg.length&&!tk.length)return hdr+'<div class="dayempty"><p class="mute">Nothing on this day.</p></div>';
  const sec=(t,b)=>b?`<h3>${t}</h3>${b}`:'';
  return hdr+sec('Due',due.length?tbl(due):'')+sec('Prepare',pr.length?tbl(pr):'')+sec('Recorded',lg.length?logList(lg):'')
  +taskBlock;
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
  // Top cards are cumulative, not for the browsed month: Paid/Received sum every recorded entry; To be
  // paid/received and the task count are everything still open as of today, over occRange's reach (~1yr).
  // ponytail: 370-day outstanding window; widen if real dues age past a year.
  const LG=Object.values(S.logs);
  const paidAll=LG.filter(l=>l.dir==='out'&&l.kind!=='skip').reduce((s,l)=>s+(+l.amt||0),0);
  const recvAll=LG.filter(l=>l.dir==='in'&&l.kind!=='skip').reduce((s,l)=>s+(+l.amt||0),0);
  const openO=occRange(addD(T,-370),T).filter(o=>o.st!=='done'&&o.st!=='skipped');
  const outstOut=openO.filter(o=>o.it.dir==='out').reduce((s,o)=>s+o.left,0);
  const outstIn=openO.filter(o=>o.it.dir==='in').reduce((s,o)=>s+o.left,0);
  const pendAll=openO.filter(o=>o.it.dir==='task'&&o.due<=T).length;
  const cur=y===T.getFullYear()&&m===T.getMonth();
  const byBank={};out.forEach(o=>{const k=o.it.bank||'Account not set';byBank[k]=byBank[k]||{o:0,i:0};byBank[k].o+=o.left});inn.forEach(o=>{const k=o.it.bank||'Account not set';byBank[k]=byBank[k]||{o:0,i:0};byBank[k].i+=o.left});
  const banks=Object.entries(byBank).filter(([,v])=>v.o||v.i).sort((a,b)=>b[1].o-a[1].o);
  const byCat={};out.forEach(o=>{byCat[o.it.cat]=(byCat[o.it.cat]||0)+o.exp});const cats=Object.entries(byCat).sort((a,b)=>b[1]-a[1]);
  const{html:calHtml,byDue,byPrep}=calGrid(y,m);
  return`<div class="wrap view">
  <div class="dashhd">
   <div class="dashhd-t">
    <h1><span class="slab">${inrS(lOut)}</span> still to pay in ${MN[m]}${cur?`, ${inrS(n7)} of it due in the next 7 days`:''}.</h1>
    <p class="mute">${out.length} scheduled payments, ${inn.length} expected receipts. ${od.length?`<b style="color:var(--bad)">${od.length} overdue (${inrS(od.reduce((s,o)=>s+o.left,0))}).</b>`:'Nothing overdue.'}</p>
   </div>
   <div class="dashhd-act">${cur?'':'<button class="sm" data-a="mnow">This month</button>'}<button class="pri" data-a="pickpay">+ Record a payment</button></div>
  </div>
  <div class="kpis dashkpi">
   <div class="kpi k-pay"><span>To be paid</span><b>${inrS(outstOut)}</b></div>
   <div class="kpi k-paid"><span>Paid</span><b>${inrS(paidAll)}</b></div>
   <div class="kpi k-recv"><span>To be received</span><b style="color:var(--in)">${inrS(outstIn)}</b></div>
   <div class="kpi k-got"><span>Received</span><b style="color:var(--in)">${inrS(recvAll)}</b></div>
   <div class="kpi k-task"><span>Pending tasks as on date</span><b>${pendAll}</b></div>
  </div>
  <div class="grid21" style="margin:20px 0"><div class="card calcard">${calHeader(y,m)}${calHtml}</div><div class="card daypanel" id="dayPanel">${calPanel(y,m,byDue,byPrep)}</div></div>
  <div class="card" style="margin:0 0 20px"><h2 style="margin:0 0 6px">Spend by category</h2><p class="small mute" style="margin:0 0 8px">Share of this month's scheduled payments. Variable bills count at their estimate.</p>${pie(cats)}</div>
  <div class="grid2">
   <div class="dashleft"><div class="card insbox"><h2 style="margin:0 0 6px">Insights</h2><ul class="list ins">${insights(O,out,inn).map(t=>`<li>${t}</li>`).join('')}</ul></div>
   ${(()=>{const ot=openTasks();return`<div class="card" style="margin-top:16px"><div class="row" style="justify-content:space-between"><h2 style="margin:0">My tasks</h2>${S.canEdit?'<button class="sm" data-a="tasknew">+ Add</button>':''}</div>${ot.length?`<ul class="list" style="margin-top:8px">${ot.slice(0,7).map(t=>`<li><span class="t">${t.date<ymd(T)?'<span class="pill bad">Overdue</span> ':t.date===ymd(T)?'<span class="pill">Today</span> ':''}${esc(t.title)}<small>${dd(pd(t.date))}</small></span>${S.canEdit?`<button class="sm" data-a="tasksnooze" data-k="${t.id}" title="Push this reminder on by a week">Snooze 1w</button> <button class="sm" data-a="taskdone" data-k="${t.id}">Done</button>`:''}</li>`).join('')}</ul>${ot.length>7?`<p class="small mute">+${ot.length-7} more</p>`:''}`:'<p class="mute small" style="margin-top:8px">No open tasks. Add one to get a reminder on the bell.</p>'}</div>`})()}
   ${(()=>{const hs=(S.set.holidays||[]).filter(h=>h.date>=ymd(T)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,5);return hs.length?`<div class="card" style="margin-top:16px"><h2 style="margin:0 0 8px">Upcoming holidays</h2><ul class="list">${hs.map(h=>`<li><span class="d" style="width:auto">${dd(pd(h.date))}</span><span class="t">${esc(h.name||'Holiday')}</span></li>`).join('')}</ul></div>`:''})()}
   </div>
   <div>
     <div class="card"><h2 style="margin:0 0 6px">What each account must hold</h2><p class="small mute" style="margin:0 0 8px">Unpaid this month per bank account, with receipts still expected into it.</p>
     ${banks.map(([k,v])=>`<div class="bar compact"><span>${esc(k)}</span><span class="num">${inrS(v.o)}${v.i?` <span style="color:var(--in)">+${inrS(v.i)}</span>`:''}</span></div>`).join('')||'<p class="mute">All settled.</p>'}</div>
     <div class="card n7box" style="margin-top:16px"><h2>Next 7 days</h2>
     <ul class="list n7scroll">${next.slice(0,14).map(o=>`<li class="rowclick" data-a="view" data-k="item:${esc(o.id)}"><span class="d">${dd(o.due)}</span><span class="t">${esc(o.it.name)}<small>${esc(o.it.bank||o.it.cat)}${o.prep&&o.it.dir==='out'?' · prepare by '+dd(o.prep):''}</small></span><span class="num">${o.it.dir==='task'?'':o.none?'<span class="pill">no est.</span>':inrS(o.left)}<br>${stPill(o)}</span><button class="sm" data-a="rec" data-k="${o.id}|${o.per}">${o.it.dir==='task'?'Done':'Record'}</button></li>`).join('')||'<li class="mute">Nothing due in the next 7 days.</li>'}</ul>
     ${next.length>14?`<p class="small"><a href="#calendar">${next.length-14} more in the calendar</a></p>`:''}</div>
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
  const td=ymd(T),odt=openTasks().filter(t=>t.date<td),dut=openTasks().filter(t=>t.date===td);
  if(odt.length)r.push(`<b style="color:var(--bad)">${odt.length} personal task${odt.length>1?'s are':' is'} overdue</b>: ${odt.slice(0,3).map(t=>esc(t.title)).join(', ')}${odt.length>3?'…':''}.`);
  else if(dut.length)r.push(`<b>${dut.length} personal task${dut.length>1?'s':''} due today</b>: ${dut.slice(0,3).map(t=>esc(t.title)).join(', ')}.`);
  const oh=odAlerts();if(oh.length)r.push(`<b style="color:var(--bad)">${oh.length} OD/CC account${oh.length>1?'s are':' is'} near the limit</b>: ${oh.slice(0,3).map(h=>esc(h.bank)+' '+Math.round(h.util)+'%').join(', ')}. <a href="#project">See forecast</a>.`);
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
/* ---------- Personal tasks (per-user to-dos) ----------
 * Each task belongs to the user who created it (owner = their name) and is stored in the shared
 * settings blob under `tasks`, so it persists next to holidays with no new backend table. Every user
 * sees only their own. Reminders ride the existing in-app alert bell. Admin/Uploader can write settings;
 * a Viewer/Approver is read-only here (a per-user store for all roles is a backend follow-up). */
function myTasks(){return (S.set.tasks||[]).filter(t=>t.owner===S.me)}
function tasksOn(ds){return myTasks().filter(t=>t.date===ds)}
function openTasks(){return myTasks().filter(t=>!t.done).sort((a,b)=>(a.date||'').localeCompare(b.date||''))}
function saveTasks(list){return saveSet({tasks:list})}
function upsertTask(t){const list=[...(S.set.tasks||[])],i=list.findIndex(x=>x.id===t.id);if(i>=0)list[i]=t;else list.push(t);return saveTasks(list)}
function delTask(id){return saveTasks((S.set.tasks||[]).filter(x=>x.id!==id))}
function toggleTask(id){const list=[...(S.set.tasks||[])],t=list.find(x=>x.id===id);if(!t||t.owner!==S.me)return;t.done=!t.done;saveTasks(list)}
// One-time nudge (not per render): on load, push due/overdue open tasks to the alert bell.
function remindTasks(){const t=ymd(T),due=openTasks().filter(x=>x.date<=t);if(due.length)notify(`${due.length} personal task${due.length>1?'s':''} due or overdue: ${due.slice(0,3).map(x=>x.title).join(', ')}${due.length>3?'…':''}`,'warn')}
// On load: scheduled payments/receipts of THIS month still open — a nudge that runs from the 1st of the
// month up to each due date (due>=today). Paid/received or skipped drop out; once the due date passes it
// becomes the overdue alert instead. Mirrors remindTasks/remindCheques on the bell.
function remindDues(){const y=T.getFullYear(),m=T.getMonth(),due=occ(y,m).filter(o=>o.it.dir!=='task'&&o.st!=='done'&&o.st!=='skipped'&&o.due>=T).sort((a,b)=>a.due-b.due);if(due.length)notify(`${due.length} scheduled ${due.length>1?'items':'item'} due this month: ${due.slice(0,3).map(o=>o.it.name+' ('+dd(o.due)+')').join(', ')}${due.length>3?'…':''}`,'warn')}
function taskDlg(id,presetDate){
  if(!S.canEdit){alertMsg('You have view-only access, so tasks cannot be saved.');return}
  const t=id?(S.set.tasks||[]).find(x=>x.id===id):null;
  const v=t||{title:'',date:presetDate||ymd(T),note:''};
  const body=`<h2>${id?'Edit task':'New task'}</h2><p class="small mute">A personal reminder for you (${esc(S.me||'you')}). It shows on your calendar and the alert bell — it is not a payment and never touches balances.</p>
  <div class="form"><label class="full">Task${info('What to remind yourself to do. Example: Call KVB about the OD renewal.')}<input name="title" value="${esc(v.title)}" placeholder="e.g. Call KVB about the OD renewal" required></label>
  <label>Date${info('The day this reminder should pop up. Example: 22 Dec 2026.')}<input type="date" name="date" value="${esc(v.date)}" required></label>
  <label class="full">Note${info('Any extra detail for the reminder. Optional.')}<textarea name="note" rows="2">${esc(v.note||'')}</textarea></label></div>`;
  openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto" formnovalidate>Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save task</button>`,async(b,fd)=>{
    if(b==='del')return confirmDel('this task',()=>delTask(id));
    if(!fd.title.trim()){alertMsg('Add a task title.');return false}
    await upsertTask({id:id||('t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),owner:S.me,title:fd.title.trim(),date:fd.date,note:fd.note||'',done:t?.done||false,by:S.me||'',ts:t?.ts||Date.now()});
    toast('Task saved.');
  },{mid:true});
}
V.calendar=()=>{
  const[y,m]=S.ym;
  const{html,byDue,byPrep}=calGrid(y,m);
  return`<div class="wrap view"><div class="grid21"><div class="card calcard">${calHeader(y,m)}${html}</div><div class="card daypanel" id="dayPanel">${calPanel(y,m,byDue,byPrep)}</div></div></div>`;
};
// Category → inline icon (lucide paths) so each strip chip carries a glyph for its category, not just text.
const CICONS={
 card:'<rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>',
 zap:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
 home:'<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
 phone:'<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.18 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
 shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
 percent:'<line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
 bank:'<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
 coins:'<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
 tag:'<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>'};
const CATICON={'Credit Cards':'card','EMI':'percent','Rent':'home','Rent Receipt':'home','Maintenance':'home','Electricity':'zap','Telephone':'phone','Statutory':'bank','Club Bills':'coins','Chits':'coins','Interest':'percent','OD Interest':'percent','Life Insurance':'shield','Health Insurance':'shield','Vehicle Insurance':'shield','Property Tax':'bank','Follow-up':'bell'};
function catIcon(cat){return`<svg class="cicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${CICONS[CATICON[cat]||'tag']}</svg>`}
function catChip(cat){return cat?`<span class="chip">${catIcon(cat)}${esc(cat)}</span>`:''}
// Day-panel items as compact strips (name + category + firm/account, amount + status on one row) — not a stacked label:value table.
function tbl(L){if(!L.length)return'<p class="mute small">Nothing scheduled.</p>';
  return`<ul class="list dlist">${L.map(o=>{const inD=o.it.dir==='in',task=o.it.dir==='task',od=o.st==='overdue'||(o.st==='partial'&&o.due<T);
    const amt=task?'':(o.none?'<span class="asper">As per bill</span>':(inD?'+':'')+inrS(o.exp));
    const meta=[...new Set([o.it.party,o.it.bank,o.it.firm].filter(Boolean))].join(' · ');
    return`<li class="rowclick drow${od?' od':''}${o.st==='done'?' done':''}" data-a="view" data-k="item:${esc(o.id)}" title="${esc(o.it.name+' — '+meta)}"><span class="t"><b>${esc(o.it.name)}</b><small>${catChip(o.it.cat)}${esc(meta)}${o.it.ref?' · '+esc(o.it.ref):''}</small></span><span class="num${inD?' in':''}">${amt}<br>${stPill(o)}</span></li>`}).join('')}</ul>`}

function logTable(E){
  return`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>For</th><th>Mode · ref</th><th>Remarks</th><th class="num">Out</th><th class="num">In</th><th></th></tr></thead><tbody>${E.map(([k,l])=>{const it=S.items[l.item];return`<tr><td>${dmy(l.date)}</td><td>${esc(it?it.name:l.desc||'Entry')}${l.kind==='part'?' <span class="pill part">Part</span>':l.kind==='skip'?' <span class="pill">Skipped</span>':''}${l.status==='pending'?' <span class="pill">Pending approval</span>':''}<br><span class="small mute">${esc([l.firm||it?.firm,l.bank||it?.bank,it?.cat||l.cat].filter(Boolean).join(' · '))}</span></td><td>${esc([l.mode,l.ref].filter(Boolean).join(' · '))}</td><td>${esc(l.rem)}</td><td class="num">${l.dir!=='in'&&l.amt?inr(l.amt):''}</td><td class="num" style="color:var(--in)">${l.dir==='in'&&l.amt?inr(l.amt):''}</td><td><button class="sm" type="button" data-a="editlog" data-k="${esc(k)}">Edit</button></td></tr>`}).join('')}</tbody></table></div>`}
// Day-panel recorded entries as compact strips (matches the Due list above).
function logList(E){if(!E.length)return'<p class="mute small">No entries.</p>';
  return`<ul class="list dlist">${E.map(([k,l])=>{const it=S.items[l.item],inD=l.dir==='in';
    const amt=l.amt?(inD?'+':'')+inrS(l.amt):'';
    const meta=[...new Set([it?.party,l.bank||it?.bank,l.mode,l.ref,l.firm||it?.firm].filter(Boolean))].join(' · ');
    const tags=`${l.kind==='part'?'<span class="pill part">Part</span>':l.kind==='skip'?'<span class="pill">Skipped</span>':''}${l.status==='pending'?'<span class="pill">Pending</span>':''}`;
    return`<li class="drow" title="${esc((it?it.name:l.desc||'Entry')+' — '+meta)}"><span class="t"><b>${esc(it?it.name:l.desc||'Entry')}</b><small>${tags}${catChip(it?.cat)}${esc(meta)}</small></span><span class="num${inD?' in':''}">${amt}<br><button class="sm" type="button" data-a="editlog" data-k="${esc(k)}">Edit</button></span></li>`}).join('')}</ul>`}
// Curated bank master for the Add/Edit bank-account dropdown — keeps the field a fixed list (no free text).
const BANKS=['AU Small Finance Bank','Axis Bank','Bandhan Bank','Bank of Baroda','Bank of India','Bank of Maharashtra','Canara Bank','Central Bank of India','City Union Bank','CSB Bank','DCB Bank','Dhanlaxmi Bank','Federal Bank','HDFC Bank','ICICI Bank','IDBI Bank','IDFC First Bank','Indian Bank','Indian Overseas Bank','IndusInd Bank','Jammu & Kashmir Bank','Karnataka Bank','Karur Vysya Bank','Kotak Mahindra Bank','Punjab & Sind Bank','Punjab National Bank','RBL Bank','South Indian Bank','State Bank of India','Tamilnad Mercantile Bank','UCO Bank','Union Bank of India','Yes Bank'];

function bankDlg(id){
  if(!S.isAdmin)return;
  const b=id?brsBanks().find(x=>x.id===id):null;
  const v=b||{bank:'',branch:'',accNumber:'',accType:'Current',firm:'',odLimit:'',balance:0,balanceAsOf:ymd(T)};
  const firms=[...new Set(Object.values(S.items).map(i=>i.firm).filter(Boolean))].sort();
  const bankOpts=[...new Set([...BANKS,v.bank].filter(Boolean))].sort();
  const body=`<h2>${id?'Edit bank account':'Add bank account'}</h2>
  <div class="form">
  <label class="full">Bank${info('The bank this account is with. Example: Karur Vysya Bank.')}<select name="bank" required><option value="">— Select bank —</option>${bankOpts.map(bk=>`<option value="${esc(bk)}"${v.bank===bk?' selected':''}>${esc(bk)}</option>`).join('')}</select></label>
  <label>Branch${info('The branch name. Example: Dabagardens, Jagadamba.')}<input name="branch" value="${esc(v.branch)}" placeholder="Dabagardens, Jagadamba"></label>
  <label>Account number${info('The full account number, 6 to 18 digits.')}<input name="accNumber" value="${esc(v.accNumber)}" required inputmode="numeric" pattern="[0-9]{6,18}" maxlength="18" placeholder="6–18 digits" title="6 to 18 digits"></label>
  <label>Type${info('Current, OD, CC, Loan and so on.')}<select name="accType">${['Savings','Current','Overdraft (OD)','Cash Credit (CC)','Loan','Term Deposit','Escrow'].map(t=>`<option value="${esc(t)}"${v.accType===t?' selected':''}>${esc(t)}</option>`).join('')}</select></label>
  <label>Firm${info('Which of your firms owns this account.')}<input name="firm" value="${esc(v.firm)}" list="firms" placeholder="Firm this account belongs to"></label>
  <label>OD / CC limit ₹${info('The sanctioned limit, if this is an OD or CC account. Example: 2500000.')}<input type="number" step="0.01" name="odLimit" value="${esc(v.odLimit)}"></label>
  <label>Balance ₹${info('The closing balance on the As-of date. Later opening balances are counted forward from this.')} <span class="small mute">(closing figure — opening balances for any period are counted forward from this)</span><input type="number" step="0.01" name="balance" value="${esc(v.balance)}" required></label>
  <label>As of${info('The date that balance is true for. Example: 22 Dec 2026.')}<input type="date" name="balanceAsOf" value="${esc(v.balanceAsOf)}" required></label>
  </div><datalist id="firms">${firms.map(f=>`<option value="${esc(f)}">`).join('')}</datalist>`;
  openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto" formnovalidate>Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(bt,fd)=>{
    const banks=[...brsBanks()];
    if(bt==='del')return confirmDel('this bank account',()=>saveSet({banks:banks.filter(x=>x.id!==id)}));
    const acc=(fd.accNumber||'').trim();
    if(!fd.bank){dlgErr('Choose a bank from the list.');return false}
    if(!/^[0-9]{6,18}$/.test(acc)){dlgErr('Account number must be 6 to 18 digits.');return false}
    const rec={id:id||'b'+Date.now().toString(36),bank:fd.bank,branch:fd.branch||'',accNumber:acc,accType:fd.accType,firm:fd.firm,
      odLimit:fd.odLimit===''?null:+fd.odLimit,
      balance:+fd.balance||0,balanceAsOf:fd.balanceAsOf};
    const i=banks.findIndex(x=>x.id===rec.id);
    if(i>=0)banks[i]=rec;else banks.push(rec);
    await saveSet({banks});
  });
}
const BANK_TYPE_ORDER=['OD','CC','CA','SB','ES','LN','TD'];
// The statement balance to reconcile against: the most recent one entered on or before the view's
// as-on date (an entry "as on 8 Dec" still shows when viewing 9 Dec), not only an exact-date match.
function latestStmt(bankId,to){const st=S.set.stmt||{},pre=bankId+'@';let best=null,bd='';for(const k in st){if(k.indexOf(pre)!==0)continue;const d=k.slice(pre.length);if(d<=to&&d>bd){bd=d;best=st[k]}}return best}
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
  const rowHtml=(r,typeCell=`<td>${esc(r.type)}</td>`)=>{n++;const saved=latestStmt(r.id,to),diff=saved&&r.closingBalance!=null?diffPaise(saved.balance,r.closingBalance):null;
    const over=r.limit!=null&&r.odTillDateUsed!=null&&r.odTillDateUsed>r.limit;
    const usedOver=r.limit!=null&&r.usedAmount!=null&&r.usedAmount>r.limit;
    // Red row when the statement balance for this exact date wasn't entered, or it differs from our closing.
    const bad=!((S.set.stmt||{})[stmtKey(r.id,to)])||!!diff;
    return`<tr${bad?' class="rowbad"':''}><td class="num mute">${n}</td><td><button type="button" class="acctbtn" data-a="brshist" data-k="${r.id}" title="View history of ${esc(r.bankFull)}"><b>${esc(r.bankFull)}</b></button></td><td>${esc(r.firm)||'—'}</td>${typeCell}<td class="num">${esc(maskAcc(r.accountNo))}</td>
    <td class="num">${r.limit?inr(r.limit):'—'}</td><td class="num">${fb(r.openingBalance)}</td><td class="num"${usedOver?' style="color:var(--bad);font-weight:700"':''}>${r.usedAmount?inr(r.usedAmount):'—'}${usedOver?' <span class="pill bad">over limit</span>':''}</td><td class="num"${over?' style="color:var(--bad)"':''}>${r.odTillDateUsed!=null?inr(r.odTillDateUsed):'—'}${over?' <span class="pill bad">over limit</span>':''}</td>
    <td class="num">${saved?`${inr(saved.balance)}${saved.by||saved.notedAt?`<br><span class="small mute">${esc(saved.by||'')}${saved.by&&saved.notedAt?' · ':''}${saved.notedAt?fmtTs(saved.notedAt):''}</span>`:''}`:'—'}</td>
    <td class="num"><b>${fb(r.closingBalance)}</b></td>
    <td class="num">${diff==null?'—':diffHtml(diff)}</td></tr>`};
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
  <tbody>${running.map((r,i)=>`<tr${r.pending?' style="opacity:.55"':''}><td class="num mute">${i+1}</td><td>${dmy(r.date)}</td><td class="num">${esc(r.accountMask)}</td><td>${esc(r.type)}</td><td>${esc(r.firm)}</td><td><b>${esc(r.bank)}</b></td><td>${esc(r.chequeNo)}</td><td>${esc(r.partyName)}${r.pending?' <span class="pill">Pending approval</span>':''}</td>
  <td class="num" style="color:var(--in)">${r.amountIn?inr(r.amountIn):''}</td><td class="num">${r.amountOut?inr(r.amountOut):''}</td>${opening!=null?`<td class="num">${r.pending?'<span class="mute">—</span>':inr(r.balance)}</td>`:''}<td class="small mute">${esc(r.narration)}</td><td class="small mute">${esc(r.remarks)}</td></tr>`).join('')}</tbody>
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
    let bal=brsBalances(from,to,true);if(br.sheet==='odca')bal=bal.filter(r=>r.type==='OD'||r.type==='CA');
    const stmt=S.set.stmt||{};
    grid.push(['S.No','Bank','Firm','Type','Account No.','Limit','Opening balance','Used amount','OD till date used amount','Balance as per statement','Closing balance','Difference']);
    bal.forEach((r,i)=>{const saved=stmt[stmtKey(r.id,to)];const diff=saved&&r.closingBalance!=null?diffPaise(saved.balance,r.closingBalance)/100:'';grid.push([i+1,r.bankFull,r.firm,r.type,r.accountNo,r.limit??'',r.openingBalance??'',r.usedAmount,r.odTillDateUsed??'',saved?saved.balance:'',r.closingBalance??'',diff]);});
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
  const body=`<h2>${esc(b.bank)} · ${esc(f.accountMask||maskAcc(b.accNumber))}</h2>
  <p class="small mute">${esc(b.accType)}${b.firm?' · '+esc(b.firm):''} · opened at ${inr(b.balance)} as of ${esc(b.balanceAsOf)}${closing!=null?` · now <b>${inr(closing)}</b>`:''}</p>
  ${rows.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Party</th><th>Cheque / ref</th><th class="num">In</th><th class="num">Out</th><th class="num">Balance</th></tr></thead>
  <tbody>${running.map(r=>`<tr><td>${dmy(r.date)}</td><td>${esc(r.partyName)}</td><td>${esc(r.chequeNo)}</td><td class="num" style="color:var(--in)">${r.amountIn?inr(r.amountIn):''}</td><td class="num">${r.amountOut?inr(r.amountOut):''}</td><td class="num">${inr(r.balance)}</td></tr>`).join('')}</tbody>
  <tfoot><tr><td><b>${rows.length} ${rows.length===1?'entry':'entries'}</b></td><td></td><td></td><td class="num" style="color:var(--in)"><b>${inr(tin)}</b></td><td class="num"><b>${inr(tout)}</b></td><td class="num"><b>${inr((+b.balance||0)+tin-tout)}</b></td></tr></tfoot></table></div>`
  :'<p class="mute">No entries recorded against this account yet.</p>'}`;
  openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{});
}
/** Manual "balance as per statement" entry, per account, as of `to`. One centred popup so the figure
 *  has a clear home; editable by admin and uploaders; each save stamps who + when for traceability.
 *  Difference vs our closing updates live as you type. */
// Account-number <option>s for the popup, EXCLUDING any account that already has a saved statement for
// `date` — once saved, a figure is locked (it becomes that day's opening / closing) and can't be re-entered.
function stmtAcctOpts(date){
  const saved=S.set.stmt||{};
  return brsBanks().filter(b=>!saved[stmtKey(b.id,date)]).map(b=>`<option value="${b.id}">${esc(maskAcc(b.accNumber))} · ${esc(b.bank)}</option>`).join('');
}
// Bank · branch · firm · type for the picked account, fetched from Admin — shown under each row's select.
function stmtFactsLine(b){return b?[esc(b.bank),esc(b.branch),esc(b.firm),esc(b.accType)].filter(Boolean).join(' · '):''}
// One editable account+balance row. "+ Add row" appends more of these for the same day.
function stmtRowHtml(date){
  return`<div class="stmtrow"><div class="stmtrow-main"><select class="stmtAcctIn" aria-label="Account number"><option value="">— Account number —</option>${stmtAcctOpts(date)}</select><label class="stmtbal">Balance as per statement ₹${info('The closing balance from that account statement. Once saved it becomes the opening and closing for the day.')}<input type="number" step="0.01" class="stmtValIn" placeholder="Opening balance"></label></div><div class="stmtrow-facts small mute"></div></div>`;
}
// Accounts already entered for the date — shown locked, since the figure has become the day's opening / closing.
function stmtLockedHtml(date){
  const saved=S.set.stmt||{},rows=brsBanks().filter(b=>saved[stmtKey(b.id,date)]);
  if(!rows.length)return'';
  return`<div class="stmtlocked"><p class="small mute" style="margin:0 0 6px">Already entered for ${dmy(date)} — locked (this is the day's opening / closing):</p><ul class="list small">${rows.map(b=>{const s=saved[stmtKey(b.id,date)];return`<li><span class="t"><b>${esc(b.bank)}</b> <span class="mute num">${esc(maskAcc(b.accNumber))}</span></span><span class="num">${inr(s.balance)} <span title="Locked" aria-label="Locked">🔒</span></span></li>`}).join('')}</ul></div>`;
}
// Re-draw the locked list + reset to one fresh row whenever the date changes (what's locked depends on the date).
function stmtRebuild(){const d=($('#stmtDate')&&$('#stmtDate').value)||ymd(T);const lk=$('#stmtLocked'),rw=$('#stmtRows');if(lk)lk.innerHTML=stmtLockedHtml(d);if(rw)rw.innerHTML=stmtRowHtml(d)}
function stmtDlg(to){
  if(!S.canEdit)return;
  const banks=brsBanks();
  if(!banks.length){openDlg('<h2>Balance as per statement</h2><p class="mute">No bank accounts registered yet.</p>','<button value="cancel" class="pri">Close</button>',async()=>{},{mid:true});return}
  // A statement can't be dated in the future; default to today (or the view's as-on date if it's today-or-earlier).
  const date=to&&to<=ymd(T)?to:ymd(T);
  const body=`<h2>Balance as per statement <span class="small mute" style="font-weight:600">· ${dd(T)} ${T.getFullYear()}</span></h2>
  <p class="small mute">Pick the statement date, then add each account's closing balance from its own bank statement. Selecting an account number fills in its bank, branch, firm and type from Admin. A balance once saved <b>cannot be changed</b> — it becomes that day's opening / closing. Use <b>+ Add row</b> to enter more accounts for the same day.</p>
  <div class="form"><label>Statement date${info('The date on the bank statement you are entering. Cannot be in the future.')}<input type="date" id="stmtDate" value="${esc(date)}" max="${esc(ymd(T))}"></label></div>
  <div id="stmtLocked">${stmtLockedHtml(date)}</div>
  <div id="stmtRows">${stmtRowHtml(date)}</div>
  <p style="margin:10px 0 0"><button type="button" class="sm" data-a="stmtAddRow">+ Add row</button></p>`;
  openDlg(body,`<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save balances</button>`,async b=>{
    if(b!=='save')return;
    const d=($('#stmtDate')&&$('#stmtDate').value)||date;
    const saved={...(S.set.stmt||{})},picked=new Set();let count=0,err='';
    for(const r of wd.querySelectorAll('#stmtRows .stmtrow')){
      const acctId=(r.querySelector('.stmtAcctIn')||{}).value||'',val=((r.querySelector('.stmtValIn')||{}).value||'').trim();
      if(!acctId&&val==='')continue;
      if(!acctId){err='Pick an account for every balance you enter.';break}
      if(val===''){err='Enter the balance for each account row, or clear the account.';break}
      if(saved[stmtKey(acctId,d)]){err='That account already has a statement balance for '+dmy(d)+' — it cannot be changed.';break}
      if(picked.has(acctId)){err='Each account can be entered only once per day.';break}
      picked.add(acctId);saved[stmtKey(acctId,d)]={balance:+val,notedAt:new Date().toISOString(),by:S.me||''};count++;
    }
    if(err){dlgErr(err);return false}
    if(!count){dlgErr('Add at least one account and its balance.');return false}
    await saveSet({stmt:saved});
    toast(count>1?count+' statement balances saved.':'Statement balance saved.');
  },{mid:true});
}
const BRS_TABS=[['all','All'],['odca','OD/CA'],['day','Day statement'],['periodic','Periodic statement']];
const BRS_TYPES=[['all','All types'],['odca','OD / CA'],['SB','Savings'],['CA','Current'],['CC','Cash Credit'],['ES','Escrow'],['TD','Term Deposit'],['LN','Loan']];
const BRS_PERIODS=[['tw','This week'],['tm','This month'],['lm','Last month'],['tfy','This FY'],['lfy','Last FY'],['custom','Custom range…']];
/* Maker-checker queue, shown on BRS. Approvers/Admins get Approve/Reject per entry; everyone else sees a
 * read-only "awaiting approval" note. Pending money is NOT in any balance until released. */
function brsPendingCard(){
  const p=pendingLogs();if(!APPROVALS||!p.length)return'';
  const net=p.reduce((s,l)=>s+(l.dir==='in'?+l.amt||0:-(+l.amt||0)),0);
  if(!S.canApprove)return`<div class="card" style="margin:12px 0;border-left:3px solid var(--part,#c77d14)"><p class="small" style="margin:0"><b>${p.length} entr${p.length>1?'ies':'y'} awaiting approval.</b> Not counted in any balance until an Approver or Admin releases ${p.length>1?'them':'it'}.</p></div>`;
  const row=l=>{const b=bankOf(l),f=brsFacts(b);return`<tr><td>${esc(l.date)}</td><td><b>${esc(b?b.bank:'—')}</b> <span class="small mute num">${esc(f.accountMask)}</span></td><td>${esc(S.items[l.item]?.name||l.desc||'Entry')}${l.narration?`<br><span class="small mute">${esc(l.narration)}</span>`:''}</td><td class="num">${l.dir==='in'?`<span style="color:var(--in)">+${inr(l.amt)}</span>`:inr(l.amt)}</td><td class="small mute">${esc(l.by||'—')}</td><td><button class="sm pri" type="button" data-a="pfapprove" data-k="${l.id}">Approve</button> <button class="sm" type="button" data-a="pfreject" data-k="${l.id}">Reject</button></td></tr>`};
  return`<div class="card" style="margin:12px 0;padding:0;border-left:3px solid var(--part,#c77d14)">
   <div class="row" style="justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line)"><h2 style="margin:0">Awaiting approval · ${p.length}</h2><span class="small mute">Net ${inrS(net)} held out of balances</span></div>
   <div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Bank</th><th>For</th><th class="num">Amount</th><th>Entered by</th><th></th></tr></thead><tbody>${p.map(row).join('')}</tbody></table></div>
  </div>`;
}
V.brs=()=>{
  const br=S.brs,banks=brsBanks(),todayIso=ymd(T);
  // Day/Periodic run on the chosen range. All/OD-CA are a balance snapshot: opening = FY-start close,
  // closing = today, so Used amount is the FY-to-date draw-down and reconciles (closing = opening − used).
  const ranged=br.sheet==='day'||br.sheet==='periodic';
  const[fyFrom]=periodRange('tfy');
  const from=ranged?br.from:fyFrom,to=ranged?br.to:todayIso;
  const dayRows=brsDayRows({from,to,bankAccountId:br.bankId==='all'?undefined:br.bankId});
  let bal=brsBalances(from,to,!ranged);
  if(br.sheet==='odca')bal=bal.filter(r=>r.type==='OD'||r.type==='CA');
  if(br.type&&br.type!=='all')bal=bal.filter(r=>br.type==='odca'?(r.type==='OD'||r.type==='CA'):r.type===br.type);
  if(br.bankId!=='all')bal=bal.filter(r=>r.id===br.bankId);
  const t=brsTotals(dayRows);
  // Never net cash against borrowings: show liquid cash and drawn credit as two separate figures.
  const cashAssets=bal.filter(r=>['SB','CA','TD','ES'].includes(r.type)).reduce((s,r)=>s+Math.max(0,r.closingBalance||0),0);
  const borrowings=bal.filter(r=>['OD','CC','LN'].includes(r.type)).reduce((s,r)=>s+Math.max(0,-(r.closingBalance||0)),0);
  const bank=banks.find(b=>b.id===br.bankId);
  const openingForDay=bank?balanceAt(bank,brsEntries(),dayBefore(from)):null;
  const title={all:'All Bank Balances',odca:'OD / CA Balances',day:'Day Bank Statement',periodic:'Periodic Statement'}[br.sheet];
  return`<div class="wrap view brsview">
  <div class="kpis" style="margin-top:0">
   <div class="kpi"><span>In this range</span><b style="color:var(--in)">${inrS(t.totalIn)}</b></div>
   <div class="kpi"><span>Out this range</span><b>${inrS(t.totalOut)}</b></div>
   <div class="kpi"><span>Net movement</span><b${t.net<0?' style="color:var(--bad)"':''}>${inrS(t.net)}</b></div>
   <div class="kpi"><span>Cash across banks</span><b style="color:var(--in)">${inrS(cashAssets)}</b></div>
   <div class="kpi"><span>Borrowings drawn</span><b${borrowings?' style="color:var(--bad)"':''}>${inrS(borrowings)}</b></div>
  </div>
  ${brsPendingCard()}
  ${(()=>{const showDates=br.sheet==='day'||(br.sheet==='periodic'&&br.period==='custom');return`<div class="brsbar">
   <div class="chips">${BRS_TABS.map(([k,l])=>`<button type="button" class="sm${br.sheet===k?' on':''}" data-a="brssheet" data-k="${k}">${l}</button>`).join('')}</div>
   <select id="brsBank" aria-label="Bank account"><option value="all">All bank accounts</option>${banks.map(b=>`<option value="${b.id}"${br.bankId===b.id?' selected':''}>${esc(b.bank)} · ${esc(maskAcc(b.accNumber))}</option>`).join('')}</select>
   ${br.sheet!=='day'?`<select id="brsType" aria-label="Account type">${BRS_TYPES.map(([k,l])=>`<option value="${k}"${br.type===k?' selected':''}>${l}</option>`).join('')}</select>`:''}
   ${br.sheet==='periodic'?`<select id="brsPeriodSel" aria-label="Period">${BRS_PERIODS.map(([k,l])=>`<option value="${k}"${br.period===k?' selected':''}>${l}</option>`).join('')}</select>`:''}
   ${showDates?`<input type="date" id="brsFrom" value="${esc(br.from)}" max="${esc(br.to)}" aria-label="From"><span class="small mute">to</span><input type="date" id="brsTo" value="${esc(br.to)}" min="${esc(br.from)}" aria-label="To">`:''}
  </div>`})()}
  <div class="card" style="padding:0">
   <div class="row" style="justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line)">
    <div class="row" style="gap:10px"><h2 style="margin:0">${title}</h2><span class="small mute num">${from===to?'as on '+dd(pd(to)):dd(pd(from))+' — '+dd(pd(to))}${br.sheet==='day'&&bank?' · '+esc(bank.bank)+' '+esc(maskAcc(bank.accNumber)):''}</span></div>
    <div class="row" style="gap:8px"><button class="sm" type="button" data-a="export">Export sheet</button><button class="sm" type="button" data-a="print">Print</button>${S.canEdit?`<button class="sm" type="button" data-a="stmtdlg" data-to="${esc(to)}">Balance as per statement</button>`:''}<button class="pri sm" type="button" data-a="rec" data-bank="${esc(bank?bank.id:'')}">+ Add entry</button></div>
   </div>
   <div id="brsPrint"><div class="brsprinthead"><div class="phl">Generated on ${dmy(ymd(T))}</div><div class="pht">${esc(title)}</div><div class="phr">${from===to?'As on '+dmy(to):'From '+dmy(from)+' to '+dmy(to)}</div></div>${br.sheet==='day'?brsDayTable(dayRows,br.bankId==='all'?null:openingForDay,t):brsBalancesTable(bal,from,to)}</div>
  </div>${banks.length?`<p class="small mute" style="margin-top:8px">${banks.length} account${banks.length!==1?'s':''} registered.</p>`:''}
  </div>`;
};

const detailLabel=i=>[i.ref,i.bank].filter(Boolean).join(' · ');
// Master "Type" filter: a plain-English payment type derived from the item. Card = credit-card dues;
// Advance = anything named/categorised as an advance (no dedicated flag in the data model yet); the
// rest are the ordinary paid/received items.
const payType=i=>i.cat==='Credit Cards'?'card':(/advance/i.test([i.name,i.cat,i.party,i.ref].filter(Boolean).join(' '))?'advance':'full');
V.schedule=()=>{
  const f=S.f,all=Object.entries(S.items);
  const cats=[...new Set(all.map(([,i])=>i.cat))].sort(),firms=[...new Set(all.map(([,i])=>i.firm).filter(Boolean))].sort();
  const details=f.cat?[...new Set(all.filter(([,i])=>i.cat===f.cat).map(([,i])=>detailLabel(i)).filter(Boolean))].sort():[];
  const q=f.q.toLowerCase(),L=all.filter(([,i])=>(!f.cat||i.cat===f.cat)&&(!f.detail||detailLabel(i)===f.detail)&&(!f.firm||i.firm===f.firm)&&(!f.ptype||payType(i)===f.ptype)&&(!f.st||i.status===f.st)&&(!q||[i.name,i.party,i.ref,i.bank,i.notes].join(' ').toLowerCase().includes(q))).sort((a,b)=>a[1].cat.localeCompare(b[1].cat)||(+a[1].due)-(+b[1].due));
  const fq={monthly:'Monthly',yearly:'Yearly',quarterly:'Quarterly',halfyearly:'Half-yearly'};
  // Dues now: outstanding (overdue / part-paid / due-today) occurrences per item over a recent window.
  const dueMap={};occRange(addD(T,-93),addD(T,7)).forEach(o=>{if(o.it.dir==='task'||o.left<=0)return;if(o.st==='overdue'||o.st==='partial'||(o.st==='pending'&&o.due<=T)){const d=dueMap[o.id]=dueMap[o.id]||{amt:0,overdue:false,due:o.due};d.amt+=o.left;if(o.st==='overdue')d.overdue=true;if(o.due<d.due)d.due=o.due}});
  const totalDue=Object.values(dueMap).reduce((s,d)=>s+d.amt,0),dueCount=Object.keys(dueMap).length;
  return`<div class="wrap view"><div class="row" style="justify-content:flex-end"><button class="pri sm" data-a="newitem">+ Add entry</button></div>
  <p class="mute" style="margin:4px 0 0">${all.length} entries · ${all.filter(([,i])=>i.status==='active').length} active · ${all.filter(([,i])=>i.status==='review').length} need review${all.some(([,i])=>i.status==='delete')?` · ${all.filter(([,i])=>i.status==='delete').length} pending deletion`:''}. Only active entries count in the dashboard and calendar.${totalDue?` · <b style="color:var(--bad)">${inrS(totalDue)}</b> currently due across ${dueCount} ${dueCount===1?'entry':'entries'}`:''}</p>
  <div class="form" style="margin:10px 0 12px"><label>Type<select id="ftype"><option value="">All types</option>${[['full','Paid / received'],['card','Card payment'],['advance','Advance']].map(([v,l])=>`<option value="${v}"${f.ptype===v?' selected':''}>${l}</option>`).join('')}</select></label>
  <label>Category<select id="fcatSel"><option value="">All categories</option>${cats.map(c=>`<option value="${esc(c)}"${f.cat===c?' selected':''}>${esc(c)}</option>`).join('')}</select></label>
  <label>Firm<select id="ffirm"><option value="">All firms</option>${firms.map(x=>`<option value="${esc(x)}"${f.firm===x?' selected':''}>${esc(x)}</option>`).join('')}</select></label>
  <label>Search<input id="fq" value="${esc(f.q)}" placeholder="Name, payee, account, ref…"></label>
  ${details.length?`<label>${esc(f.cat)} no. / account<select id="fdetail"><option value="">All</option>${details.map(d=>`<option value="${esc(d)}"${f.detail===d?' selected':''}>${esc(d)}</option>`).join('')}</select></label>`:''}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Category</th><th>Firm</th><th>Account · mode</th><th>Due</th><th class="num">Amount</th><th class="num">Dues now</th><th></th></tr></thead><tbody>
  ${L.map(([id,i])=>`<tr class="rowclick" data-a="view" data-k="item:${esc(id)}"><td><b>${esc(i.name)}</b>${i.status!=='active'?` <span class="pill rev">${i.status==='review'?'Needs review':i.status==='delete'?'Pending deletion':'Closed'}</span>`:''}${i.party?`<br><span class="small mute">${esc(i.party)}</span>`:''}${i.ref?`<br><span class="small mute">${esc(i.ref)}</span>`:''}</td><td>${esc(i.cat)}${i.dir==='in'?' <span class="pill in">In</span>':''}</td><td>${esc(i.firm)}</td><td>${esc([i.bank,i.mode].filter(Boolean).join(' · '))}</td><td>${i.freq==='monthly'?'Due on '+esc(i.due):esc(fq[i.freq]||i.freq)+': '+esc(i.due)+' '+(i.months||[]).map(x=>MN[x-1]?.slice(0,3)).join(', ')}${i.prep&&i.freq==='monthly'&&i.dir==='out'?`<br><span class="small mute">cheque to be prepared on or before ${esc(i.prep)}</span>`:''}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):i.dir==='task'?'':`<span class="small mute">As per bill${i.est?'<br>est. '+inr(i.est):''}</span>`}</td><td class="num">${dueMap[id]?`<b style="color:${dueMap[id].overdue?'var(--bad)':'var(--ink)'}">${inr(dueMap[id].amt)}</b><br><span class="small mute">${dueMap[id].overdue?'overdue ':'due '}${dd(dueMap[id].due)}</span>`:'<span class="mute">—</span>'}</td><td><button class="sm" type="button" data-a="view" data-k="item:${id}">View</button> <button class="sm" type="button" data-a="edititem" data-k="${id}">Edit</button></td></tr>`).join('')}</tbody></table></div></div>`;
};

V.setup=()=>{
  const H=[...(S.set.holidays||[])].sort((a,b)=>a.date.localeCompare(b.date));
  return`<div class="wrap view">
  <div class="grid2"><div><h2>Bank holidays</h2><form class="row" id="holF"><label style="flex:1 1 140px">Date<input type="date" name="date" required></label><label style="flex:2 1 200px">Name<input name="name" placeholder="Sankranti"></label><button class="pri" style="align-self:flex-end">Add</button></form>
  <ul class="list" style="margin-top:10px">${H.map(h=>`<li><span class="d" style="width:auto">${dmy(h.date)}</span><span class="t">${esc(h.name)}</span><button class="sm" type="button" data-a="delhol" data-k="${esc(h.date)}">Remove</button></li>`).join('')||'<li class="mute">No holidays added. Sundays are always treated as holidays.</li>'}</ul></div>
  <div><h2>Rules</h2><form id="setF" class="form" style="grid-template-columns:1fr">
  <label style="display:flex;gap:10px;align-items:center;color:var(--ink)"><input type="checkbox" name="sat24" style="width:22px;min-height:22px"${S.set.sat24?' checked':''}> Treat 2nd and 4th Saturdays as bank holidays</label>
  <label>Buffer on variable bills (%)<input type="number" name="buffer" min="0" max="100" value="${+S.set.buffer||0}"></label>
  <label>Prepare annual / periodic payments this many days early<input type="number" name="lead" min="0" max="60" value="${+S.set.lead||7}"></label>
  <label>Alert when an OD / CC account is drawn beyond (%)<input type="number" name="odAlert" min="1" max="100" value="${+S.set.odAlert||85}"></label>
  <p><button class="pri">Save settings</button></p></form>
  <h2 style="margin-top:20px">Data</h2><p class="small mute">Copy everything (schedule, payment log, settings) as JSON for a backup.</p><button class="sm" data-a="json">Copy backup JSON</button></div></div></div>`;
};

/** Admin-only: the bank accounts behind BRS. BRS itself stays pure read-only visualisation —
 *  every add / edit / delete of an account, and its balance-as-of anchor, happens here instead. */
V.admin=()=>{
  const banks=brsBanks();
  const pendingEdit=Object.entries(S.items).filter(([,i])=>i.status==='review');
  const pendingDel=Object.entries(S.items).filter(([,i])=>i.status==='delete');
  const stmtPend=Object.entries(S.set.stmtPending||{});
  const pending=pendingEdit.length+pendingDel.length+stmtPend.length;
  const tab=({accounts:1,needs:APPROVALS,sync:1}[S.admTab]?S.admTab:'accounts');
  const TABS=[['accounts','Bank accounts'],...(APPROVALS?[['needs','Needs approval',pending]]:[]),['sync','Sync & backup']];

  const accountsBlock=`
  ${banks.length?`<div class="scroll"><table class="stack"><thead><tr><th>Bank</th><th>Account No.</th><th>Type</th><th>Firm</th><th class="num">OD/CC limit</th><th class="num">Balance</th><th>As of</th><th></th></tr></thead>
  <tbody>${banks.map(b=>`<tr><td><b>${esc(b.bank)}</b></td><td class="num">${esc(maskAcc(b.accNumber))}</td><td>${esc(b.accType)}</td><td>${esc(b.firm)||'—'}</td><td class="num">${b.odLimit?inr(b.odLimit):'—'}</td><td class="num">${inr(b.balance)}</td><td>${dmy(b.balanceAsOf)}</td><td><button class="sm" type="button" data-a="editbank" data-k="${b.id}">Edit</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="mute">No bank accounts yet. Add one to start tracking it on BRS.</p>'}`;

  const itemsCard=(pendingEdit.length+pendingDel.length)?`<div class="card" style="margin:16px 0 0"><p class="small mute" style="margin:0 0 10px">Changes submitted on the Master page by a non-Admin.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Item</th><th>Firm</th><th class="num">Amount</th><th>Requested</th><th>Submitted</th><th></th></tr></thead><tbody>
  ${pendingEdit.map(([id,i])=>`<tr><td><b>${esc(i.name)}</b></td><td>${esc(i.firm)}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):'—'}</td><td>New / edit</td><td>${i.hist&&i.hist.length?dd(new Date(i.hist[i.hist.length-1].at)):''}</td><td><button class="sm" type="button" data-a="view" data-k="item:${id}">View</button> <button class="sm" type="button" data-a="edititem" data-k="${id}">Edit</button></td></tr>`).join('')}
  ${pendingDel.map(([id,i])=>`<tr><td><b>${esc(i.name)}</b></td><td>${esc(i.firm)}</td><td class="num">${i.amt!=null&&i.amt!==''?inr(i.amt):'—'}</td><td>Delete</td><td>${i.hist&&i.hist.length?dd(new Date(i.hist[i.hist.length-1].at)):''}</td><td><button class="sm" type="button" data-a="approvedel" data-k="${id}">Delete</button> <button class="sm" type="button" data-a="rejectdel" data-k="${id}">Restore</button></td></tr>`).join('')}
  </tbody></table></div></div>`:'';
  const stmtCard=stmtPend.length?`<div class="card" style="margin:16px 0 0;padding:0">
  <div class="row" style="justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line)"><h2 style="margin:0">Statement balance changes</h2><span class="small mute">${stmtPend.length} to review</span></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Bank account</th><th>As on</th><th class="num">Current</th><th class="num">Proposed</th><th>Requested by</th><th></th></tr></thead><tbody>
  ${stmtPend.map(([key,pc])=>{const at=key.indexOf('@'),bkId=key.slice(0,at),asOf=key.slice(at+1),bk=bankById(bkId);return`<tr><td><b>${esc(bk?bk.bank:'—')}</b>${bk?` <span class="small mute num">${esc(maskAcc(bk.accNumber))}</span>`:''}${bk&&bk.firm?`<br><span class="small mute">${esc(bk.firm)}</span>`:''}</td><td>${esc(dd(pd(asOf)))}</td><td class="num">${inr(pc.prev)}</td><td class="num"><b>${inr(pc.balance)}</b></td><td class="small mute">${esc(pc.by||'—')}${pc.at?'<br>'+fmtTs(pc.at):''}</td><td><button class="sm pri" type="button" data-a="stmtapprove" data-k="${esc(key)}">Approve</button> <button class="sm" type="button" data-a="stmtreject" data-k="${esc(key)}">Reject</button></td></tr>`}).join('')}
  </tbody></table></div></div>`:'';
  const needsBlock=(itemsCard||stmtCard)?itemsCard+stmtCard:'<p class="mute" style="margin-top:16px">Nothing is waiting for approval.</p>';

  const syncBlock=`${(()=>{const cs=S.contactSync;return`<div class="card" style="margin:16px 0 0"><h2 style="margin:0 0 4px">Contact Master sync</h2>
  <p class="small mute">Parties from TenderDocs, FinancialDocs, PayDesk and the Contact Master are cached here for the pickers (name/party fields). It refreshes automatically once a day. ${cs===undefined?'Checking…':cs===null?'Status unavailable.':cs.configured?`<b>${cs.count}</b> contact${cs.count===1?'':'s'} cached${cs.lastSynced?' · last synced '+new Date(cs.lastSynced).toLocaleString():' · not synced yet'}${cs.lastError?' · last error: '+esc(cs.lastError):''}`:'Sync key not configured — set <code>MyHe__ContactSyncKey</code> on the server.'}</p>
  ${cs&&cs.configured?`<button class="sm" type="button" data-a="syncnow"${cs.syncing?' disabled':''}>${cs.syncing?'Syncing…':'Sync now'}</button>`:''}</div>`})()}
  <div class="card" style="margin:16px 0 0"><h2 style="margin:0 0 4px">Monthly backup</h2>
  <p class="small mute">Download a month pack — the bank reconciliation sheet, the day-wise entries and the full register for the month, as one printable HTML file to keep in your Drive folder. A daily end-of-day copy is also pushed to Drive automatically once the server backup is configured.</p>
  <div class="row" style="gap:8px;align-items:center"><input type="month" id="packMonth" value="${new Date().toISOString().slice(0,7)}" style="width:auto;min-width:160px"><button class="pri sm" type="button" data-a="monthpack">Download month pack</button></div></div>`;

  const body={accounts:accountsBlock,needs:needsBlock,sync:syncBlock}[tab];
  const headBtn=tab==='accounts'?'<button class="pri sm" type="button" data-a="addbank">+ Bank account</button>':'';
  return`<div class="wrap view"><div class="row" style="justify-content:flex-end;min-height:0">${headBtn}</div>
  <div class="chips" style="margin:14px 0 4px">${TABS.map(([k,l,n])=>`<button type="button" class="sm${tab===k?' on':''}" data-a="admtab" data-k="${k}">${l}${n?` <span class="navbadge">${n>99?'99+':n}</span>`:''}</button>`).join('')}</div>
  ${body}
  </div>`;
};

// Cheque register as its own top-level page (sidebar tab below Master). Adding/editing books is Admin-only.
V.cheques=()=>`<div class="wrap view"><div class="row" style="justify-content:flex-end">${S.isAdmin?'<button class="pri sm" type="button" data-a="cheqbook">+ Cheque book</button>':''}</div>
  ${cheqBlock()}
  </div>`;

/* ---------- Cheque register ----------
 * Cheque books are stored in settings (S.set.cheqBooks). "Used" leaves are NOT a separate ledger —
 * they are derived from the BRS entries themselves: any log with mode "Cheque" whose number falls in
 * a book's range counts as issued. One source of truth (the register), so the two never drift. */
const cheqBooks=()=>S.set.cheqBooks||[];
// Last run of digits in the ref field = the cheque number (handles "312345", "CHQ 312345", prefixes).
function parseChequeNo(ref){const m=/(\d+)\s*$/.exec(String(ref==null?'':ref).trim());return m?+m[1]:null}
// The only payment modes this app offers. NEFT & RTGS "refer to cheque" (the owner's wording): they
// carry a cheque number and are tracked against cheque books, Online carries a UTR, Autodebit neither.
const MODES=['NEFT','RTGS','Cheque','PhonePe','Online','Autodebit','Third Party'];
// Standing statutory / government payees that aren't in the synced Contact Master but are always needed
// in the party pickers. Merged into S.parties by loadParties().
const EXTRA_PARTIES=['GVMC'];
const chequeMode=m=>/neft|rtgs|cheque/i.test(m||'');
const utrMode=m=>/online|phonepe/i.test(m||'');
const MODE_OPTS=cur=>MODES.map(x=>`<option value="${x}"${x===cur?' selected':''}>${x}</option>`).join('');
// Some seeded items carry modes that no longer exist (Cheque, SI). Map them to the current set on load
// so the Master page and pickers never show a dropped mode; editing such an item then persists the fix.
const MODE_FIX={Cheque:'NEFT',SI:'Autodebit'};
const normItemModes=items=>{for(const k in items){const m=items[k]&&items[k].mode;if(m&&MODE_FIX[m])items[k].mode=MODE_FIX[m]}return items};
// A party is always picked from the synced Contact Master — never typed/created here. Keeps the current
// value selectable (for legacy entries) and is filled with the full list by loadParties() after mount.
/* Some categories name a BANK, not a contact — a card issuer. Those get the registered-bank
 * datalist instead of the Contact Master picker (loadParties only fills select.partySel). */
function partyControl(cat,val,opts){
  const p=CATS[cat];
  /* Card issuers come from the same bank master used to add an account, plus any bank already
   * registered. ponytail: issuers that are not banks here (Amex, Diners) need adding to BANKS. */
  if(p&&p.partyList==='banks')return pickList('party',val,[...new Set([...BANKS,...brsBanks().map(b=>b.bank)])].sort(),
    {required:!!(opts&&opts.required),empty:'— Select issuing bank —'});
  return partySelect('party',val,opts);
}
/* A category with lockDir can only go one way — a credit-card bill is always a Payment, never a
 * Receipt or a follow-up. The other options are disabled, not hidden, so it still reads as a
 * choice already made for you. */
function lockDir(F,p){
  const sel=F.elements.dir;if(!sel)return;
  const fixed=p&&p.lockDir?p.dir:'';
  [...sel.options].forEach(o=>{o.disabled=!!fixed&&o.value!==fixed});
  if(fixed)sel.value=fixed;
}
function partySelect(name,val,opts){opts=opts||{};const v=val||'';return`<select name="${name}" class="partySel"${opts.id?` id="${opts.id}"`:''}${opts.required?' required':''} data-sel="${esc(v)}"><option value="">— Select party —</option>${v?`<option value="${esc(v)}" selected>${esc(v)}</option>`:''}</select>`}
const isChequeMode=m=>/che?que|chq|neft|rtgs/i.test(m||'');
const cheqLabel=(book,no)=>((book&&book.prefix)||'')+no;
// Every cheque number already issued from a given account (across all its books), as a Set.
function usedChequeNos(bankId){const s=new Set();Object.values(S.logs).forEach(l=>{if(!isChequeMode(l.mode)||l.dir==='in')return;const bk=bankOf(l);if(!bk||bk.id!==bankId)return;const n=parseChequeNo(l.ref);if(n!=null)s.add(n)});return s}
// Leaf accounting for one book.
function cheqStat(b){const used=usedChequeNos(b.bankId),start=+b.startNo||0,total=+b.leaves||0;let u=0;for(let i=0;i<total;i++)if(used.has(start+i))u++;const left=total-u,remindAt=Math.max(20,+b.remindAt||20);return{total,used:u,left,remindAt,low:left<=remindAt,pct:total?Math.min(100,Math.round(u/total*100)):0}}
const cheqLow=()=>cheqBooks().map(b=>({b,...cheqStat(b)})).filter(x=>x.low);
function remindCheques(){const low=cheqLow();if(low.length)notify(`${low.length} cheque book${low.length>1?'s':''} running low: ${low.slice(0,3).map(x=>(bankById(x.b.bankId)||{}).bank+' ('+x.left+' left)').join(', ')}`,'warn')}
// Unused cheque numbers for an account, in order, newest book first by start number.
function availableCheques(bankId){const used=usedChequeNos(bankId),out=[];cheqBooks().filter(b=>b.bankId===bankId).forEach(b=>{const start=+b.startNo||0,total=+b.leaves||0;for(let i=0;i<total;i++){const no=start+i;if(!used.has(no))out.push({no,label:cheqLabel(b,no),book:b})}});return out.sort((a,b)=>a.no-b.no)}
const cheqParty=l=>{const it=l.item&&S.items[l.item];return it?it.name:(l.desc||'—')};
// Every issued cheque across all accounts, newest first — the register's transaction history.
function cheqTxns(){const books=cheqBooks(),rows=[];Object.entries(S.logs).forEach(([id,l])=>{if(!isChequeMode(l.mode)||l.dir==='in')return;const no=parseChequeNo(l.ref);if(no==null)return;const bk=bankOf(l);if(!bk)return;const book=books.find(b=>b.bankId===bk.id&&no>=(+b.startNo)&&no<=(+b.startNo+(+b.leaves||0)-1));rows.push({logId:id,l,no,label:cheqLabel(book,no),bank:bk,book})});return rows.sort((a,b)=>(b.l.date||'').localeCompare(a.l.date||'')||b.no-a.no)}

function cheqBlock(){
  const books=cheqBooks(),low=cheqLow(),txns=cheqTxns();
  const banner=low.length?`<div class="card" style="margin:16px 0 0;background:rgba(197,48,48,.06);border-color:rgba(197,48,48,.3)"><p class="small" style="margin:0"><b style="color:var(--bad)">${low.length} cheque book${low.length>1?'s':''} running low.</b> ${low.map(x=>`${esc((bankById(x.b.bankId)||{}).bank||'—')} — ${x.left} of ${x.total} leaves left`).join(' · ')}. Order a new book before it runs out.</p></div>`:'';
  const booksCard=books.length?`<div class="card" style="margin:16px 0 0;padding:0">
   <div class="row" style="justify-content:space-between;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line)"><h2 style="margin:0;font-size:1.05rem">Cheque books</h2><span class="small mute">${books.length} book${books.length>1?'s':''}</span></div>
   <div class="scroll"><table class="stack"><thead><tr><th>Bank account</th><th class="num">A/C No.</th><th class="num">Series</th><th class="num">Leaves</th><th class="num">Used</th><th class="num">Left</th><th>Status</th><th></th></tr></thead>
   <tbody>${books.map(b=>{const st=cheqStat(b),bk=bankById(b.bankId),s=+b.startNo||0,e=s+(+b.leaves||0)-1;
     return`<tr><td>${bk?`<button type="button" class="linklike" data-a="bankcheques" data-k="${esc(bk.id)}"><b>${esc(bk.bank)}</b></button>`:'<b>—</b>'}${bk&&bk.firm?`<br><span class="small mute">${esc(bk.firm)}</span>`:''}</td><td class="num">${esc(bk?maskAcc(bk.accNumber):'')}</td><td class="num">${esc(cheqLabel(b,s))}–${esc(cheqLabel(b,e))}</td><td class="num">${st.total}</td><td class="num">${st.used}</td><td class="num"><b${st.low?' style="color:var(--bad)"':''}>${st.left}</b></td>
     <td style="min-width:140px"><div style="height:7px;background:var(--line);border-radius:4px;overflow:hidden;margin-bottom:4px"><div style="height:100%;width:${st.pct}%;background:${st.low?'var(--bad)':'var(--ink)'}"></div></div>${st.low?`<span class="pill bad">Low · remind at ${st.remindAt} left</span>`:`<span class="small mute">${st.pct}% used</span>`}</td>
     <td><button class="sm" type="button" data-a="editcheqbook" data-k="${b.id}">Edit</button></td></tr>`}).join('')}</tbody></table></div></div>`:'<p class="mute" style="margin-top:16px">No cheque books yet. Add one to track its leaves and the cheques issued from it.</p>';
  const cf=S.cheq||{bank:'all',sort:'date',dir:'desc'};
  const cbanks=[...new Map(txns.map(r=>[r.bank.id,r.bank])).values()].sort((a,b)=>(a.bank||'').localeCompare(b.bank||''));
  let crows=cf.bank==='all'?txns:txns.filter(r=>r.bank.id===cf.bank);
  if(cf.today){const _ti=ymd(T);crows=crows.filter(r=>r.l.date===_ti)}
  const cdir=cf.dir==='asc'?1:-1,ckey={date:r=>r.l.date||'',no:r=>r.no,bank:r=>r.bank.bank||'',party:r=>cheqParty(r.l)||'',amt:r=>+r.l.amt||0}[cf.sort]||(r=>r.l.date||'');
  crows=[...crows].sort((a,b)=>{const x=ckey(a),y=ckey(b),c=typeof x==='number'?x-y:String(x).localeCompare(String(y));return (c||(b.no-a.no))*cdir});
  const cTh=(key,label,cls)=>`<th class="${cls||''} chqsort" data-a="cheqsort" data-k="${key}">${label}${cf.sort===key?` <span class="sortar">${cf.dir==='asc'?'↑':'↓'}</span>`:''}</th>`;
  const bankF=cbanks.length>1?`<select class="sm" id="cheqBankF" style="min-height:34px;height:34px;padding:6px 30px 6px 12px;width:auto;max-width:280px"><option value="all">All accounts</option>${cbanks.map(b=>`<option value="${esc(b.id)}"${cf.bank===b.id?' selected':''}>${esc(b.bank)} · ${esc(maskAcc(b.accNumber))}</option>`).join('')}</select>`:'';
  const cheqTodayBtn=txns.length?`<button type="button" class="sm${cf.today?' on':''}" data-a="cheqtoday" style="min-height:34px;height:34px">Today</button>`:'';
  const histCard=`<div class="card" style="margin:16px 0 0;padding:0">
   <div class="row" style="justify-content:space-between;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line);gap:12px;flex-wrap:wrap"><div class="row" style="gap:9px;align-items:baseline"><h2 style="margin:0;font-size:1.05rem">Issued cheques</h2><span class="small mute">${crows.length}${cf.bank!=='all'||cf.today?' of '+txns.length:''} issued${cf.today?' today':''}</span></div><div class="row" style="gap:8px;align-items:center">${cheqTodayBtn}${bankF}</div></div>
   ${txns.length?(crows.length?`<div class="scroll"><table class="stack"><thead><tr>${cTh('date','Date')}${cTh('no','Cheque no.','num')}${cTh('bank','Bank account')}${cTh('party','Party / for')}${cTh('amt','Amount','num')}<th>Entered by</th><th></th></tr></thead>
   <tbody>${crows.map(r=>`<tr><td>${r.l.date?dmy(r.l.date):'—'}</td><td class="num"><b>${esc(r.label)}</b>${r.book?'':' <span class="pill">no book</span>'}</td><td><button type="button" class="linklike" data-a="bankcheques" data-k="${esc(r.bank.id)}">${esc(r.bank.bank)}</button> <span class="small mute num">${esc(maskAcc(r.bank.accNumber))}</span></td><td>${esc(cheqParty(r.l))}</td><td class="num">${r.l.amt?inr(r.l.amt):'—'}</td><td class="small mute">${esc(r.l.by||'—')}</td><td><button class="sm" type="button" data-a="cheqview" data-k="${esc(r.logId)}">View</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="mute" style="padding:12px 16px;margin:0">No cheques for this account.</p>'):'<p class="mute" style="padding:12px 16px;margin:0">No cheques issued yet. Record a payment with mode NEFT or RTGS on BRS and it shows up here automatically.</p>'}</div>`;
  return`${banner}${booksCard}${histCard}`;
}

function cheqBookDlg(id){
  if(!S.isAdmin)return;
  const b=id?cheqBooks().find(x=>x.id===id):null;
  const banks=brsBanks();
  if(!banks.length){openDlg('<h2>Add cheque book</h2><p class="mute">Add a bank account first on the Bank accounts tab.</p>','<button value="cancel" class="pri">Close</button>',async()=>{},{mid:true});return}
  const v=b?{...b,remindAt:Math.max(20,+b.remindAt||20)}:{bankId:banks[0].id,prefix:'',startNo:'',leaves:100,remindAt:20,issuedOn:ymd(T),note:''};
  const body=`<h2>${id?'Edit cheque book':'Add cheque book'}</h2>
  <div class="form">
  <label class="full">Bank account${info('Which account this cheque book belongs to.')}<select name="bankId" required>${banks.map(x=>`<option value="${esc(x.id)}"${x.id===v.bankId?' selected':''}>${esc(x.bank)} · ${esc(maskAcc(x.accNumber))}${x.firm?' · '+esc(x.firm):''}</option>`).join('')}</select></label>
  <label>Start cheque no.${info('The number on the first leaf. Example: 312001.')}<input type="number" name="startNo" value="${esc(v.startNo)}" required placeholder="312001"></label>
  <label>Leaves in book${info('How many cheque leaves the book has. Example: 100.')}<input type="number" name="leaves" min="1" value="${esc(v.leaves)}" required></label>
  <label>Remind when leaves left ≤${info('Get an alert once this few leaves remain. Example: 20.')}<input type="number" name="remindAt" min="0" value="${esc(v.remindAt)}"></label>
  <label>Issued on${info('The day the bank gave you this book. Example: 22 Dec 2026.')}<input type="date" name="issuedOn" value="${esc(v.issuedOn)}"></label>
  <label class="full">Note${info('Anything to remember about this book. Optional.')}<input name="note" value="${esc(v.note)}" placeholder="optional"></label>
  </div><p class="small mute">Cheque numbers run ${v.startNo!==''?`from ${(+v.startNo||0)} to ${(+v.startNo||0)+(+v.leaves||0)-1}`:'from the start number for the number of leaves'}. Used leaves are counted from BRS entries with mode NEFT or RTGS.</p>`;
  openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto" formnovalidate>Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(bt,fd)=>{
    const list=[...cheqBooks()];
    if(bt==='del')return confirmDel('this cheque book',()=>saveSet({cheqBooks:list.filter(x=>x.id!==id)}),'Issued cheques already recorded on BRS are not affected.');
    if(!fd.startNo||!(+fd.leaves>0)){alertMsg('Enter a start cheque number and the number of leaves.');return false}
    const rec={id:id||'cq'+Date.now().toString(36),bankId:fd.bankId,prefix:'',startNo:+fd.startNo,leaves:+fd.leaves,remindAt:fd.remindAt===''?20:+fd.remindAt,issuedOn:fd.issuedOn||'',note:fd.note||''};
    // One cheque book per bank account — adding the same account again edits that book, never a duplicate row.
    if(list.some(x=>x.bankId===rec.bankId&&x.id!==rec.id)){const bk=bankById(rec.bankId);alertMsg((bk?bk.bank:'This account')+' already has a cheque book. Open that book with Edit to change its leaves, or delete it first.');return false}
    const i=list.findIndex(x=>x.id===rec.id);if(i>=0)list[i]=rec;else list.push(rec);
    await saveSet({cheqBooks:list});
    toast('Cheque book saved.');
  },{mid:true});
}

function cheqView(logId){
  const l=S.logs[logId];if(!l)return;
  const no=parseChequeNo(l.ref),bk=bankOf(l);
  const book=cheqBooks().find(b=>bk&&b.bankId===bk.id&&no!=null&&no>=(+b.startNo)&&no<=(+b.startNo+(+b.leaves||0)-1));
  const label=no!=null?cheqLabel(book,no):(l.ref||'—');
  // Same field layout as the Edit-entry dialog (recDlg), read-only — the view mirrors the editor.
  const vIn=l.dir==='in'?(l.amt?inr(l.amt):''):'',vOut=l.dir==='in'?'':(l.amt?inr(l.amt):'');
  const statusLabel={paid:'Paid / received in full',part:'Part payment',skip:'Not payable this month'}[l.kind]||(l.kind||'—');
  const bankName=bk?bk.bank:(l.bank||''),last4=bk?maskAcc(bk.accNumber):'';
  const body=`<h2>Cheque ${esc(label)}</h2>
  <div class="form roform">
  <label class="full">Party<input value="${esc(cheqParty(l))}" readonly></label>
  <label>Date<input type="date" value="${esc(l.date||'')}" readonly></label>
  <label>For month<input type="month" value="${esc(l.per||'')}" readonly></label>
  <label>Amount In ₹<input value="${esc(vIn)}" readonly style="text-align:right"></label>
  <label>Amount Out ₹<input value="${esc(vOut)}" readonly style="text-align:right"></label>
  <label>Status<input value="${esc(statusLabel)}" readonly></label>
  <label>Mode<input value="${esc(l.mode||'')}" readonly></label>
  <label>Account<input value="${esc(bankName+(last4?' · '+last4:''))}" readonly></label>
  <label>Cheque no. / UTR<input value="${esc(l.ref||'')}" readonly></label>
  <div class="full small mute" style="margin:-2px 0 0">${bankDetail(l.bank||bankName)}</div>
  <label class="full">Narration<input value="${esc(l.narration||'')}" readonly></label>
  <label class="full">Remarks<textarea rows="2" readonly>${esc(l.rem||'')}</textarea></label></div>`;
  openDlg(body,`<button value="cancel" formnovalidate>Close</button>`,async()=>{},{mid:true});
}

// Fill the cheque-number datalist and auto-suggest the next free number in the Record-payment dialog.
function cheqSuggestForRec(){
  const f=$('#dlgForm');if(!f)return;
  const bankSel=f.querySelector('#recBank'),modeEl=f.querySelector('[name=mode]'),refEl=f.querySelector('[name=ref]'),dl=$('#cheqNos');
  if(!bankSel||!modeEl||!refEl||!dl)return;
  if(!isChequeMode(modeEl.value)){dl.innerHTML='';return}
  const bk=bankFor(bankSel.value);if(!bk){dl.innerHTML='';return}
  const avail=availableCheques(bk.id);
  dl.innerHTML=avail.slice(0,60).map(c=>`<option value="${esc(c.label)}"></option>`).join('');
  if(!refEl.value.trim()&&avail.length)refEl.value=avail[0].label;
}

/* ---------- value features: OD headroom + cash-flow forecast + statement import ---------- */
/** Per OD/CC account right now: limit, drawn, headroom left, utilisation %. Reuses the BRS snapshot
 *  (odTillDateUsed = how much of the facility is drawn today). Sorted most-stretched first. */
function odHeadroom(){
  const t=ymd(T);
  return brsBalances(t,t,true).filter(r=>(r.type==='OD'||r.type==='CC')&&r.limit).map(r=>{
    const drawn=r.odTillDateUsed||0,head=r.limit-drawn,util=r.limit?drawn/r.limit*100:0;
    return{id:r.id,bank:r.bankFull,firm:r.firm,type:r.type,limit:r.limit,drawn,head,util};
  }).sort((a,b)=>b.util-a.util);
}
const odThreshold=()=>+S.set.odAlert||85;
function odAlerts(){const th=odThreshold();return odHeadroom().filter(h=>h.util>=th)}
function remindHeadroom(){const a=odAlerts();if(a.length)notify(`${a.length} OD/CC account${a.length>1?'s':''} above ${odThreshold()}% drawn: ${a.slice(0,3).map(h=>h.bank+' '+Math.round(h.util)+'%').join(', ')}`,'warn')}
function odHeadroomCard(){
  const hs=odHeadroom();if(!hs.length)return'';const th=odThreshold();
  return`<div class="card" style="margin-top:16px"><h2 style="margin:0 0 4px">OD / CC headroom</h2><p class="small mute" style="margin:0 0 10px">Drawn against each facility today. Bar turns red past ${th}%.</p>
  <ul class="list">${hs.map(h=>{const over=h.util>=th;return`<li style="display:block"><div class="row" style="justify-content:space-between;gap:8px"><span class="t">${esc(h.bank)}${h.firm?` <small class="mute">${esc(h.firm)}</small>`:''}</span><span class="num"${over?' style="color:var(--bad)"':''}>${inrS(h.head)} left</span></div>
  <div style="height:8px;background:var(--line);border-radius:4px;overflow:hidden;margin:4px 0 2px"><div style="height:100%;width:${Math.min(100,Math.max(0,h.util)).toFixed(0)}%;background:${over?'var(--bad)':'var(--ink)'}"></div></div>
  <div class="small mute">Drawn ${inrS(h.drawn)} of ${inrS(h.limit)} · <b${over?' style="color:var(--bad)"':''}>${Math.round(h.util)}%</b></div></li>`}).join('')}</ul></div>`;
}
/** Forward cash projection: start from today's liquid cash (SB/CA/TD), then walk scheduled dues and
 *  expected receipts forward day by day. Overdue items land on day 0 (still owed). OD/CC headroom is
 *  shown as the cushion that covers any dip below zero before a real shortfall. */
function projRun(days){
  const t=ymd(T),bal=brsBalances(t,t,true);
  const cash=bal.filter(r=>['SB','CA','TD'].includes(r.type)).reduce((s,r)=>s+Math.max(0,r.closingBalance||0),0);
  const credit=odHeadroom().reduce((s,h)=>s+Math.max(0,h.head),0);
  const occ=occRange(T,addD(T,days)).filter(o=>o.it.dir!=='task'&&o.st!=='done'&&o.st!=='skipped'&&o.left>0);
  const day={};occ.forEach(o=>{const d=o.due<T?t:ymd(o.due);(day[d]=day[d]||{in:0,out:0});if(o.it.dir==='in')day[d].in+=o.left;else day[d].out+=o.left});
  let run=cash,min=Infinity,minDate=t,totIn=0,totOut=0;const series=[];
  for(let i=0;i<=days;i++){const ds=ymd(addD(T,i)),dd2=day[ds]||{in:0,out:0};run+=dd2.in-dd2.out;totIn+=dd2.in;totOut+=dd2.out;if(run<min){min=run;minDate=ds}series.push({d:ds,run})}
  return{cash,credit,series,day,min,minDate,totIn,totOut,close:run,days};
}
function projChart(series){
  const W=680,H=150,pad=6,vals=series.map(p=>p.run).concat([0]),mn=Math.min(...vals),mx=Math.max(...vals),rng=(mx-mn)||1;
  const x=i=>pad+i*(W-2*pad)/(series.length-1||1),y=v=>pad+(mx-v)/rng*(H-2*pad),z=y(0);
  const pts=series.map((p,i)=>`${x(i).toFixed(1)},${y(p.run).toFixed(1)}`).join(' ');
  const area=`M${x(0).toFixed(1)},${z.toFixed(1)} `+series.map((p,i)=>`L${x(i).toFixed(1)},${y(p.run).toFixed(1)}`).join('')+` L${x(series.length-1).toFixed(1)},${z.toFixed(1)}Z`;
  return`<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" role="img" aria-label="Projected cash balance over time">
  ${mn<0?`<rect x="0" y="${z.toFixed(1)}" width="${W}" height="${(H-z).toFixed(1)}" fill="rgba(197,48,48,.07)"/>`:''}
  <path d="${area}" fill="rgba(16,20,24,.06)"/>
  <line x1="0" y1="${z.toFixed(1)}" x2="${W}" y2="${z.toFixed(1)}" stroke="var(--line)" stroke-dasharray="4 4"/>
  <polyline points="${pts}" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>`;
}
V.project=()=>{
  if(!brsBanks().length)return`<div class="wrap view"><p class="mute">No bank accounts yet. Add accounts on the <a href="#admin">Admin</a> page and set each one's balance-as-of date so the forecast has a starting cash position.</p></div>`;
  const days=+S.proj.days||30,p=projRun(days),short=p.min<0?Math.max(0,-p.min-p.credit):0,dip=p.min<0?-p.min:0;
  const weeks=[];for(let w=0;w*7<=days;w++){const lo=w*7,hi=Math.min(days,w*7+6);let wi=0,wo=0;for(let i=lo;i<=hi;i++){const dd2=p.day[ymd(addD(T,i))]||{in:0,out:0};wi+=dd2.in;wo+=dd2.out}weeks.push({from:addD(T,lo),to:addD(T,hi),in:wi,out:wo,close:p.series[hi].run})}
  const DAYS=[[30,'30 days'],[60,'60 days'],[90,'90 days']];
  return`<div class="wrap view"><div class="row" style="justify-content:flex-end">
  <div class="chips">${DAYS.map(([d,l])=>`<button type="button" class="sm${days===d?' on':''}" data-a="projdays" data-k="${d}">${l}</button>`).join('')}</div></div>
  <p class="mute">Liquid cash today, then every scheduled payment out and expected receipt in over the next ${days} days. Overdue dues are charged to today.</p>
  <div class="kpis">
   <div class="kpi"><span>Liquid cash today</span><b>${inrS(p.cash)}</b></div>
   <div class="kpi"><span>Receipts in (${days}d)</span><b style="color:var(--in)">${inrS(p.totIn)}</b></div>
   <div class="kpi"><span>Payments out (${days}d)</span><b>${inrS(p.totOut)}</b></div>
   <div class="kpi"><span>Projected cash in ${days}d</span><b${p.close<0?' style="color:var(--bad)"':''}>${inrS(p.close)}</b></div>
   <div class="kpi"><span>Low point</span><b${p.min<0?' style="color:var(--bad)"':''}>${inrS(p.min)}</b><small class="mute">${dd(pd(p.minDate))}</small></div>
  </div>
  ${short>0?`<div class="band bad" style="margin:16px 0;padding:12px 14px;border-radius:10px;background:rgba(197,48,48,.08);border:1px solid rgba(197,48,48,.3)"><b style="color:var(--bad)">Projected shortfall of ${inrS(short)} on ${dd(pd(p.minDate))}.</b> Cash dips to ${inrS(p.min)} and the ${inrS(p.credit)} of OD/CC headroom only covers part of it. Arrange funds or defer a payment.</div>`
    :dip>0?`<div style="margin:16px 0;padding:12px 14px;border-radius:10px;background:var(--panel,rgba(16,20,24,.04));border:1px solid var(--line)"><b>Cash goes ${inrS(dip)} below zero on ${dd(pd(p.minDate))}</b>, covered by ${inrS(p.credit)} of OD/CC headroom. No external funds needed, but you will be drawing on the overdraft.</div>`
    :`<div style="margin:16px 0;padding:12px 14px;border-radius:10px;background:var(--panel,rgba(16,20,24,.04));border:1px solid var(--line)"><b>Cash stays positive throughout.</b> Lowest point is ${inrS(p.min)} on ${dd(pd(p.minDate))}.</div>`}
  <div class="card" style="margin:0 0 16px">${projChart(p.series)}<div class="row" style="justify-content:space-between" class="small mute"><span class="small mute">Today</span><span class="small mute">${dd(addD(T,days))}</span></div></div>
  <div class="grid2"><div><h2>Week by week</h2>
  <div class="scroll"><table class="stack"><thead><tr><th>Week</th><th class="num">Receipts</th><th class="num">Payments</th><th class="num">Net</th><th class="num">Cash at week end</th></tr></thead>
  <tbody>${weeks.map(w=>`<tr><td>${dd(w.from)} – ${dd(w.to)}</td><td class="num" style="color:var(--in)">${w.in?inrS(w.in):'—'}</td><td class="num">${w.out?inrS(w.out):'—'}</td><td class="num">${(w.in-w.out)>=0?'':'−'}${inrS(Math.abs(w.in-w.out))}</td><td class="num"${w.close<0?' style="color:var(--bad)"':''}><b>${inrS(w.close)}</b></td></tr>`).join('')}</tbody></table></div></div>
  <div>${odHeadroomCard()||'<h2>OD / CC headroom</h2><p class="mute small">No OD/CC facilities registered. Add one on Admin with its limit to track headroom here.</p>'}</div></div></div>`;
};

/* ---------- statement import: read a bank CSV, set "Balance as per statement", reconcile ---------- */
/* ponytail: greedy amount+date(±4d) match — good enough for the monthly manual reconcile this
 * replaces; a fuzzier matcher (cheque-no, partial) is the upgrade if false "missing" items show. */
function parseCSV(text){
  const s=String(text).replace(/\r\n?/g,'\n'),rows=[];let f='',row=[],q=false;
  for(let i=0;i<s.length;i++){const c=s[i];
    if(q){if(c==='"'){if(s[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'){row.push(f);rows.push(row);row=[];f=''}else f+=c}
  if(f.length||row.length){row.push(f);rows.push(row)}
  return rows.filter(r=>r.some(x=>String(x).trim()!==''));
}
const csvNum=v=>{if(v==null)return null;let s=String(v).replace(/[₹,\s]/g,'').replace(/^\((.*)\)$/,'-$1');if(s===''||s==='-')return null;const n=parseFloat(s);return isNaN(n)?null:n};
function csvDate(v){v=String(v||'').trim();let m;
  if(m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))return`${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  if(m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(v)){let y=m[3];if(y.length===2)y='20'+y;return`${y}-${pad(+m[2])}-${pad(+m[1])}`}
  const d=new Date(v);return isNaN(d)?null:ymd(d);
}
function parseStatement(text){
  const rows=parseCSV(text);if(rows.length<2)return{err:'Need a header row and at least one transaction row.'};
  const hdr=rows[0].map(h=>String(h).trim().toLowerCase());
  const find=(...keys)=>hdr.findIndex(h=>keys.some(k=>h.includes(k)));
  const di=find('date'),bi=find('balance'),dri=find('debit','withdrawal','withdraw','dr '),cri=find('credit','deposit','cr '),ai=find('amount'),ni=find('narration','description','particular','remark','detail','transaction');
  if(di<0)return{err:'No date column found (looked for a header containing "date").'};
  if(dri<0&&cri<0&&ai<0)return{err:'No amount columns found (need debit/credit, or a signed amount).'};
  const txns=[];let lastBal=null;
  for(const r of rows.slice(1)){
    const date=csvDate(r[di]);if(!date)continue;
    let out=dri>=0?csvNum(r[dri]):null,inn=cri>=0?csvNum(r[cri]):null;
    if(out==null&&inn==null&&ai>=0){const a=csvNum(r[ai]);if(a!=null){if(a<0)out=-a;else inn=a}}
    const bal=bi>=0?csvNum(r[bi]):null;if(bal!=null)lastBal=bal;
    const desc=ni>=0?String(r[ni]||'').trim():'';
    if((out&&out>0)||(inn&&inn>0))txns.push({date,out:out||0,in:inn||0,desc,bal});
  }
  if(!txns.length)return{err:'No transaction rows could be read. Check the debit/credit/amount columns.'};
  return{txns,closing:lastBal,count:txns.length,hasBal:bi>=0};
}
function reconcileStmt(bankId,txns){
  const dates=txns.map(t=>t.date).sort(),lo=dates[0],hi=dates[dates.length-1];
  const entries=brsEntries(true).filter(e=>bankOf(e)?.id===bankId&&e.date>=lo&&e.date<=hi);
  const used=new Set(),matched=[],inBankNotBooks=[];
  for(const t of txns){const dir=t.in>0?'in':'out',amt=t.in>0?t.in:t.out;let hit=-1;
    for(let i=0;i<entries.length;i++){if(used.has(i))continue;const e=entries[i],eDir=e.dir==='in'?'in':'out';
      if(eDir===dir&&Math.abs((+e.amt||0)-amt)<0.5&&Math.abs((pd(e.date)-pd(t.date))/864e5)<=4){hit=i;break}}
    if(hit>=0){used.add(hit);matched.push(t)}else inBankNotBooks.push(t)}
  const inBooksNotBank=entries.filter((e,i)=>!used.has(i)).map(e=>({date:e.date,dir:e.dir,amt:+e.amt||0,desc:(S.items[e.item]&&S.items[e.item].name)||e.desc||'—'}));
  return{lo,hi,matched:matched.length,inBankNotBooks,inBooksNotBank};
}
let stmtImport=null; // parsed result staged for Apply
function renderStmtReport(){
  const el=$('#stmtReport');if(!el)return;const si=stmtImport;
  if(!si){el.innerHTML='<p class="mute small">Choose a CSV file or paste statement rows, then Parse.</p>';return}
  if(si.err){el.innerHTML=`<p class="small" style="color:var(--bad)">${esc(si.err)}</p>`;return}
  const rec=si.rec,row=a=>a.slice(0,8).map(x=>`<li><span class="d" style="width:auto">${dd(pd(x.date))}</span><span class="t">${esc(x.desc||'—')}</span><span class="num">${inr(x.amt!=null?x.amt:(x.in>0?x.in:x.out))}</span></li>`).join('');
  el.innerHTML=`<div class="card" style="margin:0"><p class="small" style="margin:0 0 6px"><b>${si.count}</b> transactions read${si.closing!=null?` · closing balance <b>${inr(si.closing)}</b>`:' · <span style="color:var(--bad)">no balance column — set the closing figure by hand after import</span>'}</p>
  <p class="small mute" style="margin:0 0 8px">Against the register ${dd(pd(rec.lo))}–${dd(pd(rec.hi))}: <b>${rec.matched}</b> matched · <b${rec.inBankNotBooks.length?' style="color:var(--bad)"':''}>${rec.inBankNotBooks.length}</b> in bank not in books · <b>${rec.inBooksNotBank.length}</b> in books not in bank.</p>
  ${rec.inBankNotBooks.length?`<p class="small" style="margin:6px 0 2px"><b>In bank, not in your register</b> (record these):</p><ul class="list">${row(rec.inBankNotBooks)}</ul>${rec.inBankNotBooks.length>8?`<p class="small mute">+${rec.inBankNotBooks.length-8} more</p>`:''}`:''}
  ${rec.inBooksNotBank.length?`<p class="small" style="margin:8px 0 2px"><b>In your register, not in this statement</b> (uncleared / cheques in transit):</p><ul class="list">${row(rec.inBooksNotBank)}</ul>${rec.inBooksNotBank.length>8?`<p class="small mute">+${rec.inBooksNotBank.length-8} more</p>`:''}`:''}</div>`;
}
function doParseStatement(){
  const sel=$('#stmtBank'),txt=$('#stmtText');if(!sel)return;
  const r=parseStatement(txt&&txt.value||'');
  if(r.err){stmtImport={err:r.err}}else{stmtImport={...r,bankId:sel.value,rec:reconcileStmt(sel.value,r.txns)}}
  renderStmtReport();
}
function importDlg(presetTo){
  const banks=brsBanks();if(!banks.length){openDlg('<h2>Import bank statement</h2><p class="mute">No bank accounts registered yet. Add one on the Admin page first.</p>','<button value="cancel" class="pri">Close</button>',async()=>{},{mid:true});return}
  stmtImport=null;
  const to=presetTo||S.brs.to||ymd(T);
  const body=`<h2>Import bank statement (CSV)</h2>
  <p class="small mute">Reads a downloaded bank statement, sets its closing balance as the "Balance as per statement" for the chosen account, and reconciles each line against your register. Columns are auto-detected (Date, Debit/Withdrawal, Credit/Deposit or a signed Amount, Balance, Narration).</p>
  <div class="form"><label>Account<select name="bank" id="stmtBank">${banks.map(b=>`<option value="${b.id}">${esc(b.bank)} ${esc(maskAcc(b.accNumber))} · ${esc(typeCode(b.accType))}</option>`).join('')}</select></label>
  <label>Reconcile as of<input type="date" name="to" id="stmtTo" value="${esc(to)}"></label>
  <label class="full">Statement file<input type="file" id="stmtFile" accept=".csv,text/csv,text/plain"></label>
  <label class="full">…or paste rows<textarea name="csvText" id="stmtText" rows="5" placeholder="Date,Narration,Debit,Credit,Balance&#10;05/12/2026,NEFT RENT,,150000,2340000"></textarea></label>
  <p class="full"><button type="button" class="sm" data-a="stmtparse">Parse &amp; reconcile</button></p>
  <div class="full" id="stmtReport"><p class="mute small">Choose a CSV file or paste statement rows, then Parse.</p></div></div>`;
  openDlg(body,'<button value="cancel">Cancel</button><button value="ok" class="pri">Apply closing balance</button>',async()=>{
    if(!stmtImport||stmtImport.err){dlgErr('Load and parse a statement first.');return false}
    if(stmtImport.closing==null){dlgErr('This statement has no balance column, so there is no closing figure to set. Use the "Balance as per statement" button to type it.');return false}
    const toV=($('#stmtTo')&&$('#stmtTo').value)||to,stmt={...(S.set.stmt||{})};
    stmt[stmtKey(stmtImport.bankId,toV)]={balance:stmtImport.closing,notedAt:new Date().toISOString(),by:S.me||'',imported:true};
    await saveSet({stmt});
    toast(`Statement imported — closing ${inr(stmtImport.closing)} set for ${dd(pd(toV))}.`);
  },{wide:true});
}

/* ---------- dialogs ---------- */
const dlg=$('#dlg');let onSave=null;
dlg.addEventListener('close',()=>dlg.classList.remove('show'),sig);
/* Only the x (and the footer's Cancel) closes a dialog. A backdrop click used to close it — and the
 * end of a text drag that started inside a field lands on the backdrop as a click, so part-filled
 * forms were being thrown away. Escape is blocked for the same reason. */
$('#dlgX').addEventListener('click',()=>dlg.close(),sig);
dlg.addEventListener('cancel',e=>e.preventDefault(),sig);
/* ---------- help tooltip (the little "i") ----------
 * One shared floating bubble for every .ihelp[data-tip]. The CSS ::after version got clipped by
 * the dialog's overflow:auto (it looked cut-off and stuck), so this is position:fixed and gets
 * reparented into the open <dialog>'s top layer before each show. Hover + keyboard/tap focus. */
const tip=document.createElement('div');tip.className='wd-tip';tip.setAttribute('role','tooltip');let tipFor=null;
function showTip(el){const t=el.getAttribute('data-help');if(!t)return;tip.textContent=t;(el.closest('dialog')||wd).appendChild(tip);tip.classList.remove('below');tip.style.visibility='hidden';tip.classList.add('on');const r=el.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight,cx=r.left+r.width/2;let left=Math.max(8,Math.min(cx-w/2,innerWidth-w-8)),top=r.top-h-9;if(top<8){top=r.bottom+9;tip.classList.add('below')}tip.style.left=left+'px';tip.style.top=top+'px';tip.style.setProperty('--ax',Math.max(12,Math.min(cx-left,w-12))+'px');tip.style.visibility='';tipFor=el}
function hideTip(){if(!tipFor)return;tip.classList.remove('on');tipFor=null}
const ihelpAt=e=>e.target&&e.target.closest&&e.target.closest('.ihelp[data-help]');
wd.addEventListener('pointerover',e=>{const el=ihelpAt(e);if(el&&el!==tipFor)showTip(el)},sig);
wd.addEventListener('pointerout',e=>{const el=ihelpAt(e);if(el&&el===tipFor)hideTip()},sig);
wd.addEventListener('focusin',e=>{const el=ihelpAt(e);if(el)showTip(el)},sig);
wd.addEventListener('focusout',e=>{const el=ihelpAt(e);if(el&&el===tipFor)hideTip()},sig);
addEventListener('scroll',hideTip,{capture:true,signal:ac.signal});
// Lock the page behind the drawer/modal so the background can't scroll while it's open.
dlg.addEventListener('close',()=>{dlg.classList.remove('show');document.documentElement.style.overflow='';document.body.style.overflow=''},sig);
function openDlg(body,ft,save,opts){$('#dlgBody').innerHTML=body;$('#dlgFt').innerHTML=ft;pick($('#dlgBody'),true);$('#dlgErr').classList.add('hide');onSave=save;dlg.classList.toggle('mid',!!(opts&&opts.mid));dlg.classList.toggle('wide',!!(opts&&opts.wide));if(!dlg.open){document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';dlg.showModal();requestAnimationFrame(()=>dlg.classList.add('show'))}
  // The <dialog> is reused, so without this it reopens wherever the last one was scrolled to —
  // which put a fresh entry form part-way down, at "Schedule & payment" instead of the category.
  dlg.scrollTop=0;requestAnimationFrame(()=>{dlg.scrollTop=0});}
/* In-dialog red error line (the app banner sits behind the modal backdrop, so it was invisible
 * while a dialog was open). */
function dlgErr(t){const e=$('#dlgErr');if(!e)return;e.textContent=t;e.classList.remove('hide')}
/* Small, semi-transparent bottom toast for quick confirmations ("Sent for approval", "Saved") —
 * replaces the old full-screen success panel. Auto-dismisses; one at a time. */
let toastT;function toast(msg){const el=$('#wdToast');if(!el)return;el.textContent=msg;el.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),3500);notify(msg,'ok')}
/* Push an alert to the top-bar bell (lives in the React shell, left of the user icon). Fire-and-forget. */
function notify(msg,kind){try{window.dispatchEvent(new CustomEvent('workdesk:alert',{detail:{msg,kind:kind||'info',at:Date.now(),by:S.me||''}}))}catch(e){}}
/* Enter must never throw the form away. Implicit submission picks the form's first submit button,
 * which here is Cancel (or Delete on an edit), so Enter was closing the dialog. Route it to the
 * primary action instead; textareas, buttons and the date picker keep their own Enter. */
$('#dlgForm').addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.shiftKey||e.ctrlKey||e.metaKey)return;
  const t=e.target;if(!t||!t.tagName)return;
  if(t.tagName==='TEXTAREA'||t.tagName==='BUTTON'||t.tagName==='A')return;
  if(t.classList&&t.classList.contains('fpalt'))return;
  e.preventDefault();
  const go=$('#dlgFt button.pri');if(go)go.click();
},sig);
$('#dlgForm').addEventListener('submit',async e=>{const v=e.submitter&&e.submitter.value;if(v==='cancel'||!onSave)return;e.preventDefault();const fd=Object.fromEntries(new FormData(e.target));const ok=await onSave(v,fd);if(ok!==false)dlg.close()},sig);
/* The one entry dialog, shared by the Dashboard, BRS and the per-item Record buttons. Ported to the
 * old WorkDesk's "Payment — in or out" shape: direction first, then fields that change with the mode
 * (NEFT/RTGS carry a cheque no., Online a UTR), a required bank account and a Contact-Master party —
 * never a free-typed one. Still writes the same log record, so BRS / cheque register are unchanged. */
/* Dashboard "Record a payment" → pick which scheduled item you're clearing, then fall through to the
 * normal entry form prefilled with its outstanding amount. Lists this month's open occurrences plus any
 * still-open overdue ones (both payable and receivable); tasks aren't payments, so they're left out. The
 * master is never touched — recording a log against the occurrence is what marks it off. */
function pickPayDlg(){
  const end=new Date(T.getFullYear(),T.getMonth()+1,0);
  const open=occRange(addD(T,-370),end).filter(o=>o.st!=='done'&&o.st!=='skipped'&&o.it.dir!=='task');
  const rank={overdue:0,partial:1,pending:2};
  open.sort((a,b)=>(rank[a.st]??3)-(rank[b.st]??3)||a.due-b.due||a.it.name.localeCompare(b.it.name));
  const rows=open.map(o=>`<li class="rowclick" data-a="rec" data-k="${esc(o.id)}|${esc(o.per)}"><span class="d">${dd(o.due)}</span><span class="t">${esc(o.it.name)}<small>${esc(o.it.bank||o.it.cat)} · ${o.it.dir==='in'?'receivable':'payable'}</small></span><span class="num">${o.none?'<span class="pill">no est.</span>':o.it.dir==='in'?`<span style="color:var(--in)">+${inrS(o.left)}</span>`:inrS(o.left)}<br>${stPill(o)}</span></li>`).join('');
  const body=`<h2>Record a payment</h2>
  <p class="small mute">Pick the scheduled item you're clearing — the form opens with the amount still due and marks it off once you save. The schedule itself isn't changed.</p>
  <ul class="list n7scroll">${rows||'<li class="mute">Nothing pending — every scheduled item is settled.</li>'}</ul>
  <p class="small" style="margin-top:12px"><button type="button" class="linklike" data-a="recoff">Not on the schedule — log a one-off entry</button></p>`;
  openDlg(body,`<button value="cancel" formnovalidate>Close</button>`,null,{mid:true});
}
function recDlg(key,date,logId,presetBank){
  let l=logId?{...S.logs[logId]}:null,it=null,o=null;
  if(key){const[id,p]=key.split('|');it=S.items[id];const[yy,mm]=p.split('-').map(Number);o=occ(yy,mm-1).find(x=>x.id===id)}
  if(l&&l.item){it=S.items[l.item]}
  const oneoff=!o&&!(l&&l.item);
  const sel=l?l.item||'':o?o.id:'';
  const v=l||{date:date||ymd(T),dir:it?.dir==='in'?'in':'out',amt:o?Math.round(o.left*100)/100||'':'',mode:MODES.includes(it?.mode)?it.mode:'',bank:it?.bank||presetBank||'',kind:'paid',per:o?.per||per(...S.ym)};
  // A new one-off entry starts with NEITHER direction chosen: the user says in or out first, and
  // nothing can be saved until they do. Recording against a scheduled occurrence (or editing a log)
  // keeps the direction the item already fixes.
  const dir=(logId||it)?(v.dir==='in'?'in':'out'):'';
  const mode=MODES.includes(v.mode)?v.mode:'';
  const today=ymd(T),isToday=(v.date||today)===today;
  const ownCheque=l&&parseChequeNo(l.ref)!=null?parseChequeNo(l.ref):'';
  const chequeVal=chequeMode(mode)?(v.ref||''):'',utrVal=utrMode(mode)?(v.ref||''):'';
  const title=logId?'Edit entry':o?esc(o.it.name):'Add entry';
  const subt=o?`<p class="small mute">${esc(o.it.cat)} · due ${dd(o.due)} · expected ${o.it.dir==='task'?'—':inr(o.exp)}${o.got?' · already recorded '+inr(o.got):''}${o.it.notes?'<br>'+esc(o.it.notes):''}</p>`:`<p class="small mute">Booked against a registered bank account. It lands on the BRS statement and, once saved, in every total that counts it.</p>`;
  const body=`<h2>${title}</h2>${subt}
  <input type="hidden" name="dir" id="recDir" value="${dir}">
  <input type="hidden" name="item" value="${esc(sel)}">
  <input type="hidden" name="per" value="${esc(v.per||'')}">
  ${dir?'':'<p class="small mute" id="recIOHint" style="margin:0 0 7px">Start here — is this money coming <b>in</b> or going <b>out</b>?</p>'}
  <div class="iodir" id="recIO">
    <button type="button" class="iobtn${dir==='in'?' on':''}" data-a="iodir" data-k="in"><svg class="ioico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17"/><path d="M17 17H7V7"/></svg><span class="iolab"><b>In</b><span>Receipt</span></span></button>
    <button type="button" class="iobtn${dir==='out'?' on':''}" data-a="iodir" data-k="out"><svg class="ioico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg><span class="iolab"><b>Out</b><span>Payment</span></span></button>
  </div>
  <div class="form" style="margin-top:14px">
  <label class="full">Bank account<span class="req">*</span>${info('Which registered account the money moves through. Example: Karur Vysya ••6229.')}${bankSelect('recBank',v.bankId||v.bank,{required:true,empty:'Select bank account'})}</label>
  <div><div class="minilbl">Date<span class="req">*</span>${info('The day the money actually moved. Example: 22 Dec 2026.')}</div><div class="seg"><button type="button" class="segb${isToday?' on':''}" data-a="recday" data-k="today">Today</button><button type="button" class="segb${isToday?'':' on'}" data-a="recday" data-k="other">Other</button></div><input type="date" name="date" id="recDate" value="${esc(v.date||today)}" required></div>
  <label><span id="recModeLbl">${dir==='in'?'Received by':dir==='out'?'Payment mode':'Mode'}</span><span class="req">*</span>${info('How it was paid or received. Example: NEFT, RTGS, Cheque, Cash.')}<select name="mode" id="recMode"><option value="">— Mode —</option>${MODE_OPTS(mode)}</select></label>
  <label id="recChequeWrap"${chequeMode(mode)?'':' class="hide"'}><span id="recChequeLbl">${dir==='in'?'Instrument / cheque no.':'Cheque no.'}</span><span class="req${chequeMode(mode)?'':' hide'}" id="recChequeReq">*</span>${info('The number printed on the cheque. Example: 312045.')}<input name="cheque" id="recCheque" value="${esc(chequeVal)}" list="cheqNos" inputmode="numeric" autocomplete="off" data-own="${esc(ownCheque)}"><span class="fieldhint" id="recChequeHint"></span></label>
  <label id="recUtrWrap"${utrMode(mode)?'':' class="hide"'}>UTR<span class="req">*</span>${info('The bank reference for the transfer — the UTR on an NEFT or RTGS.')}<input name="utr" id="recUtr" value="${esc(utrVal)}" autocomplete="off"></label>
  <label>Amount ₹<span class="req">*</span>${info('How much moved, in rupees. Example: 29571.00.')}<input type="number" step="0.01" name="value" id="recValue" value="${esc(v.amt??'')}" placeholder="0.00" style="text-align:right" required></label>
  <label class="full"><span id="recPartyLbl">Firm / Party</span><span class="req">*</span>${info('Who you paid, or who paid you. Example: APEPDCL.')}${partySelect('party',oneoff?(v.desc||''):(it?it.party:''),{id:'recParty'})}</label>
  ${oneoff?'<input type="hidden" name="kind" value="paid">':`<label>Status${info('Paid in full, a part payment, or not payable this month.')}<select name="kind"><option value="paid"${v.kind==='paid'?' selected':''}>Paid / received in full</option><option value="part"${v.kind==='part'?' selected':''}>Part payment</option><option value="skip"${v.kind==='skip'?' selected':''}>Not payable this month</option></select></label>`}
  <label class="full">Narration <span class="req">*</span>${info('The line that goes into Tally, in your words. Example: Payment to Sree Padmavathi Impex, Aug-26 supply.')} <span class="small mute">(as per Tally)</span><input name="narration" id="recNarr" value="${esc(v.narration||'')}" placeholder="e.g. Payment made to Sree Padmavathi Impex towards Aug-26 supply"></label>
  <label class="full remfield">Set a reminder<span class="req">*</span>${info('A personal to-do on your calendar and the bell. Example: follow up in a week.')} <span class="small mute">(a personal to-do on your calendar &amp; the bell)</span><input type="date" name="remindOn" id="recRemind" value="${esc(v.remindOn||'')}">
  <span class="seg remext"><button type="button" class="segb" data-a="remext" data-k="d1">+1 day</button><button type="button" class="segb" data-a="remext" data-k="d7">+1 week</button><button type="button" class="segb" data-a="remext" data-k="m1">+1 month</button></span></label></div>
  <div class="recwarn hide" id="recWarn"></div>
  <datalist id="cheqNos"></datalist>`;
  openDlg(body,`${logId?'<button value="del" class="sm" formnovalidate>Delete</button>':''}<span id="recMsg" class="small mute" style="margin-right:auto;align-self:center"></span><button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri" id="recSave">${logId?'Save':'Add entry'}</button>`,async(b,fd)=>{
    if(b==='del'){return confirmDel('this entry',()=>wr('logs',logId,null))}
    if(fd.dir!=='in'&&fd.dir!=='out'){alertMsg('Choose In or Out first.');return false}
    const dirv=fd.dir,amt=+fd.value||0,m=fd.mode||'';
    if(!fd.bank){alertMsg('Choose the bank account.');return false}
    if(!(amt>0)){alertMsg('Enter the value.');return false}
    if(!m){alertMsg(dirv==='in'?'Choose how it was received.':'Choose the payment mode.');return false}
    const party=fd.party||'';
    if(!party){alertMsg('Choose a party from the Contact Master.');return false}
    if(!(fd.narration||'').trim()){alertMsg('Enter the narration (as per Tally).');return false}
    if(!(fd.remindOn||'').trim()){alertMsg('Set a reminder date.');return false}
    if(chequeMode(m)&&!(fd.cheque||'').trim()){alertMsg('Enter the cheque number for '+m+'.');return false}
    if(utrMode(m)&&!(fd.utr||'').trim()){alertMsg('Enter the UTR for '+m+'.');return false}
    const ref=chequeMode(m)?(fd.cheque||''):utrMode(m)?(fd.utr||''):(fd.utr||fd.cheque||'');
    const bk=bankById(fd.bank)||bankFor(fd.bank);
    if(dirv==='out'&&chequeMode(m)&&fd.cheque){const no=parseChequeNo(fd.cheque);if(bk&&no!=null){const used=usedChequeNos(bk.id);if(used.has(no)&&!(l&&parseChequeNo(l.ref)===no)){alertMsg('Cheque '+fd.cheque+' is already used on '+bk.bank+'.');return false}}}
    const d={item:fd.item||'',date:fd.date,per:fd.per||fd.date.slice(0,7),dir:dirv,amt,kind:fd.kind||'paid',mode:m,bank:bk?bk.bank:fd.bank,bankId:bk?bk.id:(l?.bankId||''),ref,party,rem:l?.rem||'',narration:fd.narration||'',desc:fd.item?(l?.desc||''):party,ts:l?.ts||Date.now(),by:l?.by||S.me||''};
    // Maker-checker: a checker (Admin/Approver) auto-approves; a maker (Uploader) lands it pending.
    d.status=(!APPROVALS||S.canApprove)?'approved':'pending';
    await wr('logs',logId||null,d);
    // Optional reminder: drop a personal to-do on the chosen date (shows on the calendar + alert bell).
    if((fd.remindOn||'').trim()&&S.canEdit)await upsertTask({id:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),owner:S.me,title:'Follow up: '+((fd.narration||'').trim()||party||'entry'),date:fd.remindOn,note:'',done:false,by:S.me||'',ts:Date.now()});
    toast(S.canApprove?'Entry saved.':'Entry saved — sent for approval.');
  },{mid:true});loadParties();cheqSuggestForRec();recValidate();
}
/* Live checks shown as the user fills the entry dialog: field visibility by mode, the required-field
 * summary + button state, a cheque-leaf hint (used / not in a book / available) and an insufficient-
 * balance or OD-limit warning for outgoing money. */
function recValidate(){
  const f=$('#dlgForm'),save=$('#recSave');if(!f||!save)return;
  const dir=(f.elements.dir&&f.elements.dir.value)||'';
  const bank=(f.elements.bank&&f.elements.bank.value)||'';
  const mode=(f.elements.mode&&f.elements.mode.value)||'';
  const val=+((f.elements.value&&f.elements.value.value)||0);
  const cw=$('#recChequeWrap'),uw=$('#recUtrWrap');
  if(cw)cw.classList.toggle('hide',!chequeMode(mode));
  if(uw)uw.classList.toggle('hide',!utrMode(mode));
  const inDir=dir==='in';
  const _pl=$('#recPartyLbl');if(_pl)_pl.textContent='Firm / Party';
  const _ml=$('#recModeLbl');if(_ml)_ml.textContent=inDir?'Received by':dir==='out'?'Payment mode':'Mode';
  const _cl=$('#recChequeLbl');if(_cl)_cl.textContent=inDir?'Instrument / cheque no.':'Cheque no.';
  const _cr=$('#recChequeReq');if(_cr)_cr.classList.toggle('hide',!chequeMode(mode));
  const _hint=$('#recIOHint');if(_hint)_hint.classList.toggle('hide',!!dir);
  // keep the Today/Other segment in step with the chosen date
  const di=$('#recDate');if(di){const isT=di.value===ymd(T);di.closest('div')?.querySelectorAll('.segb').forEach(x=>x.classList.toggle('on',(x.dataset.k==='today')===isT))}
  // insufficient balance / OD headroom (outgoing only)
  let warn='';
  if(dir==='out'&&bank&&val>0){const b=bankById(bank)||bankFor(bank);if(b){const closing=balanceAt(b,brsEntries(),ymd(T)),t=brsFacts(b).type;
    if(t==='OD'||t==='CC'){const limit=(b.odLimit!=null&&b.odLimit!=='')?+b.odLimit:null;
      if(limit!=null){const headroom=limit+(closing||0);if(val>headroom)warn='Exceeds the OD / CC limit — only '+inr(Math.max(0,headroom))+' of headroom left on '+b.bank+'.';}
      else if(closing!=null&&val>Math.max(0,closing))warn='No OD / CC limit set on '+b.bank+' — balance is '+inr(closing)+', so this would overdraw it.';}
    else if(closing!=null&&val>Math.max(0,closing))warn='Insufficient balance — '+b.bank+' holds '+inr(Math.max(0,closing))+'.';}}
  if(warn)warn+=' You can still proceed — add it anyway.';
  const warnEl=$('#recWarn');if(warnEl){warnEl.textContent=warn;warnEl.classList.toggle('hide',!warn)}
  // cheque-leaf hint
  const hint=$('#recChequeHint');
  if(hint){hint.textContent='';hint.className='fieldhint';
    if(chequeMode(mode)&&dir!=='in'){const ce=f.elements.cheque,chq=(ce&&ce.value||'').trim(),b=bankById(bank)||bankFor(bank);
      if(chq&&b){const no=parseChequeNo(chq),own=+(ce.dataset.own||NaN);
        if(no==null)hint.textContent='Enter a cheque number.';
        else{const used=usedChequeNos(b.id),inBook=cheqBooks().some(bk=>bk.bankId===b.id&&no>=(+bk.startNo)&&no<=(+bk.startNo+(+bk.leaves||0)-1));
          if(used.has(no)&&no!==own){hint.textContent='⚠ Already used on this account.';hint.classList.add('bad');}
          else if(!inBook){hint.textContent='Not in any cheque book for this account.';hint.classList.add('warn');}
          else{hint.textContent='✓ Available leaf.';hint.classList.add('ok');}}}}}
  // Every field counts: the desk wants a complete record, so Save stays off until nothing is missing.
  const val_=n=>((f.elements[n]&&f.elements[n].value)||'').trim();
  const miss=[];if(!dir)miss.push('In or Out');
  if(!bank)miss.push('Bank account');if(!(val>0))miss.push('Amount');
  if(!mode)miss.push(inDir?'Received by':'Mode');
  if(!val_('party'))miss.push('Party');
  if(!val_('narration'))miss.push('Narration');
  if(!val_('remindOn'))miss.push('Reminder date');
  if(chequeMode(mode)&&!val_('cheque'))miss.push('Cheque no.');
  if(utrMode(mode)&&!val_('utr'))miss.push('UTR');
  const msg=$('#recMsg');if(msg)msg.textContent=miss.length?'Needs '+miss.join(', '):'';
  save.disabled=miss.length>0;
}
/* Cheque register → click a bank account to see its issued cheques (out only), with the account's full
 * transaction history collapsed underneath. */
function bankChequesDlg(bankId){
  const b=bankById(bankId);if(!b)return;
  const chq=cheqTxns().filter(r=>r.bank.id===bankId&&r.l.dir!=='in');
  const hist=brsEntries(true).filter(e=>bankOf(e)?.id===bankId).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.ts||0)-(a.ts||0));
  const chqRows=chq.length?chq.map(r=>`<tr><td class="num"><b>${esc(r.label)}</b></td><td>${r.l.date?dmy(r.l.date):'—'}</td><td>${esc(cheqParty(r.l))}</td><td class="num">${r.l.amt?inr(r.l.amt):'—'}</td></tr>`).join(''):'<tr><td colspan="4" class="mute" style="padding:12px">No cheques issued from this account yet.</td></tr>';
  const histRows=hist.length?hist.map(e=>{const it=S.items[e.item],party=it?.party||e.party||e.desc||'—';return`<tr><td>${e.date?dmy(e.date):'—'}</td><td>${esc(party)}</td><td>${esc(e.ref||e.mode||'—')}</td><td class="num" style="color:var(--in)">${e.dir==='in'?inr(e.amt):''}</td><td class="num">${e.dir==='in'?'':inr(e.amt)}</td></tr>`}).join(''):'<tr><td colspan="5" class="mute" style="padding:12px">No transactions yet.</td></tr>';
  const body=`<h2>${esc(b.bank)} <span class="small mute num">${esc(maskAcc(b.accNumber))}</span></h2>
  <p class="small mute">${esc(b.firm||'')}${b.accType?' · '+esc(b.accType):''} · Cheques issued from this account.</p>
  <div class="scroll"><table class="stack"><thead><tr><th class="num">Cheque no.</th><th>Date</th><th>Party name</th><th class="num">Amount out</th></tr></thead><tbody>${chqRows}</tbody></table></div>
  <button type="button" class="sm" data-a="bankhist" aria-expanded="false" style="margin-top:14px"><span id="bankHistArrow">▸</span> Transaction history (${hist.length})</button>
  <div id="bankHistBox" class="hide" style="margin-top:10px"><div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Party</th><th>Cheque / ref</th><th class="num">In</th><th class="num">Out</th></tr></thead><tbody>${histRows}</tbody></table></div></div>`;
  openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{},{wide:true});
}
const CATS={
 'Credit Cards':{dir:'out',due:5,prep:1,mode:'Online',var:1,party:'Card issuer (bank)',lockDir:1,partyList:'banks',bankOptional:1,name:m=>[m.issuer||'Credit Card',m.holder&&'('+m.holder+')',m.last4&&'•••• '+m.last4].filter(Boolean).join(' '),ref:m=>m.last4&&'•••• '+m.last4,
  f:[['issuer',['Issuing bank','The bank that issued the card.'],'text','ICICI, HDFC, SBI, Amex'],['holder',['Card holder','Whose name is on the card.'],'text','PSM, SBA, PKR'],['last4',['Card last 4 digits','The last four digits only — never the full card number.'],'last4'],['stmt',['Statement date','Day of the month the card statement is generated.'],'day'],['limit',['Credit limit ₹','The spending limit sanctioned on the card.'],'num'],['autodebit',['Auto-debit set up?','Whether the bill is paid automatically from a bank account. The desk still tracks it, so you can check it went through.'],'yn']]},
 'EMI':{dir:'out',due:5,prep:4,mode:'Autodebit',var:0,party:'Lender',name:m=>[m.lender,m.ltype,m.asset&&'– '+m.asset].filter(Boolean).join(' '),ref:m=>m.acno?maskAcc(m.acno):(m.last4&&'•••• '+m.last4),
  f:[['lender',['Lender','The bank or finance company the EMI is paid to.'],'text','KVB, ICICI, HDFC'],['ltype',['Loan type','What the loan was taken for.'],'sel',['Home Loan','Property Loan','Car Loan','Business Loan','Godown Loan','Personal Loan','Other']],['asset',['Property / vehicle financed','What the loan paid for — the flat, godown or vehicle.'],'text'],['acno',['Loan account number','The full number as on the sanction letter — not just the last four digits.'],'text','the full number, as on the sanction letter'],['sanction',['Sanctioned amount ₹','The full loan amount sanctioned at the start.'],'num'],['outstanding',['Outstanding principal ₹','What is still owed today, not counting interest.'],'num'],['rate',['Interest rate % p.a.','The annual rate of interest.'],'num'],['start',['First EMI date','When the first instalment was or will be paid.'],'date'],['end',['Last EMI date','When the loan finishes. The desk stops raising it after this date.'],'date','end']]},
 'Rent':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Landlord',name:m=>[m.premises||'Rent','rent'].join(' '),
  f:[['premises',['Premises / office','Which office or premises this rent is for.'],'text','Hyderabad office, Chennai office'],['start',['Lease start','When the lease began.'],'date'],['end',['Lease end','When the lease ends. The desk stops raising it after this date.'],'date','end'],['esc',['Escalation %','How much the rent goes up at each renewal.'],'num'],['nextinc',['Next increment date','When the next escalation takes effect.'],'date'],['deposit',['Security deposit paid ₹','The deposit you have paid the landlord and expect back.'],'num'],['tds',['TDS deducted?','Whether you withhold TDS from the rent before paying.'],'yn']]},
 'Rent Receipt':{dir:'in',due:5,mode:'NEFT',var:0,party:'Tenant',name:m=>'Rent – '+(m.tenant||'Tenant')+(m.premises?' ('+m.premises+')':''),
  f:[['tenant',['Tenant name','Who pays you the rent.'],'text'],['premises',['Property / location','Which property is let out.'],'text','Dabagardens, Jagadamba'],['base',['Monthly rent excl. GST ₹','The rent before GST is added.'],'num'],['gst',['GST charged?','Whether GST is added on top of the rent.'],'yn'],['tdsp',['TDS % deducted by tenant','The rate the tenant withholds before paying you.'],'num'],['start',['Lease start','When the lease began.'],'date'],['end',['Lease end','When the lease ends. The desk stops raising it after this date.'],'date','end'],['esc',['Escalation %','How much the rent goes up at each renewal.'],'num'],['nextinc',['Next increment date','When the next escalation takes effect.'],'date'],['deposit',['Security deposit held ₹','The deposit you hold from the tenant and owe back.'],'num']]},
 'Maintenance':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Association / society',name:m=>(m.unit||'Flat')+' maintenance',
  f:[['unit',['Flat / unit','Which flat or unit the maintenance is for.'],'text','Flat 501 & 601'],['building',['Building / complex','The building or apartment complex.'],'text']]},
 'Electricity':{dir:'out',due:15,prep:10,mode:'NEFT',var:1,party:'DISCOM',partyDef:'APEPDCL',name:m=>(m.discom||'APEPDCL')+' – '+(m.premises||'Service '+(m.svc||'')),ref:m=>m.svc,
  f:[['svc',['Service number','The consumer number printed on the electricity bill.'],'text'],['premises',['Premises / floor','Which premises or floor this meter serves.'],'text','BRBS 1st floor, Godown 2'],['consumer',['Name on bill','The name the bill is issued in, which may not be your firm.'],'text'],['discom',['DISCOM','The electricity distribution company that bills you.'],'sel',['APEPDCL','APSPDCL','APCPDCL','TGSPDCL','TGNPDCL','Other']],['load',['Connected load / category','As printed on the bill — the sanctioned load and the tariff category.'],'text','LT-II commercial']]},
 'Telephone':{dir:'out',due:19,prep:15,mode:'NEFT',var:1,party:'Provider',name:m=>(m.provider||'Phone')+' '+(m.number||''),ref:m=>m.number,
  f:[['number',['Phone / account number','The phone number, or the account number if the bill covers several lines.'],'text'],['provider',['Provider','The telecom company.'],'sel',['BSNL','Airtel','Jio','Vi','ACT','Other']],['consumer',['Name on bill','The name the bill is issued in, which may not be your firm.'],'text'],['plan',['Plan','The tariff plan on the bill — what the monthly rental covers.'],'text']]},
 'Statutory':{dir:'out',due:7,prep:6,mode:'Online',var:1,party:'Department',name:m=>(m.tax||'Statutory')+(m.reg?' – '+m.reg:''),
  f:[['tax',['Tax / filing','Which tax or return this entry is for.'],'sel',['TDS','GST payment & 3B','GSTR-1','Professional Tax','Advance Tax','PF','ESI','Other']],['reg',['Registration number','GSTIN, TAN or PT number — whichever this filing uses.'],'text'],['form',['Challan / return form','The challan or return form used to pay or file.'],'text','ITNS 281, PMT-06']]},
 'Club Bills':{dir:'out',due:5,prep:1,mode:'NEFT',var:1,party:'Club',partyDef:'Waltair Club',name:m=>(m.club||'Waltair Club')+' – '+(m.member||'')+(m.mno?' ('+m.mno+')':''),ref:m=>m.mno,
  f:[['club',['Club','The club or association.'],'text'],['member',['Member name','The member the bill is raised against.'],'text'],['mno',['Membership number','Your membership number at the club.'],'text'],['bill',['Bill received around','Day of the month the bill usually arrives.'],'day']]},
 'Chits':{dir:'out',due:5,prep:1,mode:'NEFT',var:0,party:'Chit company',name:m=>(m.company||'Chit')+(m.chitno?' – '+m.chitno:''),ref:m=>m.chitno,
  f:[['company',['Chit company','The chit fund company running the group.'],'text'],['chitno',['Chit / group number','The number the chit company uses to identify this group.'],'text'],['value',['Chit value ₹','The total value of the chit, before any bid discount.'],'num'],['inst',['Total instalments','How many instalments the chit runs for in all.'],'num'],['paid',['Instalments paid so far','How many have been paid to date. Keep this up to date.'],'num'],['end',['Last instalment date','When the chit finishes. The desk stops raising it after this date.'],'date','end'],['prized',['Prized already?','Whether this chit has already been bid for and the amount taken.'],'yn']]},
 'Interest':{dir:'out',due:1,prep:1,mode:'NEFT',var:1,party:'Lender',name:m=>'Interest – '+(m.lender||'unsecured loan'),
  f:[['lender',['Lender name','Who the loan is from.'],'text'],['principal',['Principal ₹','The amount borrowed, on which this interest is worked out.'],'num'],['rate',['Interest rate % p.a.','The annual rate of interest.'],'num'],['tds',['TDS on interest?','Whether TDS is withheld from the interest before paying.'],'yn'],['since',['Loan taken on','When the loan was taken.'],'date']]},
 'OD Interest':{dir:'out',due:31,prep:28,mode:'NEFT',var:1,party:'Bank',name:m=>'OD interest – '+(m.bank||''),
  f:[['bank',['Bank','The bank the overdraft or cash credit is with.'],'text'],['odlimit',['OD / CC limit ₹','The overdraft or cash-credit limit sanctioned on this account.'],'num'],['rate',['Interest rate % p.a.','The annual rate of interest.'],'num'],['renew',['Limit renewal date','When the limit comes up for renewal.'],'date']]},
 'Life Insurance':{dir:'out',due:28,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.insurer,m.plan,m.insured&&'– '+m.insured].filter(Boolean).join(' '),ref:m=>m.polno?maskAcc(m.polno):(m.last4&&'•••• '+m.last4),
  f:[['insurer',['Insurer','The insurance company.'],'text','LIC of India, HDFC Life'],['plan',['Plan name','The name of the policy or plan.'],'text'],['insured',['Life insured','Whose life the policy covers.'],'text'],['polno',['Policy number','The full policy number, as printed on the policy document.'],'text','the full policy number'],['sa',['Sum assured ₹','The amount the policy pays out.'],'num'],['nominee',['Nominee','Who receives the payout.'],'text'],['ppt',['Last premium date','When the final premium is due. The desk stops raising it after this date.'],'date','end'],['maturity',['Maturity date','When the policy matures and pays out.'],'date']]},
 'Health Insurance':{dir:'out',due:25,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.insurer||'Health insurance',m.insured&&'– '+m.insured].filter(Boolean).join(' '),ref:m=>m.polno?maskAcc(m.polno):(m.last4&&'•••• '+m.last4),
  f:[['insurer',['Insurer','The insurance company.'],'text'],['insured',['Persons covered','Everyone covered by the policy.'],'text'],['polno',['Policy number','The full policy number, as printed on the policy document.'],'text','the full policy number'],['sa',['Sum insured ₹','The cover amount for the year.'],'num'],['renew',['Policy end date','When the policy lapses unless it is renewed.'],'date']]},
 'Vehicle Insurance':{dir:'out',due:27,freq:'yearly',mode:'Online',var:0,party:'Insurer',name:m=>[m.vehicle,m.regno,m.owner&&'– '+m.owner].filter(Boolean).join(' '),
  f:[['regno',['Registration number','The number plate of the vehicle.'],'text','AP39 DZ 1234'],['vehicle',['Make / model','The make and model of the vehicle.'],'text'],['owner',['Registered owner','The name on the RC book.'],'text'],['insurer',['Insurer','The insurance company.'],'text'],['cover',['Cover','Which kind of motor policy: comprehensive covers your own vehicle and third-party liability, own damage covers only your vehicle, third party is the legal minimum.'],'sel',['Comprehensive','Own damage','Third party']],['idv',['IDV ₹','Insured Declared Value — the cover amount for the vehicle.'],'num'],['renew',['Policy end date','When the policy lapses unless it is renewed.'],'date']]},
 'Property Tax':{dir:'out',due:30,freq:'yearly',months:[4],mode:'Online',var:0,party:'Municipal body',partyDef:'GVMC',name:m=>'Property tax – '+(m.property||m.asn||''),ref:m=>m.asn,
  f:[['asn',['Assessment number','The assessment number on the municipal tax demand.'],'text'],['property',['Property','Which property the tax is for.'],'text'],['owner',['Owner name','The name the property is assessed in.'],'text'],['address',['Address','The property address as recorded by the municipality.'],'text'],['half',['Paying half-yearly?','Whether the tax is paid in two instalments rather than one.'],'yn']]},
 'Follow-up':{dir:'task',due:1,prep:1,mode:'',var:0,party:'Responsible person',name:m=>m.task||'',
  f:[['task',['What has to be done','The job itself, in one line.'],'text'],['who',['Who does it','Who on the team is responsible.'],'text'],['proof',['Proof / output','What the task leaves behind — a receipt, a filed return, an acknowledgement.'],'text','Mail sent, Tally entry, signed register']]},
};
const REFK={Electricity:'svc',Telephone:'number','Club Bills':'mno','Property Tax':'asn',Chits:'chitno'};
const metaFill=(m,i)=>{m=m||{};const r={...m};if(!i)return r;if(REFK[i.cat]&&i.ref&&!r[REFK[i.cat]])r[REFK[i.cat]]=i.ref;
  const nm=i.name||'',l4=(i.ref||'').match(/(\d{4}|XX\d{2})$/);
  if(l4&&!r.last4)r.last4=l4[1];if(i.end&&!r.end)r.end=i.end;return r};
function catFields(cat,m,isNew){
  const p=CATS[cat];if(!p)return'<p class="small mute">No extra details for this category. Pick a listed category to get its questions.</p>';
  return`<h3 style="margin-top:4px">${esc(cat)} details</h3><div class="form">${p.f.map(([k,l,t,x,e])=>{const v=m[k]??'';const n='m_'+k;const ln=Array.isArray(l)?l[0]:l,lh=Array.isArray(l)?l[1]:'';const lbl=ln+'<span class="req">*</span>'+(lh?info(lh):'');
    if(t==='sel')return`<label>${lbl}${pickList(n,v,x,{required:true})}</label>`;
    if(t==='yn')return`<label>${lbl}<select name="${n}" required><option value=""></option><option${v==='Yes'?' selected':''}>Yes</option><option${v==='No'?' selected':''}>No</option></select></label>`;
    if(t==='last4')return`<label>${lbl}<input name="${n}" value="${esc(v)}" required maxlength="4" pattern="(\\d{4}|XX\\d{2})" inputmode="numeric" placeholder="1234"></label>`;
    if(t==='day')return`<label>${lbl}<input type="number" min="1" max="31" name="${n}" value="${esc(v)}" required></label>`;
    if(t==='num')return`<label>${lbl}<input type="number" step="0.01" name="${n}" value="${esc(v)}" required></label>`;
    if(t==='date')return`<label>${lbl}<input type="date" name="${n}" value="${esc(v)}" required></label>`;
    return`<label>${lbl}<input name="${n}" value="${esc(v)}" required${x?` placeholder="${esc(x)}"`:''}></label>`}).join('')}</div>`;
}
function applyPreset(cat,force){
  const p=CATS[cat],F=$('#dlgForm');if(!F)return;
  $('#catBox').innerHTML=catFields(cat,S.dm||{},force);
  const lab=$('#partyLab');if(lab)lab.firstChild.textContent=p?p.party:'Payee / party';
  if(lab){const cur=lab.querySelector('[name=party]'),wantBank=!!(p&&p.partyList==='banks');
    if(cur&&wantBank!==(cur.tagName==='INPUT')){
      const t=document.createElement('template');t.innerHTML=partyControl(cat,'',{required:true});
      cur.replaceWith(t.content.firstElementChild);
      if(!wantBank)loadParties();}}
  lockDir(F,p);
  if(p&&force){const set=(n,v)=>{const el=F.elements[n];if(el&&v!=null)el.value=v};
    set('dir',p.dir);set('freq',p.freq||'monthly');set('due',p.due);set('prep',p.prep??'');set('mode',MODES.includes(p.mode)?p.mode:'');set('months',(p.months||[]).join(','));
    if(p.partyDef&&F.elements.party&&!F.elements.party.value){const ps=F.elements.party;if(ps.tagName==='SELECT'&&![...ps.options].some(o=>o.value===p.partyDef))ps.add(new Option(p.partyDef,p.partyDef));set('party',p.partyDef)}
    if(p.var)set('amt','');}
  syncDlg();autoName();
}
function syncDlg(){const F=$('#dlgForm');if(!F||!F.elements.freq)return;const dir=F.elements.dir.value,fq=F.elements.freq.value;
  // Required follows visibility: a hidden required control blocks submit with nothing to focus.
  const show=(id,on,req)=>{const e=$('#'+id);if(!e)return;e.classList.toggle('hide',!on);
    if(req!==false)e.querySelectorAll('input,select,textarea').forEach(f=>{f.required=on})};
  // Bank account is optional on a schedule entry — you set the account when you record a payment against it.
  show('fMonths',fq!=='monthly');show('fBank',dir!=='task',false);show('fMode',dir!=='task');show('fPrep',dir!=='in');
  // Fixed amount and estimate are the one either/or on the form — checked as a pair on save.
  show('fAmt',dir!=='task',false);show('fEst',dir!=='task',false)}
/* The name writes itself from the category answers until the user types their own. */
function autoName(){const F=$('#dlgForm');if(!F)return;const el=F.elements.name;
  if(!el||el.dataset.touched==='1')return;
  const p=CATS[(F.elements.cat&&F.elements.cat.value)||''];if(!p)return;
  const meta={};for(const f of F.elements)if(f.name&&f.name.slice(0,2)==='m_'&&f.value!=='')meta[f.name.slice(2)]=f.value;
  try{const n=(p.name(meta)||'').trim();if(n)el.value=n}catch(_){}}
function itemDlg(id,readOnly){
  const i=id?S.items[id]:{name:'',cat:'',dir:'out',firm:'',bank:'',mode:'',due:5,prep:1,amt:'',est:'',freq:'monthly',months:[],status:'active',notes:'',ref:'',party:''};
  S.dm=metaFill(i.meta,id?i:null);
  const known=Object.keys(CATS),other=[...new Set(Object.values(S.items).map(x=>x.cat))].filter(c=>!known.includes(c)).sort();
  const firms=[...new Set(Object.values(S.items).flatMap(x=>(x.firm||'').split(/,\s*/)).filter(Boolean))].sort();
  const bodyInner=`<h2>${id?readOnly?'View entry':'Edit entry':'New schedule entry'}</h2>
  <div class="form"><label class="full">Category${info('Pick this first — the questions below change to suit the category.')}<select name="cat" id="catSel" required><option value="">— Select category —</option>${[...known,...other].map(c=>`<option value="${esc(c)}"${i.cat===c?' selected':''}>${esc(c)}</option>`).join('')}</select></label></div>
  <div id="catBox" class="card" style="margin:14px 0;background:var(--soft);border:0">${i.cat?catFields(i.cat,S.dm):'<p class="small mute">Pick a category to see the questions for it.</p>'}</div>
  <h3>Schedule &amp; payment</h3><div class="form">
  <label class="full">Name<span class="req">*</span>${info('Written for you from the answers above. Edit it if your team calls it something else.')}<input name="name" id="itemName" value="${esc(i.name)}"${id?' data-touched="1"':''} required placeholder="Written for you from the details above — edit it if you like"></label>
  <label>Type${info('Payment is money going out. Receipt is money coming in. A follow-up task has no money attached.')}<select name="dir"><option value="out"${i.dir==='out'?' selected':''}>Payment</option><option value="in"${i.dir==='in'?' selected':''}>Receipt</option><option value="task"${i.dir==='task'?' selected':''}>Follow-up task</option></select></label>
  <label>Firm<span class="req">*</span>${info('Which of your firms this entry belongs to.')}<input name="firm" list="firms" value="${esc(i.firm)}" required></label><label id="partyLab">${esc(CATS[i.cat]?.party||'Payee / party')}<span class="req">*</span>${info('Who you pay, or who pays you.')}${partyControl(i.cat,i.party,{required:true})}</label>
  <label id="fBank">Bank account${info('The account the money leaves from, or arrives in. Optional — you can set it when you record a payment.')}${bankItemSelect(i.bank)}</label><label id="fMode">Mode<span class="req">*</span>${info('How it is paid — NEFT, RTGS, online or auto-debit.')}${pickList('mode',i.mode,MODES,{empty:'— Select mode —'})}</label>
  <label>Frequency${info('How often it repeats.')}<select name="freq">${[['monthly','Monthly'],['quarterly','Quarterly'],['halfyearly','Half-yearly'],['yearly','Yearly']].map(([k,v])=>`<option value="${k}"${i.freq===k?' selected':''}>${v}</option>`).join('')}</select></label>
  <label id="fMonths">Payment month<span class="req">*</span>${info('Which month the payment falls in — 4 means April. For quarterly or half-yearly, list each one: 3,6,9,12.')}<input name="months" value="${esc((i.months||[]).join(','))}"></label>
  <label>Due day<span class="req">*</span>${info('The day of the month the money must reach them. A day the month does not have becomes the month end, so 31 in February is the 28th.')}<input type="number" min="1" max="31" name="due" value="${esc(i.due)}" required></label><label id="fPrep">Prepare cheque on day<span class="req">*</span>${info('The day you start the payment — write the cheque, set up the transfer — so it reaches them by the due day.')}<input type="number" min="1" max="31" name="prep" value="${esc(i.prep)}"></label>
  <label id="fAmt">Fixed amount ₹<span class="req">*</span>${info('Use this when the amount is the same every time. For a bill that changes, leave it blank and fill As per bill (actual) instead.')}<input type="number" step="0.01" name="amt" value="${esc(i.amt)}"></label><label id="fEst">As per bill (actual) ₹${info('For an as-per-bill entry — roughly what to expect, so the fund planner can allow for it.')}<input type="number" step="0.01" name="est" value="${esc(i.est)}"></label>
  ${S.isAdmin?'':'<p class="small mute full">Saving sends this for Admin approval — it will show as Needs review until an Admin confirms it.</p>'}
  <label class="full">Notes<span class="req">*</span>${info('Standing instructions, reference numbers, anything the next person needs to know.')}<textarea name="notes" rows="2" required>${esc(i.notes)}</textarea></label></div>
  <datalist id="firms">${firms.map(c=>`<option value="${esc(c)}">`).join('')}</datalist>
  ${id?`${(i.hist&&i.hist.length)?`<h3 style="margin-top:16px">Approval history</h3><ul class="list small">${i.hist.slice().reverse().map(h=>`<li>${esc(new Date(h.at).toLocaleString())} — ${esc(h.by)}: ${h.status==='review'?'sent for approval':h.status==='active'?'approved (Active)':h.status==='delete'?'requested deletion':'set to '+esc(h.status)}</li>`).join('')}</ul>`:''}<h3 style="margin-top:16px">History</h3>${logsFor(id).length?logTable(logsFor(id).slice(0,12).map(l=>[l._id,l])):'<p class="small mute">Nothing recorded yet.</p>'}`:''}`;
  const body=readOnly?`<fieldset disabled style="border:0;padding:0;margin:0">${bodyInner}</fieldset>`:bodyInner;
  if(readOnly)openDlg(body,'<button value="cancel" class="pri">Close</button>',async()=>{});
  else openDlg(body,`${id?'<button value="del" class="sm" style="margin-right:auto" formnovalidate>Delete</button>':''}<button value="cancel" formnovalidate>Cancel</button><button value="save" class="pri">Save</button>`,async(b,fd)=>{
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
    const status=S.isAdmin?(i.status||'active'):(APPROVALS?'review':'active');
    const d={name,cat,dir:fd.dir,firm:fd.firm,party:fd.party,bank:fd.bank,bankId:(bankFor(fd.bank)||{}).id||'',mode:fd.mode,ref,freq:fd.freq,months:fd.months.split(/[ ,]+/).map(Number).filter(x=>x>=1&&x<=12),due:+fd.due,prep:n(fd.prep),amt:n(fd.amt),est:n(fd.est),status,notes:fd.notes,meta,end};
    if(d.freq!=='monthly'&&!d.months.length){alertMsg('Enter the month(s) for a non-monthly entry.');return false}
    if(d.dir!=='task'&&d.amt==null&&d.est==null){alertMsg('Enter the fixed amount — or, if the bill varies, the as-per-bill (actual) figure.');return false}
    d.var=d.amt==null;
    d.hist=[...(i.hist||[]),{at:new Date().toISOString(),by:S.isAdmin?'Admin':'Uploader',status}];
    await wr('items',id||null,d);
    if(!S.isAdmin)alertMsg('Saved and sent for Admin approval.');
  });
  loadParties();if(i.cat&&CATS[i.cat])lockDir($('#dlgForm'),CATS[i.cat]);syncDlg();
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
/* When the Contact Master sync isn't wired up (local dev, or before the first daily sync lands), fall
 * back to the party/payee names already in this org's own schedule + entries so the picker is never
 * empty. The live Contact Master takes over the moment it returns anything. */
async function loadParties(){
  try{
    if(!S.parties){const r=await store.suggestContacts('',1000);const names=[...new Set([...EXTRA_PARTIES,...(r||[]).map(c=>c.name).filter(Boolean)])];S.parties=names.sort((a,b)=>a.localeCompare(b));}
    wd.querySelectorAll('select.partySel').forEach(sel=>{
      const cur=sel.dataset.sel||sel.value||'';
      const legacy=cur&&!S.parties.includes(cur)?`<option value="${esc(cur)}" selected>${esc(cur)} (not in Contact Master)</option>`:'';
      sel.innerHTML=`<option value="">— Select party —</option>${legacy}${S.parties.map(n=>`<option value="${esc(n)}"${n===cur?' selected':''}>${esc(n)}</option>`).join('')}`;
    });
  }catch(e){}
}
/** Manual refresh — pull the latest entries/settings from the server on demand (the "Sync" nav
 *  button). Replaces the old 10s auto-poll, which raced with saves and added needless load. */
async function syncNow(){
  const sb=$('#navSync');if(sb&&sb.disabled)return;if(sb){sb.disabled=true;sb.textContent='Syncing…'}
  try{const d=await store.load();S.items=normItemModes(d.items||{});S.logs=d.logs||{};if(d.settings)S.set={...S.set,...d.settings};render();toast('Synced.')}
  catch(e){alertMsg('Could not sync: '+((e&&e.message)||e))}
  finally{if(sb){sb.disabled=false;sb.innerHTML='↻ Sync'}}
}
async function boot(){
  try{
    const data=await store.load();
    S.items=normItemModes(data.items||{});S.logs=data.logs||{};if(data.settings)S.set={...S.set,...data.settings};
    S.live=true;banner('');render();remindTasks();remindDues();remindHeadroom();remindCheques();
    if(store.contactSyncStatus)store.contactSyncStatus().then(s=>{S.contactSync=s;render()});
  }catch(e){
    S.live=true;const em='Your data could not be reached. '+((e&&e.message)||'')+' You can keep working but changes may not be saved.';banner(em,1);notify(em,'warn');render();
  }
}

/* ---------- render & events ---------- */
// ERP-style entrance (the MyHE Framer-Motion feel, via Motion/WAAPI): on a fresh view mount the
// top-level blocks rise + fade (opacity / y / scale, ease [.22,1,.36,1]) and table rows fade in,
// staggered — a "lazy-load" settle. The sidebar icons slide in once, on first load. Runs ONLY on
// navigation (never on a filter re-render), is skipped under prefers-reduced-motion, and clears its
// own inline styles on finish so no identity transform / stacking context lingers.
let booted=false;
function entrance(mn:any){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const done=(els:any,props:any,c:any)=>{if(c&&c.finished)c.finished.then(()=>els.forEach((el:any)=>props.forEach((p:any)=>el.style[p]='')),()=>{})};
  if(!booted){booted=true;const navs=[...wd.querySelectorAll('#tabs a')];if(navs.length)done(navs,['opacity','transform'],animate(navs,{opacity:[0,1],y:[-6,0]},{duration:.32,delay:stagger(.04),ease:[.22,1,.36,1]}))}
  let hostEl=mn;if(mn.children.length===1&&mn.firstElementChild)hostEl=mn.firstElementChild;
  const blocks=[...hostEl.children];
  const rows=[...mn.querySelectorAll('tbody tr')].slice(0,26);
  if(blocks.length)done(blocks,['opacity','transform','willChange'],animate(blocks,{opacity:[0,1],y:[12,0],scale:[.985,1]},{duration:.36,delay:stagger(.045),ease:[.22,1,.36,1]}));
  if(rows.length)done(rows,['opacity'],animate(rows,{opacity:[0,1]},{duration:.32,delay:stagger(.02,{start:.08}),ease:[.22,1,.36,1]}));
}
let rq=0,lastAnim='';function render(){if(rq)return;rq=requestAnimationFrame(()=>{rq=0;if(!S.live)return;
  if(dlg.open)return;
  const v=V[S.view]&&(S.view!=='admin'||S.isAdmin)?S.view:'dashboard';wd.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+v));
  // Entries post directly now; the badge counts only Master-page changes still needing review.
  const nav=$('#navAdmin');if(nav){const p=APPROVALS?Object.values(S.items).filter(i=>i.status==='review'||i.status==='delete').length:0;nav.innerHTML='<svg class="navico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.4"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg><span class="navlbl">Admin'+(p?` <span class="navbadge">${p>99?'99+':p}</span>`:'')+'</span>'}
  const ae=document.activeElement,aid=ae&&ae.id,pos=ae&&ae.selectionStart;
  const mn=$('#main'),newView=v!==lastAnim;lastAnim=v;
  mn.innerHTML=Object.keys(S.items).length||v==='setup'||v==='brs'||v==='admin'||v==='project'||v==='cheques'?V[v]():`<div class="wrap"><h1>No schedule yet</h1><p class="mute">Add your first recurring payment or receipt to start.</p><button class="pri" data-a="newitem">+ Add entry</button></div>`;
  // Day panel shares the calendar's height exactly (same line) and scrolls internally — the calendar is never shortened.
  if(v==='dashboard'||v==='calendar')requestAnimationFrame(()=>{const cc=mn.querySelector('.calcard'),dpp=mn.querySelector('.daypanel');if(cc&&dpp)dpp.style.height=cc.offsetHeight+'px'});
  if(newView)entrance(mn);
  if(aid){const el=wd.querySelector('#'+(window.CSS&&CSS.escape?CSS.escape(aid):aid));if(el){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
  pick($('#main'),false);
})}
dlg.addEventListener('close',()=>render(),sig);
function route(){S.view=(location.hash||'#dashboard').slice(1);render()}
window.addEventListener('hashchange',route,sig);
window.addEventListener('workdesk:sync',()=>syncNow(),sig); // Sync button lives in the myHE topbar now.
// Amount / number inputs: keep them numeric — browsers let "e", "+", "-" through on type=number, which then reads as blank. Block them.
wd.addEventListener('keydown',e=>{const t=e.target;if(t&&t.type==='number'&&['e','E','+','-'].includes(e.key))e.preventDefault()},sig);
wd.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,k=b.dataset.k;
  if(a==='rev'){S.f.st=''}
  if(a==='mnow'||a==='mtoday'){S.ym=[T.getFullYear(),T.getMonth()];S.sel=T.getDate();render()}
  else if(a==='mprev'){let[yy,mm]=S.ym;if(--mm<0){mm=11;yy--}S.ym=[yy,mm];render()}
  else if(a==='mnext'){let[yy,mm]=S.ym;if(++mm>11){mm=0;yy++}S.ym=[yy,mm];render()}
  else if(a==='day'){S.sel=+k;render();setTimeout(()=>$('#dayPanel')?.scrollIntoView({behavior:'smooth',block:'nearest'}),50)}
  else if(a==='rec'){e.preventDefault();recDlg(k,b.dataset.d,null,b.dataset.bank)}
  else if(a==='pickpay'){e.preventDefault();pickPayDlg()}
  else if(a==='recoff'){e.preventDefault();recDlg()}
  else if(a==='remext'){e.preventDefault();const el=$('#recRemind');if(el){const d=el.value?pd(el.value):new Date(T.getTime());if(k==='m1')d.setMonth(d.getMonth()+1);else d.setDate(d.getDate()+(k==='d7'?7:1));const v=ymd(d);if(el._flatpickr)el._flatpickr.setDate(v,true);else el.value=v;recValidate()}}
  else if(a==='tasksnooze'){const list=[...(S.set.tasks||[])],t=list.find(x=>x.id===k);if(t&&t.owner===S.me&&S.canEdit){const d=pd(t.date);d.setDate(d.getDate()+7);t.date=ymd(d);saveTasks(list);toast('Reminder moved to '+dd(d)+'.')}}
  else if(a==='iodir'){e.preventDefault();const f=$('#dlgForm');if(f&&f.elements.dir){f.elements.dir.value=k;$('#recIO')?.querySelectorAll('.iobtn').forEach(x=>x.classList.toggle('on',x.dataset.k===k));recValidate()}}
  else if(a==='recday'){e.preventDefault();const di=$('#recDate');if(di){const fp=di._flatpickr;if(k==='today'){if(fp)fp.setDate(new Date(),true);else di.value=ymd(T)}else if(fp)fp.open();recValidate()}}
  else if(a==='stmtAddRow'){e.preventDefault();const d=($('#stmtDate')&&$('#stmtDate').value)||ymd(T);const rw=$('#stmtRows');if(rw)rw.insertAdjacentHTML('beforeend',stmtRowHtml(d))}
  else if(a==='bankcheques'){e.preventDefault();bankChequesDlg(k)}
  else if(a==='bankhist'){e.preventDefault();const box=$('#bankHistBox'),ar=$('#bankHistArrow');if(box){const hidden=box.classList.toggle('hide');if(ar)ar.textContent=hidden?'▸':'▾';b.setAttribute('aria-expanded',String(!hidden))}}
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
  else if(a==='cheqbook'){if(S.isAdmin){e.preventDefault();cheqBookDlg(null)}}
  else if(a==='editcheqbook'){if(S.isAdmin){e.preventDefault();cheqBookDlg(k)}}
  else if(a==='cheqview'){e.preventDefault();cheqView(k)}
  else if(a==='cheqsort'){const c=S.cheq;if(c.sort===k)c.dir=c.dir==='asc'?'desc':'asc';else{c.sort=k;c.dir=(k==='date'||k==='amt')?'desc':'asc'}render()}
  else if(a==='cheqtoday'){S.cheq.today=!S.cheq.today;render()}
  else if(a==='recedit'){if(S.canEdit){e.preventDefault();recDlg(null,null,k)}}
  else if(a==='approvedel'){if(!S.isAdmin)return;e.preventDefault();const it=S.items[k];confirmDel('“'+(it?.name||'this entry')+'”',()=>wr('items',k,null))}
  else if(a==='rejectdel'){if(!S.isAdmin)return;const it=S.items[k];if(!it)return;const{_prevStatus,...rest}=it;const hist=[...(it.hist||[]),{at:new Date().toISOString(),by:'Admin',status:_prevStatus||'active'}];wr('items',k,{...rest,status:_prevStatus||'active',hist})}
  else if(a==='stmtapprove'){if(!S.isAdmin)return;const p={...(S.set.stmtPending||{})},s={...(S.set.stmt||{})},pc=p[k];if(pc){s[k]={balance:pc.balance,notedAt:new Date().toISOString(),by:pc.by||S.me||''};delete p[k];saveSet({stmt:s,stmtPending:p});toast('Change approved.')}}
  else if(a==='stmtreject'){if(!S.isAdmin)return;const p={...(S.set.stmtPending||{})};if(p[k]!=null){delete p[k];saveSet({stmtPending:p});toast('Change rejected.')}}
  else if(a==='pfapprove'){if(!S.canApprove)return;const l=S.logs[k];if(!l)return;wr('logs',k,{...l,status:'approved',approvedBy:S.me||'',approvedAt:new Date().toISOString()});toast('Entry approved — now in balances.')}
  else if(a==='pfreject'){if(!S.canApprove)return;const l=S.logs[k];if(!l)return;confirmDel('this pending entry',()=>wr('logs',k,null))}
  else if(a==='tasknew'){e.preventDefault();taskDlg(null,b.dataset.d)}
  else if(a==='task'){e.preventDefault();taskDlg(k,b.dataset.d)}
  else if(a==='taskdone'){e.preventDefault();toggleTask(k)}
  else if(a==='brshist'){e.preventDefault();brsHist(k)}
  else if(a==='syncnow'){if(!S.isAdmin||!store.syncContacts)return;e.preventDefault();if(S.contactSync)S.contactSync={...S.contactSync,syncing:true};render();store.syncContacts().then(s=>{if(s)S.contactSync=s;render();banner(s?('Contact Master synced — '+s.count+' contacts.'):'Sync failed.');setTimeout(()=>banner(''),4000)})}
  else if(a==='monthpack'){e.preventDefault();const mv=($('#packMonth')&&$('#packMonth').value)||new Date().toISOString().slice(0,7);const[yy,mm]=mv.split('-').map(Number);if(yy&&mm)monthPack(yy,mm-1)}
  else if(a==='reload'){e.preventDefault();syncNow()}
  else if(a==='export'){e.preventDefault();brsCsv()}
  else if(a==='stmtdlg'){e.preventDefault();stmtDlg(b.dataset.to)}
  else if(a==='stmtimport'){e.preventDefault();importDlg(b.dataset.to)}
  else if(a==='stmtparse'){e.preventDefault();doParseStatement()}
  else if(a==='projdays'){S.proj.days=+k||30;render()}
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
  // Browsers print document.title in the page header — swap in the sheet name so it reads e.g. "Day
  // Bank Statement" instead of "Payment Desk · myHE", then restore it afterwards.
  const prevTitle=document.title;
  document.title={all:'All Bank Balances',odca:'OD / CA Balances',day:'Day Bank Statement',periodic:'Periodic Statement'}[S.brs.sheet]||'BRS';
  const cleanup=()=>{document.body.classList.remove('wd-print-brs');pg.remove();document.title=prevTitle;window.removeEventListener('afterprint',cleanup)};
  window.addEventListener('afterprint',cleanup);
  window.print();
}
// Live validation: the instant a touched dialog field is invalid, show a red outline + the reason right under it (uses each field's own required/pattern/min/max/type rules).
function liveValidate(el){
  if(!el||!el.name||!el.willValidate)return;
  const show=!el.checkValidity()&&el.dataset.touched==='1';
  el.classList.toggle('inpbad',show);
  const hostEl=el.closest('label')||el.parentElement;
  let h=hostEl&&hostEl.querySelector(':scope > .autohint');
  if(show){if(!h){h=document.createElement('span');h.className='autohint';el.insertAdjacentElement('afterend',h)}h.textContent=el.validationMessage}
  else if(h){h.remove()}
}
wd.addEventListener('focusout',e=>{const t=e.target;if(t&&t.form&&t.form.id==='dlgForm'&&t.name){t.dataset.touched='1';liveValidate(t)}},sig);
wd.addEventListener('input',e=>{const id=e.target.id,name=e.target.name;
  // Numeric-only fields reject text as it is typed: strip any non-digit and keep the caret put.
  if(e.target.matches&&e.target.matches('input[inputmode=numeric]')){const a=e.target.value,b=a.replace(/\D/g,'');if(a!==b){const p=Math.max(0,(e.target.selectionStart||a.length)-(a.length-b.length));e.target.value=b;try{e.target.setSelectionRange(p,p)}catch(_){}}}
  if(e.target.form&&e.target.form.id==='dlgForm'){e.target.dataset.touched='1';liveValidate(e.target)}
  if(id==='fq'){S.f.q=e.target.value;render()}
  if(name&&name.slice(0,2)==='m_')autoName();
  if(id==='catSel'){S.dm={...S.dm};$('#dlgForm').querySelectorAll('[name^=m_]').forEach(x=>{if(x.value)S.dm[x.name.slice(2)]=x.value});applyPreset(e.target.value,true)}
  if(name==='mode')cheqSuggestForRec();
  // The bank-datalist variant of the party field is not a Contact Master lookup.
  if(name==='party'&&e.target.getAttribute('list')!=='banks')suggestTo('partyList',e.target.value);
  if(name==='firm')suggestTo('firms',e.target.value);
  if(name==='desc')suggestTo('descList',e.target.value);
  if(e.target.form&&e.target.form.id==='dlgForm'&&$('#recSave'))recValidate();
  if(e.target.classList&&e.target.classList.contains('stmtInput')){const tr=e.target.closest('tr'),td=tr&&tr.querySelector('.stmtDiff'),cl=e.target.dataset.closing,v=e.target.value.trim();if(td){if(v===''||cl===''){td.innerHTML='<span class="mute">—</span>'}else{td.innerHTML=diffHtml(diffPaise(v,cl))}}}},sig);
wd.addEventListener('change',e=>{const t=e.target;
  if(t.classList.contains('monthSel')){const[y,m]=t.value.split('-').map(Number);S.ym=[y,m];S.sel=(y===T.getFullYear()&&m===T.getMonth())?T.getDate():1;render();return}
  if(t.id==='brsBank'){S.brs.bankId=t.value;render();return}
  if(t.id==='brsType'){S.brs.type=t.value;render();return}
  if(t.id==='stmtDate'){stmtRebuild();return}
  if(t.classList.contains('stmtAcctIn')){const row=t.closest('.stmtrow'),fl=row&&row.querySelector('.stmtrow-facts');if(fl)fl.innerHTML=stmtFactsLine(bankById(t.value));return}
  if(t.id==='brsPeriodSel'){S.brs.period=t.value;if(t.value!=='custom'){const[f,to]=periodRange(t.value);S.brs.from=f;S.brs.to=to}render();return}
  if(t.id==='brsFrom'){S.brs.from=t.value;if(S.brs.from>S.brs.to)S.brs.to=S.brs.from;S.brs.period='custom';render();return}
  if(t.id==='brsTo'){S.brs.to=t.value;if(S.brs.to<S.brs.from)S.brs.from=S.brs.to;S.brs.period='custom';render();return}
  if(t.id==='stmtFile'){const f=t.files&&t.files[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{const ta=$('#stmtText');if(ta)ta.value=String(rd.result||'');doParseStatement()};rd.readAsText(f);return}
  if(t.id==='recBank'||t.id==='dayBank'){const d=$('#bankDetail');if(d)d.innerHTML=bankDetail(t.value);cheqSuggestForRec();recValidate();return}
  if(t.id==='recMode'){cheqSuggestForRec();recValidate();return}
  if(t.form&&t.form.id==='dlgForm'&&(t.name==='dir'||t.name==='freq')){syncDlg();autoName();return}
  if(t.form&&t.form.id==='dlgForm'&&t.name&&t.name.slice(0,2)==='m_'){autoName();return}
  if(t.form&&t.form.id==='dlgForm'&&$('#recSave')){recValidate()}
  if(t.id==='cheqBankF'){S.cheq.bank=t.value;render();return}
  if(e.target.id==='fcatSel'){S.f.cat=e.target.value;S.f.detail='';render();return}
  const mm={ffirm:'firm',fdetail:'detail',ftype:'ptype'}[e.target.id];if(mm){S.f[mm]=e.target.value;render()}},sig);
wd.addEventListener('submit',async e=>{const f=e.target;
  if(f.id==='holF'){e.preventDefault();const d=Object.fromEntries(new FormData(f));saveSet({holidays:[...(S.set.holidays||[]).filter(h=>h.date!==d.date),{date:d.date,name:d.name||'Holiday'}]})}
  if(f.id==='setF'){e.preventDefault();const d=Object.fromEntries(new FormData(f));saveSet({sat24:!!d.sat24,buffer:+d.buffer||0,lead:+d.lead||7,odAlert:Math.min(100,Math.max(1,+d.odAlert||85))})}
},sig);
route();boot();

  return () => { ac.abort(); mo.disconnect(); host.innerHTML = ''; };
}
