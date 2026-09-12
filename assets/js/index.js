console.log('working good...')

var customCursor = document.getElementById('cursor');
var customCursorImg = customCursor.querySelector('img');
var moreCursorSrc = 'assets/icons/more.svg';
var arrowCursorSrc = 'assets/icons/arrow.svg';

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
        draggable: false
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

    customCursorImg.src = arrowCursorSrc;
    project.classList.add('is-open');
    document.body.classList.add('scroll-locked');
    location.hash = project.id;
});

document.addEventListener('mouseover', function (e) {
    if (!e.target.classList.contains('launcher')) return;

    var project = e.target.closest('.project');
    customCursorImg.src = project.classList.contains('is-open') ? arrowCursorSrc : moreCursorSrc;
    customCursor.classList.add('is-visible');
});

document.addEventListener('mouseout', function (e) {
    if (!e.target.classList.contains('launcher')) return;

    customCursorImg.src = arrowCursorSrc;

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

        var revealed = openProject.querySelector('.carousel-cell img:not(.hidden)');
        var currentLauncher = openProject.querySelector('.launcher');
        if (revealed && revealed !== currentLauncher) {
            if (currentLauncher) currentLauncher.classList.remove('launcher');
            revealed.classList.add('launcher');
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