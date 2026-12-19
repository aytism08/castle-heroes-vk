(async function main() {
  document.getElementById('app').inert = true;
  await YG.init();
  let lang = YG.getLang();
  document.documentElement.lang = lang;
  const t = (ru, en) => lang === 'ru' ? ru : en;
  const label = key=>t(...Campaign.labels[key]);
  const $ = id => document.getElementById(id);
  const canvas = $('field');
  const ctx = canvas.getContext('2d');
  const data = await YG.load({
    bestWave:0, gold:0, maxUnlockedLevel:1, unlockedSlots:2,
    hiredHeroes:['knight','peasant'], activeSquad:['knight','peasant'],
    isGreatest:false, seenDialogs:[], equipment:{},
    pendingReward:null, pendingFinale:false, pendingCasualties:[], crystals:0,
    castleUpgrades:{ treasury:0, barracks:0, armory:0, tactics:0, tavernLinks:0 },
    endlessBestWave:0, pendingRunReward:null, playerName:''
  });
  data.maxUnlockedLevel = Math.min(20,Math.max(1,Math.floor(data.maxUnlockedLevel)||1));
  data.unlockedSlots = Math.min(4,Math.max(2,Math.floor(data.unlockedSlots)||2));
  data.isGreatest = data.isGreatest===true;
  data.hiredHeroes = [...new Set((Array.isArray(data.hiredHeroes)?data.hiredHeroes:[]))]
    .filter(key=>key==='knight' || key==='peasant' || Object.hasOwn(Campaign.hires,key));
  data.activeSquad = [...new Set(Array.isArray(data.activeSquad)?data.activeSquad:[])]
    .filter(key=>data.hiredHeroes.includes(key)).slice(0,data.unlockedSlots);
  const nonnegative = value=>{
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0,Math.floor(number)) : 0;
  };
  data.gold = nonnegative(data.gold);
  data.crystals = nonnegative(data.crystals);
  data.endlessBestWave = nonnegative(data.endlessBestWave);
  data.castleUpgrades = Object.fromEntries(Object.keys(Campaign.castle)
    .map(key=>[key,Math.min(5,nonnegative(data.castleUpgrades?.[key]))]));
  data.playerName = typeof data.playerName==='string' ? data.playerName.trim().slice(0,36) : '';
  if (!Array.isArray(data.seenDialogs)) data.seenDialogs = [];
  const gear = Campaign.economy.upgrades;
  const campaignRankLimit = Campaign.economy.campaignUpgradeLimit;
  data.equipment = Object.fromEntries(Object.entries(gear).map(([key,spec])=>{
    const saved = data.equipment?.[key];
    const points = nonnegative(saved?.points ?? data.upgrades?.[key]);
    const rank = nonnegative(saved?.rank ?? Math.ceil(points/spec.legacy));
    return [key,{rank,points}];
  }));
  delete data.upgrades;
  delete data.perks;
  const upgradeLimit = ()=>data.isGreatest ? Infinity : campaignRankLimit;
  const gearBonus = key=>{
    const { rank,points } = data.equipment[key];
    return rank>upgradeLimit() ? Math.min(points,campaignRankLimit*gear[key].gain) : points;
  };
  const greatest = ()=>label('greatest');
  let selectedLevel = data.maxUnlockedLevel;
  function save() {
    const snapshot = JSON.parse(JSON.stringify(data));
    YG.save(snapshot).catch(console.warn);
  }

  function removeFallen(keys) {
    data.hiredHeroes = data.hiredHeroes.filter(key=>!keys.includes(key));
    data.activeSquad = data.activeSquad.filter(key=>!keys.includes(key));
    data.pendingCasualties = [];
    if (keys.length) offers = null;
  }

  const skillTypes = () => [
    [t('Удар копьём (2 кл.)','Spear Thrust (2 tiles)'), t('Двойной урон всем врагам в двух клетках справа.','Deals double damage to all enemies in the next two tiles to the right.')],
    [t('Удар по области','Area Slash'), t('Наносит ×1,6 урона всем врагам в радиусе 2 клеток.','Deals 1.6× damage to all enemies within 2 tiles.')],
    [t('Замедление врага','Slow Enemy'), t('На 2 хода все враги теряют 2 скорости, 40% урона и возможность контратаковать.','For 2 turns, all enemies lose 2 speed, deal 40% less damage and cannot counter.')],
    [t('Лечение и щит','Heal & Shield'), t('Восстанавливает до 16 HP и даёт 10 щита каждому живому союзнику.','Restores up to 16 HP and grants 10 shield to each living ally.')]
  ];
  const cells = Array.from({ length:35 }, (_,i) => ({ x:i%7, y:Math.floor(i/7) }));
  const distance = (a,b) => Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
  const living = u => u.hp > 0;
  const speed = u => Math.max(1,u.speed - (u.slow ? 2 : 0));
  function damage(u) {
    const rage = u.key==='berserker' ? 1+.45*(1-u.hp/u.max) : 1;
    const aura = u.enemy && u.key!=='lord' && enemies.some(e=>e.key==='lord' && living(e)) ? 1.25 : 1;
    return Math.round(u.attack*rage*aura*(u.slow ? .6 : 1));
  }
  const random = ()=>headlessBattle ? headlessBattle.random() : Math.random();
  const pick = list => list[Math.floor(random()*list.length)];
  let party, enemies, units, wave, queue, actor, moved, aiming, revived, mode, offers;
  let skills = skillTypes();
  let biome, round, run = null;
  let clock = 0, due = 0, next = null, effects = [], motion, shake = 0;
  const soundPreference = 'asket_muted';
  let ad = false, isMuted = false;
  try { isMuted = localStorage.getItem(soundPreference)==='1'; } catch {}
  const narrowViewport = matchMedia('(max-width:760px), (pointer:coarse)');
  const needsRotation = ()=>window.innerHeight>window.innerWidth && narrowViewport.matches;
  let windowFocused = document.hasFocus();
  const foreground = ()=>windowFocused && !document.hidden && !needsRotation();
  const battleActive = ()=>mode==='battle' && foreground() && !ad;
  const playerReady = ()=>battleActive() && !isAutoBattle && actor && !actor.enemy && living(actor) && !next;
  let isAutoBattle = false, autoUnlocked = false;
  let healAvailable = false;
  let headlessBattle = null;
  // Traditional Welsh air Llwyn Onn (The Ash Grove), Edward Jones,
  // The Bardic Museum (1802). Four four-bar phrases in D major.
  // Each row holds a chord and a melody in MIDI pitches. Zero extends a note.
  const D = [38,45,50,54,57];
  const G = [43,50,55,59,62];
  const A = [45,52,57,61,64];
  const Bm = [47,54,59,62,66];
  const Em = [40,47,52,55,59];
  const E = [40,47,52,56,59];
  const ashGrove = [
    [D, 62,0,66,0,69,67], [D, 66,0,62,0,62,0],
    [Em,64,0,67,66,64,62], [A,61,0,57,0,57,0],

    [D, 62,0,66,64,62,61], [G,59,0,55,0,59,0],
    [A, 57,0,62,0,61,0], [D,62,0,0,0,64,67],

    [D, 69,0,66,67,69,71], [D,69,0,67,0,66,0],
    [A, 67,0,64,66,67,69], [A,67,0,66,0,64,0],

    [D, 66,0,62,64,66,67], [Bm,66,0,64,0,62,0],
    [E, 61,0,69,0,68,0], [A,69,0,0,0,57,0]
  ];

  // When Johnny Comes Marching Home, Kerr's Merry Melodies, vol. 1,
  // p. 28 (c. 1880s), second strain. Recast in 4/4, A minor.
  // One bass root followed by eight eighth-note slots per bar.
  const march = [
    [45,52,57,57,0,57,0,59,0], [45,60,0,59,0,60,0,57,0],
    [43,55,0,0,0,0,0,52,0],   [43,55,0,0,0,0,0,57,0],

    [45,52,57,57,0,57,0,59,0], [48,60,0,59,0,60,0,62,0],
    [40,64,0,0,0,0,0,0,0],    [45,64,0,0,0,0,0,60,0],

    [45,64,0,64,0,64,0,62,60], [43,62,0,62,0,62,0,59,0],
    [41,60,0,60,0,60,0,59,57], [40,59,0,59,0,59,0,60,62],

    [45,64,0,0,0,62,0,0,0],   [41,60,0,0,0,59,0,0,0],
    [40,52,57,57,0,57,0,56,0], [45,57,0,0,0,69,0,0,0]
  ];
  let music, masterGain, musicGain, lowpass, source, currentScore;
  const loops = new Map();
  let offset = 0, startedAt = 0;

  function renderLoop(score) {
    const battleTheme = score==='battle';
    const bars = battleTheme ? march : ashGrove;
    const rate = 12000;
    const beat = Math.round(rate*60/(battleTheme ? 96 : 84));
    const barLength = beat*(battleTheme ? 4 : 3);
    const buffer = music.createBuffer(1,bars.length*barLength,rate);
    const samples = buffer.getChannelData(0);

    // Let plucked strings ring across bar lines, including the loop boundary.
    function note(voice,pitch,start,seconds,level) {
      const frequency = 440*2**((pitch-69)/12);
      const length = Math.round(seconds*rate);
      const onset = Math.round(start);
      const attack = {flute:.058, harp:.014, bow:.048, horn:.085, drum:.009}[voice];
      const release = Math.min(.11,seconds*.32);
      for (let j=0;j<length;j++) {
        const time = j/rate;
        const phase = 2*Math.PI*frequency*time;
        const fade = Math.min(1,time/attack,(length-j)/(rate*release));
        let tone;
        if (voice==='harp') {
          const pluck = Math.sin(phase)+.36*Math.sin(2*phase)+.15*Math.sin(3*phase);
          tone = pluck*Math.exp(-2.8*time);
        } else if (voice==='flute') {
          const breath = .13*Math.sin(2*Math.PI*5*time)*Math.min(1,time*4);
          tone = Math.sin(phase+breath)+.13*Math.sin(2*phase);
        } else if (voice==='bow') {
          // First five saw harmonics blended with a slightly detuned triangle.
          const saw = Math.sin(phase)+Math.sin(2*phase)/2+Math.sin(3*phase)/3
            +Math.sin(4*phase)/4+Math.sin(5*phase)/5;
          const triangle = 2/Math.PI*Math.asin(Math.sin(phase*1.002));
          tone = .58*saw+.42*triangle;
        } else if (voice==='horn') {
          const swell = Math.min(1,time/.24);
          tone = Math.sin(phase)+swell*(.5*Math.sin(2*phase)+.24*Math.sin(3*phase));
        } else {
          const drumPhase = phase+6*(1-Math.exp(-25*time));
          tone = (Math.sin(drumPhase)+.2*Math.sin(1.52*phase))*Math.exp(-6*time);
        }
        samples[(onset+j)%samples.length] += level*fade*tone;
      }
    }

    const harpPatterns = [
      [0,1,2,3,4,2], [0,2,4,3,2,1],
      [0,1,3,4,3,2], [0,2,3,1,4,3]
    ];
    bars.forEach(([chord,...melody],index)=>{
      const start = index*barLength;
      const step = barLength/melody.length;
      const lead = battleTheme ? 'bow' : 'flute';
      const level = battleTheme ? .27 : .23;
      for (let i=0;i<melody.length;i++) {
        if (!melody[i]) continue;
        let end = i+1;
        while (melody[end]===0) end++;
        const duration = (end-i)*step/rate;
        note(lead,melody[i],start+i*step,duration*(battleTheme ? .96 : 1.04),level);
      }
      if (!battleTheme) {
        const pattern = harpPatterns[Math.floor(index/4)];
        pattern.forEach((voice,i)=>{
          note('harp',chord[voice],start+i*step,1.7,i===0 ? .29 : .21);
        });
        return;
      }

      const root = chord;
      const seconds = beat/rate;
      const phraseEnd = index%4===3;
      note('bow',root,start,seconds*1.8,.17);
      note('bow',root+7,start+2*beat,seconds*1.55,.13);
      if (index%4===0 || index===15) {
        note('horn',root+12,start,seconds*1.65,.12);
        note('horn',root+19,start,seconds*1.45,.085);
      }
      for (let pulse=0;pulse<4;pulse++) {
        const at = start+pulse*beat;
        if (phraseEnd && pulse===3) {
          for (let hit=0;hit<3;hit++) {
            note('drum',40,at+hit*beat/3,seconds/3,.1+hit*.035);
          }
        } else {
          note('drum',pulse%2===0 ? 33 : 40,at,.53,[.24,.095,.18,.095][pulse]);
        }
      }
    });
    return buffer;
  }
  function audioEnabled() {
    return !isMuted && !ad && !headlessBattle && foreground() && mode!=='pause' && mode!=='healing' && mode!=='auto-confirm';
  }
  function syncAudio() {
    if (!music) return;
    const score = mode==='battle' ? 'battle' : 'menu';
    const audible = audioEnabled();
    const scoreChanged = score!==currentScore;
    masterGain.gain.value = audible ? 1 : 0;
    if (!audible || scoreChanged) {
      for (const effect of activeEffects) {
        effect.disconnect();
        effect.stop();
      }
      activeEffects.clear();
      if (source) {
        offset = (offset+music.currentTime-startedAt)%source.buffer.duration;
        source.disconnect();
        source.stop();
        source = null;
      }
    }
    if (!audible || source) return;
    if (scoreChanged) offset = 0;
    currentScore = score;
    if (!loops.has(score)) loops.set(score,renderLoop(score));
    source = music.createBufferSource();
    source.buffer = loops.get(score);
    source.loop = true;
    source.connect(musicGain);
    startedAt = music.currentTime;
    lowpass.frequency.value = score==='battle' ? 500 : 540;
    musicGain.gain.cancelScheduledValues(startedAt);
    musicGain.gain.setValueAtTime(0,startedAt);
    musicGain.gain.linearRampToValueAtTime(.035,startedAt+.18);
    source.start(startedAt,offset);
  }
  document.addEventListener('click',event=>{
    if (!event.isTrusted || !audioEnabled()) return;
    if (!music) {
      music = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = music.createGain();
      masterGain.connect(music.destination);
      musicGain = music.createGain();
      lowpass = music.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.Q.value = -.5;
      musicGain.connect(lowpass);
      lowpass.connect(masterGain);
    }
    if (music.state!=='running') music.resume().catch(console.warn);
    syncAudio();
  });
  const soundButton = $('sound');
  function updateSoundLabel() {
    soundButton.textContent = t('Звук','Sound')+(isMuted?' ×':' ✓');
    soundButton.setAttribute('aria-pressed',!isMuted);
  }
  soundButton.onclick = ()=>{
    if (ad) return;
    isMuted = !isMuted;
    try { localStorage.setItem(soundPreference,isMuted?'1':'0'); } catch {}
    updateSoundLabel();
    syncAudio();
  };
  window.addEventListener('storage',event=>{
    if (event.key!==soundPreference) return;
    isMuted = event.newValue==='1';
    updateSoundLabel();
    syncAudio();
  });

  // Effects bypass the music low-pass so the short transients stay distinct.
  const activeEffects = new Set();
  let noiseBuffer;
  function effectLayer(type,from,to,duration,level,attack=.003,resonance=1) {
    if (!music || !audioEnabled()) return;
    const now = music.currentTime;
    const end = now+duration;
    const envelope = music.createGain();
    envelope.gain.setValueAtTime(0,now);
    envelope.gain.linearRampToValueAtTime(level,now+attack);
    envelope.gain.exponentialRampToValueAtTime(.00001,end);
    envelope.connect(masterGain);

    let node, frequency, filter;
    if (type==='noise') {
      if (!noiseBuffer) {
        // Keep sound generation independent of the combat random rolls.
        const noise = crypto.getRandomValues(new Int16Array(24000));
        noiseBuffer = music.createBuffer(1,noise.length,24000);
        const samples = noiseBuffer.getChannelData(0);
        for (let i=0;i<noise.length;i++) samples[i] = noise[i]/32768;
      }
      node = music.createBufferSource();
      node.buffer = noiseBuffer;
      filter = music.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = resonance;
      node.connect(filter);
      filter.connect(envelope);
      frequency = filter.frequency;
    } else {
      node = music.createOscillator();
      node.type = type;
      node.connect(envelope);
      frequency = node.frequency;
    }
    frequency.setValueAtTime(from,now);
    const sweep = type==='triangle' || from<150 ? duration*.3 : duration;
    frequency.exponentialRampToValueAtTime(to,now+sweep);
    activeEffects.add(node);
    node.onended = ()=>{
      activeEffects.delete(node);
      node.disconnect();
      filter?.disconnect();
      envelope.disconnect();
    };
    node.start(now);
    node.stop(end);
  }
  function windup(u) {
    if (u.id===0 || u.id===4) {
      effectLayer('noise',950,5400,.15,.15,.078,3);
    }
  }
  function magicResonance(healing) {
    // Detuned, inharmonic overtones bloom together and decay at different rates.
    const base = healing ? 490 : 335;
    effectLayer('sine',base*.91,base,1.12,.035,.085);
    effectLayer('sine',base*.92,base*1.015,.95,.022,.105);
    effectLayer('sine',base*2.18,base*2.03,.78,.012,.12);
    effectLayer('noise',850,2300,.68,.035,.1,2);
  }
  function impact(u,skill=false,critical=false) {
    if (u.id===8 || critical) {
      effectLayer('sine',125,38,.55,.125,.01);
      effectLayer('triangle',186,59,.31,.054);
      effectLayer('noise',630,100,.38,.16);
    }
    if (u.id===0 || u.id===4) {
      effectLayer('noise',4000,1250,.065,.18);
      effectLayer('triangle',940,180,.078,.075);
    } else if (u.id===2 || u.id===6 || u.id===7 || (skill && u.id===3)) {
      magicResonance(u.id===3);
    } else if (u.id!==8) {
      effectLayer('triangle',235,57,.24,.095);
      effectLayer('noise',3200,540,.19,.165,.006,1.6);
      effectLayer('sine',1470,1360,.26,.026);
      effectLayer('sine',2210,2080,.16,.014);
    }
  }
  function unit(key,scale=1,ally=false) {
    const [name,hp,attack,speed,range,color,id] = Campaign.units[key];
    const bonus = key=>ally ? gearBonus(key) : 0;
    const title = ally && data.isGreatest ? 1.1 : 1;
    const barracks = ally ? data.castleUpgrades.barracks*.05 : 0;
    const armory = ally ? data.castleUpgrades.armory*.05 : 0;
    const initiative = ally ? data.castleUpgrades.tactics : 0;
    const max = Math.round((hp*scale+bonus('hp'))*title*(1+barracks));
    return { key,id,name:t(...name),max,hp:max,attack:Math.round((attack*scale+bonus('attack'))*title*(1+armory)),
      speed:speed+bonus('speed')+initiative,range,color,enemy:!ally,shield:0,slow:0,cooldown:0,
      poison:0,turns:0,armor:(({ lavaImp:2, deathKnight:3, berserker:1 })[key] ?? 0)+bonus('armor') };
  }
  const hero = key=>unit(key,1,true);
  function start() {
    if (!data.activeSquad.length || selectedLevel>data.maxUnlockedLevel) return;
    prepareCampaignBattle(selectedLevel);
    battle();
  }
  function prepareCampaignBattle(level) {
    run = null;
    isAutoBattle = autoUnlocked = false;
    wave = level;
    biome = Campaign.biomes[Math.floor((wave-1)/5)][0];
    revived = false;
    party = data.activeSquad.map(hero);
    const [,spawn,stats] = Campaign.levels[wave-1];
    const recovery = level===1 && recoverySquad();
    enemies = (recovery ? ['goblin'] : spawn.split(' ')).map((key,index)=>{
      const [hp,attack] = recovery ? [19,4] : stats[index];
      const enemy = unit(key);
      enemy.max = enemy.hp = hp;
      enemy.attack = attack;
      enemy.boss = wave%5===0 && index===0;
      return enemy;
    });
  }
  function prepareBattle(retry=false) {
    healAvailable = retry;
    units = [...party,...enemies];
    const rows = [2,1,3,0,4];
    const reserved = retry ? enemies.filter(living).map(({x,y})=>({x,y})) : [];
    units.forEach((u,i) => {
      const index = u.enemy ? i-party.length : i;
      if (!retry || !u.enemy) {
        u.y = rows[index%rows.length];
        u.x = u.enemy ? (index>=rows.length ? 5 : u.range===1 ? (index===0 ? 4 : 5) : 6) : [1,0,1,0][index];
        if (retry && reserved.some(c=>!distance(u,c))) {
          const free = cells.find(c=>c.x<3 && !reserved.some(other=>!distance(c,other))) ||
            cells.find(c=>!reserved.some(other=>!distance(c,other)));
          if (free) Object.assign(u,free);
        }
        if (retry) reserved.push({x:u.x,y:u.y});
      }
      Object.assign(u,{ shield:0, slow:0, cooldown:0, poison:0, turns:0 });
    });
    queue = [];
    actor = null;
    round = 0;
    effects = [];
    motion = next = null;
  }
  function battle(retry=false) {
    isAutoBattle = autoUnlocked = false;
    prepareBattle(retry);
    const begin = ()=>{
      resume();
      turn();
    };
    if (!retry && run?.modifier) {
      const box = panel('dialog',label('bossBanner'));
      const portraitCanvas = portrait(enemies[0]);
      portraitCanvas.className = 'dialog-portrait';
      box.append(portraitCanvas);
      element('h3',box,enemies[0].name);
      element('strong',box,t(...run.modifier.name)).className = 'boss-modifier';
      button(box,label('toBattle'),begin,true);
      resize();
    } else if (!retry && !run && Campaign.dialogs[wave] && !data.seenDialogs.includes(wave)) {
      dialogue(wave,()=>{
        data.seenDialogs.push(wave);
        save();
        begin();
      });
      resize();
    } else begin();
  }
  function resume() {
    mode = 'battle';
    $('app').dataset.mode = mode;
    $('autobattle').before(soundButton);
    updateAutoButton();
    syncAudio();
    document.querySelector('header').inert = false;
    document.querySelector('footer').inert = false;
    $('menu').replaceChildren();
    if (battleActive()) YG.gameplayStart();
    scheduleAutoTurn();
    resize();
  }
  function later(ms,action) {
    due = clock+ms;
    next = action;
  }
  function performBattleAction() {
    const action = next;
    next = null;
    action();
  }
  function turn() {
    const won = !enemies.some(living);
    if (won || !party.some(living)) {
      if (headlessBattle) {
        headlessBattle.result = won;
        return;
      }
      if (won) return run ? waveVictory() : victory();
      return defeat();
    }
    queue = queue.filter(living);
    if (!queue.length) {
      round++;
      queue = units.filter(living).sort((a,b)=>speed(b)-speed(a));
      for (const u of queue) u.countered = false;
    }
    actor = queue.shift();
    actor.turns++;
    if (actor.poison>0) {
      actor.poison--;
      takeHit(actor,Math.max(4,Math.round(actor.max*.09)),false,true);
      if (!living(actor)) {
        later(500,turn);
        hud();
        return;
      }
    }
    actor.cooldown = Math.max(0,actor.cooldown-1);
    moved = aiming = false;
    if (actor.enemy) later(520,bot);
    else scheduleAutoTurn();
    hud();
  }
  function finish() {
    actor.slow = Math.max(0,actor.slow-1);
    later(650,turn);
    hud();
  }
  const occupied = cell => units.find(u=>living(u) && !distance(u,cell));
  function reachable(limit=Math.ceil(speed(actor)/2)) {
    const paths = new Map([[actor,[]]]);
    for (const [from,path] of paths) {
      if (path.length >= limit) continue;
      for (const c of cells) {
        if (distance(from,c)===1 && !paths.has(c) && !occupied(c)) paths.set(c,[...path,c]);
      }
    }
    paths.delete(actor);
    return paths;
  }
  function move(path) {
    moved = true;
    motion = { actor, start:clock, path:[{x:actor.x,y:actor.y},...path], duration:110*path.length };
    Object.assign(actor,path.at(-1));
    effectLayer('noise',520,130,.15,.12);
    later(motion.duration+60,()=>{
      if (actor.enemy) bot();
      else if (isAutoBattle) autoTurn();
      else hud();
    });
    hud();
  }
  function targets() {
    return (actor.enemy ? party : enemies).filter(u=>living(u) && distance(actor,u)<=actor.range);
  }
  function adjacentHex(a,b) {
    const dy = Math.abs(a.y-b.y);
    if (!dy) return Math.abs(a.x-b.x)===1;
    return dy===1 && (b.x===a.x || b.x===a.x+(a.y%2 ? 1 : -1));
  }
  function summonCell() {
    if (enemies.filter(living).length>=5) return;
    return cells.find(c=>adjacentHex(actor,c) && !occupied(c));
  }
  function special() {
    if (actor.cooldown) return [];
    const ability = Campaign.abilities[actor.key];
    if (ability?.summon) return summonCell() ? [actor] : [];
    if (ability?.area) return party.filter(u=>living(u) && adjacentHex(actor,u));
    if (ability) return targets();
    switch(actor.key) {
      case 'peasant': return enemies.filter(u=>living(u) && u.y===actor.y && u.x>actor.x && u.x<=actor.x+2);
      case 'knight': return enemies.filter(u=>living(u) && distance(actor,u)<=2);
      case 'mage': return enemies.filter(living);
      case 'paladin': return party.filter(living);
      default: return [];
    }
  }
  function bot() {
    const options = special().sort((a,b)=>a.hp-b.hp);
    if (options.length) return strike(options[0],true);
    const victims = targets().sort((a,b)=>a.hp-b.hp);
    if (victims.length) return strike(victims[0]);
    if (!moved && approach(party)) return;
    finish();
  }
  function approach(opponents) {
    const foes = opponents.filter(living);
    const path = [...reachable(Infinity)].find(([cell])=>foes.some(u=>distance(cell,u)<=actor.range));
    if (!path) return false;
    move(path[1].slice(0,Math.ceil(speed(actor)/2)));
    return true;
  }
  function scheduleAutoTurn() {
    if (isAutoBattle && actor && !actor.enemy && living(actor) && !next) later(330,autoTurn);
  }
  function autoTurn() {
    if (!isAutoBattle) return;
    const skillTargets = special();
    const healing = actor.key==='paladin';
    const usefulHeal = healing && skillTargets.some(u=>u.hp<u.max);
    const usefulAttack = Campaign.abilities[actor.key] || actor.key==='peasant' || actor.key==='knight' ||
      (actor.key==='mage' && skillTargets.filter(u=>!u.slow).length>=2);
    if (skillTargets.length && (usefulHeal || usefulAttack)) return strike(skillTargets.sort((a,b)=>a.hp+a.shield-b.hp-b.shield)[0],true);

    const victims = targets();
    if (victims.length) {
      if (actor.range===1) victims.sort((a,b)=>a.hp+a.shield-b.hp-b.shield);
      else {
        const priority = u=>(u.hp+u.shield+u.armor<=damage(actor)?100:0)+
          (u.key==='necromancer'?45:0)+(u.boss?20:0)+(u.range>1?12:0)+u.attack/2;
        victims.sort((a,b)=>priority(b)-priority(a) || a.hp-b.hp);
      }
      return strike(victims[0]);
    }
    if (!moved && approach(enemies)) return;
    finish();
  }
  const autoButton = $('autobattle');
  function updateAutoButton() {
    autoButton.textContent = label(isAutoBattle?'autoActive':'autoBattle');
    autoButton.setAttribute('aria-pressed',isAutoBattle);
  }
  function setAutobattle(enabled) {
    isAutoBattle = enabled;
    aiming = false;
    if (!enabled && next===autoTurn) next = null;
    scheduleAutoTurn();
    updateAutoButton();
    hud();
  }
  autoButton.onclick = ()=>{
    if (!battleActive()) return;
    if (autoUnlocked) return setAutobattle(!isAutoBattle);
    const box = panel('auto-confirm',label('autoBattle'));
    box.setAttribute('role','dialog');
    box.setAttribute('aria-modal','true');
    box.setAttribute('aria-label',label('autoBattle'));
    element('p',box,label('autoConfirm'));
    const status = element('small',box);
    status.setAttribute('role','status');
    button(box,label('autoEnable'),()=>advertise(()=>{
      autoUnlocked = true;
      resume();
      setAutobattle(true);
    },true,()=>{
      status.textContent = label('adNotCompleted');
    }),true);
    button(box,label('cancel'),resume).focus();
  };
  function float(u,text,color,speech=false) {
    if (headlessBattle) return;
    effects.push({ x:u.x,y:u.y,text,color,speech,start:clock });
  }
  function takeHit(u,hit,crit=false,ignoreArmor=false) {
    hit = Math.max(1,hit-(ignoreArmor?0:u.armor));

    const absorbed = Math.min(hit,u.shield);
    u.shield -= absorbed;
    u.hp = Math.max(0,u.hp-hit+absorbed);
    float(u,'−'+(hit-absorbed)+(crit?'!':''),crit?'#ffdd51':'#fff');
    if (!u.hp && !u.enemy && !headlessBattle) {
      data.pendingCasualties = party.filter(member=>!living(member)).map(member=>member.key);
      save();
    }
    if (!u.hp) float(u,pick([t('Сокрушён!','Vanquished!'),t('В прах!','To dust!'),t('Я пал…','I fall…')]),'#fff',true);
    else if (absorbed===hit) float(u,t('Броня крепка!','Armor holds!'),'#ffdf96',true);
    else if (crit) float(u,t('Критический удар!','Critical strike!'),'#ffd65b',true);
  }
  // Resolve adjacent defenders in order, without consuming their normal turns.
  function retaliate(defenders) {
    if (!living(actor) || !defenders.length) return finish();
    const defender = defenders.shift();
    if (!living(defender) || distance(actor,defender)!==1) return retaliate(defenders);
    defender.countered = true;
    later(350,()=>{
      motion = { actor:defender, start:clock, target:actor, duration:300 };
      windup(defender);
      float(defender,t('Контратака!','Counterattack!'),'#ffdb65',true);
      later(145,()=>{
        impact(defender);
        shake = 120;
        applyAttack(defender,actor,Math.round(damage(defender)*.6));
        retaliate(defenders);
      });
    });
  }
  function healUnit(u,amount) {
    const restored = Math.min(amount,u.max-u.hp);
    u.hp += restored;
    if (restored) float(u,'+'+restored,'#78ffb2');
  }
  function applyAttack(source,target,hit,crit=false,ability=null) {
    const before = target.hp;
    takeHit(target,hit,crit,ability?.pierce);
    if (ability?.drain) healUnit(source,Math.round((before-target.hp)*.5));
    if (!living(target)) return;
    if (ability?.poison) {
      target.poison = 2;
      float(target,label('poisoned'),'#c1f372',true);
    }
  }
  function strike(target,skill=false) {
    const ability = skill ? Campaign.abilities[actor.key] : null;
    const victims = skill && (!ability || ability.area) ? special() : [target];
    if (!victims.length) return;
    if (skill) actor.cooldown = (ability?.recharge ?? 2)+1;
    aiming = false;
    motion = { actor, start:clock, target:victims[0], duration:300 };
    windup(actor);
    if (ability) float(actor,t(...ability.name),'#ffdc67',true);
    if (skill && actor.key==='knight') float(actor,t('За замок!','For the castle!'),'#ffdc67',true);
    later(145,()=>{
      shake = 140;
      const defenders = [];
      let critical = false;
      for (const u of victims) {
        if (ability?.summon) {
          const cell = summonCell();
          if (cell) {
            const skeleton = Object.assign(unit('skeleton',.65),cell);
            enemies.push(skeleton);
            units.push(skeleton);
            float(skeleton,label('summoned'),'#bce098',true);
          }
        } else if (skill && actor.key==='paladin') {
          const heal = Math.min(16,u.max-u.hp);
          u.hp += heal;
          u.shield += 10;
          float(u,'+'+heal+'  ◆10','#78ffb2');
        } else if (skill && actor.key==='mage') {
          u.slow = 2;
          float(u,t('Оковы!','Shackled!'),'#efaaff');
        } else {
          const crit = random()<(ability?.crit ?? .17);
          critical ||= crit;
          const factor = ability?.factor ?? (skill && !ability ? (actor.key==='peasant' ? 2 : 1.6) : 1);
          const criticalFactor = actor.key==='crossbow' ? 2.15 : 1.5;
          const hit = Math.round(damage(actor)*factor*(crit ? criticalFactor : 1));
          applyAttack(actor,u,hit,crit,ability);
          if (!ability?.noCounter && distance(actor,u)===1 && living(u) && !u.countered && !u.slow && !u.stunned) {
            defenders.push(u);
          }
        }
      }
      impact(actor,skill,critical);
      retaliate(defenders);
    });
    hud();
  }
  function hud() {
    if (headlessBattle) return;
    $('wave').textContent = run ? label('wave')+' '+wave : label('level')+wave;
    $('boss-label').hidden = !enemies.some(u=>u.boss && living(u));
    $('boss-label').textContent = run?.modifier ? t(...run.modifier.name) : label('bossBanner');
    $('money-label').textContent = label('gold');
    $('money').textContent = data.gold;
    $('queue').replaceChildren(...[actor,...queue.filter(living)].map(u=>portrait(u)));
    portrait(actor,$('portrait'));
    $('name').textContent = actor.name;
    $('stats').textContent = '♥ '+actor.hp+'/'+actor.max+'   ⚔ '+damage(actor)+'   ➤ '+speed(actor)+'   ◎ '+actor.range+
      (actor.armor?'   ▣ '+actor.armor:'')+(actor.shield?'   ◆ '+actor.shield:'');
    const skill = actorSkill();
    $('skill').disabled = !playerReady() || !skill || !special().length;
    $('skill').hidden = actor.enemy || !skill;
    $('end').disabled = !playerReady();
    $('heal').hidden = !healAvailable;
    $('heal').disabled = !playerReady() || !party.some(u=>living(u) && u.hp<u.max);
    $('heal').textContent = t('Полное исцеление 100% (Реклама)','Full Heal 100% (Ad)');
    $('end').textContent = t('Конец хода','End turn');
    $('skill').textContent = skill ? (aiming?t('Отмена','Cancel'):'✦ '+skill[0]+(actor.cooldown?' ('+actor.cooldown+')':'')) : t('Ход врага','Enemy turn');
    const detail = $('ability-detail');
    detail.textContent = abilityText(actor);
    detail.hidden = !detail.textContent;
    updateHint();
  }
  function actorSkill(u=actor) {
    const ability = Campaign.abilities[u.key];
    if (ability) return [t(...ability.name),t(...ability.description)];
    return ['peasant','knight','mage','paladin'].includes(u.key) ? skills[u.id] : null;
  }
  function abilityText(u) {
    const profile = Campaign.enemyProfiles[u.key];
    if (profile) return profile.map(pair=>t(...pair)).join(' · ');
    const skill = actorSkill(u);
    return skill ? skill.join(' · ')+(u.key==='berserker' ? ' '+t(...Campaign.rage) : '') : '';
  }
  const skillButton = $('skill');
  let hoveringSkill = false;
  let holdingSkill = false;
  let holdTimer;
  function updateHint() {
    if (!actor || mode!=='battle') return;
    const skill = actorSkill();
    $('hint').textContent = isAutoBattle ? label('autoActive') : actor.enemy ? t('Противник действует…','Enemy acting…') :
      aiming ? skill[1] + (special().length ? t(' · Выберите цель',' · Pick a target') : t(' · Нет целей',' · No targets')) :
      skill && (hoveringSkill || holdingSkill) ? skill[1] :
      moved ? t('Атакуйте или завершите ход','Attack or end turn') :
      t('♦ Ход · Янтарная рамка — атака','♦ Move · Amber outline to attack');
  }
  skillButton.onpointerenter = event=>{
    if (event.pointerType==='mouse') {
      hoveringSkill = true;
      updateHint();
    }
  };
  skillButton.onpointerleave = event=>{
    if (event.pointerType==='mouse') {
      hoveringSkill = false;
      updateHint();
    }
  };
  let suppressTap = false;
  skillButton.onpointerdown = event=>{
    suppressTap = false;
    if (event.pointerType==='mouse') return;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(()=>{
      holdingSkill = true;
      suppressTap = true;
      updateHint();
    },350);
  };
  function releaseSkill() {
    clearTimeout(holdTimer);
    holdingSkill = false;
    updateHint();
  }
  skillButton.onpointerup = releaseSkill;
  skillButton.onpointercancel = releaseSkill;
  skillButton.onclick = event=>{
    if (!playerReady() || skillButton.disabled || (suppressTap && event.detail)) return;
    aiming = !aiming;
    effectLayer('triangle',530,310,.085,.045);
    hud();
  };
  $('end').onclick = ()=>{ if (playerReady()) finish(); };
  canvas.onclick = e=>{
    if (!playerReady()) return;
    const c = cellAt(e);
    if (!c) return;
    const target = occupied(c);
    if ((aiming ? special() : targets()).includes(target)) strike(target,aiming);
    else if (!aiming && !moved && !target) {
      const path = reachable().get(c);
      if (path) move(path);
    }
  };

  function element(tag,parent,text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  function button(parent,label,action,gold=false) {
    const el = element('button',parent,label);
    if (gold) el.className = 'gold';
    el.onclick = ()=>{ if (!ad) action(); };
    return el;
  }
  function panel(state,title) {
    if (mode==='battle') YG.gameplayStop();
    mode = state;
    $('app').dataset.mode = state;
    document.querySelector('header').inert = true;
    document.querySelector('footer').inert = true;
    $('menu').replaceChildren();
    $('menu').append(soundButton);
    syncAudio();
    const box = element('section',$('menu'));
    box.className = 'box';
    element('h2',box,title);
    if (state!=='dialog' && state!=='auto-confirm') balances(box);
    return box;
  }
  function balances(parent) {
    const line = element('div',parent);
    line.className = 'balances';
    currency(element('span',line,label('gold')+data.gold),'gold');
    currency(element('span',line,label('crystals')+' '+data.crystals),'crystal').className = 'crystal';
    return line;
  }
  function currency(el,key) {
    const icon = document.createElement('img');
    icon.src = 'assets/'+key+'.svg';
    icon.alt = '';
    icon.className = 'currency-icon';
    el.prepend(icon);
    return el;
  }
  const crystalAmount = amount=>label('awardedCrystals')+' +'+amount;
  $('pause').onclick = ()=>{
    const box = panel('pause',t('Пауза','Pause'));
    element('p',box,t('♥ Здоровье · ⚔ Урон · ➤ Скорость · ◎ Дальность · ▣ Броня · ◆ Щит','♥ Health · ⚔ Damage · ➤ Speed · ◎ Range · ▣ Armor · ◆ Shield'));
    element('p',box,t('Сначала двигайтесь, затем атакуйте. Навыки перезаряжаются два хода.','Move first, then attack. Skills recharge for two turns.'));
    element('p',box,t('В ближнем бою отряд контратакует раз за раунд с силой 60%. Замедление блокирует контратаку.','Adjacent units counter once per round for 60% damage. Slowed units cannot counter.'));
    button(box,t('Продолжить','Resume'),resume,true);
    if (run) button(box,label('finishRun'),finishRun);
    else {
      button(box,label('campaignMap'),showHub);
      button(box,label('mainMenu'),goHome);
    }
  };
  function advertise(action,rewarded=true,onCancel) {
    if (ad) return;
    ad = true;
    $('menu').inert = true;
    syncAudio();
    let earned = false, closed = false;
    function close() {
      if (closed) return;
      closed = true;
      ad = false;
      $('menu').inert = false;
      if (!rewarded || earned) action();
      else if (onCancel) onCancel();
      else $('menu').querySelector('h2').textContent = t('Награда не получена','No reward received');
      syncAudio();
    }
    try {
      const request = rewarded ? YG.showRewarded(()=>earned=true,close) : YG.showInterstitial(close);
      Promise.resolve(request).catch(close);
    } catch {
      close();
    }
  }
  $('heal').onclick = ()=>{
    if (!playerReady() || !healAvailable) return;
    panel('healing',t('Полное исцеление','Full Heal'));
    advertise(()=>{
      healAvailable = false;
      for (const u of party.filter(living)) {
        healUnit(u,u.max);
      }
      resume();
      magicResonance(true);
      hud();
    },true,()=>{
      resume();
      float(actor,t('Награда не получена','No reward received'),'#ffdf96',true);
    });
  };
  function defeat(quick=false) {
    $('heal').hidden = true;
    if (run && revived) return finishRun();
    const box = panel(quick?'quick-defeat':'defeat',label('defeat'));
    box.classList.add('defeat-panel');
    showCasualties(box,data.pendingCasualties);
    const canRevive = !revived;
    const advice = run ? 'runReviveAdvice' : canRevive ? 'defeatAdvice' : 'defeatReplayAdvice';
    element('p',box,label(advice)).className = 'defeat-hint';
    const actions = element('div',box);
    actions.className = 'defeat-actions';
    const status = element('small',box);
    status.className = 'quick-status';
    status.setAttribute('role','status');
    button(actions,label('secondChance'),()=>advertise(()=>{
      revived = true;
      party.forEach(u=>u.hp=Math.ceil(u.max*.6));
      enemies.filter(living).forEach(u=>u.hp+=Math.floor((u.max-u.hp)/2));
      data.pendingCasualties = [];
      save();
      battle(true);
      magicResonance(true);
    },true,()=>{ status.textContent = label('adNotCompleted'); })).disabled = !canRevive;
    if (run) button(actions,label('finishRun'),finishRun,true);
    else {
      button(actions,label('campaignMap'),quick?showHub:()=>advertise(showHub,false));
      button(actions,label('toTavern'),()=>{
        abandonBattle();
        shop();
      },true);
    }
  }
  function goHome() {
    if (mode==='battle') YG.gameplayStop();
    abandonBattle();
    titleScreen();
  }
  function abandonBattle() {
    if (data.pendingCasualties?.length) {
      removeFallen(data.pendingCasualties);
      save();
    }
    next = motion = actor = null;
    effects = [];
    canvas.style.cursor = 'default';
  }
  function simulateQuickBattle(level,roll=Math.random) {
    const previous = {
      party,enemies,units,wave,queue,actor,moved,aiming,revived,biome,round,run,
      clock,due,next,effects,motion,shake,isAutoBattle,autoUnlocked,healAvailable,headlessBattle
    };
    const simulation = { result:null, random:roll };
    headlessBattle = simulation;
    try {
      prepareCampaignBattle(level);
      prepareBattle();
      isAutoBattle = true;
      turn();
      const won = Campaign.resolveQuickBattle(()=>{
        if (simulation.result!==null) return simulation.result;
        if (!next || round>36) return false;
        clock = due;
        performBattleAction();
        return simulation.result;
      });
      return { won, party, enemies, fallen:party.filter(u=>!living(u)).map(u=>u.key) };
    } finally {
      ({
        party,enemies,units,wave,queue,actor,moved,aiming,revived,biome,round,run,
        clock,due,next,effects,motion,shake,isAutoBattle,autoUnlocked,healAvailable,headlessBattle
      } = previous);
    }
  }
  function quickBattle(level) {
    if (!data.activeSquad.length || !clearedLevel(level)) return;
    const result = simulateQuickBattle(level);
    if (!result.won) {
      prepareCampaignBattle(level);
      party = result.party;
      enemies = result.enemies;
      data.pendingCasualties = result.fallen;
      save();
      return defeat(true);
    }
    const reward = goldReward(level);
    offers = null;
    removeFallen(result.fallen);
    data.pendingReward = { level,reward,fallen:result.fallen, quick:true };
    save();
    rewardScreen();
  }
  function scheduleWinForecast(level,output) {
    const trials = 50;
    let completed = 0;
    let wins = 0;
    let seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const roll = ()=>{
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/2**32;
    };
    output.textContent = label('quickForecastPending');
    let timer = setTimeout(batch,0);
    function batch() {
      if (!output.isConnected || mode!=='hub') return;
      const deadline = performance.now()+6;
      do {
        if (simulateQuickBattle(level,roll).won) wins++;
        completed++;
      } while (completed<trials && performance.now()<deadline);
      if (completed<trials) {
        timer = setTimeout(batch,0);
      } else {
        const chance = new Intl.NumberFormat(lang,{style:'percent'}).format(wins/trials);
        output.textContent = label('quickForecast')+' ≈ '+chance;
      }
    }
    return ()=>clearTimeout(timer);
  }
  const clearedLevel = level=>level<data.maxUnlockedLevel || (level===20 && data.isGreatest);
  function showHub() {
    abandonBattle();
    $('app').classList.remove('title');
    const box = panel('hub',label('returnToCampaign'));
    const mapGold = box.children[1];
    mapGold.classList.add('map-gold');
    const bar = element('div',box);
    bar.className = 'hub-bar';
    bar.append(box.firstElementChild,mapGold);
    if (data.isGreatest) element('strong',bar,greatest()).className = 'greatest';
    button(bar,label('mainMenu'),goHome);
    bar.append(soundButton);
    const hasSquad = data.activeSquad.length>0;
    if (hasSquad) squadSlots(box,false);
    else {
      const recruit = element('div',box);
      recruit.className = 'hub-recruit';
      element('span',recruit,label('needLiving'));
      button(recruit,label('hireInTavern'),()=>shop(),true);
      addRecruitmentFunding(recruit,showHub);
    }
    const map = element('div',box);
    map.className = 'campaign-map';
    const positions = Campaign.drawMap(map,t);
    let selectedButton;
    for (const [i,[x,y]] of positions.entries()) {
      const level = i+1;
      const locked = level>data.maxUnlockedLevel;
      const cleared = clearedLevel(level);
      const boss = level%5===0;
      const node = button(map,locked?'':(boss?'♛ ':'')+level,()=>{
        if (level===selectedLevel) return;
        selectedLevel = level;
        updateSelection();
      });
      node.className = 'map-node '+(locked?'locked':cleared?'cleared':'current')+(boss?' boss':'');
      if (locked) {
        const lock = element('span',node,'🔒');
        element('span',lock,' '+level).className = 'map-locked-level';
      }
      node.style.left = x/10+'%';
      node.style.top = y/4.2+'%';
      node.disabled = locked;
      node.title = t(...Campaign.levels[i][0])+(boss?' · '+label('boss'):'');
      node.setAttribute('aria-label',level+' · '+node.title+(locked?' · '+label('locked'):''));
      node.dataset.level = level;
      if (level===selectedLevel) selectedButton = node;
    }
    const actions = element('div',box);
    actions.className = 'hub-actions';
    if (hasSquad) button(actions,t('Таверна','Tavern'),()=>shop());
    const fight = button(actions,'',start,true);
    const quick = button(actions,label('quickBattle'),()=>{
      const level = selectedLevel;
      if (!clearedLevel(level)) return;
      status.textContent = '';
      advertise(()=>quickBattle(level),true,()=>{ status.textContent = label('adNotCompleted'); });
    },true);
    const forecast = element('output',actions);
    forecast.className = 'quick-forecast';
    forecast.id = 'quick-forecast';
    forecast.title = label('quickForecastDetails');
    let cancelForecast;
    const destination = element('small',actions);
    destination.className = 'map-destination';
    const destinationBiome = element('span',destination);
    destinationBiome.className = 'map-destination-biome';
    destinationBiome.hidden = true;
    const destinationMission = document.createTextNode('');
    destination.append(destinationMission);
    const hint = element('small',actions,label('quickBattleHint'));
    hint.className = 'quick-hint';
    hint.id = 'quick-hint';
    quick.setAttribute('aria-describedby',forecast.id+' '+hint.id);
    const status = element('small',actions);
    status.className = 'quick-status';
    status.setAttribute('role','status');
    function updateSelection() {
      selectedButton?.setAttribute('aria-pressed','false');
      selectedButton = map.querySelector('[data-level="'+selectedLevel+'"]');
      selectedButton.setAttribute('aria-pressed','true');
      fight.textContent = label('fightLevel')+selectedLevel+')';
      quick.hidden = !hasSquad || !clearedLevel(selectedLevel);
      hint.hidden = quick.hidden;
      status.textContent = '';
      const levelIndex = selectedLevel-1;
      destinationBiome.textContent = t(...Campaign.biomes[Math.floor(levelIndex/5)][1])+' · ';
      destinationMission.data = t(...Campaign.levels[levelIndex][0]);
      cancelForecast?.();
      fight.disabled = quick.disabled = !hasSquad;
      forecast.hidden = fight.disabled;
      if (!fight.disabled) cancelForecast = scheduleWinForecast(selectedLevel,forecast);
    }
    updateSelection();
  }

  function statsLine(u) {
    return '♥ '+u.max+'  ⚔ '+u.attack+'  ➤ '+u.speed+'  ◎ '+u.range+(u.armor?'  ▣ '+u.armor:'');
  }
  function squadSlots(box,inShop) {
    const row = element('div',box);
    row.className = 'squad-slots';
    for (let i=0;i<4;i++) {
      const slot = element('div',row);
      slot.className = 'squad-slot';
      if (i>=data.unlockedSlots) {
        element('small',slot,'🔒 '+label('slot')+(i+1));
        if (!inShop) continue;
        const cost = tavernPrice(Campaign.economy.slotGold[i-2]);
        const unlock = price=>{
          data.gold -= price;
          data.unlockedSlots++;
          save();
          shop();
        };
        currency(button(slot,cost+t(' зол.',' gold'),()=>unlock(cost)),'gold').disabled = i!==data.unlockedSlots || cost>data.gold;
        if (i===2) button(slot,label('adSlot'),()=>advertise(()=>unlock(0)));
        continue;
      }
      const key = data.activeSquad[i];
      if (key) {
        const member = hero(key);
        slot.append(portrait(member));
        element('small',slot,statsLine(member));
      }
      const picker = element('label',slot);
      picker.className = 'squad-picker';
      const display = element('span',picker,key?t(...Campaign.units[key][0]):label('emptySlot'));
      display.setAttribute('aria-hidden','true');
      const select = element('select',picker);
      select.setAttribute('aria-label',label('squadSlot')+(i+1));
      for (const candidate of ['',...data.hiredHeroes]) {
        const option = element('option',select,candidate?t(...Campaign.units[candidate][0]):label('emptySlot'));
        option.value = candidate;
      }
      select.value = key || '';
      select.onchange = ()=>{
        const squad = [...data.activeSquad];
        const replacement = select.value;
        const existing = squad.indexOf(replacement);
        if (existing>=0 && existing!==i) squad[existing] = key;
        squad[i] = replacement;
        const updated = squad.filter(Boolean);
        if (updated.length || data.activeSquad.length===0) {
          data.activeSquad = updated;
          save();
        }
        if (inShop) shop();
        else showHub();
      };
    }
  }
  const tavernPrice = base=>Math.ceil(base*(100-data.castleUpgrades.tavernLinks*5)/100);
  const recruitPrice = key=>tavernPrice(Campaign.hires[key]*(1-(offers?.hireDiscount ?? 0)));
  function recruitsForHire() {
    return Object.keys(Campaign.hires).filter(key=>!data.hiredHeroes.includes(key));
  }
  function recruitmentFunding() {
    if (data.activeSquad.length) return 0;
    const cheapest = Math.min(...recruitsForHire().map(recruitPrice));
    return Number.isFinite(cheapest) && data.gold<cheapest ?
      Math.max(Campaign.economy.recruitmentGold,cheapest-data.gold) : 0;
  }
  function addRecruitmentFunding(parent,render) {
    if (!recruitmentFunding()) return;
    const status = element('small',parent);
    status.setAttribute('role','status');
    const reward = button(parent,label('recruitmentAd'),()=>advertise(()=>{
      const amount = recruitmentFunding();
      if (!amount) return;
      data.gold += amount;
      save();
      render();
    },true,()=>{ status.textContent = label('adNotCompleted'); }),true);
    reward.classList.add('recruitment-ad');
  }
  function shop(refresh=false) {
    if (!offers || refresh) {
      const eligible = Object.keys(gear).filter(key=>data.equipment[key].rank<upgradeLimit());
      offers = {
        special:refresh && eligible.length ? pick(eligible) : null,
        hireDiscount:refresh ? pick([.10,.15,.20]) : 0,
        gearDiscount:refresh ? pick([.10,.15,.20]) : 0,
        sold:new Set()
      };
    }
    const scroll = mode==='shop' ? $('menu').scrollTop : 0;
    const box = panel('shop',run?label('miniTavern'):t('Таверна','Tavern'));
    box.firstElementChild.id = 'tavern-title';
    box.setAttribute('role','dialog');
    box.setAttribute('aria-modal','true');
    box.setAttribute('aria-labelledby','tavern-title');
    squadSlots(box,true);
    if (recruitmentFunding()) {
      const recruit = element('div',box);
      recruit.className = 'hub-recruit';
      addRecruitmentFunding(recruit,shop);
    }
    if (!run) element('p',box,label('farmAdvice')).className = 'defeat-advice';
    if (recoverySquad() && !run) element('p',box,t(
      'Один копейщик может заработать золото в облегчённом бою на уровне 1.',
      'A lone peasant can earn gold in an easier fight on level 1.'
    )).className = 'defeat-advice';
    function displayShelf(key,style) {
      const section = element('section',box);
      section.className = 'tavern-shelf '+style;
      element('h3',section,label(key));
      const cards = element('div',section);
      cards.className = 'tavern-cards';
      return cards;
    }
    const recruits = displayShelf('hireSection','tavern-recruits');
    const upgrades = displayShelf('gearSection','tavern-gear');
    function card(key,name,desc,cost,member,{capped=false,featured=false}={}) {
      const item = element('article',member?recruits:upgrades);
      if (featured) item.classList.add('special-offer');
      const emblem = element('div',item);
      emblem.className = 'tavern-emblem';
      emblem.setAttribute('aria-hidden','true');
      if (member) emblem.append(portrait(member));
      else emblem.textContent = gear[key].icon;
      element('strong',item,name);
      element('small',item,desc);
      const sold = !member && offers.sold.has(key);
      const unavailable = capped || sold;
      const purchase = button(item,capped?label('maxRank'):sold?t('Куплено','Sold'):cost+t(' зол.',' gold'),()=>{
        if (unavailable || data.gold<cost) return;
        data.gold -= cost;
        if (member) {
          data.hiredHeroes.push(key);
          if (data.activeSquad.length<data.unlockedSlots) data.activeSquad.push(key);
        } else {
          const upgrade = data.equipment[key];
          upgrade.rank++;
          upgrade.points += gear[key].gain+(featured ? gear[key].bonus : 0);
          offers.sold.add(key);
        }
        save();
        shop();
      },true);
      if (!unavailable) currency(purchase,'gold');
      purchase.disabled = unavailable || data.gold<cost;
    }
    for (const key of recruitsForHire()) {
      const member = hero(key);
      card(key,member.name,[statsLine(member),abilityText(member)].join(' · '),recruitPrice(key),member);
    }
    if (!recruits.children.length) element('p',recruits,label('allHired'));
    for (const [key,spec] of Object.entries(gear)) {
      const {rank} = data.equipment[key];
      const limit = upgradeLimit();
      const rankLabel = label('upgradeRank')+' '+Math.min(rank,limit)+(Number.isFinite(limit)?'/'+limit:'');
      const featured = offers.special===key;
      const gain = spec.gain+(featured ? spec.bonus : 0);
      const cost = tavernPrice((spec.gold+spec.step*rank)*(featured ? 1-offers.gearDiscount : 1));
      const description = [rankLabel,'+'+gain+t(...spec.stat)];
      if (featured) description.push(label('betterOffer'));
      card(key,t(...spec.name),description.join(' · '),cost,null,{capped:rank>=limit,featured});
    }
    const actions = element('div',box);
    actions.className = 'tavern-actions';
    button(actions,label('refreshStock'),()=>advertise(()=>shop(true)));
    button(actions,label(run?'backToRun':'backToMap'),run?()=>intermission():showHub,true);
    $('menu').scrollTop = scroll;
  }

  const recoverySquad = ()=>data.activeSquad.length===1 && data.activeSquad[0]==='peasant';
  function goldReward(level) {
    const base = run ? 35+level*5 : level===1 && recoverySquad() ? Campaign.economy.recoveryGold :
      Campaign.economy.campaignGold[level-1]*(clearedLevel(level) ? Campaign.economy.replayFactor : 1);
    return Math.round(base*(1+data.castleUpgrades.treasury*.1));
  }
  const endlessEnemies = [...new Set(Campaign.levels.flatMap(([,line])=>line.split(' ')))];
  const endlessBosses = Campaign.levels.filter((_,i)=>i%5===4).map(([,line])=>line.split(' ')[0]);
  const regularEnemies = endlessEnemies.filter(key=>!endlessBosses.includes(key));

  function startEndless() {
    if (!data.isGreatest) return;
    if (data.pendingRunReward) return runResults();
    if (data.pendingReward) return rewardScreen();
    if (data.pendingFinale) return finale();
    $('pause').ariaLabel = t('Пауза','Pause');
    $('app').classList.remove('title');
    run = { cleared:0, roster:new Map(), modifier:null };
    revived = false;
    wave = 0;
    nextWave();
  }
  function nextWave() {
    if (!run || !data.activeSquad.length) return;
    wave++;
    isAutoBattle = autoUnlocked = false;
    if (wave%3===1) biome = pick(Campaign.biomes.filter(([key])=>wave===1 || key!==biome))[0];
    party = data.activeSquad.map(key=>{
      const member = hero(key);
      const previous = run.roster.get(key);
      if (previous) member.hp = Math.max(1,Math.round(member.max*previous.hp/previous.max));
      return member;
    });
    const bossWave = wave%5===0;
    const count = Math.min(5,2+Math.floor((wave-1)/3));
    const pool = [...regularEnemies];
    const ids = Array.from({length:count-(bossWave?1:0)},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    if (bossWave) ids.unshift(pick(endlessBosses));
    const scale = 1+(wave-1)*.10;
    enemies = ids.map(key=>unit(key,scale));
    run.modifier = bossWave ? pick(Campaign.bossModifiers) : null;
    if (run.modifier) {
      const boss = enemies[0];
      const mod = run.modifier;
      boss.boss = true;
      boss.max = boss.hp = Math.round(boss.max*(mod.hp ?? 1));
      boss.attack = Math.round(boss.attack*(mod.attack ?? 1));
      boss.speed += mod.speed ?? 0;
    }
    battle();
  }
  function waveVictory() {
    run.cleared = wave;
    const fallen = party.filter(u=>!living(u)).map(u=>u.key);
    removeFallen(fallen);
    for (const member of party.filter(living)) run.roster.set(member.key,{hp:member.hp,max:member.max});
    for (const key of fallen) run.roster.delete(key);
    data.endlessBestWave = Math.max(data.endlessBestWave,wave);
    const reward = goldReward(wave);
    data.gold += reward;
    offers = null;
    save();
    intermission(reward,fallen);
  }
  function intermission(reward=0,fallen=[]) {
    const box = panel('intermission',label('waveCleared')+' · '+wave);
    if (reward) currency(element('strong',box,'+'+reward+t(' зол.',' gold')),'gold').className = 'reward-amount';
    element('p',box,label('bestWave')+' · '+data.endlessBestWave);
    showCasualties(box,fallen);
    const able = data.activeSquad.length>0;
    if (!able) element('p',box,label('needLiving'));
    button(box,label('miniTavern'),()=>shop());
    button(box,t('В бой','Fight')+' · '+label('wave')+' '+(wave+1),nextWave,true).disabled = !able;
    button(box,label('finishRun'),finishRun);
  }
  function finishRun() {
    if (!run) return;
    data.pendingRunReward = { waves:run.cleared, crystals:run.cleared*2 };
    run = null;
    abandonBattle();
    save();
    runResults();
  }
  function runResults() {
    const result = data.pendingRunReward;
    $('app').classList.remove('title');
    const box = panel('run-results',label('runResults'));
    element('p',box,label('clearedWaves')+' · '+result.waves);
    element('p',box,label('bestWave')+' · '+data.endlessBestWave);
    if (result.crystals) currency(element('strong',box,crystalAmount(result.crystals)),'crystal').className = 'reward-amount crystal';
    const status = element('small',box);
    status.setAttribute('role','status');
    function claim(multiplier) {
      if (data.pendingRunReward!==result) return;
      data.crystals += result.crystals*multiplier;
      data.pendingRunReward = null;
      save();
      titleScreen();
    }
    if (result.crystals) {
      button(box,label('doubleCrystals'),()=>advertise(()=>claim(2),true,()=>{
        status.textContent = label('adNotCompleted');
      }),true);
    }
    button(box,result.crystals?label('collectCrystals'):label('mainMenu'),()=>claim(1));
  }

  function showCastle() {
    if (!Campaign.castleUnlocked(data.isGreatest)) return;
    $('app').classList.remove('title');
    const box = panel('castle',label('castle'));
    const list = element('div',box);
    list.className = 'castle-upgrades';
    for (const [key,[name,description,icon]] of Object.entries(Campaign.castle)) {
      const rank = data.castleUpgrades[key];
      const cost = (rank+1)*5;
      const row = element('article',list);
      const symbol = element('span',row,icon);
      symbol.className = 'castle-symbol';
      symbol.setAttribute('aria-hidden','true');
      const info = element('div',row);
      element('strong',info,t(...name)+' · '+rank+'/5');
      element('small',info,t(...description));
      const upgrade = button(row,rank===5?label('maxRank'):label('upgrade')+' '+cost,()=>{
        if (data.castleUpgrades[key]!==rank || data.crystals<cost || rank>=5) return;
        data.crystals -= cost;
        data.castleUpgrades[key]++;
        save();
        showCastle();
      },true);
      if (rank<5) currency(upgrade,'crystal');
      upgrade.disabled = rank===5 || data.crystals<cost;
    }
    button(box,label('mainMenu'),titleScreen);
  }
  function showRanking() {
    $('app').classList.remove('title');
    const box = panel('ranking','🏆 '+label('ranking'));
    element('p',box,label('localRanking')).className = 'ranking-caption';
    const scroll = element('div',box);
    scroll.className = 'ranking-scroll';
    const table = element('table',scroll);
    const head = element('tr',element('thead',table));
    for (const key of ['rank','player','bestWave']) element('th',head,label(key)).scope = 'col';
    const rows = [...Campaign.rivals.map(([score,ru,en])=>({score,name:t(ru,en)})),
      {score:data.endlessBestWave,name:data.playerName || label('heroNick'),self:true}];
    rows.sort((a,b)=>b.score-a.score);
    const body = element('tbody',table);
    let playerCell;
    rows.forEach(({score,name,self},index)=>{
      const row = element('tr',body);
      element('td',row,String(index+1));
      const cell = element('td',row,name);
      element('td',row,String(score));
      if (self) {
        row.className = 'ranking-self';
        playerCell = cell;
      }
    });
    function setName(name) {
      playerCell.textContent = name;
      if (data.isGreatest) element('small',playerCell,greatest()).className = 'greatest';
    }
    setName(data.playerName || label('heroNick'));
    const nickname = element('div',box);
    nickname.className = 'ranking-name';
    const input = element('input',nickname);
    input.value = data.playerName || '';
    input.maxLength = 36;
    input.placeholder = label('heroNick');
    input.setAttribute('aria-label',label('nickname'));
    button(nickname,label('saveNickname'),()=>{
      data.playerName = input.value.trim();
      setName(data.playerName || label('heroNick'));
      save();
    });
    button(box,label('mainMenu'),titleScreen,true);
    YG.showLeaderboard(data.endlessBestWave);
    YG.getPlayerName().then(name=>{
      if (name && !data.playerName && box.isConnected) {
        input.placeholder = name;
        setName(name);
      }
    });
  }


  function victory() {
    const reward = goldReward(wave);
    offers = null;
    const fallen = party.filter(u=>!living(u)).map(u=>u.key);
    removeFallen(fallen);
    data.pendingReward = { level:wave, reward, fallen };
    save();
    rewardScreen();
  }
  function showCasualties(box,keys) {
    if (!keys?.length) return;
    element('p',box,label('casualties')+': '+keys.map(key=>t(...Campaign.units[key][0])).join(', '))
      .className = 'defeat-advice';
  }
  function rewardScreen() {
    const pending = data.pendingReward;
    const box = panel(pending.quick?'quick-reward':'reward',label('victory'));
    const crystals = Campaign.campaignCrystalReward(pending.level,data.isGreatest);
    showCasualties(box,pending.fallen);
    currency(element('strong',box,'+'+pending.reward+t(' зол.',' gold')),'gold').className = 'reward-amount';
    if (crystals) currency(element('strong',box,crystalAmount(crystals)),'crystal').className = 'crystal';
    function claim(multiplier) {
      if (data.pendingReward!==pending) return;
      const {level,reward} = pending;
      const advancing = !clearedLevel(level);
      data.gold += reward*multiplier;
      data.crystals += crystals;
      data.maxUnlockedLevel = Math.max(data.maxUnlockedLevel,Math.min(20,level+1));
      selectedLevel = advancing ? data.maxUnlockedLevel : level;
      data.pendingReward = null;
      if (level===20 && !data.isGreatest) {
        data.isGreatest = true;
        data.pendingFinale = true;
      }
      save();
      if (data.pendingFinale) finale();
      else showHub();
    }
    const status = element('small',box);
    status.setAttribute('aria-live','polite');
    button(box,label('doubleReward'),()=>advertise(()=>claim(2),true,()=>{
      status.textContent = label('adIncomplete');
    }),true);
    button(box,label('claimReward'),()=>claim(1));
  }
  function dialogue(key,done,index=0) {
    const scene = Campaign.dialogs[key];
    const [speaker,ru,en] = scene[index];
    const name = t(...(speaker==='general'?Campaign.general:Campaign.units[speaker][0]));
    const box = panel('dialog',name);
    const figure = element('canvas',box);
    figure.className = 'dialog-portrait';
    portrait(speaker==='general'?{key:speaker,name,color:'#cfab73'}:unit(speaker),figure);
    if (key===1 && speaker==='lord') {
      const g = figure.getContext('2d');
      g.globalCompositeOperation = 'source-atop';
      const veil = g.createLinearGradient(0,0,128,128);
      veil.addColorStop(0,'#af83ff55');
      veil.addColorStop(.6,'#6b4ee41c');
      veil.addColorStop(1,'#0d062ccc');
      g.fillStyle = veil;
      g.fillRect(0,0,128,128);
      g.fillStyle = '#d8afff36';
      for (const y of [16,39,60,79,102,114]) g.fillRect(0,y,128,1);
    }
    element('blockquote',box,'«'+t(ru,en)+'»');
    const last = index===scene.length-1;
    button(box,key==='finale'?label('continue'):last?label('toBattle'):label('next'),
      ()=>last?done():dialogue(key,done,index+1),true);
    button(box,label('skip'),done);
  }
  function finale() {
    dialogue('finale',()=>{
      const box = panel('triumph',label('triumph'));
      element('p',box,label('titleGranted'));
      element('strong',box,greatest()).className = 'greatest';
      element('p',box,label('titleBonus'));
      button(box,label('campaignMap'),()=>{
        data.pendingFinale = false;
        save();
        showHub();
      },true);
    });
  }

  await CampaignArt.init();
  const scenery = CampaignArt.image(Campaign.ART.backgrounds.valley);
  const atlas = CampaignArt.image(Campaign.ART.atlas);
  $('app').style.setProperty('--valley-art','url("'+CampaignArt.backgroundUrl('valley')+'")');
  $('app').style.setProperty('--tavern-art','url("'+CampaignArt.tavernUrl()+'")');
  // Tight bounds and portrait focal points in the sprite atlas.
  const sprites = [
    [110,0,211,415,221,114], [421,0,364,416,623,101], [857,0,342,415,1037,114],
    [14,422,370,375,211,501], [456,437,348,359,581,522], [840,462,358,335,998,551],
    [17,799,368,451,164,895], [441,812,347,428,575,905], [809,799,445,445,958,910]
  ];
  const portraitCrops = {
    alchemist:[.30,0,.50],
    berserker:[.20,0,.56],
    crossbow:[.17,0,.55],
    spider:[.14,.22,.59],
    goblinChief:[.17,0,.61],
    necromancer:[.24,.02,.60],
    golem:[.19,0,.65],
    lord:[.20,0,.61],
    lavaImp:[.27,.01,.55],
    hellhound:[.015,.13,.73],
    deathKnight:[.39,0,.55],
    voidWarlock:[.41,.01,.54]
  };
  function portrait(u,el=document.createElement('canvas')) {
    el.width = el.height = 128;
    el.title = [u.name+(u.max?' · '+u.hp+'/'+u.max+' HP':''),abilityText(u)].filter(Boolean).join('\n');
    el.classList.toggle('foe',!!u.enemy);
    const art = CampaignArt.actorArt(u,atlas,sprites,true);
    const g = el.getContext('2d');
    const crop = portraitCrops[u.key];
    if (crop && art===CampaignArt.image(Campaign.ART.sprites[u.key])) {
      const [x,y,size] = crop;
      const side = size*Math.min(art.width,art.height);
      g.drawImage(art,x*art.width,y*art.height,side,side,0,0,128,128);
    } else g.drawImage(art,0,0,128,128);
    return el;
  }

  function stoneGrain() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 128;
    const g = tile.getContext('2d');
    let seed = 19;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (const size of [8,3,1]) {
      for (let i=0;i<16384/(size*size);i++) {
        g.fillStyle = random()>.5 ? '#ffe3aa' : '#070301';
        g.globalAlpha = random()*.085;
        g.fillRect(Math.floor(random()*128),Math.floor(random()*128),size*2,size);
      }
    }
    $('app').style.setProperty('--grain','url('+tile.toDataURL()+')');
  }
  stoneGrain();
  function titleScreen() {
    mode = 'title';
    $('app').dataset.mode = mode;
    $('app').classList.add('title');
    syncAudio();
    const menu = $('menu');
    menu.replaceChildren();
    const settings = element('div',menu);
    settings.className = 'settings';
    for (const code of ['ru','en']) {
      const toggle = button(settings,code.toUpperCase(),()=>{
        lang = code;
        skills = skillTypes();
        document.documentElement.lang = lang;
        $('orientation-message').textContent = label('rotateDevice');
        titleScreen();
      });
      toggle.setAttribute('aria-pressed',lang===code);
    }
    settings.append(soundButton);
    updateSoundLabel();
    const company = element('canvas',menu);
    company.id = 'company';
    company.width = 1040;
    company.height = 600;
    const g = company.getContext('2d');
    for (const [id,x,y,h] of [[0,2,64,443],[2,667,52,455],[3,387,119,435],[1,148,57,536]]) {
      const [sx,sy,w,height] = sprites[id];
      if (atlas) g.drawImage(atlas,sx,sy,w,height,x,y,w*h/height,h);
    }
    const box = element('section',menu);
    box.className = 'box';
    const name = t('Герои Замка','Castle Heroes');
    const subtitle = t('Тактика и Магия','Tactics & Magic');
    document.title = name+': '+subtitle;
    const heading = element('h1',box,name+': ');
    element('span',heading,subtitle);
    balances(box);
    if (data.isGreatest) element('p',box,greatest()).className = 'greatest';
    button(box,t('В бой','Fight'),()=>{
      $('pause').ariaLabel = t('Пауза','Pause');
      $('app').classList.remove('title');
      if (data.pendingReward) rewardScreen();
      else if (data.pendingFinale) finale();
      else showHub();
    },true);
    const activities = element('div',box);
    activities.className = 'title-activities';
    const endgameOpen = Campaign.castleUnlocked(data.isGreatest);
    const castleButton = button(activities,(endgameOpen?'':'🔒 ')+label('castle'),showCastle);
    button(activities,'🏆 '+label('ranking'),showRanking);
    const endlessButton = button(activities,(endgameOpen?'':'🔒 ')+label('endless'),startEndless);
    if (!endgameOpen) {
      const note = element('small',activities,label('endgameLocked'));
      note.id = 'endgame-lock-note';
      for (const locked of [castleButton,endlessButton]) {
        locked.disabled = true;
        locked.setAttribute('aria-describedby',note.id);
      }
    }
    element('small',activities,label('bestWave')+' · '+data.endlessBestWave);
  }
  const header = document.querySelector('header');
  const footer = document.querySelector('footer');
  let width,height,cw,ch,left,top,hexes,hover;
  const centerX = c => left+(c.x+.5+(c.y%2)*.5)*cw;
  const centerY = c => top+(c.y+2/3)*ch;

  function hexagon(cell) {
    const x = centerX(cell), y = centerY(cell);
    const path = new Path2D();
    for (const [dx,dy] of [[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]]) {
      path.lineTo(x+dx*cw/2,y+dy*ch/3);
    }
    path.closePath();
    return path;
  }
  function cellAt(event) {
    if (!hexes) return;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const x = (event.clientX-bounds.left)*canvas.width/bounds.width;
    const y = (event.clientY-bounds.top)*canvas.height/bounds.height;
    return cells.find(c=>ctx.isPointInPath(hexes.get(c),x,y));
  }
  canvas.onpointermove = event=>{
    if (event.pointerType==='mouse') hover = cellAt(event);
  };
  canvas.onpointerleave = ()=>hover = null;

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    hover = null;
    if (!width || !height) {
      hexes = null;
      return;
    }

    const ratio = Math.min(window.devicePixelRatio || 1,2);
    const pixelWidth = Math.max(1,Math.round(width*ratio));
    const pixelHeight = Math.max(1,Math.round(height*ratio));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(pixelWidth/width,0,0,pixelHeight/height,0,0);
    ctx.imageSmoothingQuality = 'high';

    const upper = Math.max(0,header.getBoundingClientRect().bottom-bounds.top);
    const lower = Math.min(height,footer.getBoundingClientRect().top-bounds.top);
    const space = lower-upper;
    if (space <= 0) {
      hexes = null;
      return;
    }
    ch = space/6.45;
    cw = Math.min(width*.975/7.5,ch*1.8);
    left = (width-cw*7.5)/2;
    top = upper+(space-ch*16/3)*.67;
    hexes = new Map(cells.map(c=>[c,hexagon(c)]));
  }
  function landscape() {
    if (biome!=='valley' || !scenery) {
      const key = biome || 'valley';
      const art = CampaignArt.image(Campaign.ART.backgrounds[key]) || CampaignArt.landscape(key);
      const scale = Math.max(width/art.width,height/art.height);
      ctx.drawImage(art,(width-art.width*scale)/2,(height-art.height*scale)/2,art.width*scale,art.height*scale);
      return;
    }
    const scale = Math.max(width/scenery.width,height/scenery.height);
    const horizon = hexes ? top+ch*.72 : height/2;
    const x = (width-scenery.width*scale)*.68;
    const sourceHorizon = scenery.height*(289/941);
    const y = Math.max(height-scenery.height*scale,Math.min(0,horizon-sourceHorizon*scale));
    ctx.drawImage(scenery,x,y,scenery.width*scale,scenery.height*scale);
  }
  const hexPalette = {
    valley:{ base:'#786b302e',edge:'#e8d9a872',move:'#9a702a55',moveEdge:'#fbd77cb0',selected:'#eabc3670' },
    forest:{ base:'#113e354f',edge:'#98caba78',move:'#347b595c',moveEdge:'#b8e7b6b0',selected:'#70b97e78' },
    lava:{ base:'#54212f48',edge:'#dfa19182',move:'#b957464f',moveEdge:'#f0ab8cb0',selected:'#d3785e78' },
    citadel:{ base:'#20173556',edge:'#d1bcec84',move:'#5c487f65',moveEdge:'#d0b4f0ba',selected:'#9672bf78' }
  };
  function drawBoard() {
    const palette = hexPalette[biome] ?? hexPalette.valley;
    const active = playerReady();
    const paths = active && !aiming && !moved ? reachable() : new Map();
    const attacks = active ? (aiming ? special() : targets()) : [];
    let clickable = false;
    for (const [cell,path] of hexes) {
      const u = occupied(cell);
      const selected = u===actor;
      const target = attacks.includes(u);
      const move = paths.has(cell);
      const focused = cell===hover && (move || target);
      if (focused) clickable = true;
      ctx.fillStyle = selected ? palette.selected : target ? '#9a38246e' : move ? palette.move : palette.base;
      ctx.fill(path);
      ctx.strokeStyle = move ? palette.moveEdge : palette.edge;
      ctx.lineWidth = 1;
      ctx.stroke(path);
      if (u?.boss || focused || selected || target) {
        ctx.save();
        ctx.strokeStyle = u?.boss ? '#ff6ec9' : focused ? '#fff8ac' : selected ? '#ffe274' : '#ffa645';
        ctx.lineWidth = Math.max(2,ch*.032);
        ctx.shadowColor = '#ffaf19';
        ctx.shadowBlur = 8;
        ctx.stroke(path);
        ctx.restore();
      }
      if (move) {
        const x = centerX(cell), y = centerY(cell);
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(Math.PI/4);
        ctx.fillStyle = focused ? '#fff9c5' : '#eac574bf';
        const side = Math.max(4,ch*.075);
        ctx.fillRect(-side/2,-side/2,side,side);
        ctx.restore();
      }
    }
    canvas.style.cursor = clickable ? 'pointer' : 'default';
  }
  function box(x,y,w,h,color,r=4) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fill();
  }
  function drawUnit(u) {
    let x = centerX(u), y = centerY(u);
    if (motion?.actor===u) {
      const progress = (clock-motion.start)/motion.duration;
      if (progress<1 && motion.path) {
        const step = progress*(motion.path.length-1);
        const index = Math.floor(step);
        const a = motion.path[index], b = motion.path[index+1];
        x = centerX(a)+(centerX(b)-centerX(a))*(step-index);
        y = centerY(a)+(b.y-a.y)*ch*(step-index)-Math.sin(step*Math.PI)**2*6;
      } else if (progress<1) {
        const target = motion.target;
        const push = Math.sin(progress*Math.PI)*.48/Math.max(1,distance(u,target));
        x += (centerX(target)-centerX(u))*push;
        y += (target.y-u.y)*ch*push;
      }
    }
    const sprite = CampaignArt.battleFrame(u,atlas,sprites);
    const size = u.boss ? 1.43 : 1;
    const scale = size*Math.min(cw*1.28/sprite.width,cw*1.12/sprite.height,ch*1.28/sprite.height);
    const w = sprite.width*scale;
    const feet = y+ch*.31;
    ctx.fillStyle = '#100e09aa';
    ctx.beginPath();
    ctx.ellipse(x,feet,Math.min(w*.46,cw*.46*size),ch*.105,0,0,Math.PI*2);
    ctx.fill();
    const vertical = scale*(1-Math.sin(clock*.003+u.id)*.009);
    ctx.save();
    ctx.translate(x,feet);
    if (CampaignArt.battleMirrored(u)) ctx.scale(-1,1);
    ctx.drawImage(sprite.image,sprite.x,sprite.y,sprite.width,sprite.height,
      (sprite.x-sprite.footX)*scale,(sprite.y-sprite.footY)*vertical,w,sprite.height*vertical);
    ctx.restore();

    const font = Math.max(11,Math.min(19,ch*.205));
    ctx.font = 'bold '+font+'px Georgia, serif';
    const bw = Math.max(font*1.8,ctx.measureText(u.hp).width+8);
    const bh = font+6;
    const narrow = cw<75;
    const bx = Math.round(Math.max(2,Math.min(width-bw-2,narrow?x-bw/2:x+cw*.38-bw)));
    const by = Math.round(narrow?feet+Math.min(4,ch*.04):feet-bh*.65);
    ctx.fillStyle = '#160e06';
    ctx.fillRect(bx-2,by-2,bw+4,bh+5);
    ctx.fillStyle = u===actor ? '#ffe178' : '#b99759';
    ctx.fillRect(bx-1,by-1,bw+2,bh+2);
    ctx.fillStyle = u.enemy ? '#561d14' : '#132b40';
    ctx.fillRect(bx,by,bw,bh);
    ctx.fillStyle = '#ffecb4';
    ctx.textAlign = 'center';
    ctx.fillText(u.hp,bx+bw/2,by+font+1);
    ctx.fillStyle = u.enemy ? '#dc6644' : '#8ac45b';
    ctx.fillRect(bx,by+bh+1,bw*u.hp/u.max,2);
    if (u.slow || u.shield || u.poison) box(bx,by-4,bw,3,u.poison?'#b3e946':u.slow?'#ed94ff':'#72eaff');
  }
  function drawEffects() {
    effects = effects.filter(f=>clock-f.start<940);
    for(const f of effects) {
      const p = (clock-f.start)/940;
      const font = Math.max(12,Math.min(26,ch*(f.speech ? .18 : .28)));
      ctx.font = '900 '+font+'px Georgia, serif';
      ctx.textAlign = 'center';
      const half = ctx.measureText(f.text).width/2+7;
      const x = Math.min(width-half,Math.max(half,centerX(f)));
      const y = Math.max(font+6,centerY(f)-ch*(.12+p*.49+(f.speech ? .33 : 0)));
      ctx.globalAlpha = Math.min(1,(1-p)*4);
      if (f.speech) box(x-half,y-font,half*2,font+7,'#19152e');
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#201327';
      ctx.strokeText(f.text,x,y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text,x,y);
      ctx.globalAlpha = 1;
    }
  }
  let previous = performance.now();
  function frame(now) {
    const dt = Math.min(50,now-previous);
    previous = now;
    if (battleActive()) {
      const elapsed = dt*(isAutoBattle?2:1);
      clock += elapsed;
      shake = Math.max(0,shake-elapsed);
      if (next && clock>=due) performBattleAction();
    }
    const onField = ['battle','pause','auto-confirm','dialog','healing','defeat','reward'].includes(mode) && units;
    if (onField && width && height) landscape();
    if (onField && hexes) {
      ctx.save();
      if (shake) ctx.translate(Math.sin(clock)*shake/38,Math.cos(clock)*shake/45);
      drawBoard();
      units.filter(living).sort((a,b)=>a.y-b.y).forEach(drawUnit);
      drawEffects();
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  function syncFocus() {
    syncAudio();
    if (mode==='battle') {
      if (battleActive()) YG.gameplayStart();
      else YG.gameplayStop();
      if (actor) hud();
    }
  }
  function syncOrientation() {
    const rotated = needsRotation();
    if ($('app').hasAttribute('data-portrait')===rotated) return;
    $('app').toggleAttribute('data-portrait',rotated);
    $('orientation-gate').hidden = !rotated;
    syncFocus();
  }
  $('orientation-message').textContent = label('rotateDevice');
  narrowViewport.addEventListener('change',syncOrientation);
  window.addEventListener('resize',syncOrientation);
  syncOrientation();
  document.addEventListener('visibilitychange',syncFocus);
  window.addEventListener('blur',()=>{
    windowFocused = false;
    syncFocus();
  });
  window.addEventListener('focus',()=>{
    windowFocused = true;
    syncFocus();
  });
  if (Array.isArray(data.pendingCasualties) && data.pendingCasualties.length) {
    removeFallen(data.pendingCasualties);
    save();
  }
  if (data.pendingRunReward) runResults();
  else titleScreen();
  requestAnimationFrame(frame);
  const observer = new ResizeObserver(resize);
  for (const el of [header,footer,canvas]) observer.observe(el);
  window.addEventListener('resize',resize);
  $('app').inert = false;
  YG.ready();
})();
