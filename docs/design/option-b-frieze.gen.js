const fs=require('fs');
const C={ink:'#15303D',ink2:'#38515C',plaster:'#DAE2DC',plasterHi:'#EAEFE8',plasterLo:'#C3CFCA',sea:'#1C5474',seaD:'#133E57',seaL:'#3D86A3',sky:'#8FBFC9',ochre:'#E2A63B',ochreD:'#B97A1E',sin:'#9A4229',skin:'#B76A42',skinD:'#8E4B2E',leaf:'#3F7466',leafL:'#7FA893',hair:'#10242E'};
let S=7; const R=()=>{S=(S*16807)%2147483647;return S/2147483647}; const seed=n=>{S=n*7919+13}; const rr=(a,b)=>a+(b-a)*R();
const f=n=>+n.toFixed(1);
// smooth closed/open curve through points
function smooth(p,close=true,t=.17){const n=p.length;let d=`M${f(p[0][0])},${f(p[0][1])}`;const g=i=>close?p[(i+n)%n]:p[Math.max(0,Math.min(n-1,i))];
 for(let i=0;i<(close?n:n-1);i++){const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2);d+=`C${f(b[0]+(c[0]-a[0])*t)},${f(b[1]+(c[1]-a[1])*t)} ${f(c[0]-(e[0]-b[0])*t)},${f(c[1]-(e[1]-b[1])*t)} ${f(c[0])},${f(c[1])}`}
 return d+(close?'Z':'')}
function dab(x,y,w,h,j,sd,step=18){seed(sd);const p=[];const nx=Math.max(3,Math.round(w/step)),ny=Math.max(1,Math.round(h/step));const c=Math.min(h*.28,10);
 for(let i=0;i<=nx;i++)p.push([x+c+(w-2*c)*i/nx,y+rr(0,j)]);for(let i=0;i<=ny;i++)p.push([x+w-rr(0,j),y+c+(h-2*c)*i/ny]);
 for(let i=nx;i>=0;i--)p.push([x+c+(w-2*c)*i/nx,y+h-rr(0,j)]);for(let i=ny;i>=0;i--)p.push([x+rr(0,j),y+c+(h-2*c)*i/ny]);return smooth(p)}
