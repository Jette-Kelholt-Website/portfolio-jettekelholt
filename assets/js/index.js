console.log('working good...')

var isMobile = window.matchMedia('(max-width: 768px)').matches;


// THEME COLOR - browser bar matches --color-background, so changing the
// color in index.css is enough (the value in index.html is the no-JS fallback)
var themeColorMeta = document.querySelector('meta[name="theme-color"]');
var backgroundColor = getComputedStyle(document.documentElement).getPropertyValue('--color-background').trim();
if (themeColorMeta && backgroundColor) themeColorMeta.setAttribute('content', backgroundColor);


// IPHONE HEIGHT
// Mobile browsers resize their address bar without updating the CSS vh
// unit to match, so 100vh doesn't track the real visible viewport there -
// --vh is 1% of the actual innerHeight instead; CSS uses calc(var(--vh) * N)
// in place of Nvh anywhere that needs to stay accurate on mobile.
function setViewportHeightUnit() {
    var vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty('--vh', vh + 'px');
}
setViewportHeightUnit();
window.addEventListener('resize', setViewportHeightUnit, false);
window.addEventListener('orientationchange', setViewportHeightUnit, false);

// Mobile browsers also resize the address bar mid-scroll (not just on an
// actual window resize), which plain 'resize' can miss - --vh then stays
// locked to the taller-chrome value, so sections sized off it (e.g. #about)
// render shorter than the real viewport and can scroll out of view before
// the page visually reaches bottom. visualViewport's own resize event fires
// exactly when that chrome changes, without the cost of a 'scroll' listener.
if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', setViewportHeightUnit);
}


// .vert-title sits in the launcher's .carousel-cell, right before its
// <figure> (the cell is a flex row, so it shows up beside the image).
function moveTitleTo(titleDiv, img) {
    var figure = img.closest('figure');
    figure.parentNode.insertBefore(titleDiv, figure);
}


// STATIC CAROUSEL
// A project with only a few images can fit them all on screen at once -
// then there's nothing to slide to, so clicks and arrow keys leave it put
// (and .is-static drops the arrow cursor, see CSS). Checked on use rather
// than once, since cell widths only settle after the images load.
function isCarouselStatic(flkty) {
    return flkty.slideableWidth <= flkty.size.innerWidth;
}


// MANUAL LAUNCHER FIGURE
// Which carousel-cell figure acts as each project's closed-state cover is
// set by hand via data-number-desktop on the .project div (1 = 1st figure,
// 2 = 2nd, 3 = 3rd, ...). Mobile has its own markup (#works-mob), so desktop
// is the only breakpoint this applies to. This is the sole source of truth for .launcher/
// .hidden on load - any launcher/hidden classes already in the markup are
// overwritten here, so cells can be freely reordered/swapped in the HTML
// without also having to move those classes by hand. Also re-run on close
// (see closeProject) to put the project back exactly as it started.
function setStartingLauncher(project) {
    var cells = project.querySelectorAll('.carousel-cell');
    if (!cells.length) return;

    var number = parseInt(project.dataset.numberDesktop, 10);
    var index = number - 1;
    if (!(index >= 0 && index < cells.length)) index = 0;

    var titleDiv = project.querySelector('.vert-title');
    var targetImg = cells[index].querySelector('img');

    cells.forEach(function (cell) {
        var img = cell.querySelector('img');
        if (!img) return;
        img.classList.toggle('launcher', img === targetImg);
        img.classList.toggle('hidden', img !== targetImg);
    });

    if (titleDiv && targetImg) moveTitleTo(titleDiv, targetImg);
}

document.querySelectorAll('.project').forEach(setStartingLauncher);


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

document.querySelectorAll('.carousel-cell img, .carousel-cell-mob img').forEach(classifyOrientation);


