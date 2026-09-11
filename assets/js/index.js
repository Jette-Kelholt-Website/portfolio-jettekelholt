console.log('working good...')

document.querySelectorAll('.main-carousel').forEach(function (elem) {
    new Flickity(elem, {
        cellAlign: 'left',
        contain: true,
        imagesLoaded: true,
        prevNextButtons: false,
        pageDots: false,
        wrapAround: true
    });
});