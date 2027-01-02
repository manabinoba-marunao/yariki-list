/* ============================================================
   チンパン審判の儀 ― マークシート自己採点(英検・入試の過去問など)
   「勘で塗るだけなら、チンパンジーでもできる。」
   ・答え(正解)は塾のみんなで使い回す。学習データのシートに 'kotae_<id>' の行として1つずつ保存(GASの変更なし)
   ・自分の結果は SD.marks(学習データ)に残す
   ・写真の読みとりは GAS の readMark(gas/readRange.gs)。準備前でもタップで答えを入れれば採点できる
   yariki_list.html から読みこむ。api / SD / sdSave / esc_ などは本体のものを使う
   ============================================================ */
const SJ_CH = {   // 選択肢の種類。1つの答え=1文字
  '1〜4':'1234', '1〜3':'123', '1〜5':'12345', '1〜6':'123456', '1〜8':'12345678', '1〜9':'123456789', '0〜9':'0123456789', '1〜9・0':'1234567890',
  'ア〜エ':'アイウエ', 'ア〜オ':'アイウエオ', 'ア〜ク':'アイウエオカキク', 'a〜d':'abcd', 'a〜e':'abcde', '数学(−と0〜9)':'-0123456789'
};
const SJ_CATS = ['英検','入試','模試・その他'];
const SJ_MAXREC = 25;
/* 英検は同じ回でも、受けた日によって問題がちがう */
const SJ_DAY = {B:'土曜・1週目', E:'土曜・2週目', F:'日曜・本会場', A:'金曜・1週目', D:'金曜・2週目', C:'日曜・1週目'};
const SJ_DATE = {'2026-3':{D:'1/22', E:'1/23', F:'1/24'}, '2026-2':{A:'9/25', B:'9/26', C:'9/27', D:'10/2', E:'10/3', F:'10/4'}, '2026-1':{B:'5/23', E:'5/30', F:'5/31'}, '2025-3':{B:'1/17', E:'1/24', F:'1/25'}};
const SJ_URL = {'5級':'5','4級':'4','3級':'3','準2級':'p2','準2級プラス':'p2plus','2級':'2','準1級':'p1','1級':'1'};
function sjDay(round, d){ const t = (SJ_DATE[round]||{})[d]; return t ? `${t}(${SJ_DAY[d][0]})` : SJ_DAY[d]; }
function sjEikenId(gr, round, day){ return `eiken-${KENTEI['英検'].gr.indexOf(gr)}-${round}-${day}`; }
function sjEikenSort(round, day){ return round + '-' + ({E:9, B:8, F:7}[day]||1); }
/* はじめから入っている英検の公式解答(eiken_kotae.js)。塾で直したものがあれば、そちらを使う */
function sjPreset(){ const K = {}; (typeof SJ_EIKEN==='undefined'?[]:SJ_EIKEN).forEach(([gr,round,day,R,L])=>{ const id = sjEikenId(gr,round,day);
  K[id] = {type:'kotae', id, cat:'英検', src:'公式', gr, round, day, title:`英検${gr} ${kakoLong(round)} ${sjDay(round,day)}`, sort:sjEikenSort(round,day), secs:[{n:'リーディング', ch:'1〜4', a:R}, {n:'リスニング', ch:'1〜4', a:L}]}; });
  (typeof SJ_NYUSHI==='undefined'?[]:SJ_NYUSHI).forEach(x=>{ const id = `nyu-${x.key}-${x.year}-${SJ_SUBJ.indexOf(x.subj)}`;
    K[id] = {type:'kotae', id, cat:'入試', src:'解答集', est:x.est||0, school:x.school, year:x.year, subj:x.subj, title:`${x.school} ${kakoLong(x.year)} ${x.subj}`, sort:sjNyuSort(x.year,x.subj), secs:x.secs.map(q=>sjNyuSec(x,q))}; });
  return K; }
const SJ_SUBJ = ['英語','数学','国語','理科','社会'];
function sjNyuSort(y, subj){ return `${y}-${9-SJ_SUBJ.indexOf(subj)}`; }
/* nyushi_kotae.js の1区分 → 答え・ラベル・つながり */
function sjNyuSec(x, [n, from, ch, t, pt, row]){
  const s = {n:'大問 '+n, ch, a:'', from}; if(x.sheet) s.sheet = x.sheet; if(row) s.row = row; if(x.rows) s.rows = x.rows;
  const pts = ()=>{ if(pt){ const L = pt.split(' ').flatMap(z=>{ const [v,k] = z.split('*').map(Number); return Array(k).fill(v); }); s.p = {}; sjUnits(s).forEach((u,i)=>s.p[u.q[0]] = L[i]); } return s; };
  if(!t.includes('=')){ s.a = t.replace(/\s/g,''); return pts(); }
  s.lb = []; s.link = {}; if(x.nn) s.nn = 1;
  t.split(' ').forEach(z=>{ const i = z.indexOf('='), two = z[i+1]==='+' || z[i+1]==='%'; if(z[i+1]==='%') (s.part = s.part||{})[s.a.length] = 1; [...z.slice(i+(two?2:1))].forEach((c,j)=>{ if(j) s.link[s.a.length] = two||x.multi?'s':'k'; s.lb.push(j?'':z.slice(0,i)); s.a += c; }); });
  return pts(); }
function sjOkLabel(k){ return k.src ? (k.src==='公式'?'✓ 公式の解答':'✓ 解答集の答え') : k.okT ? '✓ 先生が確認ずみ' : '先生の確認まち'; }
const SJ = {view:'home', cat:'英検', keys:null, err:'', K:null, A:[], G:[], low:{}, pics:[], rec:null, show:false, fresh:false, E:null, detail:{}, busy:''};

function sjTeacher(){ try{ return localStorage.getItem('yariki_teacher_ok')==='1'; }catch(e){ return false; } }
function sjMe(){ return typeof currentStudent!=='undefined' && currentStudent ? currentStudent : null; }
function sjSD(){ const m = sjMe(); return m && SD && String(sdSid)===String(m.id) ? SD : null; }
function sjChars(s){ return [...(SJ_CH[s.ch]||SJ_CH['1〜4'])]; }
/* link='s' は「2つ以上えらぶ」問の続き。マークシートでは1行なので、番号は進まない */
function sjIsS(s, i){ return i>0 && (s.link||{})[i]==='s'; }
function sjNo(s, i){ let n = (s.from||1)+i; for(let k=1;k<=i;k++) if(sjIsS(s,k)) n--; return n; }
function sjIdx(s, no, len){ for(let i=0;i<len;i++) if(!sjIsS(s,i) && sjNo(s,i)===no) return i; return -1; }
function sjGrp(s, i, len){ const g = [i]; while(g[g.length-1]+1<len && sjIsS(s,g[g.length-1]+1)) g.push(g[g.length-1]+1); return g; }
/* 数学のように「いくつかの数字で1つの答え」がある区分は、答えをまるごと打ちこむ(完答のまとまり=1問) */
function sjNumSec(s){ return /^[-0-9]+$/.test(SJ_CH[s.ch]||'x') && Object.values(s.link||{}).includes('k') && !Object.values(s.link).some(l=>l!=='k'); }
function sjQn(s){ return sjUnits(s).reduce((n,u)=>n+(u.t==='j'?u.q.length:1), 0); }
function sjRows(s){ return [...s.a].map((c,i)=>i).filter(i=>!sjIsS(s,i)); }
function sjName(s, i){ const l = (s.lb||[])[i]; return s.nn ? (l||sjNo(s,i)) : sjNo(s,i); }

/* ---------- 答えの読みこみ・保存 ---------- */
async function sjLoad(force){
  if(SJ.loading || (SJ.keys && !force)) return;
  SJ.loading = true;
  if(!SJ.keys){ try{ SJ.keys = Object.assign(sjPreset(), JSON.parse(localStorage.getItem('sj_keys')||'null')||{}); }catch(e){ SJ.keys = sjPreset(); } if(SJ.view==='home') sjDraw(); }
  const r = await api('getAllStudy', {});
  SJ.loading = false;
  if(r && r.ok && r.data){
    const K = sjPreset();
    Object.entries(r.data).forEach(([k,v])=>{ if(!k.startsWith('kotae_')) return; try{ const o = JSON.parse(v); if(o && o.type==='kotae'){ if(o.del) delete K[o.id]; else K[o.id] = o; } }catch(e){} });
    SJ.keys = K; SJ.err = '';
    try{ localStorage.setItem('sj_keys', JSON.stringify(K)); }catch(e){}
  } else { SJ.err = '答えの一覧を読みこめませんでした。電波を確かめて「↻」を押してね。'; if(!SJ.keys) SJ.keys = sjPreset(); SJ.stale = true; }
  if(SJ.view==='home') sjDraw();
}
async function sjPut(o){
  const r = await api('saveStudy', {studentId:'kotae_'+o.id, data: JSON.stringify(o)});
  return !!(r && r.ok);
}

/* ---------- 採点 ----------
   link[i]='k' … 前の問とセットで完答(配点は最初の問のもの) / 'j' … 前の問と順不同
   's' … 1問で2つ以上えらぶ(ぜんぶ合って正解。順番は関係なし)
   正解が '*' の問は全員正解 */
