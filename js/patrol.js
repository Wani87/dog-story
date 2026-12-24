const Patrol = {
  // 回傳掉落 { 背包key: 數量 }（野味 game 或六種材料）；bonus.patrol 是小狗巡山加成，season 是季節 0~3
  run(bonus, season = 0) {
    let n = 1;
    if (Math.random() < PATROL.BASE_EXTRA_CHANCE) n++;
    const b = bonus.patrol || 0;                       // 小狗額外掉落率（隊伍加總後可能 >100%：整數部分保證額外掉落）
    n += Math.floor(b) + (Math.random() < b - Math.floor(b) ? 1 : 0);
    const specialty = b > 0 ? PATROL.SPECIALTY_MULT : 1;
    const total = PATROL.LOOT.reduce((a, l) => a + l.w, 0);
    const got = {};
    for (let i = 0; i < n; i++) {
      let x = Math.random() * total, pick = PATROL.LOOT[0].id;
      for (const l of PATROL.LOOT) { x -= l.w; if (x <= 0) { pick = l.id; break; } }
      if (pick !== 'game') {
        const seasonal = (pick === 'wood') === (season === 0 || season === 1) ? PATROL.SEASON_MULT : 1;
        const w = PATROL.TIER_W.map((v, t) => v * (t > 0 ? specialty * seasonal : 1));
        let r = Math.random() * w.reduce((a, c) => a + c, 0), tier = 0;
        for (let t = 0; t < w.length; t++) { r -= w[t]; if (r <= 0) { tier = t; break; } }
        pick = pick + '_' + ['common', 'rare', 'legend'][tier];
      }
      const amt = pick === 'wood_common' ? 1 + Math.floor(Math.random() * 2) : 1;
      got[pick] = (got[pick] || 0) + amt;
    }
    return got;
  },
  name(k) { return k === 'game' ? '🍖 野味' : `[[${k}|${MATERIALS[k].icon}]] ` + MATERIALS[k].name + '（' + MATERIALS[k].rarity + '）'; }
};
