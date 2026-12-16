(async function main() {
  document.getElementById('app').inert = true;
  await YG.init();
  let lang = YG.getLang();
  document.documentElement.lang = lang;
  const t = (ru, en) => lang === 'ru' ? ru : en;
  const $ = id => document.getElementById(id);
  const canvas = $('field');
  const ctx = canvas.getContext('2d');
  const data = await YG.load({ bestWave: 0, gold: 0 });
  let saving = Promise.resolve();
  function save() {
    const snapshot = { ...data };
    saving = saving.then(() => YG.save(snapshot)).catch(console.warn);
  }

  const unitTypes = () => [
    [t('Крестьянин с копьём','Peasant with Spear'), 34, 11, 4, 1, '#71b748'],
    [t('Рыцарь-Аскет','Ascetic Knight'), 54, 16, 6, 1, '#3385dc'],
    [t('Маг','Mage'), 30, 12, 5, 6, '#9852df'],
    [t('Паладин','Paladin'), 72, 10, 3, 1, '#edaa32'],
    [t('Метатель кинжалов','Dagger Thrower'), 25, 7, 3, 3, '#c53c4d'],
    [t('Гоблин','Goblin'), 30, 9, 5, 1, '#ae522c'],
    [t('Дух ветра','Wind Spirit'), 35, 10, 6, 2, '#55a6bb'],
    [t('Чернокнижник','Warlock'), 41, 12, 4, 4, '#e8b236'],
    [t('Демон Астероида','Asteroid Demon'), 120, 20, 4, 2, '#a72849']
  ];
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
  const damage = u => Math.round(u.attack * (u.slow ? .6 : 1));
  const pick = list => list[Math.floor(Math.random()*list.length)];
  let party, enemies, units, wave, queue, actor, moved, aiming, revived, mode, offers;
  let types, skills;
  let clock = 0, due = 0, next = null, effects = [], motion, shake = 0;
  let ad = false, sound = true;
  let healAvailable = false;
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
  let music, volume, lowpass, source, currentScore;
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
    return sound && !ad && !document.hidden && mode!=='pause' && mode!=='healing';
  }
  function syncAudio() {
    if (!music) return;
    const score = mode==='battle' ? 'battle' : 'menu';
    const audible = audioEnabled();
    if (!audible) {
      for (const effect of activeEffects) effect.stop();
      activeEffects.clear();
    }
    if (source && (!audible || score!==currentScore)) {
      offset = (offset+music.currentTime-startedAt)%source.buffer.duration;
      const now = music.currentTime;
      const level = volume.gain.value;
      volume.gain.cancelScheduledValues(now);
      volume.gain.setValueAtTime(level,now);
      volume.gain.linearRampToValueAtTime(0,now+.012);
      source.stop(now+.012);
      source = null;
    }
    if (!audible || source) return;
    if (score!==currentScore) offset = 0;
    currentScore = score;
    if (!loops.has(score)) loops.set(score,renderLoop(score));
    source = music.createBufferSource();
    source.buffer = loops.get(score);
    source.loop = true;
    volume = music.createGain();
    volume.connect(lowpass);
    source.connect(volume);
    startedAt = music.currentTime;
    lowpass.frequency.value = score==='battle' ? 500 : 540;
    volume.gain.setValueAtTime(0,startedAt);
    volume.gain.linearRampToValueAtTime(.035,startedAt+.18);
    source.start(startedAt,offset);
  }
  document.addEventListener('click',event=>{
    if (!event.isTrusted) return;
    if (!music) {
      music = new (window.AudioContext || window.webkitAudioContext)();
      lowpass = music.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.Q.value = -.5;
      lowpass.connect(music.destination);
    }
    if (music.state!=='running') music.resume().catch(console.warn);
    syncAudio();
  });
  const soundButton = $('sound');
  function updateSoundLabel() {
    soundButton.textContent = t('Звук','Sound')+(sound?' ✓':' ×');
    soundButton.setAttribute('aria-pressed',sound);
  }
  soundButton.onclick = ()=>{
    if (ad) return;
    sound = !sound;
    updateSoundLabel();
    syncAudio();
  };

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
    envelope.connect(music.destination);

    let node, frequency;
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
      const filter = music.createBiquadFilter();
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
    node.onended = ()=>activeEffects.delete(node);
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
  function unit(id, scale=1) {
    const [name,hp,attack,speed,range,color] = types[id];
    const max = Math.round(hp*scale);
    return { id,name,max,hp:max,attack:Math.round(attack*scale),speed,range,color,enemy:id>=4 };
  }
  function start() {
    party = [0,1,2,3].map(id => unit(id));
    revived = false;
    wave = 0;
    battle();
  }
  function battle(retry=false) {
    healAvailable = retry;
    if (!retry) {
      wave++;
      if (wave > data.bestWave) {
        data.bestWave = wave;
        save();
      }
      const ids = wave%5 === 0 ? [5,7,8,6,4] : [4,5,5,4];
      if (wave%5 && wave>1) ids.push(wave===2 ? 6 : 7);
      if (wave%5 && wave>=3) ids[0] = 6;
      enemies = ids.map(id => unit(id,1+(wave-1)*.16));
    }
    units = [...party,...enemies];
    const rows = [0,2,1,4,3];
    units.forEach((u,i) => {
      const index = u.enemy ? i-party.length : i;
      u.y = u.enemy && enemies.length===5 ? index : rows[index];
      u.x = u.enemy ? (u.range===1 ? 4 : 6) : [1,2,0,1][index];
      if (wave===1 && u.enemy && index===1) u.x = 3;
      Object.assign(u,{ shield:0, slow:0, cooldown:0 });
    });
    queue = [];
    effects = [];
    motion = next = null;
    resume();
    turn(retry);
  }
  function resume() {
    mode = 'battle';
    $('pause').before(soundButton);
    syncAudio();
    document.querySelector('header').inert = false;
    document.querySelector('footer').inert = false;
    $('menu').replaceChildren();
    if (!document.hidden) YG.gameplayStart();
  }
  function later(ms,action) {
    due = clock+ms;
    next = action;
  }
  function turn(playerFirst=false) {
    if (!enemies.some(living)) {
      data.gold += 35+wave*5;
      save();
      shop();
      return;
    }
    if (!party.some(living)) return defeat();
    queue = queue.filter(living);
    if (!queue.length) {
      queue = units.filter(living).sort((a,b)=>speed(b)-speed(a));
      if (playerFirst) {
        const first = queue.findIndex(u=>!u.enemy);
        queue.unshift(...queue.splice(first,1));
      }
      for (const u of queue) u.countered = false;
    }
    actor = queue.shift();
    actor.cooldown = Math.max(0,actor.cooldown-1);
    moved = aiming = false;
    if (actor.enemy) later(520,bot);
    hud();
  }
  function finish() {
    actor.slow = Math.max(0,actor.slow-1);
    later(650,turn);
    hud();
  }
  const occupied = cell => units.find(u=>living(u) && !distance(u,cell));
  function reachable() {
    const paths = new Map([[actor,[]]]);
    for (const [from,path] of paths) {
      if (path.length >= Math.ceil(speed(actor)/2)) continue;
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
      else if (targets().length || (!actor.cooldown && special().length)) hud();
      else turn();
    });
    hud();
  }
  function targets() {
    return (actor.enemy ? party : enemies).filter(u=>living(u) && distance(actor,u)<=actor.range);
  }
  function special() {
    switch(actor.id) {
      case 0: return enemies.filter(u=>living(u) && u.y===actor.y && u.x>actor.x && u.x<=actor.x+2);
      case 1: return enemies.filter(u=>living(u) && distance(actor,u)<=2);
      case 2: return enemies.filter(living);
      case 3: return party.filter(living);
      default: return [];
    }
  }
  function bot() {
    const victims = targets().sort((a,b)=>a.hp-b.hp);
    if (victims.length) return strike(victims[0]);
    if (moved) return finish();
    const paths = reachable();
    const nearest = c => Math.min(...party.filter(living).map(u=>distance(c,u)));
    const best = [...paths.keys()].sort((a,b)=>nearest(a)-nearest(b))[0];
    if (best) move(paths.get(best));
    else finish();
  }
  function float(u,text,color,speech=false) {
    effects.push({ x:u.x,y:u.y,text,color,speech,start:clock });
  }
  function takeHit(u,hit,crit=false) {
    const absorbed = Math.min(hit,u.shield);
    u.shield -= absorbed;
    u.hp = Math.max(0,u.hp-hit+absorbed);
    float(u,'−'+(hit-absorbed)+(crit?'!':''),crit?'#ffdd51':'#fff');
    if (!u.hp) float(u,pick([t('Сокрушён!','Vanquished!'),t('В прах!','To dust!'),t('Я пал…','I fall…')]),'#fff',true);
    else if (absorbed===hit) float(u,t('Броня крепка!','Armor holds!'),'#ffdf96',true);
    else if (crit) float(u,t('Критический удар!','Critical strike!'),'#ffd65b',true);
  }
  // Resolve adjacent defenders in order, without consuming their normal turns.
  function retaliate(defenders) {
    if (!living(actor) || !defenders.length) return finish();
    const defender = defenders.shift();
    defender.countered = true;
    later(350,()=>{
      motion = { actor:defender, start:clock, target:actor, duration:300 };
      windup(defender);
      float(defender,t('Контратака!','Counterattack!'),'#ffdb65',true);
      later(145,()=>{
        impact(defender);
        shake = 120;
        takeHit(actor,Math.round(damage(defender)*.6));
        retaliate(defenders);
      });
    });
  }
  function strike(target,skill=false) {
    const victims = skill ? special() : [target];
    if (!victims.length) return;
    if (skill) actor.cooldown = 3;
    aiming = false;
    motion = { actor, start:clock, target:victims[0], duration:300 };
    windup(actor);
    if (skill && actor.id===1) float(actor,t('За замок!','For the castle!'),'#ffdc67',true);
    later(145,()=>{
      shake = 140;
      const defenders = [];
      let critical = false;
      for (const u of victims) {
        if (skill && actor.id===3) {
          const heal = Math.min(16,u.max-u.hp);
          u.hp += heal;
          u.shield += 10;
          float(u,'+'+heal+'  ◆10','#78ffb2');
        } else if (skill && actor.id===2) {
          u.slow = 2;
          float(u,t('Оковы!','Shackled!'),'#efaaff');
        } else {
          const crit = Math.random()<.17;
          critical ||= crit;
          const factor = skill ? (actor.id===0 ? 2 : 1.6) : 1;
          const hit = Math.round(damage(actor)*factor*(crit ? 1.5 : 1));
          takeHit(u,hit,crit);
          if (distance(actor,u)===1 && living(u) && !u.countered && !u.slow && !u.stunned) {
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
    $('wave').textContent = t('Волна ','Wave ')+wave;
    $('money').textContent = data.gold;
    $('queue').replaceChildren(...[actor,...queue.filter(living)].map(u=>portrait(u)));
    portrait(actor,$('portrait'));
    $('name').textContent = actor.name;
    $('stats').textContent = '♥ '+actor.hp+'/'+actor.max+'   ⚔ '+damage(actor)+'   ➤ '+speed(actor)+'   ◎ '+actor.range+(actor.shield?'   ◆ '+actor.shield:'');
    const skill = skills[actor.id];
    $('skill').disabled = !!(actor.enemy || next || actor.cooldown);
    $('end').disabled = !!(actor.enemy || next);
    $('heal').hidden = !healAvailable;
    $('heal').disabled = !!(actor.enemy || next) || !party.some(u=>living(u) && u.hp<u.max);
    $('heal').textContent = t('Полное исцеление 100% (Реклама)','Full Heal 100% (Ad)');
    $('end').textContent = t('Конец хода','End turn');
    $('skill').textContent = skill ? (aiming?t('Отмена','Cancel'):'✦ '+skill[0]+(actor.cooldown?' ('+actor.cooldown+')':'')) : t('Ход врага','Enemy turn');
    updateHint();
  }
  const skillButton = $('skill');
  let hoveringSkill = false;
  let holdingSkill = false;
  let holdTimer;
  function updateHint() {
    const skill = skills[actor.id];
    $('hint').textContent = actor.enemy ? t('Противник действует…','Enemy acting…') :
      aiming ? skill[1] + (special().length ? t(' · Выберите цель',' · Pick a target') : t(' · Нет целей',' · No targets')) :
      hoveringSkill || holdingSkill ? skill[1] :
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
    if (suppressTap && event.detail) return;
    aiming = !aiming;
    effectLayer('triangle',530,310,.085,.045);
    hud();
  };
  $('end').onclick = finish;
  canvas.onclick = e=>{
    if (mode!=='battle' || next || actor.enemy) return;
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
    document.querySelector('header').inert = true;
    document.querySelector('footer').inert = true;
    $('menu').replaceChildren();
    $('menu').append(soundButton);
    syncAudio();
    const box = element('section',$('menu'));
    box.className = 'box';
    element('h2',box,title);
    element('div',box,t('Лучшая волна ','Best wave ')+data.bestWave+t('  ·  Золото ','  ·  Gold ')+data.gold);
    return box;
  }
  $('pause').onclick = ()=>{
    const box = panel('pause',t('Пауза','Pause'));
    element('p',box,t('♥ Здоровье · ⚔ Урон · ➤ Скорость · ◎ Дальность · ◆ Щит','♥ Health · ⚔ Damage · ➤ Speed · ◎ Range · ◆ Shield'));
    element('p',box,t('Сначала двигайтесь, затем атакуйте. Навыки перезаряжаются два хода.','Move first, then attack. Skills recharge for two turns.'));
    element('p',box,t('В ближнем бою отряд контратакует раз за раунд с силой 60%. Замедление блокирует контратаку.','Adjacent units counter once per round for 60% damage. Slowed units cannot counter.'));
    button(box,t('Продолжить','Resume'),resume,true);
  };
  function advertise(action,rewarded=true,onCancel) {
    ad = true;
    syncAudio();
    let earned = false, closed = false;
    function close() {
      if (closed) return;
      closed = true;
      ad = false;
      if (!rewarded || earned) action();
      else if (onCancel) onCancel();
      else $('menu').querySelector('h2').textContent = t('Награда не получена','No reward received');
      syncAudio();
    }
    try {
      if (rewarded) YG.showRewarded(()=>earned=true,close);
      else YG.showInterstitial(close);
    } catch {
      close();
    }
  }
  $('heal').onclick = ()=>{
    if (!healAvailable || mode!=='battle' || ad || next || actor.enemy) return;
    panel('healing',t('Полное исцеление','Full Heal'));
    advertise(()=>{
      healAvailable = false;
      for (const u of party.filter(living)) {
        const restored = u.max-u.hp;
        u.hp = u.max;
        if (restored) float(u,'+'+restored,'#78ffb2');
      }
      resume();
      magicResonance(true);
      hud();
    },true,()=>{
      resume();
      float(actor,t('Награда не получена','No reward received'),'#ffdf96',true);
    });
  };
  function defeat() {
    $('heal').hidden = true;
    const box = panel('defeat',t('Поражение','Defeat'));
    if (!revived) {
      element('p',box,t('Отряд вернётся с 50% здоровья. Первый ход ваш.','Your squad returns with 50% health. You move first.'));
      button(box,t('Второй шанс: воскресить отряд (Реклама)','Second chance: revive squad (Ad)'),()=>advertise(()=>{
        revived = true;
        party.forEach(u=>u.hp=Math.ceil(u.max/2));
        battle(true);
        magicResonance(true);
      }));
    }
    button(box,t('Новый забег','New run'),()=>advertise(start,false),true);
  }
  function shop(refresh=true,elite=false) {
    $('heal').hidden = true;
    if (refresh) {
      const boost = n => elite ? Math.round(n*1.5) : n;
      const heal = boost(25), health = boost(12), power = boost(3);
      const attack = boost(6), initiative = boost(1);
      const recruit = pick(party.filter(u=>!living(u))) || pick(party);
      const pool = [
        [t('Помощь лекаря','Healer'),'+'+heal+t(' HP всем живым',' HP to all survivors'),15,3,()=>{
          for (const u of party.filter(living)) u.hp = Math.min(u.max,u.hp+heal);
        }],
        [t('Блокнот Гения','Genius Notebook'),'+'+health+t(' макс. HP отряду',' max HP for all'),32,2,()=>{
          for (const u of party) {
            u.max += health;
            if (living(u)) u.hp += health;
          }
        }],
        [t('Копьё Справедливости','Spear of Justice'),'+'+power+t(' урона отряду',' damage for all'),38,0,()=>{
          for (const u of party) u.attack += power;
        }]
      ];
      const training = '+'+attack+t(' урона, +',' damage, +')+initiative+t(' скорость',' speed');
      const hiring = elite ? t('Нанять снова · −33%','Rehire · −33%') : t('Нанять снова','Rehire');
      const price = elite && !living(recruit) ? 16 : 24;
      offers = [[recruit.name,living(recruit)?training:hiring,price,recruit.id,()=>{
        if (living(recruit)) {
          recruit.attack += attack;
          recruit.speed += initiative;
        } else recruit.hp = recruit.max;
      }]];
      while (offers.length<3) offers.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
    }
    const box = panel('shop',t('Таверна','Tavern')+'  ·  +'+(35+wave*5) + t(' зол.',' gold'));
    $('money').textContent = data.gold;
    const row = element('div',box);
    row.className = elite ? 'row elite' : 'row';
    for (const offer of offers) {
      const [name,desc,cost,id,buy] = offer;
      const card = element('article',row);
      card.append(portrait(party[id]));
      const label = element('div',card,name);
      element('small',label,desc);
      if (elite) element('small',label,t('✦ Усилено','✦ Boosted'));
      const sold = offer.sold;
      button(card,sold?t('Куплено','Sold'):cost+t(' з.',' g'),()=>{
        data.gold -= cost;
        offer.sold = true;
        buy();
        effectLayer('sine',1160,980,.22,.035);
        save();
        shop(false,elite);
      },true).disabled = sold || data.gold<cost || (id===3 && cost===15 && !party.some(u=>living(u)&&u.hp<u.max));
    }
    button(box,t('Элитный завоз x1.5 (Реклама)','Elite Stock x1.5 (Ad)'),()=>advertise(()=>shop(true,true)));
    button(box,t('В бой','Fight')+' →',()=>battle(),true);
  }
  async function loadArt(src) {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  }
  const [scenery, atlas] = await Promise.all([loadArt('valley.png'), loadArt('units.png')]);
  // Tight bounds and portrait focal points in the sprite atlas.
  const sprites = [
    [110,0,211,415,221,114], [421,0,364,416,623,101], [857,0,342,415,1037,114],
    [14,422,370,375,211,501], [456,437,348,359,581,522], [840,462,358,335,998,551],
    [17,799,368,451,164,895], [441,812,347,428,575,905], [809,799,445,445,958,910]
  ];
  function portrait(u,el=document.createElement('canvas')) {
    el.width = el.height = 128;
    el.title = u.name+' · '+u.hp+'/'+u.max+' HP';
    el.className = u.enemy?'foe':'';
    const [,,,,x,y] = sprites[u.id];
    el.getContext('2d').drawImage(atlas,x-98,y-94,196,196,0,0,128,128);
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
    const menu = $('menu');
    menu.replaceChildren();
    const settings = element('div',menu);
    settings.className = 'settings';
    for (const code of ['ru','en']) {
      const toggle = button(settings,code.toUpperCase(),()=>{
        lang = code;
        document.documentElement.lang = lang;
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
      g.drawImage(atlas,sx,sy,w,height,x,y,w*h/height,h);
    }
    const box = element('section',menu);
    box.className = 'box';
    const name = t('Герои Замка','Castle Heroes');
    const subtitle = t('Тактика и Магия','Tactics & Magic');
    document.title = name+': '+subtitle;
    const heading = element('h1',box,name+': ');
    element('span',heading,subtitle);
    element('p',box,t('Лучшая волна ','Best wave ')+data.bestWave);
    button(box,t('В бой','Fight'),()=>{
      types = unitTypes();
      skills = skillTypes();
      $('pause').ariaLabel = t('Пауза','Pause');
      $('app').classList.remove('title');
      start();
      resize();
      previous = performance.now();
      requestAnimationFrame(frame);
    },true);
  }
  const coin = $('coin').getContext('2d');
  for (const [size,color] of [[11,'#994829'],[10,'#ffd452'],[7,'#df8927']]) {
    coin.fillStyle = color;
    coin.beginPath();
    coin.arc(12,12,size,0,Math.PI*2);
    coin.fill();
  }
  coin.fillStyle = '#ffef99';
  coin.fillRect(10,7,4,10);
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
    cw = width*.975/7.5;
    left = (width-cw*7.5)/2;
    top = upper+(space-ch*16/3)*.86;
    hexes = new Map(cells.map(c=>[c,hexagon(c)]));
  }
  function landscape() {
    const view = Math.min(scenery.width,scenery.height*width/height*1.55);
    const offset = Math.min(scenery.width-view, (scenery.width-view)*.83);
    const horizon = hexes ? top+ch*.72 : height/2;
    const skyWidth = Math.max(view*.85,Math.min(view,horizon*7.7));
    const skyX = offset+(view-skyWidth)*.78;
    const skyCrop = Math.min(289,horizon*skyWidth/width*1.48);
    ctx.drawImage(scenery,skyX,289-skyCrop,skyWidth,skyCrop,0,0,width,horizon);
    ctx.drawImage(scenery,skyX,288,skyWidth,scenery.height-288,0,horizon-1,width,height-horizon+1);
  }
  function drawBoard() {
    const active = !actor.enemy && !next;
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
      ctx.fillStyle = selected ? '#eabc3670' : target ? '#843207a8' : move ? '#70430088' : '#13150f33';
      ctx.fill(path);
      ctx.strokeStyle = move ? '#fbd77c99' : '#f4e9c96b';
      ctx.lineWidth = 1;
      ctx.stroke(path);
      if (focused || selected || target) {
        ctx.save();
        ctx.strokeStyle = focused ? '#fff8ac' : selected ? '#ffe274' : '#ffa645';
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
    const [sx,sy,sw,sh] = sprites[u.id];
    const h = Math.min(cw*1.12,ch*(u.id===8 ? 1.5 : 1.28));
    const w = h*sw/sh;
    const feet = y+ch*.31;
    ctx.fillStyle = '#100e09aa';
    ctx.beginPath();
    ctx.ellipse(x,feet,w*.52,ch*.105,0,0,Math.PI*2);
    ctx.fill();
    const breath = Math.sin(clock*.003+u.id)*h*.009;
    ctx.drawImage(atlas,sx,sy,sw,sh,x-w/2,feet-h+breath,w,h-breath);

    const font = Math.max(11,Math.min(19,ch*.205));
    ctx.font = 'bold '+font+'px Georgia, serif';
    const bw = Math.max(font*1.8,ctx.measureText(u.hp).width+8);
    const bh = font+6;
    const bx = Math.round(Math.min(width-bw-2,x+cw*.38-bw));
    const by = Math.round(feet-bh*.65);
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
    if (u.slow || u.shield) box(bx,by-4,bw,3,u.slow?'#ed94ff':'#72eaff');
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
    if (mode==='battle' && !document.hidden) {
      clock += dt;
      shake = Math.max(0,shake-dt);
      if (next && clock>=due) {
        const action = next;
        next = null;
        action();
      }
    }
    if (width && height) landscape();
    if (hexes) {
      ctx.save();
      if (shake) ctx.translate(Math.sin(clock)*shake/38,Math.cos(clock)*shake/45);
      drawBoard();
      units.filter(living).sort((a,b)=>a.y-b.y).forEach(drawUnit);
      drawEffects();
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange',()=>{
    syncAudio();
    if (!document.hidden && mode==='battle') YG.gameplayStart();
  });
  titleScreen();
  const observer = new ResizeObserver(resize);
  for (const el of [header,footer,canvas]) observer.observe(el);
  window.addEventListener('resize',resize);
  $('app').inert = false;
  YG.ready();
})();
