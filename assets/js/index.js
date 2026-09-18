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


// MANUAL LAUNCHER FIGURE
// Which carousel-cell figure acts as each project's closed-state cover is
// set by hand via data-number-desktop / data-number-mobile on the .project
// div (1 = 1st figure, 2 = 2nd, 3 = 3rd, ...), so different figures can be
// picked per breakpoint. This is the sole source of truth for .launcher/
// .hidden on load - any launcher/hidden classes already in the markup are
// overwritten here, so cells can be freely reordered/swapped in the HTML
// without also having to move those classes by hand.
document.querySelectorAll('.project').forEach(function (project) {
    var cells = project.querySelectorAll('.carousel-cell');
    if (!cells.length) return;

    var number = parseInt(project.dataset[isMobile ? 'numberMobile' : 'numberDesktop'], 10);
    var index = number - 1;
    if (!(index >= 0 && index < cells.length)) index = 0;

    var titleDiv = project.querySelector('.project-title');
    var targetImg = cells[index].querySelector('img');

    cells.forEach(function (cell) {
        var img = cell.querySelector('img');
        if (!img) return;
        img.classList.toggle('launcher', img === targetImg);
        img.classList.toggle('hidden', img !== targetImg);
    });

    if (titleDiv && targetImg) targetImg.closest('figure').appendChild(titleDiv);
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

    elem.addEventListener('click', function (e) {
        var project = elem.closest('.project');
        if (!project.classList.contains('is-open')) return;

        e.preventDefault();
        flkty.next();
    }, true);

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
        lockPageScroll();
    }
    window.addEventListener('scrollend', lock, { once: true });
}

// PROJECT OPEN BUTON
// .launcher moves between images at runtime (see closeProject), so these are
// delegated from document instead of bound to a fixed set of elements.
document.addEventListener('click', function (e) {
    var launcher = e.target.closest('.launcher');
    if (!launcher) return;

    var project = launcher.closest('.project');
    // .launcher sits on whichever image is currently revealed inside an
    // already-open carousel too (see closeProject), so without this guard
    // clicking that image re-runs the whole open sequence - re-scrolling,
    // re-locking - on top of the separate listener already advancing the
    // carousel via flkty.next() for that same click.
    if (project.classList.contains('is-open')) return;

    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        if (openProject === project) return;
        openProject.classList.remove('is-open');
        setCarouselDraggable(openProject.querySelector('.main-carousel'), false);
    });

    project.classList.add('is-open');
    history.pushState(null, '', '#' + project.id);
    project.scrollIntoView({ block: 'start', behavior: 'smooth' });
    lockScrollAfterScroll();
    resizeCarouselAfterTransition(project.querySelector('.main-carousel'));
    setCarouselDraggable(project.querySelector('.main-carousel'), true);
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
function closeProject() {
    var closedProject = document.querySelector('.project.is-open');

    // URL/scroll cleanup happens first and unconditionally, so it can't get
    // skipped by an error thrown further down while re-picking the launcher
    // image below.
    if (closedProject) {
        history.replaceState(null, '', location.pathname + location.search);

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
            var titleDiv = openProject.querySelector('.project-title');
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
                if (titleDiv) revealed.closest('figure').appendChild(titleDiv);
            }
        } catch (err) {
            console.error('closeProject: failed to re-pick launcher image', err);
        }
    });
    unlockPageScroll();
    customCursor.classList.remove('is-visible');
}

document.getElementById('btnClose').addEventListener('click', function (e) {
    e.preventDefault();
    closeProject();
});
document.getElementById('btnAbout').addEventListener('click', closeProject);

document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!document.querySelector('.project.is-open')) return;

    closeProject();
});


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


// BODY END
// Adds .bk-end to <body> once #about is mostly in view. Was an
// IntersectionObserver keyed on #about's own visibility, but on iOS the
// address/tab bar resizing the visual viewport mid-scroll (unreliably, even
// past the --vh fix above) could shrink #about's rendered height below the
// real viewport, so its bottom edge scrolled out of view - and isIntersecting
// dropped to false - just as the page reached its actual bottom, snapping
// the background off exactly when it should have stayed on. Checking real
// scroll geometry directly sidesteps that: aboutEntered covers the normal
// case, and atPageBottom is a backstop that's correct no matter how #about
// itself ended up sized, since it only compares real scroll measurements.
function updateBkEnd() {
    var about = document.getElementById('about');
    var doc = document.documentElement;
    var aboutEntered = about.getBoundingClientRect().top <= window.innerHeight * 0.3;
    var atPageBottom = window.scrollY + window.innerHeight >= doc.scrollHeight - 2;
    document.body.classList.toggle('bk-end', aboutEntered || atPageBottom);
}
updateBkEnd();
window.addEventListener('scroll', updateBkEnd, { passive: true });
window.addEventListener('resize', updateBkEnd, { passive: true });

