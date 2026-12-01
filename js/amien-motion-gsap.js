/**
 * AMIEN Luxury Bottled Water — Stage 7 GSAP + ScrollTrigger Motion & Experience Controller
 * Coordinates:
 *  - Page entrance veil & top scroll-progress hairline
 *  - GSAP ScrollTrigger section entrances, staggered typography reveals & image parallax
 *  - Scroll-coupled 3D bottle rotation across Hero, Collection & Brand Statement stages
 *  - Interactive Collection expression/size/camera transitions (Still vs. Sparkling, 750 vs. 330 ML)
 *  - Interactive Purity 5-stage continuum, Lifestyle parallax & Concierge partnership form
 *  - Navigation ScrollSpy, smooth GSAP ScrollTo transitions & mobile drawer stagger
 *  - Cursor-tracking button specular sheen, restrained liquid ripples & prefers-reduced-motion compliance
 */

export const AMIEN_COLLECTION_SPECS = {
  still: {
    '750': {
      kicker: 'PLATINUM EDITION · 750 ML TABLE VESSEL',
      title: 'AMIEN Still — 750 ML',
      desc: 'Composed, velvety, and weightless on the palate. Encased in our flagship 750 ML architectural decanter with brushed Platinum Silver anodized closure and direct ceramic screen-printing, engineered to anchor fine dining tables.',
      volume: '750 ML (25.36 FL OZ)',
      height: '310.0 MM',
      diameter: 'Ø 74.0 – 76.0 MM',
      punt: '24.0 MM Extra-Flint',
      closure: 'Brushed Platinum (#C8CDD2)',
      setting: 'Fine Dining & Tasting Tables',
      selectVal: 'AMIEN Still — 750 ML Table Edition',
    },
    '330': {
      kicker: 'PLATINUM EDITION · 330 ML SUITE VESSEL',
      title: 'AMIEN Still — 330 ML',
      desc: 'Refined proportions tailored for bedside turndown, executive boardrooms, and private aviation cabins. Shares the identical optical clarity, reverse-taper geometry, and brushed Platinum Silver closure.',
      volume: '330 ML (11.16 FL OZ)',
      height: '238.0 MM',
      diameter: 'Ø 62.0 – 64.0 MM',
      punt: '19.0 MM Extra-Flint',
      closure: 'Brushed Platinum (#C8CDD2)',
      setting: 'Luxury Suites & Executive Rooms',
      selectVal: 'AMIEN Suite & Executive — 330 ML',
    },
  },
  sparkling: {
    '750': {
      kicker: 'SOFT CHAMPAGNE EDITION · 750 ML TABLE VESSEL',
      title: 'AMIEN Sparkling — 750 ML',
      desc: 'Fine, persistent micro-effervescence calibrated for haute gastronomy and celebratory hospitality. Distinguished by our brushed Soft Champagne anodized closure and warm champagne ceramic detailing.',
      volume: '750 ML (25.36 FL OZ)',
      height: '310.0 MM',
      diameter: 'Ø 74.0 – 76.0 MM',
      punt: '24.0 MM Extra-Flint',
      closure: 'Soft Champagne (#C6B38A)',
      setting: 'Sommelier Pairings & Celebrations',
      selectVal: 'AMIEN Sparkling — 750 ML Table Edition',
    },
    '330': {
      kicker: 'SOFT CHAMPAGNE EDITION · 330 ML SUITE VESSEL',
      title: 'AMIEN Sparkling — 330 ML',
      desc: 'Crisp effervescence in an intimate architectural silhouette. Designed for private lounges, VIP arrival rituals, and curated boutique hotel hospitality programs.',
      volume: '330 ML (11.16 FL OZ)',
      height: '238.0 MM',
      diameter: 'Ø 62.0 – 64.0 MM',
      punt: '19.0 MM Extra-Flint',
      closure: 'Soft Champagne (#C6B38A)',
      setting: 'Private Lounges & VIP Suites',
      selectVal: 'AMIEN Suite & Executive — 330 ML',
    },
  },
};

const AMIEN_LEGAL_COPY = {
  privacy: {
    title: 'Privacy Policy',
    paragraphs: [
      'AMIEN respects the privacy and discretion of every guest, hospitality partner, and private client engaging with our digital concierge.',
      'Information submitted through our partnership and private allocation forms—such as your name, role, establishment name, and contact details—is used solely to respond to your inquiry and facilitate requested communications.',
      'We do not sell, lease, or distribute client or trade partner information to unrelated third parties. You may request review, correction, or deletion of your correspondence at any time by writing to concierge@amienwater.com.',
    ],
  },
  terms: {
    title: 'Terms and Conditions',
    paragraphs: [
      'Welcome to the official digital presentation of AMIEN. By accessing this website, you agree to observe these terms governing the presentation of our brand identity, 3D product designs, and digital assets.',
      'All bespoke typography, custom AMIEN wordmark geometry, 3D bottle designs, fluid simulation imagery, and editorial copy remain the exclusive intellectual property of AMIEN.',
      'Hospitality allocations, distribution partnerships, and bespoke corporate supply agreements are subject to separate written confirmation with authorized AMIEN representatives.',
    ],
  },
};

