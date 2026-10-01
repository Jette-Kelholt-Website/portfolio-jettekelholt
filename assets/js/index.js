console.log('working good...')

var customCursor = document.getElementById('cursor');
var drawing = document.querySelector('.drawing');

document.addEventListener('mousemove', function (e) {
    customCursor.style.transform = 'translate(' + e.clientX + 'px, ' + e.clientY + 'px) translate(-50%, -50%)';
});

var isMobile = window.matchMedia('(max-width: 768px)').matches;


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


// MANUAL LAUNCHER FIGURE
// Which carousel-cell figure acts as each project's closed-state cover is
// set by hand via data-number-desktop on the .project div (1 = 1st figure,
// 2 = 2nd, 3 = 3rd, ...). Mobile has its own markup (#works-mob), so desktop
// is the only breakpoint this applies to. This is the sole source of truth for .launcher/
// .hidden on load - any launcher/hidden classes already in the markup are
// overwritten here, so cells can be freely reordered/swapped in the HTML
// without also having to move those classes by hand.
document.querySelectorAll('.project').forEach(function (project) {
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
});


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


// Desktop cells are sized by height (fixed container height, auto width per
// image's aspect ratio) for the filmstrip/deconstructed-grid look. Mobile
// instead shows one full-width image per slide, so a fixed container height
// doesn't work there (see mobile.css) - adaptiveHeight lets Flickity size the
// container to whichever slide is selected instead.
// Note: Flickity only ever applies adaptiveHeight from inside its
// setGallerySize() method - adaptiveHeight just picks which value
// (selectedSlide.height vs maxCellHeight) that method uses, but the method
// itself is a no-op unless setGallerySize is also enabled. Desktop needs
// setGallerySize:false (it must NOT force a JS-computed height over the
// fixed CSS height), so both options have to toggle together per breakpoint.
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
        setGallerySize: isMobile,
        adaptiveHeight: isMobile
    };

    if (isMobile) {
        // Flickity's slide-to-slide motion is physics-based, not a fixed
        // duration - these are its own defaults (0.025 / 0.28), raised so
        // mobile's snap to the next/dragged-to slide feels quicker. Desktop
        // is left out entirely (not just unset) to keep Flickity's own feel.
        flickityOptions.selectedAttraction = 0.08;
        flickityOptions.friction = 0.6;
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
        if (isLeftHalf(e)) {
            flkty.previous();
        } else {
            flkty.next();
        }
    }, true);

    elem.addEventListener('mousemove', function (e) {
        elem.classList.toggle('is-prev', isLeftHalf(e));
    });

    elem.addEventListener('mouseenter', function () {
        var project = elem.closest('.project');
        if (project.classList.contains('is-open')) {
            customCursor.classList.add('is-visible');
        }
    });

    elem.addEventListener('mouseleave', function () {
        customCursor.classList.remove('is-visible');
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
function resizeCarouselAfterTransition(carousel) {
    if (!carousel || !carousel.flkty) return;
    var settled = false;
    var fallback = setTimeout(resize, 850);
    function resize() {
        if (settled) return;
        settled = true;
        clearTimeout(fallback);
        carousel.removeEventListener('transitionend', onTransitionEnd);
        carousel.flkty.resize();
    }
    function onTransitionEnd(e) {
        if (e.propertyName === 'height') resize();
    }
    carousel.addEventListener('transitionend', onTransitionEnd);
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
function lockScrollAfterScroll() {
    var settled = false;
    var fallback = setTimeout(lock, 700);
    function lock() {
        if (settled) return;
        settled = true;
        clearTimeout(fallback);
        window.removeEventListener('scrollend', lock);
        // Closed again (e.g. browser Back) before the scroll settled.
        if (!document.querySelector('.project.is-open')) return;
        lockPageScroll();
    }
    window.addEventListener('scrollend', lock, { once: true });
}

// PROJECT OPEN BUTON
// opts.fromHistory: the URL already says #id (browser Back/Forward or a
// shared link), so don't push another history entry.
// opts.instant: jump straight there instead of the smooth scroll.
function openProject(project, opts) {
    opts = opts || {};
    // .launcher sits on whichever image is currently revealed inside an
    // already-open carousel too (see closeProject), so without this guard
    // clicking that image re-runs the whole open sequence - re-scrolling,
    // re-locking - on top of the separate listener already advancing the
    // carousel via flkty.next() for that same click.
    if (project.classList.contains('is-open')) return;

    // Another project open (e.g. via the index) - close it properly first,
    // which also unlocks the page so the scroll below can happen.
    var switching = !!document.querySelector('.project.is-open');
    if (switching) closeProject({ fromHistory: true });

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
    lockScrollAfterScroll();
    resizeCarouselAfterTransition(project.querySelector('.main-carousel'));
    setCarouselDraggable(project.querySelector('.main-carousel'), true);
}

// .launcher moves between images at runtime (see closeProject), so these are
// delegated from document instead of bound to a fixed set of elements.
document.addEventListener('click', function (e) {
    var launcher = e.target.closest('.launcher');
    if (!launcher) return;
    openProject(launcher.closest('.project'));
});

// INDEX COLOURS - data-color is only set on the .index links; copy it onto
// each matching .project so its own .vert-title gets the same colour.
document.querySelectorAll('.index a').forEach(function (link) {
    var project = document.getElementById(link.getAttribute('href').slice(1));
    if (project && link.dataset.color) project.dataset.color = link.dataset.color;
});

// INDEX - each link's href is its project's #id. Mobile has its own markup
// (#works-mob, no open state), so there it just scrolls to the -mob copy.
document.querySelectorAll('.index a').forEach(function (link) {
    link.addEventListener('click', function (e) {
        e.preventDefault();
        var id = link.getAttribute('href').slice(1);
        if (isMobile) {
            var projectMob = document.getElementById(id + '-mob');
            if (projectMob) projectMob.scrollIntoView({ block: 'start', behavior: 'smooth' });
            return;
        }
        var project = document.getElementById(id);
        if (project) openProject(project);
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
function closeProject(opts) {
    opts = opts || {};
    var closedProject = document.querySelector('.project.is-open');

    // URL/scroll cleanup happens first and unconditionally, so it can't get
    // skipped by an error thrown further down while re-picking the launcher
    // image below.
    if (closedProject) {
        if (!opts.fromHistory) history.replaceState(null, '', location.pathname + location.search);

        // Unlock first: while position:fixed is applied, getBoundingClientRect()
        // and scrollY reflect the frozen visual state, not real document
        // coordinates, so the target below has to be measured after restoring
        // normal flow.
        unlockPageScroll();

        var targetY = closedProject.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.1;
        window.scrollTo({ top: targetY, behavior: 'smooth' });
    }

    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        openProject.classList.remove('is-open');
        resizeCarouselAfterTransition(openProject.querySelector('.main-carousel'));
        setCarouselDraggable(openProject.querySelector('.main-carousel'), false);

        try {
            var revealed = openProject.querySelector('.carousel-cell img:not(.hidden):not(.hover-reveal)');

            // The .hidden-toggling hover preview above never fires on touch
            // devices, so `revealed` is always still the original launcher on
            // mobile. Use whichever slide Flickity itself is currently showing
            // instead - the one the user actually swiped/clicked to.
            if (isMobile) {
                var carousel = openProject.querySelector('.main-carousel');
                if (carousel.flkty && carousel.flkty.selectedElement) {
                    revealed = carousel.flkty.selectedElement.querySelector('img');
                }
            }

            var currentLauncher = openProject.querySelector('.launcher');
            var titleDiv = openProject.querySelector('.vert-title');
            if (revealed && revealed !== currentLauncher) {
                // On desktop `revealed` already lacks .hidden (found via
                // :not(.hidden)) and `currentLauncher` already has it (added by
                // the hover preview above), so these are no-ops there - but on
                // mobile `revealed` still carries its original markup .hidden
                // and `currentLauncher` never gained one, so both are needed.
                if (currentLauncher) {
                    currentLauncher.classList.remove('launcher');
                    currentLauncher.classList.add('hidden');
                }
                revealed.classList.remove('hidden');
                revealed.classList.add('launcher');
                if (titleDiv) moveTitleTo(titleDiv, revealed);
            }
        } catch (err) {
            console.error('closeProject: failed to re-pick launcher image', err);
        }
    });
    unlockPageScroll();
    customCursor.classList.remove('is-visible');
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
document.getElementById('btnAbout').addEventListener('click', function () {
    closeProject();
});
// Works stays visible while a project is open - close it first so the page
// is unlocked and the #index link can actually scroll there.
document.getElementById('btnWorks').addEventListener('click', function () {
    closeProject();
});

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!document.querySelector('.project.is-open')) return;

    requestClose();
});


// URL <-> OPEN PROJECT
// The hash is the source of truth: #project-id means that project is open,
// anything else means none is. Runs on browser Back/Forward and once on load
// so a shared link (e.g. index.html#traffic) scrolls to and opens it. Other
// hashes (#index, #about) are left to the browser's own scrolling.
function syncWithUrl(isPageLoad) {
    var id = decodeURIComponent(location.hash.slice(1));
    var target = id ? document.getElementById(id) : null;

    // Mobile has no open state - just scroll to the project's -mob copy.
    if (isMobile) {
        var projectMob = id ? document.getElementById(id + '-mob') : null;
        if (projectMob) projectMob.scrollIntoView({ block: 'start', behavior: isPageLoad ? 'instant' : 'smooth' });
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
var btnWorksMob = document.getElementById('btnWorks-mob');
var btnAbout = document.getElementById('btnAbout');

var navSectionObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        btnAbout.classList.toggle('nav-active', entry.isIntersecting);
        btnWorks.classList.toggle('nav-active', !entry.isIntersecting);
        btnWorksMob.classList.toggle('nav-active', !entry.isIntersecting);
    });
}, { rootMargin: '-25% 0px -75% 0px', threshold: 0 });

navSectionObserver.observe(document.getElementById('about'));

