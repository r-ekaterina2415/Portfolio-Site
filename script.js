// Пришли на кейс переходом «Следующий кейс»: шапка и до/после встают сразу, без появления (стили .pc-arrived в case.css)
try { if (sessionStorage.getItem('pc-next')) { sessionStorage.removeItem('pc-next'); document.documentElement.classList.add('pc-arrived'); } } catch (e) {}

// Экран загрузки показываем один раз за сессию, при первом входе: при возврате на главную с кейса
// его сразу убираем, и тексты появляются без ожидания. sessionStorage может быть недоступен (приватный режим): тогда экран просто показываем.
(function () {
  try {
    if (!sessionStorage.getItem('loader-seen')) return;
    var l = document.querySelector('.loader');
    if (l) l.remove();
  } catch (e) {}
})();

// Любая страница открывается с самого верха, а не с позиции скролла предыдущей: и кейс после главной, и главная после кейса.
var goSection = null;
try { goSection = sessionStorage.getItem('go-section'); } catch (e) {}
if (!location.hash && !goSection) {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  var toTop = function () { window.scrollTo(0, 0); };
  toTop();
  // пока грузятся картинки и шрифты, браузер может сам вернуть старую позицию: держим страницу наверху на каждом кадре до события load
  var touched = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (t) {
    window.addEventListener(t, function () { touched = true; }, { once: true, passive: true });
  });
  var hold = function () { if (!touched) toTop(); };
  var loaded = false;
  (function tick() { hold(); if (!loaded) requestAnimationFrame(tick); })();
  window.addEventListener('load', function () { hold(); loaded = true; });
  window.addEventListener('pageshow', function () { touched = false; hold(); });
}

// Кнопка «Наверх» слева внизу, появляется ближе к концу страницы.
(function () {
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'to-top';
  btn.setAttribute('aria-label', 'Наверх');
  btn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>';
  document.body.appendChild(btn);
  btn.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  var check = function () {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    btn.classList.toggle('is-shown', max > 400 && window.scrollY > max * 0.6);
  };
  window.addEventListener('scroll', check, { passive: true });
  window.addEventListener('resize', check);
  check();
})();

// Посимвольное появление заголовков и появление блоков при скролле.
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('ru', { granularity: 'grapheme' }) : null;
  var graphemes = function (text) {
    return segmenter ? Array.from(segmenter.segment(text), function (s) { return s.segment; }) : Array.from(text);
  };

  // Делим текст на слова и символы, сохраняя вложенные теги.
  function split(host) {
    host.setAttribute('aria-label', host.textContent.replace(/\s+/g, ' ').trim());
    var index = 0;
    (function walk(node) {
      Array.from(node.childNodes).forEach(function (child) {
        if (child.nodeType === 1) return walk(child);
        if (child.nodeType !== 3) return;
        var frag = document.createDocumentFragment();
        child.textContent.split(/(?<=[ \t\n])/).forEach(function (word) {
          if (!word) return;
          var w = document.createElement('span');
          w.className = 'split-word';
          w.setAttribute('aria-hidden', 'true');
          graphemes(word).forEach(function (g) {
            var c = document.createElement('span');
            c.className = 'split-char';
            c.style.setProperty('--i', index++);
            c.textContent = g;
            w.appendChild(c);
          });
          frag.appendChild(w);
        });
        child.replaceWith(frag);
      });
    })(host);
  }

  document.querySelectorAll('[data-split]').forEach(split);

  // Соседние блоки в одной группе появляются с небольшой задержкой друг за другом.
  document.querySelectorAll('[data-stagger]').forEach(function (group) {
    group.querySelectorAll('.reveal').forEach(function (el, i) {
      el.style.setProperty('--d', i * 80 + 'ms');
    });
  });

  document.documentElement.classList.add('anim');

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });

  // если на странице экран загрузки, тексты и блоки начинают появляться, когда он погас, чтобы анимация не прошла под ним
  var startReveal = function () { document.querySelectorAll('[data-split], .reveal').forEach(function (el) { io.observe(el); }); };
  if (document.querySelector('.loader')) document.addEventListener('loader:done', startReveal, { once: true });
  else startReveal();
})();

