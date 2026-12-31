// 一起長大的日子。閱讀進度只在章末提交，重讀不寫入。偏好另存，不改初次選擇。
const TwigStory = (() => {
  const id = 'shiba_sakura';
  const titles = ['別拔掉', '空了一小塊', '留給你的位置'];
  const stamps = ['奇怪的小木枝', '還記得那一天', '田邊那根歪木枝'];
  const stages = [1, 3, 4];
  const options = [['繫上小布條', '用白石壓穩'], ['坐下陪牠', '一起跑回去']];
  function restore(d) {
    if (!d.twig) return;
    const t = d.twig;
    if (typeof t !== 'object' || Array.isArray(t)) { delete d.twig; return; }
    const valid = n => n === 0 || n === 1;
    const done = valid(t.mark) ? (valid(t.play) ? (t.end === true ? 3 : 2) : 1) : 0;
    d.twig = {
      ...(done ? {mark:t.mark} : {}), ...(done >= 2 ? {play:t.play} : {}), ...(done === 3 ? {end:true} : {}),
      ...(done && valid(t.decor) ? {decor:t.decor} : {}), ...(done >= 2 && valid(t.habit) ? {habit:t.habit} : {}),
      ...(t.mute === true ? {mute:true} : {}),
      ...(Number.isInteger(t.invited) && t.invited >= 1 && t.invited <= 3 ? {invited:t.invited} : {})
    };
  }
  function status(d) {
    const t = d.twig || {}, done = t.end ? 3 : t.play != null ? 2 : t.mark != null ? 1 : 0;
    const stage = Dogs.growth(d).stage;
    return { done, stage, available: done < 3 && stage >= stages[done], decor:t.decor ?? t.mark, habit:t.habit ?? t.play };
  }
  function pages(n, d, choice) {
    const {decor, habit} = status(d);
    const pal = Pals.of(Game.s,id).find(p=>p.n >= PALS.NEED);
    if (n === 0) return [
      '你扛起農具往家走。走了好幾步，身後卻少了那串熟悉的腳步聲。',
      '櫻花柴犬正忙著把一根歪木枝插進田埂。左爪撥一點土，右爪再拍兩下。木枝還是歪的。',
      '你伸手想拔，牠趕緊用下巴壓住你的手。\n「汪！」\n好吧，讓它留在這裡。可是風一吹，它又要倒了。',
      choice === 1 ? '你撿了顆扁扁的白石，抵住木枝。牠也撿來一顆，小心地擱在你的鞋尖上。' :
        '你把一小截布條繫在枝頭。牠追著飄動的布尾轉了一圈，回頭看你，尾巴也跟著搖。'
    ];
    if (n === 1) return [
      '收完最後一株作物，櫻花柴犬照例跑向那根木枝。今天牠還用鼻子拱了拱你的手，要你跟上。',
      decor === 1 ? '白石被踢到了田溝。牠一路用鼻尖推著石頭，直到它穩穩抵住那根木枝。' :
        '布條在風裡打了結。牠用門牙輕輕咬住一角，拉了幾次，總算又讓布尾飄了起來。',
      '牠在木枝旁坐好。你蹲下來，才看見兩排葉子中間空了一小塊。\n從這裡，剛好看得見你們第一次相遇的田角。',
      choice === 1 ? '你試著往田角跑了兩步。牠立刻衝到前頭，又折回來接你。這一次，你們一起跑到了那裡。' :
        '你在牠旁邊坐下。日光一寸寸爬過田埂。等你起身，褲腳上已經印了一個小小的泥爪印。'
    ];
    return [
      '傍晚，櫻花柴犬叼著一根短木枝跑回來。牠在田埂前煞住腳，差一點就翻了個跟頭。',
      (decor === 1 ? '白石還在老地方。' : '小布條在風裡晃呀晃。') + '牠在舊木枝旁插下新的一根。一高一低，都有點歪。',
      '牠坐了下來，抬頭看看你，往旁邊挪了一步。又挪了一步。\n空出來的地方，剛好夠你坐下。',
      (habit === 1 ? '牠照老規矩往田角跑了兩步，便停下來等你。' : '你才坐穩，牠就把下巴輕輕擱在你膝上。') +
        (pal ? DOG_BY_ID[pal.id].name + '也在不遠處坐了下來。' : '') + '\n\n原來，牠一直替你留著一個位置。'
    ];
  }
  function button(label, fn) {
    const b = document.createElement('button'); b.type='button'; b.textContent=label; b.onclick=fn; return b;
  }
  function read(n, refresh, who=id) {
    const s=Game.s, d=Dogs.owned(s,who), tale=DogTales.info(who);
    const names=tale?.titles || titles;
    if (!d || !titles[n] || document.getElementById('twig-story')) return;
    const {done,available} = status(d), replay = n < done;
    if (!replay && (n !== done || !available)) return;
    const dialog = document.createElement('dialog');
    if(who==='isle_lantern')dialog.classList.add('pilot-tale');
    dialog.id='twig-story'; dialog.setAttribute('aria-labelledby','twig-heading');
    dialog.innerHTML='<header><small></small><button type="button">先收起</button></header><h2 id="twig-heading"></h2><section aria-hidden="true"></section><p aria-live="polite"></p><footer></footer>';
    const find = q => dialog.querySelector(q);
    let page = 0, choice = replay ? (n === 0 ? status(d).decor : status(d).habit) : undefined;
    const finish = () => {
      if (Game.s !== s || !dialog.open) return;
      if (!replay && status(d).done === n && status(d).available && (n === 2 || choice != null)) {
        const t = d.twig ||= {};
        if (n === 2) t.end = true;
        else t[n === 0 ? 'mark' : 'play'] = choice;
        Game.save(); World.syncTwigs();
      }
      dialog.close();
    };
    function render() {
      const scene=find('section'), footer=find('footer'), last=page===3;
      find('small').textContent=DOG_BY_ID[who].name+'　·　'+(tale?.title || '田邊那根歪木枝')+'　'+(page+1)+' / 4';
      find('h2').textContent=['第一章','第二章','最終章'][n]+'　'+names[n];
      const line=(tale?DogTales.pages(d,n,choice,status(d)):pages(n,d,choice))[page];
      const pose=/跑|躍|跳起|衝|奔/.test(line)?2:/坐|睡|趴|依偎|靠|枕/.test(line)?0:1;
      const view=DogTales.view(who,n*4+page);
      scene.replaceChildren(DogUI.thumb(who,view==='detail'?62:84,pose,d.shiny));
      scene.dataset.view=view;
      const decor = n ? status(d).decor : last ? choice : null;
      if(!tale) scene.append(marker(decor,n===2 && page>0));
      else scene.dataset.job=DOG_BY_ID[who].trigger;
      Meadow.chapter(scene,d,page,n);
      scene.classList.remove('story-plate');
      scene.style.removeProperty('aspect-ratio');
      const card=DogTales.card(who,n,page,decor,n===1?choice:status(d).habit);
      const token=DogTales.token(who,n*4+page,decor,n===1?choice:status(d).habit);
      const badge=token?new Image():null;
      if(badge){
        badge.alt='';
        badge.dataset.prop=token;
        badge.className='memory-choice';
        scene.append(badge);
        Art.pic(token).then(uri=>{if(uri)badge.src=uri;else badge.remove()});
      }
      // The second decision gets the actual dog's pose, separate from the player's cue.
      const reaction=n===1&&last&&!Dogs.isShiny(d)?document.createElement('span'):null;
      if(reaction){
        const action=(tale?.options||options)[1][choice];
        const poseKey=({'輕聲誇牠':'look','拍手叫好':'tail','並肩坐下':'lie','伸個懶腰':'stretch',
          '摸摸耳朵':'hello','碰碰鼻尖':'sniff','吹聲短哨':'alert','招招手':'hello',
          '坐下陪牠':'lie','一起跑回去':'run'})[action]||'look';
        reaction.className='story-reaction';
        if(card==='memo_fixb_0'){reaction.style.top='4px';reaction.style.bottom='auto'}
        const kind=poseKey==='run'?'gait':'life';
        reaction.dataset.prop=kind+'-'+who+'-'+poseKey;
        const original=scene.querySelector('canvas');
        scene.append(reaction);
        Art.needPoses(kind,who).then(poses=>{
          const uri=poses?.[poseKey];
          if(!uri){reaction.remove();return}
          reaction.style.backgroundImage='url("'+uri+'")';
          reaction.dataset.ready='1';
          if(original)original.hidden=true;
        }).catch(()=>reaction.remove());
      }
      if(card){
        const anchor=scene.firstElementChild;
        Art.pic(card).then(async uri=>{
          if(!uri)return;
          const art=new Image();
          art.src=uri;
          try { await art.decode(); } catch { return; }
          if(!scene.isConnected || scene.firstElementChild!==anchor)return;
          scene.dataset.scene=card;
          // 領航犬的手勢和動作已畫在圖內。缺圖時仍保留原來的提示。
          if(who==='isle_lantern')scene.replaceChildren();
          else scene.replaceChildren(...[badge,reaction].filter(Boolean));
          scene.classList.add('story-plate');
          if(who===id && n===2 && last){
            const pal=Pals.of(s,id).find(p=>p.n>=PALS.NEED);
            if(pal){
              const friend=DogUI.thumb(pal.id,64,0,Dogs.owned(s,pal.id).shiny);
              friend.className='memory-friend';
              friend.dataset.prop=pal.id;
              scene.append(friend);
            }
          }
          scene.style.backgroundImage='url("'+uri+'")';
          scene.style.aspectRatio=art.naturalWidth+' / '+art.naturalHeight;
          scene.style.backgroundSize='100% 100%';
        });
      }
      find('p').textContent=line;
      footer.replaceChildren();
      const go = i => { page=i; render(); };
      if (page) footer.append(button('上一頁',()=>go(page-1)));
      if (last) footer.append(button(replay ? '讀完了' : '收進回憶簿',finish));
      else if (page === 2 && !replay && n < 2) {
        (tale?.options || options)[n].forEach((text,i)=>footer.append(button(text,()=>{choice=i;go(3);})));
      } else {
        if (!page) footer.append(button(replay || n===2 ? '跳到結尾' : '跳到選擇',()=>go(replay || n===2 ? 3 : 2)));
        footer.append(button('下一頁',()=>go(page+1)));
      }
      dialog.scrollTop=0;
      if (dialog.open) footer.lastElementChild.focus({preventScroll:true});
    }
    find('header button').onclick=()=>dialog.close();
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    dialog.onclose=()=>{dialog.remove(); if (Game.s===s && refresh) refresh();};
    document.body.appendChild(dialog); render(); dialog.showModal();
  }
  // 木枝是介面上的小記號，不占田地、家具格或碰撞範圍。
  function marker(decor, double) {
    const m=document.createElement('span');
    m.className='twig-mark' + (double ? ' pair' : '');
    const key=decor===1?'twig_stone':decor===0?'twig_ribbon':'twig_plain';
    Art.pic('twig_plain').then(()=>{
      for(const code of double?[key,'twig_short']:[key]){
        const uri=Art.icon(code);
        if(!uri)continue;
        const img=new Image();
        img.alt=''; img.src=uri; img.dataset.prop=code;
        m.append(img);
      }
    });
    m.setAttribute('aria-label',decor===1 ? '木枝與白石' : decor===0 ? '繫著布條的木枝' : '木枝');
    return m;
  }
  function shelf(box,d) {
    const tale=DogTales.info(d.id);
    if(d.id!==id && !tale) return;
    const wrap=document.createElement('section'); wrap.className='twig-shelf'; box.append(wrap);
    function fill() {
      const {done,available,decor,habit}=status(d);
      wrap.innerHTML='<h4></h4>'; wrap.firstChild.textContent='我的故事　·　'+(tale?.title || '田邊那根歪木枝');
      (tale?.titles || titles).forEach((title,n)=>{
        const step=DOG_GROWTH[stages[n]], locked=n>=done && (n!==done || !available);
        const label=n<done ? (tale?'重讀':'重讀 · '+stamps[n]) : locked ? n>done ? '先讀完上一章' : '信賴 '+step.trust+' 或相處 '+step.days+' 天' : '現在看';
        const b=button(['一','二','終'][n]+'　'+title,()=>read(n,fill,d.id));
        const note=document.createElement('small'); note.textContent=label;
        b.append(note); b.disabled=locked; wrap.append(b);
      });
      PromiseBook.shelf(wrap,d,fill);
      const settings=document.createElement('div'); wrap.append(settings);
      function set(key,value) { (d.twig ||= {})[key]=value; Game.save(); World.syncTwigs(); fill(); }
      if(done) settings.append(button(tale?'改為'+tale.options[0][1-decor]:decor?'改繫布條':'改放白石',()=>set('decor',1-decor)));
      if(done>=2) settings.append(button(tale?'改為'+tale.options[1][1-habit]:habit?'改成坐下陪牠':'改成一起跑',()=>set('habit',1-habit)));
      const place={farm:'田邊',fish:'溪邊',patrol:'山徑'}[DOG_BY_ID[d.id].trigger];
      if(!Game.s.flags.muteDogStories) settings.append(button((d.twig?.mute?'開啟':'關閉')+place+'提示',()=>set('mute',!d.twig?.mute)));
      settings.append(button((Game.s.flags.muteDogStories?'開啟':'關閉')+'全隊故事提示',()=>{
        Game.s.flags.muteDogStories=!Game.s.flags.muteDogStories; Game.save(); fill();
      }));
    }
      fill();
  }
  function invite(box,skill) {
    const d=skill.dog, {done,available}=status(d);
    const n=PromiseBook.next(d);
    if(Game.s.flags.muteDogStories||d.twig?.mute)return false;
    if(n===null?(!available||d.twig?.invited>=done+1):d.afterNotice===n+1)return false;
    const today=Wild.dayKey(Game.s);
    if (Game.s.flags.twigNotice===today || Game.s.flags.majorMoment===today) return;
    if(n===null)(d.twig ||= {}).invited=done+1;else d.afterNotice=n+1;
    Game.s.flags.twigNotice=today;
    Game.save();
    const names=DogTales.info(d.id)?.titles || titles;
    const b=button(DOG_BY_ID[d.id].name+'在等你 · '+(n===null?names[done]:PromiseBook.tales[d.id].titles[n]),()=>{if(!Busy.is())n===null?read(done,null,d.id):PromiseBook.read(d,n);});
    b.className='twig-invite'; box.append(b); return true;
  }
  return {id,restore,status,read,shelf,invite};
})();
