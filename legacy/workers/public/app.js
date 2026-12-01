/* 進歩的強化のみ。JSが動かなくても全ページ成立する */
(function () {
  "use strict";

  /* テキストエリアを内容に合わせて伸ばす */
  function grow(el) {
    el.style.height = "auto";
    el.style.height = Math.max(el.scrollHeight, 88) + "px";
  }
  document.querySelectorAll("textarea").forEach(function (t) {
    grow(t);
    t.addEventListener("input", function () { grow(t); });
  });

  /* 下書きの自動保存。書きかけで閉じても消えないようにする（SPEC 6.1） */
  document.querySelectorAll("form[data-draft]").forEach(function (form) {
    var key = "draft:" + form.dataset.draft;
    var badge = form.querySelector("[data-saved]");
    var fields = form.querySelectorAll("input[type=text], textarea");
    var timer;

    try {
      var saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved) {
        fields.forEach(function (f) {
          if (saved[f.name] && !f.value) { f.value = saved[f.name]; grow(f); }
        });
      }
    } catch (e) { /* プライベートウィンドウなど。復元できなくても進める */ }

    form.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var data = {};
        fields.forEach(function (f) { if (f.value.trim()) data[f.name] = f.value; });
        try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) { return; }
        if (badge) {
          badge.classList.add("on");
          setTimeout(function () { badge.classList.remove("on"); }, 1700);
        }
      }, 800);
    });

    form.addEventListener("submit", function () {
      try { localStorage.removeItem(key); } catch (e) { /* 消せなくても送信は通す */ }
    });
  });

  /* 発行されたログインリンクをコピーする */
  document.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var src = document.querySelector("[data-copy-src]");
      if (!src) return;
      var text = src.textContent.trim();
      var done = function () {
        var was = btn.textContent;
        btn.textContent = "コピーした";
        setTimeout(function () { btn.textContent = was; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, select);
      } else { select(); }
      function select() {
        var r = document.createRange();
        r.selectNodeContents(src);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        btn.textContent = "選択したのでコピーして";
      }
    });
  });

  /* 写真を選んだらそのまま送る */
  document.querySelectorAll('input[type=file][form]').forEach(function (input) {
    input.addEventListener("change", function () {
      if (!input.files || !input.files.length) return;
      var form = document.getElementById(input.getAttribute("form"));
      if (form) form.submit();
    });
  });
})();