const svg=(w,h,inner,st='',lab)=>`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${lab?`role="img" aria-label="${lab}"`:'aria-hidden="true"'} style="${st}">${inner}</svg>`;
const P=(d,fill,o='')=>`<path d="${d}" fill="${fill}" ${o}/>`; const L=(d,s,w,o='')=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${o}/>`;
// long flat brush streaks, in one path
function streaks(x,y,w,h,n,sd,lmin=40,lmax=160){seed(sd);let d='';for(let i=0;i<n;i++){const a=x+rr(-20,w),b=y+rr(2,h-2),l=rr(lmin,lmax),k=rr(-2,2);const x2=Math.min(x+w,a+l),x1=Math.max(x,a);if(x2-x1<8)continue;d+=`M${f(x1)},${f(b)}q${f((x2-x1)/2)},${f(k)} ${f(x2-x1)},${f(k/2)}`}return d}
function specks(x,y,w,h,n,sd,a=.4,b=1.3){seed(sd);let d='';for(let i=0;i<n;i++){const r=rr(a,b);const X=x+rr(r,w-r),Y=y+rr(r,h-r);d+=`M${f(X)},${f(Y)}l${f(r*1.6)},${f(-r)} ${f(r)},${f(r*1.5)} ${f(-r*1.5)},${f(r)}Z`}return d}
function wall(sd){ // lime plaster with trowel sweeps, clouding, pits
 seed(sd);let clouds='';for(let i=0;i<9;i++){const x=rr(-40,330),y=rr(-20,800),w=rr(120,260),h=rr(50,130);clouds+=P(dab(x,y,w,h,22,sd*10+i,46),i%2?C.plasterHi:C.plasterLo,`opacity="${i%2?.55:.32}"`)}
 seed(sd+50);let sw='';for(let i=0;i<34;i++){const x=rr(-60,340),y=rr(0,844),r=rr(50,150);sw+=`M${f(x)},${f(y)}q${f(r*.6)},${f(-rr(6,30))} ${f(r*1.4)},${f(rr(-6,14))}`}
 return P('M0,0H390V844H0Z',C.plaster)+clouds+L(sw,C.plasterHi,3,'opacity=".5"')+L(sw,'#A9BAB6',.7,'opacity=".35" transform="translate(0,2.6)"')+P(specks(0,0,390,844,300,sd+2),'#8FA3A0','opacity=".5"')}
function sea(y,h,sd){ // painted dado
 const top=[];seed(sd);for(let i=-1;i<=14;i++)top.push([i*30,y+rr(-3,3)]);
 const d=smooth(top,false)+`L400,${y+h}L-30,${y+h}Z`;
 let w='';for(let r=0;r<Math.floor(h/26);r++){const yy=y+24+r*26;w+=`M-10,${yy}`;for(let i=0;i<9;i++)w+=`q12,${-9} 25,0t25,0`}
 return P(d,C.sea)+L(streaks(0,y+5,390,h-6,46,sd+1),C.seaD,9,'opacity=".28"')+L(streaks(0,y+5,390,h-6,30,sd+2),C.seaL,5,'opacity=".2"')+L(w,C.sky,1.3,'opacity=".13"')+P(specks(0,y+8,390,h-8,60,sd+3,.4,1.1),C.sky,'opacity=".3"')}
// ---- figures
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
function cap(a,r1,b,r2){const v=sub(b,a),l=Math.hypot(...v)||.01,an=Math.atan2(v[1],v[0]),k=Math.acos(Math.max(-1,Math.min(1,(r1-r2)/l)));const pt=(c,r,t)=>`${f(c[0]+r*Math.cos(t))},${f(c[1]+r*Math.sin(t))}`;
 return `M${pt(a,r1,an+k)}A${r1},${r1} 0 ${1} 1 ${pt(a,r1,an-k)}L${pt(b,r2,an-k)}A${r2},${r2} 0 0 1 ${pt(b,r2,an+k)}Z`}
function ik(a,b,l1,l2,s){let v=sub(b,a),d=Math.hypot(...v);const m=Math.min(d,l1+l2-.05);const an=Math.atan2(v[1],v[0]);const k=Math.acos(Math.max(-1,Math.min(1,(l1*l1+m*m-l2*l2)/(2*l1*m))));return [a[0]+l1*Math.cos(an+s*k),a[1]+l1*Math.sin(an+s*k)]}
function leg(h,a,toe,s){const k=ik(h,a,22,21,s);return {up:cap(h,5.6,k,3.9),lo:cap(k,4.1,a,2.3),ft:cap(a,2.5,toe,1.5),h,k}}
function arm(sh,hd,s){const e=ik(sh,hd,14.5,14,s);return [cap(sh,3.7,e,2.8),cap(e,2.9,hd,2.1)]}
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function figure(p,mode,col={}){const {hip,sh,head,ha=0}=p;const nl=leg(hip,p.nf[0],p.nf[1],p.nf[2]??-1),fl=leg([hip[0]+1,hip[1]],p.ff[0],p.ff[1],p.ff[2]??-1);const na=arm(sh,p.nh[0],p.nh[1]??1),fa=arm([sh[0]+1.5,sh[1]],p.fh[0],p.fh[1]??1);
 const neck=cap(sh,3.2,head,2.8);const chest=mix(sh,hip,.22);const torso=cap(chest,7.6,hip,5.9)+cap(sh,5.2,chest,7.6);
 const short=l=>cap(l.h,6.5,mix(l.h,l.k,.6),5.6);
 const H=(d,fill,o='')=>`<g transform="translate(${f(head[0])},${f(head[1])}) rotate(${ha})">${d}</g>`;
 const face='M-5.6,-2C-5.6,-7 -1,-8.4 2.4,-7.2C5,-6.2 5.4,-3.6 5.5,-2L7.6,1.4L5.9,2.2C6.1,4 5.7,6.2 3.6,6.8C.8,7.6 -3,6.6 -4.6,3Z';
 const hair='M5.4,-3.6C3.2,-4.2 1.4,-3.4 .6,-1.2C.2,.4 -.4,2 -1.8,3C-3,5.4 -6.2,5 -7,2.4C-8.4,-2.4 -6.6,-8.6 -1,-9.4C3,-10 6,-7.6 5.4,-3.6Z';
 const bun='M-6.2,-5.4C-7,-9.4 -11.6,-9.8 -12.4,-6.6C-13,-3.6 -9.6,-1.2 -6.6,-2.6Z';
 const skinN=[neck,...na],skinF=[...fa,fl.up,fl.lo,fl.ft];
 if(mode==='line'){const all=[...skinF,nl.up,nl.lo,nl.ft,torso,neck,short(nl),short(fl)].join('');const top=na.join('');const s=C.sin,w=1.25;
  const o=`stroke="${s}" stroke-width="${w*2}" stroke-linejoin="round"`;
  return P(skinF.join(''),s,o)+P(skinF.join(''),C.plasterHi)+P([nl.up,nl.lo,nl.ft,torso,neck,short(nl)].join(''),s,o)+H(P(face+(p.bun?bun:''),s,o))+P([nl.up,nl.lo,nl.ft,torso,neck,short(nl)].join(''),C.plasterHi)+L(hem(nl),s,1)+L(belt(hip,sh),s,1)+P(top,s,o)+P(top,C.plasterHi)+`<circle cx="${sh[0]}" cy="${sh[1]}" r="4.9" fill="${C.plasterHi}"/>`+H(P(face,C.plasterHi)+(p.bun?P(bun,C.plasterHi):'')+L(hair,s,1)+eye(s))}
 const halo=[...skinF,...skinN,nl.up,nl.lo,nl.ft,torso,short(nl),short(fl)].join('');const ho=`stroke="${C.plasterHi}" stroke-width="2.6" stroke-linejoin="round"`;
 return P(halo,C.plasterHi,ho)+H(P(face+hair+(p.bun?bun:''),C.plasterHi,ho))+P(skinF.join(''),C.skinD)+P(short(fl),C.ochreD)+P([nl.up,nl.lo,nl.ft,neck].join(''),C.skin)+P(torso,C.plasterHi)+L(belt(hip,sh,.45)+belt(hip,sh,.62),C.sea,1.5)+P(short(nl),C.ochre)+L(hem(nl),C.sin,1.6)+L(belt(hip,sh,.05),C.sin,1.8)
  +P(na.join(''),C.plasterHi,'stroke="'+C.plasterHi+'" stroke-width="1.6"')+P(na.join(''),C.skin)+H(P(face,C.skin)+(p.bun?P(bun,C.hair):'')+P(hair,C.hair)+L('M-5,-6.4C-2,-7.6 1,-7 3,-5.6',C.seaL,.8)+eye(C.hair))}
const eye=c=>L('M2,-.6Q3.4,-1.9 5,-.7',c,.9)+`<circle cx="3.7" cy="-.5" r=".7" fill="${c}"/>`+L('M4.4,4.1Q5,4.4 5.7,4',c,.7);
function hem(l){const c=mix(l.h,l.k,.72),v=sub(l.k,l.h),n=Math.hypot(...v),q=[-v[1]/n*5.2,v[0]/n*5.2];return `M${f(c[0]+q[0])},${f(c[1]+q[1])}L${f(c[0]-q[0])},${f(c[1]-q[1])}`}
function belt(h,s,t=.05){const c=mix(h,s,t+.12),v=sub(s,h),n=Math.hypot(...v),w=5.7+t*2,q=[-v[1]/n*w,v[0]/n*w];return `M${f(c[0]+q[0])},${f(c[1]+q[1])}L${f(c[0]-q[0])},${f(c[1]-q[1])}`}
const pose={
 squat:{hip:[-13,70],sh:[-2,44],head:[2,30],nf:[[-1,96],[9,98]],ff:[[3,95],[13,97]],nh:[[25,46],1],fh:[[27,43],1],bun:1},
 band:{hip:[0,54],sh:[0,26],head:[2,11],ha:-8,nf:[[-5,96],[4,98]],ff:[[6,95],[15,97]],nh:[[-9,0],1],fh:[[14,0],-1],extra:'M-9,0Q3,-6 14,0'},
 push:{hip:[-4,76],sh:[23,68],head:[37,62],ha:14,nf:[[-46,90],[-43,98]],ff:[[-42,90],[-38,98]],nh:[[25,96.5],1],fh:[[31,96],-1],bun:0},
 sit:{hip:[-8,92],sh:[-13,64],head:[-10,49],ha:-6,nf:[[13,96],[22,98]],ff:[[18,95],[26,97]],nh:[[10,76],-1],fh:[[12,77],-1],bun:1},
 lunge:{hip:[-2,64],sh:[-1,36],head:[1,21],nf:[[17,95],[26,97]],ff:[[-27,93],[-22,98],-1],nh:[[1,60],1],fh:[[5,60],1]},
 walk:{hip:[0,54],sh:[1,26],head:[3,11],nf:[[13,94],[22,95]],ff:[[-15,92],[-9,98]],nh:[[-9,50],1],fh:[[15,46],1],bun:1},
 lean:{hip:[-3,92],sh:[-13,66],head:[-13,50],ha:-12,nf:[[24,96],[29,90]],ff:[[18,96],[27,97]],nh:[[-22,92],1],fh:[[-19,92],1]}};
// plants and birds
function lily(x,y,h,m,lean=6){const st=`M${x},${y}Q${x},${y-h*.5} ${x+lean},${y-h}M${x},${y}Q${x-3},${y-h*.35} ${x-lean*.9},${y-h*.66}`;const fl=(a,b,s)=>`M${f(a)},${f(b)}c${-2*s},${-3*s} ${-7*s},${-4*s} ${-7*s},${-9*s}c${2*s},${2*s} ${4*s},${2*s} ${5*s},${3*s}c0,${-3*s} ${1*s},${-6*s} ${2*s},${-7*s}c${1*s},${1*s} ${2*s},${4*s} ${2*s},${7*s}c${1*s},${-1*s} ${3*s},${-1*s} ${5*s},${-3*s}c0,${5*s} ${-5*s},${6*s} ${-7*s},${9*s}Z`;
 const d=fl(x+lean,y-h,.95)+fl(x-lean*.9,y-h*.66,.7);const lf=`M${x},${y}q-9,-5 -11,-17q9,4 11,17q2,-13 12,-18q0,12 -12,18Z`;
 return m==='line'?L(st+d+lf,C.sin,1.1):L(st,C.leafL,1.6)+P(lf,C.leafL)+P(d,C.ochre)}
function swallow(x,y,s,m,rot=0){const d='M12,-1C9,-4 5,-4 2,-3C-1,-9 -8,-14 -17,-15C-11,-11 -8,-6 -6,-1C-11,1 -17,2 -25,1C-19,4 -15,5 -11,5C-15,8 -19,11 -21,15C-14,12 -8,8 -3,5C-3,9 -5,14 -8,18C1,15 6,9 7,3C9,2 11,1 12,-1Z';const b='M7,3C3,5 -1,5 -6,3C-2,3 3,2 8,-1Z';
 return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`+(m==='line'?L(d,C.sin,1.1/s):P(d,C.hair)+P(b,C.plasterHi)+P('M7,-3l3,1.6l-3,1.4Z',C.ochre))+'</g>'}
