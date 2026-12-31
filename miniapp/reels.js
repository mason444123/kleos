/* KLEOS — Reels overlay toggle. Preview-only DOM layer; never part of export. */
(function () {
  "use strict";
  var ICONS = {
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-9.3A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.7C19 15.6 12 20 12 20z"/></svg>',
    comment: '<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M22 3 11 14"/><path d="M22 3l-7 18-4-7-7-4 18-7z"/></svg>',
    grid: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1.4"/><rect x="14" y="4" width="6" height="6" rx="1.4"/><rect x="4" y="14" width="6" height="6" rx="1.4"/><rect x="14" y="14" width="6" height="6" rx="1.4"/></svg>',
    audio: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4-6 4z"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/></svg>'
  };

  function buildOverlay() {
    var el = document.createElement("div");
    el.className = "reels-layer";
    el.setAttribute("aria-hidden", "true");
    el.setAttribute("data-reels-layer", "preview-only");
    el.innerHTML =
      '<div class="rl-rail">' +
        '<div class="rl-act rl-like" aria-hidden="true">' + ICONS.heart + '</div>' +
        '<div class="rl-act" aria-hidden="true">' + ICONS.comment + '</div>' +
        '<div class="rl-act" aria-hidden="true">' + ICONS.share + '</div>' +
        '<span class="rl-count">Поделиться</span>' +
        '<div class="rl-act rl-bookmark" aria-hidden="true">' + ICONS.bookmark + '</div>' +
        '<div class="rl-act rl-more" aria-hidden="true">' + ICONS.more + '</div>' +
      '</div>' +
      '<div class="rl-bottom">' +
        '<div class="rl-user"><span class="rl-avatar"></span><span class="rl-name">Автор ролика</span><span class="rl-handle">@kleos</span></div>' +
        '<div class="rl-caption">Здесь появится описание ролика</div>' +
        '<div class="rl-audio">' + ICONS.audio + '<span>Оригинальный звук</span></div>' +
      '</div><div class="rl-guides"></div>';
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
    var layer = phone.querySelector(":scope > .reels-layer");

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
