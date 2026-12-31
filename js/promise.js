// 一起種下的約定。舊三章和偏好仍由 TwigStory 管理。
const PromiseBook=(()=>{
  const tales={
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
    const finish=()=>{
      if(!replay&&s===Game.s&&next(d)===n&&bit(route)){
        if(n)d.after.end=date(s);else d.after={route,mark,day:date(s)};
        World.syncTwigs();Game.save();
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
    ['shiba_sakura','poodle_wreath','花環上的泥點','柴犬繞著田角找了半天，找不到昨天埋下的花籽。貴賓把花環低低地垂下來，兩顆帶泥的種子正掛在花瓣上。這回牠們一起挖了坑，輪流用鼻尖把土推平。'],
    ['poodle_wreath','collie_basket','一艘小船','一片花瓣順著水漂走了。竹簍犬沿岸追趕，貴賓卻把一片大葉子推下水。小船拐過彎，船上載著那片花瓣，剛巧停在竹簍前。'],
    ['collie_basket','shiba_sakura','回程的路標','霧把山徑藏了起來。竹簍犬每走十步就放下一顆松果，柴犬跟在後頭，把它們一顆顆撿起來。等霧散了你才看清，每一處松果底下都多了一個朝家的箭頭。']
  ];
  function restore(s){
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
      const row=s.yearStats[key]={mask:r.mask,day:r.day,page:r.page.slice(0,900),dogs:{}};
      const days=recordedDays(r);
      for(const k of [...metrics,'score'])row[k]=count(r[k]);
      for(const [id,n] of Object.entries(r.dogs||{}))if(Dogs.owned(s,id)&&count(n))row.dogs[id]=Math.min(n,days);
    }
    s.bookStars=Array.isArray(s.bookStars)?[...new Set(s.bookStars.filter(k=>typeof k==='string'&&k.length<=120))]:[];
    pairs.forEach(([a,b])=>{
      const k=Pals.key(a,b);
      if(valid(old?.[k])&&Dogs.owned(s,a)&&Dogs.owned(s,b))(s.pairRead||={})[k]=old[k];
    });
    if(typeof s.displayPage!=='string'||s.displayPage.length>120)delete s.displayPage;
  }
  const metrics=['planted','harvest','fish','tended','help','credit','debit','wins'];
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
    const help=s.help?.day===today?s.help.by.reduce((n,row)=>n+count(row[1]),0):0;
    const wins=Number(!!(s.day===CONTEST.DAY&&s.contest.done&&s.contest.won));
    const values={...j,help,wins,credit:ledger.credit,debit:ledger.debit};
    for(const k of metrics)r[k]=count(r[k])+count(values[k]);
    for(const d of pals)r.dogs[d.id]=(r.dogs[d.id]||0)+1;
    r.mask|=bit;
    const score=wins*100+s.dogs.filter(d=>d.met?.join('-')===today).length*20+
      Math.min(10,pals.length)+['planted','harvest','fish','tended','help'].filter(k=>values[k]).length;
    if(!r.day||score>r.score){r.day=date(s);r.score=score;r.page=page.slice(0,900)}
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
      const star=node('button','',()=>{
        if(s!==Game.s)return;
        const stars=s.bookStars??=[];
        if(stars.includes(m.key))stars.splice(stars.indexOf(m.key),1);else stars.push(m.key);
        Game.save();paintStar();
      });
      function paintStar(){
        const on=!!s.bookStars?.includes(m.key);
        star.textContent=on?'★ 取消收藏':'☆ 收藏';
        star.setAttribute('aria-pressed',String(on));
      }
      paintStar();ui.footer.append(star);
    }
    const finish=pin=>{
      if(s===Game.s){
        if(m.pair&&!m.day)(s.pairRead||={})[m.pair]=date(s);
        if(pin){if(s.displayPage===m.key)delete s.displayPage;else s.displayPage=m.key;}
        if(pin||m.pair&&!m.day)Game.save();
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
    const sum=k=>rows.reduce((n,r)=>n+r[k],0);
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
    for(const [key,label] of [['planted','播種'],['harvest','收成'],['fish','釣魚'],['tended','親手照顧'],['help','小狗值日'],['credit','收入'],['debit','支出']]){
      const item=node('span',label+' ');item.append(node('b',sum(key).toLocaleString()));grid.append(item);
    }
    card.append(grid);return card;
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
      if(!values.length)list.append(node('p',v==='pair'?'櫻花柴犬、花環貴賓和竹簍邊境牧羊犬中，任兩隻成為熟伴就能閱讀短篇。':'這一頁還空著，等你們一起留下回憶。'));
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