function sjUnits(s){
  const U = [];
  [...s.a].forEach((c,i)=>{ const l = (s.link||{})[i]; if(i && l) { const u = U[U.length-1]; u.q.push(i); u.t = l; } else U.push({q:[i], t:''}); });
  return U;
}
function sjPt(s, i){ const v = (s.p||{})[i]; return v!=null ? v : (s.pt!=null ? s.pt : 1); }
function sjGrade(K, A, G){
  const R = {ok:0, n:0, pts:0, max:0, real:0, luck:0, blank:0, mk:[], secs:[], units:[]};
  K.secs.forEach((s,si)=>{
    const a = [...(A[si]||'')], g = [...(G[si]||'')], key = [...s.a], mk = [], S = {n:s.n, ok:0, cnt:0, pts:0, max:0}, ch = sjChars(s).length;
    const add = (qs, ok, p, t, part)=>{
      const luck = qs.some(i=>g[i]==='1'), blank = qs.every(i=>!a[i]||a[i]==='_');
      S.cnt++; S.max += p; if(ok){ S.ok++; S.pts += p; if(luck) R.luck++; else R.real++; } else { if(part) S.pts += part; if(blank) R.blank++; }
      qs.forEach(i=>mk[i] = ok ? (luck?'l':'o') : (!a[i]||a[i]==='_') ? 'b' : 'x');
      R.units.push({p, pr: t==='s' ? qs.reduce((x,_,j)=>x*(j+1)/(ch-j), 1) : qs.reduce((x,i)=>x*(key[i]==='*'?1:1/ch), 1)});
    };
    sjUnits(s).forEach(u=>{
      if(u.t==='j'){
        const rest = u.q.map(i=>key[i]);
        u.q.forEach(i=>{ let j = rest.indexOf(a[i]); if(j<0 && a[i] && a[i]!=='_') j = rest.indexOf('*'); if(j>=0) rest.splice(j,1); add([i], j>=0, sjPt(s,i)); });
      } else if(u.t==='s') add(u.q, u.q.map(i=>key[i]).sort().join('')===u.q.map(i=>a[i]||'_').sort().join(''), sjPt(s,u.q[0]), 's', (s.part||{})[u.q[0]] ? u.q.filter(i=>u.q.some(j=>a[j]===key[i])).length*sjPt(s,u.q[0])/u.q.length : 0);
      else add(u.q, u.q.every(i=>key[i]==='*' || key[i]===a[i]), sjPt(s,u.q[0]));
    });
    R.mk.push(mk); R.secs.push(S); R.ok += S.ok; R.n += S.cnt; R.pts += S.pts; R.max += S.max;
  });
  return R;
}
/* チンパンジー100ぴきが、同じ試験を勘だけで塗ったら */
function sjChimps(R){
  let win = 0, sum = 0;
  for(let c=0;c<100;c++){ let p = 0; R.units.forEach(u=>{ if(Math.random()<u.pr) p += u.p; }); sum += p; if(p>=R.pts) win++; }
  return {win, avg: Math.round(sum/100*10)/10};
}
function sjVerdict(rec){
  const pc = rec.m ? rec.p/rec.m : 0, w = rec.w;
  if(pc===1) return ['満点', '審判も、ひれふした。', 'gold'];
  if(w===0 && pc>=.8) return ['圧勝', '勘では、まず届かない点。学んだ人の点だ。', 'win'];
  if(w===0) return ['人間の勝ち', '勘だけでは取れない点。まちがいを直せば、もっと差がつく。', 'win'];
  if(w<=20) return ['ぎりぎり勝ち', `${w}ぴきに並ばれた。理由の言えるマルを、あと少しふやそう。`, 'near'];
  return ['チンパンジーの勝ち', `${w}ぴきに並ばれた。ここからが本番。1問ずつ「なぜこの答えか」を言えるようにしよう。`, 'lose'];
}

/* ---------- 画面 ---------- */
function sjDraw(){ const r = document.getElementById('sj-root'); if(r) r.innerHTML = sjInner(); }
function sjGo(v){ SJ.view = v; sjDraw(); window.scrollTo(0,0); }
function sjPane(){ if(!SJ.keys || SJ.stale){ SJ.stale = false; setTimeout(()=>sjLoad(true), 0); } return `<div id="sj-root">${sjInner()}</div>`; }
function sjInner(){
  if(SJ.busy) return `<div class="sv-card sj-busy"><div class="sj-ape">🐵</div><b>${SJ.busy}</b><p class="sv-note">20〜40秒くらいかかります。このまま待っててね。</p></div>`.replace('20〜40秒くらい', SJ.fast?'数秒':'20〜40秒くらい');
  return SJ.view==='take' && SJ.K ? sjTake() : SJ.view==='result' && SJ.rec ? sjResult() : SJ.view==='edit' && SJ.E ? sjEdit() : sjHome();
}
function sjHome(){
  const all = Object.values(SJ.keys||{}), L = all.filter(k=>k.cat===SJ.cat).sort((a,b)=>String(b.sort||b.title).localeCompare(String(a.sort||a.title),'ja',{numeric:true}));
  const sd = sjSD(), M = (sd && sd.marks) || [], best = {}; M.forEach(m=>{ if(!best[m.k] || m.p>best[m.k].p) best[m.k] = m; });
  const ek = SJ.cat==='英検', gr = ek ? sjGr() : '';
  const grp = {}; L.filter(k=>!ek || k.gr===gr).forEach(k=>{ const g = ek ? kakoLong(k.round) : k.cat==='入試' ? k.school : 'そのほか'; (grp[g] = grp[g]||[]).push(k); });
  return `<div class="sj-hero"><div class="sj-ape">🐵</div><div><h3>チンパン審判の儀</h3><p>勘で塗るだけなら、<br>チンパンジーでもできる。<br><b>理由の言えるマルが、きみのマルだ。</b></p></div></div>
    <div class="sv-card"><h3>解いた過去問をえらぶ<span class="sub"><button class="sj-link" onclick="sjLoad(true)" aria-label="一覧を読みなおす">↻ 更新</button></span></h3>
      <div class="sj-cats">${SJ_CATS.map(c=>`<button aria-pressed="${SJ.cat===c}" onclick="SJ.cat='${c}';sjDraw()">${c}<small>${all.filter(k=>k.cat===c).length}</small></button>`).join('')}</div>
      ${ek?`<div class="sj-grs">${KENTEI['英検'].gr.filter(g=>L.some(k=>k.gr===g)).map(g=>`<button aria-pressed="${g===gr}" onclick="sjSetGr('${g}')">${g}</button>`).join('')}</div>`:''}
      ${SJ.err?`<p class="sj-warn">${SJ.err}</p>`:''}
      ${!SJ.keys?'<p class="sv-note">読みこんでいます…</p>':''}
      ${Object.entries(grp).map(([g,ks])=>`<div class="sj-grp">${esc_(g||'')}</div>${ks.map(k=>{ const b = best[k.id]; return `<div class="sj-key"><button class="go" onclick="sjStart('${k.id}')"><b>${esc_(k.cat==='入試' ? `${kakoLong(Number(k.year))}　${k.subj}` : ek && k.day ? ((SJ_DATE[k.round]||{})[k.day] ? sjDay(k.round,k.day)+'　' : '') + SJ_DAY[k.day] : k.title)}</b><small>${k.secs.map(s=>`${esc_(s.n)}${sjRows(s).length}問`).join('・').replace(/^(大問.*)$/, ()=>`全${k.secs.reduce((a,s)=>a+sjQn(s),0)}問`)}　${sjOkLabel(k)}${b?`　最高 ${b.p}/${b.m}`:''}</small></button>${sjCanEdit(k)?`<button class="ed" onclick="sjEditOpen('${k.id}')">答えを直す</button>`:''}</div>`; }).join('')}`).join('')}
      ${SJ.keys && !L.length ? `<p class="sv-note" style="padding:14px 0">まだ「${SJ.cat}」の答えが入っていません。だれかが一度入れれば、次からみんなが使えます。</p>`:''}
      ${ek && SJ_URL[gr] ? `<p class="sv-note" style="margin-top:12px">日にちで問題がちがうので、問題用紙の日付と合わせてえらんでね。日曜・本会場の問題と音声は、<a href="https://www.eiken.or.jp/eiken/exam/grade_${SJ_URL[gr]}/" target="_blank" rel="noopener">英検の公式サイト</a>にあります(新しい3回分)。</p>`:''}
      <button class="sv-add" onclick="sjNew()">＋ 新しい過去問の答えを入れる</button></div>
    ${M.length?`<div class="sv-card"><h3>これまでの審判</h3>${M.map((m,i)=>`<button class="sj-hist" onclick="sjOpenRec(${i})"><span><b>${esc_(m.t)}</b><small>${sdLabel(sdKey(m.at))}　実力 ${m.r}・勘 ${m.ok-m.r}</small></span><em>${m.p}<i>/${m.m}</i></em></button>`).join('')}</div>`:''}
    ${!sd?'<p class="sv-note">生徒でログインしていないので、採点はできますが結果は残りません。</p>':''}`;
}
/* さいしょに出す級:前にえらんだ級 → 登竜門の目標の級 → 3級 */
function sjGr(){ if(SJ.gr) return SJ.gr; let g = ''; try{ g = localStorage.getItem('sj_gr')||''; }catch(e){}
  if(!g){ const sd = sjSD(), t = sd && (sd.targets||[]).find(t=>t.kind==='検定' && t.kako && t.kako.ex==='英検' && t.kako.gr); g = t ? t.kako.gr : ''; }
  return Object.values(SJ.keys||{}).some(k=>k.cat==='英検' && k.gr===g) ? g : '3級'; }
