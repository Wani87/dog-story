// 神犬只存在特殊收藏，永遠不寫入 dogs、party 或傳說犬計數。
const Divine = (() => {
  const list = [
    { id:'divine_cedar', size:1.45, spiritSize:2, place:'peak', name:'鈴森', title:'古杉神犬', area:'未知深山', item:'星莓', need:20,
      farewell:'鈴森在斷橋邊搖了最後一聲鈴，轉身把鼻尖貼上你的手心。' },
    { id:'divine_lotus', size:1.35, spiritSize:1.85, place:'pool', name:'澪', title:'水蓮神犬', area:'神秘水潭', item:'傳說魚', need:5,
      farewell:'澪回望水下的石階，甩乾耳朵，跟著你的腳印走上了回家的路。' }
  ];
  const byId = id => list.find(d => d.id === id);
  const awake = (s,d) => s.shrines[d.place] >= (d.place === 'peak' ? 40 : 10);
  function restore(s,data) {
    const out = {};
    for (const d of list) {
      const old = data?.[d.place];
      const given = awake(s,d) && Number.isInteger(old?.given) ? Math.min(d.need,Math.max(0,old.given)) : 0;
      out[d.place] = {given, home:given===d.need && old?.home===true};
    }
    return out;
  }
  const home = s => list.filter(d=>s.divine[d.place].home);
  const keys = d => d.place==='peak' ? ['crop_starberry'] : FISH.filter(f=>f.rarity===3).map(f=>'fish_'+f.id);
  // 使用畫面開啟時的存檔和進度，避免舊選單重送或切換存檔後扣物品。
  function commit(s,d,given,payment) {
    return Game.commit(state=>{
      if (state!==s || !awake(s,d)) return;
      const entry=s.divine[d.place];
      if (entry.home || entry.given!==given) return;
      if (!payment) {
        if (given!==d.need) return;
        entry.home=true;
        return ()=>{ entry.home=false; };
      }
      const {key,n}=payment, count=s.inventory[key];
      if (!keys(d).includes(key) || !Number.isInteger(n) || n<=0 || n>d.need-given || !(count>=n)) return;
      s.inventory[key]=count-n;
      entry.given+=n;
      return ()=>{ entry.given=given; s.inventory[key]=count; };
    });
  }
  function portrait(d,locked=false) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    canvas.className='divine-pic'+(locked?' ghost':'');
    canvas.setAttribute('aria-label',locked?'未現身':d.name);
    Art.needDog(d.id).then(()=>{
      const sheet=Assets.get('dog_'+d.id);
      if (sheet) canvas.getContext('2d').drawImage(sheet.source,0,0,sheet.source.width/3,sheet.source.height,0,0,256,256);
    });
    return canvas;
  }
  function progress(d,entry) {
    return entry.home ? '已回到牧場' : entry.given===d.need ? '上貢圓滿，回秘境接牠回家' :
      d.item+'上貢 '+entry.given+' / '+d.need;
  }
  async function visit(d,button,info) {
    const s=Game.s, entry=s.divine[d.place];
    if (entry.home || !awake(s,d)) return;
    while (!entry.home && Game.s===s) {
      const given=entry.given, left=d.need-given;
      const opts=[];
      if (left) {
        for (const key of keys(d)) {
          const count=Game.count(key), max=Math.min(count,left);
          if (!max) continue;
          for (const n of new Set([1,max])) opts.push({label:'上貢 '+Village.itemInfo(key).name+' ×'+n+'（持有 '+count+'）',value:{key,n}});
        }
      } else opts.push({label:'一起回家',value:'home'});
      const tip=left ? progress(d,entry)+(opts.length?'':'｜背包裡沒有可上貢的'+d.item) : d.farewell;
      opts.push({label:'摸摸'+d.name,value:'pet'});
      const choice=await UI.choose(d.name+' · '+tip,opts,'稍後再來');
      if (!choice || Game.s!==s) return;
      if (choice==='pet') {
        const actions=await Art.needNight(d.id);
        const img=actions[d.place==='peak'?'nuzzle':'shake'];
        const canvas=button.querySelector('canvas');
        if (img) {
          const ctx=canvas.getContext('2d'), w=img.width/2;
          for (let i=0;i<4;i++) {
            ctx.clearRect(0,0,256,256);
            ctx.drawImage(img,(i%2)*w,0,w,img.height,0,0,256,256);
            await new Promise(resolve=>setTimeout(resolve,220));
          }
          canvas.replaceWith(portrait(d));
        }
        info.textContent=d.place==='pool'?'澪甩了甩耳朵，濺了你一身水。':'鈴森閉上眼，把下巴擱在你手上。';
        return;
      }
      const taking=choice==='home';
      if (await commit(s,d,given,taking?null:choice)!=='ok') {
        info.textContent='未能保存，請確認背包與存檔後再試。'; return;
      }
      if (taking) {
        button.remove();
        World.syncDogs(s);
        Sound.play('fanfare');
        info.textContent=d.name+'已回牧場等你。';
        await Spirits.show(d.place,'arrival');
        return;
      }
      Sound.play('sparkle');
      info.textContent=d.name+'收下了禮物。'+progress(d,entry);
      if (entry.given===d.need) await Spirits.show(d.place);
      if (entry.given<d.need && !keys(d).some(k=>Game.count(k)>0)) return;
    }
  }
  function appear(place,map,move,info) {
    const d=list.find(d=>d.place===place), s=Game.s;
    if (!awake(s,d) || s.divine[place].home || map.querySelector('.guardian')) return;
    const b=document.createElement('button'), pool=place==='pool';
    b.className='guardian';
    b.style.left=pool?'59%':'19%';
    b.style.top=pool?'43%':'27%';
    const name=document.createElement('span');
    name.textContent=d.name+' · 上貢';
    if (s.divine[place].given===d.need) name.textContent=d.name+' · 回家';
    b.append(portrait(d),name);
    b.onclick=()=>move(pool?57:20,pool?65:45,async()=>{
      await visit(d,b,info);
      if (s.divine[place].given===d.need) name.textContent=d.name+' · 回家';
    });
    map.querySelector('button').after(b);
    info.textContent=d.name+'在神龕旁等你。'+progress(d,s.divine[place]);
  }
  async function interact(d) {
    const a=World.dogActors[d.id];
    if (!a || !Game.s.divine[d.place].home || World.area!=='farm') return;
    const acts={...ShrineStories.tales[d.place].actions,belly:'摸肚子',eat:'給點心',run:'跑一圈'};
    const choice=await UI.choose(d.title+' · '+d.name,Object.entries(acts).map(([value,label])=>({label,value})),'讓牠休息');
    if (choice) DogLife.divineAct(a,choice);
  }
  function render(box) {
    const s=Game.s, header=document.createElement('h2');
    header.textContent='特殊收藏 · 神級小狗　'+home(s).length+' / 2';
    box.append(header);
    for (const d of list) {
      const entry=s.divine[d.place], seen=awake(s,d);
      const card=document.createElement('article');
      card.className='divine-card '+d.place;
      const body=document.createElement('div');
      const title=document.createElement('strong'), text=document.createElement('p');
      title.textContent=seen?d.title+' · '+d.name:'？？？';
      text.textContent=d.area+'｜'+(seen?progress(d,entry):'完成神龕後現身');
      body.append(title,text);
      if (seen) {
        const story=document.createElement('button');
        story.textContent='重讀故事';
        story.onclick=()=>ShrineStories.read(d.place);
        body.append(story);
      }
      if (entry.given===d.need) Spirits.replay(body,d.place,'form','神獸姿態');
      if (entry.home) Spirits.replay(body,d.place,'arrival','降臨回憶');
      if (entry.home && World.area==='farm') {
        const call=document.createElement('button');
        call.textContent='呼喚'+d.name;
        call.onclick=()=>{
          const a=World.dogActors[d.id];
          if (!a) { UI.toast('小狗還在路上，請稍後再試'); return; }
          DogUI.close(); DogLife.divineAct(a,'come');
        };
        body.append(call);
      }
      card.append(portrait(d,!seen),body); box.append(card);
    }
    Spirits.gallery(box,s);
    const note=document.createElement('p');
    note.className='hint';
    note.textContent='回到秘境點選神犬，可分次上貢。神犬只在牧場陪伴你，不占隨行名額，也沒有能力加成。';
    box.append(note);
  }
  return {list,byId,home,restore,appear,render,interact,commit,portrait};
})();
