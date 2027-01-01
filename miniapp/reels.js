/* KLEOS — Reels overlay toggle. Preview-only DOM layer; never part of export. */
(function () {
  "use strict";
  var ICONS = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 21C9 19 2 14 2 8.5a5.5 5.5 0 0 1 10-3.1 5.5 5.5 0 0 1 10 3.1C22 14 15 19 12 21Z"/></svg>',
    comment: '<svg viewBox="0 0 24 24"><path d="M4 17.4A9.6 9.6 0 1 1 8 20.7L2.3 22Z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M22 3 11 14"/><path d="M22 3l-7 18-4-7-7-4 18-7z"/></svg>',
    repost: '<svg viewBox="0 0 24 24"><path d="M17 3l3 3-3 3M20 6H9a5 5 0 0 0-5 5v2M7 21l-3-3 3-3M4 18h11a5 5 0 0 0 5-5v-2"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24"><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17l-6-4-6 4z"/></svg>',
    menu: '<svg viewBox="0 0 24 24"><path d="M3 8h18M3 15h12"/></svg>',
    audio: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>'

  };

  function buildOverlay() {
    var el = document.createElement("div");
    el.className = "reels-layer";
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("data-reels-layer", "preview-only");
    function action(icon, count) {
      return '<div class="rl-act">' + icon + (count ? '<span>' + count + '</span>' : '') + '</div>';
    }
    el.innerHTML =
      '<div class="rl-shade"></div>' +
      '<div class="rl-top"><span class="rl-plus"></span><b>Reels</b><span class="rl-friends">Друзья</span><span class="rl-friend-dots"><i></i><i></i><i></i></span></div>' +
      '<div class="rl-rail">' + action(ICONS.heart, '674') + action(ICONS.comment, '17') +
        action(ICONS.repost, '9') + action(ICONS.share, '49') + action(ICONS.bookmark, '85') + action(ICONS.menu, '') + '</div>' +
      '<div class="rl-bottom">' +
        '<div class="rl-user"><span class="rl-avatar">K</span><span class="rl-name">KLEOS</span><span class="rl-follow">Подписаться</span></div>' +
        '<div class="rl-caption">Описание ролика</div>' +
        '<div class="rl-audio">' + ICONS.audio + '<span>Оригинальный звук</span></div>' +
      '</div>' +
      '<div class="rl-guides"></div>';

    return el;
  }

  function buildToggle(phone) {
    var wrap = document.createElement("div");
    wrap.className = "reels-toggle";
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "Режим превью");
    wrap.innerHTML =
      '<button type="button" data-reels="0" class="on" aria-pressed="true">Чистое видео</button>' +
      '<button type="button" data-reels="1" aria-pressed="false">Как в Reels</button>' +
      '<button type="button" data-guides aria-pressed="false" hidden>Сетка</button>';
    wrap.addEventListener("click", function (e) {
      var guide = e.target.closest("button[data-guides]");
      if (guide) {
        guide.setAttribute("aria-pressed", String(phone.classList.toggle("reels-guides")));
        return;
      }
      var b = e.target.closest("button[data-reels]");
      if (!b) return;
      setMode(phone, b.getAttribute("data-reels") === "1");
    });
    return wrap;
  }

  function setMode(phone, on) {
    if (on && !phone.classList.contains("reels-on")) {
      try { document.dispatchEvent(new CustomEvent("kleos:reels-preview")); } catch (_) {}
    }
    phone.classList.toggle("reels-on", !!on);

    var toggle = phone._reelsToggle;
    if (toggle) {
      toggle.querySelector("[data-guides]").hidden = !on;
      toggle.querySelectorAll("button[data-reels]").forEach(function (b) {
        var active = (b.getAttribute("data-reels") === "1") === !!on;
        b.classList.toggle("on", active);
        b.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
  }

  function init() {
    var phones = document.querySelectorAll(".phone");
    var count = 0;
    phones.forEach(function (phone) {
      if (!phone.querySelector(":scope > video")) return; // only real video previews
      if (phone.querySelector(":scope > .reels-layer")) return;
      var layer = buildOverlay();
      phone.appendChild(layer);
      var toggle = buildToggle(phone);
      phone._reelsToggle = toggle;
      phone.parentNode.insertBefore(toggle, phone.nextSibling);
      setMode(phone, false); // default: off
      count++;
    });
    window.__kleosReels = { count: count, setMode: setMode };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
