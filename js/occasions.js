/* Occasions — picks today's holiday or birthday theme and dresses Home for it.
   Christmas keeps its own build (css/holiday.css + buildHoliday() in home.js, theme "holiday");
   it's listed here only so overlaps resolve correctly (the occasion nearest its own day wins).
   Plain ES5. The artwork for each occasion lives in occasions/<id>.js and is loaded only when needed. */
(function () {
  'use strict';

  var ICONS = {"newyear": "M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.4 5.8 21l1.6-7L2 9.3l7.1-.7z", "valentine": "M12 21s-7.6-4.7-9.6-9.3C1 8.4 3.2 5 6.6 5c2 0 3.7 1.1 5.4 3.1C13.7 6.1 15.4 5 17.4 5c3.4 0 5.6 3.4 4.2 6.7C19.6 16.3 12 21 12 21z", "stpatricks": "M12.51 11.49L12.00 5.55A2.45 2.45 0 1 1 15.22 8.78A2.45 2.45 0 1 1 18.45 12.00ZM12.51 12.51L18.45 12.00A2.45 2.45 0 1 1 15.22 15.22A2.45 2.45 0 1 1 12.00 18.45ZM11.49 12.51L12.00 18.45A2.45 2.45 0 1 1 8.78 15.22A2.45 2.45 0 1 1 5.55 12.00ZM11.49 11.49L5.55 12.00A2.45 2.45 0 1 1 8.78 8.78A2.45 2.45 0 1 1 12.00 5.55Z", "easter": "M12 2c3.6 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3.4-11 7-11z", "july4": "M12 2l2.9 6.6 7.1.7-5.4 4.7 1.6 7L12 17.4 5.8 21l1.6-7L2 9.3l7.1-.7z", "halloween": "M12 6c4.8 0 8 3 8 7s-3.2 7-8 7-8-3-8-7 3.2-7 8-7zM11 2h2v4h-2z", "thanksgiving": "M12 2l1.8 4.2 4.2-1.4-1 4.6 4.4 1.6-4 2.6 1.6 4.2-4.6-.8L12 22l-2.4-5-4.6.8 1.6-4.2-4-2.6 4.4-1.6-1-4.6 4.2 1.4z", "birthday": "M5 12h14v8H5zM4 20h16v2H4zM8 8h2v4H8zm6 0h2v4h-2zM9 4c1 1.2 1 2.2 0 3-1-.8-1-1.8 0-3zm6 0c1 1.2 1 2.2 0 3-1-.8-1-1.8 0-3z"};
  var SPARKLE = 'M12 2v20M2 12h20M5 5l14 14M19 5L5 19';

  function D(y, m, d) { return new Date(y, m, d); }            // m counts from 0
  function dayDiff(a, b) { return Math.round((D(b.getFullYear(), b.getMonth(), b.getDate()) - D(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000); }
  function addDays(d, n) { return D(d.getFullYear(), d.getMonth(), d.getDate() + n); }

  // Easter Sunday (Gregorian, Anonymous algorithm)
  function easter(Y) {
    var a = Y % 19, b = Math.floor(Y / 100), c = Y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return D(Y, month - 1, day);
  }
  // US Thanksgiving: 4th Thursday of November
  function thanksgiving(Y) { var first = D(Y, 10, 1), off = (4 - first.getDay() + 7) % 7; return D(Y, 10, 1 + off + 21); }

  function inDays(n, what) { return n > 1 ? what + ' in ' + n + ' days' : n === 1 ? what + ' tomorrow' : null; }

  // window(Y) -> [start, end, mainDay] for the occurrence whose main day falls in year Y
  var OCCASIONS = [
    { id: 'newyear', name: 'New Year', deco: true,
      window: function (Y) { return [D(Y - 1, 11, 27), D(Y, 0, 2), D(Y, 0, 1)]; },
      greeting: function (n, Y) { return n > 0 ? 'Here’s to ' + Y : 'Happy New Year'; },
      chip: function (n) { return n > 1 ? n + ' days to New Year' : n === 1 ? 'Midnight tonight' : 'Happy New Year'; } },
    { id: 'valentine', name: 'Valentine’s Day', deco: true,
      window: function (Y) { return [D(Y, 1, 7), D(Y, 1, 14), D(Y, 1, 14)]; },
      greeting: function () { return 'Happy Valentine’s'; },
      chip: function (n) { return inDays(n, 'Valentine’s Day') || 'Happy Valentine’s Day'; } },
    { id: 'stpatricks', name: 'St. Patrick’s Day', deco: true,
      window: function (Y) { return [D(Y, 2, 14), D(Y, 2, 17), D(Y, 2, 17)]; },
      greeting: function () { return 'Happy St. Patrick’s'; },
      chip: function (n) { return inDays(n, 'St. Patrick’s Day') || 'Happy St. Patrick’s Day'; } },
    { id: 'easter', name: 'Easter', deco: true,
      window: function (Y) { var e = easter(Y); return [addDays(e, -6), e, e]; },
      greeting: function () { return 'Happy Easter'; },
      chip: function (n) { return inDays(n, 'Easter') || 'Happy Easter'; } },
    { id: 'july4', name: 'Independence Day', deco: true,
      window: function (Y) { return [D(Y, 5, 28), D(Y, 6, 4), D(Y, 6, 4)]; },
      greeting: function () { return 'Happy Fourth'; },
      chip: function (n) { return inDays(n, 'July 4th') || 'Happy 4th of July'; } },
    { id: 'halloween', name: 'Halloween', deco: true,
      window: function (Y) { return [D(Y, 9, 1), D(Y, 9, 31), D(Y, 9, 31)]; },
      greeting: function () { return 'Happy Halloween'; },
      chip: function (n) { return inDays(n, 'Halloween') || 'Happy Halloween'; } },
    { id: 'thanksgiving', name: 'Thanksgiving', deco: true,
      window: function (Y) { var t = thanksgiving(Y); return [addDays(t, -6), t, t]; },
      greeting: function () { return 'Happy Thanksgiving'; },
      chip: function (n) { return inDays(n, 'Thanksgiving') || 'Happy Thanksgiving'; } },
    // Christmas: existing theme ("holiday"); here only for overlaps
    { id: 'christmas', name: 'Christmas', theme: 'holiday',
      window: function (Y) { return [D(Y, 11, 1), D(Y, 11, 26), D(Y, 11, 25)]; },
      greeting: function () { return 'Season’s greetings'; }, chip: function () { return null; } }
  ];

  function names(list) { return list.length < 3 ? list.join(' & ') : list.slice(0, -1).join(', ') + ' & ' + list[list.length - 1]; }

  // Birthdays: settings.birthdays = [{ name, month (1–12), day, mode: 'theme' | 'greeting', countdown: true }]
  function birthdayInfo(now, list) {
    var today = [], themed = false, soon = null, i, b, when, n;
    for (i = 0; i < (list || []).length; i++) {
      b = list[i];
      when = D(now.getFullYear(), b.month - 1, b.day);
      if (dayDiff(now, when) < 0) when = D(now.getFullYear() + 1, b.month - 1, b.day);
      n = dayDiff(now, when);
      if (n === 0) { today.push(b.name); if (b.mode !== 'greeting') themed = true; }
      else if (b.countdown !== false && n <= 3 && (!soon || n < soon.n)) soon = { name: b.name, n: n };
    }
    return { today: today, themed: themed, soon: soon };
  }

  /* pick(now, settings, christmasOn) -> { id, theme, deco, greeting, chip, icon } or null */
  function pick(now, settings, christmasOn) {
    var bd = birthdayInfo(now, settings.birthdays);
    if (bd.today.length && bd.themed && settings.occasions !== 'off') {
      return { id: 'birthday', theme: 'occ-birthday', deco: true, icon: ICONS.birthday,
               greeting: 'Happy birthday, ' + names(bd.today) + '!', chip: names(bd.today) + (bd.today.length > 1 ? '’s birthdays today' : '’s birthday today') };
    }
    var best = null, i, o, Y, w, n, dist, off = settings.occasionsOff || [];
    if (settings.occasions !== 'off') {
      for (i = 0; i < OCCASIONS.length; i++) {
        o = OCCASIONS[i];
        if (off.indexOf(o.id) >= 0) continue;
        if (o.id === 'christmas' && !christmasOn) continue;
        for (Y = now.getFullYear() - 1; Y <= now.getFullYear() + 1; Y++) {
          w = o.window(Y);
          if (dayDiff(w[0], now) < 0 || dayDiff(now, w[1]) < 0) continue;
          n = dayDiff(now, w[2]); dist = Math.abs(n);
          // overlaps: the occasion nearest its own day wins; ties go to the shorter window
          if (!best || dist < best.dist || (dist === best.dist && dayDiff(w[0], w[1]) < best.span)) {
            best = { o: o, n: n, Y: Y, dist: dist, span: dayDiff(w[0], w[1]) };
          }
        }
      }
    }
    var res = null;
    if (best) {
      res = { id: best.o.id, theme: best.o.theme || 'occ-' + best.o.id, deco: !!best.o.deco, icon: ICONS[best.o.id] || SPARKLE,
              greeting: best.o.greeting(best.n, best.Y), chip: best.o.chip(best.n, best.Y) };
    }
    // Birthday greeting-only, or a countdown in the days before: shown on whatever theme is active
    if (bd.today.length) {
      res = res || { id: null };
      res.greeting = 'Happy birthday, ' + names(bd.today) + '!';
      res.chip = names(bd.today) + '’s birthday today'; res.icon = ICONS.birthday;
    } else if (bd.soon && (!res || !res.chip)) {
      res = res || { id: null };
      res.chip = bd.soon.name + '’s birthday ' + (bd.soon.n === 1 ? 'tomorrow' : 'in ' + bd.soon.n + ' days'); res.icon = ICONS.birthday;
    }
    return res;
  }

  /* ---------- Artwork (adapted for the MCM launcher) ----------
     launcher.js redraws its header and hero on every render, so this file doesn't
     touch the page or <html>'s classes: launcher.js puts the classes on through
     rootClasses() and embeds the markup below wherever it draws (#occ-particles,
     #occ-deco, #occ-big, and the hero's .occ-art), the same way as Christmas.
     Only today's file is loaded. Its markup is in design px; it is converted to
     rem once, when the file arrives, so it scales with the rest of the launcher
     (1rem = 10 design px). */
  var art = {}, loading = {}, wanted = null, onReady = null;

  function toRem(html) {
    // <svg width="22" height="22">: the size attributes are px too, so repeat them as style
    html = String(html || '').replace(/<svg\b([^>]*)>/g, function (tag, attrs) {
      var w = /\swidth="([\d.]+)"/.exec(attrs), h = /\sheight="([\d.]+)"/.exec(attrs), size;
      if (!w && !h) return tag;
      size = (w ? 'width:' + w[1] + 'px;' : '') + (h ? 'height:' + h[1] + 'px;' : '');
      return /\sstyle="/.test(attrs) ? tag.replace(/\sstyle="/, ' style="' + size) : '<svg' + attrs + ' style="' + size + '">';
    });
    return html.replace(/(-?\d*\.?\d+)px/g, function (m, n) { return (Math.round(parseFloat(n) * 1000) / 10000) + 'rem'; });
  }

  window.mcmOccasionArt = function (id, data) {
    // wide: the Full Home hero card's artwork (640×330); scene: the Simple view's (640×600)
    art[id] = { scene: toRem(data.scene), wide: toRem(data.wide || data.scene), deco: toRem(data.deco), particles: toRem(data.particles) };
    if (wanted === id && onReady) onReady(id);
  };

  /* load(id, ready) -> true if the artwork is here now; otherwise ready(id) runs when it arrives */
  function load(id, ready) {
    var k;
    wanted = id; onReady = ready;
    for (k in art) { if (k !== id) delete art[k]; }   // keep only today's
    if (art[id]) return true;
    if (!loading[id]) {
      loading[id] = true;
      var s = document.createElement('script');
      s.src = 'occasions/' + id + '.js';
      s.onerror = function () { loading[id] = false; };
      document.head.appendChild(s);
    }
    return false;
  }

  window.mcmOccasions = {
    pick: pick,
    load: load,
    markup: function (id, key) { return art[id] ? art[id][key] : ''; },
    icons: ICONS,
    // id, name, and window(Y) -> [start, end, mainDay] for Settings and the date preview
    list: OCCASIONS.map(function (o) { return { id: o.id, name: o.name, window: o.window }; })
  };
})();
