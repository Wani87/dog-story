const Garden=(()=>{
  const blooms=['雛菊','堇菜'],tones=['白','紅','粉紅','黃','藍','紫'];
  const name=id=>tones[id]+blooms[Math.floor(id/3)];
  const goods={
    posy:{name:'田園花束',price:36,emoji:'💐',code:'garden_posy',from:'在花圃用兩株成熟花紮成。',use:'可交給雜貨商或上架。'},
    wreath:{name:'雙色花圈',price:54,emoji:'🌸',code:'garden_wreath',from:'在花圃用含混色的兩株成熟花編成。',use:'可交給雜貨商或上架。'}
  };
  const empty=()=>({beds:Array(6).fill(null),seeds:Array(6).fill(0),pending:null,last:null});
  const slot=i=>Life.valid(i,5);
  const adjacent=(a,b)=>slot(a)&&slot(b)&&
    Math.abs(a%3-b%3)+Math.abs(Math.floor(a/3)-Math.floor(b/3))===1;
  const same=(a,b)=>Math.floor(a/3)===Math.floor(b/3);
  function pair(g,i,j){
    const a=g.beds[i],b=g.beds[j];
    return adjacent(i,j)&&a?.ready&&b?.ready&&same(a.id,b.id);
  }
  const colors=s=>(s.garden?.beds||[]).filter(b=>b?.ready).map(b=>tones[b.id]);
  function restore(s){
    if(s.garden==null){delete s.garden;return}
    const g=s.garden,p=g.pending;
    if(g.colorsSeen!==undefined)g.colorsSeen=[...new Set((Array.isArray(g.colorsSeen)?g.colorsSeen:[]).filter(slot))];
    if(g.crosses!==undefined)g.crosses=[...new Set((Array.isArray(g.crosses)?g.crosses:[]).filter(x=>typeof x==='string'&&/^[0-5]-[0-5]-[0-5]$/.test(x)))];
    const six=(a,test)=>Array.isArray(a)&&a.length===6&&a.every(test);
    if(!six(g.beds,b=>b===null||slot(b?.id)&&typeof b.ready==='boolean')||
       !six(g.seeds,n=>Life.valid(n))||g.last!==null&&!slot(g.last)||
       p!==null&&(!p||!pair(g,p.a,p.b)||!slot(p.id)||!same(p.id,g.beds[p.a].id)))
      throw Error('花圃資料有誤');
  }
  function act(s,op,i,j){
    if(!Life.daylight(s)||!slot(i))return;
    const old=s.garden||empty(),g={...old,beds:old.beds.slice(),seeds:old.seeds.slice()};
    const a=g.beds[i],b=g.beds[j],p=g.pending,patch={garden:g};
    if(p&&[p.a,p.b].some(k=>k===i||op==='craft'&&k===j))return;
    if(op==='plant'){
      if(a||!slot(j)||(!g.seeds[j]&&j%3===2))return;
      if(g.seeds[j])--g.seeds[j];
      if(g.last===j)g.last=null;
      g.beds[i]={id:j,ready:false};
    }else if(op==='clear'){
      if(!a||g.seeds[a.id]>=1000000)return;
      ++g.seeds[a.id];g.beds[i]=null;
    }else if(op==='cross'||op==='keep'){
      if(p||!pair(g,i,j))return;
      const id=op==='keep'||a.id===b.id?a.id:Math.floor(a.id/3)*3+2;
      if(g.seeds[id]>=999999)return;
      g.pending={a:i,b:j,id};g.last=null;
    }else if(op==='craft'){
      if(!adjacent(i,j)||!a?.ready||!b?.ready)return;
      const key=a.id%3===2||b.id%3===2?'wreath':'posy';
      patch.inventory=Life.stock(s.inventory,{[key]:1});if(!patch.inventory)return;
      for(const k of [i,j])g.beds[k]={...g.beds[k],ready:false};
    }else return;
    return {patch,hours:op==='clear'?0:1};
  }
  function nightly(s){
    const g=s.garden;if(!g)return;
    for(const b of g.beds)if(b){
      b.ready=true;
      if(!g.colorsSeen?.includes(b.id))(g.colorsSeen??=[]).push(b.id);
    }
    if(g.pending){
      const {a,b,id}=g.pending;
      const code=[...[g.beds[a].id,g.beds[b].id].sort(),id].join('-');
      if(!g.crosses?.includes(code))(g.crosses??=[]).push(code);
      if(!g.colorsSeen?.includes(id))(g.colorsSeen??=[]).push(id);
    }
    if(g.pending){g.last=g.pending.id;++g.seeds[g.last];g.pending=null}
  }
  return {goods,name,tones,empty,colors,adjacent,pair,restore,act,nightly};
})();
Life.register(Garden);
