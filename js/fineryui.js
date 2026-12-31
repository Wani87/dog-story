const FineryUI=(()=>{
  const {node,button}=LifeUI,cache=new Map(),materials=new Map(),watched=new WeakSet();
  function icon(key){
    if(cache.has(key))return cache.get(key);
    const c=document.createElement('canvas');c.width=c.height=96;
    const g=c.getContext('2d');g.lineWidth=4;g.strokeStyle='#67361d';g.lineJoin='round';
    // 工坊、背包中的犬隻縮圖與場景共用美術，維持原先 96 px 的對齊基準。
    if(key==='wear_pearl'){
      cache.set(key,c);
      const pearl=new Image();
      pearl.onload=()=>{
        g.drawImage(pearl,0,0,96,96);
        const mat=materials.get(key);if(mat?.map)mat.map.needsUpdate=true;
        document.querySelectorAll('canvas.pearl-badge').forEach(el=>el.getContext('2d').drawImage(c,0,0));
      };
      Art.pic('mine_lake_pearl').then(src=>{if(src)pearl.src=src});
      return c;
    }
    const sprite=Art.img('garden_'+key);
    if(sprite){
      g.drawImage(sprite,0,0,c.width,c.height);
      cache.set(key,c);return c;
    }
    function oval(x,y,w,h,fill,angle=0){
      g.beginPath();g.ellipse(x,y,w,h,angle,0,Math.PI*2);g.fillStyle=fill;g.fill();g.stroke();
    }
    function polygon(points,color){
      g.beginPath();for(const [x,y] of points)g.lineTo(x,y);g.closePath();g.fillStyle=color;g.fill();g.stroke();
    }
    if(key==='pilot_bell'){
      oval(48,47,42,42,'#67dcca');oval(48,25,7,10,'#ffcb44');
      oval(48,71,8,9,'#f59b33');
      polygon([[21,65],[28,56],[31,35],[40,28],[56,28],[65,35],[68,56],[75,65],[75,70],[21,70]],'#ffca43');
      oval(40,42,4,8,'#fff9d7',.25);
      g.beginPath();g.moveTo(28,57);g.lineTo(68,57);g.stroke();
    }else if(key==='wear_bloom'){
      for(const x of [17,79,48]){
        const y=x===48?36:55;
        for(let i=0;i<5;i++)oval(x+10*Math.cos(1.257*i),y+10*Math.sin(1.257*i),7,8,x===48?'#fffbe3':'#f797ba');
        oval(x,y,6,6,'#ffba36');
      }
    }else if(key==='wear_bow'){
      for(const sign of [-1,1]){
        g.save();g.translate(48,46);g.scale(sign,1);
        polygon([[0,1],[18,38],[23,29],[37,31],[16,1]],'#ec6150');
        oval(21,-5,18,22,'#ff8572',.48);oval(25,-14,6,3,'#fff1c5',-.5);g.restore();
      }
      oval(48,45,11,12,'#ffc034');
    }else if(key==='wear_crystal'){
      oval(48,18,13,13,'#ffca43');
      polygon([[48,23],[79,49],[48,91],[17,49]],'#65afdc');
      polygon([[48,23],[58,49],[48,91],[38,49]],'#d5f9ff');
      g.beginPath();g.moveTo(17,49);g.lineTo(79,49);g.stroke();
    }else{
      oval(48,49,40,40,'#f0a535');oval(48,49,32,32,'#34917a');
      polygon(Array.from({length:10},(_,i)=>{const a=i*Math.PI/5,r=i%2?13:29;return [48+Math.sin(a)*r,49-Math.cos(a)*r]}),'#fff4a6');
    }
    cache.set(key,c);return c;
  }
  function badge(parent,key){
    const glyph=node(parent,'canvas');glyph.width=glyph.height=96;if(key==='wear_pearl')glyph.classList.add('pearl-badge');
    glyph.getContext('2d').drawImage(icon(key),0,0);
  }
  // 領航犬的花冠與胸章中心，按 116 像素方格量測。每格依序為頭頂 x、y 和領巾 x、y。
  const pilotAnchors={
    main:[[76,26,80,76],[86,26,83,72],[82,26,78,67]],
    walk:[[80,26,82,71],[77,26,80,72]],
    run:[[79,38,77,80],[83,35,79,72]],
    sniff:[[88,72,70,88],[81,26,82,73]],
    alert:[[79,25,83,71],[76,24,81,70]],
    look:[[71,31,77,75],[73,31,79,75]],
    tail:[[81,30,80,72],[74,28,77,68]],
    lie:[[71,46,77,89],[83,63,67,88]],
    sleep:[[79,61,59,84],[78,57,59,79]],
    stretch:[[77,49,75,89],[80,54,76,88]],
    scratch:[[74,30,84,76],[75,28,82,76]],
    shake:[[71,30,78,76],[76,37,74,77]],
    roll:[[77,44,82,85],[41,33,37,68]],
    hello:[[74,27,81,72],[76,37,81,76]],
    dig:[[79,54,70,87],[79,54,70,87]],
    ball:[[88,73,67,87],[72,31,72,77]],
    eat:[[86,65,68,88],[83,40,74,85]],
    belly:[[85,66,71,89],[84,65,72,89]]
  };
  // 依朝右原圖量測。每格換算為 100 × 100，依序為花冠中心、胸前飾品中心。
  // 三格基本圖用於縮圖及場景，雙格專屬動作用於場景。耳扣落在近側耳根。
  const anchors={
    main:[[62,24,66,60],[70,24,71,59],[70,25,70,58]],
    walk:[[69,23,71,58],[69,23,71,58]], run:[[70,36,68,64],[68,33,66,62]],
    alert:[[65,23,67,58],[65,23,67,58]], look:[[59,25,64,60],[60,25,65,60]],
    sniff:[[73,58,60,70],[70,28,69,58]], tail:[[63,25,65,57],[50,25,53,57]],
    lie:[[67,45,67,75],[70,55,63,78]], sleep:[[68,54,59,76],[67,55,59,76]],
    stretch:[[67,47,64,75],[68,48,64,75]], scratch:[[60,26,66,59],[60,26,66,59]],
    shake:[[62,25,64,58],[66,27,64,58]], roll:[[72,44,66,72],[62,35,56,60]],
    hello:[[67,29,63,61],[69,29,65,59]], dig:[[72,46,62,68],[72,46,62,68]],
    ball:[[70,51,63,74],[69,33,64,62]], eat:[[74,59,60,78],[72,49,65,72]],
    belly:[[77,69,59,79],[77,69,59,79]]
  };
  const fitted={
    dachshund_shell:{
      main:[[66,29,74,66],[74,29,76,66],[76,30,75,64]],
      run:[[70,37,71,68],[70,41,72,69]], walk:[[71,40,73,70],[72,40,73,70]],
      alert:[[70,33,77,65],[70,31,78,65]], ball:[[69,64,55,82],[66,39,67,70]],
      dig:[[71,55,57,79],[71,55,57,79]], hello:[[69,34,75,65],[67,36,71,66]],
      lie:[[69,47,74,79],[70,60,60,79]], look:[[64,32,69,67],[63,31,70,65]],
      roll:[[72,48,74,78],[36,25,45,55]], scratch:[[65,27,74,63],[65,27,74,63]],
      shake:[[71,28,77,62],[74,39,72,71]], sleep:[[66,52,54,76],[65,53,54,76]],
      sniff:[[71,62,56,81],[69,37,71,68]], stretch:[[72,49,71,81],[72,49,71,81]],
      tail:[[65,37,71,66],[63,30,71,62]], belly:[[80,53,66,75],[80,53,66,75]],
      eat:[[71,51,64,82],[74,49,65,82]]
    },
    basset_hawaii:{
      main:[[63,24,66,63],[70,24,72,62],[71,25,72,61]],
      run:[[72,37,62,66],[64,38,62,65]], walk:[[65,18,69,57],[65,18,69,57]],
      alert:[[62,18,67,59],[63,19,66,60]], ball:[[65,46,65,76],[65,40,64,70]],
      dig:[[68,39,65,70],[68,39,65,70]], hello:[[66,35,67,67],[66,35,67,67]],
      lie:[[66,37,69,75],[65,49,64,79]], look:[[59,29,57,60],[57,29,59,60]],
      roll:[[66,39,65,75],[37,26,44,58]], scratch:[[59,23,63,57],[59,23,63,57]],
      shake:[[64,20,68,57],[64,20,68,57]], sleep:[[64,51,56,76],[64,51,56,76]],
      sniff:[[66,60,56,77],[67,54,59,77]], stretch:[[64,51,66,77],[64,50,66,77]],
      tail:[[55,26,57,63],[39,27,41,62]], belly:[[62,23,65,53],[62,23,65,53]],
      eat:[[67,59,58,80],[65,60,58,80]]
    },
    gsd_cedar:{
      main:[[67,25,69,59],[76,26,73,59],[73,26,70,58]],
      run:[[71,41,69,68],[65,40,63,67]], walk:[[68,27,71,59],[68,27,70,59]],
      alert:[[65,26,70,59],[65,26,70,59]], ball:[[67,52,62,76],[65,44,61,71]],
      dig:[[72,48,63,73],[72,48,63,73]], hello:[[65,36,61,64],[65,36,61,64]],
      lie:[[63,42,65,73],[70,52,62,78]], look:[[60,29,65,61],[57,29,63,61]],
      roll:[[66,41,66,71],[39,33,48,62]], scratch:[[60,27,64,59],[60,27,64,59]],
      shake:[[61,29,61,59],[62,30,63,60]], sleep:[[65,55,58,77],[65,55,58,77]],
      sniff:[[73,67,57,80],[72,61,58,77]], stretch:[[66,54,62,77],[65,54,62,77]],
      tail:[[55,29,62,58],[37,29,40,58]], belly:[[67,25,64,55],[67,25,64,55]],
      eat:[[71,65,59,82],[70,66,58,82]]
    },
    spirit_galaxy:{
      main:[[66,29,69,64],[74,29,73,63],[75,30,72,62]],
      run:[[73,36,68,65],[74,34,68,63]], walk:[[72,27,71,60],[73,30,72,61]],
      alert:[[68,29,67,62],[68,27,69,60]], ball:[[74,69,58,80],[65,31,63,62]],
      dig:[[76,54,61,76],[76,54,61,76]], hello:[[70,30,68,61],[71,33,68,61]],
      lie:[[72,46,69,74],[74,67,62,81]], look:[[65,27,67,61],[67,25,67,60]],
      roll:[[67,42,65,74],[80,80,58,71]], scratch:[[59,31,66,62],[66,30,68,63]],
      shake:[[68,24,67,59],[73,39,67,69]], sleep:[[72,58,61,78],[72,60,61,78]],
      sniff:[[73,63,60,80],[70,32,68,60]], stretch:[[68,45,65,76],[70,58,63,80]],
      tail:[[65,30,62,61],[65,26,62,60]], belly:[[78,59,61,74],[78,56,61,73]],
      eat:[[76,69,61,81],[75,55,63,77]]
    }
  };
  // 有些犬的第二格繼續低頭或側躺，有些已經抬頭或翻身。依圖格分組，不依圖鑑順序。
  function fit(ids,pose,frame,point){
    for(const id of ids.trim().split(/\s+/)){
      const dog=fitted[id]??={};
      const row=dog[pose]??=anchors[pose].slice();
      if(frame===null)row.fill(point);else row[frame]=point;
    }
  }
  fit(`shiba_sakura poodle_wreath corgi_straw retriever_sun collie_basket akita_leaf husky_scarf samoyed_snow
       rainbow_hound moon_dog thunder_wolf bichon_clover shiba_bandana beagle_spring dachshund_spring
       maltese_spring pomeranian_spring bichon_strawberry maltese_strawberry pug_bee jrt_sailor frenchie_goggles
       corgi_watermelon beagle_acorn bernese_barrel cavalier_beret pomeranian_pinecone deer_forest
       pomeranian_xmas schnauzer_earmuff dachshund_plaid unicorn_crystal clockwork_astral qilin_crimson
       fox_three papillon_daisy sheltie_lavender chow_peach chihuahua_flower oldenglish_cotton dalmatian_wave
       bulldog_pumpkin malamute_aurora pyrenees_snow
       shihtzu_gingerbread`,'sniff',1,[72,51,59,74]);
  fit(`shiba_sakura poodle_wreath corgi_straw retriever_sun collie_basket akita_leaf husky_scarf samoyed_snow
       moon_dog thunder_wolf bichon_clover shiba_bandana beagle_spring maltese_spring pomeranian_spring
       bichon_strawberry maltese_strawberry pug_bee frenchie_goggles corgi_watermelon bernese_barrel
       cavalier_beret pomeranian_pinecone deer_forest pomeranian_xmas schnauzer_earmuff unicorn_crystal
       clockwork_astral qilin_crimson fox_three saintbernard_maple doberman_forest cardigan_yam
       rottweiler_coffee beagle_harvest pomeranian_squirrel newfoundland_hearth bichon_snowman
       retriever_reindeer`,'roll',1,[71,49,60,70]);
  fit('jrt_sailor beagle_acorn','roll',1,[32,51,53,67]);
  fit(`rainbow_hound cocker_cherry frenchie_penguin japanesespitz_ice yorkie_newyear spirit_sakura
       spirit_butterfly spirit_ocean spirit_sun spirit_maple spirit_pumpkin
       spirit_frost`,'roll',1,[75,68,57,76]);
  fit(`collie_basket samoyed_snow rainbow_hound beagle_spring dachshund_spring maltese_strawberry jrt_sailor
       beagle_acorn bernese_barrel cavalier_beret pomeranian_pinecone deer_forest pomeranian_xmas
       dachshund_plaid unicorn_crystal clockwork_astral qilin_crimson fox_three cocker_cherry labrador_rescue
       chihuahua_pineapple aussie_surf bulldog_pumpkin cardigan_yam japanesespitz_ice yorkie_newyear
       retriever_sun akita_leaf husky_scarf
       moon_dog`,'roll',0,[70,58,60,78]);
  fit(`retriever_sun collie_basket rainbow_hound shiba_bandana maltese_strawberry cavalier_beret
       pomeranian_pinecone pomeranian_xmas dachshund_plaid clockwork_astral fox_three schnauzer_tulip
       oldenglish_cotton bulldog_pumpkin newfoundland_hearth akita_leaf
       husky_scarf`,'tail',0,[57,34,63,63]);
  fit(`shiba_sakura poodle_wreath corgi_straw retriever_sun akita_leaf husky_scarf samoyed_snow moon_dog
       thunder_wolf shiba_bandana beagle_spring pomeranian_spring bichon_strawberry maltese_strawberry pug_bee
       jrt_sailor frenchie_goggles corgi_watermelon beagle_acorn bernese_barrel cavalier_beret
       pomeranian_pinecone deer_forest pomeranian_xmas schnauzer_earmuff dachshund_plaid unicorn_crystal
       clockwork_astral qilin_crimson fox_three sheltie_lavender chihuahua_flower oldenglish_cotton
       dalmatian_wave bulldog_pumpkin pyrenees_snow
       shihtzu_gingerbread`,'tail',1,[38,29,40,61]);
  fit(`collie_basket bichon_clover dachshund_spring papillon_daisy collie_apple labrador_sprout bichon_rabbit
       boston_soda chihuahua_pineapple samoyed_sailor husky_ice roughcollie_wheat akita_ginkgo cardigan_yam
       japanesespitz_ice spirit_sakura spirit_butterfly schnauzer_tulip shiba_rain italiangreyhound_lemon
       aussie_surf newfoundland_hearth retriever_reindeer saintbernard_santa spirit_ocean spirit_pumpkin
       spirit_frost`,'tail',1,[61,30,63,63]);
  fit(`collie_basket rainbow_hound beagle_spring dachshund_spring corgi_watermelon bernese_barrel
       dachshund_plaid clockwork_astral fox_three dalmatian_wave bulldog_pumpkin pyrenees_snow
       malamute_aurora`,'hello',null,[72,38,65,65]);
  fit(`collie_basket rainbow_hound dachshund_spring dachshund_plaid chow_peach collie_apple labrador_sprout
       bichon_rabbit italiangreyhound_lemon bulldog_pumpkin pyrenees_snow dalmatian_wave
       malamute_aurora`,'ball',1,[70,45,63,68]);
  fit(`labrador_rescue husky_ice aussie_surf roughcollie_wheat cocker_caramel akita_ginkgo saintbernard_maple
       doberman_forest rottweiler_coffee beagle_harvest newfoundland_hearth saintbernard_santa japanesespitz_ice
       spirit_maple
       spirit_frost`,'ball',0,[71,63,59,79]);
  fit('rainbow_hound beagle_spring dachshund_spring cavalier_beret cocker_cherry italiangreyhound_lemon','lie',0,[70,54,65,78]);
  fit('beagle_spring dachshund_spring italiangreyhound_lemon aussie_surf doberman_forest spirit_frost','lie',1,[71,65,60,79]);
  fit('schnauzer_tulip italiangreyhound_lemon aussie_surf doberman_forest beagle_harvest','dig',1,[71,57,60,74]);
  fit('italiangreyhound_lemon aussie_surf doberman_forest','dig',0,[71,56,60,74]);
  fit(`bullterrier_dive chihuahua_pineapple aussie_surf kai_chestnut akita_ginkgo cardigan_yam
       pomeranian_squirrel japanesespitz_ice spirit_sakura
       spirit_maple`,'shake',1,[68,39,65,64]);
  fit('roughcollie_wheat pomeranian_squirrel newfoundland_hearth spirit_frost','walk',null,[72,31,70,62]);
  fit('italiangreyhound_lemon doberman_forest spirit_frost','stretch',1,[68,59,63,79]);
  fit('chow_peach oldenglish_cotton italiangreyhound_lemon pyrenees_snow','run',1,[72,40,68,65]);
  fit('dachshund_spring dachshund_plaid','roll',1,[76,64,61,75]);
  fit(`shiba_rain labrador_rescue italiangreyhound_lemon chihuahua_pineapple samoyed_sailor aussie_surf
       kai_chestnut roughcollie_wheat
       akita_ginkgo`,'roll',1,[36,26,42,56]);
  fit('rainbow_hound maltese_spring','tail',1,[42,38,43,66]);
  fit('cardigan_yam','sniff',1,[66,34,67,60]);
  fit('kai_chestnut','shake',0,[71,26,71,60]);
  fit('italiangreyhound_lemon','shake',1,[65,33,62,57]);
  fit('italiangreyhound_lemon beagle_harvest','sleep',null,[73,61,58,78]);
  fit('italiangreyhound_lemon','sniff',0,[73,70,55,76]);
  // 互動大圖依兩格原畫區分坐起、偏頭與平躺；進食時另校正抬頭高度。
  fit(`shiba_sakura poodle_wreath retriever_sun beagle_spring frenchie_goggles beagle_acorn bernese_barrel
       schnauzer_earmuff clockwork_astral papillon_daisy`,'belly',null,[70,25,60,56]);
  fit(`corgi_straw cocker_cherry westie_lily sheltie_lavender chow_peach chihuahua_flower oldenglish_cotton
       dalmatian_wave bulldog_pumpkin malamute_aurora pyrenees_snow shihtzu_gingerbread`,'belly',null,[66,22,58,54]);
  fit(`collie_basket akita_leaf husky_scarf samoyed_snow moon_dog bichon_clover shiba_bandana
       pomeranian_spring bichon_strawberry maltese_strawberry pomeranian_pinecone deer_forest
       pomeranian_xmas unicorn_crystal fox_three`,'belly',null,[74,31,61,56]);
  fit(`thunder_wolf dachshund_spring maltese_spring pug_bee jrt_sailor corgi_watermelon qilin_crimson`,'belly',null,[73,37,60,59]);
  fit(`rainbow_hound cavalier_beret dachshund_plaid`,'belly',null,[74,46,59,68]);
  fit(`schnauzer_tulip`,'belly',null,[60,27,58,56]);
  fit(`shiba_rain collie_apple labrador_sprout labrador_rescue samoyed_sailor poodle_mango scottie_mushroom
       akita_ginkgo saintbernard_maple cardigan_yam pomeranian_squirrel bichon_snowman
       saintbernard_santa poodle_cocoa yorkie_newyear spirit_sakura spirit_butterfly spirit_ocean
       spirit_sun spirit_maple spirit_pumpkin spirit_frost`,'belly',null,[75,59,58,77]);
  fit(`kai_chestnut cocker_caramel doberman_forest`,'belly',null,[76,69,58,79]);
  fit(`bichon_rabbit chihuahua_pineapple husky_ice roughcollie_wheat rottweiler_coffee beagle_harvest
       newfoundland_hearth retriever_reindeer japanesespitz_ice`,'belly',null,[76,63,60,80]);
  fit(`bullterrier_dive boston_soda aussie_surf frenchie_penguin`,'belly',null,[73,64,58,77]);
  fit(`italiangreyhound_lemon`,'belly',null,[78,72,59,79]);
  fit(`shiba_sakura poodle_wreath corgi_straw retriever_sun akita_leaf husky_scarf moon_dog thunder_wolf
       bichon_clover shiba_bandana beagle_spring maltese_spring pomeranian_spring bichon_strawberry
       maltese_strawberry pug_bee frenchie_goggles corgi_watermelon pomeranian_pinecone deer_forest
       pomeranian_xmas schnauzer_earmuff unicorn_crystal clockwork_astral qilin_crimson fox_three
       papillon_daisy chihuahua_flower malamute_aurora bichon_snowman frenchie_penguin`,'eat',null,[73,52,58,76]);
  fit(`collie_basket samoyed_snow rainbow_hound dachshund_spring jrt_sailor beagle_acorn bernese_barrel
       cavalier_beret dachshund_plaid sheltie_lavender`,'eat',null,[73,57,57,78]);
  fit(`schnauzer_tulip newfoundland_hearth poodle_cocoa`,'eat',null,[74,49,60,74]);
  fit(`yorkie_newyear`,'eat',null,[73,54,58,78]);
  fit(`oldenglish_cotton dalmatian_wave bulldog_pumpkin pyrenees_snow chow_peach`,'eat',null,[71,59,56,79]);
  fit(`cocker_cherry collie_apple labrador_sprout italiangreyhound_lemon boston_soda husky_ice poodle_mango
       saintbernard_maple doberman_forest rottweiler_coffee beagle_harvest pomeranian_squirrel
       poodle_cocoa spirit_sakura spirit_sun`,'eat',1,[72,36,60,62]);
  fit(`westie_lily schnauzer_tulip shiba_rain`,'eat',1,[69,29,59,58]);
  fit(`labrador_rescue bullterrier_dive aussie_surf roughcollie_wheat scottie_mushroom cocker_caramel
       cardigan_yam newfoundland_hearth spirit_frost`,'eat',1,[72,43,59,68]);
  fit(`kai_chestnut`,'eat',1,[69,26,58,58]);
  fit(`chihuahua_pineapple samoyed_sailor akita_ginkgo japanesespitz_ice`,'eat',1,[72,41,58,64]);
  fit(`spirit_butterfly spirit_pumpkin`,'eat',1,[71,37,58,60]);
  fit(`spirit_ocean spirit_maple`,'eat',1,[71,31,58,58]);
  fit(`bichon_rabbit`,'eat',1,[70,27,59,58]);
  fit(`retriever_reindeer`,'eat',1,[74,54,60,74]);
  fit(`cocker_cherry westie_lily shiba_rain collie_apple labrador_sprout bichon_rabbit labrador_rescue
       boston_soda chihuahua_pineapple samoyed_sailor husky_ice akita_ginkgo saintbernard_maple
       doberman_forest rottweiler_coffee beagle_harvest pomeranian_squirrel japanesespitz_ice
       spirit_sakura spirit_ocean spirit_sun spirit_maple spirit_pumpkin`,'eat',0,[73,54,58,77]);
  fit(`italiangreyhound_lemon aussie_surf poodle_mango kai_chestnut roughcollie_wheat scottie_mushroom
       cocker_caramel cardigan_yam retriever_reindeer saintbernard_santa shihtzu_gingerbread
       spirit_butterfly`,'eat',0,[73,60,58,78]);
  fit(`dachshund_shell`,'eat',0,[73,56,64,82]);
  function placement(key,id,pose='main',frame=0){
    if(id===Pilot.id){
      const [hx,hy,cx,cy]=(pilotAnchors[pose]||pilotAnchors.main)[frame]||pilotAnchors.main[0];
      if(key==='wear_bloom')return [hx/116-.16,hy/116-.16,.32];
      if(key==='wear_pearl')return [hx/116-.14,hy/116+.03,.11];
      if(key==='wear_crystal')return [hx/116-.18,hy/116+.01,.18];
      const w=key==='pilot_bell'?.22:.27;
      return [cx/116-w/2,cy/116-w/2,w];
    }
    const row=fitted[id]?.[pose]||anchors[pose]||anchors.main;
    const [hx,hy,cx,cy]=row[frame]||row[0];
    if(key==='wear_bloom')return [hx/100-.18,hy/100-.18,.36];
    if(key==='wear_pearl')return [hx/100-.16,hy/100+.04,.12];
    if(key==='wear_crystal')return [hx/100-.20,hy/100+.01,.20];
    return [cx/100-.15,cy/100-.15,.30];
  }
  function currentPose(a){
    if(a.frames!==2)return 'main';
    if(a.act?.sheet?.texture===a.tex)return a.act.p;
    return Assets.get('dogpose_'+a.dogId+':run')?.texture===a.tex?'run':'walk';
  }
  const worn=id=>Game.s?.dogWear?.[id]||(id===Pilot.id?'pilot_bell':'');
  // 沿用犬圖這一格的目的矩形與畫布變換，含轉向、縮放、低頭及抬頭位移。
  function drawAt(g,id,pose,frame,left,top,width,height=width){
    const key=worn(id);
    if(!key)return '';
    const [x,y,w]=placement(key,id,pose,frame);
    g.drawImage(icon(key),left+width*x,top+height*y,width*w,height*w);
    return key;
  }
  // 只有單犬畫布參與面板換裝同步，住宅等共用畫布直接呼叫 drawAt。
  function draw(g,size,id,frame=0,pose='main',left=0,top=0){
    g.canvas.dataset.pet=id;
    g.canvas.dataset.charm=drawAt(g,id,pose,frame,left,top,size);
  }
  // 隨角色的群組移動，使用共用材質，不修改原圖與動作圖。
  let frame;
  function sync(tries=160){
    cancelAnimationFrame(frame);
    const wear={...Game.s?.dogWear};
    wear[Pilot.id]??='pilot_bell';
    const missing=new Set(Object.keys(wear));
    for(const c of document.querySelectorAll('#panel canvas[data-pet]'))
      if(c.dataset.charm!==(wear[c.dataset.pet]||''))c.paint?.();
    for(const [id,a] of Object.entries(World.dogActors)){
      missing.delete(id);
      const key=wear[id];
      if(a.charm?.name===key)continue;
      if(a.charm){a.sprite.remove(a.charm);delete a.charm}
      if(!key)continue;
      if(!materials.has(key)){
        const map=new THREE.CanvasTexture(icon(key));
        if(THREE.SRGBColorSpace)map.colorSpace=THREE.SRGBColorSpace;
        materials.set(key,new THREE.SpriteMaterial({map,transparent:true,depthWrite:false}));
      }
      const sp=new THREE.Sprite(materials.get(key));
      const w=placement(key,id)[2];
      // 犬圖有獨立的景深位移。讓飾品跟著犬圖前後移動，仍受前景建物遮擋。
      sp.name=key;sp.scale.set(w,w,1);sp.position.set(.002,.002,.002);
      sp.renderOrder=a.sprite.renderOrder+1;
      let lastPose,lastFrame,lastFace,lastAngle;
      sp.onBeforeRender=()=>{
        const pose=currentPose(a),angle=a.sprite.material.rotation;
        if(lastPose===pose&&lastFrame===a.frame&&lastFace===a.facing&&lastAngle===angle)return;
        lastPose=pose;lastFrame=a.frame;lastFace=a.facing;lastAngle=angle;
        const [x,y]=placement(key,id,pose,a.frame);
        const left=a.facing<0?1-x-w:x;
        // Three.js 的犬圖會繞腳底傾斜，子精靈的中心也要跟著轉，材質仍由同款犬飾共用。
        const dx=left+w/2-a.sprite.center.x,dy=1-a.sprite.center.y-y-w/2;
        const cos=Math.cos(angle),sin=Math.sin(angle),ratio=a.sprite.scale.y/a.sprite.scale.x;
        sp.center.set(.5-(dx*cos-dy*ratio*sin)/w,.5-(dy*cos+dx/ratio*sin)/w);
      };
      a.sprite.add(sp);a.charm=sp;
      if(!watched.has(a)){
        watched.add(a);
        a.sprite.material.addEventListener('dispose',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>sync())});
      }
    }
    if(tries>0&&[...missing].some(id=>Game.s.dogs.some(d=>d.id===id)))frame=requestAnimationFrame(()=>sync(tries-1));
  }
  function bind(){Game.onChange((s,k)=>{if(['inv','init','reset','newday'].includes(k))sync()});sync()}
  function view(id){
    return function show({root,s,save,go}){
      const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
      const current=id||s.party[0]||s.dogs[0]?.id;
      node(left,'h3','','犬飾工坊');
      node(left,'small','',Life.daylight(s)?'製作一件用 1 小時，佩戴和換下免費。':'白天可製作，夜間仍可換裝。');
      for(const [key,r] of Object.entries(Finery.recipes)){
        const row=node(left,'div','fw-row');
        badge(row,key);
        const text=node(row,'div');node(text,'strong','',r.name+' × '+(s.inventory[key]||0));
        const wool=key==='wear_bow'&&s.inventory.ranch_sheep_plus>0;
        const stock=wool?{ranch_sheep:0,ranch_sheep_plus:0}:r.cost;
        for(const [item,n] of Object.entries(stock)){
          const it=Village.itemInfo(item),line=node(text,'small','',it.name+' '+(s.inventory[item]||0)+(wool?' 份':' / '+n));
          Art.fill(line,'[['+it.code+'|]] '+line.textContent);
        }
        let plus=0;
        const b=button(row,'fw-make','製作',()=>{
          const count=plus;
          save(s=>Finery.act(s,'craft',key,null,count),show,r.name+' 已收進背包。');
        });
        b.dataset.item=key;
        if(wool){
          const choose=node(row,'select','fw-wool');
          choose.setAttribute('aria-label','羊毛蝴蝶結用料');
          for(const [i,label] of ['一般羊毛 × 2','一般羊毛 × 1 ＋ 優質羊毛 × 1','優質羊毛 × 2'].entries()){
            const opt=node(choose,'option','',label);opt.value=i;
            opt.disabled=Object.entries(Finery.cost(key,i)).some(([k,n])=>!(s.inventory[k]>=n));
          }
          // 普通羊毛用完後不自動改扣優質品，連點製作也要先選用料。
          if(choose.options[0].disabled){
            const enough=[...choose.options].some(o=>!o.disabled);
            const hint=new Option(enough?'選擇要用的羊毛':'還需要湊齊 2 份羊毛','',true,true);
            hint.disabled=true;choose.prepend(hint);choose.value='';choose.disabled=!enough;
          }
          const note=node(row,'small','fw-cost');
          note.setAttribute('role','status');
          choose.onchange=()=>{
            plus=Number(choose.value);b.disabled=!Finery.act(s,'craft',key,null,plus);
            const price=k=>Village.sellPrice(k,'merchant');
            const value=Object.entries(Finery.cost(key,plus)).reduce((sum,[key,n])=>sum+price(key)*n,0);
            note.textContent=plus?'直接賣羊毛 '+value+' 金幣，蝴蝶結可賣 '+price(key)+' 金幣。':'';
          };
        }
        b.disabled=!Finery.act(s,'craft',key,null,plus);
      }
      if(!current){node(side,'p','','認識小狗後，就可以替牠戴上飾品。');return}
      const select=node(side,'select','fw-dogs');select.setAttribute('aria-label','選擇夥伴');
      for(const d of s.dogs){const o=node(select,'option','',DOG_BY_ID[d.id].name);o.value=d.id}
      select.value=current;DogSearch.attach(select,s);select.onchange=()=>go(view(select.value));
      const worn=s.dogWear?.[current],portrait=node(side,'div','fw-preview');
      portrait.append(DogUI.thumb(current,116,0,!!s.dogs.find(d=>d.id===current)?.shiny));
      node(portrait,'div','',worn?Finery.goods[worn].name:current===Pilot.id?'領航鈴章（預設）':'尚未佩戴');
      for(const [key,r] of Object.entries(Finery.goods))if(s.inventory[key]&&key!==worn){
        const b=button(side,'fw-wear','戴上'+r.name,()=>save(s=>Finery.act(s,'wear',key,current),show,'換下的飾品會放回背包。'));
        Art.fill(b,LifeUI.iconTag(key)+b.textContent);
        b.dataset.item=key;
      }
      if(worn)button(side,'fw-off','換下，放回背包',()=>save(s=>Finery.act(s,'wear',null,current),show));
    };
  }
  function entry(){return button(null,'fw-open','犬飾工坊',()=>LifeUI.open('夥伴換裝',view()))}
  return {draw,drawAt,worn,entry,view,bind,badge};
})();
