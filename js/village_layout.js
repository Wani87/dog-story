// 村莊版面（相對於村莊中心，x 向東、z 向南）。村莊可走範圍 86×60，鏡頭會跟著主角。
// lots＝房屋預留位：現在畫的是佔位小屋，之後 GPT 美術完成就把圖放進 art 欄位指定的代號（見 ART_TODO.md）。
const VILLAGE_LAYOUT = {
  size: { w: 86, d: 60 },
  bounds: [-43, 43, -30, 30],          // 可走範圍（x 最小/最大、z 最小/最大）
  plaza: { x: 0, z: 7.5, r: 6.2 },               // 中央廣場＋噴泉
  stage: { x: 19.5, z: 15.8, w: 4.6, d: 3 },   // 小狗比賽舞台
  exit: { x: -30, z: 24 },                   // 莊園出口（通往莊園的告示牌）
  // NPC 攤位（NPC 站在 place，櫃台在其南側 +1.2）
  places: {
    mayor: [-21, -7.5], merchant: [-10.5, -7.5], blacksmith: [0, -7.5], trainer: [10.5, -7.5], fisher: [21, -7.5],
    farmer: [-21, 4.5], lumberjack: [21, 4.5], kid: [-8.2, 13.5]
  },
  // 房屋預留位：w×d 為地基大小，h 為佔位屋高；art 為之後要放的美術代號
  lots: [
    { id: 'house_mayor',      name: '村長宅',     x: -21,   z: -17.2, w: 6.5, d: 4.4, h: 3.4, color: 0xe9d7f3, roof: 0x8a5cc0, art: 'house_mayor' },
    { id: 'house_merchant',   name: '雜貨店',     x: -10.5,    z: -17.2, w: 6.5, d: 4.4, h: 3.4, color: 0xf6dccb, roof: 0xe5634d, art: 'house_merchant' },
    { id: 'house_blacksmith', name: '鐵匠鋪',     x: 0,     z: -17.2, w: 6.5, d: 4.4, h: 3.4, color: 0xd8dde3, roof: 0x6d7a88, art: 'house_blacksmith' },
    { id: 'house_trainer',    name: '訓練場小屋', x: 10.5,     z: -17.2, w: 6.5, d: 4.4, h: 3.4, color: 0xd5f0e2, roof: 0x3fa37a, art: 'house_trainer' },
    { id: 'house_fisher',     name: '釣客小屋',   x: 21,    z: -17.2, w: 6.5, d: 4.4, h: 3.4, color: 0xd3e8f7, roof: 0x4a90c8, art: 'house_fisher' },
    { id: 'house_farmer',     name: '農婦之家',   x: -28.5,   z: 5.2,   w: 4.3, d: 3.9, h: 3.1, color: 0xf9e0ea, roof: 0xe48fb0, art: 'house_farmer' },
    { id: 'house_lumberjack', name: '伐木工小屋', x: 28.8,  z: 5.2,   w: 4.3, d: 3.9, h: 3.1, color: 0xe6d3b4, roof: 0x8a6a3a, art: 'house_lumberjack' },
    { id: 'house_kid',        name: '小男孩的家', x: -8.2,  z: 19.8,  w: 5.0, d: 3.4, h: 2.9, color: 0xfff0c8, roof: 0xf0b84a, art: 'house_kid' },
    { id: 'lot_spare_a',      name: '預留空地 A', x: 6,     z: 19.8,  w: 6.0, d: 3.7, h: 2.9, color: 0xeeeeee, roof: 0xb0b0b0, art: 'house_spare_a' },
    { id: 'lot_spare_b',      name: '預留空地 B', x: -29.2, z: -17.2, w: 4.6, d: 3.7, h: 2.9, color: 0xeeeeee, roof: 0xb0b0b0, art: 'house_spare_b' }
  ],
  // 城鎮擺設：[美術代號, x, z, 寬, 碰撞半徑（0＝可穿過）, 左右鏡像]。town_tree 會隨季節換圖；位置被房屋等佔用時自動略過
  decor: [
    ['town_tree', -15.9, 2.8, 4.4, 0.5], ['town_tree', -6, 2.5, 4.4, 0.5], ['town_tree', 6.3, 2.5, 4.4, 0.5], ['town_tree', 15.9, 2.8, 4.4, 0.5],
    ['deco_lamp', -10.8, 2.2, 1.6, 0.25], ['deco_lamp', 11.1, 2.2, 1.6, 0.25], ['deco_lamp', -23.4, 2.2, 1.6, 0.25], ['deco_lamp', -2.2, -3, 1.6, 0.25], ['deco_lamp', 17.4, 11.4, 1.6, 0.25],
    ['town_flowerbed', 5.6, 5.1, 2.4, 0.85], ['town_flowerbed', -5.6, 10.2, 2.4, 0.85], ['deco_bench', -5.8, 5.6, 2.6, 0.7], ['deco_bench', 5.1, 11.4, 2.6, 0.7, true],
    ['town_notice_board', 9.3, 7.5, 2.8, 0.8], ['town_well', -26.4, -7.5, 3.8, 0.9], ['town_dog_statue', 14.7, 7.8, 3.6, 0.7], ['town_banner', -0.6, 1.8, 4.0, 0],
    ['town_cart', -14.5, -6.3, 3.2, 0.8], ['town_crates', -4.8, -6.9, 2.2, 0.7], ['town_barrels', 5.8, -6.9, 2.1, 0.7], ['town_dog_agility', 16.2, -6.8, 2.8, 0.8], ['town_barrels', 27.6, -6.9, 2.1, 0.7, true],
    ['town_planter', 2.2, -3, 1.2, 0.4], ['town_planter', -23.5, 7.8, 1.2, 0.4], ['town_planter', -3.9, 18.9, 1.2, 0.4], ['town_planter', 24.6, 6.9, 1.2, 0.4],
    ['town_mailbox', -27.9, 9.6, 2.0, 0.25], ['town_mailbox', -12.6, 18.9, 2.0, 0.25],
    ['town_hedge', 0.9, 21.9, 3.1, 0.7], ['river_bush', -20.4, 11.4, 2.0, 0.5],
    // 放大後補上的外圍擺設
    ['town_tree', -24, 2.9, 4.4, 0.5], ['town_tree', 24, 2.9, 4.4, 0.5], ['town_tree', -33, -3, 4.4, 0.5], ['town_tree', 33, -3, 4.4, 0.5], ['town_tree', -3.4, -12.6, 4.4, 0.5], ['town_tree', 3.6, 17.6, 4.4, 0.5],
    ['deco_lamp', -20, -2.4, 1.6, 0.25], ['deco_lamp', 20, -2.4, 1.6, 0.25], ['deco_lamp', -34, 2.4, 1.6, 0.25], ['deco_lamp', 33, 2.4, 1.6, 0.25], ['deco_lamp', -27.6, 16, 1.6, 0.25], ['deco_lamp', -6.6, 12.6, 1.6, 0.25],
    ['town_flowerbed', -20, 10, 2.6, 1.0], ['town_flowerbed', 30, 14, 2.6, 1.0], ['town_flowerbed', 34, -8, 2.6, 1.0], ['town_hedge', -14, 21, 3.4, 0.8], ['town_hedge', -10.8, 21, 3.4, 0.8], ['town_hedge', 12, 24, 3.4, 0.8], ['town_hedge', 15.2, 24, 3.4, 0.8],
    ['deco_bench', -23, 7.4, 2.6, 0.7], ['deco_bench', 27, 9.8, 2.6, 0.7, true], ['deco_bench', 9.5, 21, 2.6, 0.7], ['town_cart', 28.6, -8.6, 3.2, 0.8, true], ['town_crates', 24.6, 8.4, 2.2, 0.7], ['town_barrels', -34, 9, 2.1, 0.7],
    ['town_dog_agility', 13, -12.4, 2.8, 0.8, true], ['town_well', 33, 20, 3.8, 0.9], ['town_planter', -14.4, -13.2, 1.3, 0.4], ['town_planter', -4.2, -13.6, 1.3, 0.4], ['town_planter', 6.6, -13.6, 1.3, 0.4], ['town_planter', 17, -13.6, 1.3, 0.4],
    ['town_mailbox', -25.4, -13.4, 2.0, 0.25], ['town_mailbox', 25.2, -13.4, 2.0, 0.25], ['town_mailbox', 33.4, 8.6, 2.0, 0.25], ['farm_scarecrow', -36, 16, 3.2, 0.35], ['deco_stump', 37, -18, 1.5, 0.4]
  ],
  trees: [[-33, 7], [30, -3.6], [35, 12], [-20.5, 24], [16, 21.4], [-36, -9], [38, -10], [28, 23], [-9, 26.6], [3, 26.6], [38, 3], [-38, 1.5], [-33, -23], [-22, -24.6], [-10, -25], [2, -25], [12, -24.8], [24, -24.6], [34, -22], [-39, 20], [39, 24], [21, 27]]
};
for (const id in VILLAGE_LAYOUT.places) if (NPCS[id]) NPCS[id].place = VILLAGE_LAYOUT.places[id];
