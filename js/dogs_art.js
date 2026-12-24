// 美術新增的小狗：美術資料夾裡有、原本圖鑑沒有的品種。放在 dogs.js 之後載入，直接追加到 DOGS。
// art 欄位＝美術代號（對應 art.js 的圖）。能力與出沒季節是依外觀主題暫定的，可自行調整。
(() => {
  const P = { body: '#e8c9a0', belly: '#fff6e6', ear: '#c79a68', leg: '#f1dcc0', tail: '#dcb98a' };   // 沒用到：圖都由美術取代
  const add = (id, name, season, trigger, stats, art) => DOGS.push({ id, name, season, trigger, legend: false, acc: '', c: P, stats, art });
  // 春
  add('bichon_clover',     '幸運草比熊',     0, 'farm',   { farm: 0.22 }, 'clover-bichon');
  add('shiba_bandana',     '頭巾柴犬',       0, 'patrol', { patrol: 0.25 }, 'sakura-bandana-shiba');
  add('beagle_spring',     '春日米格魯',     0, 'fish',   { fishRarity: 0.12, fishBox: 0.04 }, 'spring-beagle');
  add('dachshund_spring',  '春日臘腸犬',     0, 'patrol', { patrol: 0.22 }, 'spring-dachshund');
  add('maltese_spring',    '春日瑪爾濟斯',   0, 'farm',   { farm: 0.2 }, 'spring-maltese');
  add('pomeranian_spring', '春日博美',       0, 'fish',   { fishRarity: 0.1, fishBox: 0.06 }, 'spring-pomeranian');
  add('bichon_strawberry', '草莓比熊',       0, 'farm',   { farm: 0.24 }, 'strawberry-bichon');
  add('maltese_strawberry','草莓瑪爾濟斯',   0, 'fish',   { fishRarity: 0.14 }, 'strawberry-maltese');
  // 夏
  add('pug_bee',           '小蜜蜂巴哥',     1, 'farm',   { farm: 0.26 }, 'bee-pug');
  add('jrt_sailor',        '水手傑克羅素',   1, 'fish',   { fishBox: 0.1, fishRarity: 0.06 }, 'sailor-jack-russell-terrier');
  add('frenchie_goggles',  '護目鏡法鬥',     1, 'patrol', { patrol: 0.3 }, 'turquoise-goggles-french-bulldog');
  add('corgi_watermelon',  '西瓜柯基',       1, 'farm',   { farm: 0.3 }, 'watermelon-corgi');
  // 秋
  add('beagle_acorn',      '橡果米格魯',     2, 'patrol', { patrol: 0.34 }, 'acorn-beagle');
  add('bernese_barrel',    '酒桶伯恩山',     2, 'farm',   { farm: 0.38 }, 'barrel-bernese-mountain-dog');
  add('cavalier_beret',    '貝雷帽騎士查理王', 2, 'fish',  { fishRarity: 0.12, fishBox: 0.08 }, 'beret-cavalier');
  add('pomeranian_pinecone','松果博美',      2, 'patrol', { patrol: 0.3 }, 'pinecone-pomeranian');
  add('deer_forest',       '森林鹿靈犬',     2, 'patrol', { patrol: 0.4 }, 'forest-spirit-deer-puppy');
  // 冬
  add('pomeranian_xmas',   '聖誕博美',       3, 'farm',   { farm: 0.3 }, 'christmas-pomeranian');
  add('schnauzer_earmuff', '耳罩迷你雪納瑞', 3, 'fish',   { fishBox: 0.1, fishRarity: 0.08 }, 'earmuff-miniature-schnauzer');
  add('dachshund_plaid',   '格紋臘腸犬',     3, 'patrol', { patrol: 0.36 }, 'plaid-dachshund');
  // 傳說小狗（美術新增）。線索會由村莊 NPC 聊天透露，遇見機率比照其他傳說犬
  const addL = (id, name, season, trigger, stats, art, clue) => DOGS.push({ id, name, season, trigger, legend: true, acc: '', c: P, stats, art, clue });
  addL('unicorn_crystal',  '水晶獨角獸犬', 3, 'fish',   { fishRarity: 0.28, fishBox: 0.1 }, 'crystal-unicorn-puppy', '冬天結冰的瀑布潭邊，有人看到水晶般的光芒一閃而過…');
  addL('clockwork_astral', '星軌發條犬',   1, 'patrol', { patrol: 0.7 }, 'astral-clockwork-puppy', '夏夜的山頂，傳來齒輪轉動般的細微聲響…');
  addL('qilin_crimson',    '赤紅麒麟犬',   2, 'farm',   { farm: 0.65 }, 'crimson-qilin-puppy', '秋天豐收的田裡，有人看見紅色的火光在作物間跳躍…');
  addL('fox_three',        '三尾狐犬',     2, 'fish',   { fishRarity: 0.3, fishBox: 0.12, patrol: 0.1 }, 'legendary-three-tailed-fox', '聽說秋天在瀑布潭邊釣魚時，有人看過長著三條金色尾巴的身影…');
  // 森林鹿靈犬升級為傳說犬
  const deer = DOGS.find(x => x.id === 'deer_forest'); deer.legend = true; deer.clue = '秋天的森林深處，傳說有一隻長著鹿角的小狗守護著樹林…';
  DOGS.forEach(d => { DOG_BY_ID[d.id] = d; });
})();