// Cells are sized by height (fixed CSS container height, auto width per
// image's aspect ratio) for the filmstrip look, on desktop and mobile alike -
// so Flickity must NOT size the container itself (setGallerySize /
// adaptiveHeight off), or it would pin the height and the images couldn't
// grow when a project opens (see --h-project-open in mobile.css).
document.querySelectorAll('.main-carousel').forEach(function (elem) {
    var flickityOptions = {
        cellAlign: 'left',
        contain: true,
        imagesLoaded: true,
        prevNextButtons: false,
        pageDots: true,
        wrapAround: true,
        // Starts off for everyone: a closed project is just a cover figure,
        // not a carousel to swipe through yet. Mobile turns this on only for
        // the currently open project (see setCarouselDraggable) since it has
        // no hover affordance like desktop's click-to-advance.
        draggable: false,
        // Arrow keys are handled page-wide for the open project instead (see
        // KEYBOARD below) - Flickity's own only work while it has focus.
        accessibility: false,
        setGallerySize: false,
        adaptiveHeight: false
    };

    if (isMobile) {
        // Flickity's slide-to-slide motion is physics-based, not a fixed
        // duration - these are its own defaults (0.025 / 0.28), raised so
        // mobile's snap to the next/dragged-to slide feels quicker. Desktop
        // is left out entirely (not just unset) to keep Flickity's own feel.
        flickityOptions.selectedAttraction = 0.08;
        flickityOptions.friction = 0.6;
        // Dragging glides and stops wherever it's let go instead of snapping
        // to the next cell, so a wide image can be panned across in full.
        flickityOptions.freeScroll = true;
        // Whole-pixel positions instead of percentages: percent values land
        // cells on sub-pixel offsets that round differently every frame as
        // the strip moves, so the gaps between images flickered 5-7px.
        flickityOptions.percentPosition = false;
    }

    var flkty = new Flickity(elem, flickityOptions);
    elem.flkty = flkty;

    // Open carousel: click on the left half of the screen goes back, right
    // half goes forward. .is-prev flips the cursor arrow to match (see CSS).
    function isLeftHalf(e) {
        return e.clientX < window.innerWidth / 2;
    }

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

});


