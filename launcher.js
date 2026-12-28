(function () {
  var docRoot = document.documentElement;
  var header = document.getElementById('header');
  var content = document.getElementById('content');
  var footer = document.getElementById('footer');
  var toastNode = document.getElementById('toast');
  var glasshouse = window.Glasshouse;
  var isDemo = !glasshouse && window.location.pathname.indexOf('/home/launcher/') !== 0 &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '');
  var supportsScrollOptions = 'scrollBehavior' in docRoot.style;
  var apps = [];
  var inputs = [];
  var channels = [];
  var SETTINGS_KEY = 'mcm.settings';
  var HOME_APP_LIMIT = 12;
  var RECOMMENDED_COUNT = 5;
  var TONES = 6;
  var state = {
    view: 'home',
    overlay: '',
    search: '',
    covered: false,
    weather: null,
    forecast: null,
    okDown: null,             /* OK held on a Home app tile: { node, at, menu } */
    menuAppId: '',
    moveId: '',
    battery: { level: null, step: '', source: '', at: 0, tried: 0, busy: false, report: [] },
    content: [],
    contentTried: 0,
    contentBusy: false,
    contentNote: 'Not read yet',
    lg: { query: '', busy: false, results: [], note: '' },
    weatherAt: 0,
    weatherTried: 0,
    weatherBusy: false,
    weatherError: '',
    weatherRequest: 0,
    pageHidden: false,
    currentFocus: null,
    focusAuto: false,
    heroId: '',
    heroTimer: null,
    alerts: { catalogue: '', storage: '' },
    toastTimer: null,
    clockTimer: null,
    lastAppId: null,
    retryTimer: null,
    catalogueRequest: 0,
    catalogueReady: false,    /* a fresh catalogue has arrived since the launcher was last uncovered */
    homeFocusPending: true,   /* Home just opened: Simple layout focuses the pinned device (or the last-used app) */
    channelsRequest: 0,
    storageReady: true,
    saving: false,
    savePending: false,
    theme: 'day',
    occasion: null,           /* today's occasion from js/occasions.js pick(), or null */
    occasionShown: '',        /* the occasion whose artwork is in the page */
    occasionIcon: '',
    previewDate: '',          /* Settings → Preview a date: 'YYYY-M-D' (not saved), '' = today */
    birthdayDraft: null,      /* the Birthdays screen's form */
    birthdayRemove: -1,       /* index of the saved birthday whose × was pressed once */
    booting: true,
    settings: null
  };
  var defaults = {
    favorites: [],
    appOrder: [],
    recent: [],
    followers: {},
    hiddenInputs: {},
    showHiddenInputs: false,
    showUnusedInputs: false,
    showApps: true,
    showInputs: true,
    showRecent: true,
    defaultLanding: 'home',
    featured: '',
    animations: true,
    density: 'comfortable',
    theme: 'auto',
    holiday: 'auto',          /* Holiday theme: 'auto' (1–26 December), 'on' or 'off' */
    /* Occasions (js/occasions.js): the other holidays and birthdays */
    occasions: 'auto',        /* 'auto' or 'off' (Christmas still follows holiday) */
    occasionsOff: [],         /* holiday ids to skip, e.g. ['halloween'] */
    birthdays: [],            /* [{ name, month (1–12), day, mode: 'theme' | 'greeting', countdown: true }] */
    layout: 'full',
    /* Show on Home (Settings): each maps to a class on <html>; "animations" is Background motion */
    showClock: true,
    showWeather: true,
    clock24: true,
    showCounts: true,
    showBattery: true,        /* Show on Home → Remote battery: on/off */
    showDevices: true,        /* Show on Home → Connected devices (Simple layout's bottom row) */
    simpleOrder: 'devices',   /* Simple layout's bottom row: 'devices' first, or 'apps' first */
    pinnedDevice: '',         /* the pinned device's title ('' = none). Kept by name, never by id:
                                 Glasshouse ids can change when a device renames itself over HDMI-CEC. */
    followSun: true,          /* Auto palette: Morning from sunrise, Night from sunset (needs a weather location) */
    sunTimes: null,           /* last known { rise, set } in minutes after midnight, so the palette is right at start-up */
    inputUsed: {},            /* input id → when it was last opened (for Recent inputs on Home) */
    homeHidden: [],           /* apps hidden from the Home Apps row (still in All apps) */
    remoteBattery: 'always',  /* when it shows: 'always', or 'low' (under 20%) */         /* Settings → App and input count: the counts chip at the top right */            /* Settings → 24-hour clock; off shows 12-hour time with AM/PM */
    /* Recommended from the cards apps put on LG's Home; LG search for films and series */
    showContent: true,
    cardArt: 'media',         /* Recommended cards: 'media' (each title's artwork) or 'default' (the reference's card art) */
    lgSearch: false,
    /* Weather (Open-Meteo): the city as typed, the place it resolved to, and units */
    weatherCity: '',
    weatherPlace: null,
    tempUnit: 'c'
  };
  /* Palette by time of day (Theme: Auto) */
  var MORNING_STARTS = 5;
  var AFTERNOON_STARTS = 12;
  var NIGHT_STARTS = 19;
  var THEMES = ['auto', 'morning', 'afternoon', 'night'];
  /* Holiday theme (Settings → Holiday theme: Auto): replaces the time-of-day
     palette from HOLIDAY_FROM to HOLIDAY_TO (months count from 0). */
  var HOLIDAY_MODES = ['auto', 'on', 'off'];
  var HOLIDAY_FROM = { month: 11, day: 1 };    /* 1 December */
  var HOLIDAY_TO = { month: 11, day: 26 };     /* 26 December */
  /* Occasions: the other holidays and birthdays (js/occasions.js). Settings → Birthdays. */
  var OCCASIONS = window.mcmOccasions || null;
  var BIRTHDAY_NAME_MAX = 24;
  var MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'];
  var CLOCK_TICK = 15000;
  /* Weather from Open-Meteo (free, no account or key). Refreshed from the clock
     tick, never by its own timer, and only while Home is visible. */
  var GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  var FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
  var WEATHER_REFRESH = 30 * 60 * 1000;
  var WEATHER_RETRY = 5 * 60 * 1000;
  var WEATHER_TIMEOUT = 10000;
  var WEATHER_STALE = 3 * 60 * 60 * 1000;
  /* webOS system services, called through PalmServiceBridge (present in
     launcher pages, but not part of the documented Glasshouse launcher API;
     see README). Each list is tried in order, for older and newer webOS. */
  var LUNA_CONTENTS = ['luna://com.webos.service.applicationmanager/getAllContents', 'luna://com.webos.applicationManager/getAllContents'];
  var LUNA_LAUNCH = ['luna://com.webos.service.applicationmanager/launch', 'luna://com.webos.applicationManager/launch'];
  var LUNA_SEARCH = 'luna://com.webos.service.nlpmanager/search';
  var LUNA_SDX = 'luna://com.webos.service.sdx/send';
  var LUNA_TIMEOUT = 10000;          /* checked on the clock tick */
  var CONTENT_REFRESH = 10 * 60 * 1000;
  var CONTENT_PER_APP = 12;
  var CONTENT_SHOWN = 12;
  var MAX_IMAGE_W = 1920;
  var MAX_IMAGE_H = 1080;
  var demoApps = [
    { id: 'demo-cinema', title: 'Cinema', folder: false },
    { id: 'demo-library', title: 'Library', folder: false },
    { id: 'demo-music', title: 'Sound', folder: false },
    { id: 'demo-news', title: 'Newsroom', folder: false },
    { id: 'demo-kids', title: 'Playtime', folder: false },
    { id: 'demo-sport', title: 'Arena', folder: false },
    { id: 'demo-photos', title: 'Photos', folder: false },
    { id: 'demo-hidden', title: 'Promotions', folder: false, hidden: true },
    { id: 'demo-archive', title: 'Archive', folder: true },
    { id: 'demo-gallery', title: 'Gallery', folder: true }
  ];
  var demoInputs = [
    { id: 'demo-tv', title: 'Live TV', tuner: true, unused: false },
    { id: 'demo-hdmi-1', title: 'Console', port: 1, unused: false },
    { id: 'demo-hdmi-2', title: 'HDMI 2', port: 2, unused: true },
    { id: 'demo-hdmi-3', title: 'Receiver', port: 3, unused: false }
  ];
  var ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"></path></svg>';
  var ICON_ALERT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3l10 18H2z"></path><path d="M12 10v5"></path><path d="M12 18v.5"></path></svg>';

  function copyDefaults() {
    var result = {};
    var key;
    for (key in defaults) {
      if (Object.prototype.hasOwnProperty.call(defaults, key)) {
        result[key] = defaults[key] && typeof defaults[key] === 'object' ?
          (Object.prototype.toString.call(defaults[key]) === '[object Array]' ? [] : {}) : defaults[key];
      }
    }
    return result;
  }

  function safeText(value) {
    return String(value === null || typeof value === 'undefined' ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isArray(value) {
    return Object.prototype.toString.call(value) === '[object Array]';
  }

  function parseSaved(value) {
    var parsed = value;
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch (ignore) {
        parsed = null;
      }
    }
    if (!parsed || typeof parsed !== 'object') {
      return copyDefaults();
    }
    var result = copyDefaults();
    var key;
    for (key in defaults) {
      if (Object.prototype.hasOwnProperty.call(defaults, key) &&
          Object.prototype.hasOwnProperty.call(parsed, key) &&
          typeof parsed[key] === typeof defaults[key]) {
        result[key] = parsed[key];
      }
    }
    if (!isArray(result.favorites)) {
      result.favorites = [];
    }
    if (!isArray(result.appOrder)) {
      result.appOrder = [];
    }
    if (!isArray(result.recent)) {
      result.recent = [];
    }
    if (!result.followers || typeof result.followers !== 'object' || isArray(result.followers)) {
      result.followers = {};
    }
    if (!result.hiddenInputs || typeof result.hiddenInputs !== 'object') {
      result.hiddenInputs = {};
    }
    if (['home', 'apps', 'inputs'].indexOf(result.defaultLanding) < 0) {
      result.defaultLanding = defaults.defaultLanding;
    }
    if (['comfortable', 'compact'].indexOf(result.density) < 0) {
      result.density = defaults.density;
    }
    if (!result.inputUsed || typeof result.inputUsed !== 'object' || isArray(result.inputUsed)) {
      result.inputUsed = {};
    }
    if (!isArray(result.homeHidden)) {
      result.homeHidden = [];
    }
    if (!result.sunTimes || typeof result.sunTimes.rise !== 'number' || typeof result.sunTimes.set !== 'number') {
      result.sunTimes = null;
    }
    if (result.remoteBattery === 'off') {
      result.showBattery = false;              /* the old Off choice is now the switch */
      result.remoteBattery = defaults.remoteBattery;
    }
    if (['always', 'low'].indexOf(result.remoteBattery) < 0) {
      result.remoteBattery = defaults.remoteBattery;
    }
    if (['media', 'default'].indexOf(result.cardArt) < 0) {
      result.cardArt = defaults.cardArt;
    }
    if (['devices', 'apps'].indexOf(result.simpleOrder) < 0) {
      result.simpleOrder = defaults.simpleOrder;
    }
    if (['full', 'simple'].indexOf(result.layout) < 0) {
      result.layout = defaults.layout;
    }
    if (result.theme === 'day') {
      result.theme = 'afternoon';   /* the old day palette is the afternoon one */
    }
    if (THEMES.indexOf(result.theme) < 0) {
      result.theme = defaults.theme;
    }
    if (HOLIDAY_MODES.indexOf(result.holiday) < 0) {
      result.holiday = defaults.holiday;
    }
    if (['auto', 'off'].indexOf(result.occasions) < 0) {
      result.occasions = defaults.occasions;
    }
    result.occasionsOff = isArray(result.occasionsOff) ? result.occasionsOff.filter(function (id) {
      return typeof id === 'string';
    }) : [];
    result.birthdays = cleanBirthdays(result.birthdays);
    if (['c', 'f'].indexOf(result.tempUnit) < 0) {
      result.tempUnit = defaults.tempUnit;
    }
    var place = result.weatherPlace;
    if (!place || typeof place !== 'object' || typeof place.lat !== 'number' || typeof place.lon !== 'number' ||
        typeof place.name !== 'string') {
      result.weatherPlace = null;
    }
    return result;
  }

  /* Saved birthdays: keep only well-formed entries */
  function cleanBirthdays(list) {
    var result = [];
    var i;
    var b;
    var name;
    if (!isArray(list)) {
      return result;
    }
    for (i = 0; i < list.length; i += 1) {
      b = list[i];
      if (!b || typeof b !== 'object') {
        continue;
      }
      name = String(b.name || '').replace(/^\s+|\s+$/g, '').substr(0, BIRTHDAY_NAME_MAX);
      if (!name || !(b.month >= 1 && b.month <= 12) || !(b.day >= 1 && b.day <= daysInMonth(b.month))) {
        continue;
      }
      result.push({ name: name, month: Math.floor(b.month), day: Math.floor(b.day),
        mode: b.mode === 'greeting' ? 'greeting' : 'theme', countdown: b.countdown !== false });
    }
    return result;
  }

  /* Days in a month (1–12); February allows the 29th */
  function daysInMonth(month) {
    return [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] || 31;
  }

  function loadSettings(callback) {
    if (glasshouse && glasshouse.storage && typeof glasshouse.storage.get === 'function') {
      try {
        glasshouse.storage.get(SETTINGS_KEY, function (err, value) {
          if (err) {
            state.storageReady = false;
            state.alerts.storage = 'Settings won’t be saved';
            showToast('Saved settings could not be loaded.');
          }
          state.settings = parseSaved(value);
          callback();
        });
      } catch (error) {
        state.storageReady = false;
        state.alerts.storage = 'Settings won’t be saved';
        state.settings = copyDefaults();
        showToast('Saved settings could not be loaded.');
        callback();
      }
      return;
    }
    if (isDemo) {
      try {
        state.settings = parseSaved(window.localStorage.getItem(SETTINGS_KEY));
      } catch (ignore) {
        state.settings = copyDefaults();
      }
    } else {
      state.settings = copyDefaults();
    }
    callback();
  }

  function saveSettings() {
    if (!state.settings) {
      return;
    }
    if (glasshouse && glasshouse.storage && typeof glasshouse.storage.set === 'function') {
      if (!state.storageReady) {
        showToast('Settings were not saved because storage could not be loaded.');
        return;
      }
      state.savePending = true;
      flushSettings();
    } else if (isDemo) {
      try {
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
      } catch (error) {
        showToast('Browser storage is unavailable.');
      }
    } else {
      showToast('Glasshouse storage is unavailable; settings will not persist.');
    }
  }

  function flushSettings() {
    if (state.saving || !state.savePending) {
      return;
    }
    state.savePending = false;
    state.saving = true;
    var value = JSON.parse(JSON.stringify(state.settings));
    try {
      glasshouse.storage.set(SETTINGS_KEY, value, function (err) {
        state.saving = false;
        if (err) {
          showToast('Settings could not be saved.');
        }
        flushSettings();
      });
    } catch (error) {
      state.saving = false;
      showToast('Settings could not be saved.');
    }
  }

  function showToast(message) {
    toastNode.innerHTML = safeText(message);
    if (state.covered) {
      if (window.console && console.warn) {
        console.warn(message);
      }
      return;
    }
    toastNode.className = 'visible';
    if (state.toastTimer) {
      window.clearTimeout(state.toastTimer);
    }
    state.toastTimer = window.setTimeout(function () {
      toastNode.className = '';
    }, 2600);
  }

  function setCatalogueAlert(message) {
    if (state.alerts.catalogue !== message) {
      state.alerts.catalogue = message;
      renderStatus();
    }
  }

  function applyCatalogue(data) {
    apps = data.apps;
    inputs = data.inputs;
    state.catalogueReady = true;
    state.alerts.catalogue = '';
    sanitizeSettings();
    render();
  }

  function scheduleCatalogueRetry() {
    if (!state.covered && !state.retryTimer) {
      state.retryTimer = window.setTimeout(function () {
        state.retryTimer = null;
        fetchCatalogue();
      }, 2000);
    }
  }

  function fetchCatalogue() {
    if (state.covered) {
      return;
    }
    if (isDemo) {
      apps = demoApps.slice(0);
      inputs = demoInputs.slice(0);
      channels = [];
      state.catalogueReady = true;
      render();
      return;
    }
    if (!glasshouse || typeof glasshouse.catalogue !== 'function') {
      apps = [];
      inputs = [];
      channels = [];
      state.catalogueReady = true;
      render();
      return;
    }
    var request = ++state.catalogueRequest;
    try {
      glasshouse.catalogue(function (err, data) {
        if (request !== state.catalogueRequest || state.covered) {
          return;
        }
        if (err || !data || !isArray(data.apps) || !isArray(data.inputs)) {
          showToast('Could not load the TV catalogue. Retrying.');
          setCatalogueAlert('Catalogue offline · retrying');
          scheduleCatalogueRetry();
          return;
        }
        if (state.retryTimer) {
          window.clearTimeout(state.retryTimer);
          state.retryTimer = null;
        }
        applyCatalogue(data);
      });
    } catch (error) {
      showToast('Could not load the TV catalogue. Retrying.');
      setCatalogueAlert('Catalogue offline · retrying');
      scheduleCatalogueRetry();
    }
    fetchChannels();
  }

  function fetchChannels() {
    if (isDemo || !glasshouse || typeof glasshouse.channels !== 'function') {
      channels = [];
      return;
    }
    var request = ++state.channelsRequest;
    try {
      glasshouse.channels(function (err, result) {
        if (request !== state.channelsRequest || state.covered) {
          return;
        }
        if (err || !isArray(result)) {
          showToast('Could not load channels.');
          return;
        }
        channels = result;
        render();
      });
    } catch (error) {
      showToast('Could not load channels.');
    }
  }

  function sanitizeSettings() {
    var validAppIds = [];
    var validInputIds = [];
    var i;
    var key;
    for (i = 0; i < apps.length; i += 1) {
      validAppIds.push(String(apps[i].id));
    }
    for (i = 0; i < inputs.length; i += 1) {
      validInputIds.push(String(inputs[i].id));
    }
    state.settings.favorites = keepValidIds(state.settings.favorites, validAppIds);
    state.settings.appOrder = keepValidIds(state.settings.appOrder, validAppIds);
    state.settings.recent = keepValidIds(state.settings.recent, validAppIds);
    var followers = {};
    for (key in state.settings.followers) {
      if (Object.prototype.hasOwnProperty.call(state.settings.followers, key) &&
          validAppIds.indexOf(key) >= 0 && isArray(state.settings.followers[key])) {
        followers[key] = keepValidIds(state.settings.followers[key], validAppIds);
      }
    }
    state.settings.followers = followers;
    var hidden = {};
    for (i = 0; i < validInputIds.length; i += 1) {
      if (state.settings.hiddenInputs[validInputIds[i]]) {
        hidden[validInputIds[i]] = true;
      }
    }
    state.settings.hiddenInputs = hidden;
    if (state.settings.featured && !byId(apps, state.settings.featured)) {
      state.settings.featured = '';
    }
  }

  function keepValidIds(saved, valid) {
    var result = [];
    var i;
    var j;
    for (i = 0; i < saved.length; i += 1) {
      for (j = 0; j < valid.length; j += 1) {
        if (String(saved[i]) === valid[j] && result.indexOf(valid[j]) < 0) {
          result.push(valid[j]);
          break;
        }
      }
    }
    return result;
  }

  function byId(list, id) {
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (String(list[i].id) === String(id)) {
        return list[i];
      }
    }
    return null;
  }

  function orderedApps() {
    var result = [];
    var used = {};
    var i;
    var item;
    for (i = 0; i < state.settings.appOrder.length; i += 1) {
      item = byId(apps, state.settings.appOrder[i]);
      if (item) {
        result.push(item);
        used[String(item.id)] = true;
      }
    }
    for (i = 0; i < apps.length; i += 1) {
      if (!used[String(apps[i].id)]) {
        result.push(apps[i]);
      }
    }
    return result;
  }

  function visibleApps() {
    var list = visibleOrderedApps();
    var result = [];
    var folder = [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      (list[i].folder ? folder : result).push(list[i]);
    }
    return result.concat(folder);
  }

  function visibleOrderedApps() {
    var list = orderedApps();
    var result = [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (!list[i].hidden) {
        result.push(list[i]);
      }
    }
    return result;
  }

  function visibleInputs() {
    var result = [];
    var i;
    for (i = 0; i < inputs.length; i += 1) {
      if ((!inputs[i].hidden || state.settings.showHiddenInputs) &&
          (!inputs[i].unused || state.settings.showUnusedInputs) &&
          !state.settings.hiddenInputs[String(inputs[i].id)]) {
        result.push(inputs[i]);
      }
    }
    return result;
  }

  function appIsFavorite(id) {
    return state.settings.favorites.indexOf(String(id)) >= 0;
  }

  function visibleApp(id) {
    var app = id ? byId(apps, id) : null;
    return app && !app.hidden ? app : null;
  }

  /* Favorites first, then the rest of the main (non-folder) apps in order. */
  function homeApps() {
    var result = [];
    var seen = {};
    var all = visibleApps();
    var i;
    var app;
    for (i = 0; i < state.settings.homeHidden.length; i += 1) {
      seen[String(state.settings.homeHidden[i])] = true;     /* Hidden from Home (still in All apps) */
    }
    for (i = 0; i < state.settings.favorites.length; i += 1) {
      app = visibleApp(state.settings.favorites[i]);
      if (app && !seen[String(app.id)]) {
        result.push(app);
        seen[String(app.id)] = true;
      }
    }
    for (i = 0; i < all.length; i += 1) {
      if (!all[i].folder && !seen[String(all[i].id)]) {
        result.push(all[i]);
        seen[String(all[i].id)] = true;
      }
    }
    return result;
  }

  /* ------------------------------------------------------------ Markup */

  function titleOf(item) {
    return String(item.title || item.name || item.id || 'Untitled');
  }

  function hashOf(value) {
    var text = String(value);
    var hash = 0;
    var i;
    for (i = 0; i < text.length; i += 1) {
      hash = (hash * 31 + text.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
  }

  function toneClass(id) {
    return 't-' + (hashOf(id) % TONES + 1);
  }

  function inputMeta(item) {
    if (item.tuner) {
      return 'Tuner';
    }
    return item.port ? 'HDMI ' + item.port : 'Source';
  }

  function channelMeta(item) {
    return (item.number ? 'Ch ' + item.number : 'Live TV') + (item.radio ? ' · Radio' : '');
  }

  /* App tile: the app's name on its colour block, as in the reference.
     No icons are loaded (the launcher shows no images at all). */
  function appTileMarkup(app) {
    var title = titleOf(app);
    var favorite = appIsFavorite(app.id);
    return '<button class="tile ' + toneClass(app.id) + '" data-focusable="1" data-kind="app" data-id="' +
      safeText(app.id) + '" aria-label="' + safeText(title + (favorite ? ', favorite' : '')) + '">' +
      '<span class="tile-name">' + safeText(title) + '</span>' +
      (favorite ? '<span class="fav-mark" aria-hidden="true">★</span>' : '') + '</button>';
  }

  /* Input / channel tile for the grid views. */
  function sourceTileMarkup(item, kind) {
    var title = titleOf(item);
    var meta = kind === 'input' ? inputMeta(item) : channelMeta(item);
    return '<button class="tile tile-wide ' + toneClass(kind + ':' + item.id) + '" data-focusable="1" data-kind="' +
      kind + '" data-id="' + safeText(item.id) + '" aria-label="' + safeText(title + ', ' + meta) + '">' +
      '<span class="tile-name">' + safeText(title) + '</span><span class="tile-meta">' + safeText(meta) + '</span></button>';
  }

  /* ---------------------------------------------- Connected devices (Simple)
     Built fresh from the latest catalogue's inputs on every render, so no
     input id outlives the catalogue it came from (ids can change when a
     device renames itself over HDMI-CEC). The pinned device is matched by title. */
  var ICON_DEVICE = '<svg class="device-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M7 7h10a5 5 0 0 1 4.8 6.4l-1.2 4a2.6 2.6 0 0 1-4.4 1L14 16h-4l-2.2 2.4a2.6 2.6 0 0 1-4.4-1l-1.2-4A5 5 0 0 1 7 7z"></path>' +
    '<path d="M8 10v3M6.5 11.5h3"></path><circle cx="15.5" cy="10.5" r="0.8" fill="currentColor"></circle>' +
    '<circle cx="17.5" cy="12.5" r="0.8" fill="currentColor"></circle></svg>';

  /* Plugged-in HDMI devices: HDMI ports only (an input with a port number),
     not unused, not hidden by Glasshouse, not hidden by you in Settings
     (Inputs), and not the TV tuner. */
  function connectedDevices() {
    var list = [];
    var item;
    var i;
    for (i = 0; i < inputs.length; i += 1) {
      item = inputs[i];
      if (item.port && !item.unused && !item.hidden && !item.tuner &&
          !state.settings.hiddenInputs[String(item.id)]) {
        list.push(item);
      }
    }
    return list;
  }

  function pinnedDevice() {
    var name = state.settings.pinnedDevice;
    var list = connectedDevices();
    var i;
    for (i = 0; name && i < list.length; i += 1) {
      if (titleOf(list[i]) === name) {
        return list[i];
      }
    }
    return null;
  }

  function devicesShown() {
    return state.settings.layout === 'simple' && state.settings.showDevices;
  }

  /* Settings → Simple layout order: apps before the connected devices */
  function appsFirst() {
    return state.settings.simpleOrder === 'apps';
  }

  /* The pinned device first, then the rest in catalogue order. */
  function homeDevices() {
    var pinned = pinnedDevice();
    var list = connectedDevices();
    var result = pinned ? [pinned] : [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (list[i] !== pinned) {
        result.push(list[i]);
      }
    }
    return result;
  }

  function deviceTileMarkup(item, pinned) {
    var title = titleOf(item);
    var port = item.port ? 'HDMI ' + item.port : 'Source';
    return '<button class="device' + (pinned ? ' is-pinned' : '') + '" data-focusable="1" data-kind="input" data-id="' +
      safeText(item.id) + '" aria-label="' + safeText(title + ' on ' + port + (pinned ? ', pinned' : '')) + '">' + ICON_DEVICE +
      '<span class="device-text"><span class="device-name">' + safeText(title) + '</span>' +
      '<span class="device-port">' + safeText(port + (pinned ? ' · Pinned' : '')) + '</span></span></button>';
  }

  /* Where focus lands when Home opens in Simple layout: the pinned device if
     it's connected, otherwise the last-used app (or the hero app). */
  function simpleHomeFocusKey() {
    /* Apps first: Home opens on the apps (the pinned device still leads the Devices group) */
    var pinned = devicesShown() && !appsFirst() ? pinnedDevice() : null;
    if (pinned) {
      return 'Apps:input:' + pinned.id;
    }
    var shown = homeApps().slice(0, HOME_APP_LIMIT);
    var last = state.settings.recent.length ? String(state.settings.recent[0]) : '';
    var i;
    for (i = 0; last && i < shown.length; i += 1) {
      if (String(shown[i].id) === last) {
        return 'Apps:app:' + last;
      }
    }
    return state.heroId ? 'Apps:app:' + state.heroId : null;
  }

  function tileFor(item, kind) {
    return kind === 'app' ? appTileMarkup(item) : sourceTileMarkup(item, kind);
  }

  /* Input pill: name, then when it was last used ("· 2 h ago"), or its port. */
  function pillMarkup(item) {
    var title = titleOf(item);
    var meta = inputMeta(item);
    var showMeta = meta.toLowerCase() !== title.toLowerCase();
    var used = state.settings.inputUsed[String(item.id)];
    return '<button class="pill' + (used ? ' is-recent' : '') + '" data-focusable="1" data-kind="input" data-id="' + safeText(item.id) +
      '" aria-label="' + safeText(title + ', ' + (used ? 'used ' + agoText(used) : meta)) + '">' + safeText(title) +
      (used ? '<span class="muted" data-used-at="' + used + '"> · ' + agoText(used) + '</span>' :
        (showMeta ? '<span class="muted"> · ' + safeText(meta) + '</span>' : '')) + '</button>';
  }

  function sectionHead(title, note, right) {
    return '<div class="section-head"><span class="label">' + safeText(title) +
      (note ? '<span class="label-note">' + safeText(note) + '</span>' : '') + '</span>' +
      (right ? '<span class="hint">' + right + '</span>' : '') + '</div>';
  }

  function gridSection(title, list, kind, note) {
    var html = '<section class="section" data-section="' + safeText(title) + '">' + sectionHead(title, note);
    var i;
    if (!list.length) {
      html += '<div class="empty-state">Nothing here yet.</div>';
    } else {
      html += '<div class="grid">';
      for (i = 0; i < list.length; i += 1) {
        html += tileFor(list[i], kind);
      }
      html += '</div>';
    }
    return html + '</section>';
  }

  /* ------------------------------------------------------------ Header */

  function setHeader() {
    var nav = [
      ['home', 'Home'],
      ['apps', 'Apps'],
      ['inputs', 'Inputs']
    ];
    if (channels.length) {
      nav.push(['channels', 'Channels']);
    }
    nav.push(['settings', 'Settings']);
    var html = '<div class="header-left"><div class="wreath holiday-only" aria-hidden="true">' + holidayMarkup('wreath') + '</div>' +
      '<div class="occ-logo" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + occasionIcon() + '"></path></svg></div>' +
      '<div class="logo" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<span class="greeting" id="greeting"></span><nav class="nav" aria-label="Main navigation">';
    var i;
    for (i = 0; i < nav.length; i += 1) {
      html += '<button class="nav-pill' + (state.view === nav[i][0] || (state.view === 'birthdays' && nav[i][0] === 'settings') ? ' current' : '') +
        '" data-focusable="1" data-view="' + nav[i][0] + '">' + nav[i][1] + '</button>';
    }
    html += '<button class="nav-pill" data-focusable="1" data-action="open-search">Search</button></nav></div>';
    html += '<div class="header-right"><div id="status" class="status-right"></div>' +
      '<div class="clock-wrap"><span id="clock" class="clock"></span><span class="date-line"><span id="date" class="date"></span><span id="battery"></span></span></div></div>';
    header.innerHTML = html;
    renderStatus();
    updateClock();
    if (!state.covered && !state.pageHidden && !state.clockTimer) {
      state.clockTimer = window.setInterval(updateClock, CLOCK_TICK);
    }
  }

  /* Status chips. Glasshouse exposes no picture-mode, weather or remote data,
     so the chips report what the launcher actually knows. */
  function renderStatus() {
    var node = document.getElementById('status');
    if (!node || !state.settings) {
      return;
    }
    var alert = state.alerts.catalogue || state.alerts.storage ||
      (!isDemo && !glasshouse ? 'Glasshouse unavailable' : '');
    var html = '';
    var appCount = visibleApps().length;
    var inputCount = visibleInputs().length;
    var weather = weatherChip();
    /* At most two chips fit beside the menu. A warning sits beside the
       counts; with weather on, it takes the counts' place instead. */
    var urgent = '';
    if (alert) {
      urgent = '<div class="chip chip-warn" role="status">' + ICON_ALERT + '<span>' + safeText(alert) + '</span></div>';
    }
    /* Holiday theme: the Christmas countdown takes the counts chip's place
       (CSS hides the counts chip, and shows the countdown only in theme-holiday).
       Occasions use the same chip with their own icon and text (css/occasions.css). */
    if (!(urgent && weather)) {
      html += '<div class="chip chip-countdown holiday-only" id="countdown">' + ICON_SNOWFLAKE +
        '<svg class="occ-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + occasionIcon() + '"></path></svg>' +
        '<span id="countdown-text">' + chipText(today()) + '</span></div>';
    }
    if (!(urgent && weather) && state.settings.showCounts) {
      if (isDemo) {
        html += '<div class="chip chip-demo chip-counts"><strong>Demo</strong> · simulated catalogue</div>';
      } else if (appCount || inputCount) {
        html += '<div class="chip chip-counts"><strong>' + appCount + (appCount === 1 ? ' app' : ' apps') + '</strong>' +
          ' · ' + inputCount + (inputCount === 1 ? ' input' : ' inputs') +
          (channels.length ? ' · ' + channels.length + ' ch' : '') + '</div>';
      }
    }
    html += urgent;
    html += weather;
    node.innerHTML = html;
    updateSimpleWeather();
  }

  /* Greeting by the TV clock, checked on every 15-second tick:
     05:00 Good morning, 12:00 Good afternoon, 18:00 Good evening,
     23:00 Late night? (until 05:00, when the morning palette starts). */
  var GREET_MORNING = 5;
  var GREET_AFTERNOON = 12;
  var GREET_EVENING = 18;
  var GREET_LATE = 23;

  function greetingFor(hours) {
    if (hours >= GREET_LATE || hours < GREET_MORNING) {
      return 'Late night?';
    }
    if (hours >= GREET_EVENING) {
      return 'Good evening';
    }
    return hours >= GREET_AFTERNOON ? 'Good afternoon' : 'Good morning';
  }

  /* 24-hour "15:20", or 12-hour "3:20" with a smaller PM (Settings → 24-hour clock). */
  function clockText(hours, minutes) {
    var mm = (minutes < 10 ? '0' : '') + minutes;
    if (!state.settings || state.settings.clock24) {
      return (hours < 10 ? '0' : '') + hours + ':' + mm;
    }
    return ((hours % 12) || 12) + ':' + mm + '<span class="ampm">' + (hours < 12 ? 'AM' : 'PM') + '</span>';
  }

  /* A whole hour in the chosen clock format: "05:00", or "5 AM" with the
     24-hour clock off. Used wherever Settings shows times. */
  function hourText(hours) {
    return minuteText(hours * 60);
  }

  /* minutes after midnight → "07:31" / "7:31 AM" ("5 AM" on the hour) */
  function minuteText(total) {
    var h = Math.floor(total / 60) % 24;
    var m = total % 60;
    var mm = (m < 10 ? '0' : '') + m;
    if (!state.settings || state.settings.clock24) {
      return (h < 10 ? '0' : '') + h + ':' + mm;
    }
    return ((h % 12) || 12) + (m ? ':' + mm : '') + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  function hourRange(from, to) {
    return minuteText(from) + ' – ' + minuteText(to);
  }

  function setText(id, text) {
    var node = document.getElementById(id);
    if (node && node.innerHTML !== text) {
      node.innerHTML = text;
    }
  }

  function updateClock() {
    if (state.covered) {
      return;
    }
    var now = today();
    applyTheme(now);   /* picks today's occasion first, so the greeting below can use it */
    var clock = document.getElementById('clock');
    var date = document.getElementById('date');
    var greeting = document.getElementById('greeting');
    var hours = now.getHours();
    var minutes = now.getMinutes();
    if (clock) {
      clock.innerHTML = clockText(hours, minutes);
    }
    if (date) {
      var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
        'September', 'October', 'November', 'December'];
      /* Long and short forms: the top bar uses the short one while the remote
         battery shares its line, so the chips keep clear of the menu. */
      date.innerHTML = '<span class="date-long">' + days[now.getDay()] + ' ' + now.getDate() + ' ' + months[now.getMonth()] + '</span>' +
        '<span class="date-short">' + days[now.getDay()].substr(0, 3) + ' ' + now.getDate() + ' ' + months[now.getMonth()].substr(0, 3) + '</span>';
    }
    if (greeting) {
      greeting.innerHTML = state.occasion && state.occasion.greeting ? safeText(state.occasion.greeting) : greetingFor(hours);
    }
    setText('countdown-text', chipText(now));
    setText('simple-greeting', greeting ? greeting.innerHTML : '');
    setText('simple-time', clock ? clock.innerHTML : '');
    setText('simple-date', date ? date.innerHTML : '');
    refreshWeatherIfDue();
    refreshBatteryIfDue();
    refreshAgoTexts();
    expireLunaCalls();
    refreshContentIfDue();
  }

  /* ------------------------------------------------- webOS system calls */

  /* Pending PalmServiceBridge calls. Bridges are kept referenced until they
     finish, and the clock tick fails any that haven't answered in 10 s. */
  var lunaPending = [];

  function lunaAvailable() {
    return typeof window.PalmServiceBridge === 'function' || typeof window.PalmServiceBridge === 'object';
  }

  /* One call. onReply(err, data) runs for each reply (several for a
     subscription); return true from it to finish the call. */
  function lunaCall(uri, params, onReply) {
    if (!lunaAvailable()) {
      onReply(new Error('PalmServiceBridge is not available here'));
      return;
    }
    var entry = { bridge: null, started: new Date().getTime(), done: false, onReply: onReply };
    function finish() {
      if (!entry.done) {
        entry.done = true;
        try {
          entry.bridge.cancel();
        } catch (ignore) {
        }
        var i = lunaPending.indexOf(entry);
        if (i >= 0) {
          lunaPending.splice(i, 1);
        }
      }
    }
    entry.finish = finish;
    try {
      entry.bridge = new window.PalmServiceBridge();
      entry.bridge.onservicecallback = function (message) {
        if (entry.done) {
          return;
        }
        var data = null;
        try {
          data = JSON.parse(message);
        } catch (ignore) {
        }
        var err = null;
        if (!data) {
          err = new Error('Unreadable reply');
        } else if (data.returnValue === false) {
          err = new Error((data.errorText || 'Refused') + (data.errorCode !== undefined ? ' (' + data.errorCode + ')' : ''));
        }
        if (onReply(err, data) || err) {
          finish();
        }
      };
      lunaPending.push(entry);
      entry.bridge.call(uri, JSON.stringify(params || {}));
    } catch (error) {
      finish();
      onReply(error);
    }
  }

  /* Try each URI in turn until one answers without an error. */
  function lunaFirst(uris, params, cb, index) {
    index = index || 0;
    lunaCall(uris[index], params, function (err, data) {
      if (err && index + 1 < uris.length) {
        lunaFirst(uris, params, cb, index + 1);
      } else {
        cb(err, data);
      }
      return true;
    });
  }

  function expireLunaCalls() {
    var now = new Date().getTime();
    var i;
    var list = lunaPending.slice(0);
    for (i = 0; i < list.length; i += 1) {
      if (now - list[i].started > LUNA_TIMEOUT) {
        list[i].finish();
        list[i].onReply(new Error('No reply in ' + LUNA_TIMEOUT / 1000 + ' s'));
      }
    }
  }

  /* ------------------------------------------------ App content cards */

  /* The cards apps put on LG's Home (Netflix Continue watching, Prime Video
     picks…), read from the application manager as Glasshouse's own Home does.
     Only title cards with an http(s) picture and something to open are kept. */
  function parseContents(data) {
    var groups = (data && (data.allContents || data.contents)) || [];
    var cards = [];
    var perApp = {};
    var g;
    var c;
    var list;
    var card;
    var click;
    var picture;
    for (g = 0; g < groups.length; g += 1) {
      list = groups[g] && groups[g].contents ? groups[g].contents : [];
      for (c = 0; c < list.length; c += 1) {
        card = list[c] || {};
        click = card.onClick || {};
        if (card.type !== 'content' || !click.targetAppId || (!click.contentId && !click.launchParam)) {
          continue;
        }
        perApp[click.targetAppId] = (perApp[click.targetAppId] || 0) + 1;
        if (perApp[click.targetAppId] > CONTENT_PER_APP) {
          continue;
        }
        picture = card.image && typeof card.image.url === 'string' && /^https?:\/\//.test(card.image.url) ? card.image.url : '';
        cards.push({
          key: String(click.targetAppId) + '|' + String(click.contentId || cards.length),
          appId: String(click.targetAppId),
          title: String(card.titleText || card.title || ''),
          category: String(card.category || ''),
          image: picture,
          contentId: click.contentId ? String(click.contentId) : '',
          launchParam: click.launchParam || null
        });
      }
    }
    return cards;
  }

  function refreshContentIfDue(force) {
    var now = new Date().getTime();
    if (!state.settings || !state.settings.showContent || state.contentBusy || state.covered || state.pageHidden) {
      return;
    }
    if (!lunaAvailable()) {
      state.contentNote = 'Needs webOS (PalmServiceBridge isn’t available here)';
      return;
    }
    if (!force && now - state.contentTried < CONTENT_REFRESH) {
      return;
    }
    state.contentBusy = true;
    state.contentTried = now;
    lunaFirst(LUNA_CONTENTS, {}, function (err, data) {
      state.contentBusy = false;
      var before = state.content.length;
      if (err) {
        state.content = [];
        state.contentNote = 'The TV refused: ' + err.message;
      } else {
        state.content = parseContents(data);
        var appsSeen = {};
        var i;
        var count = 0;
        for (i = 0; i < state.content.length; i += 1) {
          if (!appsSeen[state.content[i].appId]) {
            appsSeen[state.content[i].appId] = true;
            count += 1;
          }
        }
        state.contentNote = state.content.length ? state.content.length + ' cards from ' + count + (count === 1 ? ' app' : ' apps') :
          'Read OK, but the apps have put no cards on LG’s Home yet';
      }
      if (before || state.content.length) {
        rerenderRecommended();
      }
    });
  }

  /* Cards to show for the focused app: that app's own. If it has none, a
     shuffle from the other visible apps — a random app order, taking a title
     from each in turn so services mix. The shuffle is seeded by the focused
     app and the last card refresh, so it stays put while you're on that app
     (no jumping on redraws) and changes each refresh (every 10 minutes and
     when you come back from an app). Hidden apps show none. */
  function contentFor(app) {
    var visible = {};
    var order = visibleApps();
    var i;
    var own = [];
    var byApp = {};
    var appIds = [];
    for (i = 0; i < order.length; i += 1) {
      visible[String(order[i].id)] = true;
    }
    for (i = 0; i < state.content.length; i += 1) {
      var card = state.content[i];
      if (!visible[card.appId]) {
        continue;
      }
      if (app && card.appId === String(app.id)) {
        own.push(card);
      } else {
        if (!byApp[card.appId]) {
          byApp[card.appId] = [];
          appIds.push(card.appId);
        }
        byApp[card.appId].push(card);
      }
    }
    if (own.length) {
      return { cards: own.slice(0, CONTENT_SHOWN), from: app };
    }
    var random = seededRandom(hashOf((app ? String(app.id) : '') + '|' + state.contentTried));
    shuffle(appIds, random);
    var mixed = [];
    var round;
    for (round = 0; mixed.length < CONTENT_SHOWN; round += 1) {
      var added = false;
      for (i = 0; i < appIds.length && mixed.length < CONTENT_SHOWN; i += 1) {
        if (byApp[appIds[i]][round]) {
          mixed.push(byApp[appIds[i]][round]);
          added = true;
        }
      }
      if (!added) {
        break;
      }
    }
    return { cards: mixed, from: null };
  }

  /* A small seeded random generator (same seed, same sequence) and an in-place shuffle. */
  function seededRandom(seed) {
    var value = (seed >>> 0) || 1;
    return function () {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 4294967296;
    };
  }

  function shuffle(list, random) {
    var i;
    var j;
    var item;
    for (i = list.length - 1; i > 0; i -= 1) {
      j = Math.floor(random() * (i + 1));
      item = list[i];
      list[i] = list[j];
      list[j] = item;
    }
    return list;
  }

  function contentByKey(key) {
    var i;
    for (i = 0; i < state.content.length; i += 1) {
      if (state.content[i].key === key) {
        return state.content[i];
      }
    }
    for (i = 0; i < state.lg.results.length; i += 1) {
      if (state.lg.results[i].key === key) {
        return state.lg.results[i];
      }
    }
    return null;
  }

  /* Open an app at a title. Tries the given launch parameter sets in order
     (as LG's Home and Search do), then falls back to opening the app. */
  function launchAt(appId, paramSets, label) {
    var index = 0;
    function attempt() {
      if (index >= paramSets.length) {
        showToast('Couldn’t open “' + label + '” directly, so the app was opened instead.');
        launch('app', appId);
        return;
      }
      var request = paramSets[index];
      request.id = appId;
      index += 1;
      lunaFirst(LUNA_LAUNCH, request, function (err) {
        if (err) {
          attempt();
        } else {
          recordRecent(appId);
        }
      });
    }
    if (isDemo || !lunaAvailable()) {
      showToast((isDemo ? 'Demo preview: ' : '') + '“' + label + '” would open in ' + appName(appId) + '.');
      return;
    }
    attempt();
  }

  function appName(appId) {
    var app = byId(apps, appId);
    return app ? titleOf(app) : appId;
  }

  function openContent(key) {
    var card = contentByKey(key);
    if (!card) {
      return;
    }
    if (card.lg) {
      openSearchResult(card);
      return;
    }
    var params = card.launchParam;
    if (typeof params === 'string') {
      try {
        params = JSON.parse(params);
      } catch (ignore) {
        params = null;
      }
    }
    var sets = [];
    if (params && typeof params === 'object') {
      sets.push({ params: params });
    }
    if (card.contentId) {
      sets.push({ params: { contentTarget: card.contentId } });
    }
    launchAt(card.appId, sets, card.title);
  }

  /* Card artwork (and search posters) are capped at 1920×1080: anything
     larger is dropped when its size is known and the card keeps its shapes. */
  function artLoaded(img) {
    if (img.naturalWidth > MAX_IMAGE_W || img.naturalHeight > MAX_IMAGE_H) {
      artFailed(img);
    }
  }

  function artFailed(img) {
    img.onload = img.onerror = null;
    var card = img.parentNode;
    if (card) {
      card.className = card.className.replace(/\s*\bhas-art\b/, '');
      card.removeChild(img);
    }
  }

  window.mcmArtLoad = artLoaded;
  window.mcmArtError = artFailed;

  function artMarkup(url) {
    return url ? '<img class="card-art" src="' + safeText(url) + '" alt="" decoding="async" onload="mcmArtLoad(this)" onerror="mcmArtError(this)">' : '';
  }

  /* Redraw only Recommended (new cards arrived), keeping focus in place. */
  function rerenderRecommended() {
    if (state.view !== 'home' || state.overlay || state.covered || isSimple()) {
      return;
    }
    var rec = document.getElementById('recommended');
    if (rec) {
      swapRecommended(rec, heroApp());
    }
  }

  /* -------------------------------------------- LG search (films, series) */

  /* Runs only when "Search films & series" is chosen in the search panel, and
     only with Settings → LG search on: the typed text is sent to LG's search
     service (as LG's own Search app does), nowhere else. */
  function findResultObjects(value, out, depth) {
    var i;
    var key;
    if (!value || typeof value !== 'object' || depth > 6) {
      return out;
    }
    if (value.length !== undefined && typeof value !== 'string') {
      for (i = 0; i < value.length; i += 1) {
        if (value[i] && typeof value[i] === 'object' && value[i].title &&
            (value[i].cp_thumbnail || value[i].action_on_click || value[i].item_id || value[i].thumbnail || value[i].content_id)) {
          out.push(value[i]);
        } else {
          findResultObjects(value[i], out, depth + 1);
        }
      }
      return out;
    }
    for (key in value) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        findResultObjects(value[key], out, depth + 1);
      }
    }
    return out;
  }

  function shortInfo(info) {
    if (!info) {
      return '';
    }
    if (typeof info === 'string') {
      return info;
    }
    if (info.length !== undefined) {
      return Array.prototype.slice.call(info, 0, 3).join(' · ');
    }
    var parts = [];
    var key;
    for (key in info) {
      if (Object.prototype.hasOwnProperty.call(info, key) && (typeof info[key] === 'string' || typeof info[key] === 'number') && parts.length < 3) {
        parts.push(String(info[key]));
      }
    }
    return parts.join(' · ');
  }

  function parseSearchResult(r, index) {
    var installed = [];
    var other = 0;
    var cps = r.cp_thumbnail || [];
    var i;
    var id;
    for (i = 0; i < cps.length; i += 1) {
      id = cps[i] && cps[i].cp_id ? String(cps[i].cp_id) : '';
      if (id && byId(apps, id)) {
        if (installed.indexOf(id) < 0) {
          installed.push(id);
        }
      } else if (id) {
        other += 1;
      }
    }
    var click = r.action_on_click || {};
    var launchParameter = click.launch_parameter || {};
    var type = String(r.type || '').toLowerCase();
    return {
      key: 'lg|' + index + '|' + String(launchParameter.itemId || r.item_id || r.title),
      lg: true,
      title: String(r.title),
      kind: type.indexOf('tv') >= 0 || type.indexOf('series') >= 0 ? 'Series' : (type.indexOf('movie') >= 0 ? 'Film' : ''),
      info: shortInfo(r.display_info),
      apps: installed,
      otherApps: other,
      itemId: String(launchParameter.itemId || r.item_id || '')
    };
  }

  function runLgSearch() {
    var query = state.search.replace(/^\s+|\s+$/g, '');
    if (!query) {
      showToast('Type a title first.');
      return;
    }
    if (!lunaAvailable()) {
      state.lg = { query: query, busy: false, results: [], note: 'Needs webOS (PalmServiceBridge isn’t available here)' };
      render();
      return;
    }
    state.lg = { query: query, busy: true, results: [], note: 'Searching LG for “' + query + '”…' };
    render();
    var found = [];
    var replyKeys = [];
    lunaCall(LUNA_SEARCH, { subscribe: true, query: query, start_index: 1, max_results: 24, category_name: 'movie,tvshow' }, function (err, data) {
      if (state.lg.query !== query) {
        return true;
      }
      if (err) {
        state.lg.busy = false;
        state.lg.note = 'LG search failed: ' + err.message;
        render();
        return true;
      }
      var objects = findResultObjects(data, [], 0);
      var i;
      var key;
      for (key in data) {
        if (Object.prototype.hasOwnProperty.call(data, key) && key !== 'returnValue' && replyKeys.indexOf(key) < 0) {
          replyKeys.push(key);
        }
      }
      for (i = 0; i < objects.length; i += 1) {
        found.push(parseSearchResult(objects[i], found.length));
      }
      var ended = JSON.stringify(data).indexOf('sessionEnd') >= 0;
      if (objects.length || ended) {
        var listed = [];
        var hidden = 0;
        for (i = 0; i < found.length; i += 1) {
          if (found[i].apps.length) {
            listed.push(found[i]);
          } else {
            hidden += 1;
          }
        }
        state.lg.results = listed;
        state.lg.busy = !ended && !objects.length;
        state.lg.note = listed.length ? listed.length + (listed.length === 1 ? ' title' : ' titles') + ' on your apps' +
          (hidden ? ' · ' + hidden + ' more only on apps you don’t have' : '') :
          (found.length ? 'All ' + found.length + ' results are on apps you don’t have' :
            (ended ? 'No films or series found (LG replied: ' + (replyKeys.join(', ') || 'nothing') + ')' : state.lg.note));
        render();
      }
      return ended;
    });
  }

  /* Open a search result: ask LG for the title's per-app ids, then open the
     first of your apps that has it at that title, as LG's Search does. */
  function openSearchResult(result) {
    if (!result.apps.length) {
      showToast('“' + result.title + '” isn’t on any of your apps.');
      return;
    }
    function fallback(reason) {
      if (reason) {
        showToast('Couldn’t open “' + result.title + '” directly (' + reason + '), so the app was opened instead.');
      }
      launch('app', result.apps[0]);
    }
    if (!result.itemId) {
      fallback('no title id');
      return;
    }
    lunaCall(LUNA_SDX, { serviceName: 'sdp_onnow', url: 'content_discovery/item-detail', bodyData: { item_id: result.itemId, item_type: 'CONTS' } }, function (err, data) {
      if (err) {
        fallback(err.message);
        return true;
      }
      var execs = [];
      try {
        execs = data.item.item_detail.exec_list.execs || [];
      } catch (ignore) {
        execs = [];
      }
      var i;
      var j;
      for (i = 0; i < result.apps.length; i += 1) {
        for (j = 0; j < execs.length; j += 1) {
          if (String(execs[j].exec_app_id) === result.apps[i] && execs[j].exec_id) {
            launchAt(result.apps[i], [
              { replaceParams: { deeplinkingParams: { target: '$CONTENTID', value: String(execs[j].exec_id) } } },
              { params: { contentTarget: String(execs[j].exec_id) } }
            ], result.title);
            return true;
          }
        }
      }
      fallback('LG gave no link for your apps');
      return true;
    });
  }

  function lgPanelMarkup() {
    var lg = state.lg;
    var query = state.search.replace(/^\s+|\s+$/g, '');
    var html = '<div class="lg-panel"><span class="label">Films &amp; series</span>';
    if (!state.settings.lgSearch) {
      return html + '<button class="btn btn-secondary lg-go" data-focusable="1" data-action="lg-enable">Turn on film &amp; series search</button>' +
        '<p class="lg-note">Finds films and series on your apps using LG’s search service, like LG’s own Search app. ' +
        'Only when you choose to search is what you typed sent to LG. You can turn it off again in Settings.</p></div>';
    }
    html += '<button class="btn btn-secondary lg-go" data-focusable="1" data-action="lg-search">' +
      (query ? 'Search LG for “' + safeText(query) + '”' : 'Type a title, then search LG') + '</button>' +
      '<p class="lg-note">' + safeText(lg.note || 'Searches LG’s service for titles on your apps. OK on a result opens the app at that title.') + '</p>' +
      '<div class="lg-list">';
    var i;
    var r;
    for (i = 0; i < lg.results.length; i += 1) {
      r = lg.results[i];
      html += '<button class="lg-item" data-focusable="1" data-kind="content" data-id="' + safeText(r.key) + '">' +
        '<span class="lg-title">' + safeText(r.title) + '</span><span class="lg-meta">' +
        safeText([r.kind, r.info, r.apps.map(appName).join(', ')].filter(function (x) { return x; }).join(' · ')) + '</span></button>';
    }
    return html + '</div></div>';
  }

  /* ---------------------------------------------------- Remote battery */

  /* The Magic Remote's battery, from the first source that answers:
     1. Glasshouse's own status page (/api/stats → remote.battery, a %), which
        recent Glasshouse builds fill in for their dashboard;
     2. webOS's Magic Remote service (com.webos.service.mrcu/getDeviceInfo with
        deviceName MagicRemote_1, as Glasshouse reads it): a % on older TVs, or
        a step — HIGH, MID or LOW — on newer ones; "-" while the remote sleeps.
     Glasshouse's other route, a Bluetooth read of the remote, opens a second
     connection to it and isn't used. Checked every 10 minutes on the clock
     tick, when Home comes back from an app, and by Settings → Check now. */
  var BATTERY_REFRESH = 10 * 60 * 1000;
  var BATTERY_LOW = 20;
  var LUNA_REMOTE_INFO = 'luna://com.webos.service.mrcu/getDeviceInfo';

  function refreshBatteryIfDue(force) {
    var b = state.battery;
    var now = new Date().getTime();
    if (!state.settings || !state.settings.showBattery && !force) {
      return;
    }
    if (b.busy || state.covered || state.pageHidden || (!force && now - b.tried < BATTERY_REFRESH)) {
      return;
    }
    b.busy = true;
    b.tried = now;
    var report = [];
    function done(level, step, source) {
      b.busy = false;
      b.report = report;
      if (level !== null || step) {
        b.level = level;
        b.step = step || '';
        b.source = source;
        b.at = new Date().getTime();
      }
      renderBattery();
      if (state.view === 'settings' && force) {
        render();
      }
    }
    getJson('/api/stats', function (err, data) {
      var pct = data && data.remote ? data.remote.battery : null;
      if (!err && typeof pct === 'number' && isFinite(pct) && pct >= 0 && pct <= 100) {
        report.push('Glasshouse status page: ' + Math.round(pct) + '%');
        done(Math.round(pct), '', 'Glasshouse');
        return;
      }
      report.push('Glasshouse status page: ' + (err ? 'no answer (' + err.message + ')' : 'no battery in its reply'));
      lunaCall(LUNA_REMOTE_INFO, { subscribe: false, deviceName: 'MagicRemote_1' }, function (e, info) {
        var raw = info ? info.batteryLevel : undefined;
        if (e) {
          report.push('Magic Remote service: ' + e.message);
        } else {
          report.push('Magic Remote service: batteryLevel ' + JSON.stringify(raw) + (info && info.bdAddress ? ', address ' + info.bdAddress : ''));
        }
        if (!e && typeof raw === 'number' && isFinite(raw) && raw >= 0 && raw <= 100 &&
            !(raw === 0 && info.bdAddress === '00:00:00:00:00:00')) {
          done(Math.round(raw), '', 'Magic Remote');
        } else if (!e && typeof raw === 'string' && /^(high|mid|low)$/i.test(raw)) {
          done(null, raw.toLowerCase(), 'Magic Remote');
        } else {
          if (!e && raw === '-') {
            report.push('(“-” means the remote was asleep; it reads when it wakes)');
          }
          done(null, '', '');
        }
        return true;
      });
    });
  }

  function batteryIsLow() {
    var b = state.battery;
    return b.level !== null ? b.level < BATTERY_LOW : b.step === 'low';
  }

  function batteryText() {
    var b = state.battery;
    if (b.level !== null) {
      return 'Remote ' + b.level + '%';
    }
    return b.step ? 'Remote: ' + { high: 'High', mid: 'Medium', low: 'Low' }[b.step] : '';
  }

  /* Beside the date (top bar: icon and value only, with the short date) and
     under the big date (Simple layout: "Remote: Medium"). */
  function renderBattery() {
    var on = !!(state.settings && state.settings.showBattery);
    var mode = state.settings ? state.settings.remoteBattery : 'always';
    var text = batteryText();
    var show = on && text && (mode === 'always' || (mode === 'low' && batteryIsLow()));
    var low = batteryIsLow() ? ' is-low' : '';
    var value = text.replace(/^Remote:? /, '').replace('Medium', 'Mid');
    setText('battery', show ? '<span class="battery' + low + '" role="img" aria-label="Remote battery ' + safeText(value) + '">' + ICON_BATTERY + safeText(value) + '</span>' : '');
    setText('simple-battery', show ? '<span class="battery' + low + '">' + ICON_BATTERY + safeText(text) + '</span>' : '');
    var line = document.getElementById('battery');
    if (line && line.parentNode) {
      line.parentNode.className = 'date-line' + (show ? ' has-battery' : '');
    }
  }

  function batteryStatusText() {
    var b = state.battery;
    if (!b.tried) {
      return 'Not checked yet.';
    }
    var head = batteryText() ? 'Last reading: ' + batteryText().replace(/^Remote:? /, '') + ' (from ' + b.source + ').' : 'No reading yet.';
    return head + ' Check: ' + b.report.join(' · ') + '.';
  }

  var ICON_BATTERY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="2" y="7" width="18" height="10" rx="2"></rect><path d="M22 11v2"></path><path d="M5 10v4"></path></svg>';

  /* ----------------------------------------------------------- Weather */

  var ICON_SEARCH = '<svg class="tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l5 5"></path></svg>';
  var ICON_SETTINGS = '<svg class="tool-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"></path><circle cx="16" cy="7" r="2"></circle><circle cx="10" cy="17" r="2"></circle></svg>';
  var ICON_SUN = '<svg class="sun-only" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"></path></svg>';
  var ICON_MOON = '<svg class="night-only" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"></path></svg>';

  /* WMO weather codes, as Open-Meteo reports them */
  function weatherLabel(code) {
    if (code === 0) { return 'Clear'; }
    if (code === 1) { return 'Mostly clear'; }
    if (code === 2) { return 'Partly cloudy'; }
    if (code === 3) { return 'Cloudy'; }
    if (code === 45 || code === 48) { return 'Fog'; }
    if (code >= 51 && code <= 57) { return 'Drizzle'; }
    if (code === 65) { return 'Heavy rain'; }
    if (code >= 61 && code <= 67) { return 'Rain'; }
    if (code === 75) { return 'Heavy snow'; }
    if (code >= 71 && code <= 77) { return 'Snow'; }
    if (code === 82) { return 'Heavy showers'; }
    if (code === 80 || code === 81) { return 'Showers'; }
    if (code === 85 || code === 86) { return 'Snow showers'; }
    if (code >= 95) { return 'Thunder'; }
    return '';
  }

  function weatherChip() {
    var place = state.settings.weatherPlace;
    if (!place || !state.settings.showWeather) {
      return '';
    }
    var text;
    if (state.weather && new Date().getTime() - state.weatherAt > WEATHER_STALE) {
      state.weather = null;
      state.weatherError = 'offline';
    }
    if (state.weather) {
      text = Math.round(state.weather.temp) + '°';
      if (weatherLabel(state.weather.code)) {
        text += ' ' + weatherLabel(state.weather.code);
      }
    } else {
      text = state.weatherError ? 'Weather offline' : 'Weather…';
    }
    return '<div class="chip chip-weather">' + ICON_SUN + ICON_MOON + '<span>' + safeText(text + ' · ' + place.name) + '</span></div>';
  }

  /* "2026-11-20T07:31" (the location's local time) → minutes after midnight */
  function minutesOf(stamp) {
    var m = /T(\d{2}):(\d{2})/.exec(String(stamp || ''));
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }

  /* Today's sunrise and sunset for the palette, saved so the next start-up
     is right before the weather arrives. */
  function readSunTimes(daily) {
    var rise = daily && daily.sunrise ? minutesOf(daily.sunrise[0]) : null;
    var set = daily && daily.sunset ? minutesOf(daily.sunset[0]) : null;
    if (rise === null || set === null) {
      return;
    }
    var old = state.settings.sunTimes;
    if (!old || old.rise !== rise || old.set !== set) {
      state.settings.sunTimes = { rise: rise, set: set };
      saveSettings();
      applyTheme();
      if (state.view === 'settings') {
        render();
      }
    }
  }

  /* Today's high and low, and the next three slots three hours apart. */
  function readForecast(data) {
    var daily = data.daily || {};
    var hourly = data.hourly || {};
    var times = hourly.time || [];
    var current = data.current && data.current.time ? String(data.current.time) : '';
    var i;
    var start = -1;
    for (i = 0; i < times.length; i += 1) {
      if (String(times[i]) > current) {
        start = i;
        break;
      }
    }
    var slots = [];
    if (start >= 0) {
      for (i = start + 2; i < times.length && slots.length < 3; i += 3) {
        slots.push({ minutes: minutesOf(times[i]), temp: hourly.temperature_2m[i], code: hourly.weather_code[i] });
      }
    }
    return {
      high: daily.temperature_2m_max ? daily.temperature_2m_max[0] : null,
      low: daily.temperature_2m_min ? daily.temperature_2m_min[0] : null,
      slots: slots
    };
  }

  function forecastText() {
    var f = state.forecast;
    if (!f) {
      return '';
    }
    var parts = [];
    if (typeof f.high === 'number' && typeof f.low === 'number') {
      parts.push('High ' + Math.round(f.high) + '° · Low ' + Math.round(f.low) + '°');
    }
    var i;
    for (i = 0; i < f.slots.length; i += 1) {
      if (typeof f.slots[i].temp === 'number' && f.slots[i].minutes !== null) {
        parts.push(minuteText(f.slots[i].minutes) + ' ' + Math.round(f.slots[i].temp) + '°' +
          (weatherLabel(f.slots[i].code) ? ' ' + weatherLabel(f.slots[i].code) : ''));
      }
    }
    return parts.join('   ·   ');
  }

  /* The Simple layout's weather line, from the same reading as the chip. */
  function weatherText() {
    if (!state.weather) {
      return '';
    }
    return Math.round(state.weather.temp) + '°' + (weatherLabel(state.weather.code) ? ' ' + weatherLabel(state.weather.code) : '');
  }

  function updateSimpleWeather() {
    var line = document.getElementById('simple-weather');
    var place = state.settings.weatherPlace;
    if (!line) {
      return;
    }
    var text = weatherText();
    line.style.display = place && text && state.settings.showWeather ? '' : 'none';
    setText('simple-weather-text', safeText(text));
    setText('simple-place', place ? '· ' + safeText(place.name) : '');
    var forecast = document.getElementById('simple-forecast');
    if (forecast) {
      var f = place && state.settings.showWeather ? forecastText() : '';
      forecast.style.display = f ? '' : 'none';
      setText('simple-forecast', safeText(f));
    }
  }

  /* Plain XMLHttpRequest GET of a JSON URL; cb(err, data). */
  function getJson(url, cb) {
    var xhr;
    var done = false;
    function finish(err, data) {
      if (!done) {
        done = true;
        cb(err, data);
      }
    }
    try {
      xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = WEATHER_TIMEOUT;
      xhr.onload = function () {
        var data = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch (ignore) {
        }
        if (xhr.status >= 200 && xhr.status < 300 && data) {
          finish(null, data);
        } else {
          finish(new Error('HTTP ' + xhr.status));
        }
      };
      xhr.onerror = function () { finish(new Error('network')); };
      xhr.ontimeout = function () { finish(new Error('timeout')); };
      xhr.send();
    } catch (error) {
      finish(error);
    }
  }

  function refreshWeatherIfDue(force) {
    var place = state.settings && state.settings.weatherPlace;
    var now = new Date().getTime();
    if (!place || !state.settings.showWeather || state.weatherBusy || state.covered || state.pageHidden) {
      return;
    }
    /* After a success wait 30 min; after a failure retry every 5 min. */
    if (!force && now - state.weatherTried < (state.weatherError ? WEATHER_RETRY : WEATHER_REFRESH)) {
      return;
    }
    state.weatherBusy = true;
    state.weatherTried = now;
    state.weatherRequest += 1;
    var request = state.weatherRequest;
    getJson(FORECAST_URL + '?latitude=' + place.lat + '&longitude=' + place.lon +
      '&current=temperature_2m,weather_code&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min' +
      '&hourly=temperature_2m,weather_code&forecast_days=2&temperature_unit=' +
      (state.settings.tempUnit === 'f' ? 'fahrenheit' : 'celsius') + '&timezone=auto', function (err, data) {
      if (request !== state.weatherRequest) {
        return;
      }
      state.weatherBusy = false;
      var current = data && data.current;
      if (err || !current || typeof current.temperature_2m !== 'number') {
        state.weatherError = 'offline';
      } else {
        state.weather = { temp: current.temperature_2m, code: current.weather_code };
        state.weatherAt = new Date().getTime();
        state.weatherError = '';
        readSunTimes(data.daily);
        state.forecast = readForecast(data);
      }
      renderStatus();
    });
  }

  function forgetWeather() {
    state.weather = null;
    state.weatherAt = 0;
    state.weatherTried = 0;
    state.weatherError = '';
    state.weatherBusy = false;
    state.weatherRequest += 1;
  }

  /* "Springfield, Illinois" or "Paris, FR": the part after the comma picks
     among same-named places by country, country code or region. */
  function pickPlace(results, hint) {
    var i;
    var r;
    hint = hint.toLowerCase();
    if (hint) {
      for (i = 0; i < results.length; i += 1) {
        r = results[i];
        if (String(r.country_code || '').toLowerCase() === hint ||
            String(r.country || '').toLowerCase().indexOf(hint) === 0 ||
            String(r.admin1 || '').toLowerCase().indexOf(hint) === 0) {
          return r;
        }
      }
    }
    return results[0];
  }

  function saveCity() {
    var typed = state.search.replace(/^\s+|\s+$/g, '');
    if (!typed) {
      clearCity();
      return;
    }
    var coords = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(typed);
    if (coords) {
      var lat = parseFloat(coords[1]);
      var lon = parseFloat(coords[2]);
      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        showToast('Latitude must be −90 to 90 and longitude −180 to 180.');
        return;
      }
      setPlace(typed, { name: lat.toFixed(2) + ', ' + lon.toFixed(2), country: '',
        lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 }, 'Weather set to ' + lat.toFixed(3) + ', ' + lon.toFixed(3));
      return;
    }
    var comma = typed.indexOf(',');
    var name = (comma >= 0 ? typed.substr(0, comma) : typed).replace(/\s+$/, '');
    var hint = comma >= 0 ? typed.substr(comma + 1).replace(/^\s+|\s+$/g, '') : '';
    showToast('Looking up ' + name + '…');
    getJson(GEOCODE_URL + '?name=' + encodeURIComponent(name) + '&count=10&language=en&format=json', function (err, data) {
      var results = data && data.results;
      if (err) {
        showToast('Couldn’t reach the weather service. Check the TV’s internet connection.');
        return;
      }
      if (!results || !results.length) {
        showToast('No city called “' + name + '” was found.');
        return;
      }
      var r = pickPlace(results, hint);
      setPlace(typed, {
        name: String(r.name),
        country: String(r.country_code || r.country || ''),
        lat: Math.round(r.latitude * 1000) / 1000,
        lon: Math.round(r.longitude * 1000) / 1000
      }, 'Weather set to ' + r.name + (r.admin1 ? ', ' + r.admin1 : '') + (r.country ? ', ' + r.country : ''));
    });
  }

  function setPlace(typed, place, message) {
    state.settings.weatherCity = typed;
    state.settings.weatherPlace = place;
    saveSettings();
    forgetWeather();
    showToast(message);
    state.overlay = '';
    state.search = '';
    state.currentFocus = 'action:edit-city:null:null';
    render();
    refreshWeatherIfDue(true);
  }

  function clearCity() {
    state.settings.weatherCity = '';
    state.settings.weatherPlace = null;
    forgetWeather();
    saveSettings();
    state.overlay = '';
    state.search = '';
    state.currentFocus = 'action:edit-city:null:null';
    render();
    showToast('Weather turned off.');
  }

  function openCityEditor() {
    state.overlay = 'city';
    state.search = state.settings.weatherCity ? state.settings.weatherCity.toUpperCase() : '';
    state.currentFocus = null;
    render();
  }

  /* Layout: Simple applies to the Home screen only (Apps, Settings and
     Search keep the full top bar). */
  function isSimple() {
    return !!(state.settings && state.settings.layout === 'simple' && state.view === 'home' && (!state.overlay || state.overlay === 'appmenu'));
  }

  /* ------------------------------------------- Palette by time of day */

  /* The palette switch times in minutes after midnight. With "Palette follows
     sunrise and sunset" on and a weather location set, Morning starts at
     today's sunrise and Night at sunset (Afternoon stays at 12:00); otherwise
     the fixed MORNING_STARTS / NIGHT_STARTS hours. */
  function paletteTimes() {
    var sun = state.settings && state.settings.followSun && state.settings.weatherPlace ? state.settings.sunTimes : null;
    var noon = AFTERNOON_STARTS * 60;
    if (sun && sun.rise < noon && sun.set > noon) {
      return { morning: sun.rise, afternoon: noon, night: sun.set, sun: true };
    }
    return { morning: MORNING_STARTS * 60, afternoon: noon, night: NIGHT_STARTS * 60, sun: false };
  }

  function slotFor(minutes) {
    var t = paletteTimes();
    if (minutes >= t.night || minutes < t.morning) {
      return 'night';
    }
    return minutes >= t.afternoon ? 'afternoon' : 'morning';
  }

  /* Today's theme, in this order: a birthday set to the full theme, the nearest
     holiday (js/occasions.js pick()), Christmas, then the time-of-day palette.
     Also keeps state.occasion, which carries the greeting and chip text. */
  function resolvedTheme(now) {
    var mode = state.settings ? state.settings.theme : 'auto';
    var christmasOn = isHolidaySeason(now);
    var occ = OCCASIONS && state.settings ? OCCASIONS.pick(now, state.settings, christmasOn) : null;
    /* Christmas when nothing else themes the day: this also covers Holiday theme On
       outside December, and Occasions Off (pick() then skips every holiday). */
    if (christmasOn && !(occ && occ.theme)) {
      occ = occ || { id: null };
      occ.id = 'christmas';
      occ.theme = 'holiday';
      occ.greeting = occ.greeting || 'Season’s greetings';
    }
    state.occasion = occ;
    if (occ && occ.theme) {
      return occ.theme;
    }
    if (mode !== 'auto' && THEMES.indexOf(mode) > 0) {
      return mode;
    }
    return slotFor(now.getHours() * 60 + now.getMinutes());
  }

  /* Classes on <html>: theme-morning / -afternoon / -night / -holiday, density, no-motion (Background motion
     off), is-hidden (covered by an app or page hidden: pauses all animation),
     and "booting" until the first frame. */
  function rootClasses() {
    var classes = 'theme-' + state.theme;
    var occ = state.occasion;
    if (occasionThemed()) {
      classes += ' occasion' + (occ.deco ? ' occ-has-deco' : '');
    } else if (occasionChip()) {
      classes += ' occ-chip-only';   /* a birthday greeting or countdown on the normal palette */
    }
    if (state.settings && state.settings.density === 'compact') {
      classes += ' density-compact';
    }
    if (state.settings && !state.settings.animations) {
      classes += ' no-motion';
    }
    if (state.settings && !state.settings.showClock) {
      classes += ' hide-clock';
    }
    if (state.settings && (!state.settings.showWeather || !state.settings.weatherPlace)) {
      classes += ' hide-weather';
    }
    if (state.covered || state.pageHidden) {
      classes += ' is-hidden';
    }
    if (isSimple()) {
      classes += ' layout-simple';
    }
    if (state.booting) {
      classes += ' booting';
    }
    return classes;
  }

  function applyTheme(now) {
    state.theme = resolvedTheme(now || today());
    if (state.theme === 'holiday') {
      buildHoliday();
    }
    showOccasion();
    syncMotionClock();
    var classes = rootClasses();
    if (docRoot.className !== classes) {
      docRoot.className = classes;
      /* The palette decides which sun/moon movement runs (morning rise or
         arc), so re-place them on the motion clock. */
      syncArcDelays();
    }
  }

  /* Motion clock for the hero artwork's sun/moon arc. Redrawing the screen
     (opening an app, favorites, returning Home) creates a new artwork element,
     and a browser restarts CSS animations on new elements. So the arc's
     starting point comes from this clock instead: it counts the time Home has
     been visible, stops while it is hidden (when the animation is paused too),
     and is not tied to focus, clicks or launches. No timer involved. */
  var motion = { origin: null, hiddenAt: null };

  function monotonicNow() {
    return window.performance && window.performance.now ? window.performance.now() : new Date().getTime();
  }

  function syncMotionClock() {
    var now = monotonicNow();
    var hidden = state.covered || state.pageHidden;
    if (motion.origin === null) {
      motion.origin = now;
    }
    if (hidden && motion.hiddenAt === null) {
      motion.hiddenAt = now;
    } else if (!hidden && motion.hiddenAt !== null) {
      motion.origin += now - motion.hiddenAt;
      motion.hiddenAt = null;
    }
  }

  /* Puts every sun/moon movement (hero artwork and Simple sky) where the
     motion clock says it should be: a negative delay into its alternating
     cycle, read from whichever animation the current palette applies
     (the arc, or the morning rise). Runs after each draw and palette change. */
  function syncArcDelays() {
    var list = document.querySelectorAll ? document.querySelectorAll('.art .arc, .simple-sky .arc') : [];
    var now = motion.hiddenAt !== null ? motion.hiddenAt : monotonicNow();
    var elapsed = (now - (motion.origin === null ? now : motion.origin)) / 1000;
    var i;
    var duration;
    var delay;
    for (i = 0; i < list.length; i += 1) {
      duration = parseFloat(window.getComputedStyle(list[i]).animationDuration ||
        window.getComputedStyle(list[i]).webkitAnimationDuration) || 0;
      if (duration > 0) {
        delay = '-' + (elapsed % (duration * 2)).toFixed(2) + 's';
        list[i].style.webkitAnimationDelay = delay;
        list[i].style.animationDelay = delay;
      }
    }
  }

  /* ---------------------------------------------------------- Occasions */

  /* The date the themes follow: today, or Settings → Preview a date (keeps the
     time of day, so the palette and greeting still follow the clock). */
  function today() {
    var now = new Date();
    var p = state.previewDate ? state.previewDate.split('-') : null;
    return p ? new Date(+p[0], +p[1] - 1, +p[2], now.getHours(), now.getMinutes(), now.getSeconds()) : now;
  }

  /* An occasion with its own theme today (Christmas keeps its own build) */
  function occasionThemed() {
    var occ = state.occasion;
    return !!(occ && occ.id && occ.id !== 'christmas');
  }

  /* The chip text the occasion brings: its countdown, or a birthday on another
     theme. At Christmas the Christmas countdown stays. */
  function occasionChip() {
    var occ = state.occasion;
    return occ && occ.chip && occ.id !== 'christmas' ? occ.chip : '';
  }

  /* The countdown chip's text: the occasion's, or Christmas's */
  function chipText(now) {
    return safeText(occasionChip() || countdownText(now));
  }

  function occasionIcon() {
    var occ = state.occasion;
    return occ && occ.icon ? occ.icon : '';
  }

  function occasionMarkup(key) {
    return occasionThemed() && OCCASIONS ? OCCASIONS.markup(state.occasion.id, key) : '';
  }

  /* Puts today's occasion artwork in the page (loading occasions/<id>.js the
     first time), or takes it out when the occasion ends. The header and hero
     embed the same markup whenever they redraw; this fills what's already there. */
  function showOccasion() {
    var id = occasionThemed() ? state.occasion.id : '';
    var icon = occasionIcon();
    var nodes;
    var i;
    if (icon !== state.occasionIcon) {
      state.occasionIcon = icon;
      nodes = document.querySelectorAll('.occ-logo path, .occ-icon path');
      for (i = 0; i < nodes.length; i += 1) {
        nodes[i].setAttribute('d', icon);
      }
    }
    if (id === state.occasionShown) {
      return;
    }
    if (id && !OCCASIONS.load(id, function (ready) {
      if (occasionThemed() && state.occasion.id === ready) {
        fillOccasion(ready);
      }
    })) {
      return;   /* filled when its file arrives */
    }
    fillOccasion(id);
  }

  function fillOccasion(id) {
    var fill = [['occ-particles', 'particles'], ['occ-deco', 'deco'], ['occ-big', 'scene']];
    var nodes = document.querySelectorAll('.art .occ-art');
    var node;
    var i;
    state.occasionShown = id;
    for (i = 0; i < fill.length; i += 1) {
      node = document.getElementById(fill[i][0]);
      if (node) {
        node.innerHTML = id ? OCCASIONS.markup(id, fill[i][1]) : '';
      }
    }
    for (i = 0; i < nodes.length; i += 1) {
      nodes[i].innerHTML = id ? OCCASIONS.markup(id, 'wide') : '';   /* the hero card's wide artwork */
    }
  }

  /* ---------------------------------------------------- Holiday theme */

  /* Settings → Holiday theme: Auto is on from HOLIDAY_FROM to HOLIDAY_TO. */
  function isHolidaySeason(now) {
    var mode = state.settings ? state.settings.holiday : 'auto';
    if (mode === 'on' || mode === 'off') {
      return mode === 'on';
    }
    var m = now.getMonth();
    var d = now.getDate();
    return m === HOLIDAY_FROM.month && d >= HOLIDAY_FROM.day && d <= HOLIDAY_TO.day;
  }

  /* The countdown chip, updated on the clock tick */
  function countdownText(now) {
    var xmas = new Date(now.getFullYear(), 11, 25);
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var days = Math.round((xmas - today) / 86400000);
    if (days > 1) {
      return days + ' days to Christmas';
    }
    if (days === 1) {
      return '1 day to Christmas';
    }
    return days === 0 ? 'Merry Christmas' : 'Happy holidays';
  }

  var ICON_SNOWFLAKE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"></path></svg>';

  /* Decorations (from the reference's buildHoliday()). The markup is generated
     once, the first time the theme turns on, and kept: the garland, snow and
     Simple tree are filled in once, and the header and hero reuse the same
     markup whenever they are redrawn (no work on the clock tick). Positions
     are the reference's design px, written as rem (1rem = 10px). Snow falls
     smoothly (linear); the sway, twinkle and star step about every 0.5 s. */
  var holidayHtml = null;

  function holidayMarkup(key) {
    return holidayHtml ? holidayHtml[key] : '';
  }

  function rem(px) {
    return (Math.round(px * 10) / 100) + 'rem';
  }

  function holidayPart(cls, css, inner) {
    return '<div class="' + cls + '" style="' + css + '">' + (inner || '') + '</div>';
  }

  function animStyle(duration, delay, steps) {
    var css = '-webkit-animation-delay:-' + delay + 's;animation-delay:-' + delay + 's;';
    if (duration) {
      css += '-webkit-animation-duration:' + duration + 's;animation-duration:' + duration + 's;';
    }
    if (steps) {
      css += '-webkit-animation-timing-function:steps(' + steps + ');animation-timing-function:steps(' + steps + ');';
    }
    return css;
  }

  function snowMarkup(count, w, h) {
    var html = '';
    var i;
    var size;
    var duration;
    for (i = 0; i < count; i += 1) {
      size = [4, 5, 6, 6, 8, 10][i % 6];
      duration = h > 500 ? 22 + Math.random() * 26 : 10 + Math.random() * 10;
      html += holidayPart('flake', 'left:' + rem(Math.round(Math.random() * w)) + ';width:' + rem(size) + ';height:' + rem(size) + ';' +
        'opacity:' + [0.35, 0.5, 0.65, 0.8][i % 4] + ';' +
        animStyle(duration.toFixed(1), (Math.random() * 48).toFixed(1)));
    }
    return html;
  }

  function garlandMarkup() {
    var W = 320;
    var colours = ['var(--accent-2)', 'var(--accent)', 'var(--aqua)', 'var(--accent-4)'];
    var html = '';
    var i;
    var drop;
    for (i = 0; i < 7; i += 1) {
      html += holidayPart('swag', 'left:' + rem(-80 + i * W)) + holidayPart('tinsel', 'left:' + rem(-70 + i * W));
    }
    for (i = 0; i < 8; i += 1) {
      html += holidayPart('knot-pine', 'left:' + rem(-102 + i * W));
    }
    for (i = 0; i < 8; i += 1) {
      drop = 24 + (i % 3) * 10;
      html += holidayPart('bauble', 'left:' + rem(-97 + i * W) + ';height:' + rem(drop + 40) + ';' + animStyle(0, (i * 1.3).toFixed(1)),
        '<div class="string" style="height:' + rem(drop) + '"></div>' +
        '<div class="cap" style="top:' + rem(drop - 2) + '"></div>' +
        '<div class="ball" style="top:' + rem(drop + 5) + ';background:' + colours[i % 4] + '"></div>');
    }
    return html;
  }

  function wreathMarkup() {
    var html = '';
    var k;
    var a;
    for (k = 0; k < 12; k += 1) {
      a = k * Math.PI / 6;
      html += '<i style="left:' + rem(26 + 19 * Math.cos(a) - 7) + ';top:' + rem(26 + 19 * Math.sin(a) - 7) + '"></i>';
    }
    html += '<u style="left:.8rem;top:1rem"></u><u style="left:3.8rem;top:1.4rem"></u><u style="left:4rem;top:3.4rem"></u><u style="left:.6rem;top:3.2rem"></u>';
    return html + '<span class="bow-l"></span><span class="bow-r"></span><span class="knot"></span>';
  }

  /* Retro tree: gold disc, three stacked tiers, trunk, ornaments, starburst, gifts. */
  function treeMarkup(cx, y, scale, ground) {
    function S(v) {
      return Math.round(v * scale);
    }
    var tiers = [[0, 70, 120, 'var(--accent-3)'], [60, 110, 190, 'var(--pine-deep)'], [130, 150, 260, 'var(--accent-3)']];
    var ornaments = [[-20, 60, 'var(--accent-2)', 0], [18, 85, 'var(--accent)', 1], [-45, 140, 'var(--aqua)', 0], [30, 150, 'var(--accent-4)', 1],
      [-5, 118, 'var(--snow)', 0], [-70, 235, 'var(--accent)', 1], [55, 225, 'var(--accent-2)', 0], [0, 200, 'var(--accent-4)', 0],
      [-30, 262, 'var(--snow)', 1], [85, 268, 'var(--aqua)', 0]];
    var gifts = [[-125, 70, 54, 'var(--accent-2)', 'var(--accent)'], [-50, 54, 40, 'var(--aqua)', 'var(--snow)'], [70, 64, 48, 'var(--accent)', 'var(--accent-2)']];
    var html = '';
    var i;
    var t;
    var o;
    var g;
    var w;
    var h;
    var c = S(30) - 2;
    if (ground) {
      html += holidayPart('tree-part tree-ground', 'left:2rem;top:' + rem(y + S(300)) + ';width:60rem');
    }
    html += holidayPart('tree-part tree-disc', 'left:' + rem(cx - S(150)) + ';top:' + rem(y + S(10)) + ';width:' + rem(S(300)) + ';height:' + rem(S(300)));
    for (i = 0; i < tiers.length; i += 1) {
      t = tiers[i];
      html += holidayPart('tree-part tree-tier', 'left:' + rem(cx - S(t[2]) / 2) + ';top:' + rem(y + S(t[0])) + ';' +
        'border-left-width:' + rem(S(t[2] / 2)) + ';border-right-width:' + rem(S(t[2] / 2)) + ';border-bottom-width:' + rem(S(t[1])) + ';border-bottom-color:' + t[3]);
    }
    html += holidayPart('tree-part tree-trunk', 'left:' + rem(cx - S(12)) + ';top:' + rem(y + S(280)) + ';width:' + rem(S(24)) + ';height:' + rem(S(26)));
    for (i = 0; i < ornaments.length; i += 1) {
      o = ornaments[i];
      html += holidayPart('tree-part tree-orn' + (o[3] ? ' tw' : ''), 'left:' + rem(cx + S(o[0]) - S(8)) + ';top:' + rem(y + S(o[1])) + ';' +
        'width:' + rem(S(16)) + ';height:' + rem(S(16)) + ';background:' + o[2] + ';' + animStyle(0, i % 3));
    }
    html += holidayPart('tree-part tree-star', 'left:' + rem(cx - S(30)) + ';top:' + rem(y - S(36)) + ';width:' + rem(S(60)) + ';height:' + rem(S(60)),
      '<b style="left:' + rem(c) + '"></b>' +
      '<b style="left:' + rem(c) + ';-webkit-transform:rotate(45deg);transform:rotate(45deg)"></b>' +
      '<b style="left:' + rem(c) + ';-webkit-transform:rotate(90deg);transform:rotate(90deg)"></b>' +
      '<b style="left:' + rem(c) + ';-webkit-transform:rotate(135deg);transform:rotate(135deg)"></b>' +
      '<i style="left:' + rem(S(30) - S(9)) + ';top:' + rem(S(30) - S(9)) + ';width:' + rem(S(18)) + ';height:' + rem(S(18)) + '"></i>');
    for (i = 0; i < gifts.length; i += 1) {
      g = gifts[i];
      w = S(g[1]);
      h = S(g[2]);
      html += holidayPart('tree-part tree-gift', 'left:' + rem(cx + S(g[0])) + ';top:' + rem(y + S(306) - h) + ';width:' + rem(w) + ';height:' + rem(h) + ';background:' + g[3],
        '<b style="left:' + rem(w / 2 - 4) + ';top:0;width:.8rem;height:' + rem(h) + ';background:' + g[4] + '"></b>' +
        '<b style="left:0;top:' + rem(h / 2 - 4) + ';width:' + rem(w) + ';height:.8rem;background:' + g[4] + '"></b>');
    }
    return html;
  }

  /* Once, the first time the holiday theme turns on: generate the markup and
     fill every container already on screen. */
  function buildHoliday() {
    if (holidayHtml) {
      return;
    }
    holidayHtml = {
      garland: garlandMarkup(),
      snow: snowMarkup(46, 1920, 1080),
      artSnow: snowMarkup(16, 640, 360),
      wreath: wreathMarkup(),
      artTree: treeMarkup(330, 34, 0.95, false),
      bigTree: treeMarkup(320, 80, 1.3, true)
    };
    var fill = [['#garland', 'garland'], ['#snow', 'snow'], ['#big-tree', 'bigTree'],
      ['.wreath', 'wreath'], ['.art-tree', 'artTree'], ['.art-snow', 'artSnow']];
    var i;
    var j;
    var list;
    for (i = 0; i < fill.length; i += 1) {
      list = document.querySelectorAll(fill[i][0]);
      for (j = 0; j < list.length; j += 1) {
        if (!list[j].firstChild) {
          list[j].innerHTML = holidayHtml[fill[i][1]];
        }
      }
    }
  }

  /* -------------------------------------------------------------- Home */

  function heroApp() {
    var list = homeApps();
    return visibleApp(state.heroId) || visibleApp(state.settings.featured) ||
      visibleApp(state.settings.recent[0]) || list[0] || visibleApps()[0] || null;
  }

  /* Hero artwork: the reference's sun (day) or moon (night) scene drifting on a
     slow arc. It is built once and kept, so focus changes swap only the hero
     text and the arc never restarts. */
  var STARBURST = '<i class="starburst"><b></b><b></b><b></b><b></b></i>';

  function heroArt(app) {
    return '<div class="art" role="img" aria-label="' + safeText(app ? titleOf(app) : 'Glasshouse') + '">' +
      '<i class="dawn d1 morning-only"></i><i class="dawn d2 morning-only"></i><i class="dawn d3 morning-only"></i>' +
      '<i class="art-sky sun-only arc"><i class="sun"></i><i class="sun-2"></i></i>' +
      '<i class="art-sky night-only arc slow"><i class="moon"></i><i class="moon-shade"></i></i>' +
      '<i class="hill-1"></i><i class="hill-2"></i>' +
      '<i class="art-star">' + STARBURST + '</i>' +
      '<i class="twinkle night-only">' + STARBURST + '</i>' +
      '<i class="star-dot s1 night-only"></i><i class="star-dot s2 night-only"></i><i class="star-dot s3 night-only"></i>' +
      '<div class="art-tree holiday-only">' + holidayMarkup('artTree') + '</div>' +
      '<div class="art-snow holiday-only">' + holidayMarkup('artSnow') + '</div>' +
      '<div class="occ-art occ-only">' + occasionMarkup('wide') + '</div></div>';
  }

  function heroInner(app) {
    return heroCopy(app) + heroArt(app);
  }

  function heroCopy(app) {
    if (!app) {
      return '<div class="hero-copy"><span class="kicker">Glasshouse</span><h1 class="hero-title">' +
        (isDemo ? 'No demo apps' : 'Waiting for apps') + '</h1><span class="hero-sub">' +
        (apps.length ? 'All apps are hidden. Review them in LG Home.' :
          'No applications are available yet. Check the Glasshouse connection or open Settings.') +
        '</span></div>';
    }
    var id = String(app.id);
    var favorite = appIsFavorite(id);
    var recentIndex = state.settings.recent.indexOf(id);
    var all = visibleApps();
    var position = 0;
    var i;
    for (i = 0; i < all.length; i += 1) {
      if (String(all[i].id) === id) {
        position = i + 1;
      }
    }
    var kicker = recentIndex === 0 ? 'Last opened' : (recentIndex > 0 ? 'Recently opened' :
      (favorite ? 'From your favorites' : (app.folder ? 'In More apps' : 'Ready to open')));
    var details = [id.indexOf('page:') === 0 ? 'Saved web page' : 'App'];
    if (favorite) {
      details.push('Favorite');
    }
    if (recentIndex === 0) {
      details.push('Opened last');
    } else if (recentIndex > 0) {
      details.push('#' + (recentIndex + 1) + ' in recent');
    }
    if (position) {
      details.push(position + ' of ' + all.length);
    }
    return '<div class="hero-copy hero-fade"><span class="kicker">' + safeText(kicker) + '</span>' +
      '<h1 class="hero-title">' + safeText(titleOf(app)) + '</h1>' +
      '<span class="hero-sub">' + safeText(details.join(' · ')) + '</span>' +
      '<div class="hero-actions"><button class="btn btn-primary" data-focusable="1" data-kind="app" data-id="' +
      safeText(id) + '">' + ICON_PLAY + 'Open</button>' +
      '<button class="btn btn-secondary" data-focusable="1" data-action="toggle-favorite" data-id="' + safeText(id) + '">' +
      (favorite ? 'Remove favorite' : 'Add to favorites') + '</button></div></div>';
  }

  /* Recommended follows the hero app. With no content API, suggestions come
     from local history: what you open after this app, recents, favorites,
     then its neighbours in your app order. */
  function recommendationsFor(app) {
    var result = [];
    var seen = {};
    var id = String(app.id);
    var list = homeApps();
    var i;
    var index = -1;
    seen[id] = true;
    function add(candidateId, reason) {
      var candidate = visibleApp(candidateId);
      if (candidate && !seen[String(candidate.id)] && result.length < RECOMMENDED_COUNT) {
        seen[String(candidate.id)] = true;
        result.push({ app: candidate, reason: reason });
      }
    }
    var followers = state.settings.followers[id] || [];
    for (i = 0; i < followers.length; i += 1) {
      add(followers[i], 'Often opened after ' + titleOf(app));
    }
    for (i = 0; i < state.settings.recent.length; i += 1) {
      add(state.settings.recent[i], 'Opened recently');
    }
    for (i = 0; i < state.settings.favorites.length; i += 1) {
      add(state.settings.favorites[i], 'Favorite');
    }
    for (i = 0; i < list.length; i += 1) {
      if (String(list[i].id) === id) {
        index = i;
      }
    }
    for (i = 1; i < list.length && result.length < RECOMMENDED_COUNT; i += 1) {
      add(list[(Math.max(index, 0) + i) % list.length].id, 'Also in your apps');
    }
    return result;
  }

  /* Five cards in the reference's looks (c-1…c-5, by position). Slots without
     a suggestion stay as faded, non-focusable placeholders. */
  function cardShapes(slot) {
    return '<i class="shape"></i>' + (slot === 2 || slot === 5 ? '<i class="shape-2"></i>' : '');
  }

  function recommendedInner(app) {
    if (state.settings.showContent && state.content.length) {
      return contentInner(app);
    }
    var recs = app ? recommendationsFor(app) : [];
    var html = '<div class="section-head start"><span class="label">Recommended</span>' +
      (app ? '<span class="tag">for ' + safeText(titleOf(app)) + '</span>' : '') +
      (recs.length ? '' : '<span class="hint hint-inline">Suggestions appear as you open apps</span>') + '</div>';
    var i;
    var slot;
    html += '<div class="cards">';
    for (i = 0; i < RECOMMENDED_COUNT; i += 1) {
      slot = i + 1;
      if (i < recs.length) {
        html += '<button class="card c-' + slot + '" data-focusable="1" data-kind="app" data-id="' +
          safeText(recs[i].app.id) + '" aria-label="' + safeText(titleOf(recs[i].app) + ', ' + recs[i].reason) + '">' +
          cardShapes(slot) +
          '<span class="card-body"><span class="card-title">' + safeText(titleOf(recs[i].app)) +
          '</span><span class="card-meta">' + safeText(recs[i].reason) + '</span></span></button>';
      } else {
        html += '<div class="card c-' + slot + ' is-placeholder" aria-hidden="true">' + cardShapes(slot) + '</div>';
      }
    }
    return html + '</div>';
  }

  /* Recommended from the apps' own cards: titles with their artwork. OK opens
     the app at that title. The row scrolls when there are more than five. */
  function contentInner(app) {
    var pick = contentFor(app);
    var html = '<div class="section-head start"><span class="label">Recommended</span>' +
      '<span class="tag">' + (pick.from ? 'From ' + safeText(titleOf(pick.from)) : (app ? 'From your other apps' : 'From your apps')) + '</span></div>';
    var i;
    var slot;
    var card;
    var art;
    html += '<div class="cards is-content">';
    for (i = 0; i < Math.max(pick.cards.length, RECOMMENDED_COUNT); i += 1) {
      slot = i % 5 + 1;
      card = pick.cards[i];
      if (card) {
        art = state.settings.cardArt === 'default' ? '' : card.image;
        html += '<button class="card content-card c-' + slot + (art ? ' has-art' : '') + '" data-focusable="1" data-kind="content" data-id="' +
          safeText(card.key) + '" aria-label="' + safeText(card.title + (card.category ? ', ' + card.category : '') + ', ' + appName(card.appId)) + '">' +
          cardShapes(slot) + (art ? artMarkup(art) + '<i class="card-scrim"></i>' : '') +
          '<span class="card-body"><span class="card-title">' + safeText(card.title || appName(card.appId)) + '</span>' +
          '<span class="card-meta">' + safeText((card.category ? card.category + ' · ' : '') + appName(card.appId)) + '</span></span></button>';
      } else {
        html += '<div class="card c-' + slot + ' is-placeholder" aria-hidden="true">' + cardShapes(slot) + '</div>';
      }
    }
    return html + '</div>';
  }

  /* Simple layout: big greeting, clock, date and weather line (filled by the clock tick and the weather). */
  function simpleViewMarkup() {
    return '<div class="simple-view"><span class="simple-greeting" id="simple-greeting"></span>' +
      '<div class="simple-clock"><span class="simple-time" id="simple-time"></span>' +
      '<span class="simple-date-line"><span class="simple-date" id="simple-date"></span><span id="simple-battery"></span></span></div>' +
      '<div class="simple-weather" id="simple-weather" style="display:none">' +
      ICON_SUN.replace(/width="22" height="22"/, 'width="40" height="40"') +
      ICON_MOON.replace(/width="22" height="22"/, 'width="40" height="40"') +
      '<span class="simple-temp" id="simple-weather-text"></span><span class="simple-place" id="simple-place"></span></div>' +
      '<div class="simple-forecast" id="simple-forecast" style="display:none"></div></div>';
  }

  function renderHome() {
    var app = heroApp();
    state.heroId = app ? String(app.id) : '';
    var html = '<div class="home">' + simpleViewMarkup() +
      '<div class="hero" id="hero" data-section="Hero">' + heroInner(app) + '</div>';
    if (state.settings.showApps || state.settings.layout === 'simple') {
      var list = homeApps();
      var shown = list.slice(0, HOME_APP_LIMIT);
      var more = visibleApps().length - shown.length;
      var i;
      html += '<section class="section" data-section="Apps">' +
        sectionHead('Apps', shown.length ? shown.length + ' of ' + apps.length + ' shown' : '');
      /* Simple layout: connected devices and the apps as one row, with a divider
         between them: devices first, or apps first (Settings → Simple layout order). */
      var devices = devicesShown() ? homeDevices() : [];
      var pinned = devices.length ? pinnedDevice() : null;
      var deviceGroup = '';
      var appsHtml = '';
      if (devices.length) {
        deviceGroup = '<div class="devices-group"><span class="label">Devices</span><div class="devices">';
        for (i = 0; i < devices.length; i += 1) {
          deviceGroup += deviceTileMarkup(devices[i], devices[i] === pinned);
        }
        deviceGroup += '</div></div>';
      }
      if (!shown.length && !more) {
        appsHtml += '<div class="empty-state">No applications to show.</div>';
      } else {
        appsHtml += '<div class="row row-apps">';
        for (i = 0; i < shown.length; i += 1) {
          appsHtml += state.moveId === String(shown[i].id) ? appTileMarkup(shown[i]).replace('class="tile ', 'class="tile is-moving ') : appTileMarkup(shown[i]);
        }
        if (more > 0) {
          appsHtml += '<button class="tile tile-more" data-focusable="1" data-view="apps" aria-label="More apps, ' + more +
            ' apps"><span class="mini-grid" aria-hidden="true"><i></i><i></i><i></i><i></i></span>More · ' + more + '</button>';
        }
        /* Simple has no menu bar, so Search and Settings sit at the end of the row
           (hidden in Full, where the menu has them). */
        appsHtml += '<button class="tile tile-more tile-tool" data-focusable="1" data-action="open-search" aria-label="Search">' + ICON_SEARCH + 'Search</button>' +
          '<button class="tile tile-more tile-tool" data-focusable="1" data-view="settings" aria-label="Settings">' + ICON_SETTINGS + 'Settings</button>';
        appsHtml += '</div>';
      }
      if (devices.length) {
        var appsGroup = '<div class="apps-group"><span class="label">Apps</span>' + appsHtml + '</div>';
        var divider = '<div class="devices-divider" aria-hidden="true"></div>';
        html += appsFirst() ?
          '<div class="bottom-row apps-first">' + appsGroup + divider + deviceGroup + '</div>' :
          '<div class="bottom-row">' + deviceGroup + divider + appsGroup + '</div>';
      } else {
        html += appsHtml;
      }
      html += '</section>';
    }
    if (state.settings.showRecent) {
      html += '<section class="section" id="recommended" data-section="Recommended">' + recommendedInner(app) + '</section>';
    }
    if (state.settings.showInputs) {
      var sources = recentInputs();
      html += '<div class="strip" data-section="Inputs"><span class="label">Inputs</span><div class="row">';
      for (i = 0; i < sources.length; i += 1) {
        html += pillMarkup(sources[i]);
      }
      if (channels.length) {
        html += '<button class="pill" data-focusable="1" data-view="channels">Channels<span class="muted"> · ' +
          channels.length + '</span></button>';
      }
      if (!sources.length && !channels.length) {
        html += '<span class="hint">No visible inputs</span>';
      }
      html += '</div></div>';
    }
    return html + '</div>';
  }

  /* Swap the hero text; leave the artwork scene running. */
  function updateHero(hero, app) {
    var copy = hero.querySelector('.hero-copy');
    var art = hero.querySelector('.art');
    if (!copy || !art) {
      hero.innerHTML = heroInner(app);
      return;
    }
    /* If a hero button has focus (Up pressed just before this redraw), carry
       focus to the same button on the new hero instead of losing it. */
    var focused = copy.querySelector('.is-focused');
    var focusedAction = focused ? (focused.getAttribute('data-action') || 'open') : '';
    var holder = document.createElement('div');
    holder.innerHTML = heroCopy(app);
    var fresh = holder.firstChild;
    hero.replaceChild(fresh, copy);
    art.setAttribute('aria-label', app ? titleOf(app) : 'Glasshouse');
    if (focused) {
      var buttons = fresh.getElementsByTagName('button');
      var i;
      var target = buttons[0] || null;
      for (i = 0; i < buttons.length; i += 1) {
        if ((buttons[i].getAttribute('data-action') || 'open') === focusedAction) {
          target = buttons[i];
        }
      }
      if (target) {
        focusNode(target, state.focusAuto);
      } else {
        restoreFocus();
      }
    }
  }

  /* Swap only the hero and Recommended row; the apps row keeps its scroll. */
  function refreshHeroAndRecommended() {
    state.heroTimer = null;
    if (state.view !== 'home' || state.overlay || state.covered || isSimple()) {
      return;
    }
    var app = heroApp();
    var hero = document.getElementById('hero');
    var rec = document.getElementById('recommended');
    if (hero) {
      updateHero(hero, app);
    }
    if (rec) {
      swapRecommended(rec, app);
    }
  }

  /* Redraw Recommended for an app. If a card has focus (Down pressed just
     before this redraw, or new cards arrived), keep focus on the card in the
     same position, or the last one left. */
  function swapRecommended(rec, app) {
    var cards = rec.querySelectorAll('[data-focusable]');
    var slot = -1;
    var i;
    for (i = 0; i < cards.length; i += 1) {
      if (/\bis-focused\b/.test(cards[i].className)) {
        slot = i;
      }
    }
    rec.innerHTML = recommendedInner(app);
    if (slot >= 0) {
      cards = rec.querySelectorAll('[data-focusable]');
      if (cards.length) {
        focusNode(cards[Math.min(slot, cards.length - 1)], state.focusAuto);
      } else {
        restoreFocus();
      }
    }
  }

  function followFocus(node) {
    if (state.view !== 'home' || state.overlay || node.getAttribute('data-kind') !== 'app' ||
        sectionOf(node) !== 'Apps') {
      return;
    }
    var id = node.getAttribute('data-id');
    if (id === state.heroId) {
      return;
    }
    state.heroId = id;
    if (state.heroTimer) {
      window.clearTimeout(state.heroTimer);
    }
    /* A short settle delay keeps held arrow keys responsive. */
    state.heroTimer = window.setTimeout(refreshHeroAndRecommended, 90);
  }

  /* ----------------------------------------------------- Other views */

  function screenHead(title, subtitle) {
    return '<div class="screen-head"><h1 class="screen-title">' + safeText(title) +
      '</h1><p class="screen-subtitle">' + safeText(subtitle) + '</p></div>';
  }

  function renderApps() {
    var list = visibleApps();
    var normal = [];
    var folder = [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      (list[i].folder ? folder : normal).push(list[i]);
    }
    var html = '<div class="screen-scroll">' + screenHead('Apps', 'Your installed apps, in Glasshouse order. The hero’s button adds a favorite.');
    if (normal.length) {
      html += gridSection('Applications', normal, 'app', normal.length + ' apps');
    }
    if (folder.length) {
      html += gridSection('More Apps', folder, 'app', folder.length + ' apps');
    }
    if (!normal.length && !folder.length) {
      html += '<div class="empty-state">' + (isDemo ? 'No simulated applications.' : 'No visible applications were found.') + '</div>';
    }
    return html + '</div>';
  }

  function renderInputs() {
    var list = visibleInputs();
    var html = '<div class="screen-scroll">' + screenHead('Inputs', 'Choose a connected input or the tuner.');
    if (list.length) {
      html += gridSection('Available inputs', list, 'input');
    } else {
      html += '<div class="empty-state">' + (inputs.length ? 'No sources are visible. Review input visibility in Settings.' : 'No inputs are available.') + '</div>';
    }
    return html + '</div>';
  }

  function renderChannels() {
    var html = '<div class="screen-scroll">' + screenHead('Live TV', 'Channels provided by Glasshouse.');
    if (channels.length) {
      html += gridSection('Channels', channels, 'channel', channels.length + ' channels');
    } else {
      html += '<div class="empty-state">No tuner channels are available.</div>';
    }
    return html + '</div>';
  }

  /* A settings row. On/off settings (isSwitch) get the mock-up's switch. */
  function settingRow(label, description, action, value, isSwitch) {
    var control = isSwitch ?
      '<button class="setting-switch" role="switch" aria-checked="' + (value ? 'true' : 'false') + '" data-focusable="1" data-action="' +
        safeText(action) + '"><span class="switch-state">' + onOff(value) + '</span>' + switchTrack(value) + '</button>' :
      '<button class="setting-button" data-focusable="1" data-action="' + safeText(action) + '">' + safeText(value) + '</button>';
    return '<div class="setting-row"><span class="setting-label">' + safeText(label) +
      (description ? '<span class="setting-description">' + safeText(description) + '</span>' : '') +
      '</span>' + control + '</div>';
  }

  function switchTrack(on) {
    return '<span class="switch-track' + (on ? ' is-on' : '') + '" aria-hidden="true"><span class="switch-knob"></span></span>';
  }

  /* The top of Settings, after the reference mock-up (design/Settings.dc.html):
     Home layout cards, Colour palette rows, and the Show on Home switches. */
  function homeSettingsMarkup() {
    var s = state.settings;
    var html = '<div class="home-settings"><div class="settings-col">';
    var layouts = [
      ['full', 'Full', 'Hero, apps, recommendations, inputs'],
      ['simple', 'Simple', 'Big clock and weather, apps along the bottom']
    ];
    var times = paletteTimes();
    var palettes = [
      ['auto', 'Auto', (times.sun ? 'Sunrise ' + minuteText(times.morning) + ' · Sunset ' + minuteText(times.night) : 'Changes with the time of day') +
        (s.theme === 'auto' ? ' · ' + (state.theme === 'holiday' ? 'Holiday theme on' :
          (occasionThemed() ? occasionName(state.occasion.id) + ' theme on' : capitalize(state.theme) + ' now')) : '')],
      ['morning', 'Morning', hourRange(times.morning, times.afternoon) + (times.sun ? ' · from sunrise' : '')],
      ['afternoon', 'Afternoon', hourRange(times.afternoon, times.night)],
      ['night', 'Night', hourRange(times.night, times.morning) + (times.sun ? ' · from sunset' : '')]
    ];
    var place = s.weatherPlace;
    var toggles = [
      ['showDevices', 'Connected devices', 'Simple layout: plugged-in HDMI devices beside the apps (order under More settings). ' + pinnedText()],
      ['showClock', 'Clock and date', 'The clock and date on Home'],
      ['clock24', '24-hour clock', s.clock24 ? 'Shows 15:20. Off: 12-hour time, 3:20 PM' : 'Off: 12-hour time, 3:20 PM. On: 15:20'],
      ['showCounts', 'App and input count', 'The chip at the top right with how many apps, inputs and channels you have'],
      ['showBattery', 'Remote battery', batteryText() ? 'Beside the date: ' + batteryText().replace(/^Remote:? /, '') + ' now' : 'The Magic Remote’s battery beside the date'],
      ['showWeather', 'Weather', place ? 'Temperature and conditions for ' + place.name : 'Set a location under More settings to turn this on'],
      ['animations', 'Background motion', 'Floating shapes and the drifting sun and moon']
    ];
    var i;
    var on;
    html += '<div class="settings-block"><span class="label">Home layout</span><div class="layout-cards">';
    for (i = 0; i < layouts.length; i += 1) {
      on = s.layout === layouts[i][0];
      html += '<button class="layout-card' + (on ? ' is-selected' : '') + '" aria-pressed="' + on + '" data-focusable="1" data-action="set-layout" data-id="' +
        layouts[i][0] + '"><span class="layout-preview preview-' + layouts[i][0] + '" aria-hidden="true">' +
        (layouts[i][0] === 'full' ? '<i class="p1"></i><i class="p2"></i><i class="p3"></i><i class="t1"></i><i class="t2"></i><i class="t3"></i><i class="t4"></i><i class="p4"></i>' :
          '<i class="p1"></i><i class="p2"></i><i class="s1"></i><i class="s2"></i><i class="t1"></i><i class="t2"></i><i class="t3"></i><i class="t4"></i>') +
        '</span><span class="option-name">' + layouts[i][1] + '</span><span class="option-desc">' + layouts[i][2] + '</span></button>';
    }
    html += '</div></div><div class="settings-block"><span class="label">Colour palette</span><div class="palette-list">';
    for (i = 0; i < palettes.length; i += 1) {
      on = s.theme === palettes[i][0];
      html += '<button class="palette-row' + (on ? ' is-selected' : '') + '" aria-pressed="' + on + '" data-focusable="1" data-action="set-theme" data-id="' +
        palettes[i][0] + '"><span class="swatches sw-' + palettes[i][0] + '" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<span class="option-name">' + palettes[i][1] + '</span><span class="option-desc">' + palettes[i][2] + '</span></button>';
    }
    /* Holiday theme: Auto / On / Off; OK moves to the next */
    var holidayDesc = {
      auto: '1–26 December' + (isHolidaySeason(today()) ? ' · on now' : ''),
      on: 'Always on, in place of the palette',
      off: 'Never; the palette above always applies'
    }[s.holiday];
    html += '</div></div><div class="settings-block"><span class="label">Holiday theme</span><div class="palette-list">' +
      '<button class="palette-row" data-focusable="1" data-action="cycle-holiday"><span class="swatches sw-holiday" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="option-name">' + { auto: 'Auto', on: 'On', off: 'Off' }[s.holiday] + '</span><span class="option-desc">' + holidayDesc + '</span></button>';
    html += '</div></div>' + occasionSettingsMarkup();
    html += '</div><div class="settings-col settings-col-right"><span class="label">Show on Home</span><div class="switch-panel">';
    for (i = 0; i < toggles.length; i += 1) {
      on = !!s[toggles[i][0]];
      html += '<button class="switch-row" role="switch" aria-checked="' + on + '" data-focusable="1" data-action="toggle-' + toggles[i][0] + '">' +
        '<span class="switch-text"><span class="option-name">' + toggles[i][1] + '</span><span class="option-desc">' + safeText(toggles[i][2]) + '</span></span>' +
        '<span class="switch-state">' + onOff(on) + '</span>' + switchTrack(on) + '</button>';
    }
    return html + '</div><p class="settings-note">The 4 px pixel shift always stays on to protect the OLED panel, even with background motion off.</p></div></div>';
  }

  /* ------------------------------------------- Settings: occasions */

  function occasionName(id) {
    var list = OCCASIONS ? OCCASIONS.list : [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (list[i].id === id) {
        return list[i].name;
      }
    }
    return id === 'birthday' ? 'Birthday' : capitalize(id);
  }

  function dayNumber(d) {
    return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  }

  function shortDate(d) {
    return d.getDate() + ' ' + MONTH_NAMES[d.getMonth()].substr(0, 3);
  }

  /* The next (or current) run of a holiday: [start, end, mainDay] */
  function occasionWindow(o, now) {
    var w = o.window(now.getFullYear());
    if (dayNumber(w[1]) < dayNumber(now)) {
      w = o.window(now.getFullYear() + 1);
    }
    return w;
  }

  /* The holidays Settings lists (Christmas has its own Holiday theme control) */
  function holidayList() {
    return OCCASIONS ? OCCASIONS.list.filter(function (o) { return o.id !== 'christmas'; }) : [];
  }

  /* Left column, under Holiday theme: Occasions Auto / Off, and the Birthdays screen */
  function occasionSettingsMarkup() {
    var s = state.settings;
    var now = today();
    var desc;
    var next = null;
    var list = holidayList();
    var i;
    var w;
    if (s.occasions === 'off') {
      desc = 'No holiday themes; birthday greetings still show';
    } else if (occasionThemed()) {
      desc = occasionName(state.occasion.id) + ' · on now';
    } else {
      for (i = 0; i < list.length; i += 1) {
        if (s.occasionsOff.indexOf(list[i].id) < 0) {
          w = occasionWindow(list[i], now);
          if (!next || dayNumber(w[0]) < dayNumber(next.w[0])) {
            next = { o: list[i], w: w };
          }
        }
      }
      desc = next ? 'Next: ' + next.o.name + ', from ' + shortDate(next.w[0]) : 'Every holiday is off below';
    }
    var count = s.birthdays.length;
    var soon = nextBirthday();
    return '<div class="settings-block"><span class="label">Holidays and birthdays</span><div class="palette-list">' +
      '<button class="palette-row" data-focusable="1" data-action="cycle-occasions"><span class="swatches sw-occasions" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="option-name">Occasions: ' + (s.occasions === 'off' ? 'Off' : 'Auto') + '</span><span class="option-desc">' + safeText(desc) + '</span></button>' +
      '<button class="palette-row" data-focusable="1" data-action="open-birthdays"><span class="swatches sw-birthday" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<span class="option-name">Birthdays</span><span class="option-desc">' +
      safeText(count ? count + ' saved' + (soon ? ' · next: ' + soon.name + ', ' + soon.day + ' ' + MONTH_NAMES[soon.month - 1] : '') : 'Add birthdays for a birthday screen') +
      '</span></button></div></div>';
  }

  /* More settings: one switch per holiday (occasionsOff) */
  function holidaySwitchesMarkup() {
    var s = state.settings;
    var list = holidayList();
    var now = today();
    var html = '<section class="section">' + sectionHead('Holidays', s.occasions === 'off' ? 'Occasions are off' : 'each one on or off') +
      '</section><div class="settings-list">';
    var i;
    var w;
    var on;
    for (i = 0; i < list.length; i += 1) {
      w = occasionWindow(list[i], now);
      on = s.occasionsOff.indexOf(list[i].id) < 0;
      html += '<div class="setting-row"><span class="setting-label">' + safeText(list[i].name) +
        '<span class="setting-description">' + (dayNumber(w[0]) === dayNumber(w[1]) ? shortDate(w[0]) : shortDate(w[0]) + ' – ' + shortDate(w[1])) + ' ' + w[1].getFullYear() + '</span></span>' +
        '<button class="setting-switch" role="switch" aria-checked="' + on + '" data-focusable="1" data-action="occ-toggle" data-id="' + list[i].id + '">' +
        '<span class="switch-state">' + onOff(on) + '</span>' + switchTrack(on) + '</button></div>';
    }
    return html + '</div>';
  }

  /* The saved birthday coming up next (today included), or null */
  function nextBirthday() {
    var list = state.settings.birthdays;
    var now = today();
    var best = null;
    var bestIn = 0;
    var i;
    var when;
    var n;
    for (i = 0; i < list.length; i += 1) {
      when = new Date(now.getFullYear(), list[i].month - 1, list[i].day);
      n = dayNumber(when) - dayNumber(now);
      if (n < 0) {
        n = dayNumber(new Date(now.getFullYear() + 1, list[i].month - 1, list[i].day)) - dayNumber(now);
      }
      if (!best || n < bestIn) {
        best = list[i];
        bestIn = n;
      }
    }
    return best;
  }

  /* Settings → Preview a date: each holiday's main day and each saved birthday,
     in date order from today, as 'YYYY-M-D'. */
  function previewChoices() {
    var now = new Date();
    var result = [];
    var list = OCCASIONS ? OCCASIONS.list : [];
    var b = state.settings.birthdays;
    var i;
    var d;
    for (i = 0; i < list.length; i += 1) {
      d = occasionWindow(list[i], now)[list[i].id === 'christmas' ? 0 : 2];
      if (list[i].id === 'christmas') {
        d = new Date(d.getFullYear(), 11, 15);   /* mid-December */
      }
      result.push({ date: d, label: occasionName(list[i].id) });
    }
    for (i = 0; i < b.length; i += 1) {
      d = new Date(now.getFullYear(), b[i].month - 1, b[i].day);
      if (dayNumber(d) < dayNumber(now)) {
        d = new Date(now.getFullYear() + 1, b[i].month - 1, b[i].day);
      }
      result.push({ date: d, label: b[i].name + '’s birthday' });
    }
    result.sort(function (x, y) { return x.date - y.date; });
    for (i = 0; i < result.length; i += 1) {
      d = result[i].date;
      result[i].key = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    }
    return result;
  }

  function previewLabel() {
    var list;
    var i;
    if (!state.previewDate) {
      return 'Off';
    }
    list = previewChoices();
    for (i = 0; i < list.length; i += 1) {
      if (list[i].key === state.previewDate) {
        return list[i].label + ' · ' + shortDate(list[i].date);
      }
    }
    return state.previewDate;
  }

  /* ------------------------------------------- Settings → Birthdays */

  function newBirthdayDraft() {
    var now = today();
    return { name: '', month: now.getMonth() + 1, day: now.getDate(), mode: 'theme', countdown: true, index: -1 };
  }

  /* "GRANDMA ROSE" (the on-screen keyboard types capitals) → "Grandma Rose" */
  function nameCase(text) {
    return String(text).replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ').toLowerCase()
      .replace(/(^|[\s\-'’])([a-z])/g, function (m, sep, ch) { return sep + ch.toUpperCase(); })
      .substr(0, BIRTHDAY_NAME_MAX);
  }

  function birthdayDesc(b) {
    return b.day + ' ' + MONTH_NAMES[b.month - 1] + ' · ' + (b.mode === 'greeting' ? 'Greeting only' : 'Birthday screen all day') +
      (b.countdown ? '' : ' · no countdown');
  }

  /* After design/Hol-Birthday-Settings.dc.html: saved birthdays on the left,
     the Add (or Edit) form on the right. */
  function renderBirthdays() {
    var s = state.settings;
    var d = state.birthdayDraft || (state.birthdayDraft = newBirthdayDraft());
    var icon = OCCASIONS ? OCCASIONS.icons.birthday : '';
    var tones = ['accent-2', 'accent-3', 'accent-4', 'accent'];
    var html = '<div class="screen-scroll birthdays"><div class="bd-head">' +
      '<span class="bd-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + icon + '"></path></svg></span>' +
      '<span class="bd-titles"><span class="label">Home settings</span><h1 class="screen-title">Birthdays</h1></span>' +
      '<button class="btn btn-secondary bd-back" data-focusable="1" data-action="bd-close">‹ Back to Settings</button></div>' +
      '<div class="bd-cols"><div class="bd-saved">' +
      '<span class="label">Saved birthdays</span>';
    var i;
    var b;
    if (s.birthdays.length) {
      html += '<div class="switch-panel bd-list">';
      for (i = 0; i < s.birthdays.length; i += 1) {
        b = s.birthdays[i];
        html += '<div class="bd-row' + (d.index === i ? ' is-editing' : '') + '"><span class="bd-avatar" style="background:var(--' + tones[i % tones.length] + ')" aria-hidden="true">' +
          safeText(b.name.charAt(0).toUpperCase()) + '</span><span class="switch-text"><span class="option-name">' + safeText(b.name) + '</span>' +
          '<span class="option-desc">' + safeText(birthdayDesc(b)) + '</span></span>' +
          '<button class="quiet-button" data-focusable="1" data-action="bd-edit" data-id="' + i + '">Edit</button>' +
          '<button class="quiet-button bd-remove" data-focusable="1" data-action="bd-remove" data-id="' + i + '" aria-label="Remove ' + safeText(b.name) + '">' +
          (state.birthdayRemove === i ? 'Remove?' : '×') + '</button></div>';
      }
      html += '</div>';
    } else {
      html += '<div class="switch-panel bd-list"><div class="bd-row bd-empty">No birthdays yet. Add one on the right.</div></div>';
    }
    html += '<p class="settings-note">On a saved birthday, Home switches to the birthday theme for the whole day, with the name in the greeting. ' +
      'If two birthdays fall on the same day, both names are shown. A birthday takes priority over any holiday theme that day.' +
      (s.occasions === 'off' ? ' Occasions are off in Settings, so only the greeting and countdown show.' : '') + '</p></div>';
    /* The form */
    html += '<div class="bd-form"><span class="label">' + (d.index >= 0 ? 'Edit birthday' : 'Add a birthday') + '</span><div class="bd-card">' +
      '<span class="bd-field-label">Name</span>' +
      '<button class="bd-input" data-focusable="1" data-action="bd-name">' + (d.name ? safeText(d.name) : '<span class="search-placeholder">Type a name</span>') + '</button>' +
      '<div class="bd-date"><span class="bd-date-part bd-month"><span class="bd-field-label">Month</span>' + stepperMarkup('bd-month', MONTH_NAMES[d.month - 1]) + '</span>' +
      '<span class="bd-date-part bd-day"><span class="bd-field-label">Day</span>' + stepperMarkup('bd-day', d.day) + '</span></div>' +
      '<span class="bd-field-label">On the day, show</span><div class="switch-panel">' +
      radioRow('theme', 'The birthday theme all day', d.mode === 'theme') +
      radioRow('greeting', 'Just a greeting on the normal theme', d.mode === 'greeting') + '</div>' +
      '<div class="switch-panel"><button class="switch-row" role="switch" aria-checked="' + d.countdown + '" data-focusable="1" data-action="bd-countdown">' +
      '<span class="switch-text"><span class="option-name">Count down from 3 days before</span></span>' +
      '<span class="switch-state">' + onOff(d.countdown) + '</span>' + switchTrack(d.countdown) + '</button></div>' +
      '<div class="hero-actions"><button class="btn btn-primary" data-focusable="1" data-action="bd-save">' + (d.index >= 0 ? 'Save changes' : 'Save birthday') + '</button>' +
      (d.index >= 0 ? '<button class="btn btn-secondary" data-focusable="1" data-action="bd-cancel">Cancel</button>' : '') + '</div></div>' +
      '<p class="settings-note">Type the name with the on-screen keyboard. Going back to Settings (the button at the top, or Back on the remote) also saves a birthday you’ve started.</p></div></div></div>';
    return html;
  }

  function stepperMarkup(action, value) {
    return '<span class="bd-stepper"><button class="quiet-button bd-step" data-focusable="1" data-action="' + action + '" data-direction="-1" aria-label="Earlier">‹</button>' +
      '<span class="bd-value">' + safeText(value) + '</span>' +
      '<button class="quiet-button bd-step" data-focusable="1" data-action="' + action + '" data-direction="1" aria-label="Later">›</button></span>';
  }

  function radioRow(mode, text, on) {
    return '<button class="switch-row" role="radio" aria-checked="' + on + '" data-focusable="1" data-action="bd-mode" data-id="' + mode + '">' +
      '<span class="bd-radio' + (on ? ' is-on' : '') + '" aria-hidden="true"></span><span class="switch-text"><span class="option-name">' + text + '</span></span></button>';
  }

  /* The name: the search keyboard, plus a hyphen and an apostrophe */
  function renderBirthdayNamePanel() {
    return '<div class="search-panel"><span class="kicker">Birthday name</span>' +
      '<div class="search-display">' + (state.search ? safeText(state.search) : '<span class="search-placeholder">Type a name</span>') + '</div>' +
      keyboardMarkup('-\'') +
      '<div class="city-actions"><div class="hero-actions">' +
      '<button class="btn btn-primary" data-focusable="1" data-action="bd-name-done">Done</button></div>' +
      '<p class="city-note">Up to ' + BIRTHDAY_NAME_MAX + ' letters. Back leaves the name as it was.</p></div></div>';
  }

  /* Saves the form (Save birthday, or Back with a name typed). Returns false if there's no name. */
  function saveBirthdayDraft() {
    var d = state.birthdayDraft;
    var list = state.settings.birthdays;
    if (!d || !d.name) {
      return false;
    }
    var entry = { name: d.name, month: d.month, day: d.day, mode: d.mode, countdown: d.countdown };
    if (d.index >= 0 && d.index < list.length) {
      list[d.index] = entry;
    } else {
      list.push(entry);
    }
    list.sort(function (a, b) { return a.month - b.month || a.day - b.day; });
    state.birthdayDraft = newBirthdayDraft();
    state.birthdayRemove = -1;
    saveSettings();
    applyTheme();
    return entry;
  }

  function birthdayAction(action, id, direction) {
    var d = state.birthdayDraft || (state.birthdayDraft = newBirthdayDraft());
    var list = state.settings.birthdays;
    var index = parseInt(id, 10);
    var entry;
    if (action === 'bd-close') {
      closeBirthdays();
      return;
    }
    if (action !== 'bd-remove') {
      state.birthdayRemove = -1;
    }
    if (action === 'bd-name') {
      state.overlay = 'bdname';
      state.search = d.name.toUpperCase();
      state.currentFocus = null;
    } else if (action === 'bd-name-done') {
      d.name = nameCase(state.search);
      state.overlay = '';
      state.search = '';
      state.currentFocus = 'action:bd-name:null:null';
    } else if (action === 'bd-month') {
      d.month = (d.month + 11 + direction) % 12 + 1;
      d.day = Math.min(d.day, daysInMonth(d.month));
    } else if (action === 'bd-day') {
      d.day = (d.day - 1 + daysInMonth(d.month) + direction) % daysInMonth(d.month) + 1;
    } else if (action === 'bd-mode') {
      d.mode = id === 'greeting' ? 'greeting' : 'theme';
    } else if (action === 'bd-countdown') {
      d.countdown = !d.countdown;
    } else if (action === 'bd-save') {
      entry = saveBirthdayDraft();
      if (!entry) {
        showToast('Type a name first.');
        state.currentFocus = 'action:bd-name:null:null';
      } else {
        showToast('Saved ' + entry.name + '’s birthday, ' + entry.day + ' ' + MONTH_NAMES[entry.month - 1] + '.');
      }
    } else if (action === 'bd-cancel') {
      state.birthdayDraft = newBirthdayDraft();
      state.currentFocus = 'action:bd-name:null:null';
    } else if (action === 'bd-edit' && list[index]) {
      entry = list[index];
      state.birthdayDraft = { name: entry.name, month: entry.month, day: entry.day, mode: entry.mode, countdown: entry.countdown, index: index };
      state.currentFocus = 'action:bd-name:null:null';
    } else if (action === 'bd-remove' && list[index]) {
      /* Two presses: × turns into "Remove?", and OK again removes it */
      if (state.birthdayRemove !== index) {
        state.birthdayRemove = index;
      } else {
        entry = list.splice(index, 1)[0];
        state.birthdayRemove = -1;
        if (d.index === index) {
          state.birthdayDraft = newBirthdayDraft();
        } else if (d.index > index) {
          d.index -= 1;
        }
        saveSettings();
        applyTheme();
        showToast('Removed ' + entry.name + '’s birthday.');
        state.currentFocus = list.length ? 'action:bd-remove:' + Math.min(index, list.length - 1) + ':null' : 'action:bd-name:null:null';
      }
    }
    render();
  }

  /* Back on the Birthdays screen: save a typed-in form, then return to Settings */
  function closeBirthdays() {
    var entry = saveBirthdayDraft();
    state.birthdayDraft = null;
    state.birthdayRemove = -1;
    state.view = 'settings';
    state.currentFocus = 'action:open-birthdays:null:null';
    render();
    if (entry) {
      showToast('Saved ' + entry.name + '’s birthday, ' + entry.day + ' ' + MONTH_NAMES[entry.month - 1] + '.');
    }
  }

  function pinnedText() {
    var name = state.settings.pinnedDevice;
    if (!name) {
      return 'Pinned: none';
    }
    return 'Pinned: ' + name + (pinnedDevice() ? ' (focused when Home opens)' : ' (not connected)');
  }

  /* Settings → Pinned device: None, then each connected device's title. */
  function pinnedChoices() {
    var list = connectedDevices();
    var result = [''];
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (result.indexOf(titleOf(list[i])) < 0) {
        result.push(titleOf(list[i]));
      }
    }
    return result;
  }

  function capitalize(value) {
    value = String(value);
    return value.charAt(0).toUpperCase() + value.substr(1);
  }

  function onOff(value) {
    return value ? 'On' : 'Off';
  }

  function renderSettings() {
    var s = state.settings;
    var html = '<div class="screen-scroll">' + screenHead('Settings', 'Changes apply straight away. Back returns to Home.') +
      homeSettingsMarkup() + '<section class="section">' + sectionHead('More settings') + '</section><div class="settings-list">';
    html += settingRow('Apps row on Home', 'The row that drives the hero and Recommended (always shown in Simple).', 'toggle-showApps', s.showApps, true);
    html += settingRow('Recommended on Home', 'Suggestions that follow the focused app, from your launch history and favorites.', 'toggle-showRecent', s.showRecent, true);
    html += settingRow('Inputs on Home', 'Show available sources along the bottom of Home.', 'toggle-showInputs', s.showInputs, true);
    html += settingRow('Pinned device', 'Simple layout: shown first among Connected devices and focused whenever Home opens, so one OK switches to it. ' +
      'Choose from the devices plugged in now. When it isn’t connected, Home focuses your last-used app.', 'cycle-pinnedDevice',
      s.pinnedDevice ? s.pinnedDevice + (pinnedDevice() ? '' : ' · not connected') : 'None');
    html += settingRow('Simple layout order', 'The bottom row of the Simple layout: connected devices, then your apps, or the other way round. ' +
      (appsFirst() ? 'With apps first, Home opens on your last-used app; the pinned device still leads the Devices group.' :
        'With devices first, Home opens on the pinned device when it’s connected.'), 'cycle-simpleOrder',
      appsFirst() ? 'Apps, then devices' : 'Devices, then apps');
    html += settingRow('Show hidden inputs', 'Include sources hidden by Glasshouse; unused sources also require the setting below.', 'toggle-showHiddenInputs', s.showHiddenInputs, true);
    html += settingRow('Show unused inputs', 'Include unused sources; Glasshouse-hidden sources also require the setting above.', 'toggle-showUnusedInputs', s.showUnusedInputs, true);
    var sun = s.sunTimes;
    html += settingRow('Palette follows sunrise and sunset', s.weatherPlace ?
      (sun ? 'Auto switches to Morning at sunrise (' + minuteText(sun.rise) + ' today) and to Night at sunset (' + minuteText(sun.set) + '); Afternoon starts at ' + hourText(AFTERNOON_STARTS) + '. Off: fixed ' + hourText(MORNING_STARTS) + ' / ' + hourText(AFTERNOON_STARTS) + ' / ' + hourText(NIGHT_STARTS) + '.' :
        'Uses today’s sunrise and sunset from the weather (waiting for it).') :
      'Needs a weather location (below); until then the palette uses fixed times.', 'toggle-followSun', s.followSun, true);
    html += settingRow('Remote battery: when to show', 'With Show on Home → Remote battery on: always, or only when it is low (under 20%). ' + batteryStatusText(), 'cycle-remoteBattery',
      { always: 'Always', low: 'When low' }[s.remoteBattery]);
    html += settingRow('Check remote battery', 'Asks every source now and shows exactly what each one answered (above). Press a remote button first if it has been idle, so it is awake.', 'check-battery', 'Check now');
    html += settingRow('Recommended from your apps', 'Shows the titles apps put on LG’s Home (e.g. Netflix Continue watching); OK opens the app at that title. Artwork loads from each app’s servers. Off: suggests other apps instead. ' +
      'Status: ' + state.contentNote + '.', 'toggle-showContent', s.showContent, true);
    html += settingRow('Recommended artwork', s.cardArt === 'default' ?
      'Default art: every card uses the launcher’s own colours and shapes, so Home always looks consistent. No pictures are loaded.' :
      'Titles’ artwork: each card shows the picture the app provides (loaded from the app’s servers).', 'cycle-cardArt',
      s.cardArt === 'default' ? 'Default art' : 'Titles’ artwork');
    html += settingRow('LG search for films and series', 'Off by default. Adds a Films & series column to Search; only when you choose “Search LG”, what you typed is sent to LG’s search service.' +
      (state.lg.note && s.lgSearch ? ' Last: ' + state.lg.note + '.' : ''), 'toggle-lgSearch', s.lgSearch, true);
    html += settingRow('Landing view', 'Choose the view shown on initial startup.', 'cycle-landing', capitalize(s.defaultLanding));
    var featured = s.featured ? byId(apps, s.featured) : null;
    html += settingRow('Start on app', 'The app the Home hero shows first.', 'cycle-featured', featured ? titleOf(featured) : 'Last opened');
    var place = s.weatherPlace;
    html += settingRow('Weather location', place ? 'Latitude ' + place.lat + ', longitude ' + place.lon + '. Weather from Open-Meteo over the internet.' :
      'Type a city or coordinates. With no location, weather stays hidden.', 'edit-city',
      place ? place.name + (place.country ? ', ' + place.country : '') : 'Not set');
    html += settingRow('Temperature', 'Units for the weather.', 'cycle-tempUnit', s.tempUnit === 'f' ? '°F' : '°C');
    html += settingRow('Interface density', 'Adjust tile sizes and spacing.', 'cycle-density', capitalize(s.density));
    html += settingRow('Preview a date', 'For checking the holiday and birthday themes: Home shows that day’s theme, greeting and chip, and the clock shows the date. ' +
      'OK moves to the next holiday or saved birthday. Not saved: it goes back to today when the launcher restarts, or choose Off.', 'cycle-preview', previewLabel());
    html += settingRow('LG Home', 'Open the native webOS Home interface.', 'lg-home', 'Open');
    html += settingRow('Reset settings', 'Restore defaults and clear launcher preferences.', 'reset-settings', 'Reset');
    html += '</div>' + holidaySwitchesMarkup();
    html += '<section class="section">' + sectionHead('Favorites', 'reorder or remove') + '</section>';
    var visibleFavorites = [];
    var favoriteIndex;
    for (favoriteIndex = 0; favoriteIndex < s.favorites.length; favoriteIndex += 1) {
      var favoriteApp = byId(apps, s.favorites[favoriteIndex]);
      if (favoriteApp && !favoriteApp.hidden) {
        visibleFavorites.push(String(favoriteApp.id));
      }
    }
    html += manageList(visibleFavorites, apps, 'favorite');
    if (s.homeHidden.length) {
      html += '<section class="section">' + sectionHead('Hidden from Home', 'still in All apps') + '</section><ul class="manage-list">';
      var h;
      for (h = 0; h < s.homeHidden.length; h += 1) {
        var hiddenApp = byId(apps, s.homeHidden[h]);
        html += '<li><span class="manage-name">' + safeText(hiddenApp ? titleOf(hiddenApp) : s.homeHidden[h]) + '</span>' +
          '<button class="quiet-button" data-focusable="1" data-action="unhide-home" data-id="' + safeText(s.homeHidden[h]) + '">Show on Home</button></li>';
      }
      html += '</ul>';
    }
    html += '<section class="section">' + sectionHead('Applications', 'custom order') + '</section>';
    html += '<button class="quiet-button" data-focusable="1" data-action="reset-appOrder">Use Glasshouse order</button>';
    html += manageList(visibleOrderedApps().map(function (app) { return String(app.id); }), apps, 'appOrder');
    html += '<section class="section">' + sectionHead('Input visibility') + '</section>';
    html += renderInputManagement();
    return html + '</div>';
  }

  function manageList(ids, source, type) {
    var html = '<ul class="manage-list">';
    var count = 0;
    var i;
    var item;
    for (i = 0; i < ids.length; i += 1) {
      item = byId(source, ids[i]);
      if (!item) {
        continue;
      }
      count += 1;
      html += '<li><span class="manage-name">' + safeText(titleOf(item)) + '</span>';
      if (i > 0) {
        html += '<button class="quiet-button" data-focusable="1" data-action="move-' + type + '" data-id="' + safeText(item.id) + '" data-index="' + i + '" data-direction="-1" aria-label="Move up">↑</button>';
      }
      if (i < ids.length - 1) {
        html += '<button class="quiet-button" data-focusable="1" data-action="move-' + type + '" data-id="' + safeText(item.id) + '" data-index="' + i + '" data-direction="1" aria-label="Move down">↓</button>';
      }
      if (type === 'favorite') {
        html += '<button class="quiet-button" data-focusable="1" data-action="remove-' + type + '" data-id="' + safeText(item.id) + '">Remove</button>';
      }
      html += '</li>';
    }
    if (!count) {
      html += '<li class="empty-state">No items yet.</li>';
    }
    html += '</ul>';
    return html;
  }

  function renderInputManagement() {
    var html = '<ul class="manage-list">';
    var i;
    if (!inputs.length) {
      return '<div class="empty-state">No inputs to manage.</div>';
    }
    for (i = 0; i < inputs.length; i += 1) {
      html += '<li><span class="manage-name">' + safeText(titleOf(inputs[i])) +
        '<span class="manage-note">' + (inputs[i].hidden ? ' · Glasshouse hidden' : '') + (inputs[i].unused ? ' · unused' : '') + '</span></span>' +
        '<button class="quiet-button" data-focusable="1" data-action="toggle-input" data-id="' + safeText(inputs[i].id) + '">' +
        (state.settings.hiddenInputs[String(inputs[i].id)] ? 'Show' : 'Hide') + '</button></li>';
    }
    html += '</ul>';
    return html;
  }

  function searchMatches() {
    var query = state.search.toLowerCase();
    var result = [];
    var lists = [['app', visibleApps()], ['input', visibleInputs()], ['channel', channels]];
    var i;
    var j;
    var title;
    for (i = 0; i < lists.length; i += 1) {
      for (j = 0; j < lists[i][1].length; j += 1) {
        title = String(lists[i][1][j].title || lists[i][1][j].name || '');
        if (!query || title.toLowerCase().indexOf(query) >= 0) {
          result.push({ item: lists[i][1][j], kind: lists[i][0] });
        }
      }
    }
    return result;
  }

  function keyboardMarkup(extra) {
    var rows = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM' + (extra || '')];
    var html = '';
    var i;
    var j;
    for (i = 0; i < rows.length; i += 1) {
      html += '<div class="keyboard-row">';
      for (j = 0; j < rows[i].length; j += 1) {
        html += '<button class="key" data-focusable="1" data-key="' + rows[i].charAt(j) + '">' + rows[i].charAt(j) + '</button>';
      }
      if (i === 3) {
        html += '<button class="key wide" data-focusable="1" data-key="space">Space</button><button class="key wide" data-focusable="1" data-key="backspace" aria-label="Delete">⌫</button>';
      }
      html += '</div>';
    }
    return html;
  }

  /* Weather location: the search keyboard plus a comma, point and minus, so
     "Springfield, Illinois", "Paris, FR" or "51.5, -0.12" all work. */
  function renderCityPanel() {
    var html = '<div class="search-panel"><span class="kicker">Weather city</span>' +
      '<div class="search-display">' + (state.search ? safeText(state.search) : '<span class="search-placeholder">Type a city, or latitude, longitude</span>') + '</div>' +
      keyboardMarkup(',.-');
    html += '<div class="city-actions"><div class="hero-actions">' +
      '<button class="btn btn-primary" data-focusable="1" data-action="save-city">Save city</button>' +
      (state.settings.weatherPlace ? '<button class="btn btn-secondary" data-focusable="1" data-action="clear-city">Turn weather off</button>' : '') +
      '</div><p class="city-note">Add a country or region after a comma if there are several places with that name (LONDON, CA), ' +
      'or type coordinates instead (51.5, -0.12). Weather comes from Open-Meteo (open-meteo.com): the city name and its coordinates are sent there.</p></div></div>';
    return html;
  }

  function renderSearch() {
    var html = '<div class="search-panel"><span class="kicker">Search apps, inputs, channels, films and series</span>' +
      '<div class="search-display">' + (state.search ? safeText(state.search) : '<span class="search-placeholder">Type to search</span>') + '</div>' +
      '<div class="search-body"><div class="search-keys">' + keyboardMarkup() + '</div>' + lgPanelMarkup() + '</div>';
    var i;
    var matches = searchMatches();
    html += '<div class="search-results">' + sectionHead('Results', matches.length + (matches.length === 1 ? ' match' : ' matches')) +
      '<div class="row">';
    for (i = 0; i < matches.length; i += 1) {
      html += tileFor(matches[i].item, matches[i].kind);
    }
    if (!matches.length) {
      html += '<div class="empty-state">No matches found.</div>';
    }
    html += '</div></div></div>';
    return html;
  }

  function render() {
    if (!state.settings) {
      return;
    }
    if (state.heroTimer) {
      window.clearTimeout(state.heroTimer);
      state.heroTimer = null;
    }
    setHeader();
    if (state.view === 'apps') {
      content.innerHTML = renderApps();
    } else if (state.view === 'inputs') {
      content.innerHTML = renderInputs();
    } else if (state.view === 'channels') {
      content.innerHTML = renderChannels();
    } else if (state.view === 'settings') {
      content.innerHTML = renderSettings();
    } else if (state.view === 'birthdays') {
      content.innerHTML = renderBirthdays();
    } else {
      content.innerHTML = renderHome();
      /* Simple layout: whenever Home opens (once the fresh catalogue is in),
         and until the user moves, focus rests on the pinned device, or the
         last-used app when it isn't connected. */
      var simpleKey = !state.overlay && state.settings.layout === 'simple' ? simpleHomeFocusKey() : null;
      if (simpleKey && state.homeFocusPending && state.catalogueReady) {
        state.homeFocusPending = false;
        state.currentFocus = simpleKey;
        state.focusAuto = true;
      } else if (simpleKey && (!state.currentFocus || state.focusAuto)) {
        state.currentFocus = simpleKey;
      /* Full layout: until the user moves, Home focus rests on the hero app's tile. */
      } else if (!state.overlay && state.heroId && state.settings.showApps &&
          (!state.currentFocus || state.focusAuto)) {
        state.currentFocus = 'Apps:app:' + state.heroId;
      }
    }
    if (state.overlay === 'search') {
      content.innerHTML += renderSearch();
    } else if (state.overlay === 'city') {
      content.innerHTML += renderCityPanel();
    } else if (state.overlay === 'bdname') {
      content.innerHTML += renderBirthdayNamePanel();
    } else if (state.overlay === 'appmenu') {
      content.innerHTML += renderAppMenu();
    }
    content.className = state.overlay === 'appmenu' ? 'shift has-menu' : (state.overlay ? 'shift has-overlay' : 'shift');
    if (state.view === 'home' && !state.overlay) {
      updateClock();
      updateSimpleWeather();
    }
    renderBattery();
    if (state.view === 'home' && state.settings.showInputs && (!state.overlay || state.overlay === 'appmenu')) {
      footer.innerHTML = '';
    } else {
      footer.innerHTML = '<span>↑ ↓ ← → Navigate · OK Select · Back ' + (state.overlay ? 'Close' : (state.view === 'birthdays' ? 'Save and close' : 'Home')) + '</span>';
    }
    applyPreferences();
    syncArcDelays();
    restoreFocus();
  }

  function applyPreferences() {
    applyTheme();
  }

  /* ------------------------------------------------------------ Focus */

  function visibleFocusable() {
    var scope = state.overlay ? content.querySelector(state.overlay === 'appmenu' ? '.app-menu' : '.search-panel') : content;
    var list = (scope || content).getElementsByTagName('*');
    var result = [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (list[i].getAttribute('data-focusable') === '1' &&
          list[i].offsetWidth > 0 && list[i].offsetHeight > 0) {
        result.push(list[i]);
      }
    }
    var nav = state.overlay ? [] : header.getElementsByTagName('button');
    for (i = 0; i < nav.length; i += 1) {
      if (nav[i].offsetWidth > 0 && nav[i].offsetHeight > 0) {
        result.push(nav[i]);
      }
    }
    return result;
  }

  function restoreFocus() {
    var nodes = visibleFocusable();
    var i;
    if (!nodes.length) {
      state.currentFocus = null;
      return;
    }
    for (i = 0; i < nodes.length; i += 1) {
      if (state.currentFocus && focusKey(nodes[i]) === state.currentFocus) {
        focusNode(nodes[i], state.focusAuto);
        return;
      }
    }
    /* The focused item went away (e.g. a device was unplugged or renamed
       itself and got a new id): Simple Home falls back to its usual target. */
    var fallback = isSimple() && !state.overlay ? simpleHomeFocusKey() : null;
    for (i = 0; fallback && i < nodes.length; i += 1) {
      if (focusKey(nodes[i]) === fallback) {
        focusNode(nodes[i], true);
        return;
      }
    }
    if (state.overlay) {
      for (i = 0; i < nodes.length; i += 1) {
        if (nodes[i].getAttribute('data-key')) {
          focusNode(nodes[i], true);
          return;
        }
      }
    }
    focusNode(nodes[0], true);
  }

  function scrollNodeIntoView(node) {
    if (!node.scrollIntoView) {
      return;
    }
    if (supportsScrollOptions) {
      node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      node.scrollIntoView(false);
    }
  }

  /* auto = focus placed by the launcher rather than by the user */
  /* fromPointer: focus moved by the Magic Remote's pointer — don't scroll, or
     the row would slide out from under the cursor. */
  function focusNode(node, auto, fromPointer) {
    if (!node) {
      return;
    }
    var old = content.querySelector ? content.querySelector('.is-focused') : null;
    if (old) {
      old.className = old.className.replace(/\s*\bis-focused\b/g, '');
    }
    var navOld = header.querySelector ? header.querySelector('.is-focused') : null;
    if (navOld) {
      navOld.className = navOld.className.replace(/\s*\bis-focused\b/g, '');
    }
    if ((' ' + node.className + ' ').indexOf(' is-focused ') < 0) {
      node.className += ' is-focused';
    }
    if (state.view === 'home' && node.getAttribute('data-kind') === 'app' && inAppsRow(node)) {
      state.lastAppId = node.getAttribute('data-id');
    }
    node.setAttribute('data-focus-key', focusKey(node));
    state.currentFocus = node.getAttribute('data-focus-key');
    state.focusAuto = !!auto;
    try {
      node.focus({ preventScroll: true });
    } catch (ignore) {
    }
    if (fromPointer) {
      followFocus(node);
      return;
    }
    scrollNodeIntoView(node);
    if (inAppsRow(node) || /\bdevice\b/.test(node.className)) {
      /* The focused tile grows; scroll again once it has reached full size. */
      window.setTimeout(function () {
        if (node.parentNode && state.currentFocus === node.getAttribute('data-focus-key')) {
          scrollNodeIntoView(node);
        }
      }, 220);
    }
    followFocus(node);
  }

  function sectionOf(node) {
    var parent = node.parentNode;
    while (parent && parent !== content && parent !== header && parent.getAttribute &&
        !parent.getAttribute('data-section')) {
      parent = parent.parentNode;
    }
    return parent && parent !== content && parent !== header && parent.getAttribute ?
      parent.getAttribute('data-section') : '';
  }

  function focusKey(node) {
    var section;
    if (node.getAttribute('data-kind')) {
      return (state.overlay || sectionOf(node) || state.view) + ':' +
        node.getAttribute('data-kind') + ':' + node.getAttribute('data-id');
    }
    if (node.getAttribute('data-view')) {
      /* Home also has "More" and "Live TV" shortcuts that share a view with the nav. */
      section = sectionOf(node);
      return 'view:' + node.getAttribute('data-view') + (section ? ':' + section : '');
    }
    if (node.getAttribute('data-action')) {
      return 'action:' + node.getAttribute('data-action') + ':' + node.getAttribute('data-id') +
        ':' + node.getAttribute('data-direction');
    }
    if (node.getAttribute('data-key')) {
      return 'key:' + node.getAttribute('data-key');
    }
    return node.innerHTML;
  }

  function currentNode() {
    var list = visibleFocusable();
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (list[i].getAttribute('data-focus-key') === state.currentFocus) {
        return list[i];
      }
    }
    return document.activeElement;
  }

  function inAppsRow(node) {
    return !!(node && node.parentNode && /\brow-apps\b/.test(node.parentNode.className || ''));
  }

  /* Coming back into the Home Apps row (Up/Down) returns to the app you left. */
  function lastAppTile(nodes) {
    var i;
    for (i = 0; i < nodes.length; i += 1) {
      if (inAppsRow(nodes[i]) && nodes[i].getAttribute('data-id') === state.lastAppId) {
        return nodes[i];
      }
    }
    return null;
  }

  /* Simple layout's bottom row: device tiles, then the Apps row's tiles. */
  function simpleRowNodes() {
    var list = content.querySelectorAll('.devices [data-focusable="1"], .row-apps [data-focusable="1"]');
    var result = [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (list[i].offsetWidth > 0 && list[i].offsetHeight > 0) {
        result.push(list[i]);
      }
    }
    return result;
  }

  /* Two boxes share a row when they overlap vertically by more than 1px. */
  function sameRow(a, b) {
    return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  }

  function moveFocus(direction) {
    /* Simple layout: only the Apps row is there, so Up/Down stay put. */
    if (isSimple() && (direction === 'up' || direction === 'down')) {
      return;
    }
    var current = currentNode();
    /* Simple layout: devices and apps are one row, in order, whatever the
       apps row's scroll position (scrolled-off tiles would confuse geometry). */
    if (isSimple() && !state.overlay && current) {
      var line = simpleRowNodes();
      var at = line.indexOf(current);
      if (at >= 0) {
        if (line[at + (direction === 'left' ? -1 : 1)]) {
          focusNode(line[at + (direction === 'left' ? -1 : 1)]);
        }
        return;
      }
    }
    var nodes = visibleFocusable();
    if (!current || !current.getBoundingClientRect) {
      focusNode(nodes[0]);
      return;
    }
    var box = current.getBoundingClientRect();
    var cx = box.left + box.width / 2;
    var cy = box.top + box.height / 2;
    var best = null;
    var bestScore = Infinity;
    var i;
    var candidate;
    var rect;
    var dx;
    var dy;
    var primary;
    var secondary;
    var score;
    var vertical = direction === 'up' || direction === 'down';
    var gaps = [];
    var nearestGap = Infinity;
    /* 40 design px, in screen px */
    var rowTolerance = 4 * (parseFloat(window.getComputedStyle(docRoot).fontSize) || 10);
    /* Up/Down: only consider the nearest row, so a well-aligned target two rows
       away (e.g. the nav above the hero) can't beat the row in between.
       Anything that overlaps the current item vertically is on the same row
       and never an Up/Down target: the focused app tile is taller than its
       neighbours (and still growing just after a move), so their centres can
       differ by a fraction of a pixel, which used to send Up/Down sideways. */
    for (i = 0; i < nodes.length; i += 1) {
      gaps[i] = Infinity;
      if (!vertical || nodes[i] === current) {
        continue;
      }
      rect = nodes[i].getBoundingClientRect();
      if (sameRow(rect, box)) {
        continue;
      }
      dy = rect.top + rect.height / 2 - cy;
      if ((direction === 'up' ? -dy : dy) > 0) {
        gaps[i] = Math.max(0, direction === 'up' ? box.top - rect.bottom : rect.top - box.bottom);
        nearestGap = Math.min(nearestGap, gaps[i]);
      }
    }
    for (i = 0; i < nodes.length; i += 1) {
      candidate = nodes[i];
      if (candidate === current || (vertical && (gaps[i] === Infinity || gaps[i] > nearestGap + rowTolerance))) {
        continue;
      }
      rect = candidate.getBoundingClientRect();
      /* Left/Right stay on the current row instead of dropping to another one. */
      if (!vertical && (rect.bottom <= box.top || rect.top >= box.bottom)) {
        continue;
      }
      dx = rect.left + rect.width / 2 - cx;
      dy = rect.top + rect.height / 2 - cy;
      primary = direction === 'left' ? -dx : (direction === 'right' ? dx : (direction === 'up' ? -dy : dy));
      secondary = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (primary <= 0) {
        continue;
      }
      score = primary + secondary * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (best && vertical && state.view === 'home' && inAppsRow(best) && !inAppsRow(current)) {
      best = lastAppTile(nodes) || best;
    }
    if (best) {
      focusNode(best);
    }
  }

  function setView(view) {
    state.overlay = '';
    state.view = view;
    state.currentFocus = null;
    state.homeFocusPending = view === 'home';
    render();
  }

  /* ----------------------------------------------------------- Actions */

  /* ---------------------------------------- Hold OK on a Home app tile */

  /* A short OK opens the app (on release); holding it about half a second
     opens a small menu: Move, Add to / Remove from favorites, Hide from Home. */
  var HOLD_MS = 550;

  function isHomeAppTile(node) {
    return !!(node && state.view === 'home' && !state.overlay && inAppsRow(node) && node.getAttribute('data-kind') === 'app');
  }

  function openAppMenu(id, onRelease) {
    state.okDown = null;
    /* Opened while OK is still held: ignore OK until it's released, so the
       held press can't pick a menu item. Opened on release: nothing to ignore. */
    state.swallowOk = !onRelease;
    state.overlay = 'appmenu';
    state.menuAppId = String(id);
    state.currentFocus = null;
    render();
  }

  function renderAppMenu() {
    var app = byId(apps, state.menuAppId);
    if (!app) {
      return '';
    }
    var fav = appIsFavorite(app.id);
    var id = safeText(app.id);
    return '<div class="menu-backdrop"></div><div class="app-menu" role="dialog" aria-label="' + safeText(titleOf(app)) + '">' +
      '<span class="kicker">App</span><span class="app-menu-title">' + safeText(titleOf(app)) + '</span>' +
      '<button class="menu-item" data-focusable="1" data-action="menu-move" data-id="' + id + '">Move</button>' +
      '<button class="menu-item" data-focusable="1" data-action="menu-fav" data-id="' + id + '">' + (fav ? 'Remove from favorites' : 'Add to favorites') + '</button>' +
      '<button class="menu-item" data-focusable="1" data-action="menu-hide" data-id="' + id + '">Hide from Home</button>' +
      '<button class="menu-item" data-focusable="1" data-action="menu-cancel" data-id="' + id + '">Cancel</button></div>';
  }

  function closeAppMenu(focusId) {
    state.overlay = '';
    state.currentFocus = focusId ? 'Apps:app:' + focusId : null;
    state.focusAuto = false;
    render();
  }

  /* Move mode: ← → slide the tile within its group (favorites, or the rest),
     OK or Back finishes. */
  function startMove(id) {
    state.moveId = String(id);
    closeAppMenu(id);
    showToast('Move ' + titleOf(byId(apps, id)) + ' with ← →, then press OK.');
  }

  function finishMove() {
    var id = state.moveId;
    state.moveId = '';
    saveSettings();
    state.currentFocus = 'Apps:app:' + id;
    render();
  }

  function moveOnHome(id, direction) {
    var row = homeApps().slice(0, HOME_APP_LIMIT);
    var index = -1;
    var i;
    for (i = 0; i < row.length; i += 1) {
      if (String(row[i].id) === id) {
        index = i;
      }
    }
    var neighbour = row[index + direction];
    if (index < 0 || !neighbour) {
      return;
    }
    var fav = appIsFavorite(id);
    if (fav !== appIsFavorite(neighbour.id)) {
      showToast(fav ? 'Favorites stay first. Remove it from favorites to move it further.' :
        'Favorites come first. Add it to favorites to move it there.');
      return;
    }
    var list;
    if (fav) {
      list = state.settings.favorites;
    } else {
      list = orderedApps().map(function (app) { return String(app.id); });
      state.settings.appOrder = list;
    }
    var a = list.indexOf(id);
    var b = list.indexOf(String(neighbour.id));
    if (a < 0 || b < 0) {
      return;
    }
    list[a] = String(neighbour.id);
    list[b] = id;
    state.currentFocus = 'Apps:app:' + id;
    render();
  }

  function hideFromHome(id) {
    if (state.settings.homeHidden.indexOf(String(id)) < 0) {
      state.settings.homeHidden.push(String(id));
    }
    saveSettings();
    closeAppMenu('');
    showToast(titleOf(byId(apps, id)) + ' is hidden from Home. It’s still in All apps; Settings can show it again.');
  }

  function launch(kind, id) {
    if (isDemo) {
      var item = byId(kind === 'input' ? inputs : (kind === 'channel' ? channels : apps), id);
      if (kind === 'app') {
        recordRecent(id);
        render();
      } else if (kind === 'input') {
        recordInput(id);
      }
      showToast('Demo preview: ' + (item ? titleOf(item) : kind) + ' is not launched.');
      return;
    }
    if (!glasshouse || typeof glasshouse.open !== 'function') {
      showToast('Glasshouse is unavailable. This item cannot be opened.');
      return;
    }
    try {
      glasshouse.open(kind, id, function (err) {
        if (err) {
          showToast('Could not open this ' + kind + '.');
        } else if (kind === 'app') {
          recordRecent(id);
        } else if (kind === 'input') {
          recordInput(id);
        }
      });
    } catch (error) {
      showToast('Could not open this ' + kind + '.');
    }
  }

  /* When each input was last opened, for Recent inputs on Home. */
  function recordInput(id) {
    state.settings.inputUsed[String(id)] = new Date().getTime();
    saveSettings();
    if (state.view === 'home' && !state.overlay) {
      render();
    }
  }

  /* "just now", "5 min ago", "2 h ago", "yesterday", "3 days ago" */
  function agoText(at) {
    var minutes = Math.floor((new Date().getTime() - at) / 60000);
    if (minutes < 2) {
      return 'just now';
    }
    if (minutes < 60) {
      return minutes + ' min ago';
    }
    var hours = Math.floor(minutes / 60);
    if (hours < 24) {
      return hours + ' h ago';
    }
    var days = Math.floor(hours / 24);
    return days === 1 ? 'yesterday' : days + ' days ago';
  }

  /* The Home strip: inputs you've used, most recent first, then the rest. */
  function recentInputs() {
    var list = visibleInputs().slice(0);
    var used = state.settings.inputUsed;
    var order = {};
    var i;
    for (i = 0; i < list.length; i += 1) {
      order[String(list[i].id)] = i;
    }
    list.sort(function (a, b) {
      var ua = used[String(a.id)] || 0;
      var ub = used[String(b.id)] || 0;
      return ub - ua || order[String(a.id)] - order[String(b.id)];
    });
    return list;
  }

  function refreshAgoTexts() {
    var list = document.querySelectorAll ? document.querySelectorAll('[data-used-at]') : [];
    var i;
    for (i = 0; i < list.length; i += 1) {
      list[i].innerHTML = ' · ' + agoText(parseInt(list[i].getAttribute('data-used-at'), 10));
    }
  }

  /* Recent history, plus "what was opened after what" for Recommended. */
  function recordRecent(id) {
    id = String(id);
    var previous = state.settings.recent.length ? String(state.settings.recent[0]) : '';
    var followers = state.settings.followers;
    var keys = [];
    var key;
    if (previous && previous !== id) {
      followers[previous] = [id].concat((followers[previous] || []).filter(function (oldId) {
        return String(oldId) !== id;
      })).slice(0, 4);
      for (key in followers) {
        if (Object.prototype.hasOwnProperty.call(followers, key)) {
          keys.push(key);
        }
      }
      while (keys.length > 60) {
        delete followers[keys.shift()];
      }
    }
    state.settings.recent = [id].concat(state.settings.recent.filter(function (oldId) {
      return String(oldId) !== id;
    })).slice(0, 8);
    saveSettings();
  }

  function toggleFavorite(id) {
    id = String(id);
    var index = state.settings.favorites.indexOf(id);
    if (index >= 0) {
      state.settings.favorites.splice(index, 1);
      showToast('Removed from Favorites.');
    } else {
      state.settings.favorites.push(id);
      showToast('Added to Favorites.');
    }
    saveSettings();
    render();
  }

  function toggleInput(id) {
    id = String(id);
    if (state.settings.hiddenInputs[id]) {
      delete state.settings.hiddenInputs[id];
    } else {
      state.settings.hiddenInputs[id] = true;
    }
    saveSettings();
    render();
  }

  function moveList(type, id, direction) {
    var list = type === 'favorite' ? state.settings.favorites : state.settings.appOrder;
    var visible = [];
    var i;
    if (type === 'favorite') {
      for (i = 0; i < list.length; i += 1) {
        var app = byId(apps, list[i]);
        if (app && !app.hidden) {
          visible.push(String(app.id));
        }
      }
    } else {
      visible = visibleOrderedApps().map(function (item) { return String(item.id); });
    }
    var index = visible.indexOf(String(id));
    var nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= visible.length) {
      return;
    }
    if (type === 'appOrder') {
      list = orderedApps().map(function (app) { return String(app.id); });
      state.settings.appOrder = list;
    }
    var from = list.indexOf(visible[index]);
    var next = list.indexOf(visible[nextIndex]);
    if (from >= 0 && next >= 0 && next < list.length) {
      var value = list[from];
      list[from] = list[next];
      list[next] = value;
      saveSettings();
      render();
    }
  }

  function resetSettings() {
    state.settings = copyDefaults();
    saveSettings();
    showToast('Launcher settings restored.');
    render();
  }

  function cycle(list, value) {
    var index = list.indexOf(value);
    return list[(index + 1) % list.length];
  }

  function handleAction(node) {
    var action = node.getAttribute('data-action');
    var id = node.getAttribute('data-id');
    var prop;
    if (action.indexOf('bd-') === 0) {
      birthdayAction(action, id, parseInt(node.getAttribute('data-direction'), 10) || 0);
      return;
    } else if (action === 'open-birthdays') {
      state.birthdayDraft = newBirthdayDraft();
      state.birthdayRemove = -1;
      state.overlay = '';
      state.view = 'birthdays';
      state.currentFocus = 'action:bd-name:null:null';   /* start on the form, not the Back button */
      render();
      return;
    } else if (action === 'cycle-occasions') {
      state.settings.occasions = state.settings.occasions === 'off' ? 'auto' : 'off';
      applyTheme();
    } else if (action === 'occ-toggle') {
      var offAt = state.settings.occasionsOff.indexOf(id);
      if (offAt >= 0) {
        state.settings.occasionsOff.splice(offAt, 1);
      } else {
        state.settings.occasionsOff.push(id);
      }
      applyTheme();
    } else if (action === 'cycle-preview') {
      var previews = previewChoices();
      var keys = [''];
      var p;
      for (p = 0; p < previews.length; p += 1) {
        keys.push(previews[p].key);
      }
      state.previewDate = cycle(keys, state.previewDate);
      updateClock();
      render();
      return;
    } else if (action === 'toggle-input') {
      toggleInput(id);
      return;
    } else if (action === 'toggle-favorite') {
      toggleFavorite(id);
      return;
    } else if (action.indexOf('toggle-') === 0) {
      prop = action.substr(7);
      state.settings[prop] = !state.settings[prop];
      if (prop === 'showWeather' && state.settings.showWeather) {
        refreshWeatherIfDue(true);
      } else if (prop === 'showBattery' && state.settings.showBattery) {
        refreshBatteryIfDue(true);
      } else if (prop === 'showContent' && state.settings.showContent) {
        refreshContentIfDue(true);
      }
    } else if (action === 'open-search') {
      openSearch();
      return;
    } else if (action === 'cycle-landing') {
      state.settings.defaultLanding = cycle(['home', 'apps', 'inputs'], state.settings.defaultLanding);
    } else if (action === 'cycle-featured') {
      var featuredApps = visibleApps();
      var currentFeatured = -1;
      var i;
      for (i = 0; i < featuredApps.length; i += 1) {
        if (String(featuredApps[i].id) === String(state.settings.featured)) {
          currentFeatured = i;
          break;
        }
      }
      state.settings.featured = currentFeatured + 1 >= featuredApps.length ? '' :
        String(featuredApps[currentFeatured + 1].id);
      state.heroId = '';
    } else if (action === 'cycle-density') {
      state.settings.density = cycle(['comfortable', 'compact'], state.settings.density);
    } else if (action === 'menu-move') {
      startMove(id);
      return;
    } else if (action === 'menu-fav') {
      state.overlay = '';
      toggleFavorite(id);
      state.currentFocus = 'Apps:app:' + id;
      render();
      return;
    } else if (action === 'menu-hide') {
      hideFromHome(id);
      return;
    } else if (action === 'menu-cancel') {
      closeAppMenu(id);
      return;
    } else if (action === 'unhide-home') {
      state.settings.homeHidden = state.settings.homeHidden.filter(function (x) { return x !== String(id); });
    } else if (action === 'cycle-pinnedDevice') {
      var choices = pinnedChoices();
      var at = choices.indexOf(state.settings.pinnedDevice);
      /* A pinned device that's unplugged isn't in the list: move on to the first one that is. */
      state.settings.pinnedDevice = choices[at < 0 ? Math.min(1, choices.length - 1) : (at + 1) % choices.length];
    } else if (action === 'cycle-simpleOrder') {
      state.settings.simpleOrder = appsFirst() ? 'devices' : 'apps';
    } else if (action === 'cycle-holiday') {
      state.settings.holiday = cycle(HOLIDAY_MODES, state.settings.holiday);
      applyTheme();
    } else if (action === 'cycle-remoteBattery') {
      state.settings.remoteBattery = cycle(['always', 'low'], state.settings.remoteBattery);
    } else if (action === 'check-battery') {
      state.currentFocus = 'action:check-battery:null:null';
      refreshBatteryIfDue(true);
      showToast('Checking the remote battery…');
      return;
    } else if (action === 'cycle-cardArt') {
      state.settings.cardArt = state.settings.cardArt === 'default' ? 'media' : 'default';
    } else if (action === 'lg-search') {
      runLgSearch();
      return;
    } else if (action === 'lg-enable') {
      state.settings.lgSearch = true;
      saveSettings();
      state.currentFocus = 'action:lg-search:null:null';
      if (state.search.replace(/^\s+|\s+$/g, '')) {
        runLgSearch();
      } else {
        render();
      }
      return;
    } else if (action === 'edit-city') {
      openCityEditor();
      return;
    } else if (action === 'save-city') {
      saveCity();
      return;
    } else if (action === 'clear-city') {
      clearCity();
      return;
    } else if (action === 'cycle-tempUnit') {
      state.settings.tempUnit = state.settings.tempUnit === 'f' ? 'c' : 'f';
      forgetWeather();
      saveSettings();
      render();
      refreshWeatherIfDue(true);
      return;
    } else if (action === 'set-layout') {
      state.settings.layout = id === 'simple' ? 'simple' : 'full';
    } else if (action === 'set-theme') {
      state.settings.theme = THEMES.indexOf(id) >= 0 ? id : 'auto';
    } else if (action === 'reset-settings') {
      resetSettings();
      return;
    } else if (action === 'reset-appOrder') {
      state.settings.appOrder = [];
    } else if (action === 'lg-home') {
      openLgHome();
      return;
    } else if (action === 'remove-favorite') {
      var favoriteIndex = state.settings.favorites.indexOf(String(id));
      if (favoriteIndex >= 0) {
        state.settings.favorites.splice(favoriteIndex, 1);
      }
    } else if (action === 'move-favorite' || action === 'move-appOrder') {
      moveList(action.substr(5), id, parseInt(node.getAttribute('data-direction'), 10));
      return;
    }
    saveSettings();
    render();
  }

  function openLgHome() {
    if (glasshouse && typeof glasshouse.lgHome === 'function') {
      try {
        glasshouse.lgHome(function (err) {
          if (err) {
            showToast('Could not open LG Home.');
          }
        });
      } catch (error) {
        showToast('Could not open LG Home.');
      }
    } else {
      showToast('LG Home is available only through Glasshouse.');
    }
  }

  function handleClick(event) {
    var node = event.target;
    while (node && node !== content && node !== header && !node.getAttribute('data-action') &&
        !node.getAttribute('data-view') && !node.getAttribute('data-kind') &&
        !node.getAttribute('data-key')) {
      node = node.parentNode;
    }
    if (!node || node === content || node === header) {
      return;
    }
    if (node.getAttribute('data-focusable') === '1') {
      focusNode(node);
    }
    if (node.getAttribute('data-view')) {
      setView(node.getAttribute('data-view'));
    } else if (node.getAttribute('data-action')) {
      handleAction(node);
    } else if (node.getAttribute('data-key')) {
      var key = node.getAttribute('data-key');
      if (key === 'backspace') {
        state.search = state.search.substr(0, Math.max(0, state.search.length - 1));
      } else if (key === 'space') {
        state.search += ' ';
      } else {
        state.search += key;
      }
      render();
    } else if (node.getAttribute('data-kind') === 'content') {
      openContent(node.getAttribute('data-id'));
    } else if (node.getAttribute('data-kind')) {
      launch(node.getAttribute('data-kind'), node.getAttribute('data-id'));
    }
  }

  function openSearch() {
    state.overlay = 'search';
    state.search = '';
    state.lg = { query: '', busy: false, results: [], note: '' };
    state.currentFocus = null;
    render();
  }

  function closeOverlayOrBack() {
    if (state.moveId) {
      finishMove();
      return;
    }
    if (state.overlay) {
      state.currentFocus = state.overlay === 'city' ? 'action:edit-city:null:null' :
        (state.overlay === 'bdname' ? 'action:bd-name:null:null' :
        (state.overlay === 'appmenu' ? 'Apps:app:' + state.menuAppId : null));
      state.overlay = '';
      state.search = '';
      render();
      return;
    }
    if (state.view === 'birthdays') {
      closeBirthdays();
      return;
    }
    if (state.view !== 'home') {
      setView('home');
      return;
    }
    if (glasshouse && typeof glasshouse.lgHome === 'function') {
      openLgHome();
    } else {
      showToast('Press Home to return to the launcher.');
    }
  }

  /* Magic Remote pointer: hovering over an item focuses it, exactly as if the
     arrows had moved there (on Home the hero and Recommended follow), and the
     arrow keys carry on from it. Only real pointer movement counts: when a
     focused tile grows, the page shifts under a still cursor and the browser
     reports that as movement too, which would otherwise make focus flicker
     between neighbours. Only items the arrow keys could reach right now
     (e.g. just the search panel while Search is open) take focus. */
  var pointer = { x: -1, y: -1 };

  function onPointerMove(event) {
    if (state.moveId) {
      return;
    }
    var x = event.clientX;
    var y = event.clientY;
    if (Math.abs(x - pointer.x) < 2 && Math.abs(y - pointer.y) < 2) {
      return;
    }
    pointer.x = x;
    pointer.y = y;
    var node = event.target;
    while (node && node.getAttribute && node.getAttribute('data-focusable') !== '1') {
      node = node.parentNode;
    }
    if (!node || !node.getAttribute || /\bis-focused\b/.test(node.className)) {
      return;
    }
    if (visibleFocusable().indexOf(node) < 0) {
      return;
    }
    focusNode(node, false, true);
  }

  /* OK released on a Home app tile: a short press opens the app; a long one
     opens the menu if the TV didn't repeat OK while it was held. */
  function handleKeyUp(event) {
    var code = event.which || event.keyCode;
    var down = state.okDown;
    if (code === 13) {
      state.swallowOk = false;
    }
    if (code !== 13 || !down) {
      return;
    }
    state.okDown = null;
    if (down.menu) {
      return;
    }
    if (new Date().getTime() - down.at >= HOLD_MS) {
      openAppMenu(down.node.getAttribute('data-id'), true);
    } else if (down.node.parentNode && down.node.click) {
      down.node.click();
    }
  }

  function handleKey(event) {
    var code = event.which || event.keyCode;
    if (state.moveId && (code === 37 || code === 39)) {
      event.preventDefault();
      moveOnHome(state.moveId, code === 37 ? -1 : 1);
      return;
    }
    if (state.moveId && (code === 38 || code === 40)) {
      event.preventDefault();
      return;
    }
    if (code === 37 || code === 38 || code === 39 || code === 40) {
      event.preventDefault();
      moveFocus(code === 37 ? 'left' : (code === 39 ? 'right' : (code === 38 ? 'up' : 'down')));
    } else if (code === 13) {
      event.preventDefault();
      if (state.swallowOk) {
        return;
      }
      var node = currentNode();
      if (state.moveId) {
        finishMove();
        return;
      }
      if (isHomeAppTile(node)) {
        if (!state.okDown || state.okDown.node !== node) {
          state.okDown = { node: node, at: new Date().getTime(), menu: false };
        } else if (!state.okDown.menu && new Date().getTime() - state.okDown.at >= HOLD_MS) {
          state.okDown.menu = true;         /* held (the TV repeats OK while it's held) */
          openAppMenu(node.getAttribute('data-id'));
        }
        return;
      }
      if (node && node.click) {
        node.click();
      }
    } else if (code === 461 || code === 27 || code === 8) {
      event.preventDefault();
      closeOverlayOrBack();
    } else if (code === 403) {
      event.preventDefault();
      openSearch();
    } else if (code === 405) {
      event.preventDefault();
      var current = currentNode();
      if (current && current.getAttribute('data-kind') === 'app') {
        toggleFavorite(current.getAttribute('data-id'));
      } else {
        showToast('Select an application to add it to Favorites.');
      }
    } else if (code === 406) {
      event.preventDefault();
      setView('settings');
    } else if (state.overlay && code === 46) {
      event.preventDefault();
      state.search = '';
      render();
    }
  }

  /* --------------------------------------------------------- Lifecycle */

  function resumeClock() {
    if (state.covered || state.pageHidden) {
      return;
    }
    updateClock();
    if (!state.clockTimer) {
      state.clockTimer = window.setInterval(updateClock, CLOCK_TICK);
    }
  }

  function pageIsHidden() {
    return !!(document.hidden || document.webkitHidden);
  }

  /* The page itself hidden (e.g. the TV browser backgrounded it): pause
     animation and the clock tick, the same as when an app covers the launcher. */
  function onVisibilityChange() {
    var hidden = pageIsHidden();
    if (hidden === state.pageHidden) {
      return;
    }
    state.pageHidden = hidden;
    if (hidden && state.clockTimer) {
      window.clearInterval(state.clockTimer);
      state.clockTimer = null;
    }
    applyTheme();
    resumeClock();
  }

  function setCovered(covered) {
    var next = !!covered;
    if (next === state.covered) {
      return;
    }
    state.covered = next;
    if (state.covered) {
      if (state.clockTimer) {
        window.clearInterval(state.clockTimer);
        state.clockTimer = null;
      }
      if (state.retryTimer) {
        window.clearTimeout(state.retryTimer);
        state.retryTimer = null;
      }
      if (state.heroTimer) {
        window.clearTimeout(state.heroTimer);
        state.heroTimer = null;
      }
      state.catalogueRequest += 1;
      state.channelsRequest += 1;
      if (state.toastTimer) {
        window.clearTimeout(state.toastTimer);
        state.toastTimer = null;
        toastNode.className = '';
      }
      applyTheme();
    } else {
      applyPreferences();
      resumeClock();
      /* Back from an app: Home has opened again. Wait for a fresh catalogue
         (devices may have been plugged in, or renamed with new ids) before
         placing focus on the pinned device. */
      state.catalogueReady = false;
      state.homeFocusPending = true;
      fetchCatalogue();
      refreshContentIfDue(true);
      refreshBatteryIfDue(true);
    }
  }

  function bindGlasshouse() {
    if (!glasshouse) {
      return;
    }
    if (typeof glasshouse.onChanged === 'function') {
      glasshouse.onChanged(function () {
        fetchCatalogue();
      });
    }
    if (typeof glasshouse.onCovered === 'function') {
      glasshouse.onCovered(function (covered) {
        if (typeof covered !== 'boolean' && typeof glasshouse.isCovered === 'function') {
          try {
            covered = glasshouse.isCovered();
          } catch (ignore) {
            covered = false;
          }
        }
        setCovered(covered);
      });
    }
    if (typeof glasshouse.onHome === 'function') {
      glasshouse.onHome(function () {
        state.overlay = '';
        state.search = '';
        state.homeFocusPending = true;
        if (state.view !== 'home') {
          state.view = 'home';
          state.currentFocus = null;
        }
        render();
      });
    }
  }

  content.addEventListener('click', handleClick, false);
  header.addEventListener('click', handleClick, false);
  document.addEventListener('mousemove', onPointerMove, false);
  document.addEventListener('keydown', handleKey, false);
  document.addEventListener('keyup', handleKeyUp, false);
  state.pageHidden = pageIsHidden();
  document.addEventListener('visibilitychange', onVisibilityChange, false);
  document.addEventListener('webkitvisibilitychange', onVisibilityChange, false);
  loadSettings(function () {
    state.view = state.settings.defaultLanding || 'home';
    bindGlasshouse();
    if (glasshouse && typeof glasshouse.isCovered === 'function') {
      try {
        state.covered = !!glasshouse.isCovered();
      } catch (ignore) {
      }
    }
    render();
    if (!state.covered) {
      fetchCatalogue();
    }
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        state.booting = false;
        applyTheme();
      });
    });
  });
}());