// Нижняя плашка (контакты на главной, навигация в кейсах) прячется, пока на экране кнопки первого экрана, финала или блок «Следующий кейс»: те же ссылки дважды не нужны.
(function () {
  var bar = document.querySelector('.contact-bar');
  var targets = document.querySelectorAll('.hero-actions, .final-actions, .cs-next');
  if (!bar || !targets.length || !('IntersectionObserver' in window)) return;
  var visible = new Set();
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
    bar.classList.toggle('is-hidden', visible.size > 0);
  });
  targets.forEach(function (t) { io.observe(t); });
})();

// Экран загрузки на главной: аватар и проценты. Проценты считаем по картинкам первого экрана и кейсов и по шрифтам,
// плавно догоняем до настоящего значения; когда всё загрузилось, показываем 100% и гасим экран. Держим не меньше 1,2 с.
(function () {
  var loader = document.querySelector('.loader');
  if (!loader) return;
  var pct = loader.querySelector('.loader-pct');
  var imgs = [].slice.call(document.images).filter(function (i) { return i.loading !== 'lazy'; });
  var total = imgs.length + 1, done = 0, shown = 0, finished = false, t0 = Date.now();
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tick() { done++; }
  imgs.forEach(function (i) { if (i.complete) tick(); else { i.addEventListener('load', tick, { once: true }); i.addEventListener('error', tick, { once: true }); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(tick, tick); else tick();
  function finish() {
    if (finished) return;
    finished = true;
    try { sessionStorage.setItem('loader-seen', '1'); } catch (e) {}
    pct.textContent = '100%';
    setTimeout(function () {
      loader.classList.add('is-done');
      document.dispatchEvent(new Event('loader:done'));
      setTimeout(function () { loader.remove(); }, 600);
    }, still ? 0 : 250);
  }
  function frame() {
    if (finished) return;
    var target = Math.min(99, Math.round(done / total * 100));
    shown += still ? target - shown : Math.max(0, (target - shown) * 0.15);
    pct.textContent = Math.round(shown) + '%';
    if (done >= total && Date.now() - t0 > 1200) { finish(); return; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // страховка: если что-то не догрузилось, через 6 секунд всё равно открываем страницу
  setTimeout(finish, 6000);
})();

// Переход к следующему кейсу: блок внизу кейса уезжает наверх на место шапки, картинка раскрывается
// до полной высоты, остальное гаснет, потом открывается следующий кейс. Клик с модификатором и reduced motion работают как обычная ссылка.
(function () {
  var link = document.querySelector('.pc-next');
  if (!link) return;
  var root = document.documentElement;
  link.addEventListener('click', function (e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();
    var head = link.querySelector('.pc-head');
    var peek = link.querySelector('.pc-next-peek');
    var img = peek.querySelector('img');
    var top = parseFloat(getComputedStyle(document.querySelector('.pc')).paddingTop) || 0;
    var dy = top - head.getBoundingClientRect().top;
    root.classList.add('pc-leaving');
    link.style.transform = 'translateY(' + dy + 'px)';
    peek.style.height = (peek.offsetWidth * img.getAttribute('height') / img.getAttribute('width')) + 'px';
    try { sessionStorage.setItem('pc-next', '1'); } catch (err) {}
    setTimeout(function () { location.href = link.href; }, 1020);
  });
  // «Назад» из следующего кейса возвращает страницу из кеша как была в момент ухода: откатываем переход
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    root.classList.remove('pc-leaving');
    link.style.transform = '';
    link.querySelector('.pc-next-peek').style.height = '';
  });
})();

// Приветствие всегда видно; клик по аватару включает волну рукой и снимает лишний aria-hidden.
(function () {
  var photo = document.querySelector('.hero-photo');
  if (!photo) return;
  var bubble = document.getElementById('hero-hi');
  if (bubble) bubble.setAttribute('aria-hidden', 'false');
  photo.addEventListener('click', function () {
    photo.classList.add('is-greeting');
    photo.setAttribute('aria-expanded', 'true');
  });
})();

// Опыт: строка раскрывается по клику, открыта одна за раз; повторный клик сворачивает
(function () {
  var jobs = [].slice.call(document.querySelectorAll('.job'));
  jobs.forEach(function (job) {
    var btn = job.querySelector('.job-head');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var open = !job.classList.contains('is-open');
      jobs.forEach(function (j) { j.classList.remove('is-open'); var b = j.querySelector('.job-head'); if (b) b.setAttribute('aria-expanded', 'false'); });
      job.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
})();

// Якоря без хэша в адресе: «Кейсы», «Опыт», «Обо мне» листают к разделу, а адрес остаётся чистым.
// Если на главную всё же пришли с хэшем (старая ссылка), после загрузки ставим раздел на место и убираем хэш из адреса.
(function () {
  var clean = function () { history.replaceState(history.state, '', location.pathname + location.search); };
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    // с кейса: «Кейсы», «Опыт», «Обо мне» ведут на чистый адрес главной, раздел запоминаем и прокручиваем к нему уже там
    var far = e.target.closest && e.target.closest('a[href^="index.html#"]');
    if (far) {
      try { sessionStorage.setItem('go-section', far.getAttribute('href').split('#')[1]); } catch (err) { return; }
      e.preventDefault();
      location.href = 'index.html';
      return;
    }
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    var el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView();
    if (location.hash) clean();
  });
  var go = null;
  try { go = sessionStorage.getItem('go-section'); sessionStorage.removeItem('go-section'); } catch (err) {}
  if (go && document.getElementById(go)) {
    // пока главная догружается и сворачивает блоки, высота над разделом меняется: ставим раздел на место ещё пару раз, пока человек сам не начал листать
    var moved = false;
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (t) {
      window.addEventListener(t, function () { moved = true; }, { once: true, passive: true });
    });
    var land = function () { if (!moved) document.getElementById(go).scrollIntoView(); };
    land();
    var later = function () { land(); setTimeout(land, 400); setTimeout(land, 1000); };
    if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
  } else if (location.hash.length > 1) {
    var settle = function () {
      var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el) el.scrollIntoView();
      clean();
    };
    if (document.readyState === 'complete') settle(); else window.addEventListener('load', settle, { once: true });
  }
})();

// Лайтбокс: скриншоты кейсов и фото в «Обо мне» открываются поверх страницы, закрываются крестиком, кликом мимо и Esc.
(function () {
  var box = document.querySelector('.lightbox');
  if (!box) return;
  var img = box.querySelector('.lightbox__image');
  var closeBtn = box.querySelector('.lightbox__close');
  var last = null;
  function open(src, alt) {
    last = document.activeElement;
    img.src = src;
    img.alt = alt || '';
    box.showModal();
    requestAnimationFrame(function () { box.classList.add('is-open'); });
  }
  function close() {
    if (!box.open) return;
    box.classList.remove('is-open');
    setTimeout(function () {
      box.close();
      if (last && last.focus) last.focus({ preventScroll: true });
    }, 300);
  }
  document.querySelectorAll('.case-shot, .about-photo').forEach(function (trigger) {
    var picture = trigger.querySelector('img');
    if (!picture) return;
    trigger.addEventListener('click', function () { open(picture.currentSrc || picture.src, picture.alt); });
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); trigger.click(); }
    });
  });
  closeBtn.addEventListener('click', close);
  box.addEventListener('click', function (e) { if (e.target !== img) close(); });
  box.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
})();
