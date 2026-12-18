/* Native navigation and progressive enhancements; the site works without JS. */
(() => {
  const root = document.documentElement;
  const body = document.body;
  const fallbackMenu = document.querySelector('.mobile-menu');
  const menuButton = document.querySelector('[data-menu-open]');
  const dialog = document.querySelector('#site-menu');
  const wideScreen = window.matchMedia('(min-width: 901px)');

  // Only the matching language edition inherits the current page's anchor.
  const routeKey = path => path.replace(/\/en(?=\/)/, '').replace(/\/$/, '/index.html');
  document.querySelectorAll('[data-language-switch]').forEach(link => {
    const originalHref = link.getAttribute('href');
    link.addEventListener('click', () => {
      const destination = new URL(originalHref, location.href);
      if (destination.origin === location.origin &&
          routeKey(destination.pathname) === routeKey(location.pathname)) {
        destination.hash = location.hash;
        link.href = destination.href;
      }
    });
  });

  if (menuButton && dialog && typeof dialog.showModal === 'function') {
    root.classList.add('js');
    menuButton.hidden = false;
    let scrollState = null;
    let opener = menuButton;

    const saveInline = (element, properties) => properties.map(property => [
      property, element.style.getPropertyValue(property),
      element.style.getPropertyPriority(property)
    ]);
    const restoreInline = (element, entries) => entries.forEach(([property, value, priority]) => {
      if (value) element.style.setProperty(property, value, priority);
      else element.style.removeProperty(property);
    });

    const lockScroll = () => {
      if (scrollState) return;
      scrollState = {
        x: window.scrollX,
        y: window.scrollY,
        body: saveInline(body, ['position', 'top', 'left', 'right', 'width', 'overflow', 'padding-right']),
        root: saveInline(root, ['overflow', 'scroll-behavior'])
      };
      const scrollbarWidth = window.innerWidth - root.clientWidth;
      const currentPadding = parseFloat(getComputedStyle(body).paddingRight) || 0;
      body.style.position = 'fixed';
      body.style.top = `${-scrollState.y}px`;
      body.style.left = `${-scrollState.x}px`;
      body.style.right = '0';
      body.style.width = '100%';
      body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
      root.style.overflow = 'hidden';
      root.classList.add('menu-is-open');
    };

    const unlockScroll = () => {
      if (!scrollState) return;
      const saved = scrollState;
      scrollState = null;
      restoreInline(body, saved.body);
      restoreInline(root, saved.root.filter(([property]) => property !== 'scroll-behavior'));
      root.style.scrollBehavior = 'auto';
      window.scrollTo(saved.x, saved.y);
      restoreInline(root, saved.root.filter(([property]) => property === 'scroll-behavior'));
      root.classList.remove('menu-is-open');
    };

    const closeMenu = (restoreFocus = true) => {
      if (!dialog.open) return;
      // Unlock before an anchor's default action so it can scroll to its target.
      unlockScroll();
      dialog.close();
      menuButton.setAttribute('aria-expanded', 'false');
      if (restoreFocus && opener && opener.isConnected && !wideScreen.matches) {
        opener.focus({ preventScroll: true });
      }
    };

    menuButton.addEventListener('click', () => {
      if (wideScreen.matches || dialog.open) return;
      opener = document.activeElement;
      lockScroll();
      dialog.showModal();
      menuButton.setAttribute('aria-expanded', 'true');
      dialog.querySelector('[data-menu-close]')?.focus({ preventScroll: true });
    });
    dialog.querySelectorAll('[data-menu-close]').forEach(button => {
      button.addEventListener('click', () => closeMenu());
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      closeMenu();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) return;
      const focusable = [...dialog.querySelectorAll(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
      )].filter(element => element.getClientRects().length && !element.closest('[inert]'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    });
    dialog.addEventListener('close', () => {
      // Also clean up if another caller closes the native dialog directly.
      unlockScroll();
      menuButton.setAttribute('aria-expanded', 'false');
    });
    dialog.querySelectorAll('a[href]').forEach(link => {
      link.addEventListener('click', () => closeMenu(false));
    });
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) closeMenu();
    });
    wideScreen.addEventListener('change', event => {
      if (event.matches) closeMenu(false);
    });
    window.addEventListener('pagehide', unlockScroll);
  } else if (fallbackMenu) {
    // Older browsers retain the native details menu and visible links.
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && fallbackMenu.open) {
        fallbackMenu.open = false;
        fallbackMenu.querySelector('summary')?.focus();
      }
    });
    document.addEventListener('click', event => {
      if (!fallbackMenu.contains(event.target)) fallbackMenu.open = false;
    });
    fallbackMenu.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => { fallbackMenu.open = false; });
    });
  }

  if (body.classList.contains('art-home') && 'IntersectionObserver' in window) {
    const header = document.querySelector('.site-header');
    const portfolio = document.querySelector('.portfolio-body');
    const cover = document.querySelector('.art-cover');
    let themeObserver;
    let resizeFrame;
    const observeHeaderTheme = () => {
      if (!header || !cover) return;
      themeObserver?.disconnect();
      // A narrow reading line detects the dark section even over a sticky cover.
      // Cache the boundary per viewport, rather than reacting to compact-header
      // height changes, which could otherwise make the theme oscillate.
      const boundary = Math.ceil(header.getBoundingClientRect().height);
      const bottomMargin = Math.max(0, window.innerHeight - boundary - 1);
      themeObserver = new IntersectionObserver(entries => {
        const entry = entries[0];
        const isDark = portfolio
          ? entry.boundingClientRect.top <= boundary
          : entry.boundingClientRect.bottom <= boundary;
        header.classList.toggle('is-over-portfolio', isDark);
        // A fully covered artwork must leave keyboard and assistive navigation.
        cover.inert = isDark;
      }, { rootMargin: `-${boundary}px 0px -${bottomMargin}px 0px`, threshold: 0 });
      themeObserver.observe(portfolio || cover);
    };
    observeHeaderTheme();
    window.addEventListener('resize', () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(observeHeaderTheme);
    }, { passive: true });

    const sectionLinks = [...document.querySelectorAll('a[data-nav-section]')];
    const sections = [...new Set(sectionLinks.map(link =>
      document.getElementById(link.dataset.navSection)
    ).filter(Boolean))];
    if (sections.length) {
      const visibleSections = new Map();
      const activeObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) visibleSections.set(entry.target.id, entry.boundingClientRect.top);
          else visibleSections.delete(entry.target.id);
        });
        const active = [...visibleSections.entries()].sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]))[0]?.[0];
        sectionLinks.forEach(link => {
          if (link.dataset.navSection === active) link.setAttribute('aria-current', 'location');
          else if (link.getAttribute('aria-current') === 'location') link.removeAttribute('aria-current');
        });
      }, { rootMargin: '-12% 0px -55% 0px', threshold: 0 });
      sections.forEach(section => activeObserver.observe(section));
    }
  }
})();