function sjSetGr(g){ SJ.gr = g; try{ localStorage.setItem('sj_gr', g); }catch(e){} sjDraw(); }
function sjCanEdit(k){ const m = sjMe(); return sjTeacher() || (!k.okT && m && String(k.byId)===String(m.id)); }

/* ---------- 答えを塗る ---------- */
function sjDraftKey(){ const m = sjMe(); return `sj_draft_${m?m.id:'t'}_${SJ.K.id}`; }
function sjStart(id){
  const K = SJ.keys[id]; if(!K) return;
  SJ.K = K; SJ.low = {}; SJ.pics.forEach(u=>URL.revokeObjectURL(u)); SJ.pics = []; SJ.msg = '';
  SJ.A = K.secs.map(s=>[...s.a].map(()=>'')); SJ.G = K.secs.map(s=>[...s.a].map(()=>false));
  try{ const d = JSON.parse(localStorage.getItem(sjDraftKey())||'null');
    if(d) K.secs.forEach((s,si)=>[...s.a].forEach((c,i)=>{ const v = (d.A[si]||[])[i]; if(v && sjChars(s).includes(v)) SJ.A[si][i] = v; SJ.G[si][i] = !!(d.G[si]||[])[i]; })); }catch(e){}
  sjGo('take');
}
function sjDraft(){ try{ localStorage.setItem(sjDraftKey(), JSON.stringify({A:SJ.A, G:SJ.G})); }catch(e){} }
function sjCount(){ let n=0, d=0, g=0; SJ.K.secs.forEach((s,si)=>{ const A = SJ.A[si], G = SJ.G[si];
  if(sjNumSec(s)) sjUnits(s).forEach(u=>{ n++; if(u.q.every(i=>A[i])) d++; if(G[u.q[0]]) g++; });
  else sjRows(s).forEach(i=>{ n++; if(sjGrp(s,i,A.length).some(k=>A[k])) d++; if(G[i]) g++; }); }); return {n,d,g}; }
function sjBar(){ const c = sjCount(); return `<span>答え <b>${c.d}</b>/${c.n}　🐒勘 <b>${c.g}</b></span>`; }
function sjPics(){ return SJ.pics.length ? `<details class="sj-pics" open><summary>📷 とった写真とくらべる</summary>${SJ.pics.map(u=>`<img src="${u}" alt="とった写真">`).join('')}</details>` : ''; }
function sjTake(){
  const K = SJ.K;
  return `<button class="sj-back" onclick="sjGo('home')">‹ もどる</button>
    <div class="sv-card"><h3>${esc_(K.title)}</h3>
      ${K.secs.some(s=>s.nn && !s.sheet) ? '<p class="sv-note">塗った番号を、下をタップして入れてね。' : `<button class="sv-btn sj-wide" onclick="sjPhoto('ans')">📷 マークシートを写真で読みとる</button>
      <p class="sv-note">写真がなくても、下をタップして入れられます。名前と受験番号は写さないでね。`}<br><b>🐒 = 勘で塗った問題。</b>正直に押すと、本当の実力がわかる。</p>
      ${K.secs.some(sjNumSec)?'<p class="sv-note"><b>数字がいくつかで1つの答えになる問題は、続けて打つだけ。</b>けたがそろうと、次の問題へ進みます。</p>':''}
      ${SJ.msg?`<p class="sj-warn">${SJ.msg}</p>`:''}${sjPics()}</div>
    ${K.secs.map((s,si)=>`<div class="sv-card sj-sheet"><h3>${esc_(s.n)}<span class="sub">${sjQn(s)}問</span></h3>${sjNumSec(s) ? sjUnits(s).map(u=>sjNumRow(s,si,u.q)).join('') : sjRows(s).map(i=>sjRow(s,si,i)).join('')}</div>`).join('')}
    <div class="sj-foot"><div id="sj-bar">${sjBar()}</div><button class="sv-btn" onclick="sjJudge()">⚖ 審判を受ける</button></div>`;
}
function sjNumRow(s, si, q){
  const i = q[0], n = q.length, w = Math.min(44, Math.floor(222/n)), A = SJ.A[si], v = q.map(k=>A[k]||'_').join('').replace(/_+$/,''), lb = (s.lb||[])[i];
  const no = n>1 ? `${sjNo(s,i)}〜${sjNo(s,q[n-1])}` : sjNo(s,i), nm = `${s.n} ${lb||''}${s.nn?'':' 解答番号'+no}`;
  return `<div class="sj-row lb ${q.some(k=>SJ.low[si+'-'+k])?'low':''}" id="sj-r-${si}-${i}"><span class="no">${lb?esc_(lb):no}${lb&&!s.nn?`<em>${no}</em>`:''}</span><div class="nn"><input class="sj-kin" ${sjChars(s).includes('-')?'':'inputmode="numeric"'} autocomplete="off" enterkeyhint="next" maxlength="${n}" value="${v}" aria-label="${esc_(nm)} の答え ${n}けた" style="--w:${w}px;width:${w*n}px" onfocus="this.select()" oninput="sjNum(this,${si},${i},event)" onchange="sjNum(this,${si},${i})" onkeydown="if(event.key==='Enter')sjNext(this)"></div><button class="kn" aria-label="${esc_(nm)} 勘で塗った" aria-pressed="${SJ.G[si][i]}" onclick="sjNumKan(this,${si},${i})">🐒</button></div>`;
}
/* 打ちこんだ数字を、解答番号の順に1つずつ入れる。けたがそろったら次の問へ */
function sjNum(el, si, i, ev){
  if(ev && ev.isComposing) return;
  const s = SJ.K.secs[si], q = sjUnits(s).find(u=>u.q[0]===i).q, ch = sjChars(s);
  const t = [...el.value.normalize('NFKC').replace(/[−–—ー‐]/g,'-')].filter(c=>ch.includes(c)||c==='_').slice(0,q.length);
  if(el.value!==t.join('')) el.value = t.join('');
  q.forEach((k,j)=>{ SJ.A[si][k] = t[j] && t[j]!=='_' ? t[j] : ''; delete SJ.low[si+'-'+k]; });
  el.closest('.sj-row').classList.remove('low'); document.getElementById('sj-bar').innerHTML = sjBar(); sjDraft();
  if(ev && t.length===q.length && !/^delete/.test(ev.inputType||'')) sjNext(el);
}
function sjNext(el){ const L = [...document.querySelectorAll('.sj-kin')], n = L[L.indexOf(el)+1]; if(n){ n.focus(); n.scrollIntoView({block:'center'}); } else el.blur(); }
function sjNumKan(b, si, i){ SJ.G[si][i] = !SJ.G[si][i]; b.setAttribute('aria-pressed', SJ.G[si][i]); document.getElementById('sj-bar').innerHTML = sjBar(); sjDraft(); }
function sjRow(s, si, i){
  const g = sjGrp(s, i, s.a.length), nm = sjName(s,i), lb = !s.nn && (s.lb||[])[i], on = c=>g.some(j=>SJ.A[si][j]===c);
  return `<div class="sj-row ${SJ.low[si+'-'+i]?'low':''} ${s.lb?'lb':''}" id="sj-r-${si}-${i}"><span class="no">${lb?`<em>${esc_(lb)}</em>`:''}${esc_(nm)}${g.length>1?`<em>${g.length}つえらぶ</em>`:''}</span><div class="bb"${sjChars(s).length>4?` style="display:grid;grid-template-columns:repeat(${sjChars(s).length===5?5:Math.ceil(sjChars(s).length/2)},auto)"`:''}>${sjChars(s).map(c=>`<button aria-label="${esc_(nm)} ${c}" aria-pressed="${on(c)}" onclick="sjSet(${si},${i},'${c}')">${c==='-'?'−':c}</button>`).join('')}</div><button class="kn" aria-label="${esc_(nm)} 勘で塗った" aria-pressed="${SJ.G[si][i]}" onclick="sjKan(${si},${i})">🐒</button></div>`;
}
function sjRe(si, i){ const el = document.getElementById(`sj-r-${si}-${i}`); if(el) el.outerHTML = sjRow(SJ.K.secs[si], si, i); const b = document.getElementById('sj-bar'); if(b) b.innerHTML = sjBar(); sjDraft(); }
function sjSet(si, i, c){
  const A = SJ.A[si], g = sjGrp(SJ.K.secs[si], i, A.length);
  if(g.length>1){ const j = g.find(k=>A[k]===c), e = g.find(k=>!A[k]);
    if(j!=null) A[j] = ''; else if(e!=null) A[e] = c; else return showToast(`えらべるのは${g.length}つまで。もう一度押すと消せるよ`); }
  else A[i] = A[i]===c ? '' : c;
  delete SJ.low[si+'-'+i]; sjRe(si,i); }
