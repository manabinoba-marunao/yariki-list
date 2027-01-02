/* マークシートをスマホの中だけで読む(AIも通信も使わない)
   対応:解答番号1〜75が25行×3列、1行に①〜⑨⓪ がならぶシート(高崎商科大附属など)
   もう1つの対応:解答番号1〜60が15行×4列、1行に①〜⑨ がならぶシート(健大高崎)。readT で読む。答えは60行・1行9個
   健大高崎の数学:左から17行・7行・15行の3列、①〜⑨⓪。答えは39行・1行10個
   農大二高:25行×4列(1〜100)、①〜⑨⓪。答えは100行。数学は左の列が8行+15行の2つの表にわかれ、答えは98行(第1問8・第2問15・第3〜5問25ずつ)
   omrSheet(gray, w, h) → {ok, rows:[{s:[10個の濃さ], c:[[x,y]…]}…75行]} 座標は渡した画像のもの */
/* 色の写真(RGBA)→ 濃さ。赤ペン・青ペンなど色のついた書きこみは白にして消す(鉛筆と印刷の黒だけ残す) */
function omrGray(d, n){
  // 紙の白さは、写真の中の明るいところだけで決める(机が大きく写っていても、机の色につられない)
  const lu = i=>d[i*4]*.3+d[i*4+1]*.59+d[i*4+2]*.11, lh = new Uint32Array(256); let ln = 0, p90 = 255; for(let i=0;i<n;i+=7){ lh[lu(i)|0]++; ln++; } for(let v=255,a=0;v>=0;v--){ a+=lh[v]; if(a>=ln*.1){ p90=v; break; } }
  const hist = [0,1,2].map(()=>new Uint32Array(256)); for(let i=0;i<n;i+=7) if(lu(i)>=p90*.85) for(let c=0;c<3;c++) hist[c][d[i*4+c]]++;
  const med = hist.map(h=>{ let t=0, a=0; for(let v=0;v<256;v++) t+=h[v]; for(let v=0;v<256;v++){ a+=h[v]; if(a>=t*.6) return Math.max(40,v); } return 200; }), M = Math.max(...med), k = med.map(v=>M/v);
  const g = new Uint8Array(n);
  for(let i=0;i<n;i++){ const r=d[i*4]*k[0], b=d[i*4+2]*k[2], e=d[i*4+1]*k[1], mx=Math.max(r,e,b), mn=Math.min(r,e,b); g[i] = Math.min(255, mx + 4*Math.max(0, mx-mn-M*.10)); }
  return g;
}
function omrSheet(g, w, h, want){   // want=はずの行数。ちがう形に見えたら、線の拾い方を変えてもう少しさがす
  let r, o = null; for(const k of [.90,.94,.96,.85]){ r = omrTry(g, w, h, k); if(r.ok){ if(!want || r.rows.length===want) return r; o = o||r; } }
  return o || r;
}
function omrTry(g, w, h, K){
  // 1. まわりより暗いところを黒にする(影があっても線が残る)
  const I = new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){ let r = 0; for(let x=0;x<w;x++){ r += g[y*w+x]; I[(y+1)*(w+1)+x+1] = I[y*(w+1)+x+1]+r; } }
  const box = (x0,y0,x1,y1)=>{ x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(w,x1);y1=Math.min(h,y1); return (I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0])/Math.max(1,(x1-x0)*(y1-y0)); };
  const R = Math.round(Math.max(w,h)/90), B = new Uint8Array(w*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(g[y*w+x] < box(x-R,y-R,x+R+1,y+R+1)*K) B[y*w+x] = 1;
  // 2. つながった黒のかたまりから、25行の表のわくを3つさがす
  const SM = [];   // 小さめのわく(農大二高の数学の第1問・第2問)
  const label = B=>{ SM.length = 0; const L = new Int32Array(w*h), st = new Int32Array(w*h), C = []; let id = 0;
  for(let p=0;p<w*h;p++){ if(!B[p]||L[p]) continue; id++; let n=0, sp=0; st[sp++]=p; L[p]=id;
    const e = {id, x0:w,y0:h,x1:0,y1:0, n:0, k:[1e9,-1e9,1e9,-1e9], c:[0,0,0,0]};
    while(sp){ const q = st[--sp], x = q%w, y = (q/w)|0; n++; if(x<e.x0)e.x0=x; if(x>e.x1)e.x1=x; if(y<e.y0)e.y0=y; if(y>e.y1)e.y1=y;
      const a=x+y, d=x-y; if(a<e.k[0]){e.k[0]=a;e.c[0]=q} if(a>e.k[1]){e.k[1]=a;e.c[2]=q} if(d<e.k[2]){e.k[2]=d;e.c[3]=q} if(d>e.k[3]){e.k[3]=d;e.c[1]=q}
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=w||Y>=h) continue; const z=Y*w+X; if(B[z]&&!L[z]){ L[z]=id; st[sp++]=z; } } }
    e.n = n; const W=e.x1-e.x0, H=e.y1-e.y0; if(Math.max(W,H)>Math.max(w,h)*0.2 && Math.min(W,H)>30) C.push(e); else if(Math.min(W,H)>Math.max(w,h)*.06) SM.push(e); }
    return C; };
  const C = label(B);
  const pt = q=>[q%w,(q/w)|0], D = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const T = C.map(e=>{ let c = e.c.map(pt); const a=(D(c[0],c[1])+D(c[3],c[2]))/2, b=(D(c[0],c[3])+D(c[1],c[2]))/2;
    if(a>b) c = [c[1],c[2],c[3],c[0]];            // 横向きの写真
    return {c, s:Math.min(a,b), l:Math.max(a,b)}; }).filter(t=>t.l/t.s>2.2 && t.l/t.s<4.2);
  // 1つの大きな表になっているシート。見出し1段と各行が同じ高さ
  //   n=1行のマークの数 / cols=列ごとの行数 / m=1つめのマークの位置 d=間隔 x=マークの横はば(列のはばに対して) / l=横の罫線をさがす範囲 / q=表の四すみ(右はし・いちばん下の段がどこか)
  const LAY = [{n:9, cols:[15,15,15,15], m:.2096, d:.09, x:.0215, l:.03}, {n:10, cols:[17,7,15], m:.3266, d:.0706, x:.0145, l:.31}];
  const readT = (c, L)=>{
    const NC = L.cols.length, TB = Math.max(...L.cols)+1, F = 1/TB, H = mul3(homog(c), inv3(homog([[0,0],[1,0],[1,(L.cols[NC-1]+1)/TB],[0,(L.cols[0]+1)/TB]]))), at = (u,v)=>{ const d=H[6]*u+H[7]*v+H[8]; return [(H[0]*u+H[1]*v+H[2])/d,(H[3]*u+H[4]*v+H[5])/d]; };
    const px = (x,y)=>{ x|=0;y|=0; return x<0||y<0||x>=w||y>=h ? 255 : g[y*w+x]; };
    const bin = (x,y)=>{ x=Math.round(x);y=Math.round(y); return x<0||y<0||x>=w||y>=h ? 0 : B[y*w+x]; };
    const rows = [], md = L.cols.map(n=>(n+1)>>1); let up = 0, good = 0, all = 0, worst = 1;
    for(let q=0;q<NC;q++){ const NR = L.cols[q], mid = md[q]; all += NR+1;
      const hz = v=>{ let s=0; for(let i=0;i<50;i++){ const [x,y]=at((q+L.l+(.97-L.l)*i/49)/NC,v); s+=Math.max(bin(x,y),.9*bin(x,y-1),.9*bin(x,y+1),.9*bin(x-1,y),.9*bin(x+1,y)); } return s/50; };
      // 紙のたわみ:この列ぜんたいの上下のずれ → 線ごとの細かいずれ
      let o=0, ob=-1; for(let k=-14;k<=14;k++){ let t=-Math.abs(k)*.08*NR/15; for(let r=1;r<=NR;r++) t+=hz(F*(r+k/28))**3; if(t>ob){ ob=t; o=k/28; } }
      const ln=[]; let po=o; for(let r=0;r<=NR+1;r++){ let b=-1,bo=po; for(let k=-10;k<=10;k++){ const z=po+k*.03, t=hz(F*(r+z))-Math.abs(k)*.02; if(t>b){ b=t; bo=z; } } if(b>.55){ good++; po=bo; } else bo=po; ln.push(F*(r+bo)); }
      const ring = (u0,du,r,dw)=>{ const v=(ln[r]+ln[r+1])/2, dv=ln[r+1]-ln[r]; let s=0; for(let k=0;k<L.n;k++) for(let a=0;a<12;a++){ const t=a*Math.PI/6, [x,y]=at((q+u0+du*k+L.x*Math.cos(t))/NC, v+dv*(dw+.32*Math.sin(t))); s+=bin(x,y); } return s; };
      let U0=L.m, DU=L.d, b=-1; const e1 = L.d/150, e2 = L.d/22.5; for(let p=-6;p<=6;p++) for(let m=-14;m<=14;m++){ const du=L.d+p*e1, u0=L.m+m*e2; let s=-Math.abs(p)*2-Math.abs(m); for(let r=1;r<=NR;r+=2) s+=ring(u0,du,r,0); if(s>b){ b=s; U0=u0; DU=du; } }
      let pu=0, bu8=0; const lo = [];
      const fit = (r,p0)=>{ let b=-1,B0=0,W0=0; for(let i=-7;i<=7;i++) for(let j=-3;j<=3;j++){ const m=p0+i, s=ring(U0+m*e2,DU,r,j*.05)-Math.abs(i)*1.6-Math.abs(j)*.8; if(s>b){ b=s; B0=m; W0=j*.05; } } return [B0,W0,b]; };
      const fs = []; pu = fit(mid,0)[0]; bu8 = pu; for(let r=mid;r<=NR;r++){ fs[r]=fit(r,pu); pu=fs[r][0]; } pu = bu8; for(let r=mid-1;r>0;r--){ fs[r]=fit(r,pu); pu=fs[r][0]; }
      // 半段ずれて見ていないか:半段ずらしたほうがマークの形に合うなら、読みまちがえるのでやめる
      { let a0=0, a1=0; for(let r=2;r<NR;r++){ a0+=ring(U0+fs[r][0]*e2,DU,r,fs[r][1]); a1+=Math.max(ring(U0+fs[r][0]*e2,DU,r,.5),ring(U0+fs[r][0]*e2,DU,r,-.5)); } if(a1>a0*.9) worst = 0; }
      // 〇と〇のあいだは白いはず。黒ければ、表ではないものを見ている
      let gb = 0; for(let r=1;r<=NR;r++) for(let k=0;k<L.n-1;k++){ const [x,y]=at((q+U0+fs[r][0]*e2+DU*(k+.5))/NC,(ln[r]+ln[r+1])/2); gb+=bin(x,y); } if(gb>NR*(L.n-1)/4) worst = 0;
      let bu = 0; for(let r=1;r<=NR;r++){ const [m,dw,sc]=fs[r], v=(ln[r]+ln[r+1])/2, dv=ln[r+1]-ln[r], s=[], cc=[]; bu += sc/(12*L.n)/NR;
        for(let k=0;k<L.n;k++){ const u=U0+m*e2+DU*k, V=v+dw*dv; let sum=0,n=0; for(let i=-3;i<=3;i++) for(let j=-4;j<=4;j++){ const a=i/3.6,z=j/4.6; if(a*a+z*z>1) continue; const [x,y]=at((q+u+L.x*.9*a)/NC,V+dv*.29*z); sum+=px(x,y); n++; }
          let P=0; for(const e of [-.5,.5]){ const [X,Y]=at((q+u+DU*e)/NC,V); P=Math.max(P,px(X,Y),px(X+1,Y),px(X,Y+1),px(X-1,Y)); } s.push(1-(sum/n)/Math.max(40,P)); cc.push(at((q+u)/NC,V)); }
        rows.push({s, c:cc}); }
      up += bu/NC; worst = Math.min(worst,bu); }
    return {rows, good:good/all, up, worst};
  };
  const bigs = C=>C.map(e=>{ let c=e.c.map(pt); const a=(D(c[0],c[1])+D(c[3],c[2]))/2, b=(D(c[0],c[3])+D(c[1],c[2]))/2; if(a<b) c=[c[1],c[2],c[3],c[0]]; return {c, l:Math.max(a,b), k:Math.max(a,b)/Math.max(1,Math.min(a,b)), q:Math.min(D(c[0],c[1])/D(c[3],c[2]), D(c[3],c[2])/D(c[0],c[1]), D(c[0],c[3])/D(c[1],c[2]), D(c[1],c[2])/D(c[0],c[3]))}; }).filter(t=>t.q>.5&&t.k>1.7&&t.k<2.9&&t.l>Math.max(w,h)*.35).sort((a,b)=>b.l-a.l).slice(0,3);
  let top = null; const look = C=>{ for(const t of bigs(C)) for(const L of LAY) for(const c of [t.c, [t.c[2],t.c[3],t.c[0],t.c[1]]]){ const z = readT(c,L); if(z.good>=.7 && z.worst>.5 && z.up>.58 && (!top || z.up>top.up)) top = z; } };
  look(C);
  if(!top && K>.89 && K<.95){   // 罫線が細くて切れているとき:黒を1まわり太らせて、つなげてから探す
    const B2 = new Uint8Array(w*h); for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){ const p=y*w+x; if(B[p]) for(let d=-1;d<=1;d++){ B2[p-w+d]=1; B2[p+d]=1; B2[p+w+d]=1; } } look(label(B2)); }
  if(top) return {ok:true, rows:top.rows};
  // 書きこみで表どうしがつながっているときのために、たての罫線だけからも表をさがす(左右のわく線+番号のしきり線)
  const byLines = ()=>{ for(const tr of [0,1]){
    const W = tr?h:w, H = tr?w:h, at = (x,y)=>tr?B[x*w+y]:B[y*w+x], V = new Uint8Array(W*H);
    for(let y=0;y<H;y++) for(let x=0;x<W;){ if(!at(x,y)){ x++; continue; } let e=x; while(e<W&&at(e,y)) e++; if(e-x<=Math.max(8,W/200)) for(let q=x;q<e;q++) V[y*W+q]=1; x=e; }
    // まっすぐ続いているところだけ残す(丸つけの線などを落とす)
    const hw = Math.round(H/45), V2 = new Uint8Array(W*H), any = new Uint8Array(H+1);
    for(let x=2;x<W-2;x++){ let c=0; for(let y=0;y<H;y++){ const o=y*W+x; any[y] = V[o]|V[o-1]|V[o+1]|V[o-2]|V[o+2]; }
      for(let y=0;y<H;y++){ c += any[y]; if(y>2*hw) c -= any[y-2*hw-1]; if(y>=2*hw && c>=1.7*hw) for(let z=y-2*hw;z<=y;z++) if(V[z*W+x]) V2[z*W+x]=1; } }
    V.set(V2);
    const gap = Math.max(6, Math.round(H/160)), seen = new Uint8Array(W*H), S = new Int32Array(W*H), N = [];
    for(let p=0;p<W*H;p++){ if(!V[p]||seen[p]) continue; let sp=0, a=p, b=p, n=0, ax=0; S[sp++]=p; seen[p]=1;
      while(sp){ const q=S[--sp], x=q%W, y=(q/W)|0; n++; if(q>b) b=q; if(q<a) a=q;
        for(let dy=-gap;dy<=gap;dy++) for(let dx=-1;dx<=1;dx++){ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=W||Y>=H) continue; const z=Y*W+X; if(V[z]&&!seen[z]){ seen[z]=1; S[sp++]=z; } } }
      const y0=(a/W)|0, y1=(b/W)|0; if(y1-y0>H*.3) N.push({a:[a%W,y0], b:[b%W,y1], l:y1-y0}); }
    if(N.length<6 || N.length>60) continue;
    const X = (n,y)=>n.a[0]+(n.b[0]-n.a[0])*(y-n.a[1])/(n.b[1]-n.a[1]);
    N.forEach(p=>N.forEach(q=>{ const y=(p.a[1]+p.b[1])/2, d=X(q,y)-X(p,y), l=(p.l+q.l)/2; if(d/l<.26||d/l>.42||Math.abs(p.l-q.l)>l*.06||Math.abs(p.a[1]-q.a[1])>l*.12) return;
      if(!N.some(m=>m!==p&&m!==q&&m.l>l*.9&&[.155,.845].some(u=>Math.abs((X(m,y)-X(p,y))/d-u)<.03))) return;
      let c = [p.a,q.a,q.b,p.b]; if(tr) c = c.map(z=>[z[1],z[0]]); if(tr) c = [c[0],c[3],c[2],c[1]];
      if(tr) c = [c[1],c[2],c[3],c[0]];
      if(!T.some(t=>D(t.c[0],c[0])+D(t.c[2],c[2])<l*.05 || D(t.c[2],c[0])+D(t.c[0],c[2])<l*.05)) T.push({c, s:d, l}); })); } };
  // 3. 1つの表の中の、各マークの位置と濃さ
  //   G=表の形:NR 行数 / V0 見出しの高さ / U0 1つめのマークの位置 / DU 間隔
  const SHO = {NR:25, V0:.0385, U0:.2655, DU:.0777}, NOU = {NR:25, V0:.0385, U0:.222, DU:.0818}, NOU1 = {NR:8, V0:.112, U0:.222, DU:.0818}, NOU2 = {NR:15, V0:.0625, U0:.222, DU:.0818};
  const read = (c, G=SHO)=>{ const NR = G.NR;
    const H = homog(c), at = (u,v)=>{ const d=H[6]*u+H[7]*v+1; return [(H[0]*u+H[1]*v+H[2])/d,(H[3]*u+H[4]*v+H[5])/d]; };
    const px = (x,y)=>{ x|=0;y|=0; return x<0||y<0||x>=w||y>=h ? 255 : g[y*w+x]; };
    const bin = (x,y)=>{ x=Math.round(x);y=Math.round(y); return x<0||y<0||x>=w||y>=h ? 0 : B[y*w+x]; };
    const V0=G.V0, DV=(1-V0)/NR, hz = v=>{ let s=0; for(let i=0;i<60;i++){ const [x,y]=at(.02+.96*i/59,v); s+=Math.max(bin(x,y),.9*bin(x,y-1),.9*bin(x,y+1),.7*bin(x,y-2),.7*bin(x,y+2),.7*bin(x-1,y),.7*bin(x+1,y)); } return s/60; };
    // 罫線に合わせて行の位置を直す(紙のたわみ)
    const ln = []; for(let r=0;r<=NR;r++){ const v0=V0+DV*r; let b=0,bv=v0; for(let k=-12;k<=12;k++){ const v=v0+DV*k/30, s=hz(v)-Math.abs(k)*.004; if(s>b){b=s;bv=v;} } ln.push([bv,b]); }
    const good = ln.filter(z=>z[1]>.6).length;
    let U0=G.U0, DU=G.DU;   // 1つめのマークの位置と間隔(紙の曲がりで少し変わるので、表ごとに合わせる)
    const vv = r=>(ln[r][0]+ln[r+1][0])/2, ringAt = (u,v,d)=>{ let s=0; for(let a=0;a<12;a++){ const t=a*Math.PI/6, [x,y]=at(u+.0215*Math.cos(t), v+d*.30*Math.sin(t)); s+=bin(x,y); } return s; };
    { let b=-1, B0=U0, B1=DU; for(let p=-7;p<=7;p++) for(let q=-12;q<=12;q++){ const du=G.DU+p*.0006, u0=G.U0+q*.003; let s=-Math.abs(p)*2-Math.abs(q)*2; for(let r=1;r<NR;r+=2) for(let k=0;k<10;k++) s+=ringAt(u0+du*k, vv(r), ln[r+1][0]-ln[r][0]); if(s>b){ b=s; B0=u0; B1=du; } } U0=B0; DU=B1; }
    const rows = []; let up = 0, pu = 0;   // pu=前の行の横ずれ(紙のたわみは少しずつ変わる)
    for(let r=0;r<NR;r++){ const v=(ln[r][0]+ln[r+1][0])/2, dv=(ln[r+1][0]-ln[r][0]);
      const ring = (du,dw)=>{ let s=0; for(let k=0;k<10;k++) for(let a=0;a<12;a++){ const t=a*Math.PI/6, [x,y]=at(U0+DU*k+du+.0215*Math.cos(t), v+dw+dv*.30*Math.sin(t)); s+=bin(x,y); } return s; };
      let b=-1,bu=0,bw=0; for(let i=-9;i<=9;i++) for(let j=-3;j<=3;j++){ const s=ring(i*.003,j*dv*.05)-Math.abs(i-pu)*(r?1.6:.4)-Math.abs(j)*.8; if(s>b){b=s;bu=i*.003;bw=j*dv*.05;} }
      pu = Math.round(bu/.003); up += b/120; const s=[], cc=[]; for(let k=0;k<10;k++){ const u=U0+DU*k+bu, V=v+bw; let sum=0,n=0; for(let i=-3;i<=3;i++) for(let j=-4;j<=4;j++){ const a=i/3.6,z=j/4.6; if(a*a+z*z>1) continue; const [x,y]=at(u+.0195*a,V+dv*.27*z); sum+=px(x,y); n++; }
        const [x,y]=at(u,V); let P=0; for(const q of [-.5,.5]) { const [X,Y]=at(u+DU*q,V); P=Math.max(P,px(X,Y),px(X+1,Y),px(X,Y+1),px(X-1,Y)); } s.push(1-(sum/n)/Math.max(40,P)); cc.push([x,y]); }
      rows.push({s, c:cc}); }
    return {rows, good, up:up/NR};
  };
  // 農大二高のシート:同じ高さの表が4つ(1〜100)、または3つ+左に小さい表が2つ(数学)
  const nodai = ()=>{
    let hit = null, two = 0; const seen = [];
    const both = (c,G)=>{ const f=[c[2],c[3],c[0],c[1]], a=read(c,G), b=read(f,G); return a.up>=b.up ? Object.assign(a,{c}) : Object.assign(b,{c:f}); };
    const S = T.map(t=>both(t.c,NOU)).filter(a=>a.good>=18 && a.up>.5);
    for(const a of S){ const ux=[a.c[1][0]-a.c[0][0],a.c[1][1]-a.c[0][1]], W=Math.hypot(...ux), n=[ux[0]/W,ux[1]/W];
      const rel = p=>{ const d=[p[0]-a.c[0][0],p[1]-a.c[0][1]]; return [(d[0]*n[0]+d[1]*n[1])/W, (-d[0]*n[1]+d[1]*n[0])/W]; };
      const P = S.map(b=>({b, r:rel(b.c[0]), e:rel(b.c[1])})).filter(q=>q.r[0]>-4&&q.r[0]<4.2&&Math.abs(q.r[1])<.6&&q.e[0]-q.r[0]>.7&&q.e[0]-q.r[0]<1.4).sort((p,q)=>p.r[0]-q.r[0]);
      if(!P.length || P[0].b!==a) continue;
      if(P.some((q,i)=>i && (q.r[0]-P[i-1].r[0]<.95 || q.r[0]-P[i-1].r[0]>1.35))) continue;
      const up = P.reduce((s,q)=>s+q.b.up,0)/P.length;
      if(P.length===4){ two++; if(!hit||up>hit.up) hit = {up, rows:P.flatMap(q=>q.b.rows)}; }
      else if(P.length===3){   // 左のとなりに、第1問(8行)と第2問(15行)
        const len = D(a.c[0],a.c[3])/W, L = SM.concat(C).map(e=>{ const c=e.c.map(pt); // 表の左上が先頭に来るように回す
            let k=0,m=1e9; c.forEach((p,i)=>{ const r=rel(p); if(r[0]+r[1]<m){ m=r[0]+r[1]; k=i; } }); const q=[0,1,2,3].map(i=>c[(k+i)%4]), R=q.map(rel); return {c:q, x:R[0][0], y:R[0][1], w:R[1][0]-R[0][0], h:R[3][1]-R[0][1]}; }).filter(z=>z.x>-1.4&&z.x<-.9&&z.w>.8&&z.w<1.25);
        const A = L.filter(z=>Math.abs(z.h/len-.34)<.05 && Math.abs(z.y)<.3)[0], Z = L.filter(z=>Math.abs(z.h/len-.625)<.07 && Math.abs(z.y/len-.38)<.1)[0];
        if(A&&Z){ const r1=read(A.c,NOU1), r2=read(Z.c,NOU2); if(r1.good>=6&&r2.good>=11&&r1.up>.5&&r2.up>.5){ two++; if(!hit||up>hit.up) hit = {up, rows:[...r1.rows, ...r2.rows, ...P.flatMap(q=>q.b.rows)]}; } } } }
    return hit && {ok:true, rows:hit.rows, up:hit.up, two:two>1}; };
  const nd = nodai(); let best = null;
  for(const pass of [0,1]){ if(pass){ if(K<.89||K>.95) break; byLines(); }
  T.sort((a,b)=>b.l-a.l);
  for(let i=0;i<T.length;i++){ const G = T.filter(t=>t.l>T[i].l*.8 && t.l<=T[i].l && t.s>T[i].s*.75 && t.s<T[i].s*1.35); if(G.length<3) continue;
    const S = G.map(t=>{ const f=[t.c[2],t.c[3],t.c[0],t.c[1]], a=read(t.c), b=read(f); return a.up>=b.up ? Object.assign(a,{c:t.c,d:a.up-b.up}) : Object.assign(b,{c:f,d:b.up-a.up}); }).filter(a=>a.good>=18 && a.up>.45);
    // となり合う3つ(同じ高さにならぶ)
    for(const a of S){ const ux=[(a.c[1][0]-a.c[0][0]),(a.c[1][1]-a.c[0][1])], W=Math.hypot(...ux), n=[ux[0]/W,ux[1]/W];
      const P = S.map(b=>{ const d=[b.c[0][0]-a.c[0][0],b.c[0][1]-a.c[0][1]]; return {b, x:(d[0]*n[0]+d[1]*n[1])/W, y:Math.abs(-d[0]*n[1]+d[1]*n[0])/W}; }).filter(q=>q.x>=-.01&&q.x<2.6&&q.y<.6).sort((p,q)=>p.x-q.x);
      if(P.length===3 && P[1].x>.95 && P[2].x>1.95){ best = P.map(q=>q.b); break; } }
    if(best) break; }
  if(best) break; }
  if(nd) return nd;   // 表の数とならび方で決まるので、3列のシートより先
  if(!best) return {ok:false, n:T.length};
  return {ok:true, rows: best.flatMap(b=>b.rows)};
}
/* (0,0)(1,0)(1,1)(0,1) → c の射影変換 */
function homog(c){
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = c, sx=x0-x1+x2-x3, sy=y0-y1+y2-y3, dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2, d=dx1*dy2-dx2*dy1;
  const g=(sx*dy2-dx2*sy)/d, k=(dx1*sy-sx*dy1)/d; return [x1-x0+g*x1, x3-x0+k*x3, x0, y1-y0+g*y1, y3-y0+k*y3, y0, g, k];
}
function mul3(a,b){ const o=[]; for(let i=0;i<3;i++) for(let j=0;j<3;j++) o.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+(a.length>8?a[i*3+2]:i<2?a[i*3+2]:1)*(b.length>8?b[6+j]:j<2?b[6+j]:1)); return o; }
function inv3(m){ const [a,b,c,d,e,f,g,h]=m, i=1; return [e*i-f*h, c*h-b*i, b*f-c*e, f*g-d*i, a*i-c*g, c*d-a*f, d*h-e*g, b*g-a*h, a*e-b*d]; }
/* 濃さ → 塗った番号。白いマークにも数字が印刷されているので、番号ごと・行ごとの「ふつうの濃さ」を引いて比べる
   sure=false は、薄い・消しあと・2つ塗りなど、目で確かめてほしい行 */
function omrPick(rows){
  const med = a=>{ const b=[...a].sort((x,y)=>x-y); return b[b.length>>1]; }, rm = rows.map(r=>med(r.s));
  const N = rows[0].s.length, cm = [...Array(N)].map((_,k)=>med(rows.map((r,i)=>r.s[k]-rm[i])));
  const Z = rows.map((r,i)=>r.s.map((v,k)=>v-rm[i]-cm[k]));
  const mx = Z.map(z=>Math.max(...z)).filter(v=>v>.09), top = mx.length ? med(mx) : .3, th = Math.max(.08, top*.5), lo = Math.max(.065, top*.3);
  return Z.map(z=>{ const m = [...'1234567890'.slice(0,N)].filter((_,k)=>z[k]>=th), w = z.filter(v=>v>=lo&&v<th).length; if(!m.length && w===1) m.push('1234567890'[z.findIndex(v=>v>=lo)]);   // 薄いけれど1つだけ:入れておいて、確かめてもらう
    return {m, sure: m.length<=1 && !w, z}; });
}
if(typeof module!=='undefined') module.exports = {omrSheet, omrPick, omrGray};