/* Accessible full-image preview, without replacing existing case links. */
(() => {
  if (!window.HTMLDialogElement || typeof HTMLDialogElement.prototype.showModal !== 'function') return;
  const en = document.documentElement.lang === 'en';
  const pictures = [...document.querySelectorAll('main figure > img, main figure > a > img, main figure picture > img')]
    .filter(img => !img.closest('a[href], .ai-story-avatar, .brand-card') && img.getAttribute('src'));
  if (!pictures.length) return;
  const modal = document.createElement('dialog');
  modal.className = 'portfolio-image-dialog';
  modal.setAttribute('aria-label', en ? 'Image preview' : 'Просмотр изображения');
  const close = document.createElement('button');
  close.type = 'button'; close.textContent = en ? 'Close ×' : 'Закрыть ×';
  const full = document.createElement('img');
  const caption = document.createElement('p');
  modal.append(close,full,caption); document.body.append(modal);
  let opener = null;
  close.addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
  modal.addEventListener('close', () => { full.removeAttribute('src'); opener?.focus({preventScroll:true}); });
  for (const img of pictures) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'portfolio-zoom-button';
    button.textContent = en ? 'View full image ' : 'Увеличить изображение ';
    button.addEventListener('click', () => {
      opener = button;
      full.alt = img.alt || '';
      full.src = img.currentSrc || img.src;
      caption.textContent = img.closest('figure')?.querySelector('figcaption')?.textContent || img.alt || '';
      modal.showModal(); close.focus();
    });
    img.closest('figure').append(button);
  }
})();