function sjKan(si, i){ SJ.G[si][i] = !SJ.G[si][i]; sjRe(si,i); }
function sjJudge(){
  const c = sjCount();
  if(!c.d){ showToast('まず答えを入れてね'); return; }
  const lo = Object.keys(SJ.low).length;
  if(lo && !confirm(`写真で読みとりにくかった問題が ${lo}問 あります(黄色)。このまま審判を受けますか？`)) return;
  if(c.d<c.n && !confirm(`まだ答えのない問題が ${c.n-c.d}問 あります。空欄のまま審判を受けますか？`)) return;
  const K = SJ.K, a = SJ.A.map(x=>x.map(v=>v||'_').join('')), g = SJ.G.map(x=>x.map(v=>v?'1':'0').join(''));
  const R = sjGrade(K, a, g), ch = sjChimps(R);
  const rec = {k:K.id, t:K.title, at:Date.now(), a, g, ok:R.ok, n:R.n, p:R.pts, m:R.max, r:R.real, w:ch.win, v:ch.avg, f:{}};
  const sd = sjSD();
  if(sd){ sd.marks = [rec, ...(sd.marks||[])].slice(0, SJ_MAXREC); sdSave(); }
  try{ localStorage.removeItem(sjDraftKey()); }catch(e){}
  SJ.rec = rec; SJ.show = false; SJ.fresh = true; sjGo('result'); SJ.fresh = false;
}

/* ---------- 審判の結果 ---------- */
function sjOpenRec(i){ const sd = sjSD(); if(!sd) return; SJ.rec = sd.marks[i]; SJ.show = false; SJ.K = (SJ.keys||{})[SJ.rec.k] || null; sjGo('result'); }
function sjResult(){
  const r = SJ.rec, K = (SJ.keys||{})[r.k] || SJ.K, [vt, vs, vc] = sjVerdict(r);
  const same = K && K.id===r.k && K.secs.length===r.a.length && K.secs.every((s,i)=>s.a.length===r.a[i].length);
  const R = same ? sjGrade(K, r.a, r.g) : null, changed = R && (R.pts!==r.p || R.max!==r.m);
  const wrong = [], luck = [];
  if(R) K.secs.forEach((s,si)=>sjUnits(s).forEach(u=>(u.t==='j' ? u.q.map(i=>[i]) : [u.q]).forEach(q=>{ const m = R.mk[si][q[0]]; if(m==='x'||m==='b') wrong.push([si,q,m]); else if(m==='l') luck.push([si,q,m]); })));
  const show = (t,q,sp)=>q.map(i=>{ const c = [...t][i]; return !c||c==='_' ? '□' : c==='-' ? '−' : c==='*' ? '全員' : c; }).join(sp);
  const chip = ([si,q,m])=>{ const s = K.secs[si], i = q[0], id = si+'-'+i, f = (r.f||{})[id]||0, S = q.length>1 && sjIsS(s,q[1]), sp = S ? '・' : '';
    const nm = q.length>1 && !S && !s.nn ? `${(s.lb||[])[i]||''} [${sjNo(s,i)}〜${sjNo(s,q[q.length-1])}]` : !s.nn && (s.lb||[])[i] ? `${s.lb[i]} [${sjNo(s,i)}]` : sjName(s,i);
    return `<button class="sj-chip ${f>=3?'done':''}" onclick="sjFix('${id}')"><b>${esc_(s.n)} ${esc_(nm)}</b><small>${m==='b'?'空欄':'きみ '+show(r.a[si],q,sp)}${SJ.show?` → 正解 ${show(s.a,q,sp)}`:''}</small><i>${'●'.repeat(f)}${'○'.repeat(3-f)}</i></button>`; };
  const T = same ? sjTargets(K) : [];
  return `<button class="sj-back" onclick="sjGo('home')">‹ もどる</button>
    <div class="sj-ver ${vc} ${SJ.fresh?'fresh':''}"><div class="sj-ape">🐵</div><small>${esc_(r.t)}</small><div class="sc">${r.p}<i>/ ${r.m}${r.m===r.n?'問':'点'}</i></div><h3>${vt}</h3><p>${vs}</p></div>
    <div class="sv-card"><h3>きみ と チンパンジー</h3>
      ${[['きみ',r.p,'me'],['チンパンジー',r.v,'ap']].map(([n,v,c])=>`<div class="sj-cmp ${c}"><span>${n}</span><i><i style="width:${r.m?Math.min(100,v/r.m*100):0}%"></i></i><b>${v}</b></div>`).join('')}
      <p class="sv-note">チンパンジー100ぴきが勘だけで塗ったときの平均。きみ以上の点を取ったのは <b>${r.w}ぴき</b>。</p>
      <div class="sj-mix"><div><b>${r.r}</b><span>実力のマル</span></div><div class="l"><b>${r.ok-r.r}</b><span>🐒 勘のマル</span></div><div class="x"><b>${r.n-r.ok}</b><span>まちがい・空欄</span></div></div>
      ${R && K.secs.length>1 ? `<div class="sj-secs">${R.secs.map(s=>`<span>${esc_(s.n)} <b>${s.ok}</b>/${s.cnt}問</span>`).join('')}</div>`:''}
      ${K && !K.okT && !K.src ? '<p class="sj-warn">この答えは、まだ先生の確認まちです。「あれ？」と思ったら先生に聞いてね。</p>':''}
      ${K && K.est===2 ? '<p class="sv-note">正解表に配点がないので、1問2点で計算しています。本番の配点とはちがうことがあります。</p>' : K && K.est ? '<p class="sv-note">配点は、過去問集にのっている「推定配点」です。本番の配点とはちがうことがあります。</p>':''}
      ${changed ? `<p class="sj-warn">採点のあとで答えが直されました。今の答えだと ${R.pts}/${R.max}。<button class="sj-link" onclick="sjReGrade()">この点に直す</button></p>`:''}
      ${T.length?`<button class="sv-btn sj-wide" onclick="sjToGate()">⛩ 登竜門の表に点数を入れる</button>`:''}</div>
    ${!R?'<p class="sv-note">この過去問の答えが見つからないので、まちがえた番号は出せません。</p>':`<div class="sv-card"><h3>弱点の直し<span class="sub"><button class="sj-link" onclick="SJ.show=!SJ.show;sjDraw()">${SJ.show?'正解をかくす':'正解を見る'}</button></span></h3>
      ${wrong.length+luck.length?`<p class="sv-note">正解を見る前に、もう一度解いてみよう。直したらタップ。<b>3回で完了。</b></p>`:'<p>直すところなし。おみごと！</p>'}
      ${wrong.length?`<div class="sj-grp">まちがい・空欄</div><div class="sj-chips">${wrong.map(chip).join('')}</div>`:''}
      ${luck.length?`<div class="sj-grp">🐒 勘で当たった問題(理由を言えるようにしよう)</div><div class="sj-chips">${luck.map(chip).join('')}</div>`:''}</div>`}
    ${same?`<button class="sv-add" onclick="sjStart('${K.id}')">もう一度この過去問に挑戦する</button>`:''}`;
}
function sjFix(id){ const r = SJ.rec; r.f = r.f||{}; r.f[id] = ((r.f[id]||0)+1)%4; if(!r.f[id]) delete r.f[id]; if(sjSD()) sdSave(); sjDraw(); }
function sjReGrade(){ const r = SJ.rec, K = SJ.keys[r.k], R = sjGrade(K, r.a, r.g), c = sjChimps(R); Object.assign(r, {ok:R.ok, n:R.n, p:R.pts, m:R.max, r:R.real, w:c.win, v:c.avg}); if(sjSD()) sdSave(); sjDraw(); }

/* 登竜門の「年度×教科」「回×科目」の表に点数を入れる */
function sjTargets(K){
  const sd = sjSD(); if(!sd) return [];
  const out = [];
  (sd.targets||[]).filter(t=>isKako(t) && t.kako).forEach(t=>{ const k = t.kako;
    if(K.cat==='英検' && t.kind==='検定' && (k.ex||'英検')==='英検' && k.gr===K.gr && k.years.map(String).includes(K.round)) K.secs.forEach((s,si)=>{ if(k.subs.includes(s.n)) out.push({t, key:K.round+'|'+s.n, si}); });
    if(K.cat==='入試' && t.kind==='入試対策' && k.years.map(String).includes(String(K.year)) && k.subs.includes(K.subj)) out.push({t, key:K.year+'|'+K.subj, si:null});
  });
  return out;
}
function sjToGate(){
  const r = SJ.rec, K = SJ.keys[r.k], R = sjGrade(K, r.a, r.g), T = sjTargets(K);
  const val = x=>x.si==null ? R.pts : R.secs[x.si].pts;
  const cur = x=>kakoDone(x.t.kako, kakoLap(x.t.kako));
  const over = T.filter(x=>typeof cur(x)[x.key]==='number' && cur(x)[x.key]!==val(x));
  if(over.length && !confirm('もう点数が入っているマスがあります。今回の点数に入れかえますか？')) return;
  T.forEach(x=>{ cur(x)[x.key] = val(x); });
  sdSave(); showToast(`⛩ 登竜門の表に ${T.length}マス入れました！`);
}

