// 沿用各場景已排除不合資格小狗的選項，只在玩家確定時觸發原有操作。
const DogSearch={
  attach(select,s){
    const open=document.createElement('button');
    open.type='button';open.className='dog-find';open.textContent='搜尋小狗';
    open.setAttribute('aria-label',select.getAttribute('aria-label')+' · 搜尋小狗');
    select.after(open);
    open.onclick=()=>{
      if(select.disabled||Game.s!==s)return;
      const d=document.createElement('dialog');
      d.className='dog-results';d.setAttribute('aria-label',open.getAttribute('aria-label'));
      const input=document.createElement('input'),group=document.createElement('select');
      input.type='search';input.className='farm-find';input.placeholder='搜尋犬名';
      input.setAttribute('aria-label',input.placeholder);group.setAttribute('aria-label','小狗篩選');
      ['全部','收藏','隨行',...CONFIG.SEASONS.map(x=>x+'季')].forEach((x,i)=>group.add(new Option(x,i)));
      const cancel=document.createElement('button'),list=document.createElement('div');
      cancel.textContent='取消';cancel.onclick=()=>d.close();
      d.append(input,group,cancel,list);
      const render=()=>{
        list.replaceChildren();
        for(const o of select.options){
          const id=o.value,dog=Dogs.owned(s,id),g=+group.value;
          if(!dog||o.disabled||!o.text.includes(input.value.trim())||
            (g===1&&!dog.favorite)||(g===2&&!s.party.includes(id))||
            (g>=3&&DOG_BY_ID[id].season!==g-3))continue;
          const b=document.createElement('button');
          b.textContent=(dog.favorite?'★ ':'')+o.text+' · 信賴 '+dog.trust;
          b.onclick=()=>{
            d.close();
            if(!select.isConnected||select.disabled||Game.s!==s||o.parentNode!==select||select.value===id)return;
            select.value=id;select.dispatchEvent(new Event('change'));
          };
          list.append(b);
        }
        if(!list.childElementCount)list.textContent=+group.value===1?'找不到收藏的小狗，可到圖鑑收藏。':'查無符合的小狗';
      };
      input.oninput=group.onchange=render;
      d.onclose=()=>d.remove();select.closest('dialog').append(d);render();d.showModal();
    };
  }
};