const CHANNEL_PLACEHOLDERS = {
  Hospitality: 'Share details regarding your hotel, fine-dining program, table covers, or guest suite service requirements...',
  Distribution: 'Specify your distribution region, luxury hospitality portfolio, and preferred shipping volume...',
  'Corporate Partnerships': 'Describe your executive suites, boardroom hospitality, private aviation, or luxury retail salon program...',
  Retail: 'Tell us about your boutique, gourmet hall, or curated design showroom...',
  'General Enquiries': 'Share your bespoke event dates, private collection request, or press inquiry...',
};

export function initAMIENExperience() {
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isReducedMotion = reducedMotionQuery.matches;

  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  if (hasGSAP) {
    document.documentElement.classList.add('js-gsap');
    window.gsap.registerPlugin(window.ScrollTrigger);
    if (typeof window.ScrollToPlugin !== 'undefined') {
      window.gsap.registerPlugin(window.ScrollToPlugin);
    }
  }

  // ------------------------------------------------------------------------
  // 1. CLEAR ENTRANCE VEIL IMMEDIATELY ON READY
  // ------------------------------------------------------------------------
  const pageVeil = document.getElementById('amienPageVeil');
  if (pageVeil) {
    requestAnimationFrame(() => {
      pageVeil.classList.add('is-cleared');
    });
  }

  // ------------------------------------------------------------------------
  // 2. INITIALIZE HERO 3D + COLLECTION 3D + STATEMENT 3D STAGES
  // ------------------------------------------------------------------------
  const heroCanvas = document.getElementById('amienHeroCanvas');
  const heroFallback = document.getElementById('amienHeroFallback');
  const collectionCanvas = document.getElementById('amienCollectionCanvas');
  const collectionFallback = document.getElementById('collection3DFallback');
  const statementCanvas = document.getElementById('amienStatementCanvas');
  const statementFallback = document.getElementById('statement3DFallback');

  const hudPhaseName = document.getElementById('hudPhaseName');
  const hudProgressFill = document.getElementById('hudProgressFill');
  const hudProgressTrack = document.getElementById('hudProgressTrack');
  const hudPlayPauseBtn = document.getElementById('hudPlayPauseBtn');
  const hudReplayPourBtn = document.getElementById('hudReplayPourBtn');

  const params = new URLSearchParams(window.location.search);
  const forceFallback = params.get('fallback') === '1';

  let hero3D = null;
  let collection3D = null;
  let statement3D = null;

  function activateHeroFallback(reason) {
    console.info('AMIEN Hero Fallback Active:', reason);
    if (heroCanvas) heroCanvas.style.display = 'none';
    if (heroFallback) {
      heroFallback.classList.add('is-active');
      heroFallback.setAttribute('aria-hidden', 'false');
    }
    if (hudPhaseName) {
      hudPhaseName.textContent = 'STATIC LUXURY RENDER (FALLBACK)';
    }
    if (hudPlayPauseBtn) hudPlayPauseBtn.style.display = 'none';
    if (hudReplayPourBtn) hudReplayPourBtn.style.display = 'none';
  }

  function activateSectionFallbacks() {
    if (collectionCanvas) collectionCanvas.style.display = 'none';
    if (collectionFallback) collectionFallback.classList.add('is-active');
    if (statementCanvas) statementCanvas.style.display = 'none';
    if (statementFallback) statementFallback.classList.add('is-active');
  }

  function initSection3DStages(bottleData) {
    if (!bottleData) {
      activateSectionFallbacks();
      return;
    }

    if (collectionCanvas && typeof AMIENInteractiveBottleStage !== 'undefined') {
      collection3D = new AMIENInteractiveBottleStage(collectionCanvas, bottleData, {
        mode: 'collection',
        reducedMotion: isReducedMotion,
        onFallback: () => {
          collectionCanvas.style.display = 'none';
          if (collectionFallback) collectionFallback.classList.add('is-active');
        },
      });
    }

    if (statementCanvas && typeof AMIENInteractiveBottleStage !== 'undefined') {
      statement3D = new AMIENInteractiveBottleStage(statementCanvas, bottleData, {
        mode: 'statement',
        reducedMotion: isReducedMotion,
        onFallback: () => {
          statementCanvas.style.display = 'none';
          if (statementFallback) statementFallback.classList.add('is-active');
        },
      });
    }

    // Unified rAF loop for Collection & Statement 3D stages (renders only when visible)
    function tickSection3D(now) {
      if (collection3D) collection3D.updateAndRender(now);
      if (statement3D) statement3D.updateAndRender(now);
      requestAnimationFrame(tickSection3D);
    }
    requestAnimationFrame(tickSection3D);
  }

  if (forceFallback) {
    activateHeroFallback('Explicit fallback parameter requested');
    activateSectionFallbacks();
  } else if (heroCanvas && typeof AMIENHero3DExperience !== 'undefined') {
    hero3D = new AMIENHero3DExperience(heroCanvas, {
      onPhaseUpdate: (state) => {
        if (hudPhaseName) hudPhaseName.textContent = state.phaseTitle;
        if (hudProgressFill) hudProgressFill.style.width = `${(state.progress * 100).toFixed(1)}%`;
      },
      onAssetsLoaded: (bottleData) => {
        initSection3DStages(bottleData);
      },
      onFallbackRequired: (reason) => {
        activateHeroFallback(reason);
        // Attempt independent load for Section 2/5 if Hero failed only due to liquid shader or similar
        if (typeof loadAMIEN3DAssets !== 'undefined') {
          loadAMIEN3DAssets(
            './assets/3d/models/amien_bottle_hero_interactive.glb',
            './assets/3d/models/amien_liquid_typography_3d.glb'
          )
            .then(({ bottleData }) => initSection3DStages(bottleData))
            .catch(() => activateSectionFallbacks());
        } else {
          activateSectionFallbacks();
        }
      },
    });

    if (isReducedMotion) {
      hero3D.setReducedMotion(true);
      if (hudPlayPauseBtn) hudPlayPauseBtn.textContent = 'PLAY';
    } else {
      // Start at t = 2.2s so visitor sees bottle tilt & pour right after arrival
      hero3D.setTime(2.2);
    }
    hero3D.init();
  } else if (collectionCanvas && typeof AMIENInteractiveBottleStage !== 'undefined') {
    initSection3DStages({});
  } else if (statementCanvas && typeof loadAMIEN3DAssets !== 'undefined') {
    loadAMIEN3DAssets(
      './assets/3d/models/amien_bottle_hero_interactive.glb',
      './assets/3d/models/amien_liquid_typography_3d.glb'
    )
      .then(({ bottleData }) => initSection3DStages(bottleData))
      .catch(() => activateSectionFallbacks());
  }

  // Live OS Reduced-Motion Change Listener
  reducedMotionQuery.addEventListener('change', (e) => {
    isReducedMotion = e.matches;
    if (hero3D) hero3D.setReducedMotion(isReducedMotion);
    if (collection3D) collection3D.setReducedMotion(isReducedMotion);
    if (statement3D) statement3D.setReducedMotion(isReducedMotion);
    if (hudPlayPauseBtn && hero3D) {
      hudPlayPauseBtn.textContent = hero3D.isPlaying ? 'PAUSE' : 'PLAY';
    }
  });

  // Hero HUD Controls
  if (hudPlayPauseBtn) {
    hudPlayPauseBtn.addEventListener('click', () => {
      if (!hero3D) return;
      const playing = hero3D.togglePlay();
      hudPlayPauseBtn.textContent = playing ? 'PAUSE' : 'PLAY';
    });
  }

  if (hudReplayPourBtn) {
    hudReplayPourBtn.addEventListener('click', () => {
      if (!hero3D) return;
      hero3D.setTime(3.2);
      if (!hero3D.isPlaying) {
        hero3D.togglePlay();
        if (hudPlayPauseBtn) hudPlayPauseBtn.textContent = 'PAUSE';
      }
    });
  }

  if (hudProgressTrack) {
    hudProgressTrack.addEventListener('click', (e) => {
      if (!hero3D) return;
      const rect = hudProgressTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      hero3D.setTime(ratio * 12.0);
    });
  }

  // ------------------------------------------------------------------------
  // 3. NAVIGATION BAR, SCROLLSPY, MOBILE DRAWER & SMOOTH SECTION SCROLL
  // ------------------------------------------------------------------------
  const headerEl = document.getElementById('amienHeader');
  const mobileToggle = document.getElementById('mobileMenuToggle');
  const mobileDrawer = document.getElementById('mobileDrawer');
  const navLinks = Array.from(document.querySelectorAll('.amien-nav-link'));

  function setActiveNavSection(sectionId) {
    const mapped = sectionId === 'lifestyle' ? 'purity' : sectionId;
    navLinks.forEach((link) => {
      link.classList.toggle('is-active', link.dataset.navSection === mapped);
    });
  }

  function smoothScrollToTarget(targetSelector) {
    const targetEl = document.querySelector(targetSelector);
    if (!targetEl) return;

    if (hasGSAP && typeof window.ScrollToPlugin !== 'undefined' && !isReducedMotion) {
      window.gsap.to(window, {
        duration: 1.15,
        scrollTo: { y: targetEl, offsetY: 80 },
        ease: 'power3.inOut',
      });
    } else {
      const top = targetEl.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({
        top: Math.max(0, top),
        behavior: isReducedMotion ? 'auto' : 'smooth',
      });
    }
  }

  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const href = anchor.getAttribute('href');
      if (href && href.length > 1 && document.querySelector(href)) {
        e.preventDefault();
        smoothScrollToTarget(href);
      }
    });
  });

  // Scroll-aware header shrink & backdrop enhancement
  function updateHeaderScroll() {
    if (!headerEl) return;
    headerEl.classList.toggle('is-scrolled', window.scrollY > 36);
  }
  window.addEventListener('scroll', updateHeaderScroll, { passive: true });
  updateHeaderScroll();

  // Mobile Drawer with scroll-lock, staggered entrances & focus return
  function toggleMobileDrawer(forceState, restoreFocus = false) {
    if (!mobileToggle || !mobileDrawer) return;
    const wasOpen = mobileToggle.classList.contains('is-open');
    const isOpen = typeof forceState === 'boolean' ? forceState : !wasOpen;

    mobileToggle.classList.toggle('is-open', isOpen);
    mobileDrawer.classList.toggle('is-open', isOpen);
    document.body.classList.toggle('mobile-drawer-open', isOpen);
    mobileToggle.setAttribute('aria-expanded', String(isOpen));
    mobileDrawer.setAttribute('aria-hidden', String(!isOpen));

    const items = mobileDrawer.querySelectorAll('.amien-mobile-nav-list li, .amien-mobile-drawer .amien-btn');
    if (hasGSAP) {
      window.gsap.killTweensOf(items);
    }

    if (isOpen) {
      mobileDrawer.scrollTop = 0;
      const firstLink = mobileDrawer.querySelector('.amien-mobile-nav-link');
      if (firstLink) setTimeout(() => firstLink.focus({ preventScroll: true }), 120);
      if (hasGSAP && !isReducedMotion) {
        window.gsap.fromTo(
          items,
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.5, stagger: 0.055, ease: 'power3.out', delay: 0.08, clearProps: 'transform,opacity' }
        );
      } else if (hasGSAP) {
        window.gsap.set(items, { clearProps: 'transform,opacity' });
      }
    } else {
      if (hasGSAP) {
        window.gsap.set(items, { clearProps: 'transform,opacity' });
      }
      if (wasOpen && restoreFocus) {
        mobileToggle.focus({ preventScroll: true });
      }
    }
  }

  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener('click', () => toggleMobileDrawer());
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => toggleMobileDrawer(false));
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024 && mobileToggle.classList.contains('is-open')) {
        toggleMobileDrawer(false);
      }
    });
  }

  // ------------------------------------------------------------------------
  // 4. SECTION 2: THE COLLECTION INTERACTIVE 3D CONTROLS & DOSSIER SYNC
  // ------------------------------------------------------------------------
  let activeExpr = 'still';
  let activeSize = '750';

  const exprButtons = document.querySelectorAll('.expression-tab-btn');
  const sizeButtons = document.querySelectorAll('.size-pill-btn');
  const camButtons = document.querySelectorAll('.cam-preset-btn');

  const dossierEls = {
    kicker: document.getElementById('dossierKicker'),
    title: document.getElementById('dossierTitle'),
    desc: document.getElementById('dossierDesc'),
    volume: document.getElementById('specVolume'),
    height: document.getElementById('specHeight'),
    diameter: document.getElementById('specDiameter'),
    punt: document.getElementById('specPunt'),
    closure: document.getElementById('specClosure'),
    setting: document.getElementById('specSetting'),
  };
  const dossierPanel = document.querySelector('.collection-dossier-panel');
  const dossierInquireBtn = document.getElementById('dossierInquireBtn');
  const vesselInterestSelect = document.getElementById('vesselInterest');
  const collectionFallbackImg = document.getElementById('collectionFallbackImg');

  function updateCollectionDossier(animateTransition = true) {
    if (collectionFallbackImg) {
      if (activeExpr === 'sparkling') {
        collectionFallbackImg.src = './assets/images/product_sparkling_750.jpg';
        collectionFallbackImg.alt = `AMIEN Sparkling ${activeSize} ML Bottle`;
      } else {
        collectionFallbackImg.src = './assets/images/collection_still_platinum.jpg';
        collectionFallbackImg.alt = `AMIEN Still ${activeSize} ML Silver Platinum Bottle`;
      }
    }
    const spec = AMIEN_COLLECTION_SPECS[activeExpr][activeSize];
    if (!spec) return;

    const applyValues = () => {
      if (dossierEls.kicker) dossierEls.kicker.textContent = spec.kicker;
      if (dossierEls.title) dossierEls.title.textContent = spec.title;
      if (dossierEls.desc) dossierEls.desc.textContent = spec.desc;
      if (dossierEls.volume) dossierEls.volume.textContent = spec.volume;
      if (dossierEls.height) dossierEls.height.textContent = spec.height;
      if (dossierEls.diameter) dossierEls.diameter.textContent = spec.diameter;
      if (dossierEls.punt) dossierEls.punt.textContent = spec.punt;
      if (dossierEls.closure) dossierEls.closure.textContent = spec.closure;
      if (dossierEls.setting) dossierEls.setting.textContent = spec.setting;
    };

    if (animateTransition && hasGSAP && !isReducedMotion && dossierPanel) {
      const targets = [
        dossierEls.kicker,
        dossierEls.title,
        dossierEls.desc,
        ...dossierPanel.querySelectorAll('.dossier-spec-row'),
      ].filter(Boolean);

      window.gsap.to(targets, {
        opacity: 0,
        y: -6,
        duration: 0.18,
        ease: 'power2.in',
        onComplete: () => {
          applyValues();
          window.gsap.fromTo(
            targets,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.55, stagger: 0.035, ease: 'power3.out' }
          );
        },
      });
    } else {
      applyValues();
    }
  }

  function selectExpression(nextExpr, animateDossier = true) {
    if (!nextExpr || nextExpr === activeExpr) return;
    activeExpr = nextExpr;

    exprButtons.forEach((b) => {
      const match = b.dataset.expression === activeExpr;
      b.classList.toggle('is-active', match);
      b.setAttribute('aria-selected', String(match));
    });

    if (collection3D) collection3D.setExpression(activeExpr);
    updateCollectionDossier(animateDossier);
  }

  exprButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectExpression(btn.dataset.expression, true);
    });
  });

  // Scroll-linked transition inside #studio-3d: scrolling down moves Still (Platinum) -> Soft Champagne Closure
  const studioSection = document.getElementById('studio-3d');
  const pedestalEl = studioSection ? studioSection.querySelector('.collection-3d-pedestal') : null;
  if (studioSection && pedestalEl && exprButtons.length > 0) {
    let lastScrollExpr = 'still';
    let scrollCheckQueued = false;

    function syncExpressionOnScroll() {
      scrollCheckQueued = false;
      const vh = window.innerHeight || document.documentElement.clientHeight || 900;
      const pRect = pedestalEl.getBoundingClientRect();
      if (pRect.bottom < 80 || pRect.top > vh) return;

      if (lastScrollExpr === 'still' && pRect.top <= vh * 0.22) {
        lastScrollExpr = 'sparkling';
        selectExpression('sparkling', true);
      } else if (lastScrollExpr === 'sparkling' && pRect.top >= vh * 0.30) {
        lastScrollExpr = 'still';
        selectExpression('still', true);
      }
    }

    function queueExprScrollSync() {
      if (scrollCheckQueued) return;
      scrollCheckQueued = true;
      requestAnimationFrame(syncExpressionOnScroll);
    }

    window.addEventListener('scroll', queueExprScrollSync, { passive: true });
    window.addEventListener('resize', queueExprScrollSync, { passive: true });
  }

  sizeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextSize = btn.dataset.size;
      if (!nextSize || nextSize === activeSize) return;
      activeSize = nextSize;

      sizeButtons.forEach((b) => {
        const match = b.dataset.size === activeSize;
        b.classList.toggle('is-active', match);
        b.setAttribute('aria-pressed', String(match));
      });
      if (collection3D) collection3D.setVesselSize(activeSize);
      updateCollectionDossier(true);
    });
  });

  camButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cam = btn.dataset.cam;
      if (!cam) return;
      camButtons.forEach((b) => {
        const match = b.dataset.cam === cam;
        b.classList.toggle('is-active', match);
        b.setAttribute('aria-pressed', String(match));
      });
      if (collection3D) collection3D.setCameraPreset(cam);
    });
  });

  if (dossierInquireBtn && vesselInterestSelect) {
    dossierInquireBtn.addEventListener('click', () => {
      const spec = AMIEN_COLLECTION_SPECS[activeExpr][activeSize];
      if (spec && spec.selectVal) {
        vesselInterestSelect.value = spec.selectVal;
      }
    });
  }

  // ------------------------------------------------------------------------
  // 5. SECTION 3: THE PURITY PROCESS INTERACTIVE STEPPER
  // ------------------------------------------------------------------------
  const purityCards = Array.from(document.querySelectorAll('.purity-step-card'));
  function activatePurityCard(card) {
    if (!card) return;
    purityCards.forEach((c) => c.classList.remove('is-active'));
    card.classList.add('is-active');
  }
  purityCards.forEach((card) => {
    card.addEventListener('mouseenter', () => activatePurityCard(card));
    card.addEventListener('focus', () => activatePurityCard(card));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activatePurityCard(card);
      }
    });
    card.addEventListener('click', () => activatePurityCard(card));
  });

  // ------------------------------------------------------------------------
  // 6. SECTION 6: CONTACT & PARTNERSHIPS INTERACTIVE PATHWAYS & FORM
  // ------------------------------------------------------------------------
  const partnerCards = document.querySelectorAll('.partner-channel-card');
  const formPills = document.querySelectorAll('.inquiry-pill');
  const categoryInput = document.getElementById('selectedCategoryInput');
  const messageTextarea = document.getElementById('messageBody');
  const conciergeForm = document.getElementById('amienConciergeForm');
  const confirmationBox = document.getElementById('formConfirmationBox');
  const confirmationDetail = document.getElementById('formConfirmationDetail');
  const resetInquiryBtn = document.getElementById('resetInquiryBtn');

  function syncInquiryCategory(channel) {
    if (!channel) return;
    partnerCards.forEach((c) => c.classList.toggle('is-active', c.dataset.channel === channel));
    formPills.forEach((p) => p.classList.toggle('is-selected', p.dataset.pill === channel));
    if (categoryInput) categoryInput.value = channel;
    if (messageTextarea && CHANNEL_PLACEHOLDERS[channel]) {
      messageTextarea.placeholder = CHANNEL_PLACEHOLDERS[channel];
    }
  }

  partnerCards.forEach((card) => {
    card.addEventListener('click', () => {
      syncInquiryCategory(card.dataset.channel);
      const formCol = document.querySelector('.contact-form-col');
      if (window.innerWidth < 1024 && formCol) {
        smoothScrollToTarget('#amienConciergeForm');
      }
    });
  });

  formPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      syncInquiryCategory(pill.dataset.pill);
    });
  });

  if (conciergeForm) {
    const nameInput = document.getElementById('fullName');
    const emailInput = document.getElementById('emailAddr');
    const orgInput = document.getElementById('organization');

    // Clear inline error as user types
    [nameInput, emailInput, messageTextarea].forEach((el) => {
      if (!el) return;
      el.addEventListener('input', () => {
        const field = el.closest('.form-field');
        if (field) field.classList.remove('has-error');
      });
    });

    conciergeForm.addEventListener('submit', (e) => {
      e.preventDefault();
      let valid = true;

      const markError = (el, ok) => {
        const field = el && el.closest('.form-field');
        if (!field) return;
        field.classList.toggle('has-error', !ok);
        if (!ok) valid = false;
      };

      const nameVal = (nameInput?.value || '').trim();
      const emailVal = (emailInput?.value || '').trim();
      const msgVal = (messageTextarea?.value || '').trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);

      markError(nameInput, nameVal.length >= 2);
      markError(emailInput, emailOk);
      markError(messageTextarea, msgVal.length >= 8);

      if (!valid) return;

      const selectedCat = categoryInput?.value || 'Hospitality';
      const vesselVal = vesselInterestSelect?.value || 'Both Expressions (750 ML & 330 ML)';
      const orgVal = (orgInput?.value || '').trim();
      const orgPhrase = orgVal ? ` on behalf of ${orgVal}` : '';

      if (confirmationDetail) {
        confirmationDetail.textContent =
          `Thank you, ${nameVal}. Your ${selectedCat} inquiry${orgPhrase} regarding ${vesselVal} has been logged by our Private Concierge Desk.`;
      }

      if (hasGSAP && !isReducedMotion) {
        window.gsap.to(conciergeForm, {
          opacity: 0,
          y: -14,
          duration: 0.35,
          ease: 'power2.in',
          onComplete: () => {
            conciergeForm.style.display = 'none';
            confirmationBox.classList.add('is-visible');
            window.gsap.fromTo(
              confirmationBox,
              { opacity: 0, y: 18 },
              { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' }
            );
          },
        });
      } else {
        conciergeForm.style.display = 'none';
        confirmationBox.classList.add('is-visible');
      }
    });
  }

  if (resetInquiryBtn && conciergeForm && confirmationBox) {
    resetInquiryBtn.addEventListener('click', () => {
      conciergeForm.reset();
      syncInquiryCategory('Hospitality');
      confirmationBox.classList.remove('is-visible');
      conciergeForm.style.display = 'flex';
      if (hasGSAP && !isReducedMotion) {
        window.gsap.fromTo(
          conciergeForm,
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }
        );
      } else {
        conciergeForm.style.opacity = '1';
      }
    });
  }

  // ------------------------------------------------------------------------
  // 7. SECTION 7: LEGAL MODALS (PRIVACY POLICY & TERMS)
  // ------------------------------------------------------------------------
  const legalModal = document.getElementById('amienLegalModal');
  const legalDialog = legalModal?.querySelector('.amien-modal-dialog');
  const legalTitle = document.getElementById('amienModalTitle');
  const legalBody = document.getElementById('amienModalBody');
  const legalClose = document.getElementById('amienModalClose');

  let lastFocusedBeforeModal = null;

  function openLegalModal(type, triggerEl = null) {
    const doc = AMIEN_LEGAL_COPY[type];
    if (!doc || !legalModal) return;
    lastFocusedBeforeModal = triggerEl || document.activeElement;
    if (legalTitle) legalTitle.textContent = doc.title;
    if (legalBody) {
      legalBody.innerHTML = '';
      doc.paragraphs.forEach((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        legalBody.appendChild(p);
      });
    }
    legalModal.classList.add('is-open');
    legalModal.setAttribute('aria-hidden', 'false');
    if (legalClose) setTimeout(() => legalClose.focus({ preventScroll: true }), 60);

    if (hasGSAP && !isReducedMotion && legalDialog) {
      window.gsap.fromTo(
        legalDialog,
        { opacity: 0, y: 20, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out' }
      );
    }
  }

  function closeLegalModal() {
    if (!legalModal || !legalModal.classList.contains('is-open')) return;
    legalModal.classList.remove('is-open');
    legalModal.setAttribute('aria-hidden', 'true');
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus({ preventScroll: true });
      lastFocusedBeforeModal = null;
    }
  }

  document.querySelectorAll('.footer-legal-btn').forEach((btn) => {
    btn.addEventListener('click', () => openLegalModal(btn.dataset.modal, btn));
  });

  if (legalClose) legalClose.addEventListener('click', closeLegalModal);
  if (legalModal) {
    legalModal.addEventListener('click', (e) => {
      if (e.target === legalModal) closeLegalModal();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLegalModal();
      toggleMobileDrawer(false, true);
    }
  });

  // ------------------------------------------------------------------------
  // 8. CLEAN INTERACTIVE TRANSITIONS (CSS-HANDLED IN amien-components.css)
  // ------------------------------------------------------------------------

  // ------------------------------------------------------------------------
  // 9. GSAP + SCROLLTRIGGER CHOREOGRAPHY (WITH GRACEFUL FALLBACK)
  // ------------------------------------------------------------------------
  if (hasGSAP) {
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    const mm = gsap.matchMedia();

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // 9a. Scroll Progress Hairline across entire page
      const progressEl = document.getElementById('amienScrollProgress');
      if (progressEl) {
        gsap.to(progressEl, {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: document.body,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.2,
          },
        });
      }

      // 9b. Hero Editorial Subtle Parallax & Scroll-Coupled 3D Bottle Rotation
      const heroSection = document.getElementById('home');
      const heroEditorial = document.getElementById('heroEditorial');
      if (heroSection) {
        ScrollTrigger.create({
          trigger: heroSection,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.8,
          onUpdate: (self) => {
            if (hero3D) hero3D.setScrollProgress(self.progress);
          },
        });

        if (heroEditorial) {
          gsap.to(heroEditorial, {
            y: -44,
            opacity: 0.25,
            ease: 'none',
            scrollTrigger: {
              trigger: heroSection,
              start: '20% top',
              end: 'bottom top',
              scrub: 0.9,
            },
          });
        }
      }

      // 9c. Staggered Section Entrances & Hairline Draws across all page bands
      document.querySelectorAll('.amien-section, .amien-manifesto-band, .amien-panorama-caption-band, .amien-glacier-callout, .amien-concierge-banner, .amien-page-hero').forEach((sec) => {
        const reveals = Array.from(sec.querySelectorAll('.reveal-on-scroll')).filter(
          (el) => !el.classList.contains('section-hairline')
        );
        if (reveals.length > 0) {
          gsap.fromTo(
            reveals,
            { opacity: 0, y: 28 },
            {
              opacity: 1,
              y: 0,
              duration: 0.95,
              stagger: 0.10,
              ease: 'power3.out',
              clearProps: 'transform',
              scrollTrigger: {
                trigger: sec,
                start: 'top 78%',
                once: true,
              },
            }
          );
        }

        sec.querySelectorAll('.section-hairline').forEach((line) => {
          const isCentered = Boolean(line.closest('.collection-header'));
          gsap.fromTo(
            line,
            { opacity: 0, scaleX: 0 },
            {
              opacity: 1,
              scaleX: 1,
              transformOrigin: isCentered ? 'center center' : 'left center',
              duration: 1.0,
              ease: 'expo.out',
              scrollTrigger: {
                trigger: line,
                start: 'top 86%',
                once: true,
              },
            }
          );
        });
      });

      // 9d. Subtle Image Parallax (Section 1 Brand Story & Section 4 Luxury Lifestyle)
      const storyImg = document.querySelector('.amien-story-img');
      const storyFrame = document.querySelector('.amien-story-frame');
      if (storyImg && storyFrame) {
        gsap.fromTo(
          storyImg,
          { yPercent: -5 },
          {
            yPercent: 5,
            ease: 'none',
            scrollTrigger: {
              trigger: storyFrame,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1.1,
            },
          }
        );
      }

      document.querySelectorAll('.lifestyle-card').forEach((card) => {
        const img = card.querySelector('.lifestyle-card-media');
        if (!img) return;
        gsap.fromTo(
          img,
          { yPercent: -6 },
          {
            yPercent: 6,
            ease: 'none',
            scrollTrigger: {
              trigger: card,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 1.1,
            },
          }
        );
      });

      // 9e. 3D Bottle Rotation During Scrolling in Collection (#studio-3d / #collection) & Statement (#statement)
      const collectionSec = document.getElementById('studio-3d') || document.getElementById('collection');
      if (collectionSec) {
        ScrollTrigger.create({
          trigger: collectionSec,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8,
          onUpdate: (self) => {
            if (collection3D) collection3D.setScrollProgress(self.progress);
          },
        });
      }

      const statementSec = document.getElementById('statement');
      if (statementSec) {
        ScrollTrigger.create({
          trigger: statementSec,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.8,
          onUpdate: (self) => {
            if (statement3D) statement3D.setScrollProgress(self.progress);
          },
        });
      }

      // 9f. Active Navigation Section ScrollSpy (only when nav links target hash sections)
      if (navLinks.some((link) => Boolean(link.dataset.navSection))) {
        ['home', 'story', 'collection', 'purity', 'lifestyle', 'statement', 'contact'].forEach((id) => {
          const el = document.getElementById(id);
          if (!el) return;
          ScrollTrigger.create({
            trigger: el,
            start: 'top 45%',
            end: 'bottom 45%',
            onEnter: () => setActiveNavSection(id),
            onEnterBack: () => setActiveNavSection(id),
          });
        });
      }

      // 9g. Five-Stage Overlapping Sticky Deck Choreography (The Water page)
      if (purityCards.length > 1) {
        purityCards.forEach((card, index) => {
          ScrollTrigger.create({
            trigger: card,
            start: 'top 48%',
            onEnter: () => activatePurityCard(card),
            onLeaveBack: () => {
              if (index > 0) activatePurityCard(purityCards[index - 1]);
            },
          });

          const nextCard = purityCards[index + 1];
          if (nextCard) {
            const targetScale = 0.95 + index * 0.012;
            gsap.fromTo(
              card,
              { scale: 1, filter: 'brightness(1)' },
              {
                scale: targetScale,
                filter: 'brightness(0.92)',
                transformOrigin: 'top center',
                ease: 'none',
                scrollTrigger: {
                  trigger: nextCard,
                  start: 'top 92%',
                  end: () => {
                    const topPx = parseFloat(window.getComputedStyle(nextCard).top);
                    return `top ${Math.round(Number.isFinite(topPx) ? topPx : 112)}px`;
                  },
                  scrub: true,
                  invalidateOnRefresh: true,
                },
              }
            );
          }
        });
      }
    });

    // Reduced Motion: Ensure immediate crisp visibility without motion obstruction
    mm.add('(prefers-reduced-motion: reduce)', () => {
      document.querySelectorAll('.reveal-on-scroll').forEach((el) => {
        gsap.set(el, { opacity: 1, y: 0, clearProps: 'transform' });
      });
      purityCards.forEach((card) => {
        gsap.set(card, { clearProps: 'transform,filter' });
      });
    });
  } else if (typeof IntersectionObserver !== 'undefined') {
    // Offline / Non-GSAP Graceful Fallback (IntersectionObserver)
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll('.reveal-on-scroll').forEach((el) => io.observe(el));

    // ScrollSpy fallback (only when nav links target hash sections)
    if (navLinks.some((link) => Boolean(link.dataset.navSection))) {
      const spy = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting && entry.target.id) {
              setActiveNavSection(entry.target.id);
            }
          });
        },
        { threshold: 0.35 }
      );
      ['home', 'story', 'collection', 'purity', 'lifestyle', 'statement', 'contact'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) spy.observe(el);
      });
    }
  } else {
    document.querySelectorAll('.reveal-on-scroll').forEach((el) => el.classList.add('is-visible'));
  }

  // Subtle Hero Editorial Pointer Parallax on desktop (horizontal X so ScrollTrigger Y remains unobstructed)
  const heroEditorialEl = document.getElementById('heroEditorial');
  window.addEventListener('pointermove', (e) => {
    if (isReducedMotion || window.innerWidth < 1024 || !heroEditorialEl) return;
    const nx = (e.clientX / window.innerWidth) - 0.5;
    if (hasGSAP) {
      window.gsap.to(heroEditorialEl, {
        x: -nx * 10,
        duration: 0.85,
        ease: 'power2.out',
        overwrite: 'auto',
      });
    } else if (window.scrollY <= 120) {
      heroEditorialEl.style.transform = `translate3d(${(-nx * 10).toFixed(2)}px, 0, 0)`;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initAMIENExperience();
});
