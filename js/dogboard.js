// 留言板僅在遊戲狀態變更時結算。抽取依貼文鍵固定，不消耗遊戲亂數。
const DogBoard = (() => {
  const month = s => s.year+'-'+s.month;
  const dayNo = s => ((s.year-1)*CONFIG.MONTHS_PER_YEAR+s.month-1)*CONFIG.DAYS_PER_MONTH+s.day-1;
  function roll(key) {
    let n=1779033703;
    for(const ch of key) n=Math.imul(n^ch.charCodeAt(0),3432918353);
    n=Math.imul(n^(n>>>16),2246822507);
    return ((n^(n>>>13))>>>0)/4294967296;
  }
  const topic = id => {
    const [group,i]=String(id).split('/');
    return Object.hasOwn(DogBoardText,group) && DogBoardText[group][i];
  };
  function choose(s,posts,group,id) {
    const recent=new Set(posts.filter(p=>s.day-p.day<=7).map(p=>p.topicId));
    const all=DogBoardText[group].map((_,i)=>group+'/'+i);
    const fresh=all.filter(k=>!recent.has(k));
    const pool=fresh.length?fresh:all.filter(k=>k!==posts.find(p=>p.topicId.startsWith(group+'/'))?.topicId);
    return pool[Math.floor(roll(id)*pool.length)]||all[0];
  }
  function event(s,date,b) {
    const j=s.journal?.date===date?s.journal:{};
    if(s.dogs.length>b.count && b.count>0)return 'join';
    if(s.ranch?.care?.day===date && s.ranch.care.count>0)return 'ranch';
    if(s.flags?.tripOpen)return 'patrol';
    return j.fish>0?'fish':j.harvest>0?'harvest':null;
  }
  function react(s,p,h,at) {
    const seed=p.id+'/'+h, peers=s.dogs.map(d=>d.id).filter(i=>i!==p.authorId);
    const lines=topic(p.topicId);
    // 歡迎文的回覆也是前輩口吻，新來的小狗可以按讚。
    const candidates=peers.filter(i=>!p.newcomers?.includes(i)&&!p.replies.some(r=>r.authorId===i));
    if(candidates.length && lines[p.replies.length+1] && roll(seed+'reply')<.37){
      const urn=candidates.concat(candidates.filter(i=>Pals.isPal(s,p.authorId,i)));
      p.replies.push({authorId:urn[Math.floor(roll(seed)*urn.length)],hour:at,text:lines[p.replies.length+1]});
    }
    const voters=peers.filter(i=>!p.likeIds.includes(i));
    if(roll(seed+'like')<.55){
      const n=roll(seed+'two')<.4?2:1;
      for(let i=0;i<n&&voters.length&&p.likeIds.length<4;i++)
        p.likeIds.push(voters.splice(Math.floor(roll(seed+'v'+i)*voters.length),1)[0]);
    }
  }
  function sync(s,bed=false) {
    const key=month(s), date=key+'-'+s.day, prev=s.dogBoard;
    const rev=Number.isSafeInteger(prev?.revision)?prev.revision:0;
    const old=prev?.monthKey===key?prev:{version:1,monthKey:key,posts:[],revision:rev,seenRevision:rev,count:s.dogs.length};
    const b={...old,posts:old.posts.slice(),count:s.dogs.length};
    const now=Math.floor(s.hour), today=p=>p.day===s.day;
    const daily=b.posts.filter(today);
    const extra=event(s,date,old);
    function post(kind,group) {
      // Dogs.addDog 會追加到名單尾端，取加入前的成員來迎接新夥伴。
      const welcome=group==='join';
      const id=date+'-'+kind, dogs=welcome?s.dogs.slice(0,old.count):s.dogs;
      const index=(dayNo(s)+(kind==='event'?1:0))%dogs.length;
      let d=dogs[index];
      const last=b.posts.find(p=>p.id.endsWith('-morning'));
      if(last?.authorId===d.id && dogs.length>1)d=dogs[(index+1)%dogs.length];
      if(!group) {
        group=['keen','greedy','lucky','diligent'].includes(d.trait)?d.trait:'keen';
        if(typeof Meadow!=='undefined' && Meadow.weather?.(s)==='雨' && roll(id+'rain')<.45)group='weather';
      }
      const topicId=choose(s,b.posts,group,id);
      b.posts.unshift({id,day:s.day,hour:now,authorId:d.id,topicId,text:topic(topicId)[0],replies:[],likeIds:[],through:now-1});
      if(welcome)b.posts[0].newcomers=s.dogs.slice(old.count).map(d=>d.id);
      b.revision++;
    }
    if(s.dogs.length && !daily.length)post('morning');
    if(s.dogs.length && extra && !daily.some(p=>p.id.endsWith('-event')))post('event',extra);
    // 每天沿用一則現有犬帖附記生活反應，不擠掉迎新或玩家留言。
    if(typeof FarmLog!=='undefined'&&s.dogs.length){
      const i=b.posts.findIndex(p=>today(p)&&p.id.endsWith('-morning'));
      const kinds=[...new Set(FarmLog.current(s).map(e=>e.kind))];
      if(i>=0&&kinds.length&&kinds.some(k=>!b.posts[i].life?.includes(k))){
        b.posts[i]={...b.posts[i],life:kinds};b.revision++;
      }
    }
    // 遇到跨時段或提早睡覺，只處理尚未結算且不早於發文的時段。
    b.posts.forEach((p,i)=>{
      if(!today(p))return;
      for(const h of [12,18]){
        if(p.through>=h || (!bed && now<h))continue;
        const next={...p,through:h,replies:p.replies.slice(),likeIds:p.likeIds.slice()};
        react(s,next,h,Math.min(h,now));
        if(next.replies.length!==p.replies.length || next.likeIds.length!==p.likeIds.length)b.revision++;
        b.posts[i]=p=next;
      }
    });
    s.dogBoard=b;
  }
  // 玩家留言獨立保存，不占小狗的兩個每日發文位置。
  const limit=120;
  function clean(text){
    return typeof text==='string'?text.replace(/[\u0000-\u001f\u007f]/g,' ').trim():'';
  }
  function answer(text,id){
    const choices=[
      [/難過|傷心|好累|辛苦|想哭|不開心|孤單|不舒服/,['我的肩膀有點矮，靠在我身上也可以喔。','我把球放下了。今天就靜靜陪著你。']],
      [/晚安|睡覺|好夢/,['晚安！夢裡見，記得帶上我的球。','我幫你暖好被子了，快來。']],
      [/早安|早上好/,['早安！我的尾巴比我還早醒。','早呀，今天第一個抱抱可以給我嗎？']],
      [/散步|出門|玩球|一起玩/,['我已經在門口了！這次換我帶路好嗎？','我把最喜歡的球也帶上！']],
      [/吃|餓|點心|零食|餅乾/,['你剛剛是不是說到吃的？我的耳朵自己豎起來了！','我已經坐好了，還會握手喔。']],
      [/愛|喜歡|想你|可愛|抱抱|摸摸/,['我也最喜歡你了！搖尾巴搖到屁股都在晃。','讓我靠近一點，這樣你就摸得到我的頭了。']],
      [/謝謝|好棒|真棒|乖/,['我把這句話記在心裡了。明天還想再聽一次！','被你誇獎的時候，尾巴怎麼都停不下來。']]
    ];
    const lines=choices.find(([re])=>re.test(text))?.[1]||['我有看到喔！還把鼻印留在紙上了。','我在狗屋旁等你，還想聽你多說一點。','我認得你的字！讀完忍不住搖了搖尾巴。','收到！我把這張紙貼在每天都看得到的地方。'];
    return lines[Math.floor(roll(id+'answer')*lines.length)];
  }
  function write(s,value,parent=null){
    const text=clean(value);
    if(!text||Array.from(text).length>limit)return false;
    const prev=s.dogBoard;
    sync(s);
    const b=s.dogBoard, thread=parent&&b.posts.find(p=>p.id===parent);
    if(parent!==null&&!thread){s.dogBoard=prev;return false}
    const notes=b.notes||[],id=b.monthKey+'-me-'+(b.revision+1);
    const note={id,day:s.day,hour:Math.floor(s.hour),text,parent};
    if(s.dogs.length){
      const dog=thread?.authorId||s.dogs[notes.length%s.dogs.length].id;
      note.response={authorId:dog,text:answer(text,id),hour:note.hour};
    }
    b.notes=[note,...notes];b.revision++;
    return ()=>{s.dogBoard=prev};
  }
  function restore(s) {
    const b=s.dogBoard, owned=new Set(s.dogs.map(d=>d.id)), ids=new Set();
    const valid=p=>{
      if(!p || !Number.isInteger(p.day)||p.day<1||p.day>s.day||ids.has(p.id))return false;
      ids.add(p.id);
      const prefix=month(s)+'-'+p.day+'-';
      if(!['morning','event'].some(k=>p.id===prefix+k)||!owned.has(p.authorId)||
        !Number.isInteger(p.hour)||p.hour<6||p.hour>22||!Number.isInteger(p.through)||p.through<p.hour-1||
        !Array.isArray(p.replies)||p.replies.length>2||!Array.isArray(p.likeIds)||p.likeIds.length>4)return false;
      if(p.newcomers!==undefined&&(!Array.isArray(p.newcomers)||p.newcomers.length>owned.size||
        !p.newcomers.every(id=>owned.has(id)&&id!==p.authorId)))return false;
      if(p.life!==undefined){
        if(!Array.isArray(p.life)||typeof FarmLog==='undefined')delete p.life;
        else p.life=[...new Set(p.life.filter(k=>typeof k==='string'&&Object.hasOwn(FarmLog.remarks,k)))];
      }
      const lines=topic(p.topicId);
      const peers=a=>new Set(a).size===a.length && a.every(i=>i!==p.authorId && owned.has(i));
      return Array.isArray(lines)&&p.text===lines[0]&&peers(p.likeIds)&&peers(p.replies.map(r=>r?.authorId))&&
        p.replies.every((r,i)=>Number.isInteger(r.hour)&&r.hour>=p.hour&&r.hour<=22&&r.text===lines[i+1]);
    };
    if(b?.version!==1||b.monthKey!==month(s)||!Number.isSafeInteger(b.revision)||b.revision<0||
      !Number.isSafeInteger(b.seenRevision)||b.seenRevision<0||b.seenRevision>b.revision||
      !Array.isArray(b.posts)||b.posts.length>CONFIG.DAYS_PER_MONTH*2||!b.posts.every(valid))delete s.dogBoard;
    else {
      b.count=s.dogs.length;
      if(b.notes!==undefined){
        const validNote=n=>{
          if(!n||typeof n.id!=='string'||!n.id.startsWith(month(s)+'-me-')||ids.has(n.id)||
            !Number.isInteger(n.day)||n.day<1||n.day>s.day||!Number.isInteger(n.hour)||n.hour<6||n.hour>22||
            !clean(n.text)||Array.from(n.text).length>limit||
            (n.parent!==null&&!b.posts.some(p=>p.id===n.parent)))return false;
          ids.add(n.id);
          return !n.response||(owned.has(n.response.authorId)&&n.response.hour===n.hour&&
            typeof n.response.text==='string'&&n.response.text.length<=200);
        };
        b.notes=Array.isArray(b.notes)?b.notes.filter(validNote):[];
      }
    }
    sync(s);
  }
  function view(s) {
    const b=s.dogBoard?.monthKey===month(s)?s.dogBoard:null;
    const posts=(b?.posts||[]).map(({through,newcomers,...p})=>({...p,...(p.life?{life:p.life.slice()}:{}),replies:p.replies.map(r=>({...r})),likeIds:p.likeIds.slice()}));
    const threads=new Map(posts.map(p=>[p.id,p])),mine=[];
    for(const n of (b?.notes||[]).slice().reverse()){
      const item={id:n.id,player:true,text:n.text,day:n.day,hour:n.hour};
      if(n.parent){
        const replies=threads.get(n.parent)?.replies;
        if(replies){
          replies.push(item);
          if(n.response)replies.push({...n.response,day:n.day});
        }
      }else mine.unshift({...item,likeIds:[],replies:n.response?[{...n.response}]:[]});
    }
    for(const p of posts)p.replies.sort((a,b)=>(a.day||p.day)-(b.day||p.day)||a.hour-b.hour);
    return {monthKey:month(s),day:s.day,isMonthEnd:s.day===CONFIG.DAYS_PER_MONTH,hasDogs:!!s.dogs.length,
      revision:b?.revision||0,unread:!!b&&b.revision>b.seenRevision,
      posts:mine.concat(posts).sort((a,b)=>b.day-a.day||b.hour-a.hour)};
  }
  function markRead(s,revision) {
    const b=s.dogBoard;
    if(!b||b.monthKey!==month(s)||revision!==b.revision||revision===b.seenRevision)return false;
    b.seenRevision=revision;
    return true;
  }
  return {sync,restore,view,markRead,write,limit};
})();