function rocks(x0,x1,y,h,m,sd,amp){let o='';const lay=[[C.skinD,C.sin,1],[C.ochre,C.ochreD,.62],[C.leafL,C.leaf,.3]];
 lay.forEach(([a,b,k],i)=>{seed(sd+i*3);const p=[];for(let x=x0-20;x<=x1+30;x+=22+i*5)p.push([x,y-amp*k*rr(.25,1)+h*(1-k)*.55]);const c=smooth(p,false,.2);
  o+=m==='line'?P(c+`L${x1+30},${y+h}L${x0-20},${y+h}Z`,C.plaster)+L(c,C.sin,1.1):P(c+`L${x1+30},${y+h}L${x0-20},${y+h}Z`,a)+L(c,C.plasterHi,1.4)+`<g transform="translate(0,4)">${L(c,b,1.6)}</g>`});return o}
// frieze: paint covers x<edge; the rest stays under-drawing
function frieze(id,W,Hh,items,edge,o){const bt=o.band,gy=Hh-bt-o.rock;
 const scene=m=>{let s='';if(m==='paint'){s+=P(`M-5,0H${W+5}V${Hh}H-5Z`,C.sea)+L(streaks(0,bt+4,W,Hh-2*bt-8,o.st,o.sd,30,120),C.seaL,8,'opacity=".32"')+L(streaks(0,bt+4,W,Hh-2*bt-8,o.st,o.sd+5,30,120),C.seaD,7,'opacity=".3"')}
  s+=(o.decoBack||(()=>''))(m,gy);
  s+=rocks(0,W,gy+4,o.rock+4,m,o.sd+9,o.rock*.8);
  items.forEach(i=>{const g=pose[i.p];const ex=g.extra?L(g.extra,m==='line'?C.sin:C.ochre,1.8):'';s+=`<g transform="translate(${i.x},${gy-100*i.s+o.sink}) scale(${i.flip?-i.s:i.s},${i.s})">${figure(g,m)}${ex}</g>`});
  // border bands
  const wv=(y,fl)=>{let d='';for(let x=-6;x<W+10;x+=bt*1.5)d+=curl(x,y,bt*1.5,bt-5,fl);return d};
  if(m==='paint'){s+=P(`M-5,0H${W+5}V${bt}H-5Z`,C.plasterHi)+P(wv(2.5),C.sea)+L(`M0,${bt}H${W}`,C.ochre,3)+P(`M-5,${Hh-bt+2}H${W+5}V${Hh}H-5Z`,C.ochre)+L(`M0,${Hh-bt+2}H${W}`,C.plasterHi,2)+L(`M0,${Hh-bt/2+1}H${W}`,C.sin,2)}
  else s+=L(wv(2.5),C.sin,.9)+L(`M0,${bt}H${W}M0,${Hh-bt+2}H${W}M0,${Hh-bt/2+1}H${W}`,C.sin,1);
  return s};
 // brush edge
 seed(o.sd+77);let d=`M-5,-1H${edge}`;let y=-1;while(y<Hh){const h=rr(5,11),e=edge+rr(-15,17);const y2=Math.min(Hh+1,y+h);d+=`C${f(e+5)},${f(y+.5)} ${f(e+5)},${f(y2-.5)} ${f(edge+rr(-9,3))},${f(y2)}`;y=y2}d+=`H-5Z`;
 let dry='';for(let i=0;i<8;i++){const yy=rr(bt+5,Hh*.42),x=edge+rr(6,14);dry+=`M${f(x)},${f(yy)}h${f(rr(5,22))}`}
 let fade='';(o.fade||[]).forEach(([x,w],i)=>{{seed(o.sd+31);const ls=[],rs=[];for(let y=0;y<Hh;){const h=rr(6,13);rs.push([x+w-rr(0,9),y,Math.min(Hh,y+h)]);y+=h}for(let y=0;y<Hh;){const h=rr(6,13);ls.push([x+rr(0,9),y,Math.min(Hh,y+h)]);y+=h}
  let e='M'+f(x+6)+',0H'+f(x+w-6);rs.forEach(([a,p,q])=>e+='L'+f(a)+','+f(p+1)+'L'+f(a-2)+','+f(q));e+='L'+f(x+6)+','+Hh;ls.reverse().forEach(([a,p,q])=>e+='L'+f(a)+','+f(q-1)+'L'+f(a+2)+','+f(p));fade+=P(e+'Z',C.plaster,'opacity=".62"');
  let fl='';for(let k=0;k<o.flakes;k++){const side=k%2,b=rr(4,Hh-14),z=rr(4,10),a=side?x+w-rr(3,13):x+rr(-3,7);fl+=dab(a,b,z*1.2,z,2.4,o.sd+k*7+200,5)}fade+=P(fl,C.plaster)}});
 return P(`M0,0H${W}V${Hh}H0Z`,C.plasterHi,'opacity=".75"')+scene('line')+L(dry,C.sea,1.6,'opacity=".7"')+`<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${scene('paint')}${fade}</g>`}
