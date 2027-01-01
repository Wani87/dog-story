// 小狗相關介面：野生小狗遇見事件、圖鑑與出戰選擇、夜間陪伴面板
const DogUI = (() => {
  const $ = id => document.getElementById(id);
  const SEASON_ICON = ['🌸 春', '☀️ 夏', '🍁 秋', '❄️ 冬'];

  const lazy = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) if (isIntersecting) {
      lazy.unobserve(target);
      if (target.isConnected) target.paint();
    }
  }, {rootMargin:'120px'});
  const forget = () => document.querySelectorAll('.dex-grid canvas').forEach(c => lazy.unobserve(c));
  function thumb(id, size = 72, frame = 0, shiny = false, { defer = false, opponent = false } = {}) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const draw = () => {
      const sh = Assets.get(Assets.dogSheetName(id, shiny)), fw = sh.source.width / sh.frames, g = c.getContext('2d');
      g.clearRect(0, 0, size, size); g.drawImage(sh.source, frame * fw, 0, fw, sh.source.height, 0, 0, size, size);
      // 對手只借用同款犬圖，不能登記為我方可換裝的頭像。
      if(!opponent && typeof FineryUI!=='undefined')FineryUI.draw(g,size,id,frame);
    };
    c.paint = () => Art.dogReady(id) ? draw() : Art.needDog(id).then(ok => { if (ok && c.isConnected) draw(); });
    c.setFrame = f => { if(frame!==f){frame=f;if(Art.dogReady(id))draw()} };
    if (defer) lazy.observe(c); else c.paint();      // 圖還在下載就等到了再畫
    return c;
  }
  function statText(st) {
    const o = Object.keys(WORK_NAME).filter(k => st[k]).map(k => WORK_NAME[k] + ' +' + +(st[k]*100).toFixed(2) + '%');
    return o.join('　') || '—';
  }
  function open(html) { forget(); $('panel-box').onscroll=null; $('panel-body').replaceChildren(html); $('panel').classList.remove('hidden'); }
  function close() {
    forget(); $('panel').classList.add('hidden');
    $('panel-box').onscroll=null;
    $('panel-body').replaceChildren();
  }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }

  // ---------- 野生小狗事件 ----------
  function encounter(def, extras = {}) {
    return new Promise(res => {
      const box = el('div', 'enc');
      box.appendChild(el('h2', '', '✨ 發現野生小狗！'));
      const t = thumb(def.id, 140, 2, extras.shiny); t.className = 'enc-dog'; box.appendChild(t);
      box.appendChild(el('div', 'enc-name', (Dogs.isShiny(extras) ? '✨異色　' : '') + (def.legend ? '⭐ 傳奇犬　' : '') + def.name));
      if (extras.trait) box.appendChild(el('div', 'enc-sub', `性格：${TRAITS[extras.trait].icon}${TRAITS[extras.trait].name}（${TRAITS[extras.trait].desc}）`));
      box.appendChild(el('div', 'enc-sub', `${SEASON_ICON[def.season]}　${TRIGGER_NAMES[def.trigger]}時出現`));
      box.appendChild(el('div', 'enc-sub', statText(WORK[def.id])));
      const b = el('button', 'ok', '🐾 收服！');
      b.onclick = () => { close(); res(); };
      box.appendChild(b);
      open(box);
    });
  }

  // ---------- 圖鑑 ----------
  let dexTab = 'dog', dexShown = null;
  let query, owner;
  function dex(onChange,initial) {
    if (owner !== Game.s) { owner = Game.s; dexTab='dog'; query={text:'',group:'',job:'',sort:'',scroll:0}; }
    const s = Game.s;
    if(initial)dexTab=initial;
    const box = el('div', 'dex');
    const tabs = el('div', 'dex-tabs');
    [['dog', '🐾 小狗'], ['fish', '🎣 魚類'], ['title', '🏆 稱號'], ['album', '💖 相簿'], ['divine', '神犬']].forEach(([k, t]) => { const b = el('button', dexTab === k ? 'on' : '', t); b.onclick = () => { dexTab = k; dex(onChange); }; tabs.appendChild(b); });
    // 分頁和關閉鈕固定在視窗最上面，往下捲也按得到
    const bar = el('div', 'dex-bar'), x = el('button', 'dex-x', '✕'); x.setAttribute('aria-label', '關閉圖鑑'); x.onclick = close; bar.append(tabs, x); box.appendChild(bar);
    const show = () => {
      const panel=$('panel-box');
      open(box);
      panel.scrollTop=dexTab==='dog' ? query.scroll : 0;
      panel.onscroll=()=>{if (box.isConnected && dexTab==='dog') query.scroll=panel.scrollTop;};
    };
    if (dexTab === 'divine') { Divine.render(box); show(); return; }
    if (dexTab === 'title') { TitleDexUI.render(box, () => dex(onChange)); show(); return; }
    if (dexTab === 'album') { Moments.album(box); show(); return; }
    if (dexTab === 'fish') { FishDexUI.render(box); show(); return; }
    const head = el('h2', 'dex-head'); head.append(el('span', '', `🐾 小狗圖鑑　${s.dogs.length} / ${DOGS.length}`), el('span', '', `隨行隊伍 ${s.party.length} / ${PARTY.MAX}`)); box.appendChild(head);      // 兩段各自不斷行，手機放不下時整段換行
    if(typeof DogBoardView!=='undefined')box.append(DogBoardView.button(s));
    if(typeof ButterflyUI!=='undefined')box.append(ButterflyUI.bookButton());
    if(typeof FineryUI!=='undefined')box.append(FineryUI.entry());
    Meadow.hub(box,s,()=>dex(onChange,'dog'));
    const duty = Dogs.helpers(s), dr = el('div', 'dex-duty', `🌾 早上值日 ${duty.length} / ${HELP.SLOTS}${s.helpers ? '' : '（自動挑選）'}`);
    if (s.helpers) { const a = el('button', '', '改回自動挑選'); a.onclick = () => { s.helpers = null; Game.save(); dex(onChange); }; dr.appendChild(a); }
    if (s.dogs.length) box.appendChild(dr);
    const teams=el('details','teams');
    teams.append(el('summary','','隨行隊伍 · 四組預設'));
    teams.open=!!query.teams;
    teams.ontoggle=()=>{if(teams.isConnected)query.teams=teams.open;};
    Dogs.presets(s).forEach((team,i)=>{
      const line=el('div','team-line'), name=el('input');
      name.value=team.name;name.maxLength=16;name.setAttribute('aria-label','隊名 '+(i+1));
      name.onchange=()=>{name.value=team.name=name.value.trim()||team.name;Game.save();};
      const save=el('button','','保存目前隊伍'), use=el('button','','套用');
      save.disabled=!s.party.length;use.disabled=!team.ids.length;
      save.onclick=async()=>{
        if(team.ids.length&&!await SaveUI.ask('覆蓋「'+team.name+'」的隊伍？'))return;
        team.ids=s.party.slice();Game.save();query.teams=true;dex(onChange);
      };
      use.onclick=()=>{
        const ids=Dogs.presets(s)[i].ids;
        if(!ids.length)return;
        s.party=ids.slice();Dogs.fixParty(s);World.setParty(s.party);
        Game.save();query.teams=true;dex(onChange);onChange?.();
      };
      const preview=el('small');
      preview.textContent=team.ids.map((id,j)=>(j?'':'隊長 ')+DOG_BY_ID[id].name+' · '+WorkSkill.info(s,id).spec.label).join('、')||'尚未保存';
      line.append(name,save,use,preview);
        if(team.ids.length)DogRoster.compare(line,s,team.ids);
        teams.append(line);
    });
    box.append(teams);
    const grid = el('div', 'dex-grid');
    const controls=el('div','dex-tools'), search=el('input'), count=el('span');
    search.type='search'; search.placeholder='搜尋已遇見的小狗'; search.value=query.text;
    search.oninput=e=>{if(!e.isComposing) filter();};
    search.oncompositionend=filter;
    controls.append(search);
    function menu(key,label,options){
      const select=el('select'); select.setAttribute('aria-label',label);
      for (const [value,text] of Object.entries(options)) select.add(new Option(text,value));
      select.value=query[key];
      select.onchange=()=>{query[key]=select.value;filter();};
      controls.append(select);
    }
    menu('group','篩選',{'':'全部',fav:'收藏',gain:'今日可增信賴',party:'隨行',help:'值日',story:'可讀故事',near:'接近成長',pal:'熟伴合作'});
    menu('job','工作特長',{'':'全部特長',farm:'田間',fish:'釣魚',patrol:'巡山'});
    menu('sort','排序',{'':'圖鑑順序',up:'信賴由低到高',down:'信賴由高到低',recent:'最近加入'});
    const clear=el('button','','清除條件');
    clear.onclick=()=>{owner=null;dex(onChange);};
    controls.append(clear,count); box.append(controls);
    function filter(){
      query.text=search.value;
      forget();grid.replaceChildren();
      const term=query.text.trim(), owned=new Map(s.dogs.map((d,i)=>[d.id,{...d,i}]));
      const results=DOGS.filter(({id,name})=>{
        const d=owned.get(id);
        if(!d) return !term && !query.group && !query.job;
        if(term && !(Dogs.prefix(d)+name).includes(term)) return false;
        const skill=WorkSkill.info(s,id);
        if(query.job && skill.job!==query.job) return false;
        switch(query.group){
          case 'gain':return DogRoster.canGain(s,d);
          case 'fav':return d.favorite;
          case 'party':return s.party.includes(id);
          case 'help':return duty.includes(id);
          case 'story':return TwigStory.status(d).available||PromiseBook.next(d)!==null;
          case 'near':{const {next,days}=Dogs.growth(d);return next && (next.days-days<=1 || next.trust-d.trust<=5);}
          case 'pal':return skill.stage>=3 && Pals.of(s,id).some(p=>p.n>=PALS.NEED);
          default:return true;
        }
      });
      if(query.sort)results.sort((a,b)=>{
        const x=owned.get(a.id),y=owned.get(b.id);
        if(!x||!y)return Number(!!y)-Number(!!x);
        return query.sort==='recent'?y.i-x.i:(x.trust-y.trust)*(query.sort==='up'?1:-1);
      });
      count.textContent=results.length+' 隻';
      if(!results.length)grid.append(el('p','hint','沒有符合條件的小狗，試試清除條件。'));
      if(query.last!==[query.text,query.group,query.job,query.sort].join('|')){
          query.last=[query.text,query.group,query.job,query.sort].join('|');query.shown=12;
        }
        function batch(){
          const from=grid.childElementCount;
          results.slice(from,query.shown).forEach(renderCard);
          if(results.length>query.shown){
            const b=el('button','dex-next','再顯示 12 隻 · 目前 '+query.shown+' / '+results.length);
            b.onclick=()=>{b.remove();query.shown+=12;batch()};
            grid.append(b);
          }
        }
        if(results.length)batch();
    }
    function renderCard(def) {
      const mine = Dogs.owned(s, def.id);
      const card = el('div', 'dex-card' + (mine ? '' : ' locked') + (def.legend ? ' legend' : ''));
      const t = thumb(def.id, 72, 0, mine && mine.shiny, { defer: true }); if (!mine) t.style.filter = 'brightness(0) opacity(.35)';
      card.appendChild(t);
      const info = el('div', 'dex-info');
      info.appendChild(el('b', '', mine ? Dogs.prefix(mine) + (def.legend ? '⭐ ' : '') + def.name : '？？？'));
      info.appendChild(el('div', 'sub', def.storyOnly?'海豚灣 · 領航鈴':`${SEASON_ICON[def.season]}　${mine || s.hints[def.id] ? TRIGGER_NAMES[def.trigger] : '？？'}${def.legend ? '　傳奇' : ''}`));
      if (mine) {
        info.appendChild(el('div', 'sub', statText(Dogs.workStats(s, def.id))));
        info.appendChild(el('div', 'sub', `性格：${Dogs.traitText(mine)}　${TRAITS[mine.trait] ? TRAITS[mine.trait].desc : ''}`));
        const bar = el('div', 'trust'); const f = el('i'); f.style.width = mine.trust + '%'; bar.appendChild(f); info.appendChild(bar);
        info.appendChild(el('div', 'sub', `信賴度 ${mine.trust}/100` + (mine.honor ? '　👑 榮譽小狗' : '')));
        const inP = Dogs.inParty(s, def.id);
        const b = el('button', inP ? 'on' : '', inP ? `✔ 隨行中${s.party[0] === def.id ? '（隊長）' : ''}・點擊留在家` : '帶牠一起出門');
        b.onclick = () => {
          const msg = Dogs.toggleParty(s, def.id);
          if (msg) { UI.toast(msg); return; }
          Game.save(); World.setParty(s.party); dex(onChange); if (onChange) onChange();
        };
        info.appendChild(b);
        const on = duty.includes(def.id), n = Dogs.helpPlots(s, def.id), hb = el('button', 'duty' + (on ? ' on' : ''), on ? `✔ 值日中・早上照顧 ${n} 塊田` : `🌾 值日（可照顧 ${n} 塊田）`);
        hb.onclick = () => { const msg = Dogs.toggleHelper(s, def.id); if (msg) { UI.toast(msg); return; } Game.save(); dex(onChange); };
        info.appendChild(hb);
        const fav=el('button','favorite',mine.favorite?'★ 已收藏':'☆ 收藏');
        fav.setAttribute('aria-pressed',String(!!mine.favorite));
        fav.onclick=()=>{mine.favorite=!mine.favorite;Game.save();filter();};
        info.append(fav);
        const mb = el('button', 'mem', '[[icon_memory|📖]] 回憶簿'); mb.onclick = () => book(def.id, () => dex(onChange)); info.appendChild(mb);
      } else if (def.storyOnly) {
        info.appendChild(el('div','clue',def.clue));
      } else if (def.legend || s.hints[def.id]) {
        info.appendChild(el('div', 'clue', s.hints[def.id] ? '線索：' + Dogs.clueText(def) : '線索：尚未聽說（用山產或完成委託，向村民打聽）'));
      }
      if(!mine&&!def.legend&&!def.storyOnly&&!s.hints[def.id])info.append(el('div','clue','探索方向 · '+TRIGGER_NAMES[def.trigger]));
      card.appendChild(info);
      grid.appendChild(card);
    }
    filter();box.appendChild(grid);
    box.appendChild(el('p', 'hint', `隊伍合計（已套上限）：${statText(Game.bonuses())}。最多帶 ${PARTY.MAX} 隻小狗隨行：能力加成採「遞減加總」（每項能力由高到低算 100%、30%、15%、10%、5%）。留在家的小狗白天在莊園散步，晚上睡在狗屋旁。值日的小狗每天早上會先幫忙澆水、捉蟲，隨行和留守都可以，留守的多顧 ${HELP.HOME} 塊；改了之後從隔天早上開始。`));
    const rules = el('details', 'hint');
    rules.appendChild(el('summary', '', '工作能力說明與上限'));
    rules.appendChild(el('p', '', '每 10 點信賴加 3%，榮譽、對應性格、好心情和相遇紀念日各加 5%，個體最多加 50%。框寬、緩游與穩線共用上限，合計超過各自上限的 1.5 倍時同比縮小。'));
    for (const line of [
      "加收（35%） 每格收成多一份，農具翻倍後才加，最多一份。",
      "省種（20%） 播種後退回一顆同種種子，每格只判一次，排除星莓及特殊種子。",
      "防蟲（45%） 每晚新蟲害機率相對降低，原本 30% 最低降至 16.5%。",
      "促長（18%） 正常成長的第一晚有機會多長一天，每次播種一次，不影響再生或受蟲害作物。",
      "續收（28%） 可再生作物第二次起額外收一份。與加收合算上限 45%，只擲一次。",
      "框寬（8%） 增加判定框寬度的百分點，含釣竿總寬最多 35%。",
      "尋魚（30%） 非普通魚的抽選權重相對提高，與釣竿加總後最多提高 50%，不保證稀有魚。",
      "緩游（15%） 魚的移動速度相對降低，傳說魚效果減半。",
      "穩線（20%） 離框時進度流失速率相對降低，未開始操作時無效。",
      "加魚（15%） 成功釣起普通魚時多一尾同種魚，不重複計入任務或觸發事件。",
      "拾取（40%） 山腳多抽一次原掉落表，至多一次。",
      "鑑材（35%） 巡山抽到木材或礦石時，稀有與傳說品級權重相對提高，取代原巡山犬固定倍率。",
      "領路（10%） 深林、山頂小遊戲的把握值增加百分點，仍須手動操作。",
      "護包（35%） 失手且原應掉物時，有機會保住一件，仍結束巡山。",
      "尋星（5%） 山頂成功後星莓種子機率增加百分點，在「拚」倍率之後加算，總機率最多 25%。"
    ]) rules.appendChild(el('p', '', line));
    box.appendChild(rules);
    show();
  }

  // ---------- 回憶簿：八枚紀念章和熟伴名單（規則在 memories.js）。back＝按返回回到哪裡 ----------
  function book(id, back, page=0) {
    Daybook.remember('dog',id);
    const s = Game.s, d = Dogs.owned(s, id), def = DOG_BY_ID[id]; if (!d) return;
    Art.need('mb').then(ok => { if (ok && document.body.contains(box)) Art.dress(box); });      // 紀念章在背景載入，還沒好時先用表情符號
    const box = el('div', 'v-box wide book'), head = el('div', 'bag-top'); head.appendChild(el('h2', '', '[[icon_memory|📖]] 回憶簿')); const x = el('button', 'bag-x', '✕'); x.setAttribute('aria-label', '關閉回憶簿'); x.onclick = () => back ? back() : close(); head.appendChild(x); box.appendChild(head);
    const who = el('div', 'bk-who'); who.append(thumb(id, 88, 0, d.shiny), (() => { const t = el('div'); t.append(el('b', '', Dogs.prefix(d) + (def.legend ? '⭐ ' : '') + def.name), el('div', 'sub', `性格：${Dogs.traitText(d)}　信賴度 ${d.trust}/100`)); return t; })()); box.appendChild(who);
    const habit=DogLife.habit(d);
    box.appendChild(el('div','sub life-habit',habit.name+' · '+habit.desc));
    Meadow.relationship(box,d);
    Rota.profile(box,s,d.id);
    const tabs=el('div','bk-tabs');
    box.append(tabs);
    const first=box.children.length;
    const { days, name, next } = Dogs.growth(d);
    box.appendChild(el('h4', '', `${name}　相處 ${days} 天`));
    box.appendChild(el('div', 'sub', '一起工作、值日照顧農田或互動，每天算一次。' +
      (next ? `信賴達 ${next.trust} 或相處滿 ${next.days} 天，就會「${next.name}」。` : '以後一起度過的日子也會記在這裡。')));
    const L = Memory.list(s, id), grid = el('div', 'bk-grid'), day = v => Game.dateText({ year: v[0], month: v[1], day: v[2] });
    {
      const skill = WorkSkill.info(s,id), {job,spec} = skill;
      box.appendChild(el('h4', '', spec.label+'本領' + (skill.stage ? ' · ' + skill.name : '')));
      const hint = !skill.stage ? '信賴 15 或相處 3 天，學會'+spec.names[0]+'。' :
        skill.stage === 1 ? spec.hints[0]+'信賴 40 或相處 8 天可換成'+spec.names[1]+'。' :
        spec.names.map((name,i)=>name+' · '+spec.hints[i]).join(' ');
      box.appendChild(el('div', 'sub', hint));
      if (skill.scout) box.appendChild(el('div', 'sub', '只計每天新成熟的株數。熟伴在場時，後天的預估沿用目前值日安排，假設明天不再手動照顧或採收。'));
      if (skill.stage >= 2) {
        const swap = el('button', 'ok', '換成'+spec.names[+!skill.second]);
        swap.onclick = () => { if (WorkSkill.toggle(s,id)) { Game.save(); book(id, back,page); } };
        box.appendChild(swap);
      }
      if (skill.stage) {
        const pin = el('button','ok',s.workPrefs?.[job]===id ? '恢復自動選犬' : '優先讓牠負責'+spec.label);
        pin.onclick=()=>{WorkSkill.prefer(s,id); Game.save(); book(id,back,page);};
        box.appendChild(pin);
        const current = WorkSkill.pick(s,job);
        box.appendChild(el('div','sub', (current ? '目前由'+DOG_BY_ID[current.dog.id].name+'負責。' : '帶牠隨行才能使用本領。') +
          (job==='fish' ? '限一般釣點。' : job==='patrol' ? '快速巡山不使用本領。' : '')));
      }
      if (skill.stage && skill.active) box.appendChild(el('div', 'sub',
        skill.stage < 3 ? '信賴 65 或相處 14 天就能和熟伴合作。' :
        skill.pal ? '合作夥伴 · ' + DOG_BY_ID[skill.pal].name : '帶一位熟伴隨行就能合作。'));
    }
    const story=box.children.length;
    TwigStory.shelf(box,d);
    const badges=box.children.length;
    if (d.fieldPair) box.appendChild(el('div', 'sub', day(d.fieldPair.day) + '，第一次和' + DOG_BY_ID[d.fieldPair.with].name + '一起照顧農田。'));
    box.appendChild(el('h4', '', `紀念章　${L.filter(m => m.got).length} / ${L.length}`));
    L.forEach(m => {
      const M = MEMORY[m.key], c = el('div', 'bk-badge' + (m.got ? '' : ' locked')); c.appendChild(el('span', 'bk-ico', `[[memory_${m.key}|${M.emoji}]]`));
      c.appendChild(el('b', '', M.name)); c.appendChild(el('span', 'bk-day', !m.got ? M.hint : m.day ? day(m.day) + (m.key === 'friend' && d.mem.friendOf && DOG_BY_ID[d.mem.friendOf] ? `\n和${DOG_BY_ID[d.mem.friendOf].name}` : '') : '')); grid.appendChild(c);
    }); box.appendChild(grid);
    const friends=box.children.length;
    const pals = Pals.of(s, id), best = pals.filter(p => p.n >= PALS.NEED), near = pals.filter(p => p.n < PALS.NEED).slice(0, 3), row = el('div', 'bk-pals');
    box.appendChild(el('h4', '', `[[icon_friendship|🐾]] 熟伴　${best.length} 位`));
    let expanded=false;
    function renderPals(){
      row.replaceChildren();
      for(const p of (expanded ? best : best.slice(0,PALS.SHOW)).concat(near)){
        const o=Dogs.owned(s,p.id), known=p.n>=PALS.NEED, pin=d.pinPal===p.id;
        const cell=el('div','pal-cell'), b=el('button','bk-pal'+(known?' on':''));
        const date=d.teamDays?.[p.id] || (d.fieldPair?.with===p.id && d.fieldPair.day);
        b.append(thumb(p.id,52,0,o.shiny),el('span','',DOG_BY_ID[p.id].name),el('small','',date ? '首次合作\n'+day(date) : known?'熟伴':'友情 '+p.n+' / '+PALS.NEED));
        b.onclick=()=>book(p.id,back); cell.append(b);
        if(date && Pals.tales[date[3]]){
          const details=el('details','pal-tale');
          details.append(el('summary','','合作回憶'),el('div','',Pals.tales[date[3]]));
          cell.append(details);
        }
        if(known){
          const star=el('button','pin-pal',pin?'取消置頂':'置頂');
          star.setAttribute('aria-pressed',String(pin));
          star.onclick=()=>{
            if(pin) delete d.pinPal; else d.pinPal=p.id;
            Game.save(); book(id,back,page);
            $('panel-box').scrollTop=$('panel-box').scrollHeight;
          };
          cell.append(star);
        }
        row.append(cell);
      }
      if(best.length>PALS.SHOW){
        const more=el('button','more-pals',expanded?'收起':'查看全部熟伴');
        more.onclick=()=>{expanded=!expanded;renderPals();};row.append(more);
      }
    }
    renderPals();
    box.appendChild(pals.length ? row : el('div', 'sub', '一起隨行或在莊園選「約朋友玩」，就能慢慢變熟。'));
    if (best.length) box.appendChild(el('div','sub','可置頂一位熟伴。一起隨行時優先合作，留在莊園時也會優先找牠玩。'));
    function select(index){
      page=index;
      [...box.children].forEach((child,i)=>{
        if(i>=first) child.hidden=(i<story?0:i<badges?1:i<friends?3:2)!==page;
      });
      [...tabs.children].forEach((button,i)=>button.classList.toggle('on',i===page));
      $('panel-box').scrollTop=0;
    }
    ['成長','故事','熟伴','紀念'].forEach((text,i)=>{
      const button=el('button','',text);button.onclick=()=>select(i);tabs.append(button);
    });
    select(page);
    open(box); $('panel-box').scrollTop = 0;
  }

  // 摸摸或玩完之後：信賴滿的演出優先，沒有的話偶爾被舔臉、被追著跑（用的就是這一隻狗）
  async function playful(id, code, p) { if (await Moments.trust(id)) return; const d = Dogs.owned(Game.s, id); if (d && d.trust >= 40 && Fun.take(Game.s, code, p, 2)) { Sound.play('bark',id,'pet'); await Moments.show(code, { dog: id, quiet: true, sub: DOG_BY_ID[id].name }); } }

  // 摸摸（免費）：規則在 Dogs.pet
  function pat(id, then) {
    const p = World.dogPos(id), msg = Dogs.pet(Game.s, id);
    World.dogJump(id, 1.2); Sound.play('bark',id,'pet'); Bgm.cue('pet',id); World.pop('💖', p.x, p.z, 1.6, 0.8); World.dogEmote(id, 'fx_happy');
    const friend=Dogs.owned(Game.s,id),story=PromiseBook.tales[id];
    const memory=friend?.trust===100&&story&&friend.after?.end
      ? '還記得「'+story.choices[friend.after.route]+'」嗎？'+(Game.s.vows?.[id]?.length===3?'牠像約好的一樣，停下來等你。':story.replies[friend.after.route])
      : msg;
    Game.save(); UI.refresh(Game.s); UI.toast(memory); if (then) then();
    if (!inCare) setTimeout(() => playful(id, 'react_licked', 0.3), 700);      // 信賴度滿 100 的演出；陪伴面板裡等手放開再播
  }

  // ---------- 夜間陪伴面板（拖曳版） ----------
  // 左邊小狗大圖，右邊丟球（白天）／食物／手掌：把東西拖到小狗身上放開 = 互動。滑鼠與手機觸控都用 Pointer Events。
  // 規則不變：餵食每次 -1 小時、受每日信賴度上限；白天點球就開始丟球（toss.js），一場 -1 小時；摸摸免費（每隻每天第一次加信賴度）。
  // 專屬動作圖：art_drop/dog_<小狗id>_eat.png（吃東西）、dog_<小狗id>_belly.png（翻肚子），真透明 PNG、橫排 2 格（每格正方形）。
  // 原圖很大，不直接讀：放好後執行 python3 tools/build_night.py . 壓成 js/art/night-<小狗id>.js，由 Art.needNight 載入。沒有就用 CSS 近似動作。
  let inCare = false;
  const POSE_FRAMES = 2, poseCache = {};
  const loadPoses = id => Art.needNight(id).then(o => { while (Object.keys(poseCache).length > 24) delete poseCache[Object.keys(poseCache)[0]]; for (const p in o) poseCache[id + '_' + p] = o[p]; });
  const poseImg = (id, pose) => poseCache[id + '_' + pose] || null;
  const EAT = { mx: 0.76, my: 0.9, dx: 0, dy: 0, lift: false };      // 量不到嘴巴位置時用的預設值
  // 碗（farm_dog_bowl）：w 占畫面多寬；bite 嘴巴碰到飼料的地方；前緣弧線以下畫在小狗前面，嘴巴才像埋在碗裡
  const BOWL = { w: 0.24, bite: [0.5, 0.62], rim: [0.5, 0.57, 0.36, 0.155] };
  const boxes = {};
  // 動作圖兩格合起來的範圍（左、上、右，以格寬為 1），放大校正時不要超出畫面
  function poseBox(id, pose, im) {
    const k = id + '_' + pose; if (boxes[k]) return boxes[k]; const n = 96, c = document.createElement('canvas'), b = { l: n, t: n, r: 0 }; c.width = n * 2; c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, n * 2, n); const px = g.getImageData(0, 0, n * 2, n).data;
    for (let y = 0; y < n; y++) for (let x = 0; x < n * 2; x++) if (px[(y * n * 2 + x) * 4 + 3] > 60) { const v = x % n; b.l = Math.min(b.l, v); b.r = Math.max(b.r, v + 1); b.t = Math.min(b.t, y); }
    return boxes[k] = { l: b.l / n, t: b.t / n, r: b.r / n };
  }
  // 這張動作圖要放多大、移到哪裡：大小依 poseK 校正（和牧場、家裡一樣），以腳底為準；吃東西時碗也要留在畫面裡
  function posePlace(id, pose, im) {
    const b = poseBox(id, pose, im), eat = pose === 'eat', m = eat && HomeEat.of(id, im) || EAT, half = BOWL.w / 2 + 0.01; let foot = 0.94;
    let K = ((ART_MANIFEST.poseK || {})[id] || {})[pose] || 1; K = Math.min(K, 0.98 / (b.r - b.l), (foot - 0.02) / (foot - b.t));
    const F = foot; if (eat) foot -= Math.max(0, foot + (m.my - F) * K + BOWL.w * (1 - BOWL.bite[1]) - 0.985);      // 碗底不要被切到
    let l = 0.5 + (b.l - 0.5) * K, r = 0.5 + (b.r - 0.5) * K; if (eat) r = Math.max(r, 0.5 + (m.mx - 0.5) * K + half);
    const ox = r > 0.99 ? Math.max(0.99 - r, 0.005 - l) : l < 0.01 ? 0.01 - l : 0;
    return { K, m, x: f => 0.5 - 0.5 * K + ox + (eat && f ? m.dx * K : 0), y: f => foot - F * K + (eat && f ? m.dy * K : 0), mouth: [0.5 + (m.mx - 0.5) * K + ox, foot + (m.my - F) * K] };
  }

  function dogCanvas(id, size, shiny) {
    const c = document.createElement('canvas'); c.width = c.height = size; c.className = 'care-dog-img';
    let frame = 0, pose = null, bowl = null;
    // 畫碗；front＝只畫前緣
    const drawBowl = (g, at, front) => {
      const w = BOWL.w * size, x = at[0] * size - BOWL.bite[0] * w, y = at[1] * size - BOWL.bite[1] * w, [cx, cy, rx, ry] = BOWL.rim;
      g.save(); if (front) { g.beginPath(); g.moveTo(x, y + cy * w); g.lineTo(x + (cx - rx) * w, y + cy * w); g.ellipse(x + cx * w, y + cy * w, rx * w, ry * w, 0, Math.PI, 0, true); g.lineTo(x + w, y + cy * w); g.lineTo(x + w, y + w); g.lineTo(x, y + w); g.closePath(); g.clip(); }
      g.drawImage(bowl, x, y, w, w); g.restore();
    };
    const draw = () => {
      const g = c.getContext('2d'); g.clearRect(0, 0, size, size);
      const pi = pose && poseImg(id, pose);
      c.style.filter = (pi && shiny && CONFIG.SHINY_ENABLED) ? 'hue-rotate(150deg)' : '';      // 專屬動作圖用 CSS 變成異色（一般三格圖已在 Assets 裡變色，不能再疊一次）
      if (pi) {
        const fw = pi.naturalWidth / POSE_FRAMES, f = Math.min(frame, POSE_FRAMES - 1), P = posePlace(id, pose, pi), food = bowl && pose === 'eat', up = f && P.m.lift;
        const x = P.x(f) * size, y = P.y(f) * size, side = P.K * size;
        if (food && !up) drawBowl(g, P.mouth);
        g.drawImage(pi, f * fw, 0, fw, pi.naturalHeight, x, y, side, side);
        FineryUI.draw(g, side, id, f, pose, x, y);
        if (food) drawBowl(g, P.mouth, !up);      // 抬頭咀嚼時整個碗在前面
        return;
      }
      const sh = Assets.get(Assets.dogSheetName(id, shiny)), fw = sh.source.width / sh.frames;
      const f = Math.min(frame, sh.frames - 1);
      g.drawImage(sh.source, f * fw, 0, fw, sh.source.height, 0, 0, size, size);
      FineryUI.draw(g, size, id, f);
    };
    c.paint = draw;
    c.setFrame = f => { frame = f; if (Art.dogReady(id)) draw(); };
    c.setPose = (p, f = 0) => { pose = p; c.setFrame(f); };            // p = 'eat' / 'belly' / null（回到一般三格）
    c.hasPose = p => !!poseImg(id, p);
    c.eatInfo = () => posePlace(id, 'eat', poseImg(id, 'eat'));
    c.setBowl = im => { bowl = im; };
    c.ready = loadPoses(id);      // 動作圖還在下載時，要用到的地方先等它
    if (Art.dogReady(id)) draw(); else Art.needDog(id).then(ok=>{if(ok)draw();});
    return c;
  }

  function care(startId) {
    return new Promise(res => {
      const s = Game.s;
      if (!s.dogs.length) { UI.toast('還沒有小狗可以陪伴，白天去遇見牠們吧'); res(); return; }
      let sel = (startId && Dogs.owned(s, startId)) ? startId : (s.activeDogId || s.dogs[0].id);
      let busy = false, dogWrap = null, dogImg = null, stats = null, alive = true;
      let cancelDrag;
      const endGestures = () => {
        cancelDrag?.();
        clearTimeout(bellyTimer);
        if (bellyOn) dogWrap?._bellyEnd?.();
      };
      const finish = () => { endGestures(); alive = inCare = false; close(); res(); };
      inCare = true;
      const wait = ms => new Promise(r => setTimeout(r, ms));

      function hearts(n, spread = 1) {
        if (!dogWrap) return;
        for (let i = 0; i < n; i++) {
          const h = el('span', 'care-heart', ['💖', '💗', '💕'][i % 3]);
          h.style.left = (50 + (Math.random() - .5) * 60 * spread) + '%'; h.style.top = (25 + Math.random() * 25) + '%';
          h.style.animationDelay = (i * 0.12) + 's';
          dogWrap.appendChild(h); setTimeout(() => h.remove(), 1500 + i * 120);
        }
      }
      function refreshStats() {
        if (!stats) return;
        const d = Dogs.owned(s, sel);
        stats.bar.style.width = d.trust + '%';
        stats.txt.textContent = `信賴度 ${d.trust}/100　今日一般互動還可加 ${Math.min(100-d.trust,Dogs.remainingToday(s, sel))} 點`;
      }

      // 丟球：換成丟球畫面，玩完回到這裡
      async function toss() {
        if (busy || Game.isNight()) return; endGestures(); busy = true;
        const done = await Toss.play(sel); if (done === undefined) return finish();      // 按了脫困：整個關掉
        if (done) await playful(sel, 'react_chased', 0.35);
        busy = false; if (alive) render();
      }
      // 吃東西：食物落進碗裡 → 低頭咀嚼（有專屬圖就換圖）→ 碎屑與愛心
      async function animEat(iconHtml) {
        const wrap = dogWrap, img = dogImg;
        await Promise.race([img.ready, wait(3000)]); if (!alive) return;      // 動作圖還在下載就等一下，不要用坐姿硬轉
        let pic = null; const url = Art.icon('farm_dog_bowl'); if (url) { pic = new Image(); pic.src = url; await pic.decode().catch(() => { pic = null; }); if (!alive) return; }
        const own = img.hasPose('eat'), art = own && pic, at = own ? img.eatInfo().mouth : [0.72, 0.85], lift = own && img.eatInfo().m.lift;
        const bowl = el('span', 'care-bowl', '[[farm_dog_bowl|🥣]]'); if (!art) { if (own) { bowl.style.left = `calc(${at[0] * 100}% - 29px)`; } wrap.appendChild(bowl); }
        img.setBowl(pic); if (own) img.setPose('eat', lift ? 1 : 0);
        const food = el('span', 'care-food'); food.innerHTML = iconHtml; food.style.left = at[0] * 100 + '%'; food.style.top = at[1] * 100 + '%'; wrap.appendChild(food);
        await wait(550);
        food.remove();
        wrap.classList.add(own ? 'eat-art' : 'eat');
        for (let i = 0; i < 8; i++) {
          if (own) img.setPose('eat', lift ? (i % 4 === 3 ? 1 : 0) : i % 2);      // 會抬頭的犬種：低頭吃三下再抬頭嚼，才不會一直點頭
          const cr = el('span', 'care-crumb', i % 2 ? '✦' : '·'); cr.style.left = (own ? at[0] * 100 - 8 + Math.random() * 16 : 46 + Math.random() * 22) + '%'; if (own) cr.style.bottom = (1 - at[1]) * 100 + 4 + '%'; wrap.appendChild(cr); setTimeout(() => cr.remove(), 700);
          if (i === 1 || i === 5) { const w = el('span', 'care-say', '嚼嚼♪'); wrap.appendChild(w); setTimeout(() => w.remove(), 1200); }
          await wait(280);
        }
        hearts(3);
        wrap.classList.remove('eat', 'eat-art'); bowl.remove(); img.setBowl(null); img.setPose(null, 0); await wait(300);
      }
      // 翻肚子：滑夠久之後翻過來露出肚子，放開手 1.4 秒後恢復
      let bellyOn = false, bellyTimer = 0;
      function bellyUp() {
        if (bellyOn || !dogWrap) return; bellyOn = true;
        const wrap = dogWrap, img = dogImg; let f = 0;
        const roll = () => {
          if (!bellyOn || dogWrap !== wrap) return; const own = img.hasPose('belly');
          wrap.classList.add(own ? 'belly-art' : 'belly');
          if (own) { img.setPose('belly', 0); wrap._bt = setInterval(() => img.setPose('belly', ++f % 2), 350); }
        };
        if (img.hasPose('belly')) roll(); else img.ready.then(roll);      // 圖還在下載就先坐著，好了再翻
        hearts(4); Sound.play('bark',sel,'pet'); UI.toast('🤚 翻肚子了！好開心～');
        wrap._bellyEnd = () => { clearInterval(wrap._bt); wrap.classList.remove('belly', 'belly-art'); img.setPose(null, 0); bellyOn = false; };
      }
      function bellyDown() {
        const wrap = dogWrap; if (!wrap || !bellyOn) return;
        clearTimeout(bellyTimer); bellyTimer = setTimeout(() => { if (wrap._bellyEnd) wrap._bellyEnd(); }, 1400);
      }

      async function interact(feed, iconHtml) {
        if (busy || !alive || s !== Game.s || !Game.canWrite()) return;
        const d = Dogs.owned(s, sel);
        if (!d || !Requests.available(s,feed.key)) return;
        if (!Game.canSpend()) { UI.toast('時間不夠了'); return; }
        const gain = Math.ceil(feed.gain * (d.trait === 'greedy' ? 1.5 : 1)), ignore = !!feed.ignoreCap, msg = `🍖 吃了${feed.label}！`;
        if (!ignore && Dogs.remainingToday(s, sel) <= 0) { UI.toast('今天已經玩得很開心了，明天再來吧'); return; }
        if (d.trust >= 100) { if (!await Moments.trust(sel)) UI.toast('信賴度已滿！'); return; }
        busy = true;
        endGestures();
        // 動畫被背景回收時，食物、相處天數、信賴與時間必須已經一起存好。
        const before = Math.floor(d.trust / 10);
        let g;
        const result = await Life.commit(Life.ticket(), state => {
          if(!Requests.available(state,feed.key))return;
          const inventory = Life.stock(state.inventory, {[feed.key]: -1});
          if (!inventory || !Game.canSpend()) return;
          const patch = {inventory, dogs: state.dogs.map(x => x === d ? {...x} : x),
            dogDaily: {...state.dogDaily}, grew: [...(state.grew || [])]};
          const next = {...state, ...patch};
          g = Dogs.gainTrust(next, sel, gain, ignore);
          Dogs.together(next, sel);
          return {patch, hours: CONFIG.ACTION_HOURS};
        });
        if (!alive || s !== Game.s || !Game.canWrite()) return;
        if (result !== 'ok') {
          busy = false;
          UI.toast(result === 'fail' ? '存檔失敗，餵食已還原' : '這次沒有餵食，請再試一次');
          return;
        }
        const p = World.dogPos(sel);
        World.dogJump(sel, 1.6); Sound.play('bark',sel,'pet');
        World.pop('💖', p.x, p.z, 1.6, 0.8);
        const up = Math.floor(Dogs.owned(s, sel).trust / 10) > before;
        UI.toast(`${msg} 信賴度 +${g}` + (up ? '　✨ 能力提升了！' : ''));
        render();  // 動畫期間也顯示已提交的時間與餘量
        await animEat(iconHtml);
        if (!alive || s !== Game.s || !Game.canWrite()) return;
        await Moments.trust(sel);
        if (!alive || s !== Game.s || !Game.canWrite()) return;
        busy = false;
        if (Game.s.hour >= CONFIG.DAY_END) return finish();
      }

      // 拖曳：node 被拖到小狗身上放開才算。hand=true 時改成「在小狗身上來回滑動」
      function makeDrag(node, iconHtml, opts) {
        node.style.touchAction = 'none';
        node.addEventListener('pointerdown', e => {
          if (busy || cancelDrag || !alive || !node.isConnected || s !== Game.s || !Game.canWrite() || e.button !== 0) return;
          const ticket = Life.ticket();
          const current = ev => ev.pointerId === e.pointerId;
          const valid = () => alive && Life.current(ticket) && node.isConnected && !$('panel').classList.contains('hidden');
          e.preventDefault();
          const ghost = el('div', 'drag-ghost'); ghost.innerHTML = iconHtml; document.body.appendChild(ghost);
          const place = ev => { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; };
          const over = ev => { const r = dogWrap.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
          place(e); node.classList.add('dragging');
          try { node.setPointerCapture(e.pointerId); } catch (_) {}
          let last = { x: e.clientX, y: e.clientY }, rub = 0, patted = false, nextHeart = 70;
          const move = ev => {
            if (!current(ev)) return;
            if (!valid() || (opts.hand && !Game.canWrite())) return cancel();
            place(ev);
            const inside = over(ev);
            dogWrap.classList.toggle('hover', inside);
            if (opts.hand && inside) {
              rub += Math.hypot(ev.clientX - last.x, ev.clientY - last.y);
              dogWrap.classList.add('happy');
              if (rub >= nextHeart) { nextHeart += 70; hearts(1, .7); }
              if (rub >= 240 && !patted) { patted = true; pat(sel, refreshStats); }
              if (rub >= 420) { clearTimeout(bellyTimer); bellyUp(); }
            } else if (opts.hand) dogWrap.classList.remove('happy');
            last = { x: ev.clientX, y: ev.clientY };
          };
          const end = () => {
            cancelDrag = null;
            for (const event of ['blur','pagehide','orientationchange','resize']) window.removeEventListener(event, cancel);
            for (const event of ['visibilitychange','freeze']) document.removeEventListener(event, cancel);
            node.removeEventListener('lostpointercapture', lost);
            node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', lost);
            ghost.remove(); node.classList.remove('dragging'); dogWrap.classList.remove('hover', 'happy'); if (opts.hand) bellyDown();
          };
          const up = ev => {
            if (!current(ev)) return;
            end();
            if (!valid() || !Game.canWrite()) return;
            if (opts.hand) { if (patted) playful(sel, 'react_licked', 0.3); if (!patted && over(ev) && rub > 0) UI.toast('再多摸一會兒～'); return; }
            if (over(ev)) opts.drop(); else if (opts.hint) UI.toast(opts.hint);
          };
          const cancel = () => end();
          const lost = ev => { if (current(ev)) cancel(); };
          cancelDrag = cancel;
          for (const event of ['blur','pagehide','orientationchange','resize']) window.addEventListener(event, cancel);
          for (const event of ['visibilitychange','freeze']) document.addEventListener(event, cancel);
          node.addEventListener('lostpointercapture', lost);
          node.addEventListener('pointermove', move); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', lost);
        });
      }

      function render() {
        endGestures();
        const d = Dogs.owned(s, sel), def = DOG_BY_ID[sel];
        const box = el('div', 'care care2');
        box.appendChild(el('h2', '', (Game.isNight() ? '🌙' : '☀️') + ' 互動時間　' + Game.clockText()));
        const tabs = el('div', 'care-tabs');
        const find=el('button','care-find','搜尋與篩選');
        find.onclick=()=>{if(!busy&&alive)DogRoster.care(s,sel,id=>{if(!busy&&alive){sel=id;render()}})};
        tabs.appendChild(find);
        const first=Math.floor(s.dogs.indexOf(d)/12)*12;
        s.dogs.slice(first,first+12).forEach(x => {
          const b = el('button', x.id === sel ? 'on' : ''); b.appendChild(thumb(x.id, 44, 0, x.shiny));
          b.title = DOG_BY_ID[x.id].name; b.onclick = () => { if (busy) return; sel = x.id; render(); };
          tabs.appendChild(b);
        });
        box.appendChild(tabs);
        const main = el('div', 'care-main');
        // 左：小狗大圖
        const left = el('div', 'care-left');
        dogWrap = el('div', 'care-dog'); dogImg = dogCanvas(sel, 300, d.shiny); dogWrap.appendChild(dogImg);
        left.appendChild(dogWrap);
        left.appendChild(el('div', 'enc-name', Dogs.prefix(d) + (def.legend ? '⭐ ' : '') + def.name));
        left.appendChild(el('div', 'sub', `性格：${Dogs.traitText(d)}　${TRAITS[d.trait] ? TRAITS[d.trait].desc : ''}`));
        const bar = el('div', 'trust big'); const f = el('i'); f.style.width = d.trust + '%'; bar.appendChild(f); left.appendChild(bar);
        const txt = el('div', 'sub', `信賴度 ${d.trust}/100　今日一般互動還可加 ${Math.min(100-d.trust,Dogs.remainingToday(s, sel))} 點`); left.appendChild(txt);
        stats = { bar: f, txt };
        main.appendChild(left);
        // 右：丟球（白天） / 食物 / 手掌
        const right = el('div', 'care-right');
        right.appendChild(el('div', 'care-cap', '把食物拖到小狗身上放開（每次 -1 小時）'));
        if (!Game.isNight()) {
          right.appendChild(el('div', 'care-h', '🎾 丟球'));
          const toy = el('button', 'care-item care-ball'); toy.type = 'button'; toy.innerHTML = `<span class="ci-ico">🎾</span><span class="ci-t">點一下開始（${Dogs.tossCost(s, sel) ? '-1 小時' : '免費'}）</span>`; Art.dress(toy);
          toy.onclick = toss; right.appendChild(toy);
        }
        right.appendChild(el('div', 'care-h', '🍖 食物'));
        const foods = el('div', 'care-foods');
        const opts = Dogs.feedOptions(s, sel);
        if (!opts.length) foods.appendChild(el('div', 'sub', '背包裡沒有可以餵的東西（作物、魚、山產）'));
        opts.forEach(o => {
          const it = el('div', 'care-item');it.dataset.food=o.key;
          const ico = el('span', 'ci-ico'); const m = /^(.*?)\s(.*)$/.exec(o.label);
          Art.fill(ico, m ? m[1] : o.label);
          const {held,free}=Requests.stock(s,o.key);
          const t = el('span', 'ci-t'); Art.fill(t, `${m ? m[2] : ''} ×${free}（+${o.gain}）`);
          it.appendChild(ico); it.appendChild(t);
          if(held)t.appendChild(el('small','reserve-count','委託預留 '+held));
          if(!free)it.setAttribute('aria-disabled','true');
          else makeDrag(it, ico.innerHTML, { drop: () => interact(o, ico.innerHTML), hint: '把食物拖到小狗身上放開' });
          foods.appendChild(it);
        });
        right.appendChild(foods);
        right.appendChild(el('div', 'care-h', '🤚 撫摸（免費）'));
        const hand = el('div', 'care-item hand'); hand.innerHTML = '<span class="ci-ico">🤚</span><span class="ci-t">拖到小狗身上來回滑動</span>'; Art.dress(hand);
        makeDrag(hand, hand.firstChild.innerHTML, { hand: true });
        right.appendChild(hand);
        main.appendChild(right);
        box.appendChild(main);
        const c = el('button', 'ok', '結束陪伴'); c.onclick = () => { if (!busy) finish(); }; box.appendChild(c);
        open(box);
        const active = tabs.querySelector('.on');
        if(active)tabs.scrollLeft=Math.max(0,active.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-active.offsetWidth)/2);
      }
      render();
    });
  }


  // ---------- 莊園裡點小狗：帶出門 / 留在家；摸摸、陪伴；白天可以拔河、丟球 ----------
  // 只為正在看的兩隻狗載入動作。圖還沒來或離線時留著原來的頭像。
  function playDate(s,d,back) {
    const box=el('div','play-date'), title=el('h2','','約朋友玩');
    const pick=el('select'), stage=el('div','pal-stage'), caption=el('p'), info=el('div','sub');
    const play=el('button','ok','一起玩'), exit=el('button','meadow-link','回到互動');
    const peers=s.dogs.filter(o=>o.id!==d.id);
    const score=o=>Number(o.id===d.pinPal)*100 + Pals.points(s,d.id,o.id);
    peers.sort((a,b)=>score(b)-score(a));
    pick.setAttribute('aria-label','挑選玩伴');
    info.setAttribute('aria-live','polite');
    for(const o of peers){
      const n=Pals.points(s,d.id,o.id);
      pick.add(new Option(DOG_BY_ID[o.id].name+' · '+(n>=PALS.NEED?'熟伴':n+'/'+PALS.NEED),o.id));
    }
    function actor(o,pose) {
      const wrap=el('div','play-dog'), icon=thumb(o.id,90,0,o.shiny);
      wrap.append(icon,el('b','',DOG_BY_ID[o.id].name));
      if(pose)Art.needPoses('life',o.id).then(pack=>{
        if(!pack?.[pose] || !wrap.isConnected)return;
        const img=new Image();
        img.onload=()=>{
          if(!wrap.isConnected)return;
          const frames=el('span','play-frames');
          // 沿用雙格 CSS 動畫，兩格犬飾分別依動作定位，和右側玩伴一起鏡射。
          let src=img.src;
          if(FineryUI.worn(o.id)){
            const strip=document.createElement('canvas'), side=180;
            strip.width=side*2;strip.height=side;
            const g=strip.getContext('2d');
            g.drawImage(img,0,0,strip.width,side);
            for(let f=0;f<2;f++)FineryUI.drawAt(g,o.id,pose,f,f*side,0,side);
            src=strip.toDataURL();
          }
          frames.style.backgroundImage='url("'+src+'")';icon.replaceWith(frames);
        };
        img.src=pack[pose];
      }).catch(()=>{});
      return wrap;
    }
    function draw(go=false){
      const o=Dogs.owned(s,pick.value);
      if(!o)return;
      const gained=go && Pals.playTogether(s,d.id,o.id);
      const n=Pals.points(s,d.id,o.id), known=n>=PALS.NEED;
      const used=Pals.played(s,d)||Pals.played(s,o);
      if(gained){
        Game.save();
        pick.selectedOptions[0].textContent=DOG_BY_ID[o.id].name+' · '+(known?'熟伴':n+'/'+PALS.NEED);
      }
      const choice=known?['stretch','tail','一隻趴低身子，另一隻搖著尾巴接招！']:
        n>=2?['sniff','sniff','兩顆小鼻子湊在一起，找到了同一片葉子。']:['hello','hello','牠們試探地碰了碰鼻子。'];
      stage.replaceChildren(actor(d,go&&choice[0]),el('span','pal-heart',go?'♥':'·'),actor(o,go&&choice[1]));
      stage.classList.toggle('playing',go);
      stage.classList.toggle('greeting',go && n<2);
      caption.textContent=go?choice[2]:'今天想找誰一起玩？';
      info.replaceChildren(el('b','',known?(gained?'成為熟伴了！':'已是熟伴'):'友情 '+n+' / '+PALS.NEED+(gained?'（＋1）':'')),
        el('div','',known?'一起隨行，還能合作幫忙。':used?'今天已加過友情，明天再來！':'每隻狗每天可加一次友情。'));
      play.textContent=(go?'再玩一次':'一起玩')+'（免費）';
      if(go)Sound.play(gained&&known?'win':'heart');
    }
    pick.onchange=()=>draw();play.onclick=()=>draw(true);
    exit.onclick=back;
    box.append(title,pick,stage,caption,info,play,exit);open(box);$('panel-box').scrollTop=0;draw();
  }
  function yard(id) {
    return new Promise(res => {
      const s = Game.s;
      const finish = v => { close(); res(v); };
      function render() {
        const d = Dogs.owned(s, id), def = DOG_BY_ID[id];
        const box = el('div', 'care');
        box.appendChild(el('h2', '', '🐶 ' + def.name));
        const t = thumb(id, 120, 0, d.shiny); t.className = 'enc-dog'; box.appendChild(t);
        box.appendChild(el('div', 'enc-name', Dogs.prefix(d) + (def.legend ? '⭐ ' : '') + def.name));
        box.appendChild(el('div', 'sub', `性格：${Dogs.traitText(d)}　${TRAITS[d.trait] ? TRAITS[d.trait].desc : ''}`));
        const bar = el('div', 'trust big'); const f = el('i'); f.style.width = d.trust + '%'; bar.appendChild(f); box.appendChild(bar);
        box.appendChild(el('div', 'sub', `信賴度 ${d.trust}/100　今日一般互動還可加 ${Math.min(100-d.trust,Dogs.remainingToday(s, id))} 點`));
        box.appendChild(el('div', 'sub', statText(Dogs.workStats(s, id))));
        const row = el('div', 'care-row');
        if (!Game.isNight()) { const tug = el('button', '', '[[brook_toy|🧸]] 拔河（免費）'); tug.onclick = () => finish('tug'); row.appendChild(tug);
          const ball = el('button', '', `🎾 丟球（${Dogs.tossCost(s, id) ? '-1 小時' : '免費'}）`); ball.onclick = () => finish('toss'); row.appendChild(ball); }
        { const pet = el('button', '', '🤚 摸摸（免費）'); pet.onclick = () => pat(id, render); row.appendChild(pet); }
        const h=DogLife.habit(d);
        bar.before(el('div','sub life-habit',h.name+' · '+h.desc));
        if(s.dogs.length>1 && !Game.isNight()){
          const pair=el('button','pal-invite','🐾 約朋友玩（免費）');
          pair.onclick=()=>playDate(s,d,render);
          row.append(pair);
        }
        const inP = Dogs.inParty(s, id);
        const pb = el('button', inP ? 'on' : '', inP ? '✔ 隨行中・留在家' : '🐾 帶牠出門');
        pb.onclick = () => {
          const msg = Dogs.toggleParty(s, id);
          if (msg) { UI.toast(msg); return; }
          Game.save(); World.setParty(s.party); UI.refresh(s); render();
        };
        row.appendChild(pb);
        {
          const cb = el('button', '', (Game.isNight() ? '🌙' : '☀️') + ' 陪伴牠（餵食、撫摸）'); cb.onclick = () => finish('care'); row.appendChild(cb);
        }
        const mb = el('button', '', '[[icon_memory|📖]] 回憶簿'); mb.onclick = () => book(id, render); row.appendChild(mb);
        box.appendChild(row);
        const c = el('button', 'ok', '關閉'); c.onclick = () => finish(null); box.appendChild(c);
        open(box);
      }
      render();
    });
  }

  return { encounter, dex, book, care, yard, pat, playful, close, thumb };
})();