/* ---------- 答え(正解)を入れる ---------- */
function sjEikenSecs(gr, y){   // 級ごとの問題数。2024年度にリーディングの数が変わった級がある。数は画面で直せる
  const n = y>=2024, R = {'5級':25,'4級':35,'3級':30,'準2級':n?29:37,'準2級プラス':31,'2級':n?31:38,'準1級':n?31:41,'1級':n?35:41}[gr]||30;
  const L = {'5級':25,'準1級':29,'1級':27}[gr]||30;
  return [{n:'リーディング', c:R, ch:'1〜4', t:''}, {n:'リスニング', c:L, ch:'1〜4', t:''}];
}
function sjNew(){
  if(!sjMe() && !sjTeacher()) return;
  const E = {cat:SJ.cat, gr:sjGr(), round:kenteiRounds('英検')[0], day:'E', school:'', year:String(kakoLatest()), subj:'英語', title:'', secs:[], isNew:true};
  if(E.cat==='英検') E.secs = sjEikenSecs(E.gr, parseInt(E.round,10)); else { E.secs = [{n:'マーク', c:30, ch:'1〜4', t:''}]; E.auto = true; }   // auto=写真から大問の形を作る
  SJ.E = E; SJ.detail = {}; SJ.msg = ''; SJ.pics.forEach(u=>URL.revokeObjectURL(u)); SJ.pics = []; sjGo('edit');
}
function sjEditOpen(id){
  const k = SJ.keys[id]; if(!k || !sjCanEdit(k)) return;
  SJ.E = Object.assign(JSON.parse(JSON.stringify(k)), {isNew:false}); SJ.E.secs = SJ.E.secs.map(s=>({n:s.n, c:s.a.length, ch:s.ch, t:sjNumSec(s)?sjUnits(s).map(u=>u.q.map(i=>s.a[i]).join('')).join(' '):s.a, from:s.from||1, pt:s.pt, p:s.p||{}, link:s.link||{}, lb:s.lb, nn:s.nn, sheet:s.sheet, row:s.row, rows:s.rows, part:s.part}));
  SJ.detail = {}; SJ.msg = ''; SJ.pics.forEach(u=>URL.revokeObjectURL(u)); SJ.pics = []; sjGo('edit');
}
function sjTitle(E){ return E.cat==='英検' ? `英検${E.gr} ${kakoLong(E.round)}${E.day?' '+sjDay(E.round,E.day):''}` : E.cat==='入試' ? `${E.school.trim()} ${kakoLong(Number(E.year))} ${E.subj}` : E.title.trim(); }
/* 打ちこんだ答えを1文字ずつの答えにそろえる(空白・改行・点は無視、全角や①も数字に) */
function sjClean(s){
  const ch = sjChars(s); let bad = '';
  const t = [...String(s.t||'').replace(/[①-⑨]/g, c=>String(c.charCodeAt(0)-0x245F)).normalize('NFKC').replace(/[−–—ー‐]/g,'-')].map(c=>/[ａ-ｚa-z]/i.test(c)?c.toLowerCase():c)
    .filter(c=>{ if(/[\s,.、。・()]/.test(c)) return false; if(ch.includes(c) || c==='*' || c==='?') return true; bad += c; return false; });
  return {t, bad};
}
function sjSecInfo(s){ const {t, bad} = sjClean(s), n = t.filter(c=>c!=='?').length, over = t.length - s.c;
  return bad ? `<em>「${esc_([...new Set(bad)].slice(0,5).join(''))}」は「${s.ch}」にない文字です</em>` : over>0 ? `<em>${over}文字多いです(問題数 ${s.c})</em>` : n===s.c ? `<b>✓ ${n} / ${s.c}問 そろった</b>` : `${n} / ${s.c}問`; }
function sjE(k, v){ const E = SJ.E; E[k] = v; if(E.cat==='英検' && (k==='gr'||k==='round') && E.secs.every(s=>!s.t)) E.secs = sjEikenSecs(E.gr, parseInt(E.round,10)); sjDraw(); }
function sjECat(c){ SJ.cat = c; sjNew(); }
function sjS(i, k, v, redraw){ const s = SJ.E.secs[i]; if(k==='c') v = Math.max(1, Math.min(120, parseInt(v,10)||1)); if(k==='from') v = Math.max(1, parseInt(v,10)||1); if(k==='pt') v = v==='' ? null : Math.max(0, Number(v)||0); s[k] = v;
  if(redraw) sjDraw(); else { const el = document.getElementById('sj-i-'+i); if(el) el.innerHTML = sjSecInfo(s); } }
function sjQ(i, q, k, v){ const s = SJ.E.secs[i]; s[k] = s[k]||{}; if(v==='') delete s[k][q]; else s[k][q] = k==='p' ? Math.max(0, Number(v)||0) : v; }
function sjSplit(i){
  const s = SJ.E.secs[i], T = String(s.t||'').trim().split(/[\s　]+/).map(t=>sjClean({ch:s.ch, t}).t.length).filter(n=>n); if(!T.length) return showToast('先に答えを入れてね');
  s.link = {}; let k = 0; T.forEach(n=>{ for(let j=0;j<n;j++,k++) if(j) s.link[k] = 'k'; }); s.c = k; if(s.lb && s.lb.length!==k) s.lb = null;
  SJ.detail[i] = true; sjDraw(); showToast(`${T.length}問にまとめました`);
}
function sjEdit(){
  const E = SJ.E, sel = (k, L, f)=>`<select onchange="sjE('${k}',this.value)">${L.map(x=>`<option value="${esc_(x)}" ${String(E[k])===String(x)?'selected':''}>${esc_(f?f(x):x)}</option>`).join('')}</select>`;
  const dis = E.isNew ? '' : 'style="pointer-events:none;opacity:.6"';
  return `<button class="sj-back" onclick="sjGo('home')">‹ やめる</button>
    <div class="sv-card"><h3>${E.isNew?'新しい過去問の答えを入れる':'答えを直す'}</h3>
      <div ${dis}><div class="sj-cats">${SJ_CATS.map(c=>`<button aria-pressed="${E.cat===c}" onclick="sjECat('${c}')">${c}</button>`).join('')}</div>
      <div class="sj-form">${E.cat==='英検' ? `<label>級${sel('gr', KENTEI['英検'].gr)}</label><label>回${sel('round', [...new Set([E.round, ...kenteiRounds('英検')])], kakoLong)}</label><label class="w">受けた日${sel('day', E.day?Object.keys(SJ_DAY):['',...Object.keys(SJ_DAY)], d=>d?`${SJ_DAY[d]}${(SJ_DATE[E.round]||{})[d]?'　'+SJ_DATE[E.round][d]:''}`:'わからない')}</label>`
        : E.cat==='入試' ? `<label class="w">学校の名前<input value="${esc_(E.school)}" placeholder="例:〇〇高校 学業特待" maxlength="30" oninput="SJ.E.school=this.value"></label><label>年度${sel('year', [...new Set([String(E.year), ...Array.from({length:10},(_,i)=>String(kakoLatest()-i))])], y=>kakoLong(Number(y)))}</label><label>教科${sel('subj', ['英語','数学','国語','理科','社会'])}</label>`
        : `<label class="w">名前<input value="${esc_(E.title)}" placeholder="例:統一テスト 11月 英語" maxlength="40" oninput="SJ.E.title=this.value"></label>`}</div></div>
      <button class="sv-btn sj-wide" onclick="sjPhoto('key')">📷 正解表を写真で読みとる</button>
      <p class="sv-note">写真がないときは、下に「3142…」と続けて打てばOK。全員正解の問題は * を入れます。</p>
      ${SJ.msg?`<p class="sj-warn">${SJ.msg}</p>`:''}${sjPics()}</div>
    ${E.secs.map((s,i)=>`<div class="sv-card"><h3><input class="sj-sn" aria-label="区分の名前" value="${esc_(s.n)}" maxlength="12" oninput="SJ.E.secs[${i}].n=this.value">${E.secs.length>1?`<span class="sub"><button class="sj-link" onclick="sjDelSec(${i})">消す</button></span>`:''}</h3>
      <div class="sj-form three"><label>問題数<input type="number" inputmode="numeric" min="1" max="120" value="${s.c}" onchange="sjS(${i},'c',this.value,true)"></label>
        <label>選択肢<select onchange="sjS(${i},'ch',this.value,true)">${Object.keys(SJ_CH).map(c=>`<option ${c===s.ch?'selected':''}>${c}</option>`).join('')}</select></label>
        <label>1問の点<input type="number" inputmode="decimal" min="0" step="any" placeholder="1" value="${s.pt!=null?s.pt:''}" onchange="sjS(${i},'pt',this.value,true)"></label></div>
      <textarea class="sj-ta" rows="3" aria-label="${esc_(s.n)}の正解" placeholder="正解を続けて入れる(例:3142 1324 …)" oninput="sjS(${i},'t',this.value)">${esc_(s.t)}</textarea>
      <div class="sj-info" id="sj-i-${i}">${sjSecInfo(s)}</div>
      ${/^[-0-9]+$/.test(SJ_CH[s.ch])&&SJ_CH[s.ch].length>9?`<button class="sv-btn ghost sj-wide" onclick="sjSplit(${i})">スペースで区切ったまとまりを1問にする</button><p class="sv-note">数学むけ。「20 445 22」と打って押すと、20・445・22 がそれぞれ1問(全部合って正解)になります。</p>`:''}
      <button class="sj-link" onclick="SJ.detail[${i}]=!SJ.detail[${i}];sjDraw()">${SJ.detail[i]?'▲ とじる':'▼ 1問ずつ確かめる・配点・完答・順不同'}</button>
      ${SJ.detail[i]?sjDetail(s,i):''}</div>`).join('')}
    <button class="sv-add" onclick="SJ.E.secs.push({n:'大問'+(SJ.E.secs.length+1), c:10, ch:SJ.E.secs[SJ.E.secs.length-1].ch, t:''});sjDraw()">＋ 区分を足す(大問ごとに分けたいとき)</button>
    <button class="sv-btn sj-wide" style="margin-top:14px" onclick="sjSaveKey(this)">この答えを保存して、みんなで使う</button>
    ${!E.isNew && sjTeacher()?`<button class="sv-btn ghost sj-wide" onclick="sjDelKey()">この過去問を一覧から消す</button>`:''}`;
}
function sjDetail(s, i){
  const {t} = sjClean(s);
  return `<div class="sj-det"><label class="sv-note">最初の番号 <input type="number" inputmode="numeric" min="1" value="${s.from||1}" onchange="sjS(${i},'from',this.value,true)"></label>${Array.from({length:s.c},(_,q)=>`<div class="sj-dr"><b>${esc_(sjName(s,q))}</b><span class="${t[q]&&t[q]!=='?'?'':'no'}">${t[q]&&t[q]!=='?'?(t[q]==='-'?'−':esc_(t[q])):'？'}</span><input type="number" inputmode="decimal" min="0" step="any" aria-label="${sjNo(s,q)}番の点" placeholder="${s.pt!=null?s.pt:1}点" value="${(s.p||{})[q]!=null?s.p[q]:''}" onchange="sjQ(${i},${q},'p',this.value)">${q?`<select aria-label="${sjNo(s,q)}番のつながり" onchange="sjQ(${i},${q},'link',this.value)">${[['','ひとつずつ'],['k','前の問と完答'],['j','前の問と順不同'],['s','前の問と同じ行(2つ以上えらぶ)']].map(([v,n])=>`<option value="${v}" ${((s.link||{})[q]||'')===v?'selected':''}>${n}</option>`).join('')}</select>`:'<i></i>'}</div>`).join('')}</div>`;
}
function sjDelSec(i){ if(SJ.E.secs[i].t && !confirm('この区分の答えを消しますか？')) return; SJ.E.secs.splice(i,1); SJ.detail = {}; sjDraw(); }
async function sjSaveKey(btn){
  const E = SJ.E, me = sjMe(), title = sjTitle(E);
  if(E.cat==='入試' && !E.school.trim()) return showToast('学校の名前を入れてね');
  if(!title) return showToast('名前を入れてね');
  const secs = [];
  for(const s of E.secs){ const {t, bad} = sjClean(s);
    if(bad || t.length!==s.c || t.includes('?')) return showToast(`「${s.n}」の答えが問題数と合っていません`, 4000);
    const o = {n:s.n.trim()||'マーク', ch:s.ch, a:t.join('')}; if(s.from>1) o.from = s.from; if(s.pt!=null) o.pt = s.pt;
    const keep = x=>Object.fromEntries(Object.entries(x||{}).filter(([q])=>Number(q)<s.c)); const p = keep(s.p), l = keep(s.link);
    if(Object.keys(p).length) o.p = p; if(Object.keys(l).length) o.link = l; if(s.lb && s.lb.length===s.c){ o.lb = s.lb; if(s.nn) o.nn = 1; } if(s.sheet) o.sheet = s.sheet; if(s.row) o.row = s.row; if(s.rows) o.rows = s.rows; if(s.part && s.lb && s.lb.length===s.c) o.part = s.part; secs.push(o); }
  btn.disabled = true; btn.textContent = '保存しています…';
  await sjLoad(true);   // ほかの人が先に入れていないか確かめる
  const id = !E.isNew ? E.id : E.cat==='英検' ? sjEikenId(E.gr, E.round, E.day) : 'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  const old = SJ.keys[id];
  const back = m=>{ btn.disabled = false; btn.textContent = 'この答えを保存して、みんなで使う'; showToast(m, 4500); };
  if(SJ.err) return back('いま塾のデータにつながりません。電波を確かめて、もう一度押してね');
  if(E.isNew && old && !sjCanEdit(old)) return back('この過去問の答えは、もう入っています。一覧から使えるよ');
  if(E.isNew && old && !confirm('この過去問の答えは、もう入っています。入れかえますか？')) return back('保存をやめました');
  if(!E.isNew && old && !sjCanEdit(old)) return back('先生が確認ずみなので、直せません');
  const src = E.isNew ? null : old;
  const o = {type:'kotae', v:1, id, cat:E.cat, title, sort:E.cat==='英検'?sjEikenSort(E.round,E.day):E.cat==='入試'?sjNyuSort(E.year,E.subj):title, secs, by:src&&src.by?src.by:me?(me.nickname||me.name):'先生', byId:src&&src.byId?src.byId:me?me.id:'teacher', at:Date.now(), okT:sjTeacher()};
  if(E.cat==='英検'){ o.gr = E.gr; o.round = E.round; if(E.day) o.day = E.day; } if(E.cat==='入試'){ o.school = E.school.trim(); o.year = Number(E.year); o.subj = E.subj; if(src && src.est) o.est = src.est; }
  if(!await sjPut(o)) return back('保存できませんでした。電波を確かめて、もう一度押してね');
  SJ.keys[id] = o; try{ localStorage.setItem('sj_keys', JSON.stringify(SJ.keys)); }catch(e){}
  SJ.cat = E.cat; if(E.cat==='英検') sjSetGr(E.gr); SJ.E = null; sjGo('home'); showToast('🐵 答えを保存しました。みんなが使えます！');
}
async function sjDelKey(){
  const E = SJ.E; if(!confirm(`「${sjTitle(E)}」を一覧から消しますか？`)) return;
  if(!await sjPut({type:'kotae', id:E.id, del:true, at:Date.now()})) return showToast('消せませんでした');
  delete SJ.keys[E.id]; try{ localStorage.setItem('sj_keys', JSON.stringify(SJ.keys)); }catch(e){} SJ.E = null; sjGo('home');
}

