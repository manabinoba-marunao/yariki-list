/* マークシートをスマホの中だけで読む(AIも通信も使わない)
   対応:解答番号1〜75が25行×3列、1行に①〜⑨⓪ がならぶシート(高崎商科大附属など)
   omrSheet(gray, w, h) → {ok, rows:[{s:[10個の濃さ], c:[[x,y]…]}…75行]} 座標は渡した画像のもの */
function omrSheet(g, w, h){
  let r; for(const k of [.90,.94,.96,.85]){ r = omrTry(g, w, h, k); if(r.ok) break; }
  return r;
}
function omrTry(g, w, h, K){
  // 1. まわりより暗いところを黒にする(影があっても線が残る)
  const I = new Float64Array((w+1)*(h+1));
  for(let y=0;y<h;y++){ let r = 0; for(let x=0;x<w;x++){ r += g[y*w+x]; I[(y+1)*(w+1)+x+1] = I[y*(w+1)+x+1]+r; } }
  const box = (x0,y0,x1,y1)=>{ x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(w,x1);y1=Math.min(h,y1); return (I[y1*(w+1)+x1]-I[y0*(w+1)+x1]-I[y1*(w+1)+x0]+I[y0*(w+1)+x0])/Math.max(1,(x1-x0)*(y1-y0)); };
  const R = Math.round(Math.max(w,h)/90), B = new Uint8Array(w*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(g[y*w+x] < box(x-R,y-R,x+R+1,y+R+1)*K) B[y*w+x] = 1;
  // 2. つながった黒のかたまりから、25行の表のわくを3つさがす
  const L = new Int32Array(w*h), st = new Int32Array(w*h), C = []; let id = 0;
  for(let p=0;p<w*h;p++){ if(!B[p]||L[p]) continue; id++; let n=0, sp=0; st[sp++]=p; L[p]=id;
    const e = {id, x0:w,y0:h,x1:0,y1:0, n:0, k:[1e9,-1e9,1e9,-1e9], c:[0,0,0,0]};
    while(sp){ const q = st[--sp], x = q%w, y = (q/w)|0; n++; if(x<e.x0)e.x0=x; if(x>e.x1)e.x1=x; if(y<e.y0)e.y0=y; if(y>e.y1)e.y1=y;
      const a=x+y, d=x-y; if(a<e.k[0]){e.k[0]=a;e.c[0]=q} if(a>e.k[1]){e.k[1]=a;e.c[2]=q} if(d<e.k[2]){e.k[2]=d;e.c[3]=q} if(d>e.k[3]){e.k[3]=d;e.c[1]=q}
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X=x+dx,Y=y+dy; if(X<0||Y<0||X>=w||Y>=h) continue; const z=Y*w+X; if(B[z]&&!L[z]){ L[z]=id; st[sp++]=z; } } }
    e.n = n; const W=e.x1-e.x0, H=e.y1-e.y0; if(Math.max(W,H)>Math.max(w,h)*0.2 && Math.min(W,H)>30) C.push(e); }
  const pt = q=>[q%w,(q/w)|0], D = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const T = C.map(e=>{ let c = e.c.map(pt); const a=(D(c[0],c[1])+D(c[3],c[2]))/2, b=(D(c[0],c[3])+D(c[1],c[2]))/2;
    if(a>b) c = [c[1],c[2],c[3],c[0]];            // 横向きの写真
    return {c, s:Math.min(a,b), l:Math.max(a,b)}; }).filter(t=>t.l/t.s>2.2 && t.l/t.s<4.2);
  // 3. 1つの表の中の、各マークの位置と濃さ
  const read = c=>{
    const H = homog(c), at = (u,v)=>{ const d=H[6]*u+H[7]*v+1; return [(H[0]*u+H[1]*v+H[2])/d,(H[3]*u+H[4]*v+H[5])/d]; };
    const px = (x,y)=>{ x|=0;y|=0; return x<0||y<0||x>=w||y>=h ? 255 : g[y*w+x]; };
    const bin = (x,y)=>{ x=Math.round(x);y=Math.round(y); return x<0||y<0||x>=w||y>=h ? 0 : B[y*w+x]; };
    const V0=.0385, DV=(1-V0)/25, hz = v=>{ let s=0; for(let i=0;i<60;i++){ const [x,y]=at(.02+.96*i/59,v); s+=Math.max(bin(x,y),.9*bin(x,y-1),.9*bin(x,y+1),.7*bin(x,y-2),.7*bin(x,y+2),.7*bin(x-1,y),.7*bin(x+1,y)); } return s/60; };
    // 罫線に合わせて行の位置を直す(紙のたわみ)
    const ln = []; for(let r=0;r<=25;r++){ const v0=V0+DV*r; let b=0,bv=v0; for(let k=-12;k<=12;k++){ const v=v0+DV*k/30, s=hz(v)-Math.abs(k)*.004; if(s>b){b=s;bv=v;} } ln.push([bv,b]); }
    const good = ln.filter(z=>z[1]>.6).length;
    const rows = []; let up = 0, pu = 0;   // pu=前の行の横ずれ(紙のたわみは少しずつ変わる)
    for(let r=0;r<25;r++){ const v=(ln[r][0]+ln[r+1][0])/2, dv=(ln[r+1][0]-ln[r][0]);
      const ring = (du,dw)=>{ let s=0; for(let k=0;k<10;k++) for(let a=0;a<12;a++){ const t=a*Math.PI/6, [x,y]=at(.2655+.0777*k+du+.0215*Math.cos(t), v+dw+dv*.30*Math.sin(t)); s+=bin(x,y); } return s; };
      let b=-1,bu=0,bw=0; for(let i=-14;i<=14;i++) for(let j=-3;j<=3;j++){ const s=ring(i*.003,j*dv*.05)-Math.abs(i-pu)*(r?1.6:.4)-Math.abs(j)*.8; if(s>b){b=s;bu=i*.003;bw=j*dv*.05;} }
      pu = Math.round(bu/.003); up += b/120; const s=[], cc=[]; for(let k=0;k<10;k++){ const u=.2655+.0777*k+bu, V=v+bw; let sum=0,n=0; for(let i=-3;i<=3;i++) for(let j=-4;j<=4;j++){ const a=i/3.6,z=j/4.6; if(a*a+z*z>1) continue; const [x,y]=at(u+.0195*a,V+dv*.27*z); sum+=px(x,y); n++; }
        const [x,y]=at(u,V); let P=0; for(const q of [-.5,.5]) { const [X,Y]=at(u+.0777*q,V); P=Math.max(P,px(X,Y),px(X+1,Y),px(X,Y+1),px(X-1,Y)); } s.push(1-(sum/n)/Math.max(40,P)); cc.push([x,y]); }
      rows.push({s, c:cc}); }
    return {rows, good, up:up/25};
  };
  let best = null; T.sort((a,b)=>b.l-a.l);
  for(let i=0;i<T.length;i++){ const G = T.filter(t=>t.l>T[i].l*.8 && t.l<=T[i].l && t.s>T[i].s*.75 && t.s<T[i].s*1.35); if(G.length<3) continue;
    const S = G.map(t=>{ const f=[t.c[2],t.c[3],t.c[0],t.c[1]], a=read(t.c), b=read(f); return a.up>=b.up ? Object.assign(a,{c:t.c,d:a.up-b.up}) : Object.assign(b,{c:f,d:b.up-a.up}); }).filter(a=>a.good>=18 && a.up>.45);
    // となり合う3つ(同じ高さにならぶ)
    for(const a of S){ const ux=[(a.c[1][0]-a.c[0][0]),(a.c[1][1]-a.c[0][1])], W=Math.hypot(...ux), n=[ux[0]/W,ux[1]/W];
      const P = S.map(b=>{ const d=[b.c[0][0]-a.c[0][0],b.c[0][1]-a.c[0][1]]; return {b, x:(d[0]*n[0]+d[1]*n[1])/W, y:Math.abs(-d[0]*n[1]+d[1]*n[0])/W}; }).filter(q=>q.x>=-.01&&q.x<2.6&&q.y<.6).sort((p,q)=>p.x-q.x);
      if(P.length===3 && P[1].x>.95 && P[2].x>1.95){ best = P.map(q=>q.b); break; } }
    if(best) break; }
  if(!best) return {ok:false, n:T.length};
  return {ok:true, rows: best.flatMap(b=>b.rows)};
}
/* (0,0)(1,0)(1,1)(0,1) → c の射影変換 */
function homog(c){
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = c, sx=x0-x1+x2-x3, sy=y0-y1+y2-y3, dx1=x1-x2,dx2=x3-x2,dy1=y1-y2,dy2=y3-y2, d=dx1*dy2-dx2*dy1;
  const g=(sx*dy2-dx2*sy)/d, k=(dx1*sy-sx*dy1)/d; return [x1-x0+g*x1, x3-x0+k*x3, x0, y1-y0+g*y1, y3-y0+k*y3, y0, g, k];
}
/* 濃さ → 塗った番号。白いマークにも数字が印刷されているので、番号ごと・行ごとの「ふつうの濃さ」を引いて比べる
   sure=false は、薄い・消しあと・2つ塗りなど、目で確かめてほしい行 */
function omrPick(rows){
  const med = a=>{ const b=[...a].sort((x,y)=>x-y); return b[b.length>>1]; }, rm = rows.map(r=>med(r.s));
  const cm = [...Array(10)].map((_,k)=>med(rows.map((r,i)=>r.s[k]-rm[i])));
  const Z = rows.map((r,i)=>r.s.map((v,k)=>v-rm[i]-cm[k]));
  const mx = Z.map(z=>Math.max(...z)).filter(v=>v>.09), top = mx.length ? med(mx) : .3, th = Math.max(.08, top*.5), lo = Math.max(.065, top*.3);
  return Z.map(z=>{ const m = [...'1234567890'].filter((_,k)=>z[k]>=th), w = z.filter(v=>v>=lo&&v<th).length; return {m, sure: m.length<=1 && !w, z}; });
}
if(typeof module!=='undefined') module.exports = {omrSheet, omrPick};
