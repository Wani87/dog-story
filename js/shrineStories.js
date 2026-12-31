// 直接以原神龕進度解鎖，舊存檔也能在稱號頁補讀。
const ShrineStories = (() => {
  const tales = {
    peak: {
      dog:'divine_cedar', actions:{nuzzle:'伸出手心',bell:'喊鈴森'}, name: '鈴森', title: '橋的另一頭',
      captions: [
        '夕陽照著木橋，鈴森嗅了嗅女孩伸出的手心。',
        '木橋被沖斷，鈴森冒雨沿著岸邊尋找女孩。',
        '水蓮托著一顆有齒痕的星莓，漂到鈴森面前。',
        '古杉下的石像已經裂開，鈴森閉著眼睛把鼻尖埋進你的掌心。'
      ],
      pages: [
        '一百多年前，古杉下有座小木橋。每天傍晚，放學的孩子走到橋頭，就會喊一聲：「鈴森，點名囉！」\n\n小狗便挨個兒嗅過他們的手心。等最後一個孩子也過了橋，牠才肯搖響頸上的鈴鐺。',
        '有一年，山洪沖走了橋。鈴森沿著河岸來回跑了三趟，怎麼數，都少了一雙手。\n\n是那個總把星莓藏在掌心，等牠用鼻尖拱開的小女孩。',
        '鈴森朝下游使勁搖鈴。第一聲，雨太大。第二聲，山谷只把鈴聲送了回來。\n\n第三聲過後，一朵水蓮竟逆流而上。花心裡，擱著一顆咬了一半的星莓。\n\n鈴森認得那排缺了門牙的小齒印。',
        '後來，山下另闢了路。木橋沒再搭起來，立在橋頭的小狗石像也裂了。每到黃昏，鈴森仍會朝水潭搖一聲鈴。\n\n今天，你把最後一顆星莓放上神龕。一隻濕涼的鼻尖，輕輕拱了拱你空著的手心。\n\n這回，輪到你替牠點名了。'
      ]
    },
    pool: {
      dog:'divine_lotus', actions:{lotus:'接住水蓮',shake:'甩甩水'}, name: '澪', title: '逆流的水蓮',
      captions: [
        '澪銜著一朵水蓮甩動長耳，女孩笑著躲開水花。',
        '澪站穩腳步，咬住女孩的衣袖拉她爬上石階。',
        '女孩把咬過的星莓放在花心，澪用鼻尖輕推水蓮。',
        '魚神龕前，澪把水蓮推向你的指尖，水面泛起兩道漣漪。'
      ],
      pages: [
        '水潭邊曾住著一隻叫澪的小狗。牠有個怪習慣，總把落花一朵朵銜回上游。\n\n「花也要回家呀？」來潭邊玩的小女孩問。澪甩了甩長耳朵，濺得她一臉水。',
        '山洪來的那晚，澪在一截斷木旁聽見很小的哭聲。牠咬住女孩的衣袖，四爪踩著水，一步步把她拖上石階。\n\n女孩抱著牠，聽見遠處傳來一聲鈴。\n\n「糟了，鈴森還在等我過橋。」',
        '女孩摸遍口袋，只剩一顆吃了一半的星莓。澪把水蓮推到她膝邊，等她放好星莓，便一頭鑽進湍急的水裡。\n\n等澪回來時，花已經不見了。山上傳來一聲很輕、很長的鈴響。女孩終於鬆開了緊抓著衣角的手。',
        '一百多年過去，石階沉入潭底。每當山上響起晚鈴，澪還是會送一朵水蓮上去。\n\n今天，你在魚神龕前俯下身。水面漾開兩道細紋，一朵花輕輕碰上你的指尖。\n\n這是澪頭一回，把花送到了岸上。'
      ]
    }
  };
  function read(place) {
    const tale = tales[place];
    if (!tale || !TITLE_DEFS.find(t => t.id === place)?.have(Game.s) || document.querySelector('#shrine-book')) return;
    return new Promise(resolve => {
      const book = document.createElement('dialog');
      book.id = 'shrine-book';
      book.className = place;
      book.setAttribute('aria-labelledby','tale-name');
      book.innerHTML = `
        <header><div><small>一聲鈴，兩道水紋</small><h2 id="tale-name"></h2></div><button class="leave">收起故事</button></header>
        <div class="tale-page" tabindex="0" role="region" aria-labelledby="tale-name">
          <div class="tale-copy" aria-live="polite"></div>
        </div>
        <footer><button>上頁</button><span></span><button>下頁</button></footer>`;
      const [prev,next] = book.querySelectorAll('footer button');
      const leave = book.querySelector('.leave'), content = book.querySelector('.tale-page');
      book.querySelector('h2').textContent = tale.name + ' · ' + tale.title;
      const scene = document.createElement('section');
      scene.className = 'tale-scene';
      content.append(scene);
      let page = 0, timer, loaded = false;
      async function illustrate() {
        if (loaded) return;
        loaded = true;
        const poses = await Art.needNight(tale.dog);
        if (!book.open) return;
        const actions = Object.entries({...tale.actions,belly:'摸肚子',eat:'吃點心'}).filter(([key])=>poses[key]);
        if (!actions.length) { loaded = false; return; }
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 384;
        const ctx = canvas.getContext('2d');
        scene.append(canvas);
        function play(key, label, button) {
          clearInterval(timer);
          for (const b of scene.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b===button));
          const img = poses[key], w = img.width/2;
          canvas.setAttribute('aria-label',tale.name + ' · ' + label);
          function frame(i) {
            ctx.clearRect(0,0,384,384);
            ctx.drawImage(img,i*w,0,w,img.height,0,0,384,384);
          }
          frame(0);
          let step = 0;
          timer = setInterval(()=>{
            frame(++step%2);
            if (step===5) clearInterval(timer);
          },key==='shake'||key==='bell' ? 190 : 370);
        }
        for (const [key,label] of actions) {
          const b = document.createElement('button');
          b.textContent = label;
          b.onclick = () => play(key,label,b);
          scene.append(b);
        }
        scene.querySelector('button').click();
      }
      // 每篇只在開書時載入。翻頁和關閉都會淘汰舊圖，載入失敗仍可閱讀和互動。
      function showPageArt(index) {
        content.querySelector('img')?.remove();
        const img = new Image(608,304);
        img.alt = '';
        img.onload = () => { img.alt = tale.captions[index]; };
        img.onerror = () => img.remove();
        content.prepend(img);
        Art.pic('memo_shrine_' + place + '_' + index).then(src => {
          if (!img.isConnected || !book.open) return;
          if (src) img.src = src;
          else img.remove();
        });
      }
      function paint() {
        showPageArt(page);
        const paragraphs = tale.pages[page].split('\n\n').map(text => {
          const p = document.createElement('p');
          p.textContent = text;
          return p;
        });
        content.querySelector('.tale-copy').replaceChildren(...paragraphs);
        book.querySelector('span').textContent = (page+1) + ' / ' + tale.pages.length;
        scene.hidden = page !== tale.pages.length-1;
        if (!scene.hidden) illustrate();
        prev.disabled = page === 0;
        next.textContent = page === tale.pages.length-1 ? '讀完' : '下頁';
        content.scrollTop = 0;
      }
      prev.onclick = () => { page--; paint(); };
      next.onclick = () => { if (page+1 === tale.pages.length) book.close(); else { page++; paint(); } };
      leave.onclick = () => book.close();
      book.onkeydown = e => e.stopPropagation();
      book.onclose = () => { clearInterval(timer); book.remove(); resolve(); };
      paint();
      document.body.append(book);
      book.showModal();
    });
  }
  return { read, tales };
})();
