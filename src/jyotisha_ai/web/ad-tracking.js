(function () {
  'use strict';

  let attempts = 0;

  // AdMob's error code (0 internal, 1 invalid request, 2 network, 3 no ad to show, ...) says why an ad did not load.
  function failure(info) {
    if (!info || typeof info !== 'object') return {};
    const out = {};
    if (Number.isInteger(info.code) && info.code >= -1 && info.code < 1000) out.code = info.code;
    if (typeof info.message === 'string' && info.message) out.message = info.message.slice(0, 160);
    return out;
  }

  function report(format, event, info) {
    let device = '';
    try { device = localStorage.getItem('jyotisha.device.v1') || ''; } catch (_error) { /* optional */ }
    fetch('/api/ad-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Jyotisha-Device': device },
      body: JSON.stringify(Object.assign({ format, event }, event === 'failed' ? failure(info) : {})),
      keepalive: true,
    }).catch(function () { /* Analytics must never interrupt the ad flow. */ });
  }

  function setup() {
    const capacitor = window.Capacitor;
    const adMob = capacitor && capacitor.Plugins && capacitor.Plugins.AdMob;
    if (!adMob) {
      if (attempts++ < 20) window.setTimeout(setup, 250);
      return;
    }
    if (adMob.__jyotishaTracking) return;
    adMob.__jyotishaTracking = true;

    function trackRequest(method, format) {
      const original = adMob[method];
      if (typeof original !== 'function') return;
      adMob[method] = function () {
        report(format, 'requested');
        return original.apply(this, arguments);
      };
    }

    trackRequest('showBanner', 'banner');
    trackRequest('showInterstitial', 'interstitial');
    trackRequest('showRewardVideoAd', 'rewarded');

    const callbacks = {
      bannerAdLoaded: ['banner', 'shown'],
      bannerAdFailedToLoad: ['banner', 'failed'],
      interstitialAdShowed: ['interstitial', 'shown'],
      interstitialAdFailedToLoad: ['interstitial', 'failed'],
      interstitialAdFailedToShow: ['interstitial', 'failed'],
      interstitialAdDismissed: ['interstitial', 'dismissed'],
      onRewardedVideoAdShowed: ['rewarded', 'shown'],
      onRewardedVideoAdFailedToLoad: ['rewarded', 'failed'],
      onRewardedVideoAdFailedToShow: ['rewarded', 'failed'],
      onRewardedVideoAdReward: ['rewarded', 'rewarded'],
      onRewardedVideoAdDismissed: ['rewarded', 'dismissed'],
    };
    if (typeof adMob.addListener === 'function') {
      Object.entries(callbacks).forEach(function (entry) {
        const name = entry[0], signal = entry[1];
        try { adMob.addListener(name, function (info) { report(signal[0], signal[1], info); }); }
        catch (_error) { /* Older plugin versions may omit individual callbacks. */ }
      });
    }
  }

  setup();
})();
