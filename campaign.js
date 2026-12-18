const Campaign = (() => {
  const ART = Object.freeze({
    backgrounds: Object.freeze({
      valley:'valley.webp', forest:'assets/bg_forest.webp', lava:'assets/bg_lava.webp',
      citadel:'assets/bg_citadel.webp'
    }),
    atlas:'units.webp',
    tavern:'assets/bg_tavern.webp',
    sprites: Object.freeze({
      crossbow:'assets/unit_crossbow.webp', berserker:'assets/unit_berserker.webp',
      alchemist:'assets/unit_alchemist.webp', spider:'assets/unit_spider.webp',
      lavaImp:'assets/lava_imp.webp', hellhound:'assets/hellhound.webp',
      deathKnight:'assets/death_knight.webp', voidWarlock:'assets/void_warlock.webp',
      goblinChief:'assets/unit_goblin_chief.webp', necromancer:'assets/unit_necromancer.webp',
      golem:'assets/unit_fire_golem.webp', lord:'assets/unit_dark_lord.webp'
    }),
    // Source pose: 1 faces right, -1 faces left. The renderer adapts it to the side in battle.
    spriteFacing: Object.freeze({
      alchemist:1, berserker:1, crossbow:1,
      spider:-1, goblinChief:-1, necromancer:-1, golem:-1, lord:-1,
      lavaImp:-1, hellhound:-1, deathKnight:-1, voidWarlock:-1
    }),
    portraits: Object.freeze({
      general:'assets/portrait_general.webp'
    })
  });
  const units = {
    peasant:           [['Крестьянин с копьём','Peasant with Spear'],34,11,4,1,'#71b748',0],
    knight:            [['Рыцарь-Аскет','Ascetic Knight'],54,16,6,1,'#3385dc',1],
    mage:              [['Маг','Mage'],30,12,5,6,'#9852df',2],
    paladin:           [['Паладин','Paladin'],72,10,3,1,'#edaa32',3],
    bandit:            [['Разбойник','Bandit'],18,5,3,3,'#c53c4d',4],
    goblin:            [['Гоблин-рубака','Goblin Slasher'],22,7,5,1,'#ae522c',5],
    crossbow:          [['Арбалетчик','Crossbowman'],36,14,8,5,'#597b64',4,85,'bolt'],
    berserker:         [['Берсерк','Berserker'],61,20,5,1,'#b94d31',5,105,'ax'],
    alchemist:         [['Алхимик','Alchemist'],40,11,5,4,'#8abb46',2,115,'flask'],
    skeleton:          [['Скелет-воин','Skeleton Warrior'],27,9,4,1,'#d5caa7',1,0,'bone'],
    skeletonArcher:    [['Скелет-лучник','Skeleton Archer'],21,8,5,4,'#c9bd9d',4,0,'bow'],
    spider:            [['Ядовитый паук','Venomous Spider'],20,7,8,1,'#7cb03b',6,0,'spider'],
    lavaImp:           [['Лавовый бес','Lava Imp'],48,13,4,1,'#e96537',5,0,'horn'],
    hellhound:         [['Адская гончая','Hellhound'],25,14,8,1,'#f58a57',6,0,'flame'],
    deathKnight:       [['Рыцарь Смерти','Death Knight'],56,16,5,1,'#b67da9',1,0,'armor'],
    voidWarlock:       [['Лич Бездны','Void Lich'],31,14,5,5,'#c78eeb',7,0,'rune'],
    goblinChief:       [['Вожак Гоблинов','Goblin Chief'],63,13,8,1,'#aebd58',5,0,'crown'],
    necromancer:       [['Некромант','Necromancer'],72,12,6,5,'#9fd186',7,0,'bone'],
    golem:             [['Огненный Голем','Fire Golem'],126,16,4,1,'#f67638',8,0,'flame'],
    lord:              [['Тёмный Властелин','Dark Lord'],148,19,6,3,'#a77adc',8,0,'crown']
  };
  const enemyProfiles = {
    lavaImp:[['Ближний бой','Melee'],['Каменная кожа поглощает 2 урона за удар.','Stone hide absorbs 2 damage per hit.']],
    hellhound:[['Быстрый боец','Skirmisher'],['Высокая скорость помогает первым добраться до героев.','High speed helps it reach the heroes first.']],
    deathKnight:[['Тяжёлый боец','Heavy infantry'],['Чёрные латы поглощают 3 урона за удар.','Black plate absorbs 3 damage per hit.']],
    voidWarlock:[['Дальний бой','Ranged'],['Атакует сферами Бездны с расстояния до 5 клеток.','Casts void orbs from up to 5 tiles away.']]
  };
  const abilities = {
    berserker:{ name:['Сокрушающий удар','Crushing Blow'], description:['150% урона без контратаки. Перезарядка 2 хода.','150% damage with no counterattack. Recharges in 2 turns.'], factor:1.5, noCounter:true, recharge:2 },
    crossbow:{ name:['Точный болт','Precision Bolt'], description:['Игнорирует броню. Шанс крита 45%. Перезарядка 2 хода.','Ignores armor. 45% critical chance. Recharges in 2 turns.'], crit:.45, pierce:true, recharge:2 },
    alchemist:{ name:['Кислотная склянка','Acid Flask'], description:['Дальний бросок, отравляющий цель на 2 хода. Перезарядка 2 хода.','Ranged throw that poisons the target for 2 turns. Recharges in 2 turns.'], poison:true, recharge:2 },
    spider:{ name:['Ядовитый укус','Venomous Bite'], description:['Отравляет цель на 2 хода.','Poisons the target for 2 turns.'], poison:true, recharge:0 },
    goblinChief:{ name:['Рубящий удар','Cleave'], description:['160% урона. Перезарядка 2 хода.','160% damage. Recharges in 2 turns.'], factor:1.6, recharge:2 },
    necromancer:{ name:['Поднятие мёртвых','Raise Dead'], description:['Раз в 2 хода призывает слабого скелета на соседнюю клетку, если живых врагов меньше пяти.','Every 2 turns, summons a weak skeleton on an adjacent tile if fewer than five enemies are alive.'], summon:true, recharge:1 },
    golem:{ name:['Взрыв магмы','Magma Burst'], description:['140% урона всем героям на соседних клетках. Перезарядка 2 хода.','140% damage to all adjacent heroes. Recharges in 2 turns.'], area:true, factor:1.4, recharge:2 },
    lord:{ name:['Тёмная жатва','Dark Harvest'], description:['150% урона. Восстанавливает 50% от снятых HP. Перезарядка 2 хода.','150% damage. Heals for 50% of HP damage dealt. Recharges in 2 turns.'], factor:1.5, drain:true, recharge:2 }
  };
  const rage = ['Боевая ярость: до +45% урона по мере потери HP.','Battle Rage: up to +45% damage as HP falls.'];
  const hires = {
    peasant:20, knight:30, paladin:60, mage:70, crossbow:75, berserker:85, alchemist:85
  };
  const economy = {
    campaignGold:[42,49,59,65,94,73,81,88,96,127,104,112,120,127,166,135,143,151,159,208],
    replayFactor:.8,
    recoveryGold:16,
    recruitmentGold:60,
    campaignUpgradeLimit:3,
    slotGold:[80,155],
    upgrades:{
      attack:{ name:['Закалка клинков','Blade Tempering'], stat:[' к урону отряда',' squad damage'], icon:'⚔', gold:55, step:35, gain:6, bonus:2, legacy:4 },
      armor:{ name:['Укрепление доспехов','Reinforced Armor'], stat:[' к броне отряда',' squad armor'], icon:'◆', gold:50, step:29, gain:2, bonus:1, legacy:1 },
      hp:{ name:['Полевой паёк','Field Rations'], stat:[' к макс. HP отряда',' squad max HP'], icon:'♥', gold:46, step:24, gain:13, bonus:5, legacy:14 },
      speed:{ name:['Лёгкие сапоги','Light Boots'], stat:[' к инициативе и скорости отряда',' squad initiative and speed'], icon:'➤', gold:65, step:32, gain:1, bonus:0, legacy:2 }
    }
  };
  const biomes = [
    ['valley',['Долина у замка','Castle Valley']],
    ['forest',['Мрачный лес','Gloomwood']],
    ['lava',['Выжженные земли','Scorched Lands']],
    ['citadel',['Цитадель Тьмы','Dark Citadel']]
  ];
  // Each encounter lists HP and damage in spawn order.
  const levels = [
    [['Дозорная тропа','Watchman’s Trail'], 'goblin bandit', [[38, 10], [35, 8]]],
    [['Старый мост','Old Bridge'], 'goblin goblin bandit', [[35, 12], [35, 9], [39, 6]]],
    [['Засада у мельницы','Mill Ambush'], 'goblin goblin goblin bandit', [[49, 11], [60, 7], [61, 7], [52, 5]]],
    [['Лагерь разведчиков','Scouts’ Camp'], 'goblin goblin goblin goblin', [[55, 17], [52, 18], [51, 14], [51, 15]]],
    [['Курган вожака','Chief’s Mound'], 'goblinChief bandit goblin bandit goblin', [[96, 21], [54, 6], [53, 10], [52, 7], [35, 9]]],
    [['У кромки тумана','Mist’s Edge'], 'skeleton skeletonArcher spider', [[95, 15], [60, 16], [65, 12]]],
    [['Костяная просека','Bone Glade'], 'skeletonArcher skeleton spider', [[46, 25], [59, 27], [44, 22]]],
    [['Паучье логово','Spider’s Den'], 'spider skeletonArcher skeleton spider', [[55, 18], [57, 20], [69, 21], [55, 18]]],
    [['Забытые могилы','Forgotten Graves'], 'skeleton skeleton spider skeletonArcher', [[57, 21], [57, 21], [46, 18], [48, 19]]],
    [['Склеп некроманта','Necromancer’s Crypt'], 'necromancer skeleton skeletonArcher spider skeleton', [[218, 22], [71, 16], [72, 14], [35, 10], [43, 10]]],
    [['Пепельный тракт','Ashen Road'], 'hellhound lavaImp hellhound lavaImp', [[51, 29], [92, 26], [55, 27], [81, 24]]],
    [['Лавовый брод','Lava Ford'], 'hellhound hellhound lavaImp lavaImp', [[62, 30], [63, 30], [108, 28], [97, 26]]],
    [['Обугленный бастион','Charred Bastion'], 'lavaImp lavaImp hellhound lavaImp', [[114, 29], [100, 29], [65, 33], [94, 27]]],
    [['Огненный разлом','Fire Rift'], 'hellhound lavaImp hellhound lavaImp', [[78, 35], [118, 30], [72, 34], [105, 30]]],
    [['Горнило голема','Golem’s Furnace'], 'golem hellhound lavaImp hellhound lavaImp hellhound', [[222, 31], [49, 27], [106, 25], [57, 25], [68, 21], [40, 19]]],
    [['Врата Цитадели','Citadel Gates'], 'deathKnight deathKnight voidWarlock deathKnight voidWarlock', [[82, 29], [100, 24], [54, 27], [83, 29], [53, 27]]],
    [['Зал теней','Hall of Shadows'], 'deathKnight voidWarlock deathKnight voidWarlock deathKnight', [[132, 23], [73, 25], [108, 25], [77, 24], [137, 22]]],
    [['Чёрный гарнизон','Black Garrison'], 'deathKnight deathKnight voidWarlock deathKnight voidWarlock', [[91, 35], [106, 29], [64, 32], [92, 34], [64, 32]]],
    [['Последняя стража','Final Watch'], 'deathKnight deathKnight deathKnight voidWarlock voidWarlock', [[133, 25], [111, 30], [114, 31], [70, 29], [70, 29]]],
    [['Трон Властелина','The Lord’s Throne'], 'lord deathKnight voidWarlock deathKnight deathKnight voidWarlock', [[319, 25], [109, 17], [55, 17], [93, 24], [99, 25], [54, 17]]]
  ];
  const castleUnlocked = isGreatest=>isGreatest===true;
  const campaignCrystalReward = (level,isGreatest)=>level===20 && !castleUnlocked(isGreatest) ? 25 : 0;
  function resolveQuickBattle(step) {
    // Bound stalemates so a background battle cannot block the campaign map.
    for (let actions=0;actions<4096;actions++) {
      const result = step();
      if (result!==null) return result;
    }
    return false;
  }
  const general = ['Генерал Вальтер','General Walter'];
  const dialogs = {
    1:[
      ['lord','Ваши жалкие стены падут, смертные! Мои орды уже у порога, и никто не доживёт до рассвета!','Your wretched walls will fall, mortals! My hordes are at your gates, and none of you will live to see dawn!'],
      ['general','Плевал я на твои угрозы, порождение тьмы! Бойцы, зачистим долину от его разведки и покажем, чего стоит сталь Замка!','Spare me your threats, spawn of darkness! Soldiers, drive his scouts from the valley and show him what Castle steel can do!']
    ],
    5:[['goblinChief','Вам не пройти дальше, людишки! Ваши земли теперь наши!','You go no further, puny humans! Your lands are ours now!']],
    6:[['general','Дальше тропа уходит в проклятый лес... Держите строй, мертвецы поднимаются из тумана!','The trail leads into the cursed woods… Hold formation! The dead are rising from the mist!']],
    10:[['necromancer','Свежая кровь для моей армии костей! Вставайте, слуги!','Fresh blood for my army of bones! Rise, servants!']],
    11:[['general','Земля горит под ногами, но назад дороги нет. Мы почти у логова этой твари!','The ground burns beneath us, but there’s no turning back. We’re nearly at the creature’s lair!']],
    15:[['golem','ВСЁ СГОРИТ В ПЕПЛЕ!','ALL WILL BURN TO ASH!']],
    16:[['general','Вот и Цитадель Тьмы. Один последний штурм — и мы прикончим Властелина в его же троном зале!','There’s the Dark Citadel. One last assault, and we’ll finish the Lord in his own throne room!']],
    20:[['lord','Вы добрались до трона, глупцы? Здесь ваш путь и оборвётся!','You reached the throne, fools? Your journey ends here!']],
    finale:[['general','Мы сделали это! Цитадель пала, а королевство спасено!','We did it! The Citadel has fallen, and the kingdom is saved!']]
  };
  const castle = {
    treasury:[['Казначейство','Treasury'],['+10% золота за победы за уровень.','+10% victory gold per rank.'],'◈'],
    barracks:[['Казармы','Barracks'],['+5% к максимальному здоровью героев за уровень.','+5% hero maximum HP per rank.'],'♥'],
    armory:[['Оружейная','Armory'],['+5% к урону героев за уровень.','+5% hero damage per rank.'],'⚔'],
    tactics:[['Тактический штаб','War Council'],['+1 к скорости и инициативе героев за уровень.','+1 hero speed and initiative per rank.'],'➤'],
    tavernLinks:[['Связи в таверне','Tavern Contacts'],['Скидка 5% на покупки и найм за уровень.','5% off tavern goods and recruits per rank.'],'✦']
  };
  const bossModifiers = [
    {name:['Ярость: +30% урона','Fury: +30% damage'], attack:1.3},
    {name:['Панцирь: +40% ХП','Carapace: +40% HP'], hp:1.4},
    {name:['Спешка: +3 к скорости','Haste: +3 speed'], speed:3}
  ];
  const rivals = [
    [65,'Морвен Пепельный','Morwen Ashborn'],[58,'Вейра Златощит','Veyra Goldshield'],
    [53,'Торвин Кремень','Thorvin Flint'],[49,'Селена Лунный Лук','Selene Moonbow'],
    [44,'Рагнар Костолом','Ragnar Bonebreaker'],[39,'Лиора Тихая','Liora the Quiet'],
    [35,'Бран Каменный Кулак','Bran Stonefist'],[31,'Мира Искра','Mira Spark'],
    [27,'Дорн Буревестник','Dorn Stormwing'],[23,'Эйра Серебряный Клинок','Eira Silverblade'],
    [19,'Хельг Ворон','Helg Raven'],[15,'Тильда Мох','Tilda Moss'],
    [12,'Орин Фонарь','Orin Lantern'],[8,'Рута Вереск','Ruta Heather'],
    [5,'Пип Медная Монета','Pip Coppercoin']
  ];
  const labels = {
    defeat:['Поражение','Defeat'],
    defeatAdvice:[
      'Переигрывайте уровни за золото или используйте «Второй шанс»: отряд вернётся с 60% HP, враги восстановят половину потерянного HP.',
      'Replay levels for gold or use Second Chance: your squad returns with 60% HP and surviving foes recover half their lost HP.'
    ],
    defeatReplayAdvice:[
      'Переигрывайте пройденные уровни для фарма золота на новых бойцов.',
      'Replay cleared levels to earn gold for new recruits.'
    ],
    runReviveAdvice:[
      '«Второй шанс» возвращает отряд с 60% HP. Выжившие враги восстановят половину потерянного HP.',
      'Second Chance revives your squad with 60% HP. Surviving foes recover half their lost HP.'
    ],
    farmAdvice:[
      'Переигрывайте пройденные уровни на Карте Кампании вручную или через Быстрый бой. Золото за победы пригодится для найма и прокачки.',
      'Replay cleared levels on the Campaign Map manually or with Quick Battle. Spend the gold from victories on recruits and upgrades.'
    ],
    toTavern:['В Таверну','To the Tavern'],
    secondChance:['Второй шанс: воскресить отряд (Реклама)','Second chance: revive squad (Ad)'],
    crystals:['Кристаллы','Crystals'],
    hireSection:['Герои для найма','Heroes for Hire'],
    gearSection:['Снаряжение и тренировки','Gear and Training'],
    upgradeRank:['Уровень','Rank'],
    betterOffer:['Выгодное предложение','Special Offer'],
    allHired:['Все герои уже наняты.','All heroes have been recruited.'],
    castle:['Улучшения Замка','Castle Upgrades'],
    upgrade:['Улучшить','Upgrade'],
    maxRank:['Максимальный уровень','Max Rank'],
    endless:['Бесконечный режим','Endless Mode'],
    endgameLocked:['Пройдите 20-й уровень кампании, чтобы открыть','Complete campaign level 20 to unlock'],
    bestWave:['Рекорд волн','Wave Record'],
    wave:['Волна','Wave'],
    waveCleared:['Волна пройдена','Wave Cleared'],
    clearedWaves:['Пройдено волн','Waves Cleared'],
    nextWave:['Следующая волна','Next Wave'],
    miniTavern:['Мини-таверна','Mini Tavern'],
    backToRun:['Назад к забегу','Back to Run'],
    finishRun:['Завершить забег','End Run'],
    runResults:['Итоги забега','Run Results'],
    doubleCrystals:['Удвоить кристаллы x2 (Реклама)','Double Crystals x2 (Ad)'],
    collectCrystals:['Забрать кристаллы','Claim Crystals'],
    needLiving:['Добавьте в отряд живого героя, чтобы продолжить.','Add a living hero to the squad to continue.'],
    hireInTavern:['Нанять героев в Таверне','Recruit Heroes at the Tavern'],
    recruitmentAd:['Получить золото на найм (Реклама)','Get Gold for Recruitment (Ad)'],
    rotateDevice:['Поверните устройство горизонтально для игры','Rotate your device to landscape to play'],
    casualties:['Павшие бойцы','Fallen heroes'],
    ranking:['Рейтинг','Leaderboard'],
    localRanking:['Локальный рейтинг','Local Leaderboard'],
    rank:['Место','Rank'],
    player:['Игрок','Player'],
    heroNick:['Аскет','Ascetic'],
    nickname:['Ваш ник','Your Nickname'],
    saveNickname:['Сохранить ник','Save Nickname'],
    awardedCrystals:['Получено кристаллов','Crystals Earned'],
    greatest:["★ Величайший ★", "★ The Greatest ★"],
    summoned:["Призыв!", "Summoned!"],
    poisoned:["Яд!", "Poison!"],
    level:["Уровень ", "Level "],
    bossBanner:["БОСС УРОВНЯ", "LEVEL BOSS"],
    gold:["Золото ", "Gold "],
    campaignMap:["На карту кампании", "Campaign Map"],
    mainMenu:["В главное меню", "Main Menu"],
    returnToCampaign:["Карта Кампании", "Campaign Map"],
    boss:["Босс уровня", "Level Boss"],
    locked:["Закрыт", "Locked"],
    fightLevel:["В бой (Уровень ", "Fight (Level "],
    slot:["Слот ", "Slot "],
    adSlot:["Открыть за рекламу", "Unlock with an Ad"],
    squadSlot:["Слот отряда ", "Squad slot "],
    emptySlot:["Пустой слот", "Empty slot"],
    refreshStock:["Обновить ассортимент (Реклама)", "Refresh Stock (Ad)"],
    backToMap:["Назад на карту", "Back to Map"],
    victory:["Победа!", "Victory!"],
    doubleReward:["Удвоить награду x2 (Реклама)", "Double Reward x2 (Ad)"],
    adIncomplete:["Реклама не завершена. Можно забрать базовую награду.", "The ad did not finish. You can still claim the base reward."],
    claimReward:["Забрать и на карту", "Claim and Return to Map"],
    continue:["Продолжить", "Continue"],
    toBattle:["В бой!", "To Battle!"],
    next:["Далее", "Next"],
    skip:["Пропустить", "Skip"],
    triumph:["Победа! Кампания пройдена.", "Victory! Campaign complete."],
    titleGranted:["Вам присвоено звание: Величайший!", "You have earned the title: The Greatest!"],
    autoBattle:['⚔ Автобой (x2)','⚔ Auto Battle (x2)'],
    autoActive:['АВТО (x2)','AUTO (x2)'],
    autoConfirm:['Передать управление отрядом искусственному интеллекту с ускорением x2 до конца этого боя за просмотр рекламы?','Let the AI control your squad at 2× speed for the rest of this battle after watching an ad?'],
    autoEnable:['Включить (Реклама)','Enable (Ad)'],
    cancel:['Отмена','Cancel'],
    quickBattle:['Быстрый бой (Реклама)','Quick Battle (Ad)'],
    quickBattleHint:[
      'После рекламы ИИ проведёт бой вашим отрядом. Павшие бойцы выбывают. При поражении их можно вернуть «Вторым шансом».',
      'After the ad, the AI fights with your squad. Fallen heroes are lost unless revived with Second Chance after a defeat.'
    ],
    quickForecast:['Шанс победы','Win chance'],
    quickForecastPending:['Считаем шанс победы…','Calculating win chance…'],
    quickForecastDetails:['Прогноз по 50 тренировочным боям','Estimate from 50 practice battles'],
    adNotCompleted:['Просмотр рекламы не завершён.','The ad was not completed.'],
    titleBonus:["Все герои получают +10% к урону и HP.", "All heroes gain +10% damage and HP."],
  };
  const mapPositions = [
    [104,79],[273,94],[459,73],[660,90],[874,69],
    [849,177],[689,181],[501,163],[304,187],[116,167],
    [129,276],[312,266],[486,288],[683,260],[877,274],
    [854,367],[665,354],[474,379],[286,359],[116,376]
  ];
  const regionLabels = [[33,7],[63,29],[35,52],[62,77]];
  const paintedMaps = new Map();

  function paintMap(portrait=false) {
    if (paintedMaps.has(portrait)) return paintedMaps.get(portrait);
    const canvas = document.createElement('canvas');
    const width = canvas.width = 1000;
    const height = canvas.height = 420;
    const g = canvas.getContext('2d');
    let seed = 8941;
    const roll = () => (seed = seed*16807%2147483647)/2147483647;
    const palettes = [[105,126,63],[42,77,69],[125,71,51],[62,48,77]];
    const boundary = (x,i)=>[119,215,319][i]+Math.sin(x*.009+i*1.8)*14+(x-500)*.024;
    const paper = g.createImageData(width,height);
    for (let y=0;y<height;y++) {
      for (let x=0;x<width;x++) {
        const waves = Math.sin(x*.019+y*.029)*Math.cos(x*.011-y*.032);
        const relief = waves*10+Math.sin(y*.107+x*.024)*2;
        const contour = Math.floor((waves+1)*20)%4===0 ? -4 : 0;
        const grain = (roll()-.5)*19;
        const shade = relief+contour+grain+7-Math.hypot((x-470)/670,(y-185)/285)*13;
        const index = (y*width+x)*4;
        for (let c=0;c<3;c++) {
          let color = palettes[0][c];
          for (let i=0;i<3;i++) {
            const mix = Math.max(0,Math.min(1,(y-boundary(x,i)+23)/46));
            color += (palettes[i+1][c]-palettes[i][c])*mix*mix*(3-2*mix);
          }
          paper.data[index+c] = color+shade;
        }
        paper.data[index+3] = 255;
      }
    }
    g.putImageData(paper,0,0);

    function polygon(color,points) {
      g.beginPath();
      points.forEach(([x,y])=>g.lineTo(x,y));
      g.closePath();
      g.fillStyle = color;
      g.fill();
    }
    function terrainSymbol(x,y,draw) {
      g.save();
      g.translate(x,y);
      if (portrait) g.scale(2.6,.78);
      g.translate(-x,-y);
      draw();
      g.restore();
    }
    function glow(x,y,rx,ry,color) {
      g.save();
      g.translate(x,y);
      g.scale(rx,ry);
      const mist = g.createRadialGradient(0,0,0,0,0,1);
      mist.addColorStop(0,color);
      mist.addColorStop(1,'transparent');
      g.fillStyle = mist;
      g.fillRect(-1,-1,2,2);
      g.restore();
    }
    function river(color,weight) {
      g.beginPath();
      g.moveTo(0,41);
      g.bezierCurveTo(126,4,135,117,253,112);
      g.bezierCurveTo(346,113,393,96,463,116);
      g.bezierCurveTo(584,149,630,99,721,129);
      g.bezierCurveTo(844,173,902,90,1000,123);
      g.strokeStyle = color;
      g.lineWidth = weight;
      g.stroke();
    }
    river('#2b4a3d',19);
    river('#547f78',13);
    river('#83a59880',2);

    for (let i=0;i<(portrait?36:74);i++) {
      const spacing = portrait?28:14;
      const x = i*spacing+roll()*spacing;
      const y = boundary(x,1)+5+roll()*34;
      const h = 7+roll()*28;
      const w = h*(.56+roll()*.45);
      terrainSymbol(x,y,()=>{
        polygon('#3b3435',[[x-w,y],[x-2,y-h],[x+w,y+4]]);
        polygon('#8b6a59',[[x-w,y],[x-2,y-h],[x-1,y-h*.24]]);
        polygon('#ad8e70',[[x-2,y-h],[x+w*.38,y-h*.43],[x+1,y-h*.59],[x-w*.33,y-h*.48]]);
      });
    }
    const trees = [];
    for (let i=0;i<(portrait?330:510);i++) {
      const x = roll()*1000;
      const y = 12+roll()*190;
      const forest = y>boundary(x,0)+3 && y<boundary(x,1)-8;
      if (!forest && (y>94 || roll()>.24)) continue;
      if (mapPositions.some(([px,py])=>Math.hypot((x-px)*.58,y-py)<17)) continue;
      trees.push([x,y,4+roll()*(forest?18:11),forest]);
    }
    trees.sort((a,b)=>a[1]-b[1]).forEach(([x,y,h,forest])=>terrainSymbol(x,y,()=>{
      g.fillStyle = '#363b2c';
      g.fillRect(x-1,y-h*.33,2,h*.42);
      for (let layer=0;layer<3;layer++) {
        const tip = y-h+layer*h*.22;
        const w = h*(.18+layer*.075);
        polygon(forest?'#233e35':'#53613b',[[x,tip],[x-w,tip+h*.48],[x+w,tip+h*.43]]);
        polygon(forest?'#476751':'#7d884d',[[x,tip],[x-w,tip+h*.48],[x,tip+h*.39]]);
      }
    }));
    for (let i=0;i<(portrait?20:39);i++) {
      const spacing = portrait?49:25;
      const x = 20+i*spacing+roll()*22;
      const y = boundary(x,2)+10+roll()*47;
      const h = 6+roll()*21;
      terrainSymbol(x,y,()=>{
        polygon('#353040',[[x-16,y],[x-10,y-h*.4],[x-3,y-h],[x+8,y-h*.55],[x+16,y+2]]);
        polygon('#615363',[[x-16,y],[x-3,y-h],[x+1,y-h*.4],[x-3,y]]);
      });
    }
    g.lineCap = 'round';
    for (let i=0;i<8;i++) {
      const x = 40+i*135+roll()*55;
      const y = boundary(x,2)-32;
      for (const [color,size] of [['#6c3630',8],['#d97848',3],['#f5be73',1]]) {
        g.beginPath();
        g.moveTo(x-31,y-10);
        g.lineTo(x-9,y);
        g.lineTo(x+5,y-3);
        g.lineTo(x+23,y+10);
        g.strokeStyle = color;
        g.lineWidth = size;
        g.stroke();
      }
    }
    for (let band=0;band<3;band++) {
      for (let i=0;i<15;i++) {
        const x = i*73+roll()*55;
        glow(x,boundary(x,band)+roll()*13-6,49+roll()*76,12+roll()*15,
          ['#c0c7a347','#d7c3a72d','#caa4b93b'][band]);
      }
    }
    const art = canvas.toDataURL();
    paintedMaps.set(portrait,art);
    return art;
  }

  function drawMap(map,translate) {
    map.style.setProperty('--map-terrain','url("'+paintMap()+'")');
    map.style.setProperty('--map-terrain-portrait','url("'+paintMap(true)+'")');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 1000 420');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    svg.classList.add('map-route');
    const road = mapPositions.reduce((d,[x,y],i)=>{
      if (!i) return 'M '+x+' '+y;
      const [px,py] = mapPositions[i-1];
      const mid = (x+px)/2;
      if (Math.floor(i/5)!==Math.floor((i-1)/5)) {
        const side = x>500?965:35;
        return d+' C '+side+' '+(py+6)+' '+side+' '+(y-10)+' '+x+' '+y;
      }
      const sway = i%2 ? 16 : -17;
      return d+' C '+mid+' '+(py+sway)+' '+mid+' '+(y-sway)+' '+x+' '+y;
    },'');
    for (const layer of ['bank','edge','dirt','wear','gravel']) {
      const path = document.createElementNS(ns,'path');
      path.setAttribute('d',road);
      path.setAttribute('class','road-'+layer);
      path.setAttribute('vector-effect','non-scaling-stroke');
      svg.append(path);
    }
    map.append(svg);
    for (const [i,[,name]] of biomes.entries()) {
      const label = document.createElement('span');
      label.className = 'map-region-name';
      label.textContent = translate(...name);
      const [x,y] = regionLabels[i];
      label.style.left = x+'%';
      label.style.top = y+'%';
      map.append(label);
      const [bx,by] = mapPositions[i*5+4];
      const tower = document.createElementNS(ns,'svg');
      tower.classList.add('map-landmark');
      tower.setAttribute('viewBox','0 0 80 80');
      tower.setAttribute('aria-hidden','true');
      tower.style.left = bx/10+'%';
      tower.style.top = by/4.2+'%';
      tower.style.setProperty('--tower-banner',['#a3ad54','#789997','#e89146','#ba8ac4'][i]);
      const walls = document.createElementNS(ns,'path');
      walls.setAttribute('class','tower-walls');
      walls.setAttribute('d','M5 77L9 48L5 43V32H11V38H17V32H23V43L20 48V52H26V28L22 23V11H29V17H36V11H44V17H51V11H58V23L54 28V52H60V48L57 43V32H63V38H69V32H75V43L71 48L75 77Z');
      const flags = document.createElementNS(ns,'path');
      flags.setAttribute('class','tower-banner');
      flags.setAttribute('d','M41 11V1L64 5L58 10Z M34 26H46V53L40 48L34 53Z M13 50H18V59H13Z M62 50H67V59H62Z');
      tower.append(walls,flags);
      map.append(tower);
    }
    return mapPositions;
  }

  return { ART, labels, castle, bossModifiers, rivals, drawMap, units, enemyProfiles, hires, abilities, rage, economy, biomes, levels,
    castleUnlocked, campaignCrystalReward, resolveQuickBattle, general, dialogs };
})();
