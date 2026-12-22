import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'vite';
import { expect, it } from 'vitest';

// GitHub's Ubuntu runners include Chrome. Opt in locally with GAME_CHROME=/path/to/chrome.
// The isolated browser profile is discarded after the test. The game handle only exists in dev.
const browser = process.env.GAME_CHROME || (process.env.GITHUB_ACTIONS ? 'google-chrome' : '');
it.skipIf(!browser)('loads illustrated scenes, opens shelves, and returns to the cabin', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'yunga-test-'));
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
  const chrome = spawn(browser, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--mute-audio',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let ws: WebSocket | undefined;
  try {
    const endpoint = new Promise<string>((resolve, reject) => {
      chrome.once('error', reject);
      chrome.once('exit', code => reject(new Error('Chrome exited ' + code)));
      chrome.stderr.on('data', data => {
        const port = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(String(data))?.[1];
        if (port) resolve('http://127.0.0.1:' + port);
      });
    });
    await server.listen();
    const tabs = await (await fetch(await endpoint + '/json/list')).json() as { type: string; webSocketDebuggerUrl: string }[];
    const socket = ws = new WebSocket(tabs.find(t => t.type === 'page')!.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => { socket.onopen = () => resolve(); socket.onerror = () => reject(new Error('Chrome connection failed')); });
    let id = 0;
    const errors: string[] = [];
    const replies = new Map<number, (value: unknown) => void>();
    socket.onmessage = event => {
      const msg = JSON.parse(String(event.data));
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.id) {
        replies.get(msg.id)?.(msg.result);
        replies.delete(msg.id);
      }
    };
    function send(method: string, params = {}) {
      return new Promise<unknown>(resolve => {
        replies.set(++id, resolve);
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    async function check(expression: string) {
      const reply = await send('Runtime.evaluate', { expression, returnByValue: true }) as { result: { value: unknown }; exceptionDetails?: unknown };
      if (reply.exceptionDetails) throw new Error(JSON.stringify(reply.exceptionDetails));
      return reply.result.value;
    }
    async function until(expression: string) {
      for (let n = 0; n < 180; n++) {
        if (errors.length) throw new Error(errors.join('\n'));
        if (await check(expression)) return;
        await delay(100);
      }
      throw new Error('Scene did not become ready: ' + expression + ' active=' + await check('window.__game?.scene.getScenes(true).map(s=>s.sys.settings.key)'));
    }
    await send('Runtime.enable');
    await send('Page.navigate', { url: server.resolvedUrls!.local[0] });
    await until("window.__game?.scene.isActive('Menu')");
    await check('window.sm = window.__game.scene; window.tx = window.__game.textures; true');
    expect(await check("tx.exists('art-bell') && tx.exists('piece-wk') && tx.exists('illustration-crew-heads')")).toBe(true);
    // Send browser input through Phaser's real hit test, accounting for letterboxing.
    async function click(x: number, y: number) {
      const point = await check(`(() => {
        const r = window.__game.canvas.getBoundingClientRect();
        return { x: r.left + r.width * ${x} / 1280, y: r.top + r.height * ${y} / 720 };
      })()`) as { x: number; y: number };
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', buttons: 1, clickCount: 1 });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', buttons: 0, clickCount: 1 });
    }
    await click(640, 370);
    for (const [x, y] of [[1060, 190], [1152, 190], [1244, 190], [1090, 168], [1090, 212]] as const) {
      await until("sm.isActive('Menu') && sm.getScene('Menu').ready");
      await click(x, y);
      await until("sm.isActive('Cabin') && sm.getScene('Cabin').spots.length > 10");
      await click(1190, 40);
    }
    await until("sm.isActive('Menu') && sm.getScene('Menu').ready");
    await click(1090, 148);
    await until("sm.isActive('Shop') && sm.getScene('Shop').mode === 'shelf'");
    await click(640, 118);
    await until("sm.isActive('Cabin')");
    await check("sm.getScene('Cabin').scene.start('Menu'); true");
    await until("sm.isActive('Menu') && sm.getScene('Menu').ready");
    await check("sm.getScene('Menu').scene.start('Lab'); true");
    const hub = "sm.isActive('Lab') && sm.getScene('Lab').children.list.filter(o=>o.getData?.('lab')).length===12";
    await until(hub);
    expect(await check("tx.exists('lab-pump') && tx.exists('lab-gears')")).toBe(true);
    for(let i=0;i<12;i++){
      await click(430+i%3*317,232+Math.floor(i/3)*125);
      await until("sm.getScene('Lab').run != null");
      if(i<2){
        await click(i===0?437:745,568);
        await click(745,661);
        await until("sm.getScene('Lab').run == null");
        expect(await check("localStorage.getItem('lab-step-"+(i===0?'lift':'balance')+"')")).toBe('1');
        await click(440,613);
      }else if(i===11){
        await click(820,661); // reversed outlet, no water flows
        await delay(1100);
        await click(745,568);
        for(let stroke=0;stroke<3;stroke++){
          await click(820,661);
          await delay(1100);
        }
        await until("sm.getScene('Lab').run == null");
        expect(await check("localStorage.getItem('lab-step-pump')")).toBe('1');
        await click(440,613);
      }else await click(1150,48);
      await until(hub);
    }
    // Play one complete wheel experiment, then inspect every other variant.
    for(let n=0;n<4;n++){
      await check("localStorage.setItem('lab-step-wheels','"+n+"');true");
      await click(430+2*317,232+2*125); // wheels: index 8
      await until("sm.getScene('Lab').children.list.some(o=>o.getData?.('wheelLaunch'))");
      if(n===0){
        await click(145,612); // default build is too short
        await delay(2000);
        expect(await check("sm.getScene('Lab').run != null")).toBe(true);
        await click(670,612); // 2 turns with medium wheels
        await click(145,612);
        await until("sm.getScene('Lab').run == null");
        await click(440,613);
      }else await click(1150,48);
      await until(hub);
    }
    // Real touch input at a landscape phone resolution, including a cross-card swipe.
    await send('Emulation.setDeviceMetricsOverride', {width:844,height:390,deviceScaleFactor:2,mobile:true});
    await send('Emulation.setTouchEmulationEnabled', {enabled:true,maxTouchPoints:1});
    await delay(600);
    async function touchPoint(x:number,y:number) {
      return await check(`(()=>{const r=window.__game.canvas.getBoundingClientRect();
        return {x:r.left+r.width*${x}/1280,y:r.top+r.height*${y}/720};})()`) as {x:number;y:number};
    }
    async function tap(x:number,y:number, endX=x,endY=y) {
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await touchPoint(x,y)]});
      await delay(80);
      if(x!==endX||y!==endY) await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[await touchPoint(endX,endY)]});
      await delay(80);
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await delay(100);
    }
    await tap(430,232,747,232);
    expect(await check(hub)).toBe(true);
    const stations=['Подъёмник','Балансир','Шестерёнки','Качели','Горки','На воде','Магнит','Ключ','Колёса','Блок','Жидкости','Насосная'];
    for(let i=0;i<stations.length;i++){
      await tap(430+i%3*317,232+Math.floor(i/3)*125);
      await until(`sm.getScene('Lab').run != null && sm.getScene('Lab').children.list.some(o=>o.text===${JSON.stringify(stations[i])})`);
      expect(await check(`sm.getScene('Lab').children.list.some(o=>o.text===${JSON.stringify(stations[i])})`)).toBe(true);
      await tap(1150,48);
      await until(hub);
    }
    await send('Emulation.setTouchEmulationEnabled',{enabled:false});
    await send('Emulation.clearDeviceMetricsOverride');
    await delay(500);
    await click(1150,48);
    await until("sm.isActive('Menu') && sm.getScene('Menu').ready");
    expect(errors).toEqual([]);
    let prev = 'Menu';
    for (const key of ['Race', 'Flight', 'Cabin', 'Shop', 'Cabin', 'MapPuzzle', 'Machine', 'Shipyard', 'Galley', 'Crew', 'Feelings', 'Snake', 'Parcel', 'Jam', 'Anchor', 'Logbook', 'Cabins', 'Torpedo', 'Range', 'Menu']) {
      if (key === 'Galley') await check(`(() => {
        localStorage.setItem('galley-progress', JSON.stringify({level:4}));
        const sc=sm.getScene('Galley'), original=sc.orderRound;
        sc.orderRound=function(r){window.galleyOrder=r;return original.call(this,r)};
        return true;
      })()`);
      await check(`sm.getScene('${prev}').scene.start('${key}'); true`);
      await until(`sm.isActive('${key}') && sm.getScene('${key}').children.length > 2`);
      await delay(120);
      if (key === 'Race' || key === 'Flight') {
        const fleet = key === 'Race' ? 'cars' : 'planes';
        const prefix = key === 'Race' ? 'race-car-' : 'race-plane-';
        await until(`window.__game.registry.get('sheet-ready-${fleet}-atlas')`);
        expect(await check("tx.exists('town-6')")).toBe(true);
        expect(await check(`tx.getTextureKeys().filter(k=>k.startsWith('${prefix}')).length`)).toBe(key === 'Race' ? 12 : 10);
        if (key === 'Race') {
          expect(await check("tx.exists('race-plane-p-red')")).toBe(false);
          expect(await check("tx.getTextureKeys().filter(k=>k.startsWith('snake-')).length")).toBeLessThan(100);
        }
        await check(`window.route = sm.getScene('${key}'); true`);
        for (let track = 0; track < (key === 'Race' ? 3 : 4); track++) {
          await check(`route.startRace(${track}); true`);
          await until("!!route.car && route.rows.length === 9");
          expect(await check("route.rows.every(row => row.cards.every(c => /^n[0-9]+$/.test(c.word) || tx.exists('snake-' + c.word) || tx.exists('race-' + c.word)))")).toBe(true);
        }
        // Exercise the real workshop SVG compositor for every vehicle, including all five slots.
        await check(`window.kitsDone = false;
          Promise.all(['kitArt','kit'].map(name => import(new URL('src/games/race/' + name + '.ts', document.baseURI).href)))
            .then(async ([art, kit]) => {
              const air = '${key}' === 'Flight';
              const prefix = '${prefix}';
              for (const key of tx.getTextureKeys().filter(k => k.startsWith(prefix))) {
                const v = art.vehicleInfo(air, key.slice(prefix.length));
                const parts = kit.kitPlan(air ? 'plane' : 'car', v.shape, v.index).map(k => kit.allVariants(k)[0]);
                const svg = v.draw(parts);
                if (parts.length !== 5) throw Error(key + ' parts: ' + parts.length);
                if (!svg.includes('<image ')) throw Error(key + ' missing artwork');
                if (svg.replace(/<image [^>]*>/g, '').includes('NaN')) throw Error(key + ' invalid placement');
                const img = new Image();
                img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
                await img.decode();
              }
              window.kitsDone = true;
            }).catch(e => { window.kitsDone = String(e) });
          true`);
        await until('!!window.kitsDone');
        expect(await check('window.kitsDone')).toBe(true);
      }
      if (key === 'Galley') {
        await until("sm.getScene('Galley').children.list.filter(o=>o.getData?.('galleyFood')).length === 8");
        const layout = await check(`(() => {
          const sc=sm.getScene('Galley'), cards=sc.children.list.filter(o=>o.getData?.('galleyFood'));
          const slots=sc.children.list.filter(o=>o.getData?.('galleySlot')!==undefined);
          const selected=cards.find(c=>c.getData('galleyFood')===window.galleyOrder.order[0]);
          return {slots: slots.length, readable: cards.every(c=>c.width===162 && c.height===162 && c.fillAlpha===1 && c.input.enabled), x:selected.x, y:selected.y};
        })()`) as { slots: number; readable: boolean; x: number; y: number };
        expect(layout.slots).toBe(4);
        expect(layout.readable).toBe(true);
        // Tap the margin outside the food image, then verify the item lands in slot 1.
        await click(layout.x + 76, layout.y);
        await until(`(() => {const sc=sm.getScene('Galley'), id=window.galleyOrder.order[0];
          const card=sc.children.list.find(c=>c.getData?.('galleyFood')===id);
          const slot=sc.children.list.find(c=>c.getData?.('galleySlot')===0);
          return !card.input.enabled && sc.children.list.some(o=>o.texture?.key==='snake-'+id && Math.abs(o.x-slot.x)<2 && Math.abs(o.y-slot.y)<2);
        })()`);
      }
      if (key === 'Shipyard') {
        await until("window.__game.registry.get('sheet-ready-deck-atlas')");
        expect(await check(`(() => {
          const s = sm.getScene('Shipyard'), r = s.drawCell(-100,-100,60,null);
          s.paintTile(r,'red'); const img = r.getData('skin');
          const visible = img.visible && img.texture.key === 'deck-block';
          s.paintTile(r,null); const ok = visible && !img.visible;
          r.destroy(); return ok && !img.scene;
        })()`)).toBe(true);
      }
      if (key === 'Anchor') {
        expect(await check("sm.getScene('Anchor').ship.texture.key === 'deck-yacht'")).toBe(true);
      }
      if (key === 'Cabins') {
        await until("sm.getScene('Cabins').cabinPos.length > 0");
        expect(await check("sm.getScene('Cabins').children.list.some(o=>o.texture?.key==='deck-floor')")).toBe(true);
      }
      if (key === 'Parcel') {
        expect(await check("window.__game.registry.get('sheet-ready-parcel-atlas') && ['boat','car','bus','train','camel','sled','helicopter','plane'].every(v=>tx.get('parcel-'+v).getSourceImage() instanceof HTMLCanvasElement)")).toBe(true);
        expect(await check(`(() => { const s = sm.getScene('Parcel'); const img = s.terrainSign('sea'); const ok = img.texture.key === 'parcel-waves'; img.destroy(); return ok })()`)).toBe(true);
      }
      if (key === 'Machine') {
        await until("window.__game.registry.get('sheet-ready-mechanism-atlas')");
        expect(await check(`(() => {
          const s = sm.getScene('Machine');
          const a = s.drawPiece('<', 100), b = s.drawPiece('>', 100), f = s.drawPiece('a',100);
          const ok = a.texture.key === 'machine-ramp' && a.flipX && !b.flipX && f.texture.key === 'machine-flipper' && f.flipX;
          a.destroy(); b.destroy(); f.destroy(); return ok;
        })()`)).toBe(true);
      }
      if (key === 'Jam') {
        await until("sm.getScene('Jam').sprites.length > 1");
        expect(await check("sm.getScene('Jam').sprites.every(s => s.list[0].texture?.key.startsWith('jam-'))")).toBe(true);
      }
      if (key === 'Snake') {
        await until("!!sm.getScene('Snake').richHead && sm.getScene('Snake').richSegments.length >= 2");
        expect(await check("sm.getScene('Snake').richHead.texture.key.startsWith('snake-painted-head-')")).toBe(true);
      }
      if (key === 'Torpedo') {
        expect(await check("window.__game.registry.get('painted-torpedo-fleet') && tx.getTextureKeys().filter(k => k.startsWith('tp-boat-')).length === 11")).toBe(true);
        expect(await check("tx.get('tp-sub').getSourceImage() instanceof HTMLCanvasElement")).toBe(true);
      }
      if (key === 'Shop') {
        await until("sm.getScene('Shop').mode === 'shelf' && sm.getScene('Shop').shelfLayer.length > 0");
        await check("sm.getScene('Shop').tabs[1].emit('pointerup'); true");
        expect(await check("sm.getScene('Shop').shelf")).toBe('cabin');
      }
      if (key === 'Cabin') expect(await check("tx.exists('illustration-captain-cabin') && sm.getScene('Cabin').spots.length > 10")).toBe(true);
      if (key === 'Crew') {
        expect(await check(`['seed','tea','cargo','storm'].every(s => [0,1,2].every(i => {
          const card = sm.getScene('Crew').frame(s, i, -500, -500);
          const found = card.list.some(o => o.texture?.key === 'illustration-story-cards' && o.frame.name === s + '-' + i);
          card.destroy();
          return found;
        }))`)).toBe(true);
      }
      if (key === 'Feelings') expect(await check("tx.exists('fe-general-proud') && tx.exists('fe-strelka-calm')")).toBe(true);
      if (key === 'MapPuzzle') expect(await check("tx.exists('illustration-parchment')")).toBe(true);
      if (key === 'Race' || key === 'Range') expect(await check(`window.__game.registry.get('sheet-ready-${key === 'Race' ? 'road' : 'toy'}-atlas')`)).toBe(true);
      expect(errors).toEqual([]);
      prev = key;
    }

    // Course has five board sizes and a separate debug mode. Check text geometry
    // using the actual rendered fonts, including the longest English word.
    for (const level of [1, 2, 3, 4, 5]) {
      await check(`sm.getScene('${level === 1 ? 'Menu' : 'Course'}').scene.${level === 1 ? "start('Course'," : 'restart('}{task:{level:${level}}}); true`);
      await until(`sm.isActive('Course') && sm.getScene('Course').task.level===${level} && sm.getScene('Course').children.list.filter(o=>o.getData?.('courseCommand')).length===3`);
      const layout = await check(`(() => {
        const sc=sm.getScene('Course'), controls=sc.children.list.filter(o=>o.getData?.('courseCommand'));
        const clear=sc.children.list.find(o=>o.getData?.('courseAction')==='clear');
        const go=sc.children.list.find(o=>o.getData?.('courseAction')==='go');
        const fits=controls.every(c=>{
          const arrow=c.list[1], word=c.list[3];
          return arrow.y-arrow.height/2>=-c.height/2+7 &&
            arrow.y+arrow.height/2+3<=word.y-word.height/2 &&
            word.y+word.height/2<=c.height/2-7 &&
            word.width<=c.width-14;
        });
        const help=sc.children.list.find(o=>o.text?.startsWith('Нажми на стрелку в курсе'));
        const count=sc.strip.list.find(o=>o.text?.startsWith('Стрелок:'));
        return {fits, gap: go.x-go.width/2-(clear.x+clear.width/2),
          helpFits: !help || help.y+help.height+5<=sc.strip.y+count.y,
          x:controls[0].x,y:controls[0].y,clearX:clear.x,clearY:clear.y};
      })()`) as {fits:boolean;gap:number;helpFits:boolean;x:number;y:number;clearX:number;clearY:number};
      expect(layout.fits).toBe(true);
      expect(layout.gap).toBeGreaterThanOrEqual(20);
      expect(layout.helpFits).toBe(true);
      await click(layout.x, layout.y+24);
      await until("sm.getScene('Course').program.length===1");
      if (level >= 4) {
        const tile = await check("({x:sm.getScene('Course').strip.x+42,y:sm.getScene('Course').strip.y+42})") as {x:number;y:number};
        await click(tile.x,tile.y);
        await until("sm.getScene('Course').program[0].times===2");
        expect(await check(`(() => {
          const [,arrow,badge]=sm.getScene('Course').strip.list;
          return badge.y+badge.height<=arrow.y-arrow.height/2 && arrow.y+arrow.height/2<=84;
        })()`)).toBe(true);
      }
      await click(layout.clearX, layout.clearY);
      await until("sm.getScene('Course').program.length===0");
    }
    await check("sm.getScene('Course').scene.restart({task:{level:5,variant:'debug'}}); true");
    await until("sm.isActive('Course') && sm.getScene('Course').debug && sm.getScene('Course').program.length>0");
    expect(await check("sm.getScene('Course').children.list.filter(o=>o.getData?.('courseCommand')).length===0")).toBe(true);
    expect(errors).toEqual([]);
  } finally {
    ws?.close();
    if (chrome.pid && chrome.exitCode === null) {
      const done = once(chrome, 'exit');
      chrome.kill();
      await done;
    }
    await server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}, 150000);