/* Silent video: tap the picture to expand; one separate play/pause control. */
(() => {
 const en=document.documentElement.lang==="en";
 const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
 const supported=typeof HTMLDialogElement!=="undefined"&&typeof HTMLDialogElement.prototype.showModal==="function";
 for(const player of document.querySelectorAll("[data-clean-player]")){
  const video=player.querySelector("video"),button=player.querySelector("[data-video-toggle]"),label=button.querySelector("[data-video-label]");
  let started=false, observer,placeholder=null,modal=null,closeButton=null;
  const sync=()=>{
   const state=video.ended?"replay":video.paused?"play":"pause";
   player.dataset.videoState=state;
   label.textContent=en?{play:"Play",pause:"Pause",replay:"Replay"}[state]:{play:"Смотреть",pause:"Пауза",replay:"Повторить"}[state];
   button.setAttribute("aria-label",en?{play:"Play video",pause:"Pause video",replay:"Replay video"}[state]:{play:"Воспроизвести видео",pause:"Приостановить видео",replay:"Повторить видео"}[state]);
  };
  const play=()=>{started=true;observer?.disconnect();video.muted=true;if(video.ended)video.currentTime=0;video.play().catch(sync)};
  const updateExpandLabel=(expanded)=>{
   video.setAttribute("aria-label",expanded?(en?"Close enlarged video":"Свернуть видео"):(en?"Expand video recording":"Увеличить запись видео"));
   video.setAttribute("aria-expanded",String(expanded));
  };
  const restore=()=>{
   if(!placeholder)return;
   const resume=!video.paused&&!video.ended;
   placeholder.replaceWith(player);placeholder=null;
   updateExpandLabel(false);
   if(resume&&video.paused)play();else sync();
   video.focus({preventScroll:true});
  };
  if(supported){
   modal=document.createElement("dialog");modal.className="portfolio-video-dialog";
   modal.setAttribute("aria-label",en?"Enlarged video recording":"Увеличенная запись интерфейса");
   closeButton=document.createElement("button");closeButton.type="button";closeButton.className="portfolio-video-close";closeButton.textContent=en?"Close":"Закрыть";
   modal.append(closeButton);document.body.append(modal);
   closeButton.addEventListener("click",()=>modal.close());
   modal.addEventListener("close",restore);
   modal.addEventListener("click",e=>{if(e.target===modal)modal.close()});
   video.tabIndex=0;video.setAttribute("role","button");video.setAttribute("aria-haspopup","dialog");updateExpandLabel(false);
  }
  const toggleExpand=()=>{
   if(!modal){video.paused||video.ended?play():video.pause();return}
   if(modal.open){modal.close();return}
   const bounds=player.getBoundingClientRect();
   placeholder=document.createElement("div");placeholder.className="video-player-placeholder";
   placeholder.style.width=bounds.width+"px";placeholder.style.height=bounds.height+"px";
   placeholder.setAttribute("aria-hidden","true");player.before(placeholder);
   started=true;observer?.disconnect();
   modal.append(player);
   try{modal.showModal()}catch(e){restore();return}
   updateExpandLabel(true);
   play();closeButton.focus({preventScroll:true});
  };
  button.hidden=false;
  button.addEventListener("click",()=>video.paused||video.ended?play():video.pause());
  video.addEventListener("click",e=>{e.stopPropagation();toggleExpand()});
  video.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();toggleExpand()}});
  for(const event of ["play","pause","ended","loadeddata","error"])video.addEventListener(event,sync);
  document.addEventListener("visibilitychange",()=>{if(document.hidden&&!video.paused)video.pause()});
  sync();
  if(!reduced&&"IntersectionObserver" in window){
   observer=new IntersectionObserver(items=>{if(items.some(e=>e.isIntersecting)&&!started)play()},{threshold:.6});observer.observe(video);
  }
 }
})();

// Load Web Analytics independently on the GitHub Pages portfolio only.
(() => {
  if (location.hostname !== 'gkkm8bm7rn-eng.github.io' ||
      !location.pathname.startsWith('/portfolio/') ||
      document.querySelector('script[data-cf-beacon]')) return;
  const beacon = document.createElement('script');
  beacon.async = true;
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  beacon.setAttribute('data-cf-beacon', JSON.stringify({ token: '59ed2c9fa549420491736b3635615cef' }));
  document.head.appendChild(beacon);
})();
