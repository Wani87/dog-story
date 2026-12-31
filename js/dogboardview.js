const DogBoardView=(()=>{
  let dialog, list, meta, owner, lastMonth, lastRev, lastDay;
  // 入口屬於當次圖鑑，關閉後不要從留言板保留整個圖鑑和縮圖。
  const currentButton=()=>document.querySelector('#panel-body .db-entry');
  let composer;
  function node(tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function badge(s,entry=currentButton()){
    if(!entry)return;
    const unread=s.dogBoard?.revision>s.dogBoard?.seenRevision;
    entry.classList.toggle('db-new',unread);
    entry.setAttribute('aria-label','小狗留言板'+(unread?'，有新留言':''));
  }
  function button(s){
    const entry=node('button','dog-board db-entry','小狗留言板');
    entry.append(node('span','','看小狗的心聲  ›'));
    entry.onclick=()=>open(Game.s);
    badge(s,entry);
    return entry;
  }
  function render(s){
    const data=DogBoard.view(s);
    const reset=owner!==s || lastMonth!==data.monthKey;
    const top=reset?0:list.scrollTop;
    const name=id=>DOG_BY_ID[id]?.name||'小狗';
    const shiny=new Set(s.dogs.filter(d=>d.shiny).map(d=>d.id));
    const time=h=>String(h).padStart(2,'0')+':00';
    const [year,month]=data.monthKey.split('-');
    const fragment=document.createDocumentFragment();
    function author(id,when,small,player){
      const row=node('div','db-author');
      const info=node('div');
      info.append(node('b','',player?'我':name(id)),node('time','',when));
      if(player){
        const portrait=node('canvas','db-me'),sheet=Assets.get(World.actors.hero.sheet||'hero')||Assets.get('hero');
        portrait.width=portrait.height=96;
        if(sheet?.source)portrait.getContext('2d').drawImage(sheet.source,0,0,sheet.source.width/sheet.frames,sheet.source.height,0,0,96,96);
        row.append(portrait);
      }
      else if(DOG_BY_ID[id])row.append(DogUI.thumb(id,small?72:112,0,shiny.has(id)));
      row.append(info);
      return row;
    }
    meta.textContent='第 '+year+' 年　'+month+' 月 '+data.day+' 日　·　本月 '+data.posts.length+' 則';
    if(data.isMonthEnd)fragment.append(node('p','db-note','今晚睡醒後，這個月的留言就會清空。'));
    if(!data.posts.length)fragment.append(node('p','db-empty',data.hasDogs?'今天的留言還沒送到。':'可以先寫張紙條。等第一位小夥伴到家，牠也會來留言。'));
    for(const p of data.posts){
      const card=node('article');
      card.dataset.post=p.id;
      const head=author(p.authorId,month+' 月 '+p.day+' 日　'+time(p.hour),false,p.player);
      if(p.day===data.day)head.append(node('span','','今天'));
      card.append(head,node('p','',p.text));
      if(p.life?.length&&typeof FarmLog!=='undefined'){
        const extra=node('details','db-life');
        extra.append(node('summary','','今天還想告訴你 · '+p.life.length));
        for(const k of p.life)extra.append(node('p','',FarmLog.remarks[k]));
        card.append(extra);
      }
      if(p.likeIds.length)card.append(node('div','db-likes','♥　'+p.likeIds.map(name).join('、')+' 按了讚'));
      for(const r of p.replies){
        const reply=node('div','db-reply');
        const when=(r.day&&r.day!==p.day?r.day+' 日　':'')+time(r.hour);
        reply.append(author(r.authorId,when,true,r.player),node('p','',r.text));
        card.append(reply);
      }
      if(!p.player){
        const respond=node('button','db-respond','回覆');
        respond.setAttribute('aria-label','回覆'+name(p.authorId));
        respond.onclick=()=>composer.respond(p.id,name(p.authorId));
        card.append(respond);
      }
      fragment.append(card);
    }
    if(reset)composer.reset();
    list.replaceChildren(fragment);list.scrollTop=top;
    owner=s;lastMonth=data.monthKey;lastRev=data.revision;lastDay=data.day;
    if(dialog.open && data.unread && !composer.sending && DogBoard.markRead(s,data.revision))Game.save();
    badge(s);
  }
  function refresh(s){
    badge(s);
    if(!dialog?.open)return;
    if(owner!==s || lastRev!==s.dogBoard?.revision || lastDay!==s.day || lastMonth!==s.dogBoard?.monthKey)render(s);
  }
  function compose(dlg){
    const form=node('form','db-compose'),input=node('textarea'),send=node('button','db-send','送出');
    const target=node('button','db-target'),hint=node('small'),count=node('small');
    let parent=null,sending=false;
    input.rows=1;input.placeholder='想跟小狗說什麼？';input.setAttribute('aria-label','寫留言');
    target.type='button';send.type='submit';hint.setAttribute('role','status');
    const change=()=>{
      const n=Array.from(input.value.trim()).length;
      count.textContent=n+' / '+DogBoard.limit;
      input.style.height='48px';
      if(innerHeight>480&&input.value)input.style.height=Math.min(96,Math.max(48,input.scrollHeight+2))+'px';
      send.disabled=sending||!n||n>DogBoard.limit;
      hint.textContent=n>DogBoard.limit?'文字太長，請縮短留言':'隨存檔保存，每月清空';
    };
    function respond(id,name){
      if(sending)return;
      parent=id;target.hidden=!id;
      target.textContent=id?'回覆 '+name+'　✕':'';
      if(id)input.focus({preventScroll:true});
    }
    function reset(){input.value='';respond(null);change()}
    input.oninput=change;
    target.onclick=()=>{respond(null);input.focus()};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(send.disabled||sending||owner!==Game.s)return;
      const game=owner,thread=parent;
      sending=true;send.disabled=true;input.readOnly=true;
      const status=await Game.commit(state=>DogBoard.write(state,input.value,thread));
      sending=false;input.readOnly=false;
      if(!dlg.open||game!==Game.s)return;
      change();
      if(status!=='ok'){hint.textContent='未能儲存，請再試一次';return}
      reset();input.blur();
      render(game);
      const card=Array.from(list.querySelectorAll('article')).find(c=>c.dataset.post===thread);
      if(card)card.scrollIntoView({block:'end',behavior:'instant'});else list.scrollTop=0;
      hint.textContent=thread?'已回覆':'已留言';
    };
    form.append(target,input,send,hint,count);dlg.append(form);
    return {reset,respond,get sending(){return sending}};
  }
  function open(s){
    if(dialog?.open)return refresh(s);
    const dlg=node('dialog','dog-board db-window');
    dialog=dlg;dlg.setAttribute('aria-label','小狗留言板');
    const header=node('header'), title=node('div'), close=node('button','','✕');
    meta=node('div','db-meta');list=node('section','db-feed');list.tabIndex=0;
    title.append(node('h2','','小狗留言板'),meta);
    close.setAttribute('aria-label','關閉留言板');close.onclick=()=>dlg.close();
    header.append(title,close);dlg.append(header,list);
    composer=compose(dlg);
    const fit=()=>{
      if(!window.visualViewport)return;
      dlg.style.maxHeight=Math.floor(visualViewport.height*.94)+'px';
      dlg.style.top=(2*visualViewport.offsetTop+visualViewport.height-innerHeight)+'px';
    };
    window.visualViewport?.addEventListener('resize',fit);
    window.visualViewport?.addEventListener('scroll',fit);
    fit();
    dlg.onkeydown=e=>e.stopPropagation();
    dlg.onclose=()=>{
      window.visualViewport?.removeEventListener('resize',fit);
      window.visualViewport?.removeEventListener('scroll',fit);
      dlg.remove();
      if(dialog===dlg){owner=dialog=list=meta=composer=null;currentButton()?.focus({preventScroll:true})}
    };
    document.body.append(dlg);
    dlg.showModal();
    render(s);
  }
  let sign;
  function scene(blocked){
    const spot=World.SPOTS.dogBoard;
    const pt=!blocked&&World.area==='farm'&&spot&&World.toScreen(spot,2.12);
    if(!pt||pt.x<26||pt.x>innerWidth-26||pt.top<70||pt.top>innerHeight-110){
      if(sign?.isConnected)sign.remove();
      return;
    }
    if(!sign){
      sign=node('button','m-pin db-pin','小狗留言板');
      sign.type='button';
      sign.onclick=()=>{if(World.area==='farm'&&World.canMove())open(Game.s)};
    }
    const b=Game.s.dogBoard;
    sign.classList.toggle('db-new',b?.revision>b?.seenRevision);
    sign.style.left=Math.max(53,Math.min(innerWidth-53,pt.x))+'px';
    sign.style.top=pt.top+'px';
    if(!sign.isConnected)document.body.append(sign);
  }
  Game.onChange(refresh);
  return {open,button,refresh,scene};
})();
