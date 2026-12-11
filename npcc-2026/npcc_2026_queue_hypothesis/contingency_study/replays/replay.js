'use strict';
(async function () {
  const D=JSON.parse(document.getElementById('trajectory').textContent), N=replayNetwork;
  const $=id=>document.getElementById(id);
  const modelLabel=caseDisplay.model?.(D.model) ?? D.model;
  const faultName=D.busNames[D.bus.indexOf(D.faultBus)].trim();
  const heading=modelLabel+' · '+faultName;
  $('title').textContent=heading;
  document.title=heading+' · Fault replay';
  $('mat-file')?.remove();
  document.querySelector('a.back').href='../../../#matlab-cases';
  async function decode(value) {
    const bytes=Uint8Array.from(atob(value),v=>v.charCodeAt(0));
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Int16Array(await new Response(reader).arrayBuffer());
  }
  const [angles,voltage]=await Promise.all([decode(D.angle),decode(D.vm)]);
  const nb=D.bus.length, na=nb+D.gfm.length, last=D.t.length-1;
  if (angles.length!==na*(last+1)||voltage.length!==nb*(last+1)) throw Error('Incomplete trajectory');
  const img=new Image(); img.src=N.map;await img.decode();
  const idx=new Map(D.bus.map((b,i)=>[b,i])), gfm=new Map(D.gfm.map((b,i)=>[b,i]));
  const sync=new Set(D.sync),gfl=new Set(D.gfl),colors=N.palette.map(c=>'rgb('+c.join(',')+')');
  const points=[],byBus=new Map(),buckets=new Map();
  for (let i=0;i<nb;i++) {
    const bus=D.bus[i], host=D.host[i];
    if (!buckets.has(host)) buckets.set(host,[]);
    buckets.get(host).push(bus);
  }
  for (const [host,buses] of buckets) {
    const xy=N.xy[host-1];
    if (!xy) throw Error('Missing host location '+host);
    const h=[xy[0]*1000,xy[1]*674];
    buses.forEach((bus,j)=>{
      const k=idx.get(bus),extra=buses.filter(v=>v!==host), n=extra.indexOf(bus);
      const phi=-Math.PI/2+2*Math.PI*Math.max(0,n)/Math.max(3,extra.length);
      const x=h[0]+(bus===host?0:17*Math.cos(phi)), y=h[1]+(bus===host?0:17*Math.sin(phi));
      const kind=gfm.has(bus)?'gfm':gfl.has(bus)?'gfl':sync.has(bus)?'sync':'bus';
      byBus.set(bus,{x,y});
      points.push({bus,k,x,y,kind,host,internal:false});
      if (kind==='gfm') points.push({bus,k,x,y,kind,host,internal:true});
    });
  }
  points.sort((a,b)=>a.bus-b.bus||a.internal-b.internal);
  const labels={bus:'Bus',sync:'Generator',gfm:'GFM',gfl:'GFL'};
  points.forEach((p,i)=>{
    const name=D.busNames[p.k].trim();
    const detail=p.kind==='gfm'?(p.internal?' · GFM internal angle':' · GFM terminal'):p.kind==='bus'?'':' · '+labels[p.kind];
    $('location').add(new Option(p.bus+' · '+name+detail,i));
  });
  let choice=points.findIndex(p=>p.bus===D.faultBus),frame=0,playing=false,t0=0,p0=0,zoom=1,center=[500,337];
  $('location').value=String(choice);
  function val(i,p,metric) {
    const v=metric==='angle'?angles[i*na+(p.internal?nb+gfm.get(p.bus):p.k)]:voltage[i*nb+p.k];
    return v===-32768?NaN:v/(metric==='angle'?100:10000);
  }
  function mapScale(width,height) {
    return Math.min(width/1000,height/674)*zoom;
  }
  function nearFrame(t) {
    let lo=0,hi=last;
    while(lo<hi){const mid=(lo+hi)>>1;if(D.t[mid]<t)lo=mid+1;else hi=mid}
    return lo>0&&t-D.t[lo-1]<D.t[lo]-t?lo-1:lo;
  }
  function color(v) {
    if(!Number.isFinite(v))return '#b7c0bf';
    const span=Number($('range').value);
    const a=(v+span)/(2*span);
    return colors[Math.max(0,Math.min(256,Math.round(256*a)))];
  }
  function canvas(id){
    const el=$(id),rect=el.getBoundingClientRect(),w=rect.width,h=rect.height,dpr=window.devicePixelRatio||1;
    if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)}
    const ctx=el.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);return {ctx,w,h};
  }
  function map(){
    const {ctx:c,w,h}=canvas('map'),s=mapScale(w,h),pt=points[choice],halt=frame===last&&D.status==='Angle limit';
    c.save();c.translate(w/2,h/2);c.scale(s,s);c.translate(-center[0],-center[1]);
    c.globalAlpha=.65;c.drawImage(img,0,0,1000,674);c.globalAlpha=1;
    const line=(a,b)=>{c.moveTo(a.x,a.y);c.lineTo(b.x,b.y)};
    c.strokeStyle='#708c8b';c.lineWidth=.8/s;c.beginPath();
    for(const [i,j] of N.links[D.model])line(byBus.get(i),byBus.get(j));c.stroke();
    for(const p of points){
      if(p.kind==='gfm'&&!p.internal)continue;
      npccSymbols.draw(c,p.kind,p.x,p.y,.92/Math.sqrt(zoom),color(val(frame,p,'angle')));
    }
    const f=byBus.get(D.faultBus),e=byBus.get(D.toward);
    c.lineWidth=2/s;c.setLineDash([4/s,3/s]);c.strokeStyle='#a94816';c.beginPath();line(f,e);c.stroke();
    c.beginPath();c.arc(f.x,f.y,14/s,0,2*Math.PI);c.stroke();c.setLineDash([]);
    c.font='bold '+(13/s)+'px Segoe UI';c.lineWidth=3/s;c.strokeStyle='white';c.fillStyle='#8d3614';
    c.strokeText('Fault '+D.faultBus,f.x+15/s,f.y-9/s);c.fillText('Fault '+D.faultBus,f.x+15/s,f.y-9/s);
    c.beginPath();c.arc(pt.x,pt.y,10/s,0,2*Math.PI);c.strokeStyle='#183f4d';c.lineWidth=1.4/s;c.stroke();c.restore();
    if(halt){c.fillStyle='rgba(215,218,219,.33)';c.fillRect(0,0,w,h)}
  }
  const signals=[
    {key:'angle',canvas:'angle-trace',readout:'angle-readout',ink:'#007267',units:'°',digits:1},
    {key:'vm',canvas:'vm-trace',readout:'vm-readout',ink:'#38668e',units:' pu',digits:3}
  ];
  const left=45,right=12;
  let tracedChoice=-1;
  function prepareTraces(){
    if(tracedChoice===choice)return;
    tracedChoice=choice;const p=points[choice];
    $('angle-title').textContent=p.internal?'GFM internal voltage angle change':'Bus voltage angle change';
    for(const sig of signals){
      sig.series=D.t.map((_,i)=>val(i,p,sig.key));
      const valid=sig.series.filter(Number.isFinite);
      let lo=valid.length?Math.min(...valid):0,hi=valid.length?Math.max(...valid):1;
      const pad=Math.max((hi-lo)*.11,sig.key==='angle'?1:.01);
      sig.low=lo-pad;sig.high=hi+pad;
    }
  }
  function drawTrace(sig){
    const {ctx:c,w,h}=canvas(sig.canvas),x1=w-right;
    if(w<=left+right||h<14)return;
    const compact=h<87, y0=compact?5:17, y1=h-(compact?15:21);
    const X=t=>left+t/D.endTime*(x1-left),Y=v=>y1-(v-sig.low)/(sig.high-sig.low)*(y1-y0);
    c.fillStyle='#f5e6c6';c.fillRect(X(D.on),y0,Math.max(0,X(Math.min(D.endTime,D.off))-X(D.on)),y1-y0);
    c.font=(compact?'10':'12')+'px Segoe UI';c.fillStyle='#536762';c.textAlign='right';
    const ticks=h<75?2:h<130?3:4;
    for(let i=0;i<ticks;i++){
      const v=sig.low+i*(sig.high-sig.low)/(ticks-1);
      c.beginPath();c.moveTo(left,Y(v));c.lineTo(x1,Y(v));c.strokeStyle='#dfe6e1';c.stroke();
      c.fillText(v.toFixed(sig.key==='angle'?1:(sig.high-sig.low<.06?3:2)),left-5,Y(v)+3);
    }
    c.textAlign='center';
    for(let i=0;i<=4;i++){
      const t=i*D.endTime/4, label=t.toFixed(1)+' s', margin=c.measureText(label).width/2+2;
      c.fillText(label,Math.min(w-margin,Math.max(margin,X(t))),h-4);
    }
    if(!compact){c.fillStyle='#8b6522';c.fillText('Fault',X(D.on),y0-4)}
    c.beginPath();let previous=false;
    for(let i=0;i<sig.series.length;i++){
      const v=sig.series[i];
      if(!Number.isFinite(v)){previous=false;continue}
      const isEvent=i>0&&(Math.abs(D.t[i]-D.on)<1e-7||Math.abs(D.t[i]-D.off)<1e-7);
      if(previous && isEvent && sig.key==='vm'){
        // A topology change produces an instantaneous voltage jump.
        c.lineTo(X(D.t[i]),Y(sig.series[i-1]));c.lineTo(X(D.t[i]),Y(v));
      }else if(previous && !isEvent){
        c.lineTo(X(D.t[i]),Y(v));
      }else{c.moveTo(X(D.t[i]),Y(v))}
      previous=true;
    }
    c.strokeStyle=sig.ink;c.lineWidth=2;c.stroke();
    const x=X(D.t[frame]),v=sig.series[frame];
    c.beginPath();c.moveTo(x,y0);c.lineTo(x,y1);c.lineWidth=1;c.strokeStyle='#47606c';c.stroke();
    if(Number.isFinite(v)){c.beginPath();c.arc(x,Y(v),3,0,Math.PI*2);c.fillStyle=sig.ink;c.fill()}
  }
  function paint(){
    prepareTraces();
    $('time').value=frame;$('clock').value=D.t[frame].toFixed(3)+' s';
    $('phase').textContent=frame===last&&D.status==='Angle limit'?'Angle limit · stopped':frame===last&&D.status==='Numerical stop'?'Numerical stop':D.t[frame]<D.on-1e-8?'Pre-fault':D.t[frame]<D.off-1e-8?'Fault on':'Post-fault';
    $('play').textContent=playing?'❚❚ Pause':'▶ Play';
    $('lo').textContent='−'+$('range').value+'°';$('hi').textContent='+'+$('range').value+'°';
    $('out').disabled=zoom<=1;$('in').disabled=zoom>=4;
    map();
    for(const sig of signals){
      const v=sig.series[frame];
      $(sig.readout).value=Number.isFinite(v)?v.toFixed(sig.digits)+sig.units:'Unavailable';
      drawTrace(sig);
    }
  }
  function stop(){playing=false}
  function seek(t){stop();frame=nearFrame(t);paint()}
  function tick(now){if(!playing)return;const t=p0+(now-t0)/1000*Number($('speed').value);frame=nearFrame(t);if(t>=D.endTime)stop();paint();if(playing)requestAnimationFrame(tick)}
  $('play').onclick=()=>{if(playing){stop();paint();return}if(frame===last)frame=0;playing=true;p0=D.t[frame];t0=performance.now();requestAnimationFrame(tick)};
  $('speed').onchange=()=>{p0=D.t[frame];t0=performance.now()};
  $('time').max=last;$('time').oninput=()=>{stop();frame=+$('time').value;paint()};
  $('onset').onclick=()=>seek(D.on);$('clear').onclick=()=>seek(D.off);$('reset').onclick=()=>seek(0);
  $('clear').disabled=D.off>D.endTime;
  $('location').onchange=()=>{choice=+$('location').value;if(zoom>1)center=[points[choice].x,points[choice].y];paint()};
  $('range').onchange=paint;
  $('in').onclick=()=>{zoom=Math.min(4,zoom*1.5);center=[points[choice].x,points[choice].y];paint()};
  $('out').onclick=()=>{zoom=Math.max(1,zoom/1.5);if(zoom===1)center=[500,337];paint()};
  $('fit').onclick=()=>{zoom=1;center=[500,337];paint()};
  $('map').onclick=e=>{const b=e.target.getBoundingClientRect(),s=mapScale(b.width,b.height);
    const x=(e.clientX-b.left-b.width/2)/s+center[0],y=(e.clientY-b.top-b.height/2)/s+center[1];
    let best=15/s,hit=-1;points.forEach((p,i)=>{const d=Math.hypot(p.x-x,p.y-y);if(d<=best){best=d;hit=i}});
    if(hit>=0){choice=hit;$('location').value=hit;paint()}
  };
  for(const sig of signals){
    $(sig.canvas).onclick=e=>{
      const r=e.currentTarget.getBoundingClientRect();
      seek(Math.max(0,Math.min(1,(e.clientX-r.left-left)/(r.width-left-right)))*D.endTime);
    };
  }
  function present(active){
    document.body.classList.toggle('presenting',active);
    $('present').setAttribute('aria-pressed',String(active));
    $('present').textContent=active?'Exit presentation':'Presentation mode';
    $('present').title=active?'Exit presentation (Esc)':'Toggle presentation mode';
  }
  $('present').onclick=()=>present(!document.body.classList.contains('presenting'));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && document.body.classList.contains('presenting')){
      present(false);
      $('present').focus({preventScroll:true});
    }
  });
  $('subtitle').textContent=caseDisplay.dispatch(D.point)+' · load +'+D.loadGrowthPct.toFixed(2)+'% · IBR generation '+D.ibrSharePct.toFixed(2)+'% · '+D.engine+' · three-phase-to-ground fault';
  const outcome=caseDisplay.stability(D.status);
  $('result').textContent=outcome;
  $('result').className=outcome.toLowerCase();
  const mw=v=>v.toLocaleString('en-US',{maximumFractionDigits:2});
  const busName=b=>D.busNames[idx.get(b)].trim();
  $('sg-mw').textContent=busName(D.sgBus)+' · bus '+D.sgBus+' · '+mw(D.sgMW)+' MW';
  $('queue-detail').hidden=D.queueBus===null;
  if(D.queueBus!==null){
    const host=D.host[idx.get(D.queueBus)],kind=D.gfm.includes(D.queueBus)?'GFM':'GFL';
    $('queue-mw').textContent=busName(host)+' · '+kind+' IBR · bus '+D.queueBus+' · '+mw(D.queueMW)+' MW';
  }
  $('branch').textContent=D.faultBus+' → '+D.toward+', circuit 1';$('duration').textContent=caseDisplay.duration(D.duration_ms,D.on,D.endTime)+' ('+D.cycles+' cycles scheduled)';
  $('rotor').textContent=D.peakRotor.toFixed(1)+'°';$('foot').textContent='Integration step '+(1000*D.step).toFixed(3)+' ms · replay 30 frames/s · reference bus '+D.ref+
    (D.status==='Angle limit'?' · '+D.reason+' reached 180° at '+D.endTime.toFixed(3)+' s (buses '+D.stopBus+' and '+D.peer+')':D.status==='Numerical stop'?' · Numerical stop · '+D.reason+' · last solved sample '+D.endTime.toFixed(3)+' s':' · 180° angle screen');
  $('colorbar').style.background='linear-gradient(to right,'+colors.filter((_,i)=>i%16===0).join(',')+')';
  $('signal-note').textContent='Angle relative to bus '+D.ref+'. Angles hidden below 0.2 pu.';
  const observer=new ResizeObserver(paint);
  for(const id of ['map-wrap','angle-trace','vm-trace'])observer.observe($(id));
  paint();document.body.dataset.ready='true';
})().catch(e=>{document.getElementById('foot').textContent='Unable to load the saved replay. '+e.message;console.error(e)});


