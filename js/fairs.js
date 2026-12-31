// 每月一位村民在廣場值班。只記最近一次參加的日期、選擇與兩種結局是否看過。
const Fairs=(()=>{
  const events=[
    {host:'farmer',name:'春苗野餐會',icon:'garden_posy',
     ask:'長桌上只缺一道紅色的抹醬。找找看，瓶子上有一顆戴綠帽的水果。',
     goods:['strawberry','tomato','starberry'],choices:['搬到花圃旁','留在老樹下'],
     tales:['奶奶用沾了果醬的手指點了點花瓣。第一隻粉蝶就停在那裡。','樹蔭下多擺了一張矮凳。散步回來的孩子說，這是他的專屬座位。']},
    {host:'kid',name:'風車踏青日',icon:'garden_wreath',
     ask:'風車的線斷掉了！哪個東西能拉出一條長長的線？',
     goods:['yarn','butter','egg'],choices:['繫在橋欄','送給訓練師'],
     tales:['風車轉了一夜。小男孩說，橋下的小魚也湊過來看。','訓練師把風車插在終點，連最怕生的小狗都跑完了全程。']},
    {host:'fisher',name:'聽潮涼夜',icon:'coast_shell',
     ask:'今天不喝橘色的。那瓶綠皮紅瓤、帶黑籽的消暑飲料在哪裡？',
     goods:['watermelon','carrot','strawberry'],choices:['沿岸聽浪','坐船邊看星星'],
     tales:['最後一波浪退去，露出了一整排小小的爪印。','伯伯收了釣竿。那晚最大的收穫，是船舷邊一閃一閃的星光。']},
    {host:'trainer',name:'牧犬接力夜',icon:'garden_wear_bow',
     ask:'接力棒藏在獎桌下方。桌上的點心是從大朵黃花取下、帶條紋的種子。',
     goods:['sunflower','pea','corn'],choices:['替起跑的小狗打氣','去終點迎接'],
     tales:['你蹲下來拍了兩下手，最小的選手也抬頭出發了。','一隊小狗衝過彩帶，排好隊等你一隻一隻摸頭。']},
    {host:'lumberjack',name:'楓林烤物市集',icon:'mine_pin',
     ask:'我的攤子賣的是有紫色外皮的金黃長條。幫我把對的樣品放到招牌旁吧。',
     goods:['sweetpotato','radish','pumpkin'],choices:['刻一片楓葉','刻一枚爪印'],
     tales:['晚風吹過，一片真楓葉正好落在你刻的凹槽裡。','隔天來趕集的小狗，把濕爪子也按在木牌上。']},
    {host:'merchant',name:'金穗麵包節',icon:'seed_corn',
     ask:'我想烤金黃的小圓麵包。哪一袋是把一排排黃穀粒磨細做成的？',
     goods:['corn','cheese','pea'],choices:['烤成小太陽','烤成小月亮'],
     tales:['雜貨商在每個小太陽上畫了笑臉，連鬍子也沾滿麵粉。','孩子把兩個彎月拼成一個圓，分了一半給隔壁的爺爺。']},
    {host:'blacksmith',name:'雪夜圍爐會',icon:'mine_ember',
     ask:'熱粥要配青綠蛋殼、橘紅蛋黃的那一味。麻煩你從桌上挑一份。',
     goods:['salted','egg','cabbage'],choices:['分給鏟雪的人','留給守夜的人'],
     tales:['整條街的鏟子同時靠上了牆。今晚大家一起吃完了熱粥。','鐵匠把小鍋留在餘火旁。清晨，爐門上多了一句謝謝。']},
    {host:'mayor',name:'星燈迎歲夜',icon:'coast_bell',
     ask:'藍紫色的果醬藏著星形花萼。找出它，老夫就來點亮今年最後一盞燈。',
     goods:['starberry','strawberry','watermelon'],choices:['照亮廣場','照亮回家的路'],
     tales:['燈下排著八位村民，大家搶著在合照裡挨著你。','白雪映著暖光。你回頭看，整村的人都在門口揮手。']}
  ];
  const current=s=>events[s.month-1];
  const active=s=>s.day>=6&&s.day<=9;
  const done=s=>s.fairs?.[s.month-1]?.year===s.year;
  const ready=s=>active(s)&&!done(s)&&s.hour>=CONFIG.NIGHT_START&&s.hour+1<CONFIG.DAY_END;
  const count=s=>s.fairs?.filter(Boolean).length||0;
  function notice(s){
    const e=current(s);
    return e.name+' · '+(done(s)?'今年已參加':s.day<6?'還有 '+(6-s.day)+' 天':s.day>9?'明年再會':
      ready(s)?'今晚找'+NPCS[e.host].name:s.hour>=21?(s.day===9?'今年已散場':'明晚再來'):'今晚 18 時開場');
  }
  function restore(s){
    if(s.fairs===undefined)return;
    if(!Array.isArray(s.fairs)||s.fairs.length!==events.length||s.fairs.some((v,i)=>v!==null&&
      (!Life.valid(v?.year,s.year)||v.year<1||!Life.valid(v.day,9)||v.day<6||
       v.year===s.year&&(i>=s.month||i===s.month-1&&v.day>s.day)||
       !Life.valid(v.choice,1)||!Life.valid(v.seen,3)||!(v.seen&(1<<v.choice)))))throw Error('村莊節慶紀錄有誤');
  }
  function join(s,inVillage,id,answer,choice){
    if(!inVillage||!ready(s)||id!==s.month-1||answer!==current(s).goods[0]||!Life.valid(choice,1))return;
    const fairs=s.fairs?.slice()||events.map(()=>null);
    fairs[id]={year:s.year,day:s.day,choice,seen:(fairs[id]?.seen||0)|(1<<choice)};
    const inventory=Life.stock(s.inventory,{treat:1});
    if(inventory)return {patch:{inventory,fairs},hours:1};
  }
  return {events,current,active,ready,done,count,notice,join,restore};
})();
Life.register(Fairs);
