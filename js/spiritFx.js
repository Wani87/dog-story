// 特效跟隨世界座標，每隻最多保留 12 個足跡。重用單張透明畫布，不參與點擊或碰撞。
const SpiritFx=(()=>{
  let canvas,ctx,time=0,frame=0;
  const tau=Math.PI*2;
  function hide(){ if(canvas && !canvas.hidden){canvas.hidden=true;canvas.style.display='none';} }
  function ellipse(x,y,w,h,col,angle=0,line=false){
    ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,tau);
    if(line){ctx.strokeStyle=col;ctx.lineWidth=1.25;ctx.stroke();}
    else {ctx.fillStyle=col;ctx.fill();}
  }
  function circle(x,y,r,forest,opacity){
    ctx.save();ctx.translate(x,y);ctx.scale(1,.48);ctx.globalAlpha=opacity;
    const grad=ctx.createRadialGradient(0,0,0,0,0,r);
    grad.addColorStop(0,forest?'#dbff97':'#90f7ff');grad.addColorStop(1,'transparent');
    ellipse(0,0,r,r,grad);
    ctx.strokeStyle=forest?'#ffe18e':'#cbfbff';ctx.lineWidth=2;
    for(let j=0;j<10;j++){
      ctx.rotate(tau/10);
      if(forest){
        ctx.beginPath();ctx.moveTo(0,-r*.36);ctx.lineTo(0,-r*.89);
        for(let i=0;i<3;i++){
          const v=-r*(.4+i*.13);
          ctx.moveTo(-r*.12,v-r*.13);ctx.lineTo(0,v);ctx.lineTo(r*.12,v-r*.13);
        }
        ctx.stroke();
      } else {
        ctx.beginPath();ctx.moveTo(0,-r*.1);
        ctx.bezierCurveTo(-r*.32,-r*.44,-r*.14,-r*.75,0,-r*.93);
        ctx.bezierCurveTo(r*.14,-r*.75,r*.32,-r*.44,0,-r*.1);
        ctx.fillStyle=j%2?'#ffbada':'#fff4d6';ctx.fill();ctx.stroke();
      }
    }
    ellipse(0,0,r,r,ctx.strokeStyle,0,true);ctx.restore();
  }
  function paint(a){
    const p=a.root.position, forest=a.guardian.place==='peak';
    const pos=World.toScreen(p,a.baseH), h=pos.y-pos.top, x=pos.x,y=pos.y;
    const moving=!!a.target, sleeping=a.act?.p==='sleep', run=a.speed>=2.8;
    const drops=a.traces || (a.traces=[]);
    while(drops.length && time-drops[0].t>1.1)drops.shift();
    if(x < -h || y < -h || x>innerWidth+h || y>innerHeight+h)return;
    if(moving && time>(a.nextPrint||0)){
      a.nextPrint=time+(run ? .14:.29);
      drops.push({x:p.x,z:p.z,t:time,run,phase:time*7});
    }
    ctx.save();
    for(const t of drops){
      const q=World.toScreen(t), age=(time-t.t)/1.1;
      ctx.globalAlpha=.9*(1-age);
      if(!forest) ellipse(q.x,q.y,h*(.06+age*.26),h*(.03+age*.12),'#8bfaff',0,true);
      if(t.run){
        const u=q.x+Math.sin(t.phase)*age*h*.5, v=q.y-h*(.23+age*.66-age*age*.57);
        ellipse(u,v,h*.045,h*.093,forest?'#ffce50':'#72ebff',forest?t.phase+age*4:0);
        ellipse(u,v-1,h*.019,h*.032,'#fffadb');
      } else if(forest){
        for(const dir of [-1,1])ellipse(q.x+dir*h*.045,q.y-h*.06,h*.035,h*.078,dir===1?'#81c34a':'#d6ff81',dir*.85);
      }
    }
    if(a.rite>0 || sleeping){
      const k=Math.min(1,a.rite||0);
      circle(x,y,h*(.58+k*.24),forest,k*.30+.23);
    }
    if(!moving && !sleeping){
      for(let j=0;j<5;j++){
        const u=time*1.1+tau*j/5;
        const dx=x+h*.48*Math.cos(u),dy=y-h*(.43+.34*Math.sin(1.6*u+j));
        ctx.globalAlpha=.56+.34*Math.sin(u*3);
        ctx.shadowColor=forest?'#eaff51':'#91f7ff';ctx.shadowBlur=5;
        ellipse(dx,dy,Math.max(1.8,h*.031),Math.max(2,h*(forest ? .032:.066)),forest?'#fcff89':'#ffc7dc',u);
      }
    }
    ctx.restore();
  }
  function draw(dt,actors){
    time+=dt;
    for(const d of Divine.list){ const a=actors[d.id];if(a?.rite>0)a.rite=Math.max(0,a.rite-dt); }
    if(time<frame)return;
    frame=time+1/32;
    if(!canvas){
      canvas=document.createElement('canvas');canvas.id='spirit-fx';
      canvas.style.cssText='position:fixed;inset:0;pointer-events:none';
      document.getElementById('game').append(canvas);ctx=canvas.getContext('2d');
    }
    canvas.hidden=false;canvas.style.display='block';
    if(canvas.width!==innerWidth||canvas.height!==innerHeight){canvas.width=innerWidth;canvas.height=innerHeight;}
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for(const d of Divine.list){const a=actors[d.id];if(a?.root.visible)paint(a);}
  }
  return {draw,hide};
})();
