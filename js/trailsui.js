const TrailsUI=(()=>{
  const {node,button,art}=LifeUI,T=Trails;
  const limits=[8,9,9,15];
  function entry(parent,s,go,side){
    const available=T.routes.filter((r,i)=>T.ready(s,i,side)).length;
    button(parent,'trail-open','山海密徑 · '+(available?'可解謎 '+available+' 處':'完成 '+T.count(s)+' / 4'),()=>go(index(side)));
  }
  function index(side){
    return ({root,s,go})=>{
      const mine=side==='mine';
      const bar=node(root,'div','lf-bar');
      node(bar,'strong','','山海密徑 · '+T.count(s)+' / 4');
      if(side)button(bar,'trail-back',mine?'回洞口':'回碼頭',()=>go(mine?MineUI.view:CoastUI.dock));
      node(root,'p','','把兩地的線索帶回家，白天到礦洞點燈，退潮時到海島碼頭探路。完成兩側可收藏故事，並獲得兩件線索物品各一份。');
      const week=Math.floor(Life.day(s)/7),available=T.routes.map((_,i)=>i).filter(i=>T.page(s,i)===3);
      if(available.length){
        const j=available[Math.floor(week/2)%available.length],mode=week%2?'sea':'mine';
        button(root,'weekly', (s.trailWeek===week?'✓ ':'')+'每週挑戰 · '+T.routes[j].title+(week%2?' 最短航道':' 不用提示點燈'),()=>go(puzzle(j,mode,'week')));
      }
      const grid=node(root,'div','lf-grid two');
      T.routes.forEach((r,i)=>{
        const bits=T.page(s,i),ready=T.unlocked(s,i);
        const card=node(grid,'div','trail-card');
        node(card,'strong','',ready?r.title:'未命名的密徑 '+(i+1));
        for(const loc of ['mine','sea']){
          const it=Life.goods[r[loc]],found=T.known(s,i,loc);
          const line=node(card,'div',found?'trail-found':'');
          art(line,it.code,'ico');
          node(line,'span','',it.name+(bits&T.bit(loc)?' ✓':found?' · 已找到':' · 待尋'));
        }
        if(bits===3){
          button(card,'trail-read',r.mark,()=>go(story(i,side)));
          for(const mode of ['mine','sea'])button(card,'practice-'+mode,mode==='mine'?'練習石燈':'練習航道',()=>go(puzzle(i,mode,'free')));
        }
        else if(!ready)node(card,'small','',(!T.known(s,i,'mine')?Depths.zones[i].name:
          [Coast.routes[0],Coast.routes[1],Coast.routes[3],Coast.routes[4]][i])+'有線索');
        else if(side&&T.ready(s,i,side)){
          const play=button(card,'life-primary',mine?'點亮石燈':'沿潮探路',()=>go(puzzle(i,side)));
          play.dataset.path=i;
        }else node(card,'small','',bits===1?'退潮時到碼頭':bits===2?'白天到礦洞':side==='sea'?'退潮時再出發':'到礦洞或碼頭解謎');
      });
    };
  }
  function story(i,side){
    return ({root,go})=>{
      const r=T.routes[i];
      node(root,'h3','',r.title+' · '+r.mark);
      const scene=node(root,'div','trail-scene');
      MineUI.paint(node(scene,'div'),r.rock);
      CoastUI.paint(node(scene,'div'),r.shore);
      node(root,'p','lf-info',r.tale);
      button(root,'bf-book-link','回山海密徑',()=>go(index(side)));
    };
  }
  function puzzle(i,side,practice){
    const mine=side==='mine',r=T.routes[i],size=mine?3:4;
    // 本次解謎變更留在頁內。儲存失敗可直接再試，關閉前不影響遊戲時間。
    const seed=practice==='week'&&mine?[(Math.floor(Life.day(Game.s)/7)+1)%9]:[];
    let moves=seed.slice(),history=[];
    return ({root,go,save,s,say})=>{
      node(root,'h3','',r.title+' · '+(mine?'回聲石燈':'浮標航道'));
      const grid=node(root,'div','lf-split'),board=node(grid,'div','trail-grid '+side),panel=node(grid,'div','lf-stack');
      if(mine)MineUI.paint(board,r.rock);else CoastUI.paint(board,r.shore);
      node(panel,'p','',mine?'點一盞石燈，它和上下左右的燈會一起切換。試著讓九盞燈全部亮起。':
        '從船的位置上下左右移動，依序經過 ①、②，再到港。避開暗礁，可以走回頭路。');
      const status=node(panel,'strong','trail-status');
      status.setAttribute('role','status');
      const complete=button(panel,'life-primary trail-finish',practice==='week'?'完成本週挑戰':practice?'結束練習':'記下線索 · 1 小時',()=>{
        if(practice){
          if(!(mine?T.lamps(i,moves):T.sail(i,moves))?.solved)return;
          if(practice==='free')return go(index(null),'練習完成，未扣時或發獎。');
          if(!mine&&moves.length>limits[i])return say('超出步數，請退一步或重來。');
          return save(t=>T.page(t,i)===3?{patch:{trailWeek:Math.floor(Life.day(t)/7)}}:null,index(null),'本週挑戰完成，已留下紀念。');
        }
        const both=!!T.page(s,i);
        save(state=>T.finish(state,i,side,moves),both?story(i,side):index(side),
          both?'密徑完成 · '+Life.goods[r.mine].name+'、'+Life.goods[r.sea].name+' 各一份':
          '已記下半頁線索，接著到'+(mine?'海島碼頭':'礦洞')+'。');
      });
      const actions=node(panel,'div','lf-grid two');
      const assist=button(actions,'trail-assist',mine?'提示一步':'退一步',()=>{
        if(mine){
          const k=T.lamps(i,moves).hint;
          if(k!==undefined){cells[k].classList.add('suggest');say('試試第 '+(1+Math.floor(k/3))+' 排第 '+(1+k%3)+' 盞。')}
        }else{moves.pop();paint()}
      });
      button(actions,'trail-reset','重來',()=>{moves=seed.slice();history=[];paint()});
      if(practice==='week'&&mine){assist.hidden=true;assist.disabled=true}
      node(panel,'small','',practice?(practice==='week'?(mine?'不用提示完成。':'限 '+limits[i]+' 步到港。'):'自由練習')+' 不扣時間、不重發獎勵。':'記下線索才扣時。離開後未完成的盤面會重置。');
      button(panel,'trail-list','回密徑',()=>go(index(side)));
      const cells=Array.from({length:size*size},(_,k)=>{
        const cell=button(board,'','',()=>{
          if(mine){history.push(k);moves=moves.includes(k)?moves.filter(x=>x!==k):moves.concat(k)}
          else if(moves.length<48&&T.sail(i,moves).legal(k))moves.push(k);
          paint();
        });
        cell.dataset.step=k;
        return cell;
      });
      // 盤面變動只替換有變動的格子，圖片未到時仍能靠文字及形狀辨認。
      function face(cell,label,code){
        if(cell.dataset.face===label)return;
        cell.dataset.face=label;cell.textContent=label;
        if(!code)return;
        const show=url=>{
          if(!url||!cell.isConnected||cell.dataset.face!==label)return;
          const img=new Image();img.alt='';img.src=url;
          img.onerror=()=>{if(cell.contains(img))cell.textContent=label};
          cell.replaceChildren(img);
        };
        const src=Art.icon(code);
        if(src)show(src);else Art.pic(code).then(show);
      }
      function paint(initial=false){
        if(!initial)say('');
        const q=mine?T.lamps(i,moves):T.sail(i,moves);
        status.textContent=mine?'已亮 '+q.on.filter(Boolean).length+' / 9':
          q.solved?'已到港':moves.length===48?'航程用完，請退一步或重來。':'下一站 · '+['','①','②','港'][q.n];
        if(mine&&Assist.guide)status.textContent+=' · 點燈順序 '+history.slice(-20).map(k=>k+1).join(' › ');
        complete.disabled=!q.solved;
        assist.disabled=mine?practice==='week'||q.solved:!moves.length;
        if(practice==='week'&&!mine)status.textContent+=' · 已走 '+moves.length+' 步';
        cells.forEach((cell,k)=>{
          const pos='第 '+(1+Math.floor(k/size))+' 排第 '+(1+k%size)+' 格';
          let label;
          if(mine){
            cell.className=q.on[k]?'lit':'';
            face(cell,q.on[k]?'✦':'○',q.on[k]?'cave_star':null);
            label=q.on[k]?'亮':'暗';
          }else{
            const mark=q.stops.indexOf(k),stop=mark>=0?['起','①','②','港'][mark]:'';
            label=k===q.pos?'船':q.reefs.includes(k)?'礁':stop||'﹏';
            face(cell,label,label==='船'?'shore_boat':label==='礁'?'river_stones':label==='港'?'shore_anchor':null);
            cell.disabled=!q.legal(k)||moves.length>=48;
            cell.className=k===q.pos?'boat':q.reefs.includes(k)?'reef':mark===q.n?'target':mark>=0&&mark<q.n?'passed':'';
          }
          cell.setAttribute('aria-label',pos+'，'+label);
        });
      }
      paint(true);
    };
  }
  return {entry,index,limits};
})();
