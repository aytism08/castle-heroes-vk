const YG = window.YG = (() => {
  const local = location.protocol==='file:' ||
    ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  let vkBridge = window.vkBridge?.isStandalone?.() ? null : window.vkBridge;
  const localSaveKey = 'yg_save';
  const cloudSaveKey = 'save';
  let cloudWrites = Promise.resolve();

  async function init() {
    try {
      await vkBridge?.send('VKWebAppInit');
    } catch (e) {
      if (local) vkBridge = null;
      console.warn('VK Bridge init failed:', e);
    }
    return { lang: getLang() };
  }

  function getLang() {
    const lang = new URLSearchParams(window.location.search).get('language') ?? 'ru';
    return ['ru', 'be', 'uk', 'kk'].includes(lang) ? 'ru' : 'en';
  }

  // VKWebAppInit сообщает о запуске. Остальные методы сохранены для вызовов из игры.
  function ready() {}
  function gameplayStart() {}
  function gameplayStop() {}

  async function save(data) {
    const value = JSON.stringify(data);
    try {
      localStorage.setItem(localSaveKey, value);
    } catch (e) {
      console.warn('Local save failed:', e);
    }
    if (vkBridge) {
      cloudWrites = cloudWrites.then(()=>vkBridge.send('VKWebAppStorageSet',{ key:cloudSaveKey, value }))
        .catch(e=>console.warn('VK cloud save failed:',e));
      await cloudWrites;
    }
  }

  async function load(defaultData) {
    try {
      const value = localStorage.getItem(localSaveKey);
      if (value) {
        const local = JSON.parse(value);
        if (local && typeof local === 'object' && !Array.isArray(local)) {
          return { ...defaultData, ...local };
        }
      }
    } catch (e) {
      console.warn('Local load failed:', e);
    }

    try {
      const response = await vkBridge?.send('VKWebAppStorageGet', { keys: [cloudSaveKey] });
      const value = response?.keys?.find(entry => entry.key === cloudSaveKey)?.value;
      if (value) {
        const cloud = JSON.parse(value);
        if (cloud && typeof cloud === 'object' && !Array.isArray(cloud)) {
          return { ...defaultData, ...cloud };
        }
      }
    } catch (e) {
      console.warn('VK cloud load failed:', e);
    }
    return { ...defaultData };
  }

  async function showAd(adFormat, onClose, onRewarded) {
    if (!vkBridge) {
      if (local && adFormat==='reward') {
        await new Promise(resolve=>setTimeout(resolve,1000));
        onRewarded?.();
      }
      onClose?.();
      return;
    }

    try {
      const response = await vkBridge.send('VKWebAppShowNativeAds', { ad_format: adFormat });
      if (response?.result === true) onRewarded?.();
    } catch (e) {
      console.warn('VK ad failed:', e);
    } finally {
      onClose?.();
    }
  }

  function showInterstitial(onClose) {
    return showAd('interstitial', onClose);
  }

  function showRewarded(onRewarded, onClose) {
    return showAd('reward', onClose, onRewarded);
  }

  async function showLeaderboard(waves) {
    const method = 'VKWebAppShowLeaderBoardBox';
    try {
      if (!vkBridge || vkBridge.supports?.(method)===false) return false;
      const result = await vkBridge.send(method,{user_result:waves});
      return result?.success===true;
    } catch {
      return false;
    }
  }

  async function getPlayerName() {
    try {
      if (!vkBridge || vkBridge.supports?.('VKWebAppGetUserInfo')===false) return '';
      const user = await vkBridge.send('VKWebAppGetUserInfo');
      return [user?.first_name,user?.last_name].filter(Boolean).join(' ').slice(0,36);
    } catch {
      return '';
    }
  }

  return {
    init,
    getLang,
    ready,
    gameplayStart,
    gameplayStop,
    save,
    load,
    showInterstitial,
    showRewarded,
    showLeaderboard,
    getPlayerName
  };
})();
