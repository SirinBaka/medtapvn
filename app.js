(function () {
  'use strict';

  const root = document.documentElement;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ----------------------------------------------------------------------
     1. Theme Switcher (Light mặc định, lưu localStorage, View Transitions API)
     ---------------------------------------------------------------------- */
  const THEME_KEY = 'medtap-theme';
  const themeToggle = document.getElementById('themeToggle');
  let activeThemeTransition = null;

  function saveTheme(theme) {
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  function syncThemeButton(theme) {
    if (!themeToggle) return;
    const isDark = theme === 'dark';
    themeToggle.setAttribute(
      'aria-label',
      isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'
    );
    themeToggle.setAttribute('aria-pressed', String(isDark));
  }

  function applyTheme(nextTheme) {
    root.setAttribute('data-theme', nextTheme);
    syncThemeButton(nextTheme);
    syncFeatureVideos();
  }

  function switchTheme(nextTheme) {
    const canTransition =
      typeof document.startViewTransition === 'function' && !prefersReducedMotion.matches;

    if (canTransition) {
      if (activeThemeTransition && typeof activeThemeTransition.skipTransition === 'function') {
        activeThemeTransition.skipTransition();
      }
      root.classList.add('theme-switching');
      const transition = document.startViewTransition(() => {
        applyTheme(nextTheme);
      });
      activeThemeTransition = transition;
      transition.finished.finally(() => {
        if (activeThemeTransition === transition) {
          activeThemeTransition = null;
          root.classList.remove('theme-switching');
        }
      });
      return;
    }

    root.classList.add('theme-switching');
    applyTheme(nextTheme);
    void root.offsetHeight;
    requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
  }

  syncThemeButton(root.getAttribute('data-theme') || 'light');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const current = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      saveTheme(next);
      switchTheme(next);
    });
  }

  /* ----------------------------------------------------------------------
     2. Header border-bottom khi cuộn > 12px
     ---------------------------------------------------------------------- */
  const topbar = document.getElementById('topbar');
  function syncTopbar() {
    if (!topbar) return;
    topbar.classList.toggle('is-scrolled', window.scrollY > 12);
  }
  syncTopbar();
  window.addEventListener('scroll', syncTopbar, { passive: true });

  /* ----------------------------------------------------------------------
     3. Hero Visual Card (4 nét vẽ tay cố định 4 góc + logo rung nhẹ & nhảy khi bấm)
     ---------------------------------------------------------------------- */
  const heroStage = document.getElementById('heroStage');
  const heroLogoBtn = document.getElementById('heroLogoBtn');
  let heroStageInView = true;

  function syncHeroStage() {
    if (!heroStage) return;
    heroStage.classList.toggle('is-in-view', heroStageInView && !document.hidden);
  }

  if (heroStage && 'IntersectionObserver' in window) {
    const heroStageObs = new IntersectionObserver(
      (entries) => {
        heroStageInView = entries[0].isIntersecting;
        syncHeroStage();
      },
      { threshold: 0.08 }
    );
    heroStageObs.observe(heroStage);
  }

  if (heroLogoBtn) {
    function triggerHeroLogoJump() {
      if (prefersReducedMotion.matches) return;
      heroLogoBtn.classList.remove('is-jumping');
      void heroLogoBtn.offsetWidth;
      heroLogoBtn.classList.add('is-jumping');
    }

    heroLogoBtn.addEventListener('click', triggerHeroLogoJump);
    heroLogoBtn.addEventListener('animationend', (event) => {
      if (event.animationName === 'hero-logo-jump') {
        heroLogoBtn.classList.remove('is-jumping');
      }
    });
  }

  /* ----------------------------------------------------------------------
     4. Floating Sticky CTA Dock (ẩn khi thấy #hero-cta, #closing-cta, #site-footer)
     ---------------------------------------------------------------------- */
  const heroCta = document.getElementById('hero-cta');
  const closingCta = document.getElementById('closing-cta');
  const siteFooter = document.getElementById('site-footer');
  const stickyCta = document.getElementById('stickyCta');
  const stickyLinks = stickyCta ? Array.from(stickyCta.querySelectorAll('a')) : [];
  let heroCtaPassed = false;
  let closingVisible = false;
  let footerVisible = false;

  function renderStickyCta() {
    if (!stickyCta) return;
    const show = heroCtaPassed && !closingVisible && !footerVisible;
    stickyCta.classList.toggle('is-visible', show);
    stickyCta.setAttribute('aria-hidden', String(!show));
    stickyLinks.forEach((link) => {
      link.setAttribute('tabindex', show ? '0' : '-1');
    });
  }

  if (stickyCta && heroCta && 'IntersectionObserver' in window) {
    const heroObs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        heroCtaPassed = !entry.isIntersecting && entry.boundingClientRect.bottom < 0;
        renderStickyCta();
      },
      { threshold: 0 }
    );
    heroObs.observe(heroCta);

    if (closingCta) {
      const closingObs = new IntersectionObserver(
        (entries) => {
          closingVisible = entries[0].isIntersecting;
          renderStickyCta();
        },
        { threshold: 0.05 }
      );
      closingObs.observe(closingCta);
    }

    if (siteFooter) {
      const footerObs = new IntersectionObserver(
        (entries) => {
          footerVisible = entries[0].isIntersecting;
          renderStickyCta();
        },
        { threshold: 0.02 }
      );
      footerObs.observe(siteFooter);
    }
  }

  /* ----------------------------------------------------------------------
     5. Video Remotion cho 4 hàng Tính năng (#features)
        - Chỉ play() video đúng theme hiện tại VÀ đang nằm trong khung nhìn
        - pause() toàn bộ video khác theme, ngoài khung nhìn, ẩn tab hoặc bật reduce motion
     ---------------------------------------------------------------------- */
  const featureVideoFrames = Array.from(document.querySelectorAll('.feature-video-frame')).map(
    (frame) => ({
      frame,
      lightVideo: frame.querySelector('.feature-video.is-light'),
      darkVideo: frame.querySelector('.feature-video.is-dark'),
      inView: false
    })
  );

  function pauseVideo(video) {
    if (video && !video.paused) {
      video.pause();
    }
  }

  function playVideo(video) {
    if (!video || !video.paused) return;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }

  function syncFeatureVideos() {
    if (featureVideoFrames.length === 0) return;
    const allowMotion = !prefersReducedMotion.matches && !document.hidden;
    const isDark = root.getAttribute('data-theme') === 'dark';

    featureVideoFrames.forEach((entry) => {
      const activeVideo = isDark ? entry.darkVideo : entry.lightVideo;
      const inactiveVideo = isDark ? entry.lightVideo : entry.darkVideo;

      pauseVideo(inactiveVideo);

      if (allowMotion && entry.inView) {
        playVideo(activeVideo);
      } else {
        pauseVideo(activeVideo);
      }
    });
  }

  // Tạm dừng ngay toàn bộ video lúc khởi tạo nếu khác theme / bật reduce motion / ngoài khung nhìn
  syncFeatureVideos();

  if ('IntersectionObserver' in window && featureVideoFrames.length > 0) {
    const videoObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((obsEntry) => {
          const item = featureVideoFrames.find((entry) => entry.frame === obsEntry.target);
          if (item) {
            item.inView = obsEntry.isIntersecting;
          }
        });
        syncFeatureVideos();
      },
      { threshold: 0.15 }
    );
    featureVideoFrames.forEach((item) => videoObs.observe(item.frame));
  } else {
    featureVideoFrames.forEach((item) => {
      item.inView = true;
    });
    syncFeatureVideos();
  }

  document.addEventListener('visibilitychange', () => {
    syncHeroStage();
    syncFeatureVideos();
  });

  /* ----------------------------------------------------------------------
     6. FAQ Accordion (mở / đóng mượt bằng grid-template-rows)
     ---------------------------------------------------------------------- */
  const faqTriggers = Array.from(document.querySelectorAll('.faq-trigger'));
  faqTriggers.forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const isOpen = trigger.getAttribute('aria-expanded') === 'true';
      const panelId = trigger.getAttribute('aria-controls');
      const panel = panelId ? document.getElementById(panelId) : null;

      faqTriggers.forEach((other) => {
        if (other !== trigger) {
          other.setAttribute('aria-expanded', 'false');
          const otherId = other.getAttribute('aria-controls');
          const otherPanel = otherId ? document.getElementById(otherId) : null;
          if (otherPanel) otherPanel.classList.remove('is-open');
        }
      });

      trigger.setAttribute('aria-expanded', String(!isOpen));
      if (panel) panel.classList.toggle('is-open', !isOpen);
    });
  });

  /* ----------------------------------------------------------------------
     7. Scroll Reveal 1 lần (IntersectionObserver, tôn trọng reduced-motion)
     ---------------------------------------------------------------------- */
  const revealEls = Array.from(document.querySelectorAll('[data-reveal]'));

  if (prefersReducedMotion.matches || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    revealEls.forEach((el) => revealObserver.observe(el));
  }

  prefersReducedMotion.addEventListener('change', (event) => {
    if (event.matches) {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
    syncHeroStage();
    syncFeatureVideos();
  });
})();
