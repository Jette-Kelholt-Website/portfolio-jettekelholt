/* =========================================================================
   JETTE KELHOLT - index.js
   Plain script (no modules), runs at the end of <body>, after Flickity.
   Sections run top to bottom on load, so state used at load time
   (e.g. scrollBeforeOpen) is declared before URL SYNC opens a shared link.

    1. SETUP                 breakpoint, theme color, --vh
    2. COVER & TITLE         each closed project's cover image and its vertical title
    3. CAROUSEL              Flickity setup, image orientation, re-measuring
    4. PINCH ZOOM            two-finger zoom on an open project's image (mobile)
    5. PAGE SCROLL LOCK      page frozen while a project is open
    6. OPEN / CLOSE PROJECT
    7. NAME & INDEX          name top left, Works button, index links
    8. NAV & BACK BUTTON
    9. KEYBOARD              arrows and Esc
   10. ABOUT                 studio image (mobile)
   11. NEWSLETTER            email field sizing
   12. URL SYNC              #project in the URL <-> open project
   13. INTRO                 first-load animation (see INTRO in index.css)
   ========================================================================= */


// -------------------------------------------------------------------------
// 1. SETUP - breakpoint, theme color, --vh
// -------------------------------------------------------------------------

var isMobile = window.matchMedia('(max-width: 768px)').matches;

// THEME COLOR
var themeColorMeta = document.querySelector('meta[name="theme-color"]');

var backgroundColor = getComputedStyle(document.documentElement).getPropertyValue('--color-background').trim();

if (themeColorMeta && backgroundColor) themeColorMeta.setAttribute('content', backgroundColor);

// IPHONE HEIGHT
function setViewportHeightUnit() {
    var vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty('--vh', vh + 'px');
    // 100vw counts a classic (Windows) scrollbar; clientWidth does not
    document.documentElement.style.setProperty('--vw', document.documentElement.clientWidth * 0.01 + 'px');
}

setViewportHeightUnit();

window.addEventListener('resize', setViewportHeightUnit, false);

window.addEventListener('orientationchange', setViewportHeightUnit, false);

if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', setViewportHeightUnit);
}

// IPHONE FIXED ELEMENTS - after the body scroll lock, iOS Safari can leave fixed
// elements at a stale offset when the toolbar resizes (seen on the name after
// closing the first project); toggling position makes it place them again
function refreshFixedElements() {
    document.querySelectorAll('.info, nav, .nav-close').forEach(function (el) {
        el.style.position = 'absolute';
        el.offsetHeight;
        el.style.position = '';
    });
}

if (isMobile) {
    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', function () {
            requestAnimationFrame(refreshFixedElements);
        });
    }
    window.addEventListener('scrollend', refreshFixedElements);
}


// -------------------------------------------------------------------------
// 2. COVER & TITLE - each closed project's cover image and its vertical title
// -------------------------------------------------------------------------

function moveTitleTo(titleDiv, img) {
    var figure = img.closest('figure');
    figure.parentNode.insertBefore(titleDiv, figure);
}

// MANUAL LAUNCHER FIGURE
function setStartingLauncher(project) {
    var cells = project.querySelectorAll('.carousel-cell');
    if (!cells.length) return;

    var number = parseInt(project.dataset.numberDesktop, 10);
    var index = number - 1;
    if (!(index >= 0 && index < cells.length)) index = 0;

    var titleDiv = project.querySelector('.vert-title');
    var title = titleDiv ? titleDiv.textContent.trim() : project.id;
    var targetImg = cells[index].querySelector('img');

    cells.forEach(function (cell) {
        var img = cell.querySelector('img');
        if (!img) return;
        var isLauncher = img === targetImg;
        img.classList.toggle('launcher', isLauncher);
        img.classList.toggle('hidden', !isLauncher);
        // the cover is the project's button: focusable, named, Enter/Space open it
        if (isLauncher) {
            img.setAttribute('tabindex', '0');
            img.setAttribute('role', 'button');
            img.setAttribute('aria-label', 'Open ' + title);
        } else {
            img.removeAttribute('tabindex');
            img.removeAttribute('role');
            img.removeAttribute('aria-label');
        }
    });

    if (titleDiv && targetImg) moveTitleTo(titleDiv, targetImg);
    placeTitle(project);
}

document.querySelectorAll('.project').forEach(setStartingLauncher);