/* ---------- 写真の読みとり ---------- */
function sjPhoto(mode){
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true;
  inp.onchange = ()=>{ const f = [...(inp.files||[])].slice(0,4); if(f.length) sjRead(mode, f); };
  inp.click();
}
/* 解答番号1〜75・1〜60・1〜100のシートと健大高崎・農大二高の数学のシートは、スマホの中だけで読む(omr.js。AIの混雑に左右されない) */
async function sjOmr(K, file){
  const url = URL.createObjectURL(file), img = await new Promise((ok,ng)=>{ const i = new Image(); i.onload = ()=>ok(i); i.onerror = ng; i.src = url; });
  const k = Math.min(1, 2000/Math.max(img.width,img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
  const x = c.getContext('2d', {willReadFrequently:true}); x.drawImage(img,0,0,c.width,c.height); URL.revokeObjectURL(url);
  const d = x.getImageData(0,0,c.width,c.height).data, g = omrGray(d, c.width*c.height);
  const rw = K.secs[0].rows, R = omrSheet(g, c.width, c.height, rw); if(!R.ok) return rw ? {miss:1} : null;
  const sh = K.secs[0].rows || (K.secs[0].row ? 39 : K.secs[0].sheet==='123456789' ? 60 : K.secs[0].sheet ? 75 : 0); if(R.two) return {two:1}; if(rw && R.rows.length===75) return {miss:1}; if(sh && sh!==R.rows.length) return {wrong:1};   // ちがう形のシート
  const P = omrPick(R.rows), out = sjOmrFill(K, P);
  x.lineWidth = 4; const w = Math.hypot(R.rows[0].c[1][0]-R.rows[0].c[0][0], R.rows[0].c[1][1]-R.rows[0].c[0][1])*.75;   // 読みとったマークに色をつけて見せる
  P.forEach((p,i)=>{ if(!out.used.has(i+1)) return; x.strokeStyle = p.sure ? '#0a9d58' : '#e07b00'; p.m.forEach(v=>{ const q = R.rows[i].c[(Number(v)+9)%10]; x.beginPath(); x.arc(q[0],q[1],w,0,7); x.stroke(); }); });
  out.pic = await new Promise(ok=>c.toBlob(b=>ok(URL.createObjectURL(b)),'image/jpeg',.8)); return out;
}
/* 解答番号 → 問。「2つ以上えらぶ」問が、1行にまとめて塗る形(one)か、1つずつ別の番号の形かは、塗られた番号から見分ける */
function sjOmrMap(K, one){
  const M = []; let no = 0; K.secs.forEach((s,si)=>{ if(s.row) no = s.row-1; else if(!s.nn) no = (s.from||1)-1; sjRows(s).forEach(i=>{ const g = sjGrp(s,i,s.a.length); if(one) M.push({no:++no, si, g, i}); else g.forEach(j=>M.push({no:++no, si, g:[j], i, grp:g.length>1})); }); }); return M;
}
function sjOmrFill(K, P){
  const A = sjOmrMap(K,true), Bm = sjOmrMap(K,false), nA = Math.max(...A.map(m=>m.no)), nB = Math.max(...Bm.map(m=>m.no));
  const rw = K.secs.some(s=>s.row||s.rows);   // シートの行が決まっている教科(健大高崎の数学・農大二高)は、番号の見分けをしない
  let last = 0; P.forEach((p,i)=>{ if(p.m.length) last = i+1; });
  const multi = A.some(m=>m.g.length>1 && (P[m.no-1]||{m:[]}).m.length>1), sep = !rw && nB>nA && !multi && last>nA && last<=nB, unsure = !rw && nB>nA && !multi && !sep && last<nA;
  const M = sep ? Bm : A, first = Math.min(999, ...A.filter(m=>m.g.length>1).map(m=>m.no)), used = new Set(); let n = 0;
  M.forEach(m=>{ const s = K.secs[m.si], ch = sjChars(s), p = P[m.no-1]; used.add(m.no); if(!p) return;
    const v = p.m.filter(c=>ch.includes(c)), ok = v.length===p.m.length && v.length>0 && v.length<=m.g.length;
    m.g.forEach((j,k)=>{ SJ.A[m.si][j] = ok ? (v[k]||'') : ''; }); if(ok) n++;
    const key = m.si+'-'+m.i, bad = !ok || (!p.sure && !(m.g.length>1 && v.length===m.g.length)) || (m.g.length>1 && v.length<m.g.length) || (unsure && m.no>=first);
    if(bad) SJ.low[key] = 1; else if(!m.grp || m.g[0]===m.i) delete SJ.low[key]; });
  return {n, used, unsure, over: last>Math.max(nA,nB)};
}
async function sjRead(mode, files){
  const secs = (mode==='ans' ? SJ.K.secs.map(s=>({n:s.n, from:s.from||1, count:sjRows(s).length, choices:s.sheet||SJ_CH[s.ch]})) : sjAuto(SJ.E) ? Array.from({length:10}, (_,i)=>({n:'大問'+(i+1), from:1, count:75, choices:'1234567890'}))
    : SJ.E.secs.map(s=>({n:s.n, from:s.from||1, count:s.c, choices:/^[1-9]+$/.test(SJ_CH[s.ch])?'1234567890':SJ_CH[s.ch]})));
  let got = 0, err = '', note = ''; const view = SJ.view, hold = mode==='ans' ? SJ.K : SJ.E;
  for(let k=0;k<files.length;k++){
    SJ.fast = mode==='ans' && hold.secs.some(s=>s.sheet); SJ.busy = `審判が写真を読んでいます…${files.length>1?`(${k+1}/${files.length}枚目)`:''}`; sjDraw();
    if(mode==='ans' && typeof omrSheet!=='undefined'){
      await new Promise(z=>setTimeout(z,40)); let o = null; try{ o = await sjOmr(hold, files[k]); }catch(e){ console.error(e); }
      if(o && o.two){ err = 'マークシートが2枚写っています。1枚ずつ撮ってね。'; break; }
      if(o && o.miss){ err = 'シートの表を見つけられませんでした。答えの表が4列ぜんぶ入るように、明るいところで真上から撮ってみてね。'; break; }
      if(o && o.wrong){ err = 'えらんだ教科とちがう形のシートのようです。教科と年度、写真を確かめてね。'; break; }
      if(o){ got += o.n; SJ.pics.push(o.pic); if(o.over) note = 'この教科の問題数より後ろの番号にもマークがあります。教科や年度が合っているか確かめてね。'; else if(o.unsure) note = '2つ以上えらぶ問題の番号がはっきりしません。黄色のところを確かめてね。'; continue; }
      if(hold.secs.some(s=>s.nn)){ err = 'シートの表を見つけられませんでした。答えの表がぜんぶ入るように、真上から撮ってみてね。'; break; }
    }
    let r = null;
    try{
      const image = await shrinkImage(files[k], 2200);
      for(let i=0;i<2;i++){ r = await Promise.race([api('readMark', {mode, image, mime:'image/jpeg', secs}), new Promise(z=>setTimeout(()=>z({ok:false, error:'overload(60秒待っても返事なし)', late:1}), 60000))]); if(r && r.late) break; if(r && r.ok || !/high demand|overload|try again|unavailable|429|503|529/i.test(String(r && r.error || ''))) break; if(i<1) await new Promise(z=>setTimeout(z, 3000)); }
    }catch(e){ r = {ok:false, error:'写真を開けませんでした'}; }
    if(r && r.ok && Array.isArray(r.secs)){ const n = mode==='ans' ? sjMergeAns(r.secs) : sjMergeKey(hold, r.secs); if(n){ got += n; SJ.pics.push(URL.createObjectURL(files[k])); } }
    else { const raw = String(r && r.error || ''); err = /unknown action/i.test(raw) ? '写真の読みとりは、先生がいま準備中です。下から手で入れれば、いますぐ採点できます。' : /high demand|overload|unavailable|429|503|529/i.test(raw) ? '写真を読むAIが混み合っていて、いまは読めません。下から手で入れるか、時間をおいてためしてね。'+(mode==='key'?'急ぐときは、塾長に写真を渡してね。':'') : '読みとれませんでした。'+esc_(raw.slice(0,120)); break; }
  }
  SJ.busy = ''; SJ.fast = false; SJ.view = view;
  const lo = Object.keys(SJ.low).length;
  SJ.msg = err || (!got ? '答えを見つけられませんでした。明るいところで、真上から大きく撮ってみてね。' : `${got}問を読みとりました。まちがえることもあるので、写真と見くらべてから進んでね。${mode==='ans'&&lo?`<b>黄色の${lo}問</b>は、空欄か、薄い・消しあとのある問題です。とくに確かめてね。`:''}${note}${mode==='key' && sjHoles(hold).length ? `<br><b>まだ入っていない答え:</b>${sjHoles(hold).join(' / ')}。下に入れるか、そこが写るように撮ってもう一度読みとってね。`:''}`);
  if(mode==='ans') sjDraft();
  sjDraw();
}
function sjMergeAns(S){
  let n = 0;
  S.forEach(x=>{ const si = Number(x.i), s = SJ.K.secs[si]; if(!s) return; const ch = sjChars(s), low = (x.low||[]).map(Number);
    Object.entries(x.a||{}).forEach(([q,v])=>{ const i = sjIdx(s, Number(q), s.a.length); v = String(v).normalize('NFKC').replace('−','-'); if(!(i>=0 && i<s.a.length)) return;
      if(ch.includes(v) && sjGrp(s,i,s.a.length).length===1){ SJ.A[si][i] = v; n++; delete SJ.low[si+'-'+i]; } });
    low.forEach(q=>{ const i = sjIdx(s, q, s.a.length); if(i>=0 && i<s.a.length) SJ.low[si+'-'+i] = 1; }); });
  return n;
}
/* まだ手で何も入れていない入試・模試は、写真の「大問ごと」の形をそのまま使う */
function sjAuto(E){ return !!E.auto && (E.made || E.secs.every(s=>!String(s.t||'').trim())); }
/* 出てきた答えの番号に合う選択肢の種類 */
function sjFitCh(vals, now){ if(vals.includes('0')) return '1〜9・0'; const m = Math.max(0, ...vals.filter(v=>/[1-9]/.test(v)).map(Number)), o = [4,5,6,8,9].find(k=>k>=m)||9;
  return now && /^[1-9]+$/.test(SJ_CH[now]) && SJ_CH[now].length>=o ? now : '1〜'+o; }
/* 答えが抜けている問の番号 */
function sjHoles(E){ return E.secs.map(s=>{ const t = sjClean(s).t, L = []; for(let i=0;i<s.c;i++) if(!t[i]||t[i]==='?') L.push(sjNo(s,i)); return L.length ? `${esc_(s.n)}の ${L.slice(0,12).join('・')}${L.length>12?'…':''}` : ''; }).filter(x=>x); }
function sjMergeKey(E, S){
  let n = 0;
  if(sjAuto(E)){
    const got = S.map(x=>({i:Number(x.i), q:Object.keys(x.a||{}).map(Number).filter(q=>q>0&&q<=120).sort((a,b)=>a-b)})).filter(x=>x.i>=0&&x.i<10&&x.q.length).sort((a,b)=>a.i-b.i); if(!got.length) return 0;
    if(!E.made){ E.secs = []; E.made = true; }
    let last = 0; got.forEach(x=>{ while(E.secs.length<=x.i) E.secs.push({n:'大問 '+(E.secs.length+1), c:1, ch:'1〜4', t:''}); const s = E.secs[x.i];
      if(!s.t){ s.from = last && x.q[0]===last+1 ? x.q[0] : 1; s.c = x.q[x.q.length-1]-s.from+1; } last = x.q[x.q.length-1]; });
  }
  S.forEach(x=>{ const s = E.secs[Number(x.i)]; if(s && /^[1-9]+$/.test(SJ_CH[s.ch])) s.ch = sjFitCh(Object.values(x.a||{}).map(v=>String(v).normalize('NFKC')), s.ch); });
  S.forEach(x=>{ const s = E.secs[Number(x.i)]; if(!s) return; const ch = sjChars(s), t = sjClean(s).t, from = s.from||1;
    const qs = Object.keys(x.a||{}).map(Number).filter(q=>q>=from && q<from+120); if(!qs.length) return;
    s.c = Math.max(s.c, Math.max(...qs)-from+1);
    while(t.length<s.c) t.push('?');
    qs.forEach(q=>{ const v = String(x.a[q]).normalize('NFKC').replace('−','-'); if(ch.includes(v) || v==='*'){ t[q-from] = v; n++; } });
    s.t = t.join('').replace(/(.{5})/g,'$1 ').trim();
    Object.entries(x.p||{}).forEach(([q,v])=>{ const i = Number(q)-from; if(i>=0 && i<s.c && Number(v)>0){ s.p = s.p||{}; s.p[i] = Number(v); } }); });
  E.secs.forEach((s,i)=>{ if(s.t) SJ.detail[i] = true; });
  return n;
}

/* ---------- 先生の画面(生徒カードの中) ---------- */
function sjSummary(d){ const M = (d && d.marks)||[]; return M.length ? `<div class="sd-tg">${M.slice(0,3).map(m=>`<div><span>🐵 ${esc_(m.t)}</span><span class="n" style="margin-left:auto">${m.p}/${m.m}(実力${m.r}・勘${m.ok-m.r}) ・${sdLabel(sdKey(m.at))}</span></div>`).join('')}</div>` : ''; }
function sjTeacherOpen(){ sdPane = 'mark'; SJ.view = 'home'; showView('study', null); window.scrollTo(0,0); }

(function(){ const st = document.createElement('style'); st.textContent = `
.sj-hero{display:flex;gap:14px;align-items:center;background:#1c1a16;color:#fff;border-radius:var(--radius);padding:18px 16px;margin-bottom:14px}
.sj-hero h3{font-size:21px;font-weight:900;color:#ffd166;margin-bottom:4px}.sj-hero p{font-size:13px;line-height:1.7}
.sj-ape{font-size:50px;line-height:1}
.sj-cats{display:flex;gap:6px;margin-bottom:10px}.sj-cats button{flex:1;padding:10px 4px;border-radius:10px;border:1.5px solid var(--border);background:#fff;font:800 13px var(--font);color:var(--ink2);cursor:pointer}
.sj-cats button[aria-pressed=true]{background:var(--ink);border-color:var(--ink);color:#fff}.sj-cats small{margin-left:5px;opacity:.7}
.sj-grs{display:flex;flex-wrap:wrap;gap:6px}.sj-grs button{padding:9px 13px;border-radius:99px;border:1.5px solid var(--border);background:#fff;font:800 13px var(--font);color:var(--ink2);cursor:pointer}.sj-grs button[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.sj-grp{font-size:12px;font-weight:900;color:var(--ink2);margin:14px 0 6px}
.sj-key{display:flex;gap:8px;border-bottom:1px solid var(--border)}.sj-key button{background:none;border:none;font-family:var(--font);cursor:pointer;color:var(--ink)}
.sj-key .go{flex:1;text-align:left;padding:12px 0;min-width:0}.sj-key .go b{display:block;font-size:15px}.sj-key .go small{font-size:11px;color:var(--ink2);line-height:1.6}
.sj-key .ed{font-size:12px;font-weight:700;color:var(--accent);white-space:nowrap}
.sj-link{background:none;border:none;padding:8px 0;font:700 12px var(--font);color:var(--accent);text-decoration:underline;cursor:pointer}
.sj-back{background:none;border:none;font:800 14px var(--font);color:var(--ink2);padding:4px 0 12px;cursor:pointer}
.sj-warn{background:var(--warn-light);color:#7c4a03;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.6;margin:10px 0}
.sj-wide{width:100%;margin:8px 0}
.sj-hist{display:flex;width:100%;align-items:center;gap:10px;background:none;border:none;border-bottom:1px solid var(--border);padding:11px 0;font-family:var(--font);text-align:left;color:var(--ink);cursor:pointer}
.sj-hist span{flex:1;min-width:0}.sj-hist b{display:block;font-size:14px}.sj-hist small{font-size:11px;color:var(--ink2)}.sj-hist em{font:700 20px var(--mono)}.sj-hist i{font-style:normal;font-size:12px;color:var(--ink2)}
.sj-row{display:flex;align-items:center;gap:8px;padding:5px 4px;border-bottom:1px solid var(--border)}.sj-row:nth-child(5n+1){border-bottom:2px solid #cfc9bc}.sj-row.low{background:#fff3bf}
.sj-row .no{width:26px;text-align:right;font:700 14px var(--mono);flex:none}
.sj-row.lb .no{width:62px;font-size:13px;line-height:1.3}.sj-row .no em{display:block;font:700 10px var(--font);color:var(--ink2)}
.sj-row .nn{flex:1}.sj-kin{--w:44px;height:46px;padding:0 0 0 calc((var(--w) - 1ch)/2);border:1.5px solid #c98a8a;border-radius:9px;font:700 22px var(--mono);letter-spacing:calc(var(--w) - 1ch);color:var(--ink);background:repeating-linear-gradient(90deg,#fff 0 calc(var(--w) - 1px),#e3baba calc(var(--w) - 1px) var(--w));box-sizing:content-box;padding-right:0;overflow:hidden}.sj-kin{box-sizing:border-box}.sj-kin:focus{outline:3px solid var(--warn);outline-offset:1px}
.sj-row .bb{flex:1;display:flex;flex-wrap:wrap;gap:6px;justify-content:space-evenly}
.sj-row .bb button{width:36px;height:42px;border-radius:50%;border:1.5px solid #c98a8a;background:#fff;color:#a65555;font:700 15px var(--font);cursor:pointer;padding:0}
.sj-row .bb button[aria-pressed=true]{background:#1c1a16;border-color:#1c1a16;color:#fff}
.sj-row .kn{width:42px;height:42px;flex:none;border-radius:10px;border:1.5px solid var(--border);background:#fff;font-size:20px;cursor:pointer;filter:grayscale(1);opacity:.4;padding:0}
.sj-row .kn[aria-pressed=true]{filter:none;opacity:1;background:var(--warn-light);border-color:var(--warn)}
.sj-foot{position:sticky;bottom:0;z-index:50;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius) var(--radius) 0 0;padding:12px 14px calc(12px + env(safe-area-inset-bottom));font-size:13px;box-shadow:0 -4px 14px rgba(0,0,0,.08)}
.sj-pics summary{font-weight:800;font-size:13px;padding:8px 0;cursor:pointer}.sj-pics img{width:100%;border-radius:8px;margin-bottom:6px;display:block}
.sj-ver{text-align:center;border-radius:var(--radius);padding:22px 16px;margin-bottom:14px;background:#1c1a16;color:#fff}
.sj-ver small{display:block;margin-top:8px;font-size:12px;opacity:.8}.sj-ver .sc{font:700 54px/1.15 var(--mono)}.sj-ver .sc i{font-style:normal;font-size:18px;opacity:.8;margin-left:6px}
.sj-ver h3{font-size:25px;font-weight:900;color:#ffd166;margin:4px 0}.sj-ver.near h3{color:#fdba74}.sj-ver.lose h3{color:#fca5a5}.sj-ver p{font-size:13px;line-height:1.7}
.sj-ver.fresh .sj-ape{animation:sjA .5s ease-in-out 3}.sj-ver.fresh .sc,.sj-ver.fresh h3,.sj-ver.fresh p{animation:sjB .45s 1.5s both}
@keyframes sjA{50%{transform:translateY(-10px) rotate(8deg)}}@keyframes sjB{from{opacity:0;transform:scale(1.5)}}
@media(prefers-reduced-motion:reduce){.sj-ver.fresh *{animation:none!important}}
.sj-cmp{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:12px;font-weight:800}.sj-cmp>span{width:88px;flex:none}.sj-cmp>i{flex:1;height:14px;border-radius:7px;background:var(--border);overflow:hidden}.sj-cmp i i{display:block;height:100%;background:#a16207}.sj-cmp.me i i{background:var(--accent)}.sj-cmp b{width:40px;text-align:right;font-family:var(--mono)}
.sj-mix{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 0;text-align:center}.sj-mix b{display:block;font:700 26px var(--mono);color:var(--accent)}.sj-mix .l b{color:var(--warn)}.sj-mix .x b{color:var(--danger)}.sj-mix span{font-size:11px;font-weight:700;color:var(--ink2)}
.sj-secs{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13px;margin-bottom:8px}
.sj-chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(142px,1fr));gap:6px}.sj-chip{border:1.5px solid var(--border);border-radius:10px;background:#fff;padding:9px;text-align:left;font-family:var(--font);color:var(--ink);cursor:pointer}.sj-chip b{display:block;font-size:13px}.sj-chip small{display:block;font-size:12px;color:var(--ink2)}.sj-chip i{font-style:normal;color:var(--accent);letter-spacing:2px}.sj-chip.done{background:var(--accent-light);border-color:var(--accent)}
.sj-form{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0}.sj-form.three{grid-template-columns:1fr 1.3fr 1fr}.sj-form label{font-size:12px;font-weight:800;color:var(--ink2);min-width:0}.sj-form .w{grid-column:1/-1}
.sj-form input,.sj-form select{display:block;width:100%;margin-top:4px}.sj-form input,.sj-form select,.sj-ta,.sj-sn,.sj-det input,.sj-det select{font:700 16px var(--font);padding:9px;border:1.5px solid var(--border);border-radius:9px;background:#fff;color:var(--ink);min-width:0}
.sj-ta{width:100%;font-family:var(--mono);letter-spacing:.12em;line-height:1.7}.sj-sn{flex:1;font-weight:900;padding:6px 9px}
.sj-info{font-size:13px;color:var(--ink2)}.sj-info em{font-style:normal;font-weight:800;color:var(--danger)}.sj-info b{color:var(--accent)}
.sj-det>label input{width:80px}.sj-dr{display:grid;grid-template-columns:30px 30px 74px 1fr;gap:8px;align-items:center;padding:4px 0;border-bottom:1px solid var(--border)}.sj-dr>b{font:700 13px var(--mono);color:var(--ink2);text-align:right}.sj-dr>span{font-weight:900;font-size:18px;text-align:center}.sj-dr .no{color:var(--danger)}.sj-dr input,.sj-dr select{padding:6px;width:100%}
.sj-busy{text-align:center;padding:40px 16px}.sj-busy .sj-ape{animation:sjA 1s infinite;margin-bottom:12px}
.sv-tabs button{white-space:nowrap}
body:has(.sj-sheet) #mqJump{display:none}
`; document.head.appendChild(st); })();
