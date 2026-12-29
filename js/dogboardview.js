const DogBoardView=(()=>{
  let dialog, list, meta, owner, lastMonth, lastRev, lastDay, entry;
  function node(tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function badge(s){
    if(!entry)return;
    const unread=s.dogBoard?.revision>s.dogBoard?.seenRevision;
    entry.classList.toggle('db-new',unread);
    entry.setAttribute('aria-label','小狗留言板'+(unread?'，有新留言':''));
  }
  function button(s){
    entry=node('button','dog-board db-entry','小狗留言板');
    entry.append(node('span','','看小狗的心聲  ›'));
    entry.onclick=()=>open(Game.s);
    badge(s);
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
    function author(id,when,small){
      const row=node('div','db-author');
      const info=node('div');
      info.append(node('b','',name(id)),node('time','',when));
      if(DOG_BY_ID[id])row.append(DogUI.thumb(id,small?72:112,0,shiny.has(id)));
      row.append(info);
      return row;
    }
    meta.textContent='第 '+year+' 年　'+month+' 月 '+data.day+' 日　·　本月 '+data.posts.length+' 則';
    if(data.isMonthEnd)fragment.append(node('p','db-note','今晚睡醒後，這個月的留言就會清空。'));
    if(!data.posts.length)fragment.append(node('p','db-empty',data.hasDogs?'今天的留言還沒送到。':'等第一位小夥伴到家，這裡就會有牠的留言了。'));
    for(const p of data.posts){
      const card=node('article');
      const head=author(p.authorId,month+' 月 '+p.day+' 日　'+time(p.hour));
      if(p.day===data.day)head.append(node('span','','今天'));
      card.append(head,node('p','',p.text));
      if(p.likeIds.length)card.append(node('div','db-likes','♥　'+p.likeIds.map(name).join('、')+' 按了讚'));
      for(const r of p.replies){
        const reply=node('div','db-reply');
        reply.append(author(r.authorId,time(r.hour),true),node('p','',r.text));
        card.append(reply);
      }
      fragment.append(card);
    }
    list.replaceChildren(fragment);list.scrollTop=top;
    owner=s;lastMonth=data.monthKey;lastRev=data.revision;lastDay=data.day;
    if(dialog.open && data.unread && DogBoard.markRead(s,data.revision))Game.save();
    badge(s);
  }
  function refresh(s){
    badge(s);
    if(!dialog?.open)return;
    if(owner!==s || lastRev!==s.dogBoard?.revision || lastDay!==s.day || lastMonth!==s.dogBoard?.monthKey)render(s);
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
    dlg.onkeydown=e=>e.stopPropagation();
    dlg.onclose=()=>{
      dlg.remove();
      if(dialog===dlg){owner=dialog=list=meta=null;entry?.focus({preventScroll:true})}
    };
    document.body.append(dlg);
    dlg.showModal();
    render(s);
  }
  Game.onChange(refresh);
  return {open,button,refresh};
})();
