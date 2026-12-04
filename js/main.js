document.documentElement.classList.add('js');

(() => {
  'use strict';

  const MESSAGES = {
    name: 'Укажи, как к тебе обращаться.',
    contact: 'Укажи ник в Telegram или ссылку на ВКонтакте',
    consent: 'Нужно согласие на обработку персональных данных.',
    sending: 'Отправляем…',
    interest: 'Интересует: ',
    notConnected: 'Форма пока не подключена. Напиши в Telegram <a href="https://t.me/nonodramaok" target="_blank" rel="noopener noreferrer">@nonodramaok</a>',
    failed: 'Не удалось отправить. Попробуй ещё раз — введённые данные сохранены.'
  };

  const NAME_RE = /^[\p{L}][\p{L}\s'’.-]{0,59}$/u;
  const CONTACT_RES = [
    /^@?[A-Za-z0-9_]{5,32}$/,
    /^(https?:\/\/)?(t|telegram)\.me\/[A-Za-z0-9_]{5,32}\/?$/,
    /^(https?:\/\/)?(www\.|m\.)?vk\.(com|ru)\/[A-Za-z0-9_.]{2,}\/?$/
  ];

  const MENU_CLOSE_DELAY = 220;
  const FOCUS_DELAY = 400;
  const SEND_TIMEOUT = 15000;
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reducedMq.matches;
  const scrollBehavior = () => (reduced() ? 'auto' : 'smooth');

  const onMq = (mq, fn) => {
    if (mq.addEventListener) mq.addEventListener('change', fn);
    else if (mq.addListener) mq.addListener(fn);
  };

  let scrollLocks = 0;
  const lockScroll = () => {
    scrollLocks += 1;
    document.documentElement.classList.add('is-scroll-locked');
  };
  const unlockScroll = () => {
    scrollLocks = Math.max(0, scrollLocks - 1);
    if (!scrollLocks) document.documentElement.classList.remove('is-scroll-locked');
  };

  const trapFocus = (container, e) => {
    if (e.key !== 'Tab') return;
    const items = $$(FOCUSABLE, container).filter((el) => !el.hidden && el.offsetParent !== null);
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !container.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !container.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  };

  const focusNoScroll = (el) => {
    if (!el) return;
    if (!el.hasAttribute('tabindex') && !el.matches(FOCUSABLE)) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  };

  // Прокрутка к элементу и затем действие (scrollend или таймер)
  const afterScroll = (fn) => {
    if (reduced()) {
      fn();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener('scrollend', finish);
      fn();
    };
    if ('onscrollend' in window) window.addEventListener('scrollend', finish, { once: true });
    setTimeout(finish, FOCUS_DELAY);
  };

  /* 1. Hero */
  const initHero = () => {
    const hero = $('[data-hero]');
    if (!hero) return;
    const reveal = () => hero.classList.add('is-revealed');
    if (reduced()) reveal();
    else requestAnimationFrame(() => requestAnimationFrame(reveal));
    onMq(reducedMq, () => {
      if (reduced()) reveal();
    });
  };

  /* Якоря и выбор интереса (общая прокрутка к цели) */
  const form = $('[data-form]');

  const setInterest = (value) => {
    if (!form) return;
    const input = $('input[name="interest"]', form);
    const chip = $('[data-interest-chip]', form);
    const text = $('[data-interest-text]', form);
    if (input) input.value = value;
    if (chip) chip.hidden = !value;
    if (text) text.textContent = value ? MESSAGES.interest + value : '';
  };

  const goTo = (hash, link) => {
    let id = '';
    try {
      id = hash.length > 1 ? decodeURIComponent(hash.slice(1)) : '';
    } catch (err) {
      return false;
    }
    const target = id ? document.getElementById(id) : null;
    if (!target) return false;
    const hasInterest = form && link && link.hasAttribute('data-interest');
    if (hasInterest) setInterest(link.getAttribute('data-interest') || '');
    const scrollTarget = hasInterest ? form : target;
    scrollTarget.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
    if (hasInterest) {
      afterScroll(() => focusNoScroll($('#f-name')));
    } else {
      focusNoScroll(target);
    }
    if (history.replaceState) history.replaceState(null, '', hash);
    return true;
  };

  const initAnchors = () => {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      const hash = link.getAttribute('href');
      if (hash === '#') return;
      if (goTo(hash, link)) e.preventDefault();
    });
    const clear = form && $('[data-interest-clear]', form);
    if (clear) {
      clear.addEventListener('click', () => {
        setInterest('');
        const name = $('#f-name');
        if (name) name.focus();
      });
    }
  };

  /* 2. Меню */
  const initMenu = () => {
    const menu = $('#menu');
    const openBtn = $('[data-menu-open]');
    if (!menu || !openBtn) return;
    const closeBtn = $('.menu__close', menu);
    let isOpen = false;
    let closeTimer = 0;

    const open = () => {
      if (isOpen) return;
      isOpen = true;
      clearTimeout(closeTimer);
      menu.hidden = false;
      requestAnimationFrame(() => menu.classList.add('is-open'));
      openBtn.setAttribute('aria-expanded', 'true');
      lockScroll();
      if (closeBtn) closeBtn.focus();
    };

    const close = (restoreFocus = true) => {
      if (!isOpen) return;
      isOpen = false;
      menu.classList.remove('is-open');
      openBtn.setAttribute('aria-expanded', 'false');
      const finish = () => {
        menu.hidden = true;
      };
      clearTimeout(closeTimer);
      if (reduced()) finish();
      else closeTimer = setTimeout(finish, MENU_CLOSE_DELAY);
      unlockScroll();
      if (restoreFocus) openBtn.focus();
    };

    openBtn.addEventListener('click', open);
    $$('[data-menu-close]', menu).forEach((el) => el.addEventListener('click', () => close()));
    $$('[data-menu-link]', menu).forEach((link) => {
      link.addEventListener('click', (e) => {
        const hash = link.getAttribute('href') || '';
        e.preventDefault();
        close(false);
        if (!goTo(hash, link) && hash) location.hash = hash;
      });
    });
    document.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else {
        trapFocus(menu, e);
      }
    });
    onMq(window.matchMedia('(min-width: 1024px)'), (e) => {
      if (e.matches) close(false);
    });
  };

  /* 3. Лента */
  const initCarousel = () => {
    const root = $('[data-carousel]');
    const track = root && $('[data-carousel-track]', root);
    if (!track) return;
    const items = $$('[data-carousel-item]', track);
    const prev = $('[data-carousel-prev]', root);
    const next = $('[data-carousel-next]', root);
    const indexEl = $('[data-carousel-index]', root);
    const totalEl = $('[data-carousel-total]', root);
    if (!items.length) return;
    const pad = (n) => String(n).padStart(2, '0');
    if (totalEl) totalEl.textContent = pad(items.length);

    const step = () => {
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return items[0].offsetWidth + gap;
    };

    let raf = 0;
    const update = () => {
      raf = 0;
      const max = track.scrollWidth - track.clientWidth;
      const noScroll = max <= 0;
      let index = 0;
      if (!noScroll) {
        if (track.scrollLeft >= max - 1) {
          index = items.length - 1;
        } else {
          let best = Infinity;
          items.forEach((item, i) => {
            const d = Math.abs(item.offsetLeft - track.offsetLeft - track.scrollLeft);
            if (d < best) {
              best = d;
              index = i;
            }
          });
        }
      }
      if (indexEl) indexEl.textContent = pad(index + 1);
      if (prev) prev.disabled = noScroll || track.scrollLeft <= 0;
      if (next) next.disabled = noScroll || track.scrollLeft >= max - 1;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    const move = (dir) => track.scrollBy({ left: dir * step(), behavior: scrollBehavior() });

    if (prev) prev.addEventListener('click', () => move(-1));
    if (next) next.addEventListener('click', () => move(1));
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        move(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        move(1);
      }
    });
    track.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    update();
  };

  /* 4. Аккордеон */
  const initFaq = () => {
    const root = $('[data-faq]');
    if (!root) return;
    const items = $$('.faq__item', root);
    const mq = window.matchMedia('(min-width: 1024px)');

    const setItem = (item, open) => {
      item.classList.toggle('is-open', open);
      const btn = $('.faq__btn', item);
      if (btn) btn.setAttribute('aria-expanded', String(open));
    };

    const apply = () => {
      if (mq.matches) {
        root.classList.remove('is-accordion');
        items.forEach((item) => {
          item.classList.add('is-open');
          const btn = $('.faq__btn', item);
          if (btn) {
            btn.setAttribute('tabindex', '-1');
            btn.removeAttribute('aria-expanded');
          }
        });
      } else {
        root.classList.add('is-accordion');
        items.forEach((item, i) => {
          setItem(item, i === 0);
          const btn = $('.faq__btn', item);
          if (btn) btn.removeAttribute('tabindex');
        });
      }
    };

    items.forEach((item) => {
      const btn = $('.faq__btn', item);
      if (!btn) return;
      btn.addEventListener('click', () => {
        if (mq.matches) return;
        setItem(item, !item.classList.contains('is-open'));
      });
    });
    onMq(mq, apply);
    apply();
  };

  /* 6. Форма */
  const initForm = () => {
    if (!form) return;
    const fields = {};
    ['name', 'contact', 'consent'].forEach((key) => {
      const field = $('[data-field="' + key + '"]', form);
      if (!field) return;
      fields[key] = {
        field,
        input: $('input:not([type="hidden"])', field),
        error: $('.field__error', field),
        touched: false
      };
    });
    const submit = $('[data-submit]', form);
    const label = $('[data-submit-label]', form);
    const status = $('[data-form-status]', form);
    const success = $('[data-form-success]');
    const labelDefault = label ? label.textContent : '';
    let sending = false;
    form.dataset.state = 'idle';

    const check = {
      name: (v) => NAME_RE.test(v.trim()),
      contact: (v) => CONTACT_RES.some((re) => re.test(v.trim())),
      consent: (_v, input) => input.checked
    };

    const validate = (key) => {
      const f = fields[key];
      if (!f || !f.input) return true;
      const ok = check[key](f.input.value, f.input);
      f.field.classList.toggle('is-invalid', !ok);
      f.input.setAttribute('aria-invalid', String(!ok));
      if (f.error) {
        f.error.textContent = ok ? '' : MESSAGES[key];
        f.error.hidden = ok;
      }
      return ok;
    };

    Object.keys(fields).forEach((key) => {
      const f = fields[key];
      if (!f.input) return;
      f.input.addEventListener('blur', () => {
        f.touched = true;
        validate(key);
      });
      const live = () => {
        if (f.touched || f.field.classList.contains('is-invalid')) validate(key);
      };
      f.input.addEventListener('input', live);
      if (key === 'consent') f.input.addEventListener('change', live);
    });

    const showStatus = (html, asHtml) => {
      if (!status) return;
      const i = html.indexOf('. ');
      const title = document.createElement('span');
      title.className = 'form-status__title';
      title.textContent = i === -1 ? html : html.slice(0, i + 1);
      status.textContent = '';
      status.appendChild(title);
      if (i === -1) return;
      const rest = html.slice(i + 2);
      if (asHtml) status.insertAdjacentHTML('beforeend', ' ' + rest);
      else status.appendChild(document.createTextNode(' ' + rest));
    };
    const hideStatus = () => {
      if (!status) return;
      status.textContent = '';
    };
    const setSending = (on) => {
      sending = on;
      if (submit) {
        submit.disabled = on;
        submit.classList.toggle('is-loading', on);
        if (on) submit.setAttribute('aria-busy', 'true');
        else submit.removeAttribute('aria-busy');
      }
      if (label) label.textContent = on ? MESSAGES.sending : labelDefault;
    };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;
      hideStatus();
      let firstBad = null;
      Object.keys(fields).forEach((key) => {
        fields[key].touched = true;
        if (!validate(key) && !firstBad) firstBad = fields[key].input;
      });
      if (firstBad) {
        form.dataset.state = 'idle';
        firstBad.focus();
        return;
      }

      const endpoint = (form.getAttribute('data-endpoint') || '').trim();
      if (!endpoint) {
        form.dataset.state = 'error';
        showStatus(MESSAGES.notConnected, true);
        if (status) status.focus();
        return;
      }

      const interestInput = $('input[name="interest"]', form);
      const payload = {
        name: fields.name.input.value.trim(),
        contact: fields.contact.input.value.trim(),
        interest: interestInput ? interestInput.value : '',
        consent: true,
        page: location.pathname
      };

      setSending(true);
      form.dataset.state = 'sending';
      const controller = new AbortController();
      let failed = false;
      const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        form.dataset.state = 'success';
        form.hidden = true;
        if (success) {
          success.hidden = false;
          success.focus();
        }
      } catch (err) {
        form.dataset.state = 'error';
        showStatus(MESSAGES.failed, false);
        failed = true;
      } finally {
        clearTimeout(timer);
        setSending(false);
        if (failed && status) status.focus();
      }
    });
  };

  /* 7. Окно согласия */
  const initConsent = () => {
    const dialog = $('#consent-dialog');
    const openers = $$('[data-consent-open]');
    if (!dialog || !openers.length) return;
    const native = typeof dialog.showModal === 'function';
    let opener = null;
    let locked = false;
    let downOnBackdrop = false;

    const release = () => {
      if (locked) {
        locked = false;
        unlockScroll();
      }
      dialog.classList.remove('is-open');
      if (opener) opener.focus();
    };

    const open = (btn) => {
      opener = btn;
      if (native) {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
        dialog.classList.add('is-open');
      }
      if (!locked) {
        locked = true;
        lockScroll();
      }
      const first = $(FOCUSABLE, dialog);
      if (first) first.focus();
    };

    const close = () => {
      if (native) {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute('open');
        release();
      }
    };

    openers.forEach((btn) => btn.addEventListener('click', () => open(btn)));
    $$('[data-consent-close]', dialog).forEach((el) => el.addEventListener('click', close));
    dialog.addEventListener('pointerdown', (e) => {
      downOnBackdrop = e.target === dialog;
    });
    dialog.addEventListener('click', (e) => {
      const ok = downOnBackdrop && e.target === dialog;
      downOnBackdrop = false;
      if (ok) close();
    });
    if (native) {
      dialog.addEventListener('close', release);
    } else {
      dialog.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        } else {
          trapFocus(dialog, e);
        }
      });
    }
  };

  const init = () => {
    initHero();
    initMenu();
    initCarousel();
    initFaq();
    initAnchors();
    initForm();
    initConsent();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
