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
  // 季節新犬。首批 12 隻照企劃定案（減輕作業感企劃的「上線順序」），其餘 44 隻依各季原本的強弱範圍配置，每季每種工作各 4 隻。
  add('papillon_daisy', '小雛菊蝴蝶犬', 0, 'fish', { fishBox: 0.10, fishRarity: 0.05 }, 'dog_papillon_daisy');
  add('cocker_cherry', '櫻桃可卡犬', 0, 'fish', { fishRarity: 0.12, fishBox: 0.05 }, 'dog_cocker_cherry');
  add('westie_lily', '鈴蘭西高地', 0, 'farm', { farm: 0.22 }, 'dog_westie_lily');
  add('sheltie_lavender', '薰衣草喜樂蒂', 0, 'patrol', { patrol: 0.23 }, 'dog_sheltie_lavender');
  add('chow_peach', '蜜桃松獅', 0, 'patrol', { patrol: 0.24 }, 'dog_chow_peach');
  add('schnauzer_tulip', '鬱金香雪納瑞', 0, 'farm', { farm: 0.24 }, 'dog_schnauzer_tulip');
  add('chihuahua_flower', '花仙子吉娃娃', 0, 'farm', { farm: 0.23 }, 'dog_chihuahua_flower');
  add('shiba_rain', '春雨柴犬', 0, 'fish', { fishRarity: 0.08, fishBox: 0.08 }, 'dog_shiba_rain');
  add('collie_apple', '青蘋果邊牧', 0, 'patrol', { patrol: 0.25 }, 'dog_collie_apple');
  add('oldenglish_cotton', '棉花糖古牧', 0, 'patrol', { patrol: 0.25 }, 'dog_oldenglish_cotton');
  add('labrador_sprout', '綠芽拉布拉多', 0, 'fish', { fishRarity: 0.10, fishBox: 0.06 }, 'dog_labrador_sprout');
  add('bichon_rabbit', '白兔比熊', 0, 'farm', { farm: 0.21 }, 'dog_bichon_rabbit');
  add('dalmatian_wave', '海浪大麥町', 1, 'fish', { fishRarity: 0.10, fishBox: 0.06 }, 'dog_dalmatian_wave');
  add('labrador_rescue', '救生員拉布拉多', 1, 'fish', { fishBox: 0.10, fishRarity: 0.06 }, 'dog_labrador_rescue');
  add('bullterrier_dive', '潛水員牛頭梗', 1, 'fish', { fishRarity: 0.08, fishBox: 0.08 }, 'dog_bullterrier_dive');
  add('italiangreyhound_lemon', '檸檬義大利靈緹', 1, 'patrol', { patrol: 0.28 }, 'dog_italiangreyhound_lemon');
  add('basset_hawaii', '夏威夷巴吉度', 1, 'patrol', { patrol: 0.30 }, 'dog_basset_hawaii');
  add('boston_soda', '蘇打冰波士頓', 1, 'farm', { farm: 0.26 }, 'dog_boston_soda');
  add('chihuahua_pineapple', '鳳梨短毛吉娃娃', 1, 'farm', { farm: 0.25 }, 'dog_chihuahua_pineapple');
  add('samoyed_sailor', '水手薩摩耶', 1, 'farm', { farm: 0.29 }, 'dog_samoyed_sailor');
  add('husky_ice', '冰棒哈士奇', 1, 'patrol', { patrol: 0.32 }, 'dog_husky_ice');
  add('aussie_surf', '衝浪澳牧', 1, 'patrol', { patrol: 0.31 }, 'dog_aussie_surf');
  add('poodle_mango', '芒果雪酪貴賓', 1, 'fish', { fishRarity: 0.12, fishBox: 0.04 }, 'dog_poodle_mango');
  add('dachshund_shell', '貝殼長毛臘腸', 1, 'farm', { farm: 0.27 }, 'dog_dachshund_shell');
  add('kai_chestnut', '栗子土佐風甲斐犬', 2, 'farm', { farm: 0.33 }, 'dog_kai_chestnut');
  add('bulldog_pumpkin', '南瓜英鬥', 2, 'farm', { farm: 0.36 }, 'dog_bulldog_pumpkin');
  add('roughcollie_wheat', '麥穗蘇格蘭牧羊犬', 2, 'patrol', { patrol: 0.33 }, 'dog_roughcollie_wheat');
  add('scottie_mushroom', '蘑菇斯科特', 2, 'fish', { fishRarity: 0.12, fishBox: 0.06 }, 'dog_scottie_mushroom');
  add('cocker_caramel', '焦糖可卡犬', 2, 'fish', { fishRarity: 0.10, fishBox: 0.10 }, 'dog_cocker_caramel');
  add('akita_ginkgo', '銀杏秋田犬', 2, 'farm', { farm: 0.37 }, 'dog_akita_ginkgo');
  add('saintbernard_maple', '楓糖聖伯納', 2, 'patrol', { patrol: 0.35 }, 'dog_saintbernard_maple');
  add('doberman_forest', '森林獵手杜賓', 2, 'patrol', { patrol: 0.36 }, 'dog_doberman_forest');
  add('cardigan_yam', '烤地瓜柯基', 2, 'patrol', { patrol: 0.31 }, 'dog_cardigan_yam');
  add('rottweiler_coffee', '咖啡豆羅威納', 2, 'fish', { fishRarity: 0.14, fishBox: 0.05 }, 'dog_rottweiler_coffee');
  add('beagle_harvest', '豐收米格魯', 2, 'fish', { fishRarity: 0.11, fishBox: 0.08 }, 'dog_beagle_harvest');
  add('pomeranian_squirrel', '松鼠博美', 2, 'farm', { farm: 0.30 }, 'dog_pomeranian_squirrel');
  add('malamute_aurora', '極光阿拉斯加', 3, 'fish', { fishRarity: 0.12, fishBox: 0.08 }, 'dog_malamute_aurora');
  add('pyrenees_snow', '雪山大白熊', 3, 'farm', { farm: 0.34 }, 'dog_pyrenees_snow');
  add('newfoundland_hearth', '壁爐紐芬蘭', 3, 'fish', { fishBox: 0.11, fishRarity: 0.10 }, 'dog_newfoundland_hearth');
  add('bichon_snowman', '雪人比熊', 3, 'farm', { farm: 0.30 }, 'dog_bichon_snowman');
  add('retriever_reindeer', '馴鹿黃金獵犬', 3, 'patrol', { patrol: 0.36 }, 'dog_retriever_reindeer');
  add('saintbernard_santa', '聖誕老人聖伯納', 3, 'patrol', { patrol: 0.40 }, 'dog_saintbernard_santa');
  add('gsd_cedar', '雪松德牧', 3, 'patrol', { patrol: 0.38 }, 'dog_gsd_cedar');
  add('poodle_cocoa', '熱可可貴賓', 3, 'fish', { fishRarity: 0.13, fishBox: 0.06 }, 'dog_poodle_cocoa');
  add('frenchie_penguin', '企鵝法鬥', 3, 'fish', { fishBox: 0.12, fishRarity: 0.07 }, 'dog_frenchie_penguin');
  add('japanesespitz_ice', '雪精靈日本狐狸犬', 3, 'patrol', { patrol: 0.35 }, 'dog_japanesespitz_ice');
  add('shihtzu_gingerbread', '薑餅西施犬', 3, 'farm', { farm: 0.32 }, 'dog_shihtzu_gingerbread');
  add('yorkie_newyear', '跨年約克夏', 3, 'farm', { farm: 0.29 }, 'dog_yorkie_newyear');
  addL('spirit_sakura', '櫻吹雪神犬', 0, 'farm', { farm: 0.68 }, 'dog_spirit_sakura', '春天耕作時，田埂上飄著櫻花，花瓣裡還藏著一串腳印。');
  addL('spirit_butterfly', '蝶夢精靈犬', 0, 'patrol', { patrol: 0.75 }, 'dog_spirit_butterfly', '春天巡山時，跟著林間的紫蝶走，或許會看見一雙蝶翼耳朵。');
  addL('spirit_ocean', '深海龍宮犬', 1, 'fish', { fishRarity: 0.28, fishBox: 0.11 }, 'dog_spirit_ocean', '夏天去釣魚，留意水面下那對珊瑚角。');
  addL('spirit_sun', '太陽獅王犬', 1, 'farm', { farm: 0.68 }, 'dog_spirit_sun', '夏天照料田地時，曾有人看見金色鬃毛像太陽一般閃耀。');
  addL('spirit_maple', '楓林守護犬', 2, 'patrol', { patrol: 0.75 }, 'dog_spirit_maple', '秋天巡山時，林裡傳來木甲擦過楓葉的聲音。');
  addL('spirit_pumpkin', '幽夜南瓜犬', 2, 'farm', { farm: 0.68 }, 'dog_spirit_pumpkin', '秋天務農時，田裡有盞小南瓜燈會跟著你走。');
  addL('spirit_frost', '冰霜巨狼犬', 3, 'fish', { fishRarity: 0.28, fishBox: 0.11 }, 'dog_spirit_frost', '冬天釣魚時，岸邊的冰晶偶爾會跟著白色腳印移動。');
  addL('spirit_galaxy', '銀河星塵犬', 3, 'patrol', { patrol: 0.75 }, 'dog_spirit_galaxy', '冬天巡山時，有條尾巴把星河拖過了雪地。');
  DOGS.forEach(d => { DOG_BY_ID[d.id] = d; });
})();
