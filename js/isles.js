// 仍共用舊船、航行時間、三次探索、網袋與回家交易。解鎖依圖鑑，不看現存庫存。
const Isles=(()=>{
  const maps=[];
  function add(m){
    const route=Coast.routes.push(m.name)-1;
    maps[route]=m;
    for(const [id,name,emoji,price] of m.drops){
      const key='coast_'+id;
      const it={name,emoji,code:key,price,route,from:m.name+'探索後返家。',use:m.use||'可在農莊商店或雜貨商出售。'};
      Coast.goods[key]=Life.goods[key]=it;
    }
  }
  function unlocked(c,i){return i<2||!!maps[i]?.unlock(c.book)}
  function legal(r,i){return r.route<2||maps[r.route].allow(r,i)}
  function validate(c){
    const r=c.trip;if(!r||r.route<2)return;
    if(!unlocked(c,r.route)||r.found.some((i,n)=>!legal({...r,found:r.found.slice(0,n)},i)))throw Error('航線進度不符');
  }
  function mix(s){
    if(!Life.daylight(s)||!s.coast||s.coast.trip)return;
    const inventory=Life.stock(s.inventory,{coast_mango:-1,coast_pineapple:-1,coast_juice:1});
    if(inventory)return {patch:{inventory},hours:1};
  }
  Life.goods.coast_juice={name:'島嶼雙果冰沙',emoji:'🍹',code:'coast_juice',price:83,from:'在碼頭用芒果和鳳梨製作。',use:'可上架或交給雜貨商。'};
  return {add,maps,unlocked,legal,validate,mix};
})();

Isles.add({
  name:'熱帶果園',short:'採芒果、鳳梨',theme:'grove',
  unlock:b=>b.coast_shell&&b.coast_kelp,lock:'先帶回日光貝與嫩海帶',
  drops:[['mango','芒果','🥭',26],['pineapple','鳳梨','🍍',30]],use:'可做冰沙、研發餐點或販售。',
  sites:r=>Array.from({length:6},(_,i)=>(i+r.seed)%2?'coast_mango':'coast_pineapple'),
  allow:(r,i)=>(i+r.seed+2*r.found.length)%3!==0,
  clue:()=> '每採一株，陽光就會移動。選向陽的熟果，各摘一種可以做冰沙。',
  tile(r,i){return [Coast.goods[this.sites(r)[i]].emoji,this.allow(r,i)?'熟了':'樹蔭下']},
  dog:()=> '小狗蹲在樹下，等你採芒果和鳳梨。'
});

Isles.add({
  name:'海盜藏寶洞',short:'依藏寶圖找寶箱',theme:'pirate',
  unlock:b=>b.coast_mango&&b.coast_pineapple,lock:'帶回芒果和鳳梨',
  drops:[['chart','航海殘圖','🗺️',13],['brass','黃銅鑰匙','🗝️',19],['coin','潮汐銀幣','🪙',64]],
  marks:[['⚓','錨'],['☽','月'],['✦','星'],['☀','日'],['♢','菱'],['♧','葉']],
  route:r=>[r.seed,(r.seed+2)%6,(r.seed+5)%6],
  sites(r){return this.marks.map((_,i)=>'coast_'+(this.drops[this.route(r).indexOf(i)]||this.drops[0])[0])},
  allow(r,i){return i===this.route(r)[r.found.length]},
  clue(r){
    const mark=this.marks[this.route(r)[r.found.length]][1];
    return ['洞口刻著「'+mark+'」，從同樣的記號下翻找殘圖。','圖上的紅線指向「'+mark+'」，去找黃銅鑰匙。','鑰匙上刻著「'+mark+'」，找出對應的寶箱。'][r.found.length];
  },
  tile(r,i){return this.marks[i]},
  retry:'石門紋絲不動。對照線索再試一次，不扣探索次數。',
  dog(r){return '小狗朝'+['左','中','右'][this.route(r)[r.found.length]%3]+'邊嗅了嗅。'}
});

Isles.add({
  name:'海豚灣',short:'循著海豚的歌聲',theme:'dolphin',
  unlock:b=>b.coast_coin,lock:'帶回潮汐銀幣',
  drops:[['glass','海玻璃','💠',22],['coral','珊瑚砂','🏖️',24],['bell','領航鈴','🔔',52]],
  marks:['低音','中音','高音'],
  route:r=>[r.seed%3,3+(r.seed+1)%3,(r.seed+2)%3],
  sites(r){return Array.from({length:6},(_,i)=>'coast_'+(this.drops[this.route(r).indexOf(i)]||this.drops[0])[0])},
  allow(r,i){return i===this.route(r)[r.found.length]},
  clue(r){
    return '海豚唱了三個音，請依序點選水波。'+this.route(r).map((i,j)=>(j<r.found.length?'✓ ':'')+(i<3?'遠':'近')+'岸'+this.marks[i%3]).join(' → ');
  },
  tile(r,i){return [['♪','♫','♬'][i%3],(i<3?'遠':'近')+'岸'+this.marks[i%3]]},
  retry:'海豚又唱了一遍。留意遠岸和近岸，前面的音符仍然算數。',
  dog(r){return '小狗的耳朵轉向'+(this.route(r)[r.found.length]<3?'遠岸':'近岸')+'。'}
});