// VERTICAL TITLE SIDE
function placeTitle(project) {
    var carousel = project.querySelector('.main-carousel');
    var title = project.querySelector('.vert-title');
    if (!carousel || !title) return;
    var cells = carousel.querySelectorAll('.carousel-cell');
    var gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--base-space')) || 0;
    var left = 0;
    for (var i = 0; i < cells.length; i++) {
        if (cells[i].contains(title)) {
            var fitsRight = left + cells[i].offsetWidth + gap + title.offsetWidth <= carousel.clientWidth;
            title.classList.toggle('is-left', !fitsRight);
            return;
        }
        left += cells[i].offsetWidth + parseFloat(getComputedStyle(cells[i]).marginRight || 0);
    }
}

function placeAllTitles() {
    document.querySelectorAll('.project').forEach(placeTitle);
}

document.querySelectorAll('.project').forEach(function (project) {
    project.querySelectorAll('.carousel-cell img').forEach(function (img) {
        if (!img.complete) img.addEventListener('load', function () {
            requestAnimationFrame(function () { placeTitle(project); });
        });
    });
});

window.addEventListener('load', placeAllTitles);

var placeTitlesFrame = null;

window.addEventListener('resize', function () {
    cancelAnimationFrame(placeTitlesFrame);
    placeTitlesFrame = requestAnimationFrame(placeAllTitles);
});


// -------------------------------------------------------------------------
// 3. CAROUSEL - Flickity setup, image orientation, re-measuring
// -------------------------------------------------------------------------

// STATIC CAROUSEL
function isCarouselStatic(flkty) {
    return flkty.slideableWidth <= flkty.size.innerWidth;
}

// IMAGE ORIENTATION CLASSIFICATION
function classifyOrientation(img) {
    function apply() {
        var isPortrait = img.naturalHeight > img.naturalWidth;
        img.classList.toggle('is-portrait', isPortrait);
        img.classList.toggle('is-landscape', !isPortrait);
    }

    if (img.complete && img.naturalWidth) {
        apply();
    } else {
        img.addEventListener('load', apply);
    }
}

document.querySelectorAll('.carousel-cell img').forEach(classifyOrientation);

// HIDDEN IMAGES - kept out of the first load by index.css. Desktop loads them
// once the page is in, so an open project shows them straight away; mobile
// opens at a bigger size and loads them then (see loadProjectImages)
if (!isMobile) window.addEventListener('load', function () {
    document.querySelectorAll('.project').forEach(function (project) {
        project.classList.add('is-loadable');
    });
});

// CELL ARIA - Flickity hides every cell but the selected one from screen
// readers, but each cover is a focusable button, so cells stay visible
Flickity.Cell.prototype.unselect = function () {
    this.element.classList.remove('is-selected');
};

document.querySelectorAll('.main-carousel').forEach(function (elem) {
    var flickityOptions = {
        cellAlign: 'left',
        contain: true,
        imagesLoaded: false,
        prevNextButtons: false,
        pageDots: false,
        wrapAround: true,
        draggable: false,
        accessibility: false,
        setGallerySize: false,
        adaptiveHeight: false
    };

    if (isMobile) {
        flickityOptions.selectedAttraction = 0.08;
        flickityOptions.friction = 0.6;
        flickityOptions.freeScroll = true;
        flickityOptions.percentPosition = false;
    }

    var flkty = new Flickity(elem, flickityOptions);
    elem.flkty = flkty;
    flkty.cells.forEach(function (cell) { cell.element.removeAttribute('aria-hidden'); });

    // Mobile positions cells in px, so any later change in a cell's width
    // (image decode, svh change, open/close) re-measures the strip
    if (isMobile && window.ResizeObserver) {
        var remeasureFrame = null;
        var cellObserver = new ResizeObserver(function () {
            cancelAnimationFrame(remeasureFrame);
            remeasureFrame = requestAnimationFrame(function () { remeasureCarousel(flkty); });
        });
        flkty.cells.forEach(function (cell) { cellObserver.observe(cell.element); });
    }

    // Desktop: click a half to go back or forward.
    // Mobile moves by swiping only: tapping a half was confusing.
    if (!isMobile) {
        var isLeftHalf = function (e) {
            return e.clientX < window.innerWidth / 2;
        };

        elem.addEventListener('click', function (e) {
            var project = elem.closest('.project');
            if (!project.classList.contains('is-open')) return;

            e.preventDefault();
            if (isCarouselStatic(flkty)) return;
            if (isLeftHalf(e)) {
                flkty.previous();
            } else {
                flkty.next();
            }
        }, true);

        elem.addEventListener('mousemove', function (e) {
            elem.classList.toggle('is-prev', isLeftHalf(e));
            elem.classList.toggle('is-static', isCarouselStatic(flkty));
        });
    }

});