function curl(x,y,w,h){const q=(a,b)=>`${f(x+a*w)},${f(y+b*h)}`;return `M${q(0,1)}C${q(.22,1)} ${q(.28,0)} ${q(.62,0)}C${q(.92,0)} ${q(.98,.62)} ${q(.72,.66)}C${q(.6,.66)} ${q(.57,.42)} ${q(.7,.38)}C${q(.52,.3)} ${q(.42,.8)} ${q(.66,.94)}C${q(.78,1)} ${q(.9,1)} ${q(1,1)}Z`}
// meters: painted wave / leaf chain up to the eaten share
function meter(id,w,h,pct,kind){let d='';const n=kind==='wave'?15:17,u=w/n;for(let i=0;i<n;i++){const x=i*u;d+=kind==='wave'?curl(x,2,u,h-5):`M${f(x+1)},${h/2}C${f(x+u*.25)},0 ${f(x+u*.7)},1 ${f(x+u-1)},${h/2}C${f(x+u*.7)},${h-1} ${f(x+u*.25)},${h} ${f(x+1)},${h/2}Z`}
 const col=kind==='wave'?C.sea:C.leaf;const e=w*pct;const base=kind==='wave'?`M0,${h-2}H${w}`:`M0,${h/2}H${w}`;
 return svg(w,h,L(d+base,C.sin,1)+`<clipPath id="${id}"><path d="M0,0H${f(e-2)}l3,${h*.3}l-3,${h*.3}l4,${h*.4}H0Z"/></clipPath><g clip-path="url(#${id})">${P(`M0,0H${w}V${h}H0Z`,C.plaster)}${P(d,col)}${L(base,kind==='wave'?C.ochre:C.leafL,kind==='wave'?3:1.6)}</g>`,'display:block')}
// day marks
function mark(k,sd,w=30){const h=10,d=dab(1,1,w-2,h-2,2,sd,7);
 if(k==='done')return svg(w,h,P(d,C.sea)+L(`M6,4H${w-9}`,C.seaL,1.4));
 if(k==='missed')return svg(w,h,P(d,'#A9BFC2')+P(`M7,2l5,2l-2,4l-4,-2ZM17,4l5,-1l1,4l-5,1Z`,C.plaster)+L(d,'#6F8A90',.8));
 if(k==='today')return svg(w,h,P(d,C.plasterHi)+P(`M3,1.6H${w/2+2}l-3,2l4,2l-3,3H4C1,8 1,3 3,1.6Z`,C.sea)+L(d,C.sin,1.2));
 if(k==='rest')return svg(w,h,L(`M${w/2-9},7Q${w/2},7 ${w/2+9},3`,C.leaf,1.5)+P(`M${w/2-4},7q0,-6 6,-6q0,5 -6,6ZM${w/2+1},6q5,4 9,1q-4,-4 -9,-1Z`,C.leaf));
 return svg(w,h,L(d,C.sin,1.2))}
