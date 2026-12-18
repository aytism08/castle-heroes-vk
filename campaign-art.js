const CampaignArt = (() => {
  const art = Campaign.ART;
  const images = new Map();
  const scenery = new Map();
  const figures = new Map();
  const battleFrames = new WeakMap();
  const backgroundUrls = new Map();
  const atlasFacing = [1,1,1,1,-1,-1,-1,-1,-1];
  // Normalized crop and footprint for the bundled PNGs when file:// blocks pixel reads.
  const offlineFrames = {
    alchemist:[.0938,.0042,.7271,.9875,.4919,.9875],
    berserker:[.0271,.0125,.9479,.975,.5022,.9812],
    crossbow:[.0583,.0083,.8896,.9833,.4544,.9854],
    lord:[.0125,.0044,.9792,.9868,.4623,.9781],
    golem:[.0083,0,.9833,.9977,.4957,.9909],
    goblinChief:[.0083,.0046,.9812,.9863,.5155,.9863],
    necromancer:[.0146,.0044,.9792,.989,.517,.9868],
    spider:[.0417,.0156,.9229,.9688,.3897,.9531],
    lavaImp:[.0292,.0319,.8729,.9226,.5403,.9431],
    hellhound:[.0229,.1,.9667,.7875,.4146,.875],
    deathKnight:[.0042,.0114,.9917,.9453,.5845,.9522],
    voidWarlock:[.0273,.0292,.9317,.9417,.6171,.9646]
  };

  function battleMirrored(u) {
    const side = u.enemy ? -1 : 1;
    if (images.has(art.sprites[u.key])) {
      // Unlisted custom artwork follows the source unit's usual team.
      const hero = u.key==='knight' || u.key==='peasant' || Object.hasOwn(Campaign.hires,u.key);
      return (art.spriteFacing[u.key] ?? (hero ? 1 : -1))!==side;
    }
    const spec = Campaign.units[u.key];
    const facing = spec?.[8]==='spider' ? -1 : atlasFacing[spec?.[6]];
    return (facing ?? side)!==side;
  }

  async function load(path) {
    const image = new Image();
    image.src = path;
    try {
      await image.decode();
      images.set(path,image);
    } catch {
      // Missing custom art uses the painted fallback.
    }
  }
  function seeded(seed) {
    return () => (seed = seed*16807%2147483647)/2147483647;
  }
  function surface(w,h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas.getContext('2d');
  }
  function shape(g,color,points) {
    g.fillStyle = color;
    g.beginPath();
    points.forEach(([x,y])=>g.lineTo(x,y));
    g.closePath();
    g.fill();
  }
  function light(g,x,y,r,color) {
    const glow = g.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);
    glow.addColorStop(1,'transparent');
    g.fillStyle = glow;
    g.fillRect(x-r,y-r,r*2,r*2);
  }
  function landscape(key) {
    if (scenery.has(key)) return scenery.get(key);
    const g = surface(1200,720);
    const rand = seeded(343);
    const forest = key==='forest' || key==='valley';
    const lava = key==='lava';
    const colors = forest ? ['#142a31','#9da99c','#192825'] : lava ?
      ['#281932','#b2644c','#322628'] : ['#151224','#685481','#261f33'];
    const sky = g.createLinearGradient(0,0,0,720);
    colors.forEach((color,i)=>sky.addColorStop(i*.5,color));
    g.fillStyle = sky;
    g.fillRect(0,0,1200,720);
    light(g,840,180,240,forest?'#cfdfbd99':lava?'#ff8b4288':'#af89ed77');
    for (let layer=0;layer<5;layer++) {
      const base = 185+52*layer;
      const shade = forest ? ['#657b74','#4b6861','#324d45','#263b32','#1c3029'][layer] :
        lava ? ['#785252','#5f4145','#50343a','#412d33','#30252d'][layer] :
        ['#55496c','#493c5e','#3b304e','#30273e','#241d30'][layer];
      const ridge = Array.from({length:25},(_,i)=>[i*50,base+rand()*85]);
      shape(g,shade,[...ridge,[1200,720],[0,720]]);
      if (forest) {
        for (let i=0;i<25;i++) {
          const x = i*50+rand()*55, y = base+65+rand()*24, h = 60+layer*23+rand()*74;
          shape(g,shade,[[x-10,y],[x-3,y-h],[x+7,y-h-18],[x+13,y]]);
          for (let b=0;b<5;b++) {
            const by = y-h+(b+1)*h*.135;
            const extent = (13+b*6)*(1+layer*.13);
            shape(g,shade,[[x+5,by-38],[x-extent,by+12],[x-extent*.35,by+8],[x+extent,by+18]]);
          }
        }
        for (let i=0;i<7;i++) light(g,i*210,base+67,125,'#c5dcd32d');
      }
    }
    if (lava) {
      shape(g,'#4b3038',[[160,364],[419,150],[475,163],[703,386]]);
      shape(g,'#6c4448',[[419,150],[475,163],[703,386],[540,330],[441,208]]);
      for (let i=0;i<22;i++) light(g,400+rand()*104,140-rand()*120,36+rand()*37,'#33233528');
      const river = [[442,164],[475,237],[443,300],[610,405],[523,500],[760,615],[670,720]];
      for (const [width,color] of [[45,'#7c322b'],[23,'#e95525'],[10,'#ffad46'],[3,'#ffe299']]) {
        g.lineWidth = width;
        g.strokeStyle = color;
        g.beginPath();
        river.forEach(([x,y])=>g.lineTo(x,y));
        g.stroke();
      }
    }
    if (!forest && !lava) {
      for (const x of [60,236,468,732,964,1140]) {
        shape(g,'#1c172a',[[x-67,670],[x-38,75],[x+30,75],[x+67,670]]);
        shape(g,'#3e3052',[[x-22,82],[x-4,79],[x+21,652],[x-40,652]]);
        for (let y=100;y<650;y+=43) {
          g.fillStyle = '#161221bb';
          g.fillRect(x-38,y,76,4);
        }
      }
      g.strokeStyle = '#170f23';
      g.lineWidth = 32;
      g.beginPath();
      g.moveTo(449,475);
      g.lineTo(449,237);
      g.quadraticCurveTo(459,148,600,87);
      g.quadraticCurveTo(741,148,751,237);
      g.lineTo(751,475);
      g.stroke();
      shape(g,'#24132b',[[547,428],[560,268],[600,223],[640,268],[653,428]]);
      shape(g,'#795178',[[564,403],[572,281],[600,252],[628,281],[636,403]]);
      for (const x of [236,964]) {
        light(g,x,324,140,'#ac71ff77');
        shape(g,'#dfb2ff',[[x-11,335],[x-8,310],[x+4,286],[x+12,317],[x+7,337]]);
      }
    }
    for (let i=0;i<2300;i++) {
      const x = rand()*1200, y = 356+rand()*364;
      g.fillStyle = i%3 ? '#05040b36' : lava ? '#ffa06755' : '#b1a59b30';
      g.fillRect(x,y,1+rand()*10,1+rand()*2);
    }
    return scenery.set(key,g.canvas).get(key);
  }
  function badge(g,x,y,key,color) {
    g.save();
    g.translate(x,y);
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = 3;
    if (key==='spider') {
      for (const direction of [-1,1]) {
        for (let i=0;i<4;i++) {
          g.beginPath();
          g.moveTo(0,i*4);
          g.lineTo(direction*(15+i*2),-12+i*9);
          g.lineTo(direction*(28+i*2),13+i*4);
          g.stroke();
        }
      }
      g.beginPath(); g.ellipse(0,3,13,18,0,0,Math.PI*2); g.fill();
    } else if (key==='flask') {
      shape(g,color,[[-5,-17],[5,-17],[5,-5],[15,11],[11,17],[-11,17],[-15,11],[-5,-5]]);
      shape(g,'#d8ffb4',[[-11,8],[11,8],[8,14],[-8,14]]);
    } else if (key==='bolt' || key==='bow') {
      g.beginPath(); g.arc(0,0,17,-2.6,-.55); g.lineTo(-14,-9); g.moveTo(0,-20); g.lineTo(0,19); g.stroke();
      shape(g,color,[[0,-25],[-5,-14],[5,-14]]);
    } else {
      const marks = {
        ax:[[-5,20],[-2,-10],[-17,-14],[-19,-29],[-5,-22],[13,-26],[11,-14],[3,-11],[1,20]],
        bone:[[-13,-10],[-7,-23],[7,-23],[13,-10],[9,1],[5,1],[5,9],[-5,9],[-5,1],[-9,1]],
        armor:[[0,-20],[14,-13],[11,5],[0,16],[-11,5],[-14,-13]],
        crown:[[-16,-19],[-6,-7],[0,-23],[7,-7],[16,-19],[12,3],[-12,3]],
        horn:[[-16,-24],[-3,-10],[0,-3],[3,-10],[16,-24],[10,-2],[0,6],[-10,-2]],
        flame:[[0,-25],[2,-9],[11,-17],[15,3],[7,12],[-7,12],[-14,4],[-10,-9],[-5,-3]],
        rune:[[0,-22],[15,-4],[0,14],[-15,-4]]
      };
      shape(g,color,marks[key] || marks.armor);
      shape(g,'#181629',[[0,-8],[4,-3],[0,4],[-4,-3]]);
    }
    g.restore();
  }
  function actorArt(u,atlas,sprites,head=false) {
    const custom = images.get(head && art.portraits[u.key]) || images.get(art.sprites[u.key]);
    if (custom) return custom;
    const cacheKey = u.key+(head?':head':'');
    if (figures.has(cacheKey)) return figures.get(cacheKey);
    const g = surface(head?192:180,head?192:256);
    const spec = Campaign.units[u.key];
    const detail = spec?.[8];
    if (head) {
      g.fillStyle = '#24202b';
      g.fillRect(0,0,192,192);
      light(g,90,68,118,(u.color || '#d6a660')+'bf');
    }
    const source = sprites[spec?.[6]];
    if (u.key==='general') {
      shape(g,'#542527',[[0,192],[28,131],[73,116],[125,118],[170,138],[192,192]]);
      shape(g,'#b3955f',[[22,151],[55,129],[77,159],[112,175],[129,132],[171,152],[159,174],[48,174]]);
      shape(g,'#aa795c',[[59,61],[89,38],[123,46],[140,65],[132,108],[112,135],[79,122],[61,96]]);
      shape(g,'#bca9a2',[[57,84],[53,63],[62,35],[92,25],[126,35],[142,50],[140,79],[120,57],[83,53],[65,73]]);
      shape(g,'#c3b8ae',[[66,92],[81,110],[102,101],[123,108],[136,91],[132,124],[105,149],[85,140],[69,119]]);
      shape(g,'#5e423a',[[69,77],[87,72],[94,80],[74,84]]);
      shape(g,'#5e423a',[[108,78],[128,74],[132,82],[110,85]]);
      shape(g,'#f3ce9c',[[104,79],[100,99],[110,100],[107,91]]);
      g.strokeStyle = '#854440';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(125,62); g.lineTo(116,96); g.lineTo(123,108); g.stroke();
      badge(g,91,164,'crown','#e9c473');
    } else if (detail==='spider' && !head) {
      light(g,90,177,78,'#63863775');
      g.lineCap = 'round';
      for (let i=0;i<8;i++) {
        const x = 62+(i%4)*15;
        const direction = i<4 ? -1 : 1;
        g.beginPath();
        g.moveTo(x,174+i%4*3);
        g.lineTo(90+(x-90)*1.85,157+direction*(13+i%4));
        g.lineTo(90+(x-90)*2.4+direction*6,197+i%4*7);
        g.strokeStyle = '#23251e';
        g.lineWidth = 8;
        g.stroke();
        g.strokeStyle = '#555b38';
        g.lineWidth = 3;
        g.stroke();
      }
      g.fillStyle = '#383d26';
      g.beginPath();
      g.ellipse(112,164,35,27,-.24,0,Math.PI*2);
      g.ellipse(60,181,23,17,0,0,Math.PI*2);
      g.fill();
      badge(g,113,160,'rune','#80ab47');
      for (const y of [177,184]) light(g,44,y,6,'#b5fa58');
    } else if (atlas && source) {
      const [x,y,w,h,px,py] = source;
      if (u.key==='skeleton' || u.key==='skeletonArcher') g.filter = 'grayscale(1) sepia(.22)';
      if (head) g.drawImage(atlas,px-98,py-94,196,196,0,0,192,192);
      else {
        const span = Math.min(180,w*253/h);
        g.drawImage(atlas,x,y,w,h,(180-span)/2,3,span,253);
      }
      g.filter = 'none';
    }
    if (detail && (detail!=='spider' || head)) {
      const y = head ? 153 : 157;
      light(g,head?148:126,y,40,u.color+'77');
      badge(g,head?148:126,y,detail,u.color);
      if (['necromancer','skeleton','skeletonArcher','deathKnight'].includes(u.key)) {
        badge(g,head?96:91,head?82:66,'bone','#ded0b3');
      }
    }
    return figures.set(cacheKey,g.canvas).get(cacheKey);
  }

  function battleFrame(u,atlas,sprites) {
    const image = actorArt(u,atlas,sprites);
    if (battleFrames.has(image)) return battleFrames.get(image);
    const remember = frame=>{
      battleFrames.set(image,frame);
      return frame;
    };
    const fullFrame = { image,x:0,y:0,width:image.width,height:image.height,footX:image.width/2,footY:image.height };

    const sample = Math.min(1,480/Math.max(image.width,image.height));
    const width = Math.max(1,Math.round(image.width*sample));
    const height = Math.max(1,Math.round(image.height*sample));
    const g = surface(width,height);
    g.drawImage(image,0,0,width,height);
    let pixels;
    try {
      pixels = g.getImageData(0,0,width,height).data;
    } catch (error) {
      if (error.name!=='SecurityError') throw error;
      const bounds = image===images.get(art.sprites[u.key]) && offlineFrames[u.key];
      if (!bounds) return remember(fullFrame);
      const [x,y,w,h,footX,footY] = bounds;
      return remember({
        image,x:x*image.width,y:y*image.height,width:w*image.width,height:h*image.height,
        footX:footX*image.width,footY:footY*image.height
      });
    }
    const rowCount = new Uint16Array(height);
    const rowSum = new Uint32Array(height);
    let left = width, right = 0, top = height, bottom = 0;
    for (let y=0;y<height;y++) {
      for (let x=0;x<width;x++) {
        const alpha = pixels[(y*width+x)*4+3];
        if (alpha<32) continue;
        left = Math.min(left,x);
        right = Math.max(right,x+1);
        top = Math.min(top,y);
        bottom = Math.max(bottom,y+1);
        if (alpha>=96) {
          rowCount[y]++;
          rowSum[y] += x;
        }
      }
    }
    if (!bottom) return remember(fullFrame);

    // Use the lower footprint and ignore thin tips of weapons or effects below it.
    const support = Math.max(1,Math.ceil((right-left)*.025));
    let floor = bottom;
    while (floor>top+1 && rowCount[floor-1]<support) floor--;
    if (rowCount[floor-1]<support) floor = bottom;
    let sum = 0, count = 0;
    const band = Math.max(1,Math.round((floor-top)*.12));
    for (let y=Math.max(top,floor-band);y<floor;y++) {
      sum += rowSum[y];
      count += rowCount[y];
    }
    const sx = image.width/width, sy = image.height/height;
    const x = Math.max(0,left-2), y = Math.max(0,top-2);
    return remember({
      image,x:x*sx,y:y*sy,
      width:(Math.min(width,right+2)-x)*sx,
      height:(Math.min(height,bottom+2)-y)*sy,
      footX:(count?sum/count+.5:(left+right)/2)*sx,
      footY:floor*sy
    });
  }

  function tavern() {
    const g = surface(1200,760);
    const rand = seeded(9203);
    const wall = g.createLinearGradient(0,0,0,760);
    wall.addColorStop(0,'#281611');
    wall.addColorStop(.58,'#6c3d27');
    wall.addColorStop(1,'#211610');
    g.fillStyle = wall;
    g.fillRect(0,0,1200,760);
    for (let y=29;y<588;y+=30) {
      g.fillStyle = '#29180f';
      g.fillRect(0,y,1200,2);
      g.fillStyle = '#9e64392e';
      g.fillRect(0,y+3,1200,2);
    }
    for (const x of [50,335,866,1150]) {
      shape(g,'#2c1a12',[[x-23,0],[x+23,0],[x+17,653],[x-32,682]]);
      shape(g,'#875737',[[x+8,0],[x+14,0],[x+7,668],[x-4,668]]);
    }
    for (const [x,side] of [[0,1],[1200,-1]]) {
      shape(g,'#2d1a13',[[x,185],[x+side*333,0],[x+side*251,0],[x,134]]);
      shape(g,'#805238',[[x,157],[x+side*274,0],[x+side*256,0],[x,143]]);
    }
    g.fillStyle = '#39241a';
    g.fillRect(0,0,1200,24);
    g.fillRect(0,578,1200,24);
    for (let i=0;i<18;i++) {
      const x = i*80-40;
      shape(g,i%2?'#34241a':'#3f2b1d',[[660+(x-660)*.48,601],[660+(x+77-660)*.48,601],[x+77,760],[x,760]]);
    }
    g.fillStyle = '#463228';
    g.beginPath();
    g.moveTo(467,581);
    g.lineTo(467,440);
    g.quadraticCurveTo(467,323,600,321);
    g.quadraticCurveTo(735,323,735,440);
    g.lineTo(735,581);
    g.fill();
    g.strokeStyle = '#826044';
    g.lineWidth = 17;
    g.stroke();
    g.fillStyle = '#1c1010';
    g.beginPath();
    g.moveTo(495,565);
    g.lineTo(495,452);
    g.quadraticCurveTo(495,352,600,349);
    g.quadraticCurveTo(705,352,705,452);
    g.lineTo(705,565);
    g.fill();
    for (let i=0;i<5;i++) {
      const x = 530+i*31;
      const n = rand()*42;
      shape(g,'#b74c23',[[x-17,549],[x-13,509],[x+4,459-n],[x+7,507],[x+25,548]]);
      shape(g,'#f1a646',[[x-10,549],[x+4,488-n],[x+10,527],[x+17,550]]);
    }
    light(g,601,490,290,'#f58c426b');
    light(g,601,543,95,'#fbb24c87');
    for (const x of [220,971]) {
      for (const y of [294,375]) {
        g.fillStyle = '#20150f';
        g.fillRect(x-97,y+34,194,12);
        for (let i=0;i<7;i++) {
          const b = x-85+i*27;
          shape(g,['#4e5830','#782d22','#785133'][i%3],[[b,y+34],[b+1,y+11],[b+5,y+6],[b+5,y-6],[b+13,y-6],[b+13,y+6],[b+20,y+15],[b+20,y+34]]);
          g.fillStyle = '#f0aa6860';
          g.fillRect(b+3,y+13,3,15);
        }
      }
      g.fillStyle = '#d6a36e';
      g.fillRect(x-4,227,9,28);
      shape(g,'#ffe5a2',[[x-6,228],[x-5,216],[x+3,199],[x+8,219],[x+5,229]]);
      light(g,x,219,159,'#ffad596f');
    }
    for (let i=0;i<6500;i++) {
      const x = rand()*1200, y = rand()*760;
      g.fillStyle = i%2?'#10060825':'#ffc18820';
      g.fillRect(x,y,Math.max(1,rand()*7),1);
    }
    const rim = g.createRadialGradient(600,410,160,600,410,705);
    rim.addColorStop(0,'#170b0700');
    rim.addColorStop(1,'#170b07de');
    g.fillStyle = rim;
    g.fillRect(0,0,1200,760);
    return g.canvas;
  }

  return { init:()=>Promise.all([art.atlas,art.tavern,...Object.values(art.backgrounds),
    ...Object.values(art.sprites),...Object.values(art.portraits)].map(load)),
    image:path=>images.get(path), landscape, actorArt, battleFrame, battleMirrored,
    tavernUrl() {
      if (!backgroundUrls.has('tavern')) {
        backgroundUrls.set('tavern',images.get(art.tavern)?.src || tavern().toDataURL());
      }
      return backgroundUrls.get('tavern');
    },
    backgroundUrl(key) {
      if (!backgroundUrls.has(key)) {
        const image = images.get(art.backgrounds[key]);
        backgroundUrls.set(key,image?.src || landscape(key).toDataURL());
      }
      return backgroundUrls.get(key);
    }
  };
})();