// CAROUSEL CELL IMAGE HOVER
document.querySelectorAll('.carousel-cell img').forEach(function (img) {
    img.addEventListener('mouseenter', function () {
        var project = img.closest('.project');
        if (!project.classList.contains('is-open')) return;

        var carousel = img.closest('.main-carousel');
        var current = carousel.querySelector('.carousel-cell img:not(.hidden)');
        if (current && current !== img) current.classList.add('hidden');
        img.classList.remove('hidden');
    });
});

function remeasureCarousel(flkty) {
    if (!flkty.isAnimating && !flkty.isDragging) {
        flkty.resize();
        return;
    }
    flkty.getSize();
    flkty.positionCells();
    flkty._getWrapShiftCells();
    flkty.positionSlider();
}

function resizeCarouselAfterTransition(carousel) {
    if (!carousel || !carousel.flkty) return;
    var flkty = carousel.flkty;
    var settled = false;
    var fallback = setTimeout(resize, transitionMs('--transition-project') + 50);
    function resize() {
        if (settled) return;
        settled = true;
        clearTimeout(fallback);
        carousel.removeEventListener('transitionend', onTransitionEnd);
        if (flkty.isAnimating) flkty.once('settle', function () { flkty.resize(); });
        else flkty.resize();
    }
    function onTransitionEnd(e) {
        if (e.propertyName === 'height') resize();
    }
    carousel.addEventListener('transitionend', onTransitionEnd);

    if (isMobile) {
        (function follow() {
            if (settled) return;
            remeasureCarousel(flkty);
            requestAnimationFrame(follow);
        })();
    }
}

function setCarouselDraggable(carousel, draggable) {
    if (!isMobile || !carousel || !carousel.flkty) return;
    carousel.flkty.options.draggable = draggable;
    carousel.flkty.updateDraggable();
}


// -------------------------------------------------------------------------
// 4. PINCH ZOOM - two-finger zoom on an open project's image (mobile)
// -------------------------------------------------------------------------

// The image is copied into a fixed layer so the carousel viewport doesn't
// clip it, and springs back on release. Flickity's drag is held still meanwhile.
var pinch = null;

function touchDistance(a, b) {
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

function touchMidpoint(a, b) {
    return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
}

function startPinch(e) {
    var img = e.touches[0].target.closest('.carousel-cell img');
    if (!img || !img.closest('.project.is-open')) return;

    var rect = img.getBoundingClientRect();
    var layer = document.createElement('img');
    layer.className = 'pinch-zoom';
    layer.src = img.currentSrc || img.src;
    layer.alt = '';
    layer.style.left = rect.left + 'px';
    layer.style.top = rect.top + 'px';
    layer.style.width = rect.width + 'px';
    layer.style.height = rect.height + 'px';
    document.body.appendChild(layer);
    img.style.visibility = 'hidden';

    var mid = touchMidpoint(e.touches[0], e.touches[1]);
    pinch = {
        img: img,
        layer: layer,
        startDistance: touchDistance(e.touches[0], e.touches[1]),
        startMid: mid,
        // point of the image under the fingers, kept under them while zooming
        origin: { x: mid.x - rect.left, y: mid.y - rect.top }
    };
}

function movePinch(e) {
    var scale = Math.min(Math.max(touchDistance(e.touches[0], e.touches[1]) / pinch.startDistance, 1), 4);
    var mid = touchMidpoint(e.touches[0], e.touches[1]);
    var x = mid.x - pinch.startMid.x + pinch.origin.x * (1 - scale);
    var y = mid.y - pinch.startMid.y + pinch.origin.y * (1 - scale);
    pinch.layer.style.transform = 'translate(' + x + 'px, ' + y + 'px) scale(' + scale + ')';
}

function endPinch(e) {
    if (!pinch || e.touches.length) return;
    var ended = pinch;
    pinch = null;
    ended.layer.classList.add('is-releasing');
    ended.layer.style.transform = '';
    setTimeout(function () {
        ended.layer.remove();
        ended.img.style.visibility = '';
    }, transitionMs('--transition-fast'));
}

if (isMobile) {
    document.addEventListener('touchstart', function (e) {
        if (e.touches.length === 2 && !pinch) startPinch(e);
    }, { passive: true });

    document.addEventListener('touchmove', function (e) {
        if (!pinch) return;
        e.preventDefault();
        if (e.touches.length >= 2) movePinch(e);
    }, { passive: false });

    document.addEventListener('touchend', endPinch);
    document.addEventListener('touchcancel', endPinch);

    // iOS Safari would also zoom the whole page
    document.addEventListener('gesturestart', function (e) {
        if (pinch) e.preventDefault();
    });

    // Flickity follows the first finger from window; stop it here, one step earlier
    document.addEventListener('pointermove', function (e) {
        if (pinch) e.stopPropagation();
    }, true);
}


// -------------------------------------------------------------------------
// 5. PAGE SCROLL LOCK - page frozen while a project is open
// -------------------------------------------------------------------------

var lockedScrollY = 0;

// A --transition-* variable's duration in ms (see VARIABLES in index.css)
function transitionMs(name) {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) * 1000;
}

