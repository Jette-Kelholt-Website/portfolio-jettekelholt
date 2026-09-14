console.log('working good...')

var customCursor = document.getElementById('cursor');

document.addEventListener('mousemove', function (e) {
    customCursor.style.transform = 'translate(' + e.clientX + 'px, ' + e.clientY + 'px) translate(-50%, -50%)';
});

document.querySelectorAll('.main-carousel').forEach(function (elem) {
    var flkty = new Flickity(elem, {
        cellAlign: 'left',
        contain: true,
        imagesLoaded: true,
        prevNextButtons: false,
        pageDots: false,
        wrapAround: true,
        draggable: false,
        setGallerySize: false
    });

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
    // project opens/closes. Flickity doesn't watch for that on its own, so its
    // cached cell positions go stale. Resizing once on transitionend fixes the
    // final position but snaps abruptly, so instead we resize every frame for
    // the duration of the transition to keep it in sync with the animation.
    var resizeRaf = null;

    function stopResizeLoop() {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = null;
        flkty.resize();
    }

    elem.addEventListener('transitionrun', function (e) {
        if (e.propertyName !== 'height') return;

        cancelAnimationFrame(resizeRaf);

        (function tick() {
            flkty.resize();
            resizeRaf = requestAnimationFrame(tick);
        })();
    });

    elem.addEventListener('transitionend', function (e) {
        if (e.propertyName === 'height') stopResizeLoop();
    });

    elem.addEventListener('transitioncancel', function (e) {
        if (e.propertyName === 'height') stopResizeLoop();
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
        var currentLauncher = openProject.querySelector('.launcher');
        var titleDiv = openProject.querySelector('.project-title');
        if (revealed && revealed !== currentLauncher) {
            if (currentLauncher) currentLauncher.classList.remove('launcher');
            revealed.classList.add('launcher');
            if (titleDiv) revealed.closest('figure').appendChild(titleDiv);
        }
    });
    document.body.classList.remove('scroll-locked');
    customCursor.classList.remove('is-visible');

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
// #about is the last, full-viewport-height section, so it's only ever fully
// (threshold 1) in view once the user has scrolled all the way to the bottom.
var aboutSection = document.getElementById('about');

var aboutRevealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
        aboutSection.classList.toggle('is-visible', entry.intersectionRatio >= 1);
    });
}, { threshold: 1 });

aboutRevealObserver.observe(aboutSection);