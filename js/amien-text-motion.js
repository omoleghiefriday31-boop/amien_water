/**
 * AMIEN Homepage Typography Motion System
 * Lightweight 60 FPS CSS + IntersectionObserver controller for:
 *  - Staggered word-by-word spring bounce scroll reveals ([data-text-reveal="words"])
 *  - Soft fade-up entrance on kickers, subheads & product titles ([data-text-reveal="soft"])
 *  - Desktop fine-pointer hover & mobile touch tap feedback ([data-text-hover], marquees, links)
 * Strictly preserves reduced-motion preferences and causes zero layout shifts.
 */
(function () {
  'use strict';

  function splitElementWords(el) {
    if (el.dataset.wordsSplit === '1' || el.querySelector('.amien-word-inner')) {
      el.dataset.wordsSplit = '1';
      return;
    }

    const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!rawText) return;

    el.setAttribute('aria-label', rawText);
    const words = rawText.split(' ');
    const frag = document.createDocumentFragment();

    words.forEach((word, index) => {
      const hoverWrap = document.createElement('span');
      hoverWrap.className = 'amien-word-hover';
      hoverWrap.style.setProperty('--word-i', String(index));
      hoverWrap.setAttribute('aria-hidden', 'true');

      const inner = document.createElement('span');
      inner.className = 'amien-word-inner';
      inner.style.setProperty('--word-i', String(index));
      inner.textContent = word;

      hoverWrap.appendChild(inner);
      frag.appendChild(hoverWrap);

      if (index < words.length - 1) {
        frag.appendChild(document.createTextNode(' '));
      }
    });

    el.textContent = '';
    el.appendChild(frag);
    el.dataset.wordsSplit = '1';
  }

  function initHeroScrollTransition(prefersReduced) {
    const hero = document.querySelector('#home.amien-hero--scroll-sequence');
    if (!hero) return;

    const sticky = hero.querySelector('.amien-hero-sticky');
    const stageIntro = hero.querySelector('.amien-hero-stage-intro');
    const stageReveal = hero.querySelector('.amien-hero-stage-reveal');
    const header = document.getElementById('amienHeader');

    if (!sticky || !stageIntro || !stageReveal) return;

    document.documentElement.classList.add('js-text-motion');

    if (prefersReduced) {
      stageReveal.classList.add('is-revealed');
      return;
    }

    let rafPending = false;

    function applyProgress() {
      rafPending = false;
      const rect = hero.getBoundingClientRect();
      const navH = header ? header.getBoundingClientRect().height : 80;
      const travel = Math.max(hero.offsetHeight - sticky.offsetHeight - navH, 1);
      const scrolled = Math.max(0, -rect.top);
      const p = Math.min(1, Math.max(0, scrolled / travel));

      // Keep Chapter I at 100% crisp visibility at top, gliding gently out between p = 0.14 and 0.44
      const introOut = Math.min(1, Math.max(0, (p - 0.14) / 0.30));
      const introOpacity = (1 - introOut).toFixed(3);
      const introY = (-32 * introOut).toFixed(2) + 'px';

      // Chapter II remains hidden until scroll starts (p > 0.10), then expands smoothly to cover 100% hero
      const openU = Math.min(1, Math.max(0, (p - 0.12) / 0.46));
      const openSmooth = openU * openU * (3 - 2 * openU);
      const revealOpacity = p <= 0.10 ? '0' : Math.min(1, Math.max(0, (p - 0.10) / 0.20)).toFixed(3);
      const clipX = ((1 - openSmooth) * 12).toFixed(2) + '%';
      const clipY = ((1 - openSmooth) * 10).toFixed(2) + '%';
      const settle = Math.min(1, Math.max(0, (p - 0.58) / 0.42));
      const imgScale = (1.06 - 0.045 * openSmooth - 0.015 * settle).toFixed(4);

      hero.style.setProperty('--hero-intro-opacity', introOpacity);
      hero.style.setProperty('--hero-intro-y', introY);
      hero.style.setProperty('--hero-reveal-opacity', revealOpacity);
      hero.style.setProperty('--hero-clip-x', clipX);
      hero.style.setProperty('--hero-clip-y', clipY);
      hero.style.setProperty('--hero-blend-scale', imgScale);

      stageIntro.classList.toggle('is-dormant', p > 0.36);
      stageReveal.classList.toggle('is-active', p > 0.10);
      stageReveal.classList.toggle('is-revealed', p >= 0.34);
    }

    function scheduleUpdate() {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(applyProgress);
    }

    applyProgress();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('load', scheduleUpdate, { passive: true });
  }

  function initBackToHeroButton(prefersReduced) {
    const btn = document.getElementById('amienBackToHero');
    if (!btn) return;

    let ticking = false;

    function syncVisibility() {
      ticking = false;
      const threshold = Math.max((window.innerHeight || 720) * 0.45, 320);
      btn.classList.toggle('is-visible', window.scrollY > threshold);
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(syncVisibility);
    }

    btn.addEventListener('click', () => {
      if (prefersReduced) {
        window.scrollTo(0, 0);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    syncVisibility();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  function initTextAnimations() {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    initHeroScrollTransition(prefersReduced);
    initBackToHeroButton(prefersReduced);

    const wordRevealEls = Array.from(document.querySelectorAll('[data-text-reveal="words"]'));
    const softRevealEls = Array.from(document.querySelectorAll('[data-text-reveal="soft"]'));
    const allRevealEls = wordRevealEls.concat(softRevealEls);

    if (allRevealEls.length === 0) return;

    document.documentElement.classList.add('js-text-motion');

    wordRevealEls.forEach(splitElementWords);

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      allRevealEls.forEach((el) => el.classList.add('is-in-view'));
      return;
    }

    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in-view');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.14,
        rootMargin: '0px 0px -36px 0px',
      }
    );

    const vh = window.innerHeight || document.documentElement.clientHeight;
    allRevealEls.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.94 && rect.bottom > 0) {
        requestAnimationFrame(() => el.classList.add('is-in-view'));
      } else {
        revealObserver.observe(el);
      }
    });

    // Touch / tap interaction on coarse pointers without sticky hover
    const touchTargets = document.querySelectorAll(
      '[data-text-hover], .amien-product-card, .amien-text-link, .amien-marquee'
    );
    touchTargets.forEach((target) => {
      let tapTimer = null;
      target.addEventListener(
        'pointerdown',
        (e) => {
          if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
          if (tapTimer) clearTimeout(tapTimer);
          target.classList.add('is-tapped');
          tapTimer = setTimeout(() => {
            target.classList.remove('is-tapped');
          }, 480);
        },
        { passive: true }
      );
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTextAnimations);
  } else {
    initTextAnimations();
  }
})();

