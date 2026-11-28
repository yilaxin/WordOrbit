window.CometScene={mount(host,entries,callbacks={}){
  host.innerHTML="<div id=\"wo-comets-luminous\"> <div class=\"cf-main\">\n  <div class=\"cf-toolbar\"><div class=\"cf-date\"><span class=\"cf-small\" data-cf-count></span></div><div class=\"cf-controls\"><button type=\"button\" class=\"cursor-interaction\" data-cf-action=\"play\" aria-pressed=\"false\">暂停飞行</button><button type=\"button\" class=\"cursor-interaction\" data-cf-action=\"reset\">初始视角</button><button type=\"button\" class=\"cursor-interaction\" data-cf-action=\"list\" aria-expanded=\"false\">当天清单</button></div></div>\n  <div class=\"cf-layout\">\n   <section class=\"cf-space\" aria-label=\"可转动和缩放的三维彗星空间\">\n    <div class=\"cf-sky-backdrop\" aria-hidden=\"true\"><img class=\"cf-sky-image\" src=\"assets/comets/milkyway-v1-1536.webp\" srcset=\"assets/comets/milkyway-v1-768.webp 768w, assets/comets/milkyway-v1-1536.webp 1536w\" sizes=\"(max-width: 600px) 100vw, (max-width: 1000px) 90vw, 1200px\" width=\"1536\" height=\"864\" loading=\"lazy\" decoding=\"async\" alt=\"\" /></div>\n    <canvas aria-label=\"生活彗星在三维空间中自由飞行。拖动转动视角，普通滚轮滚动页面，Ctrl 加滚轮或加减按钮缩放，也可以用清单选中彗星。\"></canvas>\n    <div class=\"cf-hit-layer\" aria-label=\"选中生活彗星\"></div>\n    <div class=\"cf-canvas-label\"><strong>生活彗星</strong><span>三维空间 · 生活记忆</span></div><div class=\"cf-status\" data-cf-status>自由飞行中</div>\n    <div class=\"cf-scene-bottom\"><span>拖动转动视角 · 滚轮滚动页面 · Ctrl＋滚轮缩放</span><div class=\"cf-zoom\"><button type=\"button\" class=\"cursor-interaction\" aria-label=\"拉近视角\" data-cf-action=\"zoom-in\">＋</button><button type=\"button\" class=\"cursor-interaction\" aria-label=\"拉远视角\" data-cf-action=\"zoom-out\">−</button></div></div>\n    <div class=\"cf-live\" role=\"status\" aria-live=\"polite\" data-cf-message hidden></div><div class=\"cf-fallback\" data-cf-fallback hidden>兼容绘制 · 相同三维坐标与透视</div>\n   </section>\n   <aside class=\"cf-detail\" aria-label=\"生活回忆卡\" hidden></aside>\n  </div>\n  <div class=\"cf-list\" aria-label=\"所选日期范围内的生活记录\" hidden></div>\n  \n </div>\n</div>";
  const root=host.firstElementChild,q=s=>root.querySelector(s),space=q('.cf-space'),canvas=q('canvas'),layer=q('.cf-hit-layer'),detail=q('.cf-detail');
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const L = CometLooks, C = CometsCore, reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const order = entries.map(entry => entry.id);
  const startPlaying = !reduced.matches && document.body.dataset.motion !== 'off';
  const newIndex = order.indexOf(callbacks.newId);
  if (newIndex >= 0) order.unshift(...order.splice(newIndex, 1));
  const rotation = C.createFlightRotation(order, startPlaying ? callbacks.newId : undefined);
  const list = q('.cf-list');
  const listButton = q('[data-cf-action="list"]');
  listButton.textContent = callbacks.listLabel || '日期清单';
  listButton.disabled = !entries.length;
  const staticFlight = { age: 0, entering: false };
  let listPage = 0, renderedListPage = -1, selectionVersion = 0;
  let openedRecord = null, selectionError = '', returnFocus = null;
  const state={playing:startPlaying,selected:null,hovered:null,list:false,revealed:false,tail:1.10,glow:1.10,labels:true,visible:true,disposed:false};
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),vec=(x=0,y=0,z=0)=>[x,y,z],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(v,s)=>[v[0]*s,v[1]*s,v[2]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=v=>mul(v,1/(Math.hypot(...v)||1));
  const camera={yaw:.24,pitch:.13,distance:20,target:vec(),wanted:vec(),eye:vec(),right:vec(),up:vec(),forward:vec(),factor:1/Math.tan(43*Math.PI/360),aspect:1};
  let width=1,height=1,dpr=1,raf=0,lastTick=0,lastDraw=0,frameCount=0,renderMode='webgl',messageTimer=0,drag=null,pinch=0;
  const pointers=new Map(),comets=[];
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power',premultipliedAlpha:true});
  let ctx=null;if(!gl){ctx=canvas.getContext('2d');renderMode='canvas-3d';q('[data-cf-fallback]').hidden=false;}
  const motionProfiles=[
   [-.6,.2,1.2,6.8,2.1,3.5,.70,1.11,.86,2.6,.15,1.5],
   [1.1,.4,-1.5,6.4,2.7,3.4,.95,.73,1.17,4.5,1.9,.2],
   [-1,-.6,-.1,7.1,2.4,4.2,.74,1.04,.79,.4,3.2,3.4],
   [.8,.8,.5,5.9,2.9,4.4,1.08,.88,.69,2.1,5.3,4.2],
   [0,-.7,1.6,7.1,2.3,3.2,.81,1.17,.91,5.5,4.0,5.3],
   [-.3,.3,-1.2,6.7,2.7,3.9,.93,.81,1.08,3.6,.8,2.5]
  ];
  function sample(c,t){const a=c.profile;return [a[0]+a[3]*Math.sin(t*a[6]+a[9]),a[1]+a[4]*Math.sin(t*a[7]+a[10]),a[2]+a[5]*Math.sin(t*a[8]+a[11])];}
  function location(c,t=c.t){const p=sample(c,t);if(c.flight.entering && c.flight.age < 8){const age=c.flight.age-(c.t-t)/.18;const u=clamp(age/1.5,0,1),s=u*u*(3-2*u);return [(-12)*(1-s)+p[0]*s,5*(1-s)+p[1]*s,5*(1-s)+p[2]*s];}return p;}
  function createComet(summary, flight) {
    const stable = [...summary.id].reduce((hash, char) => (Math.imul(hash,31) + char.charCodeAt(0)) >>> 0, 7);
    const profile = motionProfiles[stable % motionProfiles.length].slice();
    profile[9] += stable % 23 * .21;
    profile[10] += stable % 17 * .17;
    profile[11] += stable % 19 * .19;
    const comet = {
      id: summary.id, flight, profile, phase: (stable % 100) * .031,
      t: 0, size: .35 + stable % 3 * .03, look: L.get(L.resolve(summary)), position: vec(), projected: null
    };
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cf-hit cursor-interaction';
    button.dataset.comet = comet.id;
    button.dataset.appearance = comet.look.id;
    button.style.setProperty('--comet-tone', L.css(comet.look.near));
    button.setAttribute('aria-label', summary.date + ' ' + summary.time + ' ' + summary.title + '，展开生活回忆');
    button.innerHTML = `<span class="cf-hit-name">${esc(summary.title)}<small>${esc(summary.date.slice(5))} · ${esc(summary.time)}</small></span>`;
    layer.append(button);
    comet.button = button;
    return comet;
  }

  function syncFlights() {
    const visible = [...rotation.active.keys()];
    if (state.selected && !rotation.active.has(state.selected)) {
      if (visible.length === C.FLIGHT_LIMIT) visible.pop();
      visible.push(state.selected);
    }
    for (let i = comets.length - 1; i >= 0; i--) {
      if (visible.includes(comets[i].id)) continue;
      const [leaving] = comets.splice(i, 1);
      leaving.button.remove();
    }
    for (const id of visible) {
      if (!comets.some(comet => comet.id === id)) {
        comets.push(createComet(byId.get(id), rotation.active.get(id) || staticFlight));
      }
    }
    const count = q('[data-cf-count]');
    const text = '空中 ' + comets.length + ' 颗 · 共 ' + entries.length + ' 颗';
    if (count.textContent !== text) count.textContent = text;
  }

  function opacity(comet) {
    return state.selected === comet.id ? 1 : C.flightOpacity(comet.flight);
  }

  syncFlights();
  function cameraBasis(){const cp=Math.cos(camera.pitch);camera.eye=add(camera.target,[Math.sin(camera.yaw)*cp*camera.distance,Math.sin(camera.pitch)*camera.distance,Math.cos(camera.yaw)*cp*camera.distance]);camera.forward=norm(sub(camera.target,camera.eye));camera.right=norm(cross(camera.forward,[0,1,0]));camera.up=norm(cross(camera.right,camera.forward));camera.aspect=width/height;}
  function project(p){const v=sub(p,camera.eye),z=dot(v,camera.forward);if(z<.5)return null;return {x:width*.5+dot(v,camera.right)*camera.factor/z*height*.5,y:height*.5-dot(v,camera.up)*camera.factor/z*height*.5,z,scale:camera.factor/z*height*.5};}
  const starData=[],starColors=[];let seed=1979;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<160;i++){const v=norm([random()*2-1,random()*2-1,random()*2-1]),r=48+random()*36;starData.push(...mul(v,r));const b=.38+random()*.5;starColors.push(b*.72,b*.84,b,.5+random()*.25);}
  // A luminous coma replaces the faceted nucleus. All marks retain world-space depth.
  const capacity=C.FLIGHT_LIMIT,segments=36,tailPos=new Float32Array(capacity*segments*6*3*3),tailColor=new Float32Array(capacity*segments*6*3*4),tailEdge=new Float32Array(capacity*segments*6*3),haloPos=new Float32Array(capacity*3*3),haloColor=new Float32Array(capacity*3*4),haloSizes=new Float32Array(capacity*3),dustPos=new Float32Array(capacity*9*3),dustColor=new Float32Array(capacity*9*4),dustSizes=new Float32Array(capacity*9);
  let tailCount=0,dustCount=0;
  const tailSpan=c=>(.96+(comets.indexOf(c)%3)*.10)*state.tail*c.look.span;
  function tailPosition(c,u,span){const behind=location(c,c.t-span),length=clamp(Math.hypot(...sub(c.position,behind)),3,7.2)*c.look.span,direction=norm(sub(c.position,location(c,c.t-.03))),straight=add(c.position,mul(direction,-length*u)),past=location(c,c.t-u*span);return add(add(mul(straight,1-c.look.curve*u),mul(past,c.look.curve*u)),mul(camera.up,Math.sin(u*Math.PI)*c.look.curve*.55));}
  const beamColor=(c,layer,u)=>L.color(c.look,layer,u),beamWidth=(c,layer,u)=>L.width(c.look,layer,u);
  const layerPosition=(c,layer,u,span)=>add(tailPosition(c,u,span),mul(camera.up,L.offset(c.look,layer,u)));
  function dustPosition(c,j,span){const u=(j+.8)/(c.look.dust+1),p=tailPosition(c,u,span);p[0]+=.04*Math.sin(j*5.3);p[1]+=(c.look.id==='amber'?.12:.05)*Math.cos(j*3.7);return {u,p};}
  function vertex(pos,col,p,color,index){pos.set(p,index*3);col.set(color,index*4);}
  function buildGeometry(){tailCount=dustCount=0;
   for(let ci=0;ci<comets.length;ci++){const c=comets[ci];c.t=c.phase+c.flight.age*.18;c.position=location(c);const selected=state.selected===c.id,fade=opacity(c);
    const halos=[{color:c.look.far,alpha:selected?.43:.35,size:9.5*c.look.halo},{color:c.look.near,alpha:.82,size:3.5*c.look.halo},{color:c.look.core,alpha:1,size:1.05}];
    halos.forEach((h,k)=>{const index=ci*3+k;haloPos.set(c.position,index*3);haloColor.set([...h.color,h.alpha*state.glow*fade],index*4);haloSizes[index]=c.size*h.size;});
    const span=tailSpan(c);
    for(let layerIndex=0;layerIndex<3;layerIndex++)for(let j=0;j<segments;j++){
     const u=j/segments,v=(j+1)/segments,a=layerPosition(c,layerIndex,u,span),b=layerPosition(c,layerIndex,v,span),direction=norm(sub(a,b)),side=norm(cross(direction,camera.forward));
     const w0=beamWidth(c,layerIndex,u),w1=beamWidth(c,layerIndex,v);
     const a0=add(a,mul(side,w0)),a1=add(a,mul(side,-w0)),b0=add(b,mul(side,w1)),b1=add(b,mul(side,-w1));
     const alpha=(layerIndex===0?.42:layerIndex===1?.72:.45)*state.glow*fade*(selected?1.12:1),col0=[...beamColor(c,layerIndex,u),alpha*Math.pow(1-u,.92)],col1=[...beamColor(c,layerIndex,v),alpha*Math.pow(1-v,.92)];
     for(const [p,col,edge]of [[a0,col0,1],[a1,col0,-1],[b0,col1,1],[a1,col0,-1],[b1,col1,-1],[b0,col1,1]]){tailEdge[tailCount]=edge;vertex(tailPos,tailColor,p,col,tailCount++);}
    }
    for(let j=0;j<c.look.dust;j++){const {u,p}=dustPosition(c,j,span);dustPos.set(p,dustCount*3);dustColor.set([...beamColor(c,1,u),(c.look.id==='amber'?.22:.07)*Math.pow(1-u,1.5)*state.glow*fade],dustCount*4);dustSizes[dustCount]=(c.look.id==='amber'?.045:.03)+(j%3)*.009;dustCount++;}
   }
  }
  const buffers=[],programs=[];let tailProgram,pointProgram,starBuffer,starColorBuffer,tailBuffer,tailColorBuffer,tailEdgeBuffer,haloBuffer,haloColorBuffer,haloSizeBuffer,dustBuffer,dustColorBuffer,dustSizeBuffer,starSizesBuffer;
  if(gl){
   const transform=`uniform vec3 uEye,uRight,uUp,uForward;uniform float uFactor,uAspect,uPixelHeight;vec4 cameraProjection(vec3 p){vec3 v=p-uEye;float z=dot(v,uForward);return vec4(dot(v,uRight)*uFactor/uAspect,dot(v,uUp)*uFactor,(120.5/119.5)*z-120.0/119.5,z);}`;
   function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
   function program(vs,fs){const v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs),p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));programs.push(p);return {p,position:gl.getAttribLocation(p,'aPosition'),color:gl.getAttribLocation(p,'aColor'),size:gl.getAttribLocation(p,'aSize'),edge:gl.getAttribLocation(p,'aAcross'),uniforms:Object.fromEntries(['uEye','uRight','uUp','uForward','uFactor','uAspect','uPixelHeight','uStar'].map(n=>[n,gl.getUniformLocation(p,n)]))};}
   tailProgram=program(`attribute vec3 aPosition;attribute vec4 aColor;attribute float aAcross;varying vec4 vColor;varying mediump float vAcross;${transform}void main(){gl_Position=cameraProjection(aPosition);vColor=aColor;vAcross=aAcross;}`,`precision mediump float;varying vec4 vColor;varying mediump float vAcross;void main(){float x=abs(vAcross);float edge=exp(-1.8*x*x)*(1.0-smoothstep(0.66,1.0,x));gl_FragColor=vec4(vColor.rgb,vColor.a*edge);}`);
   pointProgram=program(`attribute vec3 aPosition;attribute vec4 aColor;attribute float aSize;varying vec4 vColor;${transform}uniform mediump float uStar;void main(){vec4 p=cameraProjection(aPosition);gl_Position=p;gl_PointSize=uStar>0.5?aSize:clamp(aSize*uFactor*uPixelHeight/max(p.w,0.5),1.0,200.0);vColor=aColor;}`,`precision mediump float;varying vec4 vColor;uniform mediump float uStar;void main(){float r=length(gl_PointCoord-0.5)*2.0;if(r>1.0)discard;float light=uStar>0.5?pow(max(0.0,1.0-r),1.4):exp(-r*r*7.0)*pow(1.0-r,0.4);gl_FragColor=vec4(vColor.rgb,light*vColor.a);}`);
   function buffer(data,usage=gl.DYNAMIC_DRAW){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,usage);buffers.push(b);return b;}
   starBuffer=buffer(new Float32Array(starData),gl.STATIC_DRAW);starColorBuffer=buffer(new Float32Array(starColors),gl.STATIC_DRAW);starSizesBuffer=buffer(new Float32Array(Array.from({length:starData.length/3},(_,i)=>i%11===0?3:1.8)),gl.STATIC_DRAW);
   tailBuffer=buffer(tailPos);tailColorBuffer=buffer(tailColor);tailEdgeBuffer=buffer(tailEdge);haloBuffer=buffer(haloPos);haloColorBuffer=buffer(haloColor);haloSizeBuffer=buffer(haloSizes);dustBuffer=buffer(dustPos);dustColorBuffer=buffer(dustColor);dustSizeBuffer=buffer(dustSizes);
   gl.clearColor(0,0,0,0);gl.depthFunc(gl.LEQUAL);
  }
  function uniforms(pr){gl.useProgram(pr.p);for(let i=0;i<3;i++)gl.disableVertexAttribArray(i);gl.uniform3fv(pr.uniforms.uEye,camera.eye);gl.uniform3fv(pr.uniforms.uRight,camera.right);gl.uniform3fv(pr.uniforms.uUp,camera.up);gl.uniform3fv(pr.uniforms.uForward,camera.forward);gl.uniform1f(pr.uniforms.uFactor,camera.factor);gl.uniform1f(pr.uniforms.uAspect,camera.aspect);gl.uniform1f(pr.uniforms.uPixelHeight,canvas.height*.5);}
  function attribute(buffer,location,size,data){if(location<0)return;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);if(data)gl.bufferSubData(gl.ARRAY_BUFFER,0,data);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,size,gl.FLOAT,false,0,0);}
  function drawTail(){uniforms(tailProgram);attribute(tailBuffer,tailProgram.position,3,tailPos);attribute(tailColorBuffer,tailProgram.color,4,tailColor);attribute(tailEdgeBuffer,tailProgram.edge,1,tailEdge);gl.drawArrays(gl.TRIANGLES,0,tailCount);}
  function points(pos,color,size,count,pb,cb,sb,star=false){uniforms(pointProgram);attribute(pb,pointProgram.position,3,pos);attribute(cb,pointProgram.color,4,color);attribute(sb,pointProgram.size,1,size);gl.uniform1f(pointProgram.uniforms.uStar,star?1:0);gl.drawArrays(gl.POINTS,0,count);}
  function drawGL(){gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);points(null,null,null,starData.length/3,starBuffer,starColorBuffer,starSizesBuffer,true);
   gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);drawTail();points(haloPos,haloColor,haloSizes,comets.length*3,haloBuffer,haloColorBuffer,haloSizeBuffer);points(dustPos,dustColor,dustSizes,dustCount,dustBuffer,dustColorBuffer,dustSizeBuffer);gl.depthMask(true);
  }
  function drawCPU(){ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
   for(let i=0;i<starData.length;i+=3){const p=project(starData.slice(i,i+3));if(!p)continue;ctx.fillStyle='rgba(177,202,244,.45)';ctx.fillRect(p.x,p.y,i%33===0?1.6:1,1);}
   ctx.globalCompositeOperation='lighter';
   const ordered=comets.slice().sort((a,b)=>(project(b.position)?.z||0)-(project(a.position)?.z||0));
   for(const c of ordered){const head=project(c.position);if(!head)continue;const span=tailSpan(c),selected=state.selected===c.id,fade=opacity(c);
    for(let layer=0;layer<3;layer++){const samples=Array.from({length:segments+1},(_,j)=>project(layerPosition(c,layer,j/segments,span)));if(samples.some(p=>!p))continue;const end=samples[samples.length-1],gradient=ctx.createLinearGradient(head.x,head.y,end.x,end.y),alpha=(layer===0?.28:layer===1?.60:.45)*state.glow*fade*(selected?1.12:1);for(const u of [0,.25,.6,1])gradient.addColorStop(u,L.css(beamColor(c,layer,u),alpha*Math.pow(1-u,1.18)));
     const right=[],left=[];for(let j=0;j<samples.length;j++){const p=samples[j],other=samples[j===segments?j-1:j+1],dx=p.x-other.x,dy=p.y-other.y,len=Math.hypot(dx,dy)||1,u=j/segments,w=beamWidth(c,layer,u)*p.scale;right.push({x:p.x-dy/len*w,y:p.y+dx/len*w});left.push({x:p.x+dy/len*w,y:p.y-dx/len*w});}
     ctx.fillStyle=gradient;ctx.shadowColor=L.css(c.look.near,.3*fade);ctx.shadowBlur=layer===0?10:3;ctx.beginPath();ctx.moveTo(right[0].x,right[0].y);right.slice(1).forEach(p=>ctx.lineTo(p.x,p.y));left.reverse().forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();ctx.fill();
    }
    ctx.shadowBlur=0;for(let j=0;j<c.look.dust;j++){const {u,p:world}=dustPosition(c,j,span),p=project(world);if(!p)continue;ctx.fillStyle=L.css(beamColor(c,1,u),(c.look.id==='amber'?.55:.20)*Math.pow(1-u,1.5)*fade);ctx.beginPath();ctx.arc(p.x,p.y,(c.look.id==='amber'?.045:.03)*p.scale,0,Math.PI*2);ctx.fill();}
    const radius=c.size*4.75*head.scale*c.look.halo,g=ctx.createRadialGradient(head.x,head.y,0,head.x,head.y,radius);g.addColorStop(0,L.css(c.look.core,fade));g.addColorStop(.045,L.css(c.look.core,.96*fade));g.addColorStop(.12,L.css(c.look.near,.65*fade));g.addColorStop(.38,L.css(c.look.far,(selected?.20:.16)*fade));g.addColorStop(1,L.css(c.look.far,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(head.x,head.y,radius,0,Math.PI*2);ctx.fill();
   }
   ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;
  }
  function updateHitTargets(){const candidates=[];for(const c of comets){const p=project(c.position);c.projected=p;const fade=opacity(c);c.button.style.opacity=String(fade);const visible=fade>.15&&p&&p.x>24&&p.x<width-24&&p.y>75&&p.y<height-70;c.button.hidden=!visible;if(!visible)continue;c.button.style.left=p.x+'px';c.button.style.top=p.y+'px';c.button.setAttribute('aria-pressed',String(state.selected===c.id));c.button.querySelector('.cf-hit-name').classList.remove('cf-label-visible');candidates.push(c);}
   candidates.sort((a,b)=>(state.hovered===b.id?100:state.selected===b.id?90:0)-(state.hovered===a.id?100:state.selected===a.id?90:0)||a.projected.z-b.projected.z);const occupied=[];for(const c of candidates){const p=c.projected,box={x:clamp(p.x-77,5,width-159),y:p.y+28,w:154,h:40},forced=state.selected===c.id||state.hovered===c.id;const fits=box.y+box.h<height-46&&!occupied.some(b=>box.x<b.x+b.w+8&&box.x+box.w+8>b.x&&box.y<b.y+b.h+8&&box.y+box.h+8>b.y);if((state.labels&&occupied.length<3&&fits)||forced){const label=c.button.querySelector('.cf-hit-name');label.classList.add('cf-label-visible');label.style.left=(box.x-p.x+77+22)+'px';occupied.push(box);}}
  }
  function draw(){if(state.disposed)return;cameraBasis();buildGeometry();if(gl)drawGL();else if(ctx)drawCPU();updateHitTargets();frameCount++;}
  function needsFrame(){return state.visible&&!document.hidden&&!state.disposed&&((entries.length&&state.playing&&!state.selected)||Math.hypot(...sub(camera.wanted,camera.target))>.003);}
  function frame(now){raf=0;if(!state.visible||document.hidden||state.disposed){lastTick=0;return;}if(now-lastDraw<(gl?32:44)){if(needsFrame())raf=requestAnimationFrame(frame);return;}const dt=lastTick?Math.min((now-lastTick)/1000,.08):.033;lastTick=lastDraw=now;
   if (state.playing && !state.selected) {
     rotation.advance(dt, state.hovered);
     syncFlights();
   }
   const delta=sub(camera.wanted,camera.target);if(Math.hypot(...delta)>.003)camera.target=add(camera.target,mul(delta,.16));else camera.target=camera.wanted.slice();draw();if(needsFrame())raf=requestAnimationFrame(frame);else lastTick=0;
  }
  function requestDraw(){if(state.disposed)return;draw();if(needsFrame()&&!raf){lastTick=0;raf=requestAnimationFrame(frame);}}
  function suspend(){if(raf)cancelAnimationFrame(raf);raf=0;lastTick=0;}
  function syncUI() {
    q('[data-cf-status]').textContent = state.selected ? '停泊 · 正在回想' :
      !entries.length ? '星空暂无记录' : !state.playing ? '飞行已暂停' :
      state.hovered ? '指向彗星已停泊' : '自由飞行中';
    const play = q('[data-cf-action="play"]');
    play.disabled = !entries.length;
    play.textContent = state.selected ? '继续飞行' : state.playing ? '暂停飞行' : '开始飞行';
    play.setAttribute('aria-pressed', String(!state.playing || !!state.selected));
    q('.cf-layout').classList.toggle('cf-has-selection', !!state.selected);
    list.hidden = !state.list;
    listButton.setAttribute('aria-expanded', String(state.list));
  }
  function renderList() {
    if (!state.list) return;
    if (renderedListPage !== listPage) {
      const perPage = 60;
      const pageCount = Math.ceil(entries.length / perPage);
      let lastDate = '';
      list.innerHTML = entries.slice(listPage * perPage, (listPage + 1) * perPage).map(entry => {
        const heading = entry.date === lastDate ? '' : `<h3>${esc(entry.date)}</h3>`;
        lastDate = entry.date;
        return heading + `<button type="button" class="cursor-interaction" data-cf-select="${esc(entry.id)}"><time>${esc(entry.time)}</time><span>${esc(entry.title)}</span></button>`;
      }).join('');
      if (pageCount > 1) {
        list.insertAdjacentHTML('beforeend', `<div class="cf-list-pages"><button type="button" data-cf-action="list-prev" ${listPage ? '' : 'disabled'}>上一页</button><span>${listPage + 1} / ${pageCount}</span><button type="button" data-cf-action="list-next" ${listPage + 1 < pageCount ? '' : 'disabled'}>下一页</button></div>`);
      }
      renderedListPage = listPage;
    }
    list.querySelectorAll('[data-cf-select]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.cfSelect === state.selected));
    });
  }
  function renderDetail() {
    detail.hidden = !state.selected;
    if (!state.selected) {
      detail.replaceChildren();
      return;
    }
    if (!openedRecord) {
      detail.innerHTML = `<p role="status">${esc(selectionError || '正在打开回忆…')}</p><button type="button" data-cf-action="close">返回星空</button>`;
      return;
    }
    const record = openedRecord, look = L.get(record.appearance);
    detail.innerHTML=`<div class="cf-detail-header"><span class="cf-tag">${esc(record.tag || '生活片段')}</span><span class="cf-small">${esc(record.date)} · ${esc(record.time)}</span></div><h2>${esc(record.title)}</h2><p class="cf-look-caption"><i style="background:${L.css(look.near)}" aria-hidden="true"></i>${look.name} · ${look.description.split(' · ')[0]}</p><p class="cf-context">${esc(record.context)}</p><div class="cf-recall">${state.revealed?`<div class="cf-eyebrow">YOUR EVERYDAY ENGLISH</div><div class="cf-english">${esc(record.english)}</div><div class="cf-meaning">${esc(record.meaning)}</div>`:'这一刻，英文可以怎么说？'}<button type="button" class="cf-reveal cursor-interaction" data-cf-action="reveal">${state.revealed?'收起英文，再想一次':'想一想，再展开英文 ↗'}</button></div><div class="cf-detail-footer"><div><button type="button" data-cf-action="edit">编辑</button> <button type="button" data-cf-action="remove">删除</button></div><button type="button" class="cursor-interaction" data-cf-action="close">返回星空</button></div>`;}
  async function select(id, source) {
    if (!byId.has(id)) return;
    const token = ++selectionVersion;
    returnFocus = source;
    state.selected = id;
    state.hovered = null;
    state.revealed = false;
    openedRecord = null;
    selectionError = '';
    syncFlights();
    const focus = comets.find(comet => comet.id === id);
    focus.t = focus.phase + focus.flight.age * .18;
    camera.wanted = location(focus);
    syncUI();
    renderList();
    renderDetail();
    requestDraw();
    if (source?.matches('[data-cf-select]')) detail.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    try {
      const record = await callbacks.read(id);
      if (state.disposed || token !== selectionVersion) return;
      openedRecord = record || null;
      if (!record) selectionError = '这颗彗星已不存在。';
    } catch {
      if (state.disposed || token !== selectionVersion) return;
      selectionError = '这颗彗星暂时无法读取。';
    }
    renderDetail();
  }

  function closeSelection() {
    selectionVersion++;
    state.selected = null;
    state.revealed = false;
    state.hovered = null;
    openedRecord = null;
    selectionError = '';
    camera.wanted = vec();
    syncFlights();
    syncUI();
    renderList();
    renderDetail();
    requestDraw();
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  }
  function message(text){clearTimeout(messageTimer);const element=q('[data-cf-message]');element.textContent=text;element.hidden=false;messageTimer=setTimeout(()=>{element.hidden=true;},2400);}
  function resetCamera(){camera.yaw=.24;camera.pitch=.13;camera.distance=20;camera.target=vec();camera.wanted=state.selected?comets.find(c=>c.id===state.selected).position.slice():vec();requestDraw();}
  root.addEventListener('click', event => {
    const item = event.target.closest('[data-cf-select]');
    if (item) {
      select(item.dataset.cfSelect, item);
      return;
    }
    const action = event.target.closest('[data-cf-action]')?.dataset.cfAction;
    if (action === 'play') {
      if (state.selected) {
        state.playing = true;
        closeSelection();
      } else {
        state.playing = !state.playing;
        if (!state.playing) suspend();
        syncUI();
        requestDraw();
      }
    } else if (action === 'reset') resetCamera();
    else if (action === 'list') {
      state.list = !state.list;
      syncUI();
      renderList();
    } else if (action === 'list-prev' || action === 'list-next') {
      listPage += action === 'list-prev' ? -1 : 1;
      renderList();
      list.querySelector('[data-cf-select]')?.focus();
    } else if (action === 'zoom-in' || action === 'zoom-out') {
      camera.distance = clamp(camera.distance * (action === 'zoom-in' ? .88 : 1.13), 14, 34);
      requestDraw();
    } else if (action === 'reveal' && openedRecord) {
      state.revealed = !state.revealed;
      renderDetail();
      detail.querySelector('[data-cf-action="reveal"]').focus({ preventScroll: true });
    } else if (action === 'close') closeSelection();
    else if ((action === 'edit' || action === 'remove') && openedRecord) callbacks[action]?.(openedRecord);
  });
  layer.addEventListener('click',event=>{const hit=event.target.closest('[data-comet]');if(hit&&event.detail===0)select(hit.dataset.comet, hit);});
  const escapeKey=event=>{if(event.key==='Escape'&&state.selected&&(root.contains(document.activeElement)||document.activeElement===document.body)){event.preventDefault();closeSelection();}};
  document.addEventListener('keydown',escapeKey);
  layer.addEventListener('pointerover',event=>{if(drag||event.pointerType==='touch')return;const hit=event.target.closest('[data-comet]');if(hit){state.hovered=hit.dataset.comet;syncUI();requestDraw();}});
  layer.addEventListener('pointerout',event=>{const hit=event.target.closest('[data-comet]');if(hit&&hit.dataset.comet===state.hovered&&!hit.contains(event.relatedTarget)){state.hovered=null;syncUI();requestDraw();}});
  layer.addEventListener('focusin',event=>{const hit=event.target.closest('[data-comet]');if(hit){state.hovered=hit.dataset.comet;syncUI();requestDraw();}});
  layer.addEventListener('focusout',()=>{state.hovered=null;syncUI();requestDraw();});
  const pointerDown=event=>{const control=event.target.closest('button,a,input,textarea,select,summary,[role="button"],[contenteditable]');if(control&&!control.matches('[data-comet]'))return;if(event.button!==0)return;pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});if(pointers.size===2){const a=[...pointers.values()];pinch=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(drag)drag.moved=true;return;}const hit=event.target.closest('[data-comet]');drag={id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,hit:hit?.dataset.comet||null,moved:false};state.hovered=null;space.classList.add('cf-dragging');space.setPointerCapture(event.pointerId);};
  const pointerMove=event=>{if(!pointers.has(event.pointerId))return;pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});if(pointers.size===2){const a=[...pointers.values()],distance=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch>0)camera.distance=clamp(camera.distance*pinch/Math.max(1,distance),14,34);pinch=distance;requestDraw();return;}if(!drag||drag.id!==event.pointerId)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;drag.moved=drag.moved||Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>4;if(drag.moved){camera.yaw-=dx*.006;camera.pitch=clamp(camera.pitch+dy*.005,-.9,.9);requestDraw();}drag.x=event.clientX;drag.y=event.clientY;};
  const pointerUp=event=>{pointers.delete(event.pointerId);pinch=0;if(!drag||drag.id!==event.pointerId)return;const ended=drag;drag=null;space.classList.remove('cf-dragging');if(space.hasPointerCapture(event.pointerId))space.releasePointerCapture(event.pointerId);if(!ended.moved&&ended.hit)select(ended.hit,comets.find(c=>c.id===ended.hit)?.button);else{syncUI();requestDraw();}};
  space.addEventListener('pointerdown',pointerDown);space.addEventListener('pointermove',pointerMove);space.addEventListener('pointerup',pointerUp);space.addEventListener('pointercancel',event=>{pointers.delete(event.pointerId);drag=null;state.hovered=null;space.classList.remove('cf-dragging');requestDraw();});
  space.addEventListener('wheel',event=>{if(!event.ctrlKey)return;event.preventDefault();camera.distance=clamp(camera.distance*Math.exp(clamp(event.deltaY,-160,160)*.0015),14,34);requestDraw();},{passive:false});
  function resize(){const r=space.getBoundingClientRect();width=Math.max(1,r.width-2);height=Math.max(1,r.height-2);dpr=Math.min(devicePixelRatio||1,gl?1.5:1.25);canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);requestDraw();}
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(space);
  const visibility=()=>{if(document.hidden)suspend();else requestDraw();};document.addEventListener('visibilitychange',visibility);
  const reduceChange=()=>{if(reduced.matches){state.playing=false;suspend();syncUI();requestDraw();}};
  reduced.addEventListener('change',reduceChange);
  const motionObserver = new MutationObserver(() => {
    if (document.body.dataset.motion === 'off') {
      state.playing = false;
      suspend();
      syncUI();
      requestDraw();
    }
  });
  motionObserver.observe(document.body, { attributes: true, attributeFilter: ['data-motion'] });
  const observer=new IntersectionObserver(entries=>{state.visible=entries[0].isIntersecting;if(state.visible)requestDraw();else suspend();},{threshold:0});observer.observe(space);
  function dispose(){if(state.disposed)return;state.disposed=true;window.removeEventListener('pagehide',dispose);suspend();clearTimeout(messageTimer);openedRecord=null;selectionVersion++;resizeObserver.disconnect();observer.disconnect();motionObserver.disconnect();reduced.removeEventListener('change',reduceChange);document.removeEventListener('visibilitychange',visibility);document.removeEventListener('keydown',escapeKey);if(gl){for(const b of buffers)gl.deleteBuffer(b);for(const p of programs)gl.deleteProgram(p);gl.getExtension('WEBGL_lose_context')?.loseContext();}comets.length=0;host.replaceChildren();}
  window.addEventListener('pagehide',dispose,{once:true});
  let beforeEditor=false;
  const api={dispose,editor(open){if(open){beforeEditor=state.playing;state.playing=false;suspend();}else state.playing=beforeEditor;syncUI();requestDraw();},snapshot:()=>({renderMode,cometStyle:'six-luminous-looks',count:comets.length,playing:state.playing,selected:state.selected,hovered:state.hovered,frameCount,scheduled:!!raf,geometry:{tailVertices:tailCount,dustPoints:dustCount,maxComets:capacity,segments},camera:{yaw:camera.yaw,pitch:camera.pitch,distance:camera.distance,target:camera.target.slice()},objects:comets.map(c=>({id:c.id,appearance:c.look.id,near:c.look.near.slice(),far:c.look.far.slice(),tailWidth:c.look.width,tailSpan:c.look.span,fork:c.look.fork,age:c.flight.age,opacity:opacity(c),t:c.t,xyz:c.position.slice(),screen:c.projected?{x:c.projected.x,y:c.projected.y,z:c.projected.z}:null}))})};
  syncUI();resize();reduceChange();
  return api;
 }};