// MOBILE WORKS CAROUSELS
document.querySelectorAll('.carousel-mob').forEach(function (elem) {
    var flkty = new Flickity(elem, {
        wrapAround: true,
        pageDots: false,
        contain: true,
        draggable: true,
        imagesLoaded: true,
        prevNextButtons: true,
        // Flickity's default (3px) locks in a horizontal drag almost
        // immediately, so a mostly-vertical swipe intended as page scroll
        // still gets read as a carousel drag. Raising this gives Flickity
        // more room to tell the two gestures apart before committing.
        dragThreshold: 30,

    });

    // A real drag scrolls its project to the top straight away (see the
    // click listener below for a plain tap, which never fires this).
    flkty.on('dragStart', function () {
        elem.closest('.project-mob').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
});

// Clicking anywhere on a mobile project scrolls it to the top of the
// viewport, like following an anchor link.
document.querySelectorAll('.project-mob').forEach(function (project) {
    project.addEventListener('click', function () {
        project.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
});


// CAROUSEL CELL IMAGE HOVER
// .hover-reveal images are a closed-state-only decoration (see CSS) and take
// no part in the open carousel's reveal state, so they're excluded here.
document.querySelectorAll('.carousel-cell img:not(.hover-reveal)').forEach(function (img) {
    img.addEventListener('mouseenter', function () {
        var project = img.closest('.project');
        if (!project.classList.contains('is-open')) return;

        var carousel = img.closest('.main-carousel');
        var current = carousel.querySelector('.carousel-cell img:not(.hidden):not(.hover-reveal)');
        if (current && current !== img) current.classList.add('hidden');
        img.classList.remove('hidden');
    });
});


// Flickity computes each cell's position (as a transform offset) from the
// cell widths at init/last resize() call - it has no idea our CSS height
// transition (.main-carousel / .project) is reshaping cells underneath it
// (cell width tracks image aspect ratio at the current height), so its
// cached offsets go stale mid-transition and cells appear to overflow/
// misalign until something tells Flickity to recompute. Do that once our
// own height transition actually finishes (with a timeout fallback in case
// transitionend doesn't fire, e.g. reduced-motion setups with no transition).
// Flickity's own resize() is a no-op while the carousel is moving (a
// free-scroll glide, the slide back on close), which left stale cell
// positions = wrong gaps between images. Mid-move, run the same re-measure
// steps resize() uses but keep the current position instead of re-selecting.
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
    var fallback = setTimeout(resize, 850);
    function resize() {
        if (settled) return;
        settled = true;
        clearTimeout(fallback);
        carousel.removeEventListener('transitionend', onTransitionEnd);
        // resize() is a no-op while Flickity is mid-slide (e.g. the slide back
        // to the first image on close) - catch up once it settles.
        if (flkty.isAnimating) flkty.once('settle', function () { flkty.resize(); });
        else flkty.resize();
    }
    function onTransitionEnd(e) {
        if (e.propertyName === 'height') resize();
    }
    carousel.addEventListener('transitionend', onTransitionEnd);

    // Mobile: the open height differs from the closed one (see mobile.css),
    // so cell widths change throughout the transition - re-measure every
    // frame until it ends, so cells never overlap mid-animation.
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


// body.scroll-locked pins <body> with position:fixed (see index.css) rather
// than relying on overflow:hidden alone, which iOS Safari still lets you
// scroll/rubber-band past. Fixed positioning needs `top` set to minus the
// scroll position at lock time so the page doesn't jump, and that position
// restored on unlock.
var lockedScrollY = 0;

function lockPageScroll() {
    lockedScrollY = window.scrollY;
    document.body.style.top = -lockedScrollY + 'px';
    document.body.classList.add('scroll-locked');
}

function unlockPageScroll() {
    if (!document.body.classList.contains('scroll-locked')) return;
    document.body.classList.remove('scroll-locked');
    document.body.style.top = '';
    // Removing position:fixed drops the real scroll position to wherever
    // the browser resets it (usually 0), which would otherwise flash before
    // closeProject's own smooth scroll-to-target runs - jump back instantly
    // (bypassing the global smooth scroll-behavior) so that never shows.
    window.scrollTo({ top: lockedScrollY, behavior: 'instant' });
}

// Locking immediately would cancel the open scroll animation below outright
// (see index.css comment on body.scroll-locked) - wait for it to actually
// settle first (via 'scrollend', with a timeout fallback for browsers that
// don't support it).
// Only a scroll that actually brought the project to the top counts: when
// switching projects, unlockPageScroll's instant jump fires its own
// 'scrollend' right after this starts listening, which would otherwise lock
// the page and cancel the smooth scroll before it even begins.
function lockScrollAfterScroll(project) {
    var settled = false;
    var started = Date.now();
    var fallback = setTimeout(check, 700);
    function arrived() {
        return Math.abs(project.getBoundingClientRect().top) <= 1;
    }
    // Fallback: keep waiting while the scroll is still on its way, but give
    // up after 2s (e.g. a project near the bottom that can't reach the top).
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
        // Closed again (e.g. browser Back) before the scroll settled.
        if (!document.querySelector('.project.is-open')) return;
        // Snap the last few px if the smooth scroll stopped short (iOS: the
        // address bar resizing mid-scroll shifts the target), so the project
        // is locked exactly at the top of the screen.
        var offset = project.getBoundingClientRect().top;
        if (Math.abs(offset) > 1) window.scrollTo({ top: window.scrollY + offset, behavior: 'instant' });
        lockPageScroll();
    }
    window.addEventListener('scrollend', onScrollEnd);
}

// Page scroll position from just before a project opened (see openProject),
// restored on close.
var scrollBeforeOpen = null;

// PROJECT OPEN BUTON
// opts.fromHistory: the URL already says #id (browser Back/Forward or a
// shared link), so don't push another history entry.
// opts.instant: jump straight there instead of the smooth scroll.
function openProject(project, opts) {
    opts = opts || {};
    // .launcher stays on the cover image inside an already-open carousel
    // too, so without this guard
    // clicking that image re-runs the whole open sequence - re-scrolling,
    // re-locking - on top of the separate listener already advancing the
    // carousel via flkty.next() for that same click.
    if (project.classList.contains('is-open')) return;

    // Another project open (e.g. via the index) - close it properly first,
    // which also unlocks the page so the scroll below can happen. Instantly,
    // so its height is already back to closed when scrollIntoView measures
    // where this project is - otherwise a project above this one would still
    // be shrinking and the scroll would overshoot.
    var switching = !!document.querySelector('.project.is-open');
    // Remember where the page was, so closing can scroll back there. When
    // switching, keep the position from before the first project opened.
    if (!switching) scrollBeforeOpen = window.scrollY;
    if (switching) closeProject({ fromHistory: true, instant: true });

    project.classList.add('is-open');
    // { project } marks entries this script pushed, so closing can step
    // back through them (see requestClose) instead of leaving them behind.
    // Switching straight from one open project to another replaces the entry
    // (keeping its state) so Back/Close never lands on the previous project.
    if (!opts.fromHistory) {
        if (switching) {
            history.replaceState(history.state, '', '#' + project.id);
        } else {
            history.pushState({ project: project.id }, '', '#' + project.id);
        }
    }
    project.scrollIntoView({ block: 'start', behavior: opts.instant ? 'instant' : 'smooth' });
    lockScrollAfterScroll(project);
    resizeCarouselAfterTransition(project.querySelector('.main-carousel'));
    setCarouselDraggable(project.querySelector('.main-carousel'), true);
}

// .launcher is re-assigned on close (see setStartingLauncher), so these are
// delegated from document instead of bound to a fixed set of elements.
document.addEventListener('click', function (e) {
    var launcher = e.target.closest('.launcher');
    if (!launcher) return;
    openProject(launcher.closest('.project'));
});

// INDEX VISIBILITY - fades out as soon as the page scrolls, back at the very
// top (desktop only - mobile doesn't show the index at all).
var indexEl = document.getElementById('index');
function updateIndexVisibility() {
    if (!indexEl || isMobile) return;
    indexEl.classList.toggle('is-scrolled', window.scrollY > 0);
}
window.addEventListener('scroll', updateIndexVisibility, { passive: true });
updateIndexVisibility();

// INDEX - each project link's href is its project's #id. Mobile has its own
// markup (#works-mob, no open state), so there it just scrolls to the -mob copy.
// Other links in the index (About, Works) are left as plain anchors.
document.querySelectorAll('.index a').forEach(function (link) {
    link.addEventListener('click', function (e) {
        var id = link.getAttribute('href').slice(1);
        var project = document.getElementById(id);
        if (!project || !project.classList.contains('project')) return;

        e.preventDefault();
        if (isMobile) {
            var projectMob = document.getElementById(id + '-mob');
            if (projectMob) projectMob.scrollIntoView({ block: 'start', behavior: 'smooth' });
            return;
        }
        openProject(project);
    });
});

// CUSTOM CURSOR
// document.addEventListener('mouseover', function (e) {
//     if (!e.target.classList.contains('launcher')) return;

//     customCursor.classList.add('is-visible');
// });

// document.addEventListener('mouseout', function (e) {
//     if (!e.target.classList.contains('launcher')) return;

//     var project = e.target.closest('.project');
//     if (!project.classList.contains('is-open')) {
//         customCursor.classList.remove('is-visible');
//     }
// });


// CLOSE PROJECT BUTTON
// opts.fromHistory: the URL has already changed (browser Back/Forward), so
// leave history alone.
// opts.instant: collapse without the height transition and skip the scroll
// back to it (used when switching straight to another project).
function closeProject(opts) {
    opts = opts || {};
    var closedProject = document.querySelector('.project.is-open');

    // URL/scroll cleanup happens first and unconditionally, so it can't get
    // skipped by an error thrown further down while resetting the carousel
    // below.
    if (closedProject) {
        if (!opts.fromHistory) history.replaceState(null, '', location.pathname + location.search);

        // Unlock first: while position:fixed is applied, getBoundingClientRect()
        // and scrollY reflect the frozen visual state, not real document
        // coordinates, so the target below has to be measured after restoring
        // normal flow.
        unlockPageScroll();

        // Back to where the page was before the project opened. Nothing saved
        // (opened straight from a shared link) - stay put.
        if (!opts.instant && scrollBeforeOpen !== null) {
            window.scrollTo({ top: scrollBeforeOpen, behavior: 'smooth' });
            scrollBeforeOpen = null;
        }
    }

    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        if (opts.instant) {
            openProject.style.transition = 'none';
            openProject.classList.remove('is-open');
            openProject.offsetHeight; // force the closed height to apply now
            openProject.style.transition = '';
        } else {
            openProject.classList.remove('is-open');
        }
        resizeCarouselAfterTransition(openProject.querySelector('.main-carousel'));
        setCarouselDraggable(openProject.querySelector('.main-carousel'), false);

        // Back to the starting state: the carousel visibly slides back to its
        // first slide while the project collapses, and only once it has
        // settled are the other images hidden again (cover image and title
        // as on page load) - hiding them straight away would fade them out
        // mid-slide, so the slide back would barely show.
        try {
            var carousel = openProject.querySelector('.main-carousel');
            var flkty = carousel.flkty;
            if (flkty && isMobile) {
                // Mobile: straight back to the first image, no slide - the
                // cover shows again at once (also stops any free-scroll glide).
                flkty.select(0, false, true);
                setStartingLauncher(openProject);
            } else if (flkty && flkty.selectedIndex !== 0) {
                // .is-closing keeps every image visible during the slide
                // (see CSS), so the first one doesn't blink out on the way.
                openProject.classList.add('is-closing');
                var closingProject = openProject;
                var reset = function () {
                    clearTimeout(fallback);
                    flkty.off('settle', reset);
                    setStartingLauncher(closingProject);
                    closingProject.classList.remove('is-closing');
                };
                // 'settle' can be skipped if another select interrupts it.
                var fallback = setTimeout(reset, 400);
                // flkty.on('settle', reset);
                flkty.select(0);
            } else {
                setStartingLauncher(openProject);
            }
        } catch (err) {
            console.error('closeProject: failed to reset carousel', err);
        }
    });
    unlockPageScroll();
}

// Close button / ESC: if this script pushed the open project's history
// entry, close by going Back - the popstate handler below does the actual
// closing, and Forward can reopen it. A project opened straight from a
// shared URL has no entry of ours before it (Back would leave the site), so
// that case just closes and clears the hash.
function requestClose() {
    if (history.state && history.state.project) {
        history.back();
    } else {
        closeProject();
    }
}

document.getElementById('btnClose').addEventListener('click', function (e) {
    e.preventDefault();
    requestClose();
});
// Nav buttons below are guarded: the nav that holds them may be commented out.
var btnAboutEl = document.getElementById('btnAbout');
if (btnAboutEl) btnAboutEl.addEventListener('click', function () {
    closeProject();
});
// JK - back to the top of the page without adding a #hash to the URL
// (href="/" is just the no-JS fallback).
var btnJK = document.getElementById('btnJK');
if (btnJK) btnJK.addEventListener('click', function (e) {
    e.preventDefault();
    closeProject({ instant: true });
    history.replaceState(null, '', location.pathname + location.search);
    window.scrollTo({ top: 0, behavior: 'smooth' });
});
// KEYBOARD - left/right arrows move the open project's carousel wherever
// focus is, so they work straight away however the project was opened.
document.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var carousel = document.querySelector('.project.is-open .main-carousel');
    if (!carousel || !carousel.flkty) return;
    if (isCarouselStatic(carousel.flkty)) return;

    e.preventDefault();
    if (e.key === 'ArrowLeft') {
        carousel.flkty.previous();
    } else {
        carousel.flkty.next();
    }
});

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!document.querySelector('.project.is-open')) return;

    requestClose();
});


