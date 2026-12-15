const YG = window.YG = (() => {
  const vkBridge = window.vkBridge?.isStandalone?.() ? null : window.vkBridge;
  const localSaveKey = 'yg_save';
  const cloudSaveKey = 'save';
  let activeAds = 0;
  let audioMuted = false;

  // Единый Web Audio контекст для звуков обёртки
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function syncAudioState() {
    const shouldMute = document.hidden || activeAds > 0;
    if (shouldMute !== audioMuted) {
      audioMuted = shouldMute;
      const change = shouldMute ? audioCtx.suspend() : audioCtx.resume();
      change.catch(console.warn);
    }
    document.querySelectorAll('audio, video').forEach(el => {
      el.muted = shouldMute;
    });
  }

  document.addEventListener('visibilitychange', syncAudioState);

  async function init() {
    try {
      await vkBridge?.send('VKWebAppInit');
    } catch (e) {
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
    try {
      await vkBridge?.send('VKWebAppStorageSet', { key: cloudSaveKey, value });
    } catch (e) {
      console.warn('VK cloud save failed:', e);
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
      onClose?.();
      return;
    }

    activeAds++;
    try {
      syncAudioState();
      const response = await vkBridge.send('VKWebAppShowNativeAds', { ad_format: adFormat });
      if (response?.result === true) onRewarded?.();
    } catch (e) {
      console.warn('VK ad failed:', e);
    } finally {
      activeAds--;
      syncAudioState();
      onClose?.();
    }
  }

  function showInterstitial(onClose) {
    return showAd('interstitial', onClose);
  }

  function showRewarded(onRewarded, onClose) {
    return showAd('reward', onClose, onRewarded);
  }

  // Простой синтезатор звука (не нужны mp3 файлы, не весит ничего)
  function beep(freq = 440, duration = 0.08) {
    if (document.hidden || activeAds > 0) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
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
    beep
  };
})();