// SMOOTH SCROLL - native smooth scroll is too quick and its speed can't be set,
// so the page is eased over --transition-project with the same curve as the CSS
var scrollTweenFrame = null;

var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function easeSlow(t) {
    // cubic-bezier(0.84, 0, 0.4, 1): solve x(s) = t, return y(s)
    var lo = 0, hi = 1, s = t;
    for (var i = 0; i < 20; i++) {
        s = (lo + hi) / 2;
        var x = 3 * (1 - s) * (1 - s) * s * 0.84 + 3 * (1 - s) * s * s * 0.4 + s * s * s;
        if (x < t) lo = s; else hi = s;
    }
    return 3 * (1 - s) * s * s + s * s * s;
}

function stopScrollTween() {
    cancelAnimationFrame(scrollTweenFrame);
    scrollTweenFrame = null;
}

function scrollPageTo(top, instant) {
    stopScrollTween();
    if (instant || prefersReducedMotion.matches) {
        window.scrollTo({ top: top, behavior: 'instant' });
        return;
    }
    var from = window.scrollY;
    var duration = transitionMs('--transition-project');
    var start = null;
    (function step(now) {
        if (start === null) start = now;
        var t = Math.min((now - start) / duration, 1);
        window.scrollTo({ top: from + (top - from) * easeSlow(t), behavior: 'instant' });
        scrollTweenFrame = t < 1 ? requestAnimationFrame(step) : null;
        if (t === 1 && isMobile) refreshFixedElements();
    })(performance.now());
}

window.addEventListener('touchstart', stopScrollTween, { passive: true });
window.addEventListener('wheel', stopScrollTween, { passive: true });

function lockPageScroll() {
    lockedScrollY = window.scrollY;
    document.body.style.top = -lockedScrollY + 'px';
    document.body.classList.add('scroll-locked');
}

function unlockPageScroll() {
    if (!document.body.classList.contains('scroll-locked')) return;
    document.body.classList.remove('scroll-locked');
    document.body.style.top = '';
    window.scrollTo({ top: lockedScrollY, behavior: 'instant' });
}

function lockScrollAfterScroll(project) {
    var settled = false;
    var started = Date.now();
    var fallback = setTimeout(check, 700);
    function arrived() {
        return Math.abs(project.getBoundingClientRect().top) <= 1;
    }
    function check() {
        if (arrived() || Date.now() - started > 2000) {
            lock();
        } else {
            fallback = setTimeout(check, 100);
        }
    }
    function onScrollEnd() {
        if (arrived()) lock();
    }
    function lock() {
        if (settled) return;
        settled = true;
        clearTimeout(fallback);
        window.removeEventListener('scrollend', onScrollEnd);
        if (!document.querySelector('.project.is-open')) return;
        var offset = project.getBoundingClientRect().top;
        if (Math.abs(offset) > 1) window.scrollTo({ top: window.scrollY + offset, behavior: 'instant' });
        lockPageScroll();
    }
    window.addEventListener('scrollend', onScrollEnd);
}


// -------------------------------------------------------------------------
// 6. OPEN / CLOSE PROJECT
// -------------------------------------------------------------------------

