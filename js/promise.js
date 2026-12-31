// 一起種下的約定。舊三章和偏好仍由 TwigStory 管理。
const PromiseBook=(()=>{
  const tales={
  "isle_lantern": {
    "titles": [
      "沉在潮線下的鈴",
      "海灣的回音"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "退潮了，第一次聽見鈴聲的礁石旁露出半截麻繩。牠把濕漉漉的繩頭交給你。",
    "choices": [
      "繫回浮標",
      "掛在船頭"
    ],
    "replies": [
      "潮來時，岸上的孩子也聽見了。",
      "每過一道浪，你們就一起數一聲。"
    ],
    "endings": [
      "繫回浮標的約定還在。此後回港，牠總要聽見岸上答了一聲才肯跳下船。",
      "掛在船頭的約定還在。此後回港，牠總要聽見岸上答了一聲才肯跳下船。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "husky_scarf": {
    "titles": [
      "雪地裡的紅線",
      "冬夜的客人"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "窗外下起雪。牠脖子空空的，紅毛線一路繞到了柴房。",
    "choices": [
      "沿腳印找",
      "坐下聽聽"
    ],
    "replies": [
      "小腳印盡頭，圍巾正裹著一窩熟睡的幼犬。",
      "圍巾底下傳來幾聲細細的呼嚕。"
    ],
    "endings": [
      "沿腳印找的約定還在。你織了條長長的新圍巾。牠只圍一圈，把剩下的鋪在柴房。",
      "坐下聽聽的約定還在。你織了條長長的新圍巾。牠只圍一圈，把剩下的鋪在柴房。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "corgi_straw": {
    "titles": [
      "第一畦菜",
      "草帽值班表"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "牠把草帽倒扣在最小的菜苗上，帽簷剛好遮住了烈日。",
    "choices": [
      "搭一座葉棚",
      "挪到樹蔭下"
    ],
    "replies": [
      "牠叼來兩根一樣高的細枝，做棚腳。",
      "你捧著根邊的泥，牠替你探路。"
    ],
    "endings": [
      "搭一座葉棚的約定還在。菜苗展開新葉的那天，草帽裡盛滿了牠替你挑的小番茄。",
      "挪到樹蔭下的約定還在。菜苗展開新葉的那天，草帽裡盛滿了牠替你挑的小番茄。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "deer_forest": {
    "titles": [
      "霧中的岔路",
      "深林的守望"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "舊路牌倒在青苔裡，蹄印在岔路口繞了一圈又一圈。",
    "choices": [
      "刻下葉形",
      "留一串風鈴"
    ],
    "replies": [
      "你拓下最寬的一片葉，尖端指向山下。",
      "牠試著用角碰了碰，霧中響起清脆的和音。"
    ],
    "endings": [
      "刻下葉形的約定還在。天亮時，一行小蹄印沿著你們的記號安全下了山。",
      "留一串風鈴的約定還在。天亮時，一行小蹄印沿著你們的記號安全下了山。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "samoyed_sailor": {
    "titles": [
      "兩張船票",
      "迎風的白帆"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "牠把遠行的行李攤開，唯獨那條藍領巾遲遲沒收好。",
    "choices": [
      "做成信旗",
      "包起乾糧"
    ],
    "replies": [
      "藍色小旗一升，碼頭那頭傳來領航鈴聲。",
      "領航犬嗅了嗅包裹，推來兩隻小碗。"
    ],
    "endings": [
      "做成信旗的約定還在。白帆鼓起時，牠還留著一個靠窗的位置給你。",
      "包起乾糧的約定還在。白帆鼓起時，牠還留著一個靠窗的位置給你。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "moon_dog": {
    "titles": [
      "睡不著的月亮",
      "半扇窗"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "滿月照在地板上，小狗們睜著眼，誰也不願先睡。",
    "choices": [
      "輕聲唱歌",
      "把手借給牠"
    ],
    "replies": [
      "牠用尾巴輕拍節拍，一拍比一拍慢。",
      "牠靠著你的掌心，小狗們也排成一列。"
    ],
    "endings": [
      "輕聲唱歌的約定還在。你醒來時，月光犬守在半扇窗前。牠把最後一個呵欠留給了你。",
      "把手借給牠的約定還在。你醒來時，月光犬守在半扇窗前。牠把最後一個呵欠留給了你。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "retriever_sun": {
    "titles": [
      "口袋裡的太陽",
      "沿路開花"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "牠從你的外套口袋嗅出去年留下的一把葵花籽。",
    "choices": [
      "分給鄰居",
      "種在路旁"
    ],
    "replies": [
      "每戶門前都多了一小包，封口印著爪印。",
      "你挖坑，牠用鼻尖覆土，一路忙到村口。"
    ],
    "endings": [
      "分給鄰居的約定還在。一整條回家的路亮了起來。最高的那朵剛好能替你們遮陽。",
      "種在路旁的約定還在。一整條回家的路亮了起來。最高的那朵剛好能替你們遮陽。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  },
  "akita_leaf": {
    "titles": [
      "最後一片楓葉",
      "寄給春天"
    ],
    "actions": [
      "look",
      "zoom"
    ],
    "opening": [
      "牠蹭了蹭你的手。",
      "牠把小小的信物推到腳邊。"
    ],
    "question": "樹梢只剩一片紅。牠守在下面，連風來了也捨不得眨眼。",
    "choices": [
      "夾進書裡",
      "印在信紙上"
    ],
    "replies": [
      "葉柄露在書外，替你們記住了這一頁。",
      "牠踩過紅泥，也在信紙角落簽了名。"
    ],
    "endings": [
      "夾進書裡的約定還在。春雨敲著屋簷，你們打開去年的信。屋裡又有了乾葉的香氣。",
      "印在信紙上的約定還在。春雨敲著屋簷，你們打開去年的信。屋裡又有了乾葉的香氣。"
    ],
    "last": "你們約好，往後也要一起回到這裡。"
  }
,
    shiba_sakura:{
      titles:['田角搬家了','第一趟巡田'],actions:['field','zoom'],
      opening:['布條褪成了淡淡的粉紅色。牠叼住一角，等你牽另一頭。','那顆白石已經陷進泥裡一半。牠撥了兩下，把它推上你的鞋尖。'],
      question:'你沿著田埂比畫新的邊界。牠看了看木枝，又看了看你。明天從哪裡開始巡田呢？',
      choices:['留在老地方','一起搬到新田角'],
      replies:['你把舊土輕輕拍實。牠也在旁邊，鄭重地印了一枚爪印。','你抱起木枝，牠咬住掉下來的小岔枝，一路跑到另一頭。'],
      endings:['你起晚了。老地方的泥上已有一排爪印，繞過每一株苗，最後停在你窗下。','早晨你還在找鞋，牠已從新田角跑回來。嘴裡是昨天落在那裡的另一隻手套。'],
      last:'原來牠每天最先確認的，是你有沒有跟上來。'
    },
    poodle_wreath:{
      titles:['等水靜下來','兩個位置'],actions:['look','lie'],
      opening:['當初你陪牠靠近的那塊石頭，今天站了一位怕水的小客人。','岸邊那塊你們曾坐過的乾石頭上，今天多了一個不敢往前的小身影。'],
      question:'花環貴賓把花環放到岸上。小客人剛探出鼻尖，一圈水紋就把牠嚇了回去。',
      choices:['請牠示範靠近水面','把乾石頭讓給客人'],
      replies:['牠先把一隻爪子浸進水裡。等波紋散盡，小客人也悄悄踏出一步。','你們退到草裡坐下。過了好久，石頭上傳來一聲小小的哈欠。'],
      endings:['收竿時，牠又在水邊回頭。等你蹲下才發現，水裡有三張湊得緊緊的臉。','收竿時，牠還守著那塊石頭。小客人睡得正熟，頭底下墊著那頂花環。'],
      last:'今天的花環歪了。牠一直沒去撥正。'
    },
    collie_basket:{
      titles:['空位還在','明年春天'],actions:['sniff','look'],
      opening:['松果下墊著那塊洗得發白的手帕。','簍底折著一艘新葉船，船頭朝著林子。'],
      question:'下山前，竹簍裡多了一顆松果。你伸手去拿，牠卻用鼻尖把你的手推開。灌木叢裡傳來一聲啾。那隻小鳥又送來了一顆。',
      choices:['幫牠把松果收好','坐下來看牠們'],
      replies:['你們一人一邊扶著竹簍。走到岔路口，牠第一次沒有回頭數那幾聲鳥叫。','小鳥第三次飛回來，這回沒有帶松果。牠在狗鼻尖碰了一下，飛上了更高的枝頭。'],
      endings:['牠把松果排在田埂上。第一場春雨後，土裡探出一小截綠芽。某天早上，一根羽毛落在芽旁邊。','下次巡山，牠領你到一棵矮樹前。兩隻雛鳥探出頭來。牠放低竹簍，等了一會兒，又自己把它背好。'],
      last:'原來有時候，空著回家也是好消息。'
    }
  };
  const date=s=>[s.year,s.month,s.day];
  const valid=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isSafeInteger(n)&&n>0)&&v[1]<=8&&v[2]<=15;
  const bit=v=>v===0||v===1;
  function restore(d){
    if(![1,2].includes(d.afterNotice))delete d.afterNotice;
    const a=d.after; delete d.after;
    if(!tales[d.id]||!d.twig?.end||!a||!bit(a.route))return;
    d.after={route:a.route,mark:bit(a.mark)?a.mark:d.twig.mark};
    for(const k of ['day','end'])if(valid(a[k]))d.after[k]=a[k];
  }
  const next=d=>!tales[d.id]||!d.twig?.end||d.after?.end?null:d.after?1:0;
  function node(tag,text,action){
    const n=document.createElement(tag);n.textContent=text;
    if(action)n.onclick=action;
    return n;
  }
  function open(title,who,ids,refresh){
    if(document.getElementById('twig-story'))return;
    const box=document.createElement('dialog');box.id='twig-story';box.setAttribute('aria-label',title);
    const head=node('header',''),scene=node('section',''),text=node('p',''),footer=node('footer','');
    head.append(node('small',who),node('button','先收起',()=>box.close()));
    for(const id of ids)scene.append(DogUI.thumb(id,96,0,Dogs.owned(Game.s,id)?.shiny));
    box.append(head,node('h2',title),scene,text,footer);
    box.onclose=()=>{box.remove();refresh?.()};
    document.body.append(box);box.showModal();
    return {box,text,footer};
  }
  function read(d,n,refresh){
    const s=Game.s,t=tales[d.id];
    if(!t||!d.twig?.end||!bit(n)||(n&&!d.after)||!s.dogs.includes(d))return;
    const ui=open(t.titles[n],DOG_BY_ID[d.id].name+' · 後日談',[d.id],refresh);
    if(!ui)return;
    const {box,text,footer}=ui, replay=n?!!d.after.end:!!d.after;
    Meadow.illustrate(box,d.id,n);
    const counter=box.querySelector('small');
    const label=counter.textContent;
    counter.textContent=label+' · 1/2';
    box.classList.add('story-landscape','season-'+Wild.season(s));
    function react(){
      counter.textContent=label+' · 2/2';
      box.classList.add('story-answer');
      if(!replay)Sound.play('heart');
    }
    const mark=d.after?.mark??TwigStory.status(d).decor;
    let route=d.after?.route;
    const finish=async()=>{
      if(!replay&&s===Game.s&&next(d)===n&&bit(route)){
        const saved=await Game.commit(target=>{
          if(target!==s||Dogs.owned(s,d.id)!==d||next(d)!==n)return;
          const prev=d.after;
          d.after=n?{...prev,end:date(s)}:{route,mark,day:date(s)};
          return ()=>{if(prev)d.after=prev;else delete d.after};
        });
        if(saved!=='ok'){counter.textContent='未能儲存，請再試一次';return}
        World.syncTwigs();
      }
      box.close();
    };
    function result(i){
      react();route=i;
      text.textContent=n?t.last:t.replies[i];
      footer.replaceChildren(node('button',replay?'讀完了':'收進回憶簿',finish));
    }
    text.textContent=n?t.endings[route]:t.opening[mark]+' '+t.question;
    if(n||replay)footer.append(node('button','下一頁',()=>result(route)));
    else t.choices.forEach((label,i)=>footer.append(node('button',label,()=>result(i))));
  }
  function shelf(parent,d,refresh){
    const t=tales[d.id];if(!t||!d.twig?.end)return;
    const section=node('section','');section.className='after-pages';
    section.append(node('b','後日談'));
    t.titles.forEach((title,i)=>{
      const b=node('button',title,()=>read(d,i,refresh));
      b.disabled=!!i&&!d.after;
      b.textContent=(i?'五　':'四　')+title+((i?d.after?.end:d.after)?' · 重讀':'');
      section.append(b);
    });
    parent.append(section);
  }
  return {tales,restore,next,read,shelf,date,valid,node,open};
})();

// 每段由玩家主動開啟，跨季保留。交易和進度使用同一份可回退的存檔。
const VillageDays=(()=>{
  const events=[
    {id:'soup',title:'一鍋喝不完的春湯',crops:['pea','tomato'],n:3,
      start:'孫子寫信說要回家，卻沒說會帶幾個人。奶奶把鍋子換大了一號。「有三份豌豆或番茄嗎？想先試試味道。」',
      middle:'木匠扛來一張長凳。奶奶把碗擺成一排，又收回兩個。「他要是只想和我說說話呢？」',
      choices:['請鄰居一起坐','窗邊留兩個位置'],
      ends:['孫子推門時，一整排人把手裡的湯匙舉了起來。他愣了一下，笑得跟小時候一模一樣。','窗邊只有兩個碗。湯早涼了，祖孫倆還在一張一張翻著照片。']},
    {id:'ball',title:'夏日西瓜球賽',crops:['watermelon','corn'],n:1,
      start:'孩子們在廣場畫了兩條線，想辦一場滾球賽。送一顆西瓜當獎品，或帶一根玉米給大家當點心吧。',
      middle:'球門比球還窄！小裁判抱著粉筆看向你。這場比賽該怎麼踢？',
      choices:['一起把球門畫寬','改成繞過木桶接力'],
      ends:['最後一球慢慢滾過白線。兩邊的守門員都追了上去，把進球的小狗圍在中間。','最後一棒跑錯方向，繞過了三個攤位。整條街的人都跟著跑回終點。']},
    {id:'fair',title:'金色豐收市集',crops:['carrot','pumpkin'],n:2,
      start:'木匠帶來兩隻小竹籃。「攤子還空著呢。」拿兩份胡蘿蔔或南瓜，替秋收市集擺第一個攤吧。',
      middle:'有一籃長得歪歪扭扭，孩子們卻看得目不轉睛。「這一籃要放哪裡？」',
      choices:['擺在最前面','做成猜形狀遊戲'],
      ends:['有人帶來一顆像鴨子的馬鈴薯。到日落時，攤子上擺滿了大家捨不得吃掉的寶貝。','有人猜是兔耳朵，有人猜是小狗尾巴。木匠把每個答案都刻在了攤位的小木牌上。']},
    {id:'pot',title:'冬夜的團圓餐桌',crops:['cabbage','radish'],n:2,
      start:'窗子蒙上了一層白霧。奶奶想給晚歸的村民留鍋熱湯，還差兩份冬甘藍或白蘿蔔。',
      middle:'雪地裡還沒有腳印。盛好的那一碗，要怎麼送到守夜人手裡？',
      choices:['提著燈去送湯','在窗邊點盞燈'],
      ends:['雪路上兩串腳印在半路相遇。守夜人也提著一鍋湯，正想給你們送來。','窗外有人用指尖在霧上畫了張笑臉。開門時，一雙冰涼的手接過了熱碗。']}
  ];
  function restore(s){
    const old=s.villageDays;delete s.villageDays;
    for(const e of events){
      const a=old?.[e.id];
      if(!a||!e.crops.includes(a.crop))continue;
      const b={crop:a.crop};
      if(a.choice===0||a.choice===1){
        b.choice=a.choice;
        if(PromiseBook.valid(a.day))b.day=a.day;
      }
      (s.villageDays||={})[e.id]=b;
    }
  }
  function advance(s,e,step,value){
    if(s!==Game.s||!events.includes(e))return Promise.resolve('fail');
    return Game.commit(target=>{
      const old=target.villageDays,a=old?.[e.id];
      if(target!==s||a?.day)return;
      const b={...a},key='crop_'+value,qty=s.inventory[key];
      if(step===0){
        if(a||!e.crops.includes(value)||!Number.isSafeInteger(qty)||qty<e.n||s.req?.list?.length&&Requests.available(s,key)<e.n||
           (e.id!=='soup'&&events[Wild.season(s)]!==e))return;
        b.crop=value;s.inventory[key]-=e.n;
      }else if(step===1&&a&&a.choice==null&&[0,1].includes(value))b.choice=value;
      else if(step===2&&a?.choice!=null)b.day=PromiseBook.date(s);
      else return;
      s.villageDays={...old,[e.id]:b};
      return ()=>{if(old)s.villageDays=old;else delete s.villageDays;if(!step)s.inventory[key]=qty;};
    });
  }
  function options(s){
    return events.filter((e,i)=>!i||i===Wild.season(s)||s.villageDays?.[e.id]).map(e=>{
      const a=s.villageDays?.[e.id];
      return {label:e.title+' · '+(a?.day?'回憶':a?'接續':'開始'),value:e.id};
    });
  }
  async function visit(id){
    const e=events.find(x=>x.id===id),s=Game.s,a=s.villageDays?.[id];
    if(!e)return;
    const step=!a?0:a.choice==null?1:2;
    const opts=step===0?e.crops.map(c=>{
      const {free,held}=Requests.stock(s,'crop_'+c);
      return {label:CROPS[c].name+' ×'+e.n+'（可用 '+free+(held?'，委託預留 '+held:'')+'）',value:c,disabled:free<e.n};
    }):
      step===1?e.choices.map((label,i)=>({label,value:i})):[{label:a.day?'讀完了':'收進相簿',value:true}];
    const value=await UI.choose('[[avatar:farmer|]] 農婦奶奶 · '+(step+1)+'/3\n'+e.title+'\n'+[e.start,e.middle,e.ends[a?.choice]][step]+(step===0?'\n任選一種交付\n'+e.crops.map(k=>Meadow.source('crop_'+k)).join('\n')+'':''),opts,'下次再來');
    if(value==null||a?.day||s!==Game.s)return;
    if(!step&&!await SaveUI.ask('交出'+CROPS[value].name+' ×'+e.n+'？這份食材會用於村莊活動。'))return;
    const ok=await advance(s,e,step,value);
    if(s!==Game.s)return;
    if(ok!=='ok'){UI.toast('沒有扣除物品，請再試一次');return;}
    if(step<2)UI.toast('下次拜訪奶奶就能接續，沒有期限。');
    else{
      const pair=s.party.find(x=>s.party.some(y=>y!==x&&Pals.isPal(s,x,y)));
      if(pair)World.dogBounce(1.4);
      await UI.showOverlay(e.title,(id==='ball'&&s.party.includes('corgi_watermelon')?'西瓜柯基把球推到你面前，還想再踢一場。\n':'')+
        (pair?'兩隻熟伴靠在一起，等你帶牠們回家。\n':'')+'今天的紀念頁已收進圖鑑的相簿。');
    }
  }
  return {events,restore,advance,options,visit};
})();

const Yearbook=(()=>{
  const {node,open,date,valid}=PromiseBook;
  const pairs=[
  [
    "isle_lantern",
    "samoyed_sailor",
    "出港暗號",
    "領航鈴響了兩聲，白尾巴搖了兩下。第三聲沒響，兩隻都回頭看你。原來最後一聲該你吹口哨。"
  ],
  [
    "isle_lantern",
    "moon_dog",
    "海上雙月",
    "月光犬踩碎了水裡的月亮。領航犬守著漣漪，直到第二輪月亮重新浮起。"
  ],
  [
    "husky_scarf",
    "akita_leaf",
    "冬天的書籤",
    "紅圍巾勾住落葉，秋田把它們一片片取下，只留最好看的一片在結上。"
  ],
  [
    "husky_scarf",
    "moon_dog",
    "雪燈",
    "月光犬把雪照得亮亮的，哈士奇用鼻子推開積雪，替夜歸的小狗挖出一條路。"
  ],
  [
    "corgi_straw",
    "retriever_sun",
    "誰最高",
    "柯基跳了三次也看不見花盤，獵犬索性趴下，讓草帽從自己頭頂探出去。"
  ],
  [
    "corgi_straw",
    "deer_forest",
    "新芽的客人",
    "鹿靈犬在菜地前停住。柯基挪開柵門，領牠去吃專為森林客人留的那畦嫩草。"
  ],
  [
    "deer_forest",
    "akita_leaf",
    "林間地圖",
    "秋田負責收集紅葉，鹿靈犬把它們排成山路。最後一片落在你鞋尖，這裡就是家。"
  ],
  [
    "deer_forest",
    "moon_dog",
    "夜巡",
    "鹿角撥開低枝，月光流進樹洞，迷路的睡鼠終於找到自己的小床。"
  ],
  [
    "samoyed_sailor",
    "retriever_sun",
    "一袋陽光",
    "水手把葵花籽帶到對岸。再回來時，獵犬收到一整袋海風曬暖的貝殼。"
  ],
  [
    "husky_scarf",
    "samoyed_sailor",
    "兩種風",
    "哈士奇喜歡北風，薩摩耶喜歡海風。牠們在防波堤轉角，肩靠肩站了一下午。"
  ],
  [
    "isle_lantern",
    "corgi_straw",
    "浮起的帽子",
    "草帽漂出了淺灘。領航犬繞到下游，用鼻尖把一艘載著螃蟹的小船推了回來。"
  ],
  [
    "retriever_sun",
    "akita_leaf",
    "秋日花束",
    "獵犬送來金色花瓣，秋田補上紅葉。兩隻爭著叼花束，最後一人咬住緞帶一端。"
  ]
,
    ['shiba_sakura','poodle_wreath','花環上的泥點','柴犬繞著田角找了半天，找不到昨天埋下的花籽。貴賓把花環低低地垂下來，兩顆帶泥的種子正掛在花瓣上。這回牠們一起挖了坑，輪流用鼻尖把土推平。'],
    ['poodle_wreath','collie_basket','一艘小船','一片花瓣順著水漂走了。竹簍犬沿岸追趕，貴賓卻把一片大葉子推下水。小船拐過彎，船上載著那片花瓣，剛巧停在竹簍前。'],
    ['collie_basket','shiba_sakura','回程的路標','霧把山徑藏了起來。竹簍犬每走十步就放下一顆松果，柴犬跟在後頭，把它們一顆顆撿起來。等霧散了你才看清，每一處松果底下都多了一個朝家的箭頭。']
  ];
  function restore(s){
    if(s.vows)for(const [id,v] of Object.entries(s.vows)){
      if(!Dogs.owned(s,id)||!Array.isArray(v)||v.length>3||v.some(k=>typeof k!=='string'||!PromiseBook.valid(k.split('-').map(Number))))delete s.vows[id];
    }
    if(s.neighbors)for(const [id,v] of Object.entries(s.neighbors)){
      if(id==='harbor'&&v===true)continue;
      if(!Object.hasOwn(NPCS,id)||!Number.isInteger(v?.n)||v.n<1||v.n>3)delete s.neighbors[id];
    }
    FarmYears.restore(s);
    const old=s.pairRead;delete s.pairRead;
    for(const dog of s.dogs)if(!valid(dog.parkDay))delete dog.parkDay;
    const history=s.yearStats;
    s.yearStats={};
    for(const [key,r] of Object.entries(history||{})){
      const [year,season]=key.split('-').map(Number);
      if(!/^[1-9]\d*-[0-3]$/.test(key)||year>s.year||!valid(r?.day)||r.day[0]!==year||
        Math.floor((r.day[1]-1)/2)!==season||typeof r.page!=='string'||
        !Number.isInteger(r.mask)||r.mask<1||r.mask>=2**30)continue;
      if(!(r.mask&dayBit(r.day[1],r.day[2])))continue;
      const row=s.yearStats[key]={mask:r.mask,day:r.day,page:r.page.slice(0,3200),dogs:{}};
      const days=recordedDays(r);
      for(const k of [...metrics(),'score'])row[k]=count(r[k]);
      for(const [id,n] of Object.entries(r.dogs||{}))if(Dogs.owned(s,id)&&count(n))row.dogs[id]=Math.min(n,days);
    }
    s.bookStars=Array.isArray(s.bookStars)?[...new Set(s.bookStars.filter(k=>typeof k==='string'&&k.length<=120))]:[];
    pairs.forEach(([a,b])=>{
      const k=Pals.key(a,b);
      if(valid(old?.[k])&&Dogs.owned(s,a)&&Dogs.owned(s,b))(s.pairRead||={})[k]=old[k];
    });
    if(typeof s.displayPage!=='string'||s.displayPage.length>120)delete s.displayPage;
  }
  const metrics=()=>['planted','harvest','fish','tended','help','credit','debit','wins',
    ...Object.keys(typeof FarmLog==='undefined'?{}:FarmLog.labels)];
  const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
  const dayBit=(month,day)=>1<<((month-1)%2*15+day-1);
  const recordedDays=r=>r.mask.toString(2).replace(/0/g,'').length;
  // 每季 30 天，每天只結算一次。每季保留一篇完整日記，不受最近 60 天的輪替影響。
  function record(s,page,ledger){
    const season=Wild.season(s),key=s.year+'-'+season,bit=dayBit(s.month,s.day);
    const r=(s.yearStats??={})[key]??={mask:0,dogs:{}};
    if(r.mask&bit)return;
    const today=Wild.dayKey(s),j=s.journal?.date===today?s.journal:{};
    const pals=s.dogs.filter(d=>d.togetherLast===today||s.dogDaily[d.id]>0);
    FarmYears.night(s,j,pals);
    const help=s.help?.day===today?s.help.by.reduce((n,row)=>n+count(row[1]),0):0;
    const wins=Number(!!(s.day===CONTEST.DAY&&s.contest.done&&s.contest.won));
    const extra=typeof FarmLog!=='undefined'?FarmLog.metrics(s):{};
    const values={...j,...extra,help,wins,credit:ledger.credit,debit:ledger.debit};
    for(const k of metrics())r[k]=count(r[k])+count(values[k]);
    for(const d of pals)r.dogs[d.id]=(r.dogs[d.id]||0)+1;
    r.mask|=bit;
    const score=wins*100+Object.keys(extra).length*3+s.dogs.filter(d=>d.met?.join('-')===today).length*20+
      Math.min(10,pals.length)+['planted','harvest','fish','tended','help'].filter(k=>values[k]).length;
    if(!r.day||score>r.score){r.day=date(s);r.score=score;r.page=page.slice(0,3200)}
  }
  function recollection(d,key){
    const name=DOG_BY_ID[d.id].name,friend=DOG_BY_ID[d.mem?.friendOf]?.name;
    return {
      meet:'從這一天起，牧場多了一雙小腳印。還記得第一次見到'+name+'時，你最先注意到的是什麼嗎？',
      adventure:'第一次帶著'+name+'去巡山。往後再走上那條山路，就有了一段可以一起想起的往事。',
      gift:name+'第一次送來禮物。那天早上，牠也有一份驚喜想交給你。',
      friend:friend?name+'和'+friend+'成了熟伴。從一起出門到在牧場裡找對方玩，牠們也有了自己的小圈子。':name+'在牧場交到了第一位熟伴。',
      trust:'一次次的陪伴，讓'+name+'對你的信賴達到了滿分。',
      champion:'這是'+name+'第一次拿下大賽冠軍的紀念。',
      anniversary:'第一年過去了。四季又回到相遇的季節，'+name+'還在你身邊。',
      legend:'傳說中的'+name+'來到了牧場。這一天，故事裡的小狗成了你的夥伴。'
    }[key];
  }
  function entries(s){
    const list=[],seen=new Set(),owned=new Set(s.dogs.map(d=>d.id));
    for(const d of s.dogs){
      const name=DOG_BY_ID[d.id].name;
      for(const [kind,day] of Object.entries(s.outings?.[d.id]||{})){
        if(valid(day))list.push({key:'out:'+d.id+kind,title:name+' · '+kind,text:Neighbors.reaction(d,kind),day,ids:[d.id]});
      }
      if(s.vows?.[d.id]?.length===3&&d.after&&PromiseBook.tales[d.id]){
        const tale=PromiseBook.tales[d.id];
        list.push({key:'vow:'+d.id,title:name+' · 三日約定',day:s.vows[d.id][2].split('-').map(Number),text:tale.choices[d.after.route]+'。'+tale.last,ids:[d.id]});
      }
      if(valid(d.parkDay))list.push({key:'park:'+d.id,title:name+' · 第一次逛公園',day:d.parkDay,ids:[d.id],
        text:'這是你和'+name+'第一次在小狗公園玩耍的日子。草地上多了一串小腳印。'});
      for(const m of Memory.list(s,d.id))if(m.got)list.push({key:'memory:'+d.id+':'+m.key,title:name+' · '+MEMORY[m.key].name,text:recollection(d,m.key),day:m.day,ids:[d.id]});
      const t=PromiseBook.tales[d.id];
      if(t&&d.after){
        list.push({key:'four:'+d.id,title:t.titles[0],day:d.after.day,text:t.replies[d.after.route],ids:[d.id]});
        if(d.after.end)list.push({key:'five:'+d.id,title:t.titles[1],day:d.after.end,text:t.endings[d.after.route]+' '+t.last,ids:[d.id]});
      }
      for(const [other,when] of Object.entries(d.teamDays||{})){
        if(!owned.has(other)||!Array.isArray(when))continue;
        const key='work:'+Pals.key(d.id,other)+':'+when.slice(0,3).join('-');
        if(seen.has(key))continue;
        seen.add(key);
        list.push({key,title:name+'和'+DOG_BY_ID[other].name+' · 首次合作',day:when.slice(0,3),text:Pals.tales[when[3]],ids:[d.id,other]});
      }
    }
    for(const e of VillageDays.events){
      const a=s.villageDays?.[e.id];
      if(a?.day)list.push({key:e.id,title:e.title,text:e.ends[a.choice],day:a.day,ids:[],crop:a.crop});
    }
    for(const [a,b,title,text] of pairs){
      const pair=Pals.key(a,b),day=s.pairRead?.[pair];
      if(Dogs.owned(s,a)&&Dogs.owned(s,b)&&(day||Pals.isPal(s,a,b)))
        list.push({key:'pair:'+pair,pair,title,text,day,ids:[a,b]});
    }
    for(const r of Object.values(s.yearStats||{})){
      const season=Math.floor((r.day[1]-1)/2);
      list.push({title:CONFIG.SEASONS[season]+'季精選日記',day:r.day,ids:[],text:r.page.split('\n').slice(1).join('\n'),highlight:true});
    }
    return list;
  }
  const stamp=m=>valid(m.day)?Game.dateText({year:m.day[0],month:m.day[1],day:m.day[2]}):m.pair?'熟伴新篇':'以前的日子';
  function show(s,m,refresh){
    const ui=open(m.title,stamp(m),m.ids,refresh);if(!ui)return;
    if(m.crop)Art.fill(ui.box.querySelector('section'),'[[crop_'+m.crop+'|🌱]]');
    ui.text.textContent=m.text||m.title;
    if(m.highlight)ui.box.querySelector('section').remove();
    if(m.key){
      const star=node('button','',async()=>{
        if(s!==Game.s)return;
        await Game.change(s,['bookStars'],()=>{
        const stars=s.bookStars??=[];
        if(stars.includes(m.key))stars.splice(stars.indexOf(m.key),1);else stars.push(m.key);
        return true});paintStar();
      });
      function paintStar(){
        const on=!!s.bookStars?.includes(m.key);
        star.textContent=on?'★ 取消收藏':'☆ 收藏';
        star.setAttribute('aria-pressed',String(on));
      }
      paintStar();ui.footer.append(star);
    }
    const finish=async pin=>{
      if(s===Game.s){
        if(pin||m.pair&&!m.day){
        const ok=await Game.change(s,['pairRead','displayPage'],()=>{
        if(m.pair&&!m.day)(s.pairRead||={})[m.pair]=date(s);
        if(pin){if(s.displayPage===m.key)delete s.displayPage;else s.displayPage=m.key;}
        return true});
        if(!ok){ui.box.querySelector('small').textContent='未保存，請重試';return}
        }
      }
      ui.box.close();
    };
    if(m.key&&m.text)ui.footer.append(node('button',s.displayPage===m.key?'取消家中展示':'在家中展示',()=>finish(true)));
    ui.footer.append(node('button',m.pair&&!m.day?'收進回憶簿':'讀完了',()=>finish(false)));
  }
  function cover(s,year,season){
    const card=node('section','');card.className='annual-cover';
    const rows=Array.from({length:4},(_,i)=>season<0||season===i?s.yearStats?.[year+'-'+i]:null).filter(Boolean);
    const days=rows.reduce((n,r)=>n+recordedDays(r),0);
    const sum=k=>rows.reduce((n,r)=>n+count(r[k]),0);
    const title='第 '+year+' 年 · '+(season<0?'四季足跡':CONFIG.SEASONS[season]+'季足跡');
    card.append(node('strong',title));
    if(!days){
      card.append(node('p','這段時間還沒有結算紀錄。新統計從更新後第一次睡覺開始。'));
      return card;
    }
    const dogs={};
    for(const row of rows)for(const [id,n] of Object.entries(row.dogs))dogs[id]=(dogs[id]||0)+n;
    const best=Object.entries(dogs).sort((a,b)=>b[1]-a[1])[0];
    if(best){
      const [id,n]=best;
      card.prepend(DogUI.thumb(id,64,0,Dogs.owned(s,id)?.shiny));
      card.append(node('p',DOG_BY_ID[id].name+'和你一起度過了 '+n+' 天'));
    }
    card.append(node('small','已記錄 '+days+' 天 · 奪冠 '+sum('wins')+' 次'));
    const grid=node('div','');grid.className='annual-totals';
    for(const [key,label] of [['planted','播種'],['harvest','收成'],['fish','釣魚'],['tended','親手照顧'],['help','小狗值日'],['credit','收入'],['debit','支出'],...Object.entries(typeof FarmLog==='undefined'?{}:FarmLog.labels)]){
      const item=node('span',label+' ');item.append(node('b',sum(key).toLocaleString()));grid.append(item);
    }
    card.append(grid,node('small','生活統計從更新後的日記累積，未結算的今天尚未計入。'));return card;
  }
  function album(box){
    const s=Game.s,wrap=node('details',''),select=node('select',''),list=node('div','');
    wrap.className='yearbook';select.setAttribute('aria-label','回憶年份');
    let season=-1,page=0;
    const size=48,pager=node('footer','');
    const filters=node('nav',''),intro=node('header','');
    filters.setAttribute('aria-label','回憶季節');
    for(const [i,name] of ['全年',...CONFIG.SEASONS].entries()){
      filters.append(node('button',name,()=>{season=i-1;page=0;paint()}));
    }
    wrap.append(node('summary','這一年 · 牧場回憶'),select,filters,intro,list);box.append(wrap);
    const years=[...new Set(entries(s).filter(m=>valid(m.day)).map(m=>m.day[0]))].sort((a,b)=>b-a);
    select.add(new Option('這一年',String(s.year)));
    select.add(new Option('所有回憶','all'));
    select.add(new Option('★ 我的收藏','stars'));
    select.add(new Option('熟伴短篇','pair'));
    select.add(new Option('以前的日子','old'));
    for(const year of years)if(year!==s.year)select.add(new Option('第 '+year+' 年',String(year)));
    function paint(keep=false){
      const top=keep?list.scrollTop:0;
      const v=select.value;list.replaceChildren();pager.remove();
      const annual=Number.isInteger(+v),stars=new Set(s.bookStars);
      if(annual){
        select.after(filters);
        Array.from(filters.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===season+1)));
        intro.replaceChildren(cover(s,+v,season));
      }else{filters.remove();intro.replaceChildren()}
      const values=entries(s).filter(m=>{
        if(v==='all')return true;
        if(v==='stars')return stars.has(m.key);
        if(v==='pair')return m.pair;
        if(v==='old')return !valid(m.day)&&!m.pair;
        if(!valid(m.day))return m.pair&&+v===s.year&&season<0;
        return m.day[0]===+v&&(season<0||Math.floor((m.day[1]-1)/2)===season);
      });
      wrap.querySelector('summary').textContent=select.selectedOptions[0].text+' · 牧場回憶（'+values.length+'）';
      const order=m=>valid(m.day)?m.day[0]*10000+m.day[1]*100+m.day[2]:m.pair?Infinity:0;
      const pages=Math.max(1,Math.ceil(values.length/size));
      page=Math.min(page,pages-1);
      if(pages>1){
        const prev=node('button','上一頁',()=>{page--;paint()});
        const next=node('button','下一頁',()=>{page++;paint()});
        prev.disabled=!page;next.disabled=page===pages-1;
        pager.replaceChildren(prev,node('span',(page+1)+' / '+pages),next);
        list.before(pager);
      }
      for(const m of values.sort((a,b)=>order(b)-order(a)).slice(page*size,(page+1)*size)){
        const b=node('button',(stars.has(m.key)?'★ ':'')+m.title,()=>show(s,m,()=>paint(true)));
        if(valid(m.day))b.dataset.season=Math.floor((m.day[1]-1)/2);
        b.append(node('small',stamp(m)+(m.key&&s.displayPage===m.key?' · 家中展示':'')));list.append(b);
      }
      list.scrollTop=top;
      if(v==='stars'&&!values.length){list.append(node('p','打開小狗回憶或故事，按「☆ 收藏」就能在這裡重讀。'));return}
      if(!values.length)list.append(node('p',v==='pair'?'指定的 15 組小狗成為熟伴後，可在這裡閱讀短篇。':'這一頁還空著，等你們一起留下回憶。'));
    }
    select.onchange=()=>{season=-1;page=0;paint()};wrap.ontoggle=()=>{if(wrap.open)paint()};
  }
  function display(panel){
    const s=Game.s;if(!s.displayPage)return;
    const m=entries(s).find(e=>e.key===s.displayPage);
    if(m){const b=node('button','📖 '+m.title,()=>show(s,m,()=>{if(!s.displayPage)b.remove()}));b.className='home-memory';panel.append(b);}
  }
  return {album,display,entries,restore,record};
})();

// 共同生活手帳。只存進度與日期，回看不重新發放回禮。
const Neighbors=(()=>{
  const people={
    fisher:['潮汐舊圖','海島見聞','伯伯展開半張海圖。十八歲那年，他把船票換成了妹妹的學費。最後一道航線一直空著。','你帶來海島的消息。伯伯認出礁石的輪廓，拿鉛筆把斷線接到港口。','晨霧中，他終於划過那道岬角。回程的船上，妹妹負責掌舵。','明天還搭我的船嗎？這次換我帶便當。'],
    blacksmith:['左手的錘子','礦洞見聞','師父留下的錘柄磨偏了一邊。鐵匠想磨平，手卻停在砂輪前。','你說起礦洞石壁上的鑿痕。他換左手握錘，凹痕竟和拇指完全吻合。','他嵌好新銅箍，留下舊握痕。第一聲清響傳到街上，奶奶說，像極了。','來，摸摸這道凹痕。老師傅今天也來開工啦。'],
    lumberjack:['樹蔭下的長椅','一起做木工','青年量了廣場老樹的影子。正午賣完菜的人，總得站著等車。','你替他扶住椅腳。孩子試坐，雙腳懸空，於是你們又鋸出低低的一階。','雨停了，長椅上擠滿村民。底下的木階睡著三隻小狗，誰也捨不得挪腳。','那頭還有位子，今天的樹蔭正好。'],
    merchant:['空白的價牌','當季好物','商人想找四季都暢銷的商品。春天的花籽到了冬天，竟一包也賣不動。','你陪她問遍沿街攤位。夏天要冰水，秋天要果籃，大家卻都問起同一樣東西。','她把空白價牌翻過來，寫上「代寄家書」。四季都有想念的人。','今天的郵袋還能放一封，想寄給誰？'],
    kid:['第一隻水碗','照顧小狗','男孩把新水碗擦得發亮。小狗退了一步，他才發現碗底也有一隻小狗。','你示範蹲下等候。男孩轉開視線，聽見身後傳來細細的喝水聲。','清晨他獨自換好水。小狗把鼻尖擱在他膝上，他第一次忘了喊大家來看。','我現在知道了，牠走過來以前，我可以先等等。'],
    mayor:['井沿的四道刻痕','村莊往事','老村長把拓紙貼上井沿。四道深淺不同的刻痕，原來各有一枚小小的手印。','你們挨家找舊帳簿。春挖井、夏砌牆、秋搭棚、冬點燈，落款竟是四戶人家。','他在村史扉頁添上四個姓氏，又留了一行空白，給下一戶搬來的人。','村史今天翻到新頁了。你的牧場也該寫進去了。'],
    farmer:['種子的信','種菜心得','你替奶奶把曬乾的種子按季節排好。','她從最舊的紙袋裡抖出兩粒豆子。','小苗破土了！奶奶把它們分給隔壁兩戶新鄰居。','明年春天，一起來交換種子吧。'],
    trainer:['無聲的哨子','默契練習','訓練師把哨子放進口袋，向你比了個手勢。','你試著只用手勢指路，小狗走兩步就回頭確認。','這次你們一起停下，連腳步聲也剛好重合。','噓，聽聽腳步，就知道牠在想什麼。']
  };
  const add=(...a)=>Meadow.add(...a),sheet=(...a)=>Meadow.sheet(...a),link=(...a)=>Meadow.link(...a);
  const reaction=(d,kind)=>kind+'那天，'+({greedy:'牠分了半塊餅乾給你，剩下半塊藏進背包。',keen:'牠先聽見遠處的腳步，悄悄貼近你。',lucky:'牠叼回一枚心形的小石頭，放進你的手心。',diligent:'牠來回跑了三趟，直到每件行李都在身邊。'}[d.trait]||'牠把下巴擱在你的手裡。');
  function home(){
    const d=sheet('一起生活');
    link(d,'村民關係手帳 · 八位鄰居',village);
    link(d,'小狗約定 · 滿信賴日常',dogs);
    if(Game.s.ranch)link(d,'畜舍合照 · 動物資料與牧犬履歷',barn);
    else add(d,'p','領養第一隻綿羊後開放畜舍合照。');
  }
  function page(title){
    const d=sheet(title);link(d,'‹ 一起生活',home);return d;
  }
  function action(parent,label,keys,fn,refresh){
    const s=Game.s;
    const b=add(parent,'button',label,async()=>{
      if(b.disabled)return;
      b.disabled=true;
      const ok=await Game.change(s,keys,fn);
      if(!b.isConnected)return;
      if(ok)refresh();else{b.disabled=false;b.textContent='未保存，重試 · '+label}
    },'m-row');
  }
  function ready(s,id){
    if(id==='fisher'&&!Object.values(s.coast?.book||{}).some(Boolean))return '帶回一項海島發現';
    if(id==='blacksmith'&&!(s.mine?.deepest||Object.keys(s.depths?.collection||{}).length))return '先到礦洞探索';
    if(id==='kid'&&!s.dogs.length)return '先認識一隻小狗';
    return '';
  }
  const greeting=(s,id)=>s.neighbors?.[id]?.n===3?people[id]?.[5]:'';
  function village(){
    const d=page('村民關係手帳'),s=Game.s;
    add(d,'p','每天可和每人聊一次喜歡的話題。三章後打開信件領取回禮。');
    const complete=['fisher','blacksmith','lumberjack'].every(id=>greeting(s,id));
    if(complete){
      add(d,'h3','港口的新長椅');
      if(s.neighbors.harbor)add(d,'p','青年鋸好船木，鐵匠釘牢銅釘。伯伯坐在長椅上，第一次把海圖講給全村孩子聽。');
      else action(d,'赴約 · 一起修整碼頭',['neighbors'],t=>t.neighbors.harbor=true,village);
    }
    for(const [id,[title,like,...lines]] of Object.entries(people)){
      const r=s.neighbors?.[id]||{n:0},box=add(d,'details',null,null,'joint-card');
      box.open=r.day===Wild.dayKey(s);
      add(box,'summary',NPCS[id].name+' · '+['初識','熟悉','親近','知己'][r.n]+' '+r.n+'/3');
      add(box,'h3',title+' · 喜歡'+like);
      lines.slice(0,r.n).forEach((v,i)=>add(box,'p','第'+(i+1)+'章　'+v));
      if(r.n===3){
        add(box,'p','來信　'+lines[3]+' 附上旅費 30 金幣。');
        if(!r.gift)action(box,'收下回禮 30 金幣',['neighbors','gold'],t=>{
          const a=t.neighbors[id];if(a.n!==3||a.gift)return false;
          a.gift=true;t.gold+=30;return true;
        },village);
        else add(box,'small','已收下回禮');
      }else if(r.day===Wild.dayKey(s))add(box,'small','明天再聊');
      else if(r.n===1&&ready(s,id))add(box,'p',ready(s,id));
      else action(box,'聊聊'+like+' · 第'+(r.n+1)+'章',['neighbors'],t=>{
        const a=(t.neighbors??={})[id]??={n:0};
        if(a.n!==r.n||a.day===Wild.dayKey(t)||a.n===1&&ready(t,id))return false;
        a.day=Wild.dayKey(t);a.n++;return true;
      },village);
    }
  }
  function dogs(){
    const s=Game.s,d=page('小狗約定');
    add(d,'p','圖鑑讀完成長故事和兩篇後日談後，信賴滿點的夥伴可以和你相約三天。每天一起留下一次紀念。');
    for(const dog of s.dogs.filter(x=>x.trust>=100||PromiseBook.tales[x.id])){
      const id=dog.id,t=PromiseBook.tales[id],r=s.vows?.[id]||[];
      const b=add(d,'details',null,null,'joint-card');b.open=r.at(-1)===Wild.dayKey(s);
      add(b,'summary',DOG_BY_ID[id].name+' · '+dog.trust+'/100');
      if(dog.trust===100)add(b,'p',reaction(dog,['一起看日出','門前避雨','分享點心'][Requests.day(s)%3]));
      if(!t)continue;
      if(!dog.after?.end){add(b,'small','後日談 · '+t.titles.join('、'));continue}
      add(b,'p','牠今天又想起了「'+t.choices[dog.after.route]+'」。'+t.endings[dog.after.route]);
      if(r.length===3)add(b,'strong','約定達成 · '+t.titles[1]+'，往後每次經過，牠都會停下來等你。');
      else if(dog.trust===100&&r.at(-1)!==Wild.dayKey(s))action(b,['一起回到老地方','一起留下爪印','完成三日約定'][r.length],['vows'],t=>{
        const a=(t.vows??={})[id]??=[];
        if(a.length>=3||a.at(-1)===Wild.dayKey(t))return false;
        a.push(Wild.dayKey(t));return true;
      },dogs);
      else add(b,'small','約定進度 '+r.length+'/3');
    }
  }
  function barn(){
    const s=Game.s,r=s.ranch;if(!r)return home();
    const d=page('畜舍合照與回憶'),photo=add(d,'div',null,null,'joint-photo');
    add(d,'small','點動物查看資料。舊檔未記載的產量從更新後累積。');
    r.herd.forEach((a,i)=>{
      const def=Ranch.breeds[a.kind],title=a.nickname||def.name+' '+(i+1);
      const card=add(d,'details',null,null,'joint-card');
      const face=add(photo,'button',null,()=>{card.open=true;card.scrollIntoView({block:'nearest'})});
      const im=add(face,'img');im.alt=def.name;im.src=Art.icon(def.art);
      add(face,'span').textContent=title;
      const [trait,line]=[['好奇','湊上來聞你的袖口。'],['害羞','小心地把頭靠在你的掌心。'],['活潑','繞了兩圈，又跑回你身邊。']][i%3];
      add(card,'summary').textContent=title+' · '+trait+' · 親密 '+a.bond;
      add(card,'p','領養 '+(a.adopted||'早期紀錄')+' ｜ 初產 '+(a.first|| (a.days>=def.grow?'早期紀錄':'尚未生產')));
      add(card,'p',def.good+' '+(a.produced||0)+' 份，其中優質 '+(a.premium||0)+' 份');
      if(a.bond===100)add(card,'p',(a.friend||'從前')+' · 牠在門口等你。今天沒有帶飼料，牠也跟著你走了一整圈。');
      add(card,'button','摸摸牠',e=>e.currentTarget.textContent=line,'m-row');
      const input=add(card,'input');input.maxLength=12;input.placeholder='取名，最多 12 字';input.value=a.nickname||'';input.setAttribute('aria-label','動物名字');
      action(card,'保存名字',['ranch'],t=>{const v=input.value.trim().slice(0,12);if(!v)return false;t.ranch.herd[i].nickname=v;return true},barn);
    });
    add(d,'h3','牧犬履歷');
    for(const [id,n] of Object.entries(r.training))add(d,'p',(DOG_BY_ID[id]?.name||'老朋友')+' · 放牧 '+n+' 次');
    for(const [key,v] of Object.entries(r.workbook||{})){
      const [a,b]=key.split('|');
      add(d,'p',v.first+' 起 · 領隊 '+DOG_BY_ID[a]?.name+(b?'，守門 '+DOG_BY_ID[b]?.name:'，單獨帶隊')+' · '+v.n+' 次，石坡 '+v.ridge+' 次');
      if(v.ridge)add(d,'p','石坡守護者 · 最後一隻羊躲在石後。領隊放輕腳步，等牠自己探出頭，才陪牠走完最後一段。');
    }
  }
  return {home,village,barn,dogs,greeting,reaction};
})();


// 每晚與年鑑共用同一個日遮罩。賽事成績在正式獎勵交易中寫入。
const FarmYears=(()=>{
  const goals=[
    ['農業專精牧場','收成份數',120],['畜牧專精牧場','照顧動物隻次',80],
    ['花園與養蜂','盛開且供蜜的夜晚',24],['料理與餐館','出餐份數',36],
    ['小狗培育之家','相處隻次',60],['山海探索收藏家','帶回山海物品趟數',12]
  ];
  const row=(s,y=s.year)=>s.farmYears?.[y]||{};
  function change(s,fields){
    return {patch:{farmYears:{...s.farmYears,[s.year]:{...row(s),...fields}}}};
  }
  function toggle(s,i){
    if(!Life.valid(i,5))return;
    const ids=row(s).goals||[];
    return change(s,{goals:ids.includes(i)?ids.filter(n=>n!==i):[...ids,i]});
  }
  function race(s,r){
    const a=(s.farmYears??={})[s.year]??={};
    (a.races??={})[s.month]={id:r.dogId,theme:r.theme,score:r.player,other:r.opp.score,win:r.win};
  }
  function night(s,j,pals){
    const a=(s.farmYears??={})[s.year]??={};
    // 畜舍在年鑑之後結算，不能使用昨晚的 last。
    const r=s.ranch,auto=r?.auto&&r.feed>=r.herd.length&&Ranch.team(s).lead?r.herd.length:0;
    const values=[j.harvest||0,j.yearCare||auto,Number(j.flowerNight===1),Kitchen.today(s).length,pals.length,j.expeditions||0];
    a.totals=values.map((n,i)=>(a.totals?.[i]||0)+n);
    const full=s.dogs.filter(d=>d.trust===100).map(d=>d.id);
    if(full.length)a.friends=[...new Set([...(a.friends||[]),...full])];
  }
  function summary(s,y){
    const a=row(s,y),visits={},wins={},results=Object.values(a.races||{});
    let credit=0,harvest=0,days=0;
    for(let i=0;i<4;i++){
      const old=s.yearStats?.[y+'-'+i];if(!old)continue;
      credit+=old.credit||0;harvest+=old.harvest||0;days+=old.mask.toString(2).replace(/0/g,'').length;
      for(const [id,n] of Object.entries(old.dogs||{}))visits[id]=(visits[id]||0)+n;
    }
    for(const r of results)if(r.win)wins[r.id]=(wins[r.id]||0)+1;
    const top=map=>Object.keys(map).sort((a,b)=>map[b]-map[a]||a.localeCompare(b))[0];
    const counts=[...(a.totals||[0,0,0,0,0,0])];
    counts[0]=Math.max(harvest,counts[0]);counts[4]=Math.max(counts[4],Object.values(visits).reduce((x,y)=>x+y,0));
    return {counts,days,credit,champ:top(wins),star:a.star||top(visits),wins};
  }
  function restore(s){
    if(!s.farmYears)return;
    if(typeof s.farmYears!=='object'||Array.isArray(s.farmYears)){delete s.farmYears;return}
    const valid=n=>Number.isSafeInteger(n)&&n>=0;
    const owned=id=>typeof id==='string'&&s.dogs.some(d=>d.id===id);
    for(const [y,a] of Object.entries(s.farmYears)){
      if(!/^[1-9]\d*$/.test(y)||+y>s.year||!a||typeof a!=='object'||Array.isArray(a)){delete s.farmYears[y];continue}
      if(a.goals)a.goals=[...new Set((Array.isArray(a.goals)?a.goals:[]).filter(i=>valid(i)&&i<6))];
      if(a.totals&&(!Array.isArray(a.totals)||a.totals.length!==6||!a.totals.every(valid)))delete a.totals;
      if(a.friends)a.friends=[...new Set((Array.isArray(a.friends)?a.friends:[]).filter(owned))];
      if(!owned(a.star))delete a.star;
      for(const k of ['show','races'])if(typeof a[k]!=='object'||Array.isArray(a[k]))delete a[k];
      if(a.show)for(const [pair,n] of Object.entries(a.show))if(!valid(n)||n>6||!pair.split('|').every(owned))delete a.show[pair];
      if(a.races)for(const [m,r] of Object.entries(a.races)){
        if(!/^[1-8]$/.test(m)||!owned(r?.id)||!Number.isFinite(r.score)||!Number.isFinite(r.other)||!CONTEST.THEMES.some(t=>t.id===r.theme))delete a.races[m];
      }
    }
  }
  return {row,goals,change,toggle,race,night,summary,restore};
})();