// URL <-> OPEN PROJECT
// The hash is the source of truth: #project-id means that project is open,
// anything else means none is. Runs on browser Back/Forward and once on load
// so a shared link (e.g. index.html#traffic) scrolls to and opens it.
// #works and #about are left to the browser's own scrolling.
function syncWithUrl(isPageLoad) {
    var id = decodeURIComponent(location.hash.slice(1));
    var target = id ? document.getElementById(id) : null;

    // Separate mobile markup (#works-mob, no open state), if present - just
    // scroll to the project's -mob copy. Without it, mobile opens/closes the
    // regular projects like desktop.
    var projectMob = isMobile && id ? document.getElementById(id + '-mob') : null;
    if (projectMob) {
        projectMob.scrollIntoView({ block: 'start', behavior: isPageLoad ? 'instant' : 'smooth' });
        return;
    }

    if (target && target.classList.contains('project')) {
        openProject(target, { fromHistory: true, instant: isPageLoad });
    } else if (document.querySelector('.project.is-open')) {
        closeProject({ fromHistory: true });
    }
}

window.addEventListener('popstate', function () {
    syncWithUrl(false);
});
// Shared link: jump straight to the project rather than animating there.
syncWithUrl(true);


// NAV ACTIVE OBERSEVER
var btnWorks = document.getElementById('btnWorks');
var btnAbout = document.getElementById('btnAbout');

var navSectionObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        if (btnAbout) btnAbout.classList.toggle('nav-active', entry.isIntersecting);
        if (btnWorks) btnWorks.classList.toggle('nav-active', !entry.isIntersecting);
    });
}, { rootMargin: '-25% 0px -75% 0px', threshold: 0 });

navSectionObserver.observe(document.getElementById('about'));



// ABOUT IMAGE (mobile) - tap the studio image to widen it, tap again to
// bring it back (see #about figure.is-expanded in mobile.css)
var aboutFigure = document.querySelector('#about figure');
if (aboutFigure) {
    aboutFigure.querySelector('img').addEventListener('click', function () {
        if (!isMobile) return;
        aboutFigure.classList.toggle('is-expanded');
    });
}


// NEWSLETTER - size the email field to its placeholder, then grow with the typed text
var newsletterInput = document.querySelector('.newsletter input');

if (newsletterInput) {
    var newsletterMirror = document.createElement('span');
    newsletterMirror.className = 'newsletter-mirror';
    newsletterMirror.setAttribute('aria-hidden', 'true');
    newsletterInput.after(newsletterMirror);

    var measureText = function (text) {
        newsletterMirror.textContent = text;
        // +2px so the caret doesn't get clipped at the end
        return newsletterMirror.offsetWidth + 2;
    };

    var fitNewsletterInput = function () {
        // The placeholder width is a hard minimum (min-width beats flex
        // shrinking), so the field never gets narrower than its placeholder;
        // longer typed text grows it from there.
        var placeholderWidth = measureText(newsletterInput.placeholder);
        var valueWidth = newsletterInput.value ? measureText(newsletterInput.value) : 0;
        newsletterInput.style.minWidth = placeholderWidth + 'px';
        newsletterInput.style.width = Math.max(placeholderWidth, valueWidth) + 'px';
    };

    newsletterInput.addEventListener('input', fitNewsletterInput);
    fitNewsletterInput();
    // re-measure once the web fonts have loaded
    if (document.fonts) document.fonts.ready.then(fitNewsletterInput);
}