const btn=(cls,w,h,label,fill,sd,extra='',line)=>`<button class="btn ${cls}" style="width:${w}px;height:${h}px">${svg(w,h,P(dab(1,1,w-2,h-2,3,sd,24),fill,line?`stroke="${line}" stroke-width="1.8"`:'')+(fill===C.ochre?`<clipPath id="b${sd}"><path d="${dab(1,1,w-2,h-2,3,sd,24)}"/></clipPath><g clip-path="url(#b${sd})">`+L(streaks(4,3,w-8,h-6,Math.round(w/14),sd+1,30,110),'#F0C063',5,'opacity=".6"')+L(streaks(4,3,w-8,h-6,Math.round(w/20),sd+2,30,90),'#CF902A',3,'opacity=".35"')+'</g>':''))}${extra}<span>${label}</span></button>`;
const nav=on=>{const it=[['Today',c=>L('M3,20H29M8,20A8,8 0 0 1 24,20M16,8V4M7,11L4.5,8.5M25,11L27.5,8.5',c,2.2)+L('M7,25H25',c,2.2)],['Calendar',c=>L('M3,7H29M3,25H29',c,2.2)+P('M5,11h5.4v10H5Z',c)+L('M14,12h4.6v8H14ZM23,12h4.6v8H23Z',c,1.8)],['Progress',c=>L('M8,28C10,20 13,12 24,5',c,2.2)+P('M11,20C4,20 2,15 3,11C8,11 12,14 11,20ZM14,15.5C20,20 26,18 29,14C24,10 17,10 14,15.5Z',c)]];
 return `<nav style="top:772px">`+it.map(([t,i])=>`<a href="#" class="${t===on?'on':''}">${t===on?svg(108,60,P(dab(1,1,106,58,3,t.length+60,20),C.plasterHi)+L(streaks(8,4,92,52,9,t.length+61,30,70),C.plaster,5),'position:absolute;left:11px;top:4px'):''}<b>${svg(32,32,i(t===on?C.sea:'#DCE9E8'))}</b><span>${t}</span></a>`).join('')+'</nav>'};
// food drawings
function rice(cx,cy,r,sd){seed(sd);const p=[];for(let i=0;i<13;i++){const a=i/13*6.283;const k=r*rr(.9,1.05);p.push([cx+k*Math.cos(a),cy+k*.86*Math.sin(a)])}let g='',g2='';const n=Math.round(r*2);for(let i=0;i<n;i++){const a=rr(0,6.28),q=Math.sqrt(R())*r*.84,t=rr(0,3.14),l=Math.min(3,r*.1);const x=cx+q*Math.cos(a),y=cy+q*.84*Math.sin(a);const s=`M${f(x)},${f(y)}l${f(l*Math.cos(t))},${f(l*Math.sin(t))}`;i%2?g+=s:g2+=s}
 return P(smooth(p),'#B9CBCB',`transform="translate(1.5,3)"`)+P(smooth(p),'#F3F6F1')+L(g2,'#C9D6D3',Math.max(1.2,r*.05))+L(g,'#FFFFFF',Math.max(1.4,r*.055))+L(`M${cx-r*.6},${cy+r*.35}Q${cx},${cy+r*.75} ${cx+r*.62},${cy+r*.3}`,'#A9BFC0',1.4)}
