const GardenUI=(()=>{
  const {node,button,dog}=LifeUI,G=Garden;
  function flower(box,id){
    const code='garden_flower_'+id;
    if(Art.icon(code))return LifeUI.art(box,code,'gd-flower');
    const f=node(box,'span','gd-flower');
    f.style.setProperty('--petal',['#fffdf5','#f05a5b','#ff9ec2','#ffd33d','#83baf5','#b58aeb'][id]);
    const count=id<3?8:5;
    for(let i=0;i<count;i++)node(f,'i').style.transform='rotate('+360*i/count+'deg)';
    if(id>=3)f.classList.add('pansy');
  }
  function view(sel=-1){
    return function render({root,s,save,go}){
      const g=s.garden||G.empty(),p=g.pending,a=g.beds[sel];
      const locked=i=>p&&(p.a===i||p.b===i);
      const toolbar=node(root,'div','lf-bar');
      node(toolbar,'strong','',Game.clockText()+' · 花圃');
      button(toolbar,'flower-book','花色手冊',()=>go(Studio.flowers));
      button(toolbar,'fw-open','犬飾工坊',()=>go(FineryUI.view()));
      button(toolbar,'gd-hive',s.hive?.age>=2?'蜂箱 · 可採收':'查看蜂箱',()=>go(HiveUI.view));
      if(g.last!==null&&g.seeds[g.last])node(root,'div','lf-info','最近育成 · '+G.name(g.last)+'　庫存 '+g.seeds[g.last]);
      if(p)node(root,'div','lf-info','第 '+(p.a+1)+'、'+(p.b+1)+' 格正在育種。睡一晚後揭曉。');
      const layout=node(root,'div','lf-split'),left=node(layout,'div'),beds=node(left,'div','lf-grid gd-beds');
      const ready=g.beds.map((_,i)=>!locked(i)&&g.beds.some((_,j)=>!locked(j)&&G.pair(g,i,j)));
      g.beds.forEach((b,i)=>{
        const cell=button(beds,'gd-bed','',()=>go(view(i)));
        cell.dataset.bed=i;cell.setAttribute('aria-pressed',String(i===sel));
        if(i===sel)cell.dataset.focus='';
        if(b?.ready)flower(cell,b.id);
        else if(b&&Art.icon('garden_sprout'))LifeUI.art(cell,'garden_sprout','gd-flower');
        else node(cell,'span','gd-sprout',b?'🌱':'＋');
        node(cell,'span','',(i+1)+' '+(b?G.name(b.id):'空地'));
        node(cell,'small','',locked(i)?'育種中':b?(b.ready?'盛開':'明早開花'):'可種植');
        if(s.party.length&&ready[i])cell.classList.add('gd-pair');
      });
      if(s.party.length&&ready.some(Boolean)){
        const tip=node(left,'div','lf-tip');dog(tip,'lf-dog');
        node(tip,'span','','小狗找到了綠框裡能配對的花。');
      }
      const box=node(layout,'div','lf-stack');
      function act(label,op,j,msg,disabled=false){
        if(s.hive&&s.hive.age<3&&['clear','craft'].includes(op)&&Hive.count(s,s.hive.source)){
          const after=G.act(s,op,sel,j);
          if(after&&!Hive.count({garden:after.patch.garden},s.hive.source))label+=' · 今晚將失去蜜源';
        }
        const b=button(box,'gd-'+op,label,()=>save(s=>G.act(s,op,sel,j),view(),msg));
        b.disabled=disabled;b.dataset.option=j;return b;
      }
      if(sel<0){
        node(box,'h3','','選一格開始');
        node(box,'p','','同種花上下或左右相鄰，盛開後可授粉或留種。不同基色會開出混色花。');
        node(box,'small','','雛菊　白 ＋ 紅 → 粉紅\n堇菜　黃 ＋ 藍 → 紫');
        node(box,'small','','盛開的花會吸引偏愛這種顏色的蝴蝶。');
      }else if(!a){
        node(box,'strong','','第 '+(sel+1)+' 格 · 播種 1 小時');
        node(box,'small','','基色種子免費，混色種子來自授粉。');
        const picks=node(box,'div','lf-grid two');
        G.tones.forEach((_,id)=>{
          const b=act(G.name(id)+' '+(id%3===2?'×'+g.seeds[id]:'免費'),'plant',id,'明早就會開花。',id%3===2&&!g.seeds[id]);
          Art.fill(b,'[[garden_flower_'+id+'|]]'+b.textContent);
          picks.append(b);
        });
      }else{
        node(box,'strong','','第 '+(sel+1)+' 格 · '+G.name(a.id));
        if(locked(sel))node(box,'p','','親株保留，明早可以再配對。');
        else{
          let choices=0;
          g.beds.forEach((b,j)=>{
            if(!G.adjacent(sel,j)||!a.ready||!b?.ready||locked(j))return;
            ++choices;
            node(box,'strong','','與第 '+(j+1)+' 格 '+G.name(b.id)+' · 1 小時');
            if(!p&&G.pair(g,sel,j)){
              act('授粉，明早揭曉','cross',j,'已授粉，兩株都會保留。');
              act('留種 · '+G.name(a.id),'keep',j,'明早可取得原色種子。');
            }
            const wreath=a.id%3===2||b.id%3===2;
            const make=act(wreath?'編花圈':'紮花束','craft',j,'已放進背包，兩株明早重新開花。');
            Art.fill(make,LifeUI.iconTag(wreath?'wreath':'posy')+make.textContent);
          });
          node(box,'small','',choices?'剪花後明早重開，今晚無法供蜜。':'等旁邊的花一起盛開，就能配對或做花束。');
          act('移回種子袋','clear',-1,'已收回種子。');
        }
      }
    };
  }
  return {view};
})();
