const PilotUI=(()=>{
  const {node,button}=LifeUI,{def,id}=Pilot;
  const answers=['吹口哨回應','舉起船燈'];
  function entry(left,s,go){
    if(!Pilot.ready(s))return node(left,'small','',def.clue);
    const text=Dogs.owned(s,id)?'重溫相遇 · 潮鈴領航犬':s.pierReply===undefined?'岸邊傳來三聲鈴響':'繼續 · 霧裡的領航員';
    button(left,'life-primary pi-open',text,()=>go(story));
  }
  function story({root,s,save,go}){
    const joined=!!Dogs.owned(s,id),choice=s.pierReply,grid=node(root,'div','lf-split');
    const scene=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
    const sea=node(scene,'div','cs-sea pi-beach');
    sea.append(DogUI.thumb(id,120,choice===undefined?0:1));
    node(scene,'strong','',joined?def.name:'海豚灣 · 霧裡的領航員');
    // 初見、當時的回應、母子重逢。回看插圖不重送相遇選擇。
    const route=choice===1?2:1,frames=[0,route,3];
    const labels=['霧裡的領航員','防波堤的口哨聲','霧中的船燈','小海豚回家了'];
    let page=joined?2:choice===undefined?0:1;
    Art.pic('memo_pilot_sea_'+frames[page]).then(async uri=>{
      if(!uri||!sea.isConnected)return;
      const pictures=await Promise.all((joined?frames:[frames[page]]).map(async frame=>{
        const img=new Image();
        img.alt=labels[frame];
        img.src=Art.icon('memo_pilot_sea_'+frame);
        try{await img.decode();return img}catch{return null}
      }));
      if(!sea.isConnected||!pictures[joined?page:0])return;
      sea.replaceChildren(pictures[joined?page:0]);
      if(joined&&pictures.every(Boolean)){
        const next=button(scene,'pi-flip','',()=>{
          page=(page+1)%frames.length;
          sea.replaceChildren(pictures[page]);
          update();
        });
        const update=()=>{next.textContent='看下一張 · '+labels[frames[(page+1)%frames.length]]};
        sea.setAttribute('aria-live','polite');
        update();
      }
    });
    node(side,'p','','海上起了霧。岸邊一隻白狗抖了抖胸前的銅鈴，叮、叮……叮！正是你在海豚灣聽見的曲子。');
    if(choice===undefined&&!joined){
      node(side,'p','','霧中還有一個小小的聲音。白狗急得用爪子拍了拍船舷。');
      answers.forEach((label,i)=>button(side,'pi-reply',label,()=>save(s=>Pilot.act(s,i),story)));
    }else{
      node(side,'p','',choice?'你把船燈舉得高高的。燈光下，一隻小海豚在兩排浮球之間打轉。':'你吹了三聲口哨。白狗循著回音跑向防波堤，堤下有隻迷路的小海豚。');
      node(side,'p','','白狗沿著岸邊一路搖鈴。小海豚跟著鈴聲游出灣口，躍到媽媽身旁。');
      if(joined){
        node(side,'strong','pi-friend','從那天起，牠把莊園當成了家。');
        node(side,'small','',s.party.includes(id)?'正在隨行 · 擅長穩線與尋魚':'正在莊園休息，可從小狗圖鑑編入隊伍。');
      }else{
        node(side,'small','','白狗把牽繩的另一端遞給你。'+(s.party.length>=PARTY.MAX?'隊伍已滿，牠會先回莊園。':''));
        button(side,'life-primary pi-join','一起回莊園',()=>save(s=>Pilot.act(s,'join'),ctx=>{
          World.syncDogs(ctx.s);UI.refresh(ctx.s);story(ctx);
        }));
      }
    }
    button(side,'pi-back','回碼頭',()=>go(CoastUI.dock));
  }
  return {entry};
})();
