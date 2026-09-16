console.log('working good...')

var customCursor = document.getElementById('cursor');
var drawing = document.querySelector('.drawing');



document.addEventListener('mousemove', function (e) {
    customCursor.style.transform = 'translate(' + e.clientX + 'px, ' + e.clientY + 'px) translate(-50%, -50%)';
});


// IMAGE ORIENTATION CLASSIFICATION
// CSS can't inspect an image's own intrinsic ratio, so tag each one here once
// its real dimensions are known. mobile.css then forces every image into one
// of two fixed ratios (1.5) via aspect-ratio + object-fit:cover, instead of
// each image keeping its own raw proportions.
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
var isMobile = window.matchMedia('(max-width: 768px)').matches;

document.querySelectorAll('.main-carousel').forEach(function (elem) {
    var flkty = new Flickity(elem, {
        cellAlign: 'left',
        contain: true,
        imagesLoaded: true,
        prevNextButtons: false,
        pageDots: true,
        wrapAround: true,
        draggable: false,
        setGallerySize: isMobile,
        adaptiveHeight: isMobile
    });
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

    // .main-carousel's height (and therefore each cell's shrink-to-fit width,
    // since cells are width:auto against a height:100% image) changes when a
    // project opens/closes, and its padding-left (the deconstructed-grid
    // offset, see index.css) also animates on open/close, changing the
    // carousel's usable width - as does the launcher cell's own width on
    // mobile (65% closed -> 100% open, see mobile.css). Flickity doesn't
    // watch for any of these on its own, so its cached cell positions go
    // stale. Resizing once on transitionend fixes the final position but
    // snaps abruptly, so instead we resize every frame for the duration of
    // the transition to keep it in sync.
    var watchedProps = ['height', 'padding-left', 'width'];
    var resizeRaf = null;

    function stopResizeLoop() {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = null;
        flkty.resize();
    }

    elem.addEventListener('transitionrun', function (e) {
        if (watchedProps.indexOf(e.propertyName) === -1) return;

        cancelAnimationFrame(resizeRaf);

        (function tick() {
            flkty.resize();
            resizeRaf = requestAnimationFrame(tick);
        })();
    });

    elem.addEventListener('transitionend', function (e) {
        if (watchedProps.indexOf(e.propertyName) !== -1) stopResizeLoop();
    });

    elem.addEventListener('transitioncancel', function (e) {
        if (watchedProps.indexOf(e.propertyName) !== -1) stopResizeLoop();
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


// PROJECT OPEN BUTON
// .launcher moves between images at runtime (see closeProject), so these are
// delegated from document instead of bound to a fixed set of elements.
document.addEventListener('click', function (e) {
    var launcher = e.target.closest('.launcher');
    if (!launcher) return;

    var project = launcher.closest('.project');

    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        if (openProject !== project) openProject.classList.remove('is-open');
    });

    project.classList.add('is-open');
    document.body.classList.add('scroll-locked');
    drawing.classList.add('no-draw');
    location.hash = project.id;
});

document.addEventListener('mouseover', function (e) {
    if (!e.target.classList.contains('launcher')) return;

    customCursor.classList.add('is-visible');
});

document.addEventListener('mouseout', function (e) {
    if (!e.target.classList.contains('launcher')) return;

    var project = e.target.closest('.project');
    if (!project.classList.contains('is-open')) {
        customCursor.classList.remove('is-visible');
    }
});


// CLOSE PROJECT BUTTON
function closeProject() {
    var closedProject = null;

    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        closedProject = openProject;
        openProject.classList.remove('is-open');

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
    });
    document.body.classList.remove('scroll-locked');
    customCursor.classList.remove('is-visible');
    drawing.classList.remove('no-draw');

    if (closedProject) {
        history.replaceState(null, '', location.pathname + location.search);

        var targetY = closedProject.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.1;
        window.scrollTo(0, targetY);
    }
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
var btnAbout = document.getElementById('btnAbout');

var navSectionObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        btnAbout.classList.toggle('nav-active', entry.isIntersecting);
        btnWorks.classList.toggle('nav-active', !entry.isIntersecting);
    });
}, { rootMargin: '-25% 0px -75% 0px', threshold: 0 });

navSectionObserver.observe(document.getElementById('about'));


// ABOUT IMAGE REVEAL
// threshold:1 on #about itself needed sub-pixel-perfect full visibility (sums
// of vh-based heights/margins/gaps never quite hit exactly 1), so it never
// fired. Watching a 0-height sentinel after all content instead only ever
// intersects once the user has actually scrolled to the true bottom.
var aboutSection = document.getElementById('about');
var scrollEndSentinel = document.getElementById('scroll-end');

var aboutRevealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        aboutSection.classList.toggle('is-visible', entry.isIntersecting);
    });
});

aboutRevealObserver.observe(scrollEndSentinel);