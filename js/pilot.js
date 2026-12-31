// 領航犬以返航圖鑑解鎖。選擇獨立保存，重遊群島、出售領航鈴都不會失去進度。
const Pilot=(()=>{
  const id='isle_lantern',base=DOG_BY_ID.samoyed_sailor;
  const def={...base,id,name:'潮鈴領航犬',art:'dog_'+id,fallbackId:base.id,storyOnly:true,trigger:'fish',
    clue:'從海豚灣帶回領航鈴，再到碼頭聽聽海上的回音。',stats:{fishBox:.04,fishRarity:.1}};
  DOGS.push(def);DOG_BY_ID[id]=def;WORK[id]={line:.1,fishRarity:.09};
  const ready=s=>s.coast?.book.coast_bell>0&&!s.coast.trip;
  function restore(s){
    if(s.pierReply!==undefined&&(!Life.valid(s.pierReply,1)||!s.coast?.book.coast_bell))throw Error('碼頭回音紀錄有誤');
  }
  function act(s,choice){
    if(!ready(s)||Dogs.owned(s,id))return;
    if(s.pierReply===undefined){
      if(Life.valid(choice,1))return {patch:{pierReply:choice}};
      return;
    }
    if(choice!=='join'||!Life.valid(s.pierReply,1))return;
    const next={...s,dogs:s.dogs.slice(),party:s.party.slice()};
    Dogs.addDog(next,id,{trait:'keen',shiny:false});
    return {patch:{dogs:next.dogs,party:next.party,activeDogId:next.activeDogId}};
  }
  return {id,def,ready,act,restore};
})();
Life.register(Pilot);