var scrollBeforeOpen = null;

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// PROJECT IMAGES
function loadProjectImages(project) {
    project.classList.add('is-loadable');
    project.querySelectorAll('img').forEach(function (img) {
        if (img.dataset.sizesOpen) img.sizes = img.dataset.sizesOpen;
        img.loading = 'eager';
    });
}

// OPEN PROJECT
function openProject(project, opts) {
    opts = opts || {};
    if (project.classList.contains('is-open')) return;

    var switching = !!document.querySelector('.project.is-open');
    if (!switching) scrollBeforeOpen = window.scrollY;
    if (switching) closeProject({ fromHistory: true, instant: true });

    project.classList.add('is-open');
    document.body.classList.add('is-project-open');
    loadProjectImages(project);
    if (!opts.fromHistory) {
        if (switching) {
            history.replaceState(history.state, '', '#' + project.id);
        } else {
            history.pushState({ project: project.id }, '', '#' + project.id);
        }
    }
    scrollPageTo(window.scrollY + project.getBoundingClientRect().top, opts.instant);
    lockScrollAfterScroll(project);
    resizeCarouselAfterTransition(project.querySelector('.main-carousel'));
    setCarouselDraggable(project.querySelector('.main-carousel'), true);
}

document.addEventListener('click', function (e) {
    var launcher = e.target.closest('.launcher');
    if (!launcher) return;
    openProject(launcher.closest('.project'));
});

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var launcher = e.target.closest && e.target.closest('.launcher');
    if (!launcher || launcher.closest('.project.is-open')) return;
    e.preventDefault();
    openProject(launcher.closest('.project'));
});

// CLOSE PROJECT
function closeProject(opts) {
    opts = opts || {};
    var closedProject = document.querySelector('.project.is-open');

    if (closedProject) {
        if (!opts.fromHistory) history.replaceState(null, '', location.pathname + location.search);

        unlockPageScroll();

        if (!opts.instant && scrollBeforeOpen !== null) {
            scrollPageTo(scrollBeforeOpen);
            scrollBeforeOpen = null;
        }
    }

    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        if (opts.instant) {
            openProject.style.transition = 'none';
            openProject.classList.remove('is-open');
            openProject.offsetHeight;
            openProject.style.transition = '';
        } else {
            openProject.classList.remove('is-open');
        }
        resizeCarouselAfterTransition(openProject.querySelector('.main-carousel'));
        setCarouselDraggable(openProject.querySelector('.main-carousel'), false);

        try {
            var carousel = openProject.querySelector('.main-carousel');
            var flkty = carousel.flkty;
            if (flkty && isMobile) {
                flkty.select(0, false, true);
                setStartingLauncher(openProject);
            } else if (flkty && flkty.selectedIndex !== 0) {
                openProject.classList.add('is-closing');
                var closingProject = openProject;
                var reset = function () {
                    clearTimeout(fallback);
                    flkty.off('settle', reset);
                    setStartingLauncher(closingProject);
                    closingProject.classList.remove('is-closing');
                };
                var fallback = setTimeout(reset, 400);
                flkty.select(0);
            } else {
                setStartingLauncher(openProject);
            }
        } catch (err) {
            console.error('closeProject: failed to reset carousel', err);
        }
    });
    document.body.classList.remove('is-project-open');
    unlockPageScroll();
}

function requestClose() {
    if (history.state && history.state.project) {
        history.back();
    } else {
        closeProject();
    }
}


// -------------------------------------------------------------------------
// 7. NAME & INDEX - name top left, Works button, index links
// -------------------------------------------------------------------------

// INFO ON SCROLL
var infoEl = document.querySelector('.info');

function updateInfoOnScroll() {
    if (!infoEl) return;
    infoEl.classList.toggle('is-scrolled', window.scrollY > 0);
    if (window.scrollY <= 0) infoEl.classList.remove('is-name-held');
}

window.addEventListener('scroll', updateInfoOnScroll, { passive: true });

updateInfoOnScroll();

// INDEX TOGGLE
function setIndexOpen(open) {
    if (infoEl) infoEl.classList.toggle('is-index-open', open);
}

var btnWorksEl = document.getElementById('btnWorks');

