// 稱號系統：目前純收藏、沒有任何遊戲效果。圖鑑裡的「🏆 稱號」分頁顯示已獲得／未獲得，可佩戴一個。
// 存檔只記「佩戴哪一個」：s.flags.title = 稱號 id。是否獲得每次由遊戲資料即時判斷（魚類紀錄、旗標），所以舊存檔不用轉換。
//
// 新增稱號：在下面的 TITLE_DEFS 加一列就好（資料編輯器之後只要讀寫這張表）：
//   { id: '唯一代號', cat: '分類', name: '稱號名稱', hint: '尚未獲得時顯示的條件提示', secret: true（選填，未獲得時名稱與提示都不顯示）,
//     have: s => 條件成立時回傳 true }
// 分類順序在 TITLE_CATS。釣魚稱號（每種魚三級＋魚類毀滅者）由 fishlog.js 的 FISH_TITLES 自動產生，不用手寫。
const TITLE_CATS = ['牧場生活', '釣魚', '稀世'];
const TITLE_DEFS = [
  { id:'pool', cat:'稀世', name:'沉潭聽鱗人', hint:'水潭神龕供奉傳說魚 10 尾', secret:true, have:s=>s.shrines?.pool>=10 },
  { id:'peak', cat:'稀世', name:'古杉守犬人', hint:'深山神龕供奉星莓 40 顆', secret:true, have:s=>s.shrines?.peak>=40 },
  { id: 'fish_legend', cat: '釣魚', name: FISH_LEGEND_TITLE, hint: '拿到所有魚種的「釣魚王」', have: s => FishLog.legend(s) },
  { id: 'gem', cat: '稀世', name: WILD.GEM.title, hint: '全遊戲只有一顆的寶物，只有極幸運的人才會遇到', secret: true, have: s => !!(s.flags && s.flags.gem) }
];
const Titles = (() => {
  // 完整清單：手寫的 ＋ 依魚種與等級自動產生的釣魚稱號
  function all() {
    const out = [];
    FISH.forEach(f => FISH_TITLES.forEach((t, i) => out.push({
      id: `fish_${f.id}_${i + 1}`, cat: '釣魚', name: f.name + t.name, fish: f,
      hint: `累計釣到 ${FishLog.need(f, t)} 隻${f.name}`, have: s => FishLog.level(f, FishLog.get(s, f.id).n) > i
    })));
    if(typeof Special!=='undefined')for(const i of [4,10])out.push({id:'episode_'+i,cat:'牧場生活',name:Special.stories[i][0],hint:'完成同名特別篇並領取紀念',have:s=>!!s.specialAwards?.[i]});
    out.push({id:'rota_master',cat:'牧場生活',name:'牧場達人',hint:'讓一隻小狗在同一崗位工作 15 天',have:s=>Object.values(s.careers||{}).some(c=>c.master)});
    return [...out, ...TITLE_DEFS];
  }
  const owned = (s, t) => { if (s.flags && s.flags.devAllTitles) return true; try { return !!t.have(s); } catch (e) { return false; } };
  const byId = id => all().find(t => t.id === id);
  // 目前佩戴的稱號（沒戴、或條件已不成立就是 null）
  function worn(s) { const t = s.flags && s.flags.title && byId(s.flags.title); return t && owned(s, t) ? t : null; }
  function wear(s, id) { if (!s.flags) s.flags = {}; if (id) s.flags.title = id; else delete s.flags.title; Game.save(); }
  // 剛拿到新稱號：還沒佩戴任何稱號時自動戴上
  function autoWear(s, id) { if (!worn(s)) wear(s, id); }
  const count = s => { const a = all(); return [a.filter(t => owned(s, t)).length, a.length]; };
  return { all, owned, byId, worn, wear, autoWear, count };
})();
const TitleDexUI = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  function render(box, redraw) {
    const s = Game.s, all = Titles.all(), cur = Titles.worn(s), [got, total] = Titles.count(s);
    box.appendChild(el('h2', '', `🏆 稱號　${got} / ${total}`));
    box.appendChild(el('div', 'fish-legend' + (cur ? ' on' : ''), cur ? `佩戴中：${cur.name}` : '還沒有佩戴稱號。稱號目前只是紀念，沒有任何效果'));
    TITLE_CATS.forEach(cat => {
      const list = all.filter(t => t.cat === cat); if (!list.length) return;
      const have = list.filter(t => Titles.owned(s, t));
      box.appendChild(el('h4', 'ttl-cat', `${cat}　${have.length} / ${list.length}`));
      const grid = el('div', 'ttl-grid');
      [...have, ...list.filter(t => !Titles.owned(s, t))].forEach(t => {
        const own = Titles.owned(s, t), on = cur && cur.id === t.id, row = el('div', 'ttl-card' + (own ? '' : ' locked') + (on ? ' on' : ''));
        const seen = !t.fish || FishLog.get(s, t.fish.id).n;       // 沒釣過的魚不洩漏名字
        const txt = el('div', 'ttl-txt');
        txt.appendChild(el('b', '', own ? '🏆 ' + t.name : t.secret ? '🔒 ？？？？' : '🔒 ' + (seen ? t.name : '？？？？')));
        const progress=t.value&&!own?' · '+t.value(s)+' / '+t.max:'';
        txt.appendChild(el('span', '', own ? (t.hint || '') : t.secret ? '？？？' : (seen ? t.hint+progress : '釣到這種魚後才看得到條件')));
        if (ShrineStories.tales[t.id] && t.have(s)) {
          const story = el('button', 'shrine-replay', '讀' + ShrineStories.tales[t.id].name + '的故事');
          story.onclick = () => ShrineStories.read(t.id);
          txt.appendChild(story);
        }
        row.appendChild(txt);
        if (own) {
          const b = el('button', on ? 'on' : '', on ? '卸下' : '佩戴');
          b.onclick=async()=>{
            if(!box.isConnected||box.inert||s!==Game.s)return;
            const scroll=document.getElementById('panel-box'),y=scroll.scrollTop;
            box.inert=true;
            let result;
            try{
              result=await Game.commit(state=>{
                if(state!==s||!Titles.owned(state,t))return;
                const flags=state.flags;
                state.flags={...flags};
                if(on)delete state.flags.title;else state.flags.title=t.id;
                return ()=>{state.flags=flags};
              });
            }finally{box.inert=false}
            if(!box.isConnected||s!==Game.s)return;
            if(result!=='ok'){
              let note=txt.querySelector('[role=status]');
              if(!note){
                note=el('span','ttl-error');note.setAttribute('role','status');txt.appendChild(note);
              }
              note.textContent='無法儲存，稱號維持原樣。';
              return;
            }
            redraw();scroll.scrollTop=y;
          };
          row.appendChild(b);
        }
        grid.appendChild(row);
      });
      box.appendChild(grid);
    });
    box.appendChild(el('p', 'hint', '稱號依遊戲進度自動獲得，可以佩戴一個顯示在衣櫃與背包說明。目前沒有任何遊戲效果。'));
  }
  return { render };
})();