function egg(cx,cy,r,sd){seed(sd);const p=[];for(let i=0;i<11;i++){const a=i/11*6.283,k=r*rr(.82,1.12);p.push([cx+k*Math.cos(a),cy+k*.88*Math.sin(a)])}const d=smooth(p);return P(d,C.ochreD,'transform="translate(1,2)"')+P(d,'#F7F6EA',`stroke="${C.ochreD}" stroke-width="${Math.max(1,r*.05)}"`)+`<circle cx="${cx+r*.08}" cy="${cy-r*.04}" r="${f(r*.42)}" fill="${C.ochre}" stroke="${C.ochreD}" stroke-width="1.2"/>`+L(`M${f(cx-r*.16)},${f(cy-r*.14)}Q${f(cx-r*.06)},${f(cy-r*.32)} ${f(cx+r*.14)},${f(cy-r*.33)}`,'#F9DD98',Math.max(1.6,r*.08))}
function chunk(x,y,s,rot,k){const d=['M-15,-6C-10,-14 6,-14 14,-8C19,-3 17,7 9,10C0,14 -12,12 -16,5Z','M-13,-9C-4,-14 12,-11 15,-2C17,7 8,12 -2,11C-13,10 -18,0 -13,-9Z','M-17,0C-15,-9 -3,-12 6,-10C17,-8 19,3 12,8C4,12 -16,11 -17,0Z'][k%3];return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${s})">`+P(d,'#4A2318','transform="translate(1,3.4)"')+P(d,'#8A4526')+P('M-11,-5C-6,-10 5,-10 10,-6C5,-3 -5,-1 -11,-5Z','#B9693A')+L('M-9,3Q0,7 9,3M-5,-6Q1,-8 6,-6.5',"#E0A265",1.3)+'</g>'}
const bay=(x,y,s,r)=>`<g transform="translate(${x},${y}) rotate(${r}) scale(${s})">`+P('M-14,0C-7,-8 7,-8 15,0C7,7 -7,7 -14,0Z',C.leaf)+L('M-17,0H11M-6,0l4,-4M-1,0l4,-4M-4,0l4,3.6M2,0l4,3.4',C.leafL,1)+'</g>';
function adobo(cx,cy,s){let pep='';[[-20,-15],[18,-17],[27,6],[-5,21],[4,-3],[-28,4]].forEach(([a,b])=>pep+=`<circle cx="${cx+a*s}" cy="${cy+b*s}" r="${f(2*s)}" fill="${C.hair}"/>`);const sp=[];seed(91);for(let i=0;i<12;i++){const a=i/12*6.283,k=rr(.92,1.08);sp.push([cx+41*s*k*Math.cos(a),cy+30*s*k*Math.sin(a)])}const sc=smooth(sp);return P(sc,'#5E2B19')+L(sc,'#A35A2F',1.2)+chunk(cx-15*s,cy-9*s,s*.98,-12,0)+chunk(cx+16*s,cy-7*s,s*.92,24,1)+chunk(cx,cy+11*s,s*.98,4,2)+bay(cx+17*s,cy+14*s,s*.7,-28)+pep}
function photo(W,H){let g=P(`M0,0H${W}V${H}H0Z`,C.ochre)+L(streaks(0,0,W,H,60,301,60,200),C.ochreD,4,'opacity=".32"')+L(streaks(0,0,W,H,40,302,50,160),'#F2C876',4,'opacity=".5"')+L(`M0,58Q190,50 390,61M0,150Q190,158 390,147M0,232Q200,226 390,236`,'#8A5714',1.6,'opacity=".7"');
 // banana leaf
 const lf='M-20,196C40,70 200,-8 412,18C410,120 300,236 120,244C60,246 10,232 -20,196Z';let v='';for(let i=0;i<17;i++){const x=20+i*22,y=188-i*9.6;v+=`M${x},${f(y)}q${10+i},${-26-i*.6} ${34},${-46-Math.sin(i/5)*14}M${x},${f(y)}q26,8 ${44},${36+Math.sin(i/5)*20}`}
 g+=P(lf,'#1F4A41','transform="translate(3,6)" opacity=".55"')+`<clipPath id="lf"><path d="${lf}"/></clipPath>`+P(lf,C.leaf)+`<g clip-path="url(#lf)">${L(v,C.leafL,1.3,'opacity=".75"')}${L('M-20,204Q180,120 412,22',C.leafL,4)}</g>`;
 const cx=200,cy=124,r=103;seed(5);const ring=(k,j=1.2)=>{const p=[];for(let i=0;i<20;i++){const a=i/20*6.283;p.push([cx+(k+rr(-j,j))*Math.cos(a),cy+(k+rr(-j,j))*Math.sin(a)])}return smooth(p)};
 g+=P(ring(r),'#142E30','transform="translate(4,8)" opacity=".5"')+P(ring(r),C.plasterHi)+L(ring(r-3),C.sea,3);let rim='';for(let i=0;i<30;i++){rim+=`<path transform="translate(${cx},${cy}) rotate(${i*12}) translate(0,${-(r-7)})" d="M-8,8C-4,8 -3,0 2,0C7,0 7,6 3,6C1,6 1,4 2,3C-1,3 -1,8 8,8Z" fill="${C.sea}"/>`}
 g+=rim+L(ring(r-17),C.ochre,2)+P(ring(r-20),'#D3DEDB')+P(ring(r-26),'#E2EAE5');
 g+=rice(161,105,43,21)+egg(236,86,30,33)+adobo(217,151,1.12);
 return g}
// camera drawing with a running-spiral lens
const cam=(s)=>svg(56,50,P('M6,13C11,11.6 15,12.2 17.4,11.6C19,9 19.6,6 21.4,4.6C26,3.6 31,3.6 35,4.7C36.8,6 37.4,9.4 39,11.6C43,12.2 47,11.8 50.4,13C53.4,14.6 53,19 53.2,29C53,39 53.4,43.4 50.6,45.4C42,47.2 14,47 5.6,45.6C2.6,43.6 3,38 2.9,29C3,20 2.6,15 6,13Z',C.ink)+`<circle cx="28" cy="29" r="13" fill="${C.plasterHi}"/><circle cx="28" cy="29" r="10.5" fill="${C.sea}"/>`+L('M28,29c1.4,-2 4.2,-.6 3.8,1.8c-.5,3.6 -5.4,4.2 -7.4,1.2c-2.4,-4 .6,-8.6 5,-8.6c3.6,0 6,2.2 6.8,5',C.plasterHi,2)+P('M44,17.5l4.6,.4l-.4,3l-4.4,-.4Z',C.ochre));
const back=svg(44,44,L('M27,11C22,15 18,19 15.5,22.4C19,25.6 23,29.6 27.4,33',C.ink,3));
const moves=c=>`<ul class="moves ${c||''}"><li><span>Push-ups</span><b>3 x 10</b></li><li><span>Pike push-ups</span><b>3 x 8</b></li><li><span>Plank</span><b>3 x 30 sec</b></li></ul>`;
const at=(x,y,w,h,cls,html,tag='div')=>`<${tag} class="${cls}" style="left:${x}px;top:${y}px;width:${w}px;${h?`height:${h}px`:''}">${html}</${tag}>`;
const bg=s=>svg(390,844,s,'position:absolute;left:0;top:0');
// ---- screen 1
const fr1=frieze('p1',390,206,[{p:'band',x:27,s:1.26},{p:'push',x:192,s:1.72},{p:'sit',x:350,s:1.4}],196,{band:15,rock:24,sink:5,sd:11,st:26,fade:[[-14,76]],flakes:22,decoBack:(m,g)=>lily(82,g+2,74,m,8)+swallow(136,52,.95,m,-8)+swallow(262,64,.8,m,10)+lily(304,g+2,66,m,-7)});
const s1=`<section class="screen" id="today">${bg(wall(3)+sea(590,254,41))}
${at(20,18,250,0,'h1','Wednesday 23 December','h1')}
${at(20,50,350,0,'sub','Gaining: 58.0 kg now, 64 kg goal','p')}
${at(290,20,80,0,'word','Evexia')}
${at(0,84,390,206,'abs',svg(390,206,fr1,'display:block','Painted week: Tuesday missed and faded, Wednesday push-up half painted, Thursday rest still an outline'))}
${at(8,294,70,0,'day','Tue, missed')}${at(122,294,140,0,'day on','Wed, today')}${at(305,294,80,0,'day','Thu, rest')}
${at(20,324,350,0,'h2','Push day at home, 25 min','h2')}
${at(20,352,204,0,'',moves())}
${at(246,364,124,48,'abs',btn('',124,48,'Mark as done',C.plasterHi,71,'',C.sea))}
${at(20,446,350,0,'row','<span>Eaten, about</span><span><b>1,240</b> of 2,550 kcal</span>')}
${at(20,474,350,20,'abs',meter('m1',350,20,1240/2550,'wave'))}
${at(20,508,350,0,'row','<span>Protein, about</span><span><b>52</b> of 95 g</span>')}
${at(20,537,350,14,'abs',meter('m2',350,14,52/95,'leaf'))}
${at(20,612,350,84,'abs',btn('big',350,84,'Take a food photo',C.ochre,81,cam()))}
${at(115,706,160,46,'abs','<button class="link">Type it instead</button>')}
${nav('Today')}</section>`;
// ---- screen 2
seed(9);const pe=[];for(let i=-1;i<=20;i++)pe.push([i*21,246+rr(-4,4)]);
const ph=`<clipPath id="ph"><path d="${smooth(pe,false)}L420,-5L-21,-5Z"/></clipPath><g clip-path="url(#ph)">${photo(390,252)}</g>`+L(smooth(pe.map(([x,y])=>[x,y+4]),false),C.ochre,2.4);
const food=(y,ic,n,k,src,g,q)=>`${at(18,y,48,48,'abs',svg(48,48,ic))}${at(78,y-1,204,0,'food',`<h3>${n}</h3><p>${k}</p>${q?`<p class="q">Not sure, please check</p>`:''}<p class="src">Source: ${src}</p>`)}${at(286,y+2,84,46,'abs',`${svg(84,46,P(dab(1,1,82,44,2,g+3,20),'#F4F7F2',`stroke="${q?C.sin:C.sea}" stroke-width="${q?2.4:1.6}"`),'position:absolute;left:0;top:0')}<label class="gr"><input aria-label="${n}, grams" value="${g}" inputmode="numeric"><span>g</span></label>`)}`;
const s2=`<section class="screen" id="food-check">${bg(wall(5)+P(dab(6,393,378,103,6,55,26),'#EBCB86','opacity=".9"')+L(streaks(16,400,358,88,16,56,60,160),'#F5DFAE',7,'opacity=".6"')+sea(588,256,43))}
${at(0,62,390,256,'abs',svg(390,256,ph,'display:block','Drawn plate with white rice, chicken adobo and a fried egg on a banana leaf'))}
${at(8,10,44,44,'abs',`<button class="ico" aria-label="Back">${back}</button>`)}
${at(56,16,300,0,'h1','Check your meal','h1')}
${food(326,rice(24,25,20,21),'White rice, cooked','240 to 280 kcal','USDA',200)}
${food(403,adobo(24,25,.56),'Chicken adobo','270 to 390 kcal','Our recipe, estimated',150,1)}
${food(513,egg(24,24,20,33),'Egg, fried','80 to 100 kcal','USDA',46)}
${at(20,608,350,0,'tot','<div><span>Total</span><b>590 to 770 kcal</b></div><div><span>Protein</span><b>36 to 46 g</b></div>')}
${at(20,700,206,60,'abs',btn('',206,60,'Save meal',C.ochre,83))}
${at(238,700,132,60,'abs',btn('light',132,60,'Add a food','#1A4C69',84,'','#CFE2E3'))}
${at(20,784,350,0,'note','Estimate only, not medical advice.','p')}
</section>`;
// ---- screen 3
const w=47,xs=[0,47,94,202,249,296,343],ws=[47,47,108,47,47,47,47];
const fr3=frieze('p3',390,158,[{p:'squat',x:21,s:.92},{p:'band',x:70,s:.98},{p:'push',x:149,s:1},{p:'sit',x:228,s:.86},{p:'lunge',x:275,s:.9},{p:'walk',x:318,s:.96},{p:'lean',x:364,s:.78}],150,{band:12,rock:16,sink:4,sd:23,st:22,fade:[[47,45]],flakes:18,decoBack:(m,g)=>swallow(22,36,.62,m,-6)+swallow(128,42,.72,m,6)+swallow(226,50,.6,m,-8)+swallow(296,38,.5,m,8)});
const D=[['Mon 21','done','Done'],['Tue 22','missed','Missed'],['Wed 23','today','Today'],['Thu 24','rest','Rest'],['Fri 25','next','Legs'],['Sat 26','next','Walk'],['Sun 27','rest','Rest']];
const st=n=>n===23?'today':(((n+0)%7===3)||((n%7)===6))?'rest':n>23?'next':[4,15,22].includes(n)?'missed':'done';
let month='';for(let n=1;n<=31;n++){const c=n%7,r=Math.floor(n/7);const k=st(n);month+=at(14+c*52,352+r*44,50,44,'cell'+(n===23?' sel':''),`<span>${n}</span>${mark(k,n+3)}`,'button').replace('<button',`<button aria-label="${n} December, ${k==='next'?'upcoming':k}"`)}
const s3=`<section class="screen" id="calendar">${bg(wall(8)+sea(574,270,47)+P(dab(14+2*52-1,330+3*44-1,52,45,3,61,16),'#EDCB83')+L(dab(14+2*52-1,330+3*44-1,52,45,3,61,16),C.ochreD,1.6))}
${at(20,18,350,0,'h1','21 to 27 December','h1')}
${at(0,56,390,158,'abs',svg(390,158,fr3,'display:block','The week as a painted frieze: Monday painted, Tuesday faded, Wednesday half painted, Thursday to Sunday outlines'))}
${D.map((d,i)=>at(xs[i],218,ws[i],0,'dl'+(i==2?' on':''),`<b>${d[0].split(' ')[0]}</b><span>${d[2]}</span>`)).join('')}
${at(20,272,300,0,'h2','December 2026','h2')}
${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d,i)=>at(14+i*52,304,50,0,'wd',d)).join('')}
${month.replace(/top:(\d+)px/g,(m,t)=>`top:${+t-22}px`)}
${at(20,592,350,0,'h2 lt','Wednesday 23 December','h2')}
${at(20,618,350,0,'sub lt','Push day at home, 25 min','p')}
${at(20,650,204,0,'',moves('lt'))}
${at(246,664,124,48,'abs',btn('',124,48,'Mark as done',C.ochre,72))}
${nav('Calendar')}</section>`.replace(/(<path d="[^"]*" fill="#EDCB83")/,'$1');
const css=`*{box-sizing:border-box;margin:0;padding:0}
body{width:1290px;min-height:900px;background:#A9BBBC;display:flex;gap:30px;padding:28px 30px;font-family:Commissioner,"Segoe UI",Candara,sans-serif;color:${C.ink};font-size:15px;line-height:1.35}
.screen{position:relative;flex:none;width:390px;height:844px;overflow:hidden;background:${C.plaster}}
.screen>*{position:absolute}svg{overflow:hidden}
.h1{font-size:23px;font-weight:700;line-height:1.25;font-variation-settings:"FLAR" 100,"VOLM" 60;letter-spacing:-.2px;white-space:nowrap}
.h2{font-size:19px;font-weight:700;line-height:1.25;font-variation-settings:"FLAR" 100,"VOLM" 40}
.word{font-size:18px;font-weight:500;text-align:right;color:${C.sea};font-variation-settings:"FLAR" 100,"VOLM" 100}
.sub{font-size:15px;color:${C.ink2}}.lt,.lt.sub{color:#F2F7F4}
.day{font-size:14px;text-align:center;color:${C.ink2};white-space:nowrap}.day.on{font-weight:700;color:${C.ink}}
.moves{list-style:none}.moves li{display:flex;justify-content:space-between;height:25px;font-size:15px}.moves b{font-weight:600}
.row{display:flex;justify-content:space-between;align-items:baseline;font-size:15px;color:${C.ink2}}.row b{font-size:21px;font-weight:700;color:${C.ink};font-variation-settings:"FLAR" 100}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid ${C.ochre};outline-offset:2px}
.btn{position:relative;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;color:${C.ink}}.btn>svg:first-child{position:absolute;left:0;top:0}.btn>svg,.btn span{position:relative}.btn.light{color:#F2F7F4}
.btn.big{font-size:23px;gap:16px;font-variation-settings:"FLAR" 100,"VOLM" 60}
.link{width:160px;height:46px;color:#F2F7F4;font-size:16px;font-weight:600;text-decoration:underline;text-underline-offset:4px}
nav{left:0;width:390px;height:72px;display:flex}nav a{position:relative;width:130px;height:68px;text-align:center;color:#E6F0EE;text-decoration:none;font-size:14px;font-weight:600;padding-top:7px}nav a b,nav a span{position:relative;display:block;height:32px}nav a span{height:20px;line-height:20px}nav a.on{color:${C.ink}}
.ico{width:44px;height:44px}
.food h3{font-size:16px;font-weight:700;line-height:20px}.food p{font-size:15px;line-height:20px}.food .src{font-size:14px;color:${C.ink2}}.food .q{font-weight:700;color:#7C2E19}
.gr{position:absolute;left:0;top:0;width:84px;height:46px;display:flex;align-items:center;justify-content:center;gap:4px;font-size:17px}.gr input{width:36px;height:44px;border:0;background:none;font:inherit;font-weight:700;color:${C.ink};text-align:right}
.tot{color:#F2F7F4}.tot div{display:flex;justify-content:space-between;align-items:baseline;height:38px;font-size:16px}.tot b{font-size:25px;font-weight:700;font-variation-settings:"FLAR" 100}.tot div+div b{font-size:19px}
.note{font-size:14px;color:#E6F0EE;text-align:center}
.dl{text-align:center;font-size:14px;line-height:19px;letter-spacing:-.2px;color:${C.ink2}}.dl b,.dl span{display:block}.dl b{color:${C.ink};font-weight:600}.dl.on b,.dl.on span{font-weight:700;color:${C.ink}}
.wd{text-align:center;font-size:14px;color:${C.ink2}}
.cell{display:block;text-align:center;font-size:16px;line-height:20px;font-weight:500;padding-top:4px}.cell span{display:block}.cell svg{display:block;margin:2px auto 0}.cell.sel{font-weight:800}`;
const html=`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=1290"><title>Evexia option B, Frieze</title>
<link href="https://fonts.googleapis.com/css2?family=Commissioner:wght,FLAR,VOLM@100..900,0..100,0..100&display=swap" rel="stylesheet">
<style>
${css}
</style></head><body>
${s1}
${s2}
${s3}
</body></html>`;
fs.writeFileSync(__dirname+'/option-b-frieze.html',html);console.log(html.length,/NaN|undefined/.test(html));