if (btnWorksEl) btnWorksEl.addEventListener('click', function (e) {
    if (!infoEl) return;
    e.preventDefault();
    if (isAboutCoveringIndex()) {
        setIndexOpen(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
    }
    setIndexOpen(!infoEl.classList.contains('is-index-open'));
});

function isAboutCoveringIndex() {
    var about = document.getElementById('about');
    var index = document.getElementById('index');
    if (!about || !index) return false;
    return about.getBoundingClientRect().top < index.getBoundingClientRect().bottom;
}

// INDEX
document.querySelectorAll('.index a').forEach(function (link) {
    link.addEventListener('click', function (e) {
        var id = link.getAttribute('href').slice(1);
        var project = document.getElementById(id);
        if (!project || !project.classList.contains('project')) return;

        e.preventDefault();
        setIndexOpen(false);
        var box = project.getBoundingClientRect();
        var returnTo = Math.max(0, box.top + window.scrollY - (window.innerHeight - box.height) / 2);
        openProject(project);
        scrollBeforeOpen = returnTo;
    });
});

var introName = document.querySelector('.intro-name');

if (introName) introName.addEventListener('click', function () {
    if (!isMobile && infoEl && window.scrollY > 0) infoEl.classList.add('is-name-held');
    setIndexOpen(false);
    closeProject({ instant: true });
    history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo({ top: 0, behavior: 'smooth' });
});


// -------------------------------------------------------------------------
// 8. NAV & BACK BUTTON
// -------------------------------------------------------------------------

document.addEventListener('touchstart', function () { }, { passive: true });

document.getElementById('btnClose').addEventListener('click', function (e) {
    e.preventDefault();
    requestClose();
});

var btnAboutEl = document.getElementById('btnAbout');

if (btnAboutEl) btnAboutEl.addEventListener('click', function (e) {
    e.preventDefault();
    closeProject();
    var about = document.getElementById('about');
    if (!about) return;
    window.scrollTo({ top: about.getBoundingClientRect().top + window.scrollY, behavior: 'smooth' });
});


// -------------------------------------------------------------------------
// 9. KEYBOARD - arrows and Esc
// -------------------------------------------------------------------------

function isTyping(e) {
    return e.target.matches && e.target.matches('input, textarea, select, [contenteditable]');
}

function openNeighbourProject(current, step) {
    var projects = Array.prototype.slice.call(document.querySelectorAll('#works .project'));
    var target = projects[projects.indexOf(current) + step];
    if (target) openProject(target);
}

document.addEventListener('keydown', function (e) {
    var current = document.querySelector('#works .project.is-open');
    if (!current || isTyping(e)) return;

    if (e.key === 'Escape') {
        if (e.repeat) return;
        document.getElementById('btnClose').classList.add('is-pressed');
        requestClose();
        return;
    }

    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        var flkty = current.querySelector('.main-carousel').flkty;
        if (!flkty || isCarouselStatic(flkty)) return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') flkty.previous();
        else flkty.next();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (!e.repeat) openNeighbourProject(current, e.key === 'ArrowDown' ? 1 : -1);
    }
});

document.addEventListener('keyup', function (e) {
    if (e.key !== 'Escape') return;
    document.getElementById('btnClose').classList.remove('is-pressed');
});


// -------------------------------------------------------------------------
// 10. ABOUT - studio image (mobile)
// -------------------------------------------------------------------------

// ABOUT IMAGE (mobile)
var aboutFigure = document.querySelector('#about figure');

if (aboutFigure) {
    var aboutImg = aboutFigure.querySelector('img');
    aboutImg.addEventListener('click', function () {
        if (!isMobile) return;
        // full width once tapped, so it needs a bigger image (sizes set by tools/images.py)
        if (aboutImg.dataset.sizesOpen) aboutImg.sizes = aboutImg.dataset.sizesOpen;
        aboutFigure.classList.toggle('is-expanded');
    });
}


// -------------------------------------------------------------------------
// 11. NEWSLETTER - email field sizing
// -------------------------------------------------------------------------

var newsletterInput = document.querySelector('.newsletter input');

var supportsFieldSizing = window.CSS && CSS.supports('field-sizing', 'content');

if (newsletterInput) {
    var newsletterMirror = document.createElement('span');
    newsletterMirror.className = 'newsletter-mirror';
    newsletterMirror.setAttribute('aria-hidden', 'true');
    newsletterInput.after(newsletterMirror);

    var measureText = function (text) {
        newsletterMirror.textContent = text;
        return newsletterMirror.offsetWidth + 2;
    };

    var fitNewsletterInput = function () {
        var placeholderWidth = measureText(newsletterInput.placeholder);
        newsletterInput.style.setProperty('--fit-min-width', placeholderWidth + 'px');
        if (supportsFieldSizing) return;
        var valueWidth = newsletterInput.value ? measureText(newsletterInput.value) : 0;
        newsletterInput.style.setProperty('--fit-width', Math.max(placeholderWidth, valueWidth) + 'px');
    };

    if (!supportsFieldSizing) newsletterInput.addEventListener('input', fitNewsletterInput);
    fitNewsletterInput();
    if (document.fonts) document.fonts.ready.then(fitNewsletterInput);
}


// -------------------------------------------------------------------------
// 12. URL SYNC - #project in the URL <-> open project
// -------------------------------------------------------------------------

// URL <-> OPEN PROJECT
function syncWithUrl(isPageLoad) {
    var id = decodeURIComponent(location.hash.slice(1));
    var target = id ? document.getElementById(id) : null;

    if (target && target.classList.contains('project')) {
        openProject(target, { fromHistory: true, instant: isPageLoad });
    } else if (document.querySelector('.project.is-open')) {
        closeProject({ fromHistory: true });
    }
}

window.addEventListener('popstate', function () {
    syncWithUrl(false);
});

syncWithUrl(true);


// -------------------------------------------------------------------------
// 13. INTRO - first-load animation (see INTRO in index.css)
// -------------------------------------------------------------------------

(function () {
    var root = document.documentElement;
    if (!root.classList.contains('is-intro')) return;
    var name = document.querySelector('.intro-name');
    var works = document.getElementById('works');
    var firstProject = works && works.querySelector('.project');
    if (!name || !firstProject) {
        root.classList.remove('is-intro');
        return;
    }

    var NAME = 400;
    var LETTERS = 500;
    var STAGGER = 400;
    var PROJECT = 1000;
    var PROJECT_ALONE = 700;    // when only the first project is on screen: the move overlaps the end of its fade
    var MOVE = 1200;
    var TOP = 0.25;
    var GAP = 0.15;

    var projects = works.querySelectorAll('.project');

    window.scrollTo(0, 0);

    function place(el, transform) {
        el.style.transition = 'none';
        el.style.transform = transform;
        el.offsetHeight;
        el.style.transition = '';
    }

    function finish() {
        root.classList.remove('is-intro', 'intro-in', 'intro-letters', 'intro-nav');
        name.style.transform = '';
        works.style.transform = '';
        projects.forEach(function (project) { project.classList.remove('is-revealed'); });
    }

    var fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
    fontsReady.then(function () {
        var nameBox = name.getBoundingClientRect();
        var projectTop = firstProject.getBoundingClientRect().top;
        var dx = window.innerWidth / 2 - (nameBox.left + nameBox.width / 2);
        var nameY = window.innerHeight * TOP;
        var dy = nameY - (nameBox.top + nameBox.height / 2);
        var worksShift = nameY + nameBox.height / 2 + window.innerHeight * GAP - projectTop;

        place(name, 'translate(' + dx + 'px, ' + dy + 'px)');
        place(works, 'translateY(' + worksShift + 'px)');

        function reveal(from) {
            for (var i = from; i < projects.length; i++) projects[i].classList.add('is-revealed');
        }

        // The next projects only get their own beat when they're on screen
        // (mobile); otherwise (desktop) it would be a pause with nothing to see,
        // so they fade in as everything moves up
        var nextOnScreen = projects.length > 1 && projects[1].getBoundingClientRect().top < window.innerHeight;
        var projectsAt = NAME;
        var moveAt = projectsAt + (nextOnScreen ? STAGGER + PROJECT : PROJECT_ALONE);
        root.classList.add('intro-in');
        setTimeout(function () { root.classList.add('intro-letters'); }, NAME);
        setTimeout(function () { projects[0].classList.add('is-revealed'); }, projectsAt);
        setTimeout(function () { reveal(1); }, nextOnScreen ? projectsAt + STAGGER : moveAt);
        setTimeout(function () {
            name.style.transform = 'translate(0, 0)';
            works.style.transform = 'translateY(0)';
            root.classList.add('intro-nav');
        }, moveAt);
        setTimeout(finish, moveAt + MOVE);
    });
})();
