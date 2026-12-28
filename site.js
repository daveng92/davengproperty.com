// Home skyline, new-launch map and filters, contact form. Plays prepared media only; no keys, no generation calls.
{
const $=i=>document.getElementById(i),A='explorer/',calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const C=$('pg-skyline'),pins=[...document.querySelectorAll('.pin')];
const atHome=()=>!document.querySelector('[id^="pg-"]:target:not(#pg-skyline,#pg-about)');

// Each label's building. x,y: pin position in the picture (0-1); z: depth (0 far, 1 near); f: the part the camera flies to
const P={
 launches:{x:.56,y:.25,z:.84,f:[.36,.02,.84,.6]},listings:{x:.125,y:.255,z:.13,f:[.01,.12,.17,.33]},valuation:{x:.05,y:.335,z:.15,f:[0,.27,.11,.38]},
 buy:{x:.1,y:.47,z:.53,f:[.045,.4,.17,.66]},sell:{x:.44,y:.2,z:.24,f:[.365,.03,.48,.3]},home:{x:.863,y:.24,z:.16,f:[.83,.15,.9,.3]},contact:{x:.925,y:.38,z:.49,f:[.875,.05,.995,.36]}};
const B=pins.map(p=>({...P[p.dataset.b],id:p.dataset.b}));

const AMP=.028,cam={x:0,y:0,tx:0,ty:0,k:0,s:1.05,pan:0,b:B[0]};let fly=null,film=null,draw=null,last=0,vw=0,vh=0;
const size=()=>{vw=C.clientWidth||vw||innerWidth;vh=C.clientHeight||vh||innerHeight};size();addEventListener('resize',size);
const view=()=>{const w=vw,h=vh,s=Math.max(w/16,h/9),iw=s*16,ih=s*9;return{w,h,iw,ih,ox:Math.min(0,Math.max(w-iw,(w-iw)*(w<h?.63:.5)+cam.pan)),oy:(h-ih)*.3}};
function frame(t){
 requestAnimationFrame(frame);if(!atHome()||(scrollY>vh&&!fly&&!film))return;
 const dt=Math.min(.05,(t-last)/1000);last=t;
 if(fly){const p=Math.min(1,(t-fly.t0)/fly.d),e=p<.5?4*p*p*p:1-(-2*p+2)**3/2;cam.k=fly.a+(fly.z-fly.a)*e;if(p>=1){const f=fly.f;fly=null;f&&f()}}
 if(film){film();return render()}
 cam.s+=(1.05-cam.s)*Math.min(1,dt*3);
 cam.x+=(cam.tx+(calm?0:Math.sin(t/4200)*.35)-cam.x)*Math.min(1,dt*3);cam.y+=(cam.ty+(calm?0:Math.cos(t/5300)*.25)-cam.y)*Math.min(1,dt*3);
 render();
}
// Where the camera stops: the whole building in the middle, never past the edge of the picture
function aim(b,v){const f=b.f,z=Math.max(1.1,Math.min(3.8,v.w*.8/((f[2]-f[0])*v.iw),v.h*.8/((f[3]-f[1])*v.ih))),hx=v.w/2/v.iw/z,hy=v.h/2/v.ih/z,lim=(a,h)=>Math.min(1-h-.004,Math.max(h+.004,a));
 return{z,x:lim((f[0]+f[2])/2,hx),y:lim((f[1]+f[3])/2,hy)}}
function render(){
 const v=view(),k=cam.k,t=aim(cam.b,v),zoom=cam.s*(t.z/cam.s)**k,px=cam.x*(1-k*.75),py=cam.y*(1-k*.75);
 const c0x=(v.w/2-v.ox)/v.iw,c0y=(v.h/2-v.oy)/v.ih,g=Math.abs(t.z-cam.s)<.01?k:(1/cam.s-1/zoom)/(1/cam.s-1/t.z),mx=c0x+(t.x-c0x)*g,my=c0y+(t.y-c0y)*g;
 B.forEach((b,i)=>{const X=b.x+px*AMP*(b.z-.35),Y=b.y+py*AMP*(b.z-.35),l=pins[i].firstChild,raw=v.w/2+(X-mx)*v.iw*zoom,sx=!k&&v.w>v.h*1.1?Math.max(18,Math.min(v.w-18,raw)):raw,tw=(pins[i].tw||=l.offsetWidth)/2+14;
  l.style.left=cam.k?'':(sx<0||sx>v.w?0:Math.max(tw-sx,Math.min(0,v.w-tw-sx))).toFixed(1)+'px';
  pins[i].style.transform=`translate(${sx.toFixed(1)}px,${(v.h/2+(Y-my)*v.ih*zoom).toFixed(1)}px)`});
 draw&&draw(v,zoom,mx,my,px,py);
}
const load=s=>new Promise((r,j)=>{const i=new Image;i.onload=()=>r(i);i.onerror=j;i.src=s});
let lit=0;
function light(){if(lit)return;lit=1;
const big=Math.max(innerWidth,innerHeight*16/9)*Math.min(devicePixelRatio||1,2)>2600&&innerWidth>900,CITY=A+(big?'city-l.webp':'city-m.webp');
Promise.all([load(CITY),load(A+'depth.png')]).then(([im,de])=>{
 C.style.backgroundImage=`url(${CITY})`;
 const c=$('gl'),g=c.getContext('webgl');if(!g)return;
 const sh=(ty,s)=>{const o=g.createShader(ty);g.shaderSource(o,s);g.compileShader(o);return o},P=g.createProgram();
 g.attachShader(P,sh(g.VERTEX_SHADER,'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,-a.y)*.5;gl_Position=vec4(a,0,1);}'));
 g.attachShader(P,sh(g.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D I,D;uniform vec2 S,M,O;
 void main(){vec2 p=M+v*S,u=p;for(int i=0;i<10;i++){float d=texture2D(D,u).r;u=mix(u,p-O*(d-.35),.6);}
 gl_FragColor=vec4(texture2D(I,clamp(u,.001,.999)).rgb,1.);}`));
 g.linkProgram(P);g.useProgram(P);if(!g.getProgramParameter(P,g.LINK_STATUS))return;
 g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);
 g.enableVertexAttribArray(0);g.bindAttribLocation(P,0,'a');const a=g.getAttribLocation(P,'a');g.enableVertexAttribArray(a);g.vertexAttribPointer(a,2,g.FLOAT,false,0,0);
 [im,de].forEach((x,i)=>{g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,g.createTexture());g.texImage2D(g.TEXTURE_2D,0,g.RGB,g.RGB,g.UNSIGNED_BYTE,x);
  for(const[k,z]of[[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE],[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR]])g.texParameteri(g.TEXTURE_2D,k,z)});
 const U=n=>g.getUniformLocation(P,n);g.uniform1i(U('I'),0);g.uniform1i(U('D'),1);const S=U('S'),M=U('M'),O=U('O');
 draw=(v,z,mx,my,px,py)=>{const r=Math.min(devicePixelRatio||1,2),w=Math.round(v.w*r),h=Math.round(v.h*r);if(c.width!==w||c.height!==h){c.width=w;c.height=h;g.viewport(0,0,w,h)}
  g.uniform2f(S,v.w/v.iw/z,v.h/v.ih/z);g.uniform2f(M,mx,my);g.uniform2f(O,px*AMP,py*AMP);g.drawArrays(g.TRIANGLES,0,3)};
}).catch(()=>{});
V.preload='auto';V.src=A+'fly.mp4';
}
const V=$('fly');
let look=null,slid=0;
C.addEventListener('dragstart',e=>e.preventDefault());
C.addEventListener('pointerdown',e=>{if(cam.k||fly||film)return;look=e.clientX;slid=0});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){cam.tx=1-2*e.clientX/innerWidth;cam.ty=1-2*e.clientY/innerHeight}
 if(look===null)return;const d=e.clientX-look;look=e.clientX;slid+=Math.abs(d);if(slid<6)return;
 const v=view(),b=(v.w-v.iw)*(v.w<v.h?.63:.5);cam.pan=Math.min(-b,Math.max(v.w-v.iw-b,cam.pan+d))});
for(const x of['pointerup','pointercancel'])addEventListener(x,()=>{look=null;setTimeout(()=>slid=0)});

const open=b=>{location.hash='#pg-'+b.id;scrollTo(0,0)};
// The penthouse flight: settle the live view onto the clip's first frame, then play the clip in the same place
function flight(b){
 let on=0,t0=performance.now(),x0=cam.x,y0=cam.y,s0=cam.s,done=0;
 const end=()=>{if(done)return;done=1;film=null;cam.k=1;cam.s=1.05;$('skip').hidden=true;V.pause();open(b);setTimeout(()=>{V.classList.remove('on');V.currentTime=0},300)};
 $('skip').hidden=false;$('skip').onclick=end;V.onended=()=>setTimeout(end,250);
 film=()=>{const q=Math.min(1,(performance.now()-t0)/450),e=1-(1-q)**3,v=view();cam.x=x0*(1-e);cam.y=y0*(1-e);cam.s=s0+(1-s0)*e;
  const m=Math.min(1,Math.max(0,(V.currentTime-1.2)/2.4)),z=m*m*(3-2*m),ox=v.ox+((v.w-v.iw)*.53-v.ox)*z,oy=v.oy+((v.h-v.ih)*.6-v.oy)*z;
  V.style.cssText=`left:${ox}px;top:${oy}px;width:${v.iw}px;height:${v.ih}px`;
  if(q===1&&!on){on=1;setTimeout(()=>V.currentTime||end(),3000);V.play().then(()=>V.classList.add('on')).catch(end)}};
}
function enter(b){if(fly||film)return;cam.b=b;scrollTo(0,0);C.classList.add('go');
 if(b.id==='launches'&&!calm&&lit&&!V.error)return flight(b);
 fly={t0:performance.now(),d:calm?1:1500,a:cam.k,z:1,f:()=>open(b)}}
// About sits under the skyline: scroll to it, from any page
document.addEventListener('click',e=>{const a=e.target.closest('a[href="#pg-about"]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();e.stopImmediatePropagation();document.querySelector('.topnav-menu').classList.remove('open');
 const here=atHome();if(location.hash!=='#pg-about')history.pushState(null,'','#pg-about');if(!here){location.hash='#pg-skyline';location.hash='#pg-about'}
 $('pg-about').scrollIntoView({behavior:here&&!calm?'smooth':'auto'})},true);
const bar=()=>document.body.classList.toggle('over',atHome()&&scrollY<vh-90);addEventListener('scroll',bar,{passive:true});addEventListener('hashchange',bar);
// Capture phase, so the site's general link handler does not jump before the flight
document.addEventListener('click',e=>{const a=e.target.closest('[data-b]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();e.stopImmediatePropagation();if(slid>8)return;enter(B.find(b=>b.id===a.dataset.b))},true);

// New launches: the cards in the page are the data, the map and the filters read them
const L=[...document.querySelectorAll('.lcard')].map((el,i)=>{const x=el.dataset,q=s=>el.querySelector(s).textContent;return{el,i,k:x.key,title:q('h3'),loc:q('.loc'),price:q('.price'),type:x.type,d:x.d,num:+x.price||0,beds:x.beds.split('-').map(Number),text:(el.textContent+' '+x.dev+' d'+x.d).toLowerCase()}});
const ids=['lq','lty','lbu','lbe','ldi','lso'];
function list(){
 const[q,ty,bu,be,di,so]=ids.map(i=>$(i).value.trim());
 const r=L.filter(p=>(!q||p.text.includes(q.toLowerCase()))&&(!ty||p.type===ty)&&(!bu||(p.num&&p.num<=+bu))&&(!be||(+be>=p.beds[0]&&+be<=p.beds[1]))&&(!di||p.d===di));
 const o=[...L].sort((a,b)=>so?!a.num-!b.num||(so==='lo'?a.num-b.num:b.num-a.num)||a.i-b.i:a.i-b.i);
 for(const p of o){p.el.hidden=!r.includes(p);$('lgrid').append(p.el)}
 $('ln').textContent=r.length===L.length?`${L.length} projects`:`${r.length} of ${L.length} projects`;$('lclr').hidden=!(q||ty||bu||be||di);$('lnone').hidden=!!r.length;
 for(const t of tw){t.vis=r.some(p=>p.k===t.k);t.e.classList.toggle('off',!t.vis);if(!t.vis)t.n.classList.remove('hot')}if(tw.length)put();
}
// Island map: one Blender render, with each project's building as its own cut-out so filters can hide it
let started=0;const mp=$('map'),land=$('land'),MW=2400,MH=1240,m={x:0,y:0,s:1,min:1};let tw=[],go=0;
const fit=()=>{const w=mp.clientWidth||1200,h=mp.clientHeight||600;m.min=Math.max(w/MW,h/MH)};
function put(){if(!mp.clientWidth)return;const w=mp.clientWidth,h=mp.clientHeight;m.s=Math.min(m.min*5,Math.max(m.min,m.s));m.x=Math.min(0,Math.max(w-MW*m.s,m.x));m.y=Math.min(0,Math.max(h-MH*m.s,m.y));
 land.style.transform=`translate(${m.x}px,${m.y}px) scale(${m.s})`;const deep=m.s>m.min*1.05;mp.classList.toggle('in',deep);
 for(const t of tw){const n=t.n,X=m.x+t.cx*MW*m.s,Y=m.y+t.top*MH*m.s-(m.s>1.15?0:14),a=n.offsetWidth/2,b=n.offsetHeight;n.style.transform=`translate(${Math.max(6,Math.min(w-2*a-6,X-a))}px,${Math.max(6,Y-b-6)}px)`;t.o.style.transform=`translate(${X}px,${Y+6}px)`;t.o.classList.toggle('off',!t.vis||m.s>1.15);n.classList.toggle('on',t.vis&&m.s>1.15&&X>0&&X<w&&Y>0&&Y<h)}}
const centre=()=>{m.x=mp.clientWidth/2-MW*.52*m.s;m.y=mp.clientHeight/2-MH*.5*m.s};
const zoomAt=(k,px,py)=>{const s=Math.min(m.min*5,Math.max(m.min,m.s*k)),q=s/m.s;m.x=px-(px-m.x)*q;m.y=py-(py-m.y)*q;m.s=s;put()};
function glide(s,cx,cy,d,f){const id=++go,t0=performance.now(),w=mp.clientWidth,h=mp.clientHeight,a={s:m.s,cx:(w/2-m.x)/m.s,cy:(h/2-m.y)/m.s};if(calm)d=1;
 const st=t=>{if(id!==go)return;const p=Math.min(1,Math.max(0,(t-t0)/d)),e=p<.5?4*p*p*p:1-(-2*p+2)**3/2;m.s=a.s*(s/a.s)**e;const g=Math.abs(s-a.s)<1e-4?e:(1/a.s-1/m.s)/(1/a.s-1/s);m.x=w/2-(a.cx+(cx-a.cx)*g)*m.s;m.y=h/2-(a.cy+(cy-a.cy)*g)*m.s;put();p<1?requestAnimationFrame(st):f&&f()};requestAnimationFrame(st)}
const step=k=>{const w=mp.clientWidth,h=mp.clientHeight;glide(Math.min(m.min*5,Math.max(m.min,m.s*k)),(w/2-m.x)/m.s,(h/2-m.y)/m.s,450)},whole=()=>glide(m.min,MW*.52,MH*.5,600);
$('zi').onclick=()=>step(1.7);$('zo').onclick=()=>step(1/1.7);$('zr').onclick=whole;
mp.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();go++;const b=mp.getBoundingClientRect();zoomAt(Math.exp(-e.deltaY*.008),e.clientX-b.left,e.clientY-b.top)},{passive:false});
const pt=new Map;let moved=0;
mp.addEventListener('pointerdown',e=>{if(e.target.closest('#zoom,.mnote a'))return;if(!pt.size)moved=0;pt.set(e.pointerId,[e.clientX,e.clientY]);go++});
addEventListener('pointermove',e=>{const o=pt.get(e.pointerId);if(!o)return;const n=[e.clientX,e.clientY];
 if(pt.size===2){const z=[...pt.entries()].find(([i])=>i!==e.pointerId)[1],b=mp.getBoundingClientRect(),D=q=>Math.hypot(q[0]-z[0],q[1]-z[1]);zoomAt(D(n)/Math.max(1,D(o)),(n[0]+z[0])/2-b.left,(n[1]+z[1])/2-b.top);moved=9}
 else{moved+=Math.hypot(n[0]-o[0],n[1]-o[1]);if(moved>5){mp.classList.add('drag');m.x+=n[0]-o[0];m.y+=n[1]-o[1];put()}}
 pt.set(e.pointerId,n)});
for(const x of['pointerup','pointercancel'])addEventListener(x,e=>{pt.delete(e.pointerId);if(!pt.size)mp.classList.remove('drag')});
mp.addEventListener('dblclick',e=>{if(e.target.closest('.tw,#zoom'))return;step(1.9)});
const start=()=>{started=1;const bg=land.querySelector('img');bg.src=bg.dataset.src;fetch(A+'map/buildings.json').then(r=>r.json()).then(d=>{
 land.style.width=MW+'px';land.style.height=MH+'px';
 for(const k of Object.keys(d).sort((a,b)=>d[a].tight[3]-d[b].tight[3])){if(!L.some(p=>p.k===k))continue;const{box:b,tight:t}=d[k],e=document.createElement('button'),w=t[2]-t[0],h=t[3]-t[1],P=v=>v*100+'%';e.className='tw';e.dataset.t=k;
  Object.assign(e.style,{left:P(t[0]),top:P(t[1]),width:P(w),height:P(h)});
  const i=new Image;i.src=A+`map/${k}.webp`;i.alt='';i.draggable=false;Object.assign(i.style,{left:P((b[0]-t[0])/w),top:P((b[1]-t[1])/h),width:P((b[2]-b[0])/w),height:P((b[3]-b[1])/h)});e.append(i);land.append(e);
  const n=document.createElement('div');n.className='nm';const dt=document.createElement('button');dt.className='dot';dt.tabIndex=-1;dt.setAttribute('aria-hidden','true');$('names').append(dt,n);const o={k,e,n,o:dt,cx:(t[0]+t[2])/2,cy:(t[1]+t[3])/2,top:t[1],vis:true};tw.push(o);
  const hot=v=>()=>n.classList.toggle('hot',v);e.onpointerenter=hot(true);e.onpointerleave=hot(false);e.onfocus=hot(true);e.onblur=hot(false);
  dt.onpointerenter=e.onpointerenter;dt.onpointerleave=e.onpointerleave;dt.onclick=()=>e.onclick();
  e.onclick=()=>{if(moved>5)return;glide(m.min*4,o.cx*MW,o.cy*MH,1000,()=>{const c=L.find(p=>p.k===k);if(!c)return;c.el.target==='_blank'?c.el.click():location.hash=c.el.hash;m.s=m.min})}}
 names();fit();m.s=m.min;centre();put();list();
 new ResizeObserver(()=>{if(!mp.clientWidth)return;const z=m.s/m.min;fit();m.s=m.min*z;if(z<1.05)centre();put()}).observe(mp);
}).catch(()=>{mp.hidden=true})};
function names(){for(const t of tw){const p=L.find(x=>x.k===t.k);t.n.textContent=p.title;const s=document.createElement('small');s.textContent=p.price;t.n.append(s);t.e.setAttribute('aria-label',`${p.title}, ${p.loc}, ${p.price}`)}}
ids.forEach(i=>$(i).addEventListener('input',list));$('lclr').onclick=()=>{ids.slice(0,5).forEach(i=>$(i).value='');list()};

// Load each part's media only when that page is shown
let was=atHome();
function route(){const h=atHome();if(h){size();light();if(!was){C.classList.add('go');V.classList.remove('on');fly={t0:performance.now(),d:calm?1:1400,a:cam.k,z:0,f:()=>C.classList.remove('go')}}}
 was=h;if(!started&&document.querySelector('#pg-launches:target'))start()}
addEventListener('hashchange',route);route();bar();requestAnimationFrame(frame);

// Contact form
$('ct-send').onclick=async()=>{const v=i=>$(i).value.trim(),st=$('ct-status'),b=$('ct-send');
 if(!v('ct-name')||!(v('ct-phone')||v('ct-email'))){st.textContent='Please add your name and a mobile number or email, so I can reply.';return}
 b.disabled=true;st.textContent='Sending…';
 const f=new FormData;for(const[k,x]of Object.entries({name:v('ct-name'),phone:v('ct-phone'),email:v('ct-email'),project:v('ct-interest'),budget:v('ct-budget'),message:v('ct-msg'),_subject:'New Lead: Website enquiry — '+v('ct-interest'),_template:'table',_captcha:'false'}))f.append(k,x);
 try{const r=await(await fetch('https://formsubmit.co/ajax/davengproperty@hotmail.com',{method:'POST',body:f})).json();if(String(r.success)!=='true')throw 0;st.textContent='Thank you. Your enquiry has been sent, and I will get back to you soon.';for(const i of['ct-name','ct-phone','ct-email','ct-msg'])$(i).value=''}
 catch{st.textContent='That did not send. Please WhatsApp me on 8370 5070 instead.'}
 b.disabled=false};
}
