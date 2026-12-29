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
      const lines=topic(p.topicId);
      const peers=a=>new Set(a).size===a.length && a.every(i=>i!==p.authorId && owned.has(i));
      return Array.isArray(lines)&&p.text===lines[0]&&peers(p.likeIds)&&peers(p.replies.map(r=>r?.authorId))&&
        p.replies.every((r,i)=>Number.isInteger(r.hour)&&r.hour>=p.hour&&r.hour<=22&&r.text===lines[i+1]);
    };
    if(b?.version!==1||b.monthKey!==month(s)||!Number.isSafeInteger(b.revision)||b.revision<0||
      !Number.isSafeInteger(b.seenRevision)||b.seenRevision<0||b.seenRevision>b.revision||
      !Array.isArray(b.posts)||b.posts.length>CONFIG.DAYS_PER_MONTH*2||!b.posts.every(valid))delete s.dogBoard;
    else b.count=s.dogs.length;
    sync(s);
  }
  function view(s) {
    const b=s.dogBoard?.monthKey===month(s)?s.dogBoard:null;
    return {monthKey:month(s),day:s.day,isMonthEnd:s.day===CONFIG.DAYS_PER_MONTH,hasDogs:!!s.dogs.length,
      revision:b?.revision||0,unread:!!b&&b.revision>b.seenRevision,
      posts:(b?.posts||[]).map(({through,newcomers,...p})=>({...p,replies:p.replies.map(r=>({...r})),likeIds:p.likeIds.slice()}))};
  }
  function markRead(s,revision) {
    const b=s.dogBoard;
    if(!b||b.monthKey!==month(s)||revision!==b.revision||revision===b.seenRevision)return false;
    b.seenRevision=revision;
    return true;
  }
  return {sync,restore,view,markRead};
})();
