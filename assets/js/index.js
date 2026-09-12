console.log('working good...')

var customCursor = document.createElement('div');
customCursor.className = 'custom-cursor';
customCursor.textContent = '→';
document.body.appendChild(customCursor);

document.addEventListener('mousemove', function (e) {
    customCursor.style.transform = 'translate(' + e.clientX + 'px, ' + e.clientY + 'px) translate(-50%, -50%)';
});

document.querySelectorAll('.main-carousel').forEach(function (elem) {
    var flkty = new Flickity(elem, {
        cellAlign: 'left',
        contain: true,
        imagesLoaded: true,
        prevNextButtons: false,
        pageDots: false, º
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


// PROJECT OPEN BUTON
document.querySelectorAll('.launcher').forEach(function (launcher) {
    launcher.addEventListener('click', function () {
        var project = launcher.closest('.project');

        document.querySelectorAll('.project.is-open').forEach(function (openProject) {
            if (openProject !== project) openProject.classList.remove('is-open');
        });

        project.classList.add('is-open');
        document.body.classList.add('scroll-locked');
    });
});


// CLOSE PROJECT BUTTON
function closeProject() {
    document.querySelectorAll('.project.is-open').forEach(function (openProject) {
        openProject.classList.remove('is-open');
    });
    document.body.classList.remove('scroll-locked');
    customCursor.classList.remove('is-visible');
}

document.getElementById('btnClose').addEventListener('click', closeProject);
document.getElementById('btnAbout').addEventListener('click', closeProject);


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