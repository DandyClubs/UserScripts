// ==UserScript==
// @name         Image Viewer MOD (Refactored)
// @version      2026.11.22
// @description  View full image without leaving the page or on a new tab without ads
// @namespace    https://github.com/nikolay-borzov
// @author       nikolay-borzov
// @license      MIT
// @icon         https://raw.githubusercontent.com/nikolay-borzov/user-scripts/master/image-viewer/icon.png
// @homepageURL  https://github.com/nikolay-borzov/user-scripts
// @homepage     https://github.com/nikolay-borzov/user-scripts
// @supportURL   https://github.com/nikolay-borzov/user-scripts/issues
// @match        https://*/*
// @match        http://*/*
// @exclude      https://www.google.com/search*
// @exclude      https://challenges.cloudflare.com/*
// @connect      *
// @run-at       document-body
// @grant        GM_xmlhttpRequest
// @grant        GM_openInTab
// @grant		 GM_addStyle
// @grant        GM_getResourceText
// @require      https://cdn.jsdelivr.net/npm/viewerjs@1.15.2/dist/viewer.min.js
// @resource     VIEWER_CSS https://cdn.jsdelivr.net/npm/viewerjs@1.15.2/dist/viewer.min.css
// @require      https://cdn.jsdelivr.net/npm/tldts@7.5.5/dist/index.umd.min.js
// @noframes
// ==/UserScript==


//================================================================================
// 1. 통합된 사이트 모듈 정의 (Single Source of Truth)
//================================================================================
const siteModules = [
    {
        id: 'i14xpicsspace',
        name: '14xpics.space',
        enabled: true,
        status: 'unknown', // 초기 상태: 공백 ("" 또는 "unknown")
        linkRegExp: /14xpics\.space\/image/,
        async getURL(link) { return link.thumbnailURL.replace('.th.', '.'); },
    },
    {
        id: '22pixx',
        name: '22pixx.xyz',
        enabled: true,
        status: 'unknown',
        linkRegExp: /22pixx\.xyz\/images\/.*\.html/,
        async getURL(link) { return link.thumbnailURL.replace(/\/os\//, '/o/'); },
    },
    {
        id: '37xpics',
        name: '37xpics.space',
        enabled: true,
        status: 'unknown',
        linkRegExp: /37xpics\.space\/image/,
        async getURL(link) { return link.thumbnailURL.replace('.th.', '.'); },
    },
    {
        id: '3xplanetimg',
        name: '3xplanetimg.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /3xplanet\.net\/viewimage\/.*\.html/,
        async getURL(link) { return link.thumbnailURL.replace(/\/s200\//, '/s0/'); },
    },
    {
        id: 'adult-images',
        name: 'Adult-Images.ru',
        enabled: true,
        status: 'unknown',
        linkRegExp: /\/(adult-images|money-pic)\.ru/,
        async getURL(link) { return link.thumbnailURL.replace('-thumb', ''); },
    },
    {
        id: 'clubwarp',
        name: 'clubwarp.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /i\.clubwarp\.com\/image/,
        getURL(link) { return link.thumbnailURL.replace('.th.', '.md.'); },
    },
    {
        id: 'crazyimg',
        name: 'crazyimg.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /crazyimg\.com\/images/,
        getURL(link) { return link.thumbnailURL.replace('_tn', ''); },
    },
    {
        id: 'dmm',
        name: 'dmm.co.jp',
        enabled: true,
        status: 'unknown',
        linkRegExp: /pics\.dmm\.co\.jp\/.+\.jpg/,
        getURL(link) { return link.url; },
    },
    {
        id: 'fastpic',
        name: 'FastPic',
        enabled: true,
        status: 'unknown',
        linkRegExp: /fastpic\.(?:ru|org)\/view/,
        imageURLRegExp: /(?<url>https?:\/\/i\d+\.fastpic\.org\/big\/[^"'\s]+?\.(?:jpg|jpeg|png|gif)\?md5=[^"'\s&]+&(amp;)?expires=\d+[^"'\s]*)/i,
        redirectURLRegExp: /<a\b[^>]*href=["'](?<url>[^"']+)["'][^>]*>\s*Continue to image\s*<\/a>/i,
        getURL: (link, extractor) => { // 익명 함수로 변경
            const headers = {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                "User-Agent": navigator.userAgent,
                "Referer": link.url,
            }
            return getURLFromPage(link, extractor, { headers }); // headers 객체를 requestDetails에 추가
        },
    },
    {
        id: 'fastpicDirect',
        name: 'FastPic (direct link)',
        enabled: true,
        status: 'unknown',
        linkRegExp: /fastpic\.(?:ru|org)\/big/,
        imageURLRegExp: /(?<url>https?:\/\/i\d+\.fastpic\.org\/big\/[^"'\s]+?\.(?:jpg|jpeg|png|gif)\?md5=[^"'\s&]+&(amp;)?expires=\d+[^"'\s]*)/i,
        redirectURLRegExp: /<a\b[^>]*href=["'](?<url>[^"']+)["'][^>]*>\s*Continue to image\s*<\/a>/i,
        async getURL(link) {
            const URL_PARTS_REGEXP = /i(\d+).+\.(ru|org)\/big(\/\d+\/\d+\/).+\/([^\/]+)$/;
            const [, index, domain, date, filename] = URL_PARTS_REGEXP.exec(link.url) || [];
            const url = `https://fastpic.${domain}/view/${index}${date}${filename}.html`;
            return getURLFromPage({ ...link, url }, this);
        },
    },
    {
        id: 'filesor',
        name: 'filesor / pimpandhost',
        enabled: true,
        status: 'unknown',
        linkRegExp: /pimpandhost\.com\/image/,
        async getURL(link) { return link.thumbnailURL.replace(/_(l|m|s)\./, '.'); },
    },
    {
        id: 'imagebam',
        name: 'ImageBam',
        enabled: true,
        status: 'unknown',
        linkRegExp: /www\.imagebam\.com\//,
        imageURLRegExp: /src="(?<url>[^"]+)".+class="main-image"/,
        async getURL(link, extractor) { return getURLFromPage(link, extractor, { cookie: 'nsfw_inter=1' }); },
    },
    {
        id: 'imagebamview',
        name: 'ImageBamView',
        enabled: true,
        status: 'unknown',
        linkRegExp: /images\d\.imagebam\.com\//,
        getURL(link) { return link.url; },
    },
    {
        id: 'imageban',
        name: 'ImageBan.ru',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imageban\.ru\/show/,
        async getURL(link) {
            const DATE_PATTERN = /(\d{4})\.(\d{2})\.(\d{2})/;
            return link.thumbnailURL.replace('thumbs', 'out').replace(DATE_PATTERN, '$1/$2/$3');
        },
    },
    {
        id: 'imagebanDirect',
        name: 'ImageBan.ru (direct link)',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imageban\.ru\/out/,
        async getURL(link) { return link.url; },
    },
    {
        id: 'imagecurl',
        name: 'imagecurl.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imagecurl\.com\/viewer\.php\?file/,
        async getURL(link) {
            const [, root, domain, filename, ext] = /(https?:\/\/).*(imagecurl\.com\/images\/)(.*)_thumb(\.jpg)/.exec(link.thumbnailURL) || [];
            return `${root}cdn.${domain}${filename}${ext}`;
        },
    },
    {
        id: 'imagehaha',
        name: 'imagehaha.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imagehaha\.com\//,
        imageURLRegExp: /<img src="(?<url>[^"]*)/im,
        viewMode: 'origin-download',
        getURL: getURLFromPage,
    },
    {
        id: 'imagetwist',
        name: 'ImageTwist',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imagetwist\.com/,
        viewMode: 'origin-download',
        async getURL(link) {
            const imageName = link.url.split('/').pop()?.replace('.html', '');
            const imageExtension = imageName?.split('.').pop()?.replace(/&.*/, '') ?? '';
            const thumbnailExtension = link.thumbnailURL.split('.').pop() ?? '';
            const imageUrl = link.thumbnailURL.replace('/th/', '/i/').slice(0, -thumbnailExtension.length);
            return `${imageUrl}${imageExtension}/${imageName}`;
        },
    },
    {
        id: 'imagetwistBased',
        name: 'ImageTwist based (legacy)',
        hosts: ['Picturelol.com', 'PicShick.com', 'Imageshimage.com'],
        enabled: true,
        status: 'unknown',
        linkRegExp: /(picturelol|picshick|imageshimage)\.com/,
        viewMode: 'origin-download',
        async getURL(link) {
            const HOST_REPLACE_REG_EXP = /(picturelol|picshick|imageshimage)/;
            const imageName = link.url.split('/').pop();
            const imageExtension = imageName?.split('.').pop()?.replace(/&.*/, '') ?? '';
            const thumbnailExtension = link.thumbnailURL.split('.').pop() ?? '';
            const imageUrl = link.thumbnailURL.replace('/th/', '/i/').slice(0, -thumbnailExtension.length).replace(HOST_REPLACE_REG_EXP, 'imagetwist');
            return `${imageUrl}${imageExtension}/${imageName}`;
        },
    },
    {
        id: 'imagevenue',
        name: 'ImageVenue.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imagevenue\.com\//,
        imageURLRegExp: /<img src="(?<url>[^"]*).*id="main-image/im,
        getURL: getURLFromPage,
    },
    {
        id: 'imgadult',
        name: 'ImgAdult',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgadult\.com/,
        async getURL(link) { return link.thumbnailURL.replace('/small/', '/big/'); },
    },
    {
        id: 'imgbb',
        name: 'ImgBB',
        enabled: true,
        status: 'unknown',
        linkRegExp: /ibb\.co/,
        imageURLRegExp: /rel="image_src" href="(?<url>http[^"]+)"/,
        async getURL(link) {
            if (link.thumbnailURL.includes('//thumb')) return link.thumbnailURL.replace('//thumb', '//image');
            return getURLFromPage(link, this);
        },
    },
    {
        id: 'imgbox',
        name: 'imgbox.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgbox\.com/,
        async getURL(link) {
            if (link.thumbnailURL.includes('/thumbs')) return link.thumbnailURL.replace('/thumbs', '/images').replace('_t', '_o');
            return link.url;
        },
    },
    {
        id: 'imgbum',
        name: 'imgbum.ru',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgbum\.(net|ru)/,
        async getURL(link) { return link.thumbnailURL.replace('-thumb', ''); },
    },
    {
        id: 'imgpv',
        name: 'imgpv.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgpv\.com\/.+\.html$/,
        async getURL(link) { return link.thumbnailURL.replace('_t.', '.'); },
    },
    {
        id: 'imgcloud',
        name: 'imgcloud.pw',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgcloud\.pw\/image/,
        getURL(link) { return link.thumbnailURL.replace('.md.', '.').replace('.th.', '.'); },
    },
    {
        id: 'imgdrive',
        name: 'ImgDrive.net',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgdrive\.net/,
        viewMode: 'origin-download',
        async getURL(link) { return link.thumbnailURL.replace('/small/', '/big/').replace('/small-medium/', '/big/'); },
    },
    {
        id: 'imgspice',
        name: 'ImgSpice',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgspice\.com/,
        viewMode: 'origin-download',
        async getURL(link) { return link.thumbnailURL.replace(/_t\./, '.'); },
    },
    {
        id: 'imgtaxi',
        name: 'ImgTaxi.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgtaxi\.com/,
        viewMode: 'origin-download',
        async getURL(link) { return link.thumbnailURL.replace('/small/', '/big/').replace('/small-medium/', '/big/'); }
    },
    {
        id: 'imgtraffic',
        name: 'imgtraffic.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /imgtraffic\.com/,
        async getURL(link) { return link.thumbnailURL.replace('/1s/', '/1/').replace('/i-1/', '/1/'); },
    },
    {
        id: 'javstore',
        name: 'javstore.net',
        enabled: true,
        status: 'unknown',
        linkRegExp: /img\d+?\.javstore\.net/,
        async getURL(link) { return link.thumbnailURL.replace('.th.', '.'); },
    },
    {
        id: 'fc2',
        name: 'fc2.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /^https:\/\/storage\d+-cdn\.contents\.fc2\.com\/file/,
        viewMode: 'origin-download',
        async getURL(link) { return link.url; },
    },
    {
        id: 'fc2Direct',
        name: 'fc2.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /^https:\/\/contents-thumbnail2\.fc2\.com/,
        async getURL(link) { return link.url; },
    },
    {
        id: 'piccash',
        name: 'PicCash',
        enabled: true,
        status: 'unknown',
        linkRegExp: /piccash\.net/,
        async getURL(link) { return link.thumbnailURL.replace('_thumb', '_full').replace('-thumb', ''); },
    },
    {
        id: 'picforall',
        name: 'PicForAll',
        hosts: ['freescreens.ru', 'imgclick.ru', 'picclick.ru', 'payforpic.ru', 'picforall.ru', 'imgbase.ru'],
        enabled: true,
        status: 'unknown',
        linkRegExp: /(freescreens|imgclick|picclick|payforpic|picforall|imgbase)\.ru/,
        async getURL(link) { return link.thumbnailURL.replace('-thumb', ''); },
    },
    {
        id: 'picszone',
        name: 'PicsZone',
        enabled: true,
        status: 'unknown',
        linkRegExp: /picszone\.net\/viewer\.php\?file/,
        async getURL(link) { return link.thumbnailURL; },
    },
    {
        id: 'picstate',
        name: 'picstate.com',
        enabled: true,
        status: 'unknown',
        linkRegExp: /picstate\.com\/view\/full/,
        getURL(link) { return link.thumbnailURL.replace('thumbs/small/', ''); },
    },
    {
        id: 'picstateDirect',
        name: 'picstate.com (direct link)',
        enabled: true,
        status: 'unknown',
        linkRegExp: /picstate\.com\/files\/.*\.jpg/,
        getURL(link) { return link.url; },
    },
    {
        id: 'pixhost',
        name: 'PixHost',
        enabled: true,
        status: 'unknown',
        linkRegExp: /pixhost\.(cc|to)\/(show|images)/,
        imageURLRegExp: /class="image-img"\ssrc="(?<url>[^"]+)"/,
        async getURL(link) {
            if (link.thumbnailURL.includes('pixhost')) return link.thumbnailURL.replace('//t', '//img').replace('/thumbs/', '/images/');
            return await getURLFromPage(link, this);
        },
    },
    {
        id: 'pornohosting',
        name: 'pornohosting.ru',
        enabled: true,
        status: 'unknown',
        linkRegExp: /pornohosting\.ru\/d\+/,
        async getURL(link) { return link.thumbnailURL.replace('-thumb', ''); },
    },
    {
        id: 'postimg',
        name: 'postimg.cc',
        enabled: true,
        status: 'unknown',
        linkRegExp: /postimg\.cc/,
        imageURLRegExp: /<a href="(?<url>[^"]+)"\sid="download"/,
        async getURL(link, extractor) { return await getURLFromPage(link, extractor); },
    },
    {
        id: 'turboimagehost',
        name: 'TurboImageHost',
        hosts: ['turboimagehost.com', 'turboimg.net'],
        enabled: true,
        status: 'unknown',
        linkRegExp: /turboimagehost\.com\/p|turboimg\.net\/sp/,
        imageURLRegExp: /src="(?<url>https?:\/\/[^"]+\.(?:jpg|jpeg|png|gif|webp))"/i, // 정규식 정밀화
        getURL: (link, extractor) => {
            const headers = {
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
                "Sec-Fetch-Dest": "document",
                "Sec-Fetch-Mode": "navigate",
                "Sec-Fetch-Site": "cross-site",
                "Sec-Fetch-User": "?1",
                "Upgrade-Insecure-Requests": "1",
                "User-Agent": navigator.userAgent,
                "Referer": link.url,
            };
            return getURLFromPage(link, extractor, { headers, anonymous: false });
        },
    },
    {
        id: 'vfl',
        name: 'VFL.Ru',
        enabled: true,
        status: 'unknown',
        linkRegExp: /^http:\/\/vfl\.ru/,
        async getURL(link) {
            const REMOVE_SUFFIX_REGEXP = /_.?(.+)$/;
            return link.thumbnailURL.replace(REMOVE_SUFFIX_REGEXP, '$1');
        },
    },
    {
        id: 'xxxwebdlxxx',
        name: 'xxxwebdlxxx.org',
        enabled: true,
        status: 'unknown',
        linkRegExp: /xxxwebdlxxx\.org/,
        async getURL(link) { return link.thumbnailURL.replace('/small/', '/big/'); },
    },
];

// 알파벳 순서로 모듈 정렬
siteModules.sort((a, b) => a.name.localeCompare(b.name));


const PageURL = window.location !== window.parent.location ? document.referrer : document.location.href;
const extractRootDomain = (url) => tldts.getDomain(url, { allowPrivateDomains: true }) || new URL(url).hostname.toLowerCase();

const lazyAttributes = [
    "data-actualsrc",
    "data-cover",
    "data-defer-src",
    "data-imageurl",
    "data-ks-lazyload",
    "data-ks-lazyload-custom",
    "data-lazy-load-src",
    "data-lazy-src",
    "data-lazy-stored-src",
    "data-lazyload",
    "data-lazyload-src",
    "data-orig-file",
    "data-original",
    "data-placeholder",
    "data-src",
    "data-thumb_url",
    "data-url",
];

// 转为 Object
let lazyAttributesMap = [];
lazyAttributes.forEach(function (name) {
    lazyAttributesMap[name] = true;
});


let styles = `
.ViewerGallery img:hover {
transform: scale(1.025);
filter: alpha(opacity=80);
    -moz-opacity: .8;
    -khtml-opacity: .8;
    opacity: .8;
    -webkit-transition: all .3s ease;
    -moz-transition: all .3s ease;
    -o-transition: all .3s ease;
    transition: all .3s ease;
    cursor: pointer;
    }


.ViewerGallery img {
-webkit-box-shadow: 2px 4px 10px 0 rgba(0, 0, 0, .5);
    -moz-box-shadow: 2px 4px 10px 0 rgba(0, 0, 0, .5);
    box-shadow: 2px 4px 10px 0 rgba(0, 0, 0, .5);
    border-radius: .5em !important;
}


    
.iv-processing {
    opacity: .75;
    cursor: progress !important;
}

`;

function AddStyles(CSS, ID) {
    let styleSheet = document.createElement("style");
    styleSheet.textContent = CSS;
    styleSheet.id = ID;
    document.head.appendChild(styleSheet);
}

class Queue {
    constructor() {
        this.items = [];
        this.keys = new Set(); // 중복 추적용 Set
    }
    enqueue(item) {
        const key = item.href || item;
        if (!this.keys.has(key)) {
            this.keys.add(key);
            this.items.push(item);
        }
    }
    dequeue(predicate = () => true) {
        const index = this.items.findIndex(predicate);
        if (index === -1) return;

        const [item] = this.items.splice(index, 1);
        if (item) {
            this.keys.delete(item.href || item);
        }
        return item;
    }
    isEmpty() { return this.items.length === 0; }
    get size() { return this.items.length; }
}


const queue = new Queue();
const queued = new WeakSet();
const getFullSizeQueue = new Queue();

// 중복 처리 방지를 위한 Set 추가
const areadyElements = new Set(); // 이미 구한 원본 이미지 URL 캐시
const completedImageURLs = new Map(); // getFullSizeURL 작업 완료.
const processingImageURLs = new Map(); // 현재 처리 중인 작업의 Promise. 같은 링크가 다시 들어오면 새 작업 대신 기존 작업을 기다림
const offlineImageLinks = new Map();
const retryingOfflineExtractors = new Set();

const TASK_TIMEOUT_MS = 60000;
const MAX_FULL_SIZE_RETRIES = 3;
const processCount = 8;
const activeWorkerCounts = new Map();
const activeExtractorWorkerCounts = new Map();
const retriedUnknownOfflineExtractors = new Set();
let isSpawning = false;

function rememberOfflineImage(link) {
    const extractorId = link.dataset.ivHost;
    if (!extractorId) return;

    if (!offlineImageLinks.has(extractorId)) {
        offlineImageLinks.set(extractorId, new Set());
    }
    offlineImageLinks.get(extractorId).add(link);
    link.dataset.status = 'remember';
}

function retryOfflineImages(extractor) {
    const links = offlineImageLinks.get(extractor.id);
    if (!links) return;
    retryingOfflineExtractors.add(extractor.id);
    offlineImageLinks.delete(extractor.id);
    try {
        for (const link of links) {
            if (!link.isConnected) continue;
            areadyElements.delete(link.href);
            link.dataset.status = 'available';
            const img = link.querySelector('img');
            if (img) enqueueFullSizeIfNeeded(link, img);
        }
    } finally {
        retryingOfflineExtractors.delete(extractor.id);
    }
}

function retryUnknownOfflineImages(extractorId) {
    if (
        activeExtractorWorkerCounts.has(extractorId) ||
        getFullSizeQueue.items.some(link => link.dataset.ivHost === extractorId) ||
        retriedUnknownOfflineExtractors.has(extractorId) ||
        !offlineImageLinks.has(extractorId)
    ) return;

    const extractor = urlExtractor.getExtractorByHost(extractorId);
    if (extractor && extractor.status === 'unknown') {
        retriedUnknownOfflineExtractors.add(extractorId);
        retryOfflineImages(extractor);
    }
}


function waitForVisibleTab() {
    if (!document.hidden) return Promise.resolve();

    return new Promise(resolve => {
        const onVisibilityChange = () => {
            if (!document.hidden) {
                document.removeEventListener('visibilitychange', onVisibilityChange);
                resolve();
            }
        };

        document.addEventListener('visibilitychange', onVisibilityChange);
        onVisibilityChange();
    });
}

function getFullSizeManagement() {
    if (document.hidden || isSpawning || getFullSizeQueue.isEmpty()) return;

    isSpawning = true;

    try {
        while (!document.hidden) {
            const linkElement = getFullSizeQueue.dequeue(link => {
                const rootDomain = extractRootDomain(link.href);
                return (activeWorkerCounts.get(rootDomain) || 0) < processCount;
            });
            if (!linkElement) break;

            const rootDomain = extractRootDomain(linkElement.href);
            activeWorkerCounts.set(rootDomain, (activeWorkerCounts.get(rootDomain) || 0) + 1);
            const extractorId = linkElement.dataset.ivHost;
            if (extractorId) {
                activeExtractorWorkerCounts.set(
                    extractorId,
                    (activeExtractorWorkerCounts.get(extractorId) || 0) + 1
                );
            }
            processFullSizeLink(linkElement, rootDomain);
        }
    } finally {
        isSpawning = false;
    }
}

async function processFullSizeLink(linkElement, rootDomain) {
    const progressImage = linkElement.querySelector('img');
    const href = linkElement.href;

    try {
        progressImage.classList.add(CLASSES.processing);
        progressImage.setAttribute('aria-busy', 'true');

        await waitForVisibleTab();

        const extractor = getExtractor(linkElement.href);
        if (extractor.status === 'offline') {
            console.warn(`[Image Viewer] Skipped: ${extractor.id} is offline.`, linkElement);
            rememberOfflineImage(linkElement);
            image.markAsBroken(linkElement);
            return;
        }

        if (areadyElements.has(href)) {
            const cachedURL = completedImageURLs.get(href) || linkElement.dataset.ivImgUrl;
            const processingURL = processingImageURLs.get(href);
            if (cachedURL || processingURL) {
                const imageURL = cachedURL || await processingURL;

                if (imageURL) {
                    const needsSetup = !linkElement.classList.contains('ViewerGallery');
                    linkElement.dataset.ivImgUrl = imageURL;
                    linkElement.classList.add('ViewerGallery');
                    linkElement.dataset.status = 'online';
                    if (needsSetup) {
                        AddEvent(progressImage);
                        ViewerList.add(linkElement);
                        viewerUpdate();
                    }
                }
                return;
            }
            //areadyElements.delete(href);
        } else {
            //completedImageURLs.delete(href);
            areadyElements.add(linkElement.href);
        }

        const processingURL = (async () => {
            for (let attempt = 1; attempt <= MAX_FULL_SIZE_RETRIES; attempt++) {
                let timeoutId;
                try {
                    const imageURL = await Promise.race([
                        image.getFullSizeURL(linkElement),
                        new Promise((_, reject) => {
                            timeoutId = setTimeout(() => reject(new Error('Timeout')), TASK_TIMEOUT_MS);
                        })
                    ]);
                    return imageURL;
                } catch (error) {
                    console.warn(`[Queue] Failed (${attempt}/${MAX_FULL_SIZE_RETRIES}): ${href}`, linkElement, error);
                    if (attempt === MAX_FULL_SIZE_RETRIES) {
                        areadyElements.delete(href);
                    } else {
                        await new Promise(resolve => setTimeout(resolve, 1000));
                    }
                } finally {
                    clearTimeout(timeoutId);
                }
            }
            return null;
        })();

        processingImageURLs.set(href, processingURL);
        try {
            await processingURL;
        } finally {
            if (processingImageURLs.get(href) === processingURL) {
                processingImageURLs.delete(href);
            }
        }

        await new Promise(resolve => requestAnimationFrame(resolve));
    } catch (error) {
        console.error(`[Queue] Failed: ${linkElement.href}`, linkElement, error);
    } finally {
        progressImage.classList.remove(CLASSES.processing);
        progressImage.removeAttribute('aria-busy');

        const activeCount = activeWorkerCounts.get(rootDomain);
        if (activeCount <= 1) {
            activeWorkerCounts.delete(rootDomain);
        } else {
            activeWorkerCounts.set(rootDomain, activeCount - 1);
        }
        const extractorId = linkElement.dataset.ivHost;
        if (extractorId) {
            const activeExtractorCount = activeExtractorWorkerCounts.get(extractorId);
            if (activeExtractorCount <= 1) {
                activeExtractorWorkerCounts.delete(extractorId);
                if (offlineImageLinks.has(extractorId)) retryUnknownOfflineImages(extractorId);
            } else {
                activeExtractorWorkerCounts.set(extractorId, activeExtractorCount - 1);
            }
        }
        getFullSizeManagement();
    }
}

let ManagementWorking = false; // should be declared outside

function Management() {
    if (ManagementWorking) return; // prevent concurrent runs
    ManagementWorking = true;

    function processNext() {
        if (queue.isEmpty()) {
            ManagementWorking = false;
            return;
        }

        let Q = queue.dequeue();

        try {
            initViewer(Q);
        } catch (err) {
            console.error("Error in initViewer or dequeue:", err);
            throw new Error("Error RemoveTag");
        }

        // Process next item
        setTimeout(processNext, 10);
    }

    processNext();
}



let viewer = null, AddStyleRun = true;
let startTime, endTime;

const loadImage = (imageSrc) => new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => {
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };

    image.onerror = () => {
        reject(new Error("Failed to load image: " + imageSrc));
    };

    image.src = imageSrc;

    // Handle cached image that loads instantly
    if (image.complete && image.naturalWidth !== 0) {
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
    }
});



let ViewerList = new Set();
let isWorking = false;

let lastViewerUpdated = performance.now();


let viewerUpdateTimer = null;

function viewerUpdate() {
    if (viewerUpdateTimer) {
        return;
    }
    // viewerList의 크기가 0보다 클 때만 타이머를 설정합니다.    
    if (viewer.isShown && ViewerList.size > 0) {
        if (ViewerList.size >= 10) {
            viewer.update();
            ViewerList.clear();
            clearTimeout(viewerUpdateTimer);
            viewerUpdateTimer = null; // 타이머 실행 후 초기화
        }
        else {
            viewerUpdateTimer = setTimeout(() => {
                viewer.update();
                ViewerList.clear();
                clearTimeout(viewerUpdateTimer);
                viewerUpdateTimer = null; // 타이머 실행 후 초기화
            }, 5000);
        }
    } else {
        clearTimeout(viewerUpdateTimer);
        viewerUpdateTimer = null; // 타이머 실행 후 초기화
        viewer.update();
        ViewerList.clear();
    }
}

let container = document.querySelector('#ViewerJS');

function AddViewer() {
    container = document.querySelector('#ViewerJS');
    if (!container) return;

    // Initialize the Viewer instance once
    viewer = new Viewer(container, {

        // Only include images whose ancestor <a.ViewerGallery> has an ivImgUrl
        filter(img) {
            if (img.closest('.image-masonry')) return false;
            const link = img.closest('a.ViewerGallery');
            if (!link) return false;
            img.onclick = null;                // disable default click
            return Boolean(link.dataset.ivImgUrl);
        },

        // Provide the real “large” URL from the link’s data attribute,
        // falling back to the src if already a real URL
        url(img) {
            const link = img.closest('a.ViewerGallery');
            return link?.dataset.ivImgUrl;
        },

        ready() {
            // Only bind these handlers once
            //bindKeyboardNavigation(viewer);
            //bindArrowNavHandlers(viewer);
        },

        viewed({ detail: { image } }) {
            autoFitImage(viewer, image);
        },
        shown() {
            //bindImagePreloadHandlers(viewer);
        },
    });

    function getViewportCenterPivot() {
        return {
            x: window.innerWidth / 2,
            y: window.innerHeight / 2,
        };
    }

    const zoom = viewer.zoom;
    viewer.zoom = function (ratio, showTooltip, pivot) {
        return zoom.call(this, ratio, showTooltip, pivot || getViewportCenterPivot());
    };
    viewer.toggle = function () {
        const ratio = this.imageData.ratio === 1 ? this.imageData.oldRatio : 1;
        this.zoomTo(ratio, true, getViewportCenterPivot());
        return this;
    };
}

// ————— Helpers ————— //

function bindKeyboardNavigation(viewer) {
    document.addEventListener('keydown', e => {
        if (!document.querySelector('div.viewer-in')) return;
        switch (e.key) {
            case 'ArrowLeft': viewer.prev(); break;
            case 'ArrowRight': viewer.next(); break;
        }
    }, { once: true });
}


function bindImagePreloadHandlers(viewer) {
    const imgs = container.querySelectorAll('ul.viewer-list li img');
    imgs.forEach(img => {
        ['mouseover'].forEach(evt =>
            img.addEventListener(evt, () => loadImage(img.getAttribute('data-original-url')), { once: true })
        );
    });
}

function bindArrowNavHandlers(viewer) {
    ['prev', 'next'].forEach(dir => {
        const btn = document.querySelector(`li.viewer-${dir}`);
        if (!btn) return;
        ['click'].forEach(evt =>
            btn.addEventListener(evt, () => dir === 'prev' ? viewer.prev() : viewer.next(), { once: true })
        );
    });
}


function getViewerCanvasCenter(viewer) {
    const viewerRect = viewer.viewer.getBoundingClientRect();
    const canvasRect = viewer.canvas.getBoundingClientRect();

    return {
        x: canvasRect.left + canvasRect.width / 2 - viewerRect.left,
        y: canvasRect.top + canvasRect.height / 2 - viewerRect.top,
    };
}

function autoFitImage(viewer, img) {
    const oW = img.naturalWidth, oH = img.naturalHeight;
    const vW = img.offsetParent.clientWidth, vH = img.offsetParent.clientHeight;
    const isPortrait = oH > oW;
    let ratio;
    let alignTop = false;

    if (isPortrait && oH >= vH * 1.5 && oW * 3 <= oH && oW <= 300) {
        ratio = Math.min(vW / oW, 1);
        alignTop = true;
    } else if (oW > vW) {
        ratio = isPortrait
            ? vW / oW
            : Math.min(vW / oW, vH / oH);
        alignTop = isPortrait;
    } else if (isPortrait && oH >= vH * 1.5 && oW * 3 < oH) {
        ratio = 0.90;
        alignTop = true;
    } else if (isPortrait && oH >= vH * 1.5 && oW >= vW / 2) {
        ratio = vW / 2 / oW;
        alignTop = true;
    } else if (oH > vH) {
        ratio = Math.min((vW * 0.90) / oW, (vH * 0.90) / oH);
    } else {
        viewer.scale(1.1, 1.1);
        return;
    }

    const ratioHundredths = Math.floor(ratio * 100);
    ratio = (ratioHundredths - (ratioHundredths % 2)) / 100;

    viewer.zoomTo(ratio);
    if (alignTop) {
        console.log(`move Top`);
        const yOffset = (oH * ratio - vH) / 2 + (vH - img.clientHeight) / 4;
        viewer.move(0, yOffset);
    }
}


const request = (details) => new Promise((resolve, reject) => {
    details.onload = resolve;
    details.onerror = reject;
    details.ontimeout = reject;
    GM_xmlhttpRequest(details);
});

let openInTab = (url, openInBackground) => {
    return GM_openInTab(url, openInBackground);
};


function GetOnline(details) {
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: "GET",
            url: details.url,
            headers: {
                "User-Agent": navigator.userAgent, // 현재 브라우저의 User-Agent
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                "Referer": details.url, // 이전 페이지 정보
            },
            responseType: 'text',
            timeout: 60000,
            onload: function (resp) {
                //let container = document.implementation.createHTMLDocument().documentElement;
                //container.innerHTML = resp.responseText;
                resolve(resp);
            },
            onerror: function (err) {
                reject(err);
            },
            ontimeout: function (err) {
                reject(err);
            },
        });
    });
}

async function getURLFromPage(linkData, extractor, requestDetails, redirectDepth = 0) {

    // 이미 점검 중으로 등록된 호스트라면 요청 없이 즉시 스킵
    if (extractor.status === 'offline') {
        console.warn(`[Image Viewer] Skipped: ${extractor.id} is offline.`);
        return null;
    }

    const response = await getPageResponse({ url: linkData.url, ...requestDetails });
    const html = response.responseText;

    if (response.status >= 500) {
        console.warn(`[Image Viewer] Server error ${response.status}; setting status to offline: ${extractor.id}`);
        extractor.status = 'offline';
        return null;
    }

    else if (response.status === 400 || response.status === 404) {
        console.warn(`[Image Viewer] Not Found ${response.status}; ${linkData.url}`);
        return null;
    }


    if (!html) {
        console.warn(`[Image Viewer] Empty response from: ${linkData.url}`);
        return null;
    }


    if (extractor.status !== 'online') {
        const maintenanceKeywords = [
            /Service update/i,
            /extended downtime/i,
            /working around the clock to restore/i,
            /Under Maintenance/i,
            /Site is down/i,
            /502 Bad Gateway/i,
            /503 Service Unavailable/i
        ];

        const isMaintenancePage = maintenanceKeywords.some(pattern => pattern.test(html));

        if (isMaintenancePage) {
            console.warn(`[Image Viewer] Maintenance detected! Setting status to offline: ${extractor.id}`);

            // ★ 상태를 offline으로 변경 -> 이후 모든 요청 즉시 차단됨
            extractor.status = 'offline';
            return null;
        }
    }

    const redirectMatch = extractor.redirectURLRegExp?.exec(html);
    if (redirectMatch) {
        if (redirectDepth >= 1) {
            console.warn(`[Image Viewer] Too many intermediate pages: ${linkData.url}`);
            return null;
        }

        const redirectURL = redirectMatch.groups ? redirectMatch.groups.url : redirectMatch[1];
        if (!redirectURL) {
            console.warn(`[Image Viewer] Failed to get continuation URL: ${linkData.url}`);
            return null;
        }

        const nextURL = new URL(redirectURL.replace(/&amp;/g, '&'), response.finalUrl || linkData.url).href;
        console.log(`[Image Viewer] retry Direct: ${linkData.url} => ${nextURL}`)
        return getURLFromPage({ ...linkData, url: nextURL }, extractor, requestDetails, redirectDepth + 1);
    }

    // 정규식 추출
    const match = extractor.imageURLRegExp?.exec(html);
    let url = match ? (match.groups ? match.groups.url : match[1]) : null;

    if (!url) {
        console.debug('[Image Viewer] response check', {
            requestedUrl: linkData.url,
            finalUrl: response.finalUrl,
            status: response.status,
            bodyStart: response.responseText,
        });
        console.warn(`[Image Viewer] Failed to get URL from page source: ${linkData.url}`);
        return null;
    }

    return url.replace(/&amp;/g, '&');

}

// // 헤더 추가 코드
// async function NewgetURLFromPage(link, extractor, requestDetails = {}) {
//     // headers가 없으면 기본값으로 설정
//     const finalRequestDetails = {
//         ...requestDetails,
//         headers: {
//             "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
//             "User-Agent": navigator.userAgent,
//             ...(requestDetails.headers || {}) // 기존 headers가 있다면 병합
//         }
//     };

//     const html = await getPageHtml({ url: link.url, ...finalRequestDetails });
//     const match = extractor.imageURLRegExp?.exec(html);
//     let url = match ? (match.groups ? match.groups.url : match[1]) : null;
//     if (!url) {
//         console.error(`[Image Viewer] Failed to get URL from page source: ${link.url}`);
//     }
//     return url;
// }




async function getPageResponse(requestDetails) {
    //console.log(requestDetails)
    return request(requestDetails);
}


//================================================================================
// 3. 동적 데이터 생성 및 전역 변수
//================================================================================
const extractorsActive = siteModules.filter(module => module.enabled);
const extractorsByID = extractorsActive.reduce((result, extractor) => {
    result[extractor.id] = extractor;
    return result;
}, {});


const urlExtractor = {
    async getImageURL(link) {
        const extractor = extractorsByID[link.host];
        if (!extractor) {
            console.error(`[Image Viewer] No active extractor found for host: ${link.host}`);
            return null;
        }
        const imageURL = await extractor.getURL(link, extractor);
        if (!imageURL) {
            console.error(`[Image Viewer] Failed to get URL for ${link.host}:${link.url}`);
        }
        return imageURL;
    },
    getExtractorByHost(hostId) {
        return extractorsByID[hostId];
    },
    getHostExtractorMatcher() {
        let previousExtractor;
        return (url) => {
            if (previousExtractor && previousExtractor.linkRegExp.test(url)) {
                return previousExtractor;
            }
            const extractor = extractorsActive.find((e) => e.linkRegExp.test(url));
            if (extractor) {
                previousExtractor = extractor;
                return extractor;
            }
            return null;
        };
    },
};

const getExtractor = urlExtractor.getHostExtractorMatcher();

function sortCaseInsensitive(items, getValue) {
    return items
        .map((value, index) => ({ index, value: getValue(value).toLowerCase() }))
        .sort((a, b) => {
            if (a.value > b.value) {
                return 1;
            }
            if (a.value < b.value) {
                return -1;
            }

            return 0;
        })
        .map((m) => items[m.index]);
}


const CLASSES = {
    imageLink: 'js-image-link',
    imageLinkOpenInNew: 'js-image-link-open-in-new',
    zoomIcon: 'iv-icon--type-zoom',
    openInNewIcon: 'iv-icon--type-open-in-new',
    imageLinkHover: 'iv-icon--hover',
    brokenImageIcon: 'iv-icon--type-image-broken',
    loadingIcon: 'iv-icon--type-loading',
    processing: 'iv-processing',
    loading: 'iv-image-view__image--loading',
    thumbnail: 'iv-image-view__image--thumbnail',
    open: 'iv-image-view--open',
    single: 'iv-image-view--single',
    fullHeight: 'iv-image-view--full-height',
    iconExpand: 'iv-icon--type-expand',
    iconShrink: 'iv-icon--type-shrink',
    grabbing: 'iv-image--grabbing',
    buttonActive: 'iv-icon-button--active',
    imageView: 'ViewerImage',
};

const SELECTORS = {
    imageLink: `.${CLASSES.imageLink}`,
    imageOpenInNewLink: `.${CLASSES.imageLinkOpenInNew}`,
};

const EMPTY_SRC =
    'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEAAAAALAAAAAABAAEAAAI=';

const TRANSITION_DURATION = 350;

let PreLoadDB = [];


const ExpandTagQueue = new Queue();
let ExpandTagTimer = null;

function processNextExpandTag() {
    const el = ExpandTagQueue.dequeue();
    if (!el) {
        ExpandTagTimer = null;
        return;
    }

    if (!el.classList.contains('unfolded')) {
        let P = el.nextElementSibling;
        const targetNode = P || el.parentElement;

        if (targetNode) {
            const observer = new MutationObserver((mutations, obs) => {
                P = el.nextElementSibling;
                if (P) {
                    // 1. P 내부에서 새로 생성된 접힘 태그(.sp-head) 감지 및 observe 등록
                    const newExpandTags = P.querySelectorAll('.sp-head.folded.clickable:not(.unfolded)');
                    newExpandTags.forEach(newEl => ExpandTag.observe(newEl));

                    // 2. P 내부 이미지 감지 시 queue 처리
                    if (P.querySelectorAll('a img').length) {
                        if (typeof queue !== 'undefined') {
                            queue.enqueue(P);
                        }
                        obs.disconnect();

                        if (typeof ManagementWorking !== 'undefined' && typeof queue !== 'undefined' && !ManagementWorking && !queue.isEmpty()) {
                            if (typeof Management === 'function') Management();
                        }
                    }
                }
            });

            // targetNode(P 또는 부모) 변경 사항 관찰 시작
            observer.observe(targetNode, { childList: true, subtree: true });

            // 클릭 동작 수행
            el.click();

            // 클릭 즉시 동기적으로 요소가 생성된 경우 예외 처리
            P = el.nextElementSibling;
            if (P) {
                const immediateNewTags = P.querySelectorAll('.sp-head.folded.clickable:not(.unfolded)');
                immediateNewTags.forEach(newEl => ExpandTag.observe(newEl));

                if (P.querySelectorAll('a img').length) {
                    if (typeof queue !== 'undefined') {
                        queue.enqueue(P);
                    }
                    observer.disconnect();
                }
            }
        }

        ExpandTag.unobserve(el);
    }

    if (typeof ManagementWorking !== 'undefined' && typeof queue !== 'undefined' && !ManagementWorking && !queue.isEmpty()) {
        if (typeof Management === 'function') Management();
    }

    ExpandTagTimer = setTimeout(processNextExpandTag, 50);

}

const ExpandTag = new IntersectionObserver(entries => {
    for (const entry of entries) {
        const el = entry.target;
        if (!el.classList.contains('unfolded')) {
            ExpandTagQueue.enqueue(el);
        }
    }

    if (ExpandTagTimer === null && !ExpandTagQueue.isEmpty()) {
        processNextExpandTag();
    }
}, {
    root: null,
    rootMargin: "0px 0px 1000px 0px",
    threshold: 0
});

function AtoBLinks(link) {
    let linkAtoB = /(\/|=)(aHR0c[a-zA-z0-9]+={0,2})($|\/|\?|&|-?-?;?)/.exec(link.href);
    console.log(linkAtoB);
    link.href = atob(linkAtoB[2]).replace(/\?site=.+/, '');
    return link;
}



const linkCommonClasses = [
    'iv-image-link',
    //'iv-icon--hover',
    //'iv-icon--size-button',
];

function mixedContentUpGrade(node) {
    const upgradeUrl = url => {
        ['fastpic', 'imagebam'].forEach(host => {
            if (new RegExp(`^http://(?:[^./:?#]+\\.)*${host}(?:[.:/?#]|$)`, 'i').test(url)) {
                url = url.replace(/^http:/, 'https:');
            }
        });
        return url;
    };

    const links = Array.from(node.querySelectorAll('a[href*="/redirect.php?url"], a[href*="imagebam"], a[href*="fastpic"]'));    

    for (const item of links) {
        const m = item.href.match(/redirect\.php\?url=(.*)/i);
        if (m) {
            item.href = decodeURIComponent(m[1]).replace(/\&ver.*/, '');
        }
        const link2you = item.href.match(/https?:\/\/link2you\.ru\/\d+\/(http.+)/i);
        if (link2you) {
            item.href = decodeURIComponent(link2you[1]).replace(/\&ver.*/, '');
        }

        item.href = upgradeUrl(item.href);
    }

    const images = Array.from(node.querySelectorAll('img[src*="imagebam"], img[src*="fastpic"]'));

    for (const image of images) {
        image.src = upgradeUrl(image.src);
    }
}

/**
 * Returns an array of { link, img, thumbnailUrl } for every candidate image
 * under `root` that hasn’t been marked with `processedClass` yet.
 */
function collectImageLinks(root, processedClass = 'ivChecked') {
    const items = [];

    root.querySelectorAll(`a:not(.${processedClass}) > img, a:not(.${processedClass}) > * > img`)
        .forEach(img => {
            if (img.matches('.ClickAbleItem')) return;
            if (img.closest('.post-content')) return;

            const link = img.closest('a');
            if (!link) return;

            let thumb = img.src;
            if (thumb.startsWith('data:image') ||
                link.href && thumb && extractRootDomain(thumb) !== extractRootDomain(link.href)) {
                // look for lazy attributes
                for (const attr of img.attributes) {
                    if (lazyAttributesMap[attr.name]) {
                        thumb = attr.value;
                        break;
                    }
                }
            }

            items.push({ link, img, thumbnailUrl: thumb });
        });

    //console.log('collectImageLinks: ', items);

    return items;
}

function enqueueFullSizeIfNeeded(link, img) {
    if (img.matches('.ClickAbleItem')) return;

    if (img.src.startsWith('blob:')) {
        link.dataset.ivThumbnail = link.href;
        return;
    }

    const enqueueIfEligible = () => {
        if (ImageExists(img) && !ImageBigSize(img)) {
            getFullSizeQueue.enqueue(link);
            getFullSizeManagement();
        }
    };

    image.getSize(img)
        .then(enqueueIfEligible)
        .catch(error => console.error(error));

}


function CheckViewerList(node) {
    const items = collectImageLinks(node);
    // Filter by extractor availability:
    //console.log('CheckViewerList: ', items);
    return items.some(({ link }) => Boolean(getExtractor(link.href)));
}

async function initViewer(node) {
    // 1) Collect & filter
    const items = collectImageLinks(node)
        .filter(({ link }) => getExtractor(link.href));

    if (items.length === 0) {
        return items;  // nothing to initialize
    }

    // 2) Annotate each link + start IO
    for (const { link, thumbnailUrl, img } of items) {

        link.classList.add('ivChecked');

        const extractor = getExtractor(link.href);
        link.dataset.ivHost = extractor.id;
        link.dataset.ivThumbnail = thumbnailUrl;

        const isNewTab = extractor.viewMode === 'new-tab';

        link.setAttribute('title', isNewTab ? 'Open in new tab' : 'Open viewer');
        link.classList.add(
            ...linkCommonClasses,
            ...(isNewTab
                ? [CLASSES.imageLinkOpenInNew, CLASSES.openInNewIcon]
                : [CLASSES.imageLink])
        );

        if (extractor.status === 'offline') {
            console.warn(`[Image Viewer] Skipped: ${extractor.id} is offline.`);
            image.markAsBroken(link);
            rememberOfflineImage(link);
            continue;
        }

        enqueueFullSizeIfNeeded(link, img);
    }
    // 3) Return the items for any further use
    return items;
}

function AddEvent(el) {
    el.addEventListener('click', (event) => {
        const clicked = event.target.closest('.ViewerGallery');
        if (clicked) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            viewer.update();
            ViewerList.clear();
            const galleries = document.querySelectorAll('.ViewerGallery');
            const index = Array.from(galleries).indexOf(clicked); // ← 현재 클릭한 것의 인덱스            
            viewer.view(index);  // el 대신 index 사용
        }
    }, true);
}


function ImageBigSize(image) {
    if (/contents\.fc2\.com|blob:/.test(image.src)) return false;
    let big = false;
    const W = image.naturalWidth;
    const H = image.naturalHeight;

    if (W >= 600) {
        big = true;
    }
    else if (W >= 500 && H >= 500) {
        big = true;
    }
    else if (W >= 400 && H >= 600) {
        big = true;
    }
    return big;
}


function ImageExists(image) {
    const W = image.naturalWidth;
    const H = image.naturalHeight;

    if (image.dataset.loaded === "false" || (W <= 1 && H <= 1)) {
        const link = image.closest('a');
        link.classList.remove('ViewerGallery');
        //viewer.update()
        ViewerList.delete(link);
        viewerUpdate();
        return false;
    }

    const RootDomain = extractRootDomain(image.src);

    const noImageDimensions = {
        'imagetwist.com': [{ w: 177, h: 142 }],
        'pimpandhost.com': [{ w: 200, h: 200 }],
        'filesor.com': [{ w: 200, h: 200 }],
        'pixhost.to': [{ w: 257, h: 126 }],
        'pixhost.cc': [{ w: 257, h: 126 }],
        'pixroute.com': [{ w: 350, h: 337 }],
        'imagevenue.com': [{ w: 150, h: 150 }, { w: 180, h: 150 }, { w: 240, h: 240 }],
        'imgclick.com': [{ w: 362, h: 70 }],
        'imgur.com': [{ w: 161, h: 81 }],
        'postimg.cc': [{ w: 320, h: 320 }],
        'fastpic.org': [{ w: 150, h: 113 }, { w: 150, h: 150 }],
        'fastpic.ru': [{ w: 150, h: 113 }, { w: 150, h: 150 }],
        'imgbox.com': [{ w: 240, h: 240 }],
        'imageban.ru': [{ w: 150, h: 150 }],
        'imagebam.com': [{ w: 240, h: 240 }],
    };

    const dimensions = noImageDimensions[RootDomain];
    if (!dimensions) return true; // no known "no image" dimensions for this domain

    // Check if image size matches any known "no image" dimension
    const result = dimensions.some(dim => dim.w === W && dim.h === H);

    if (result) {
        const link = image.closest('a');
        link.classList.remove('ViewerGallery');
        //viewer.update()
        ViewerList.delete(link);
        viewerUpdate();
    }
    return !result;
}


const image = {
    async getFullSizeURL(link) {

        const imageHost = link.dataset.ivHost;
        const extractor = urlExtractor.getExtractorByHost(imageHost);

        // ★ offline 상태면 네트워크 및 파싱 진입 전 즉시 종료
        if (extractor && extractor.status === 'offline') {
            image.markAsBroken(link);
            rememberOfflineImage(link);
            return null;
        }

        let imageURL = link.dataset.ivImgUrl;
        let img = link.querySelector('img');

        if (imageURL) {
            completedImageURLs.set(link.href, imageURL);
            link.classList.add('ViewerGallery');
            link.dataset.status = 'online';
            return imageURL;
        }

        const thumbnailURL = link.dataset.ivThumbnail;


        if (!thumbnailURL || !imageHost) {
            throw new Error(
                '[image-viewer] Either thumbnail URL or host is not set'
            );
        }

        try {
            imageURL = await urlExtractor.getImageURL({
                url: link.href,
                thumbnailURL,
                host: imageHost,
            });
        } catch (error) {
            if (extractor && extractor.status !== 'online') {
                rememberOfflineImage(link);
            }
            throw error;
        }

        if (!imageURL) {
            image.markAsBroken(link);
            if (extractor && extractor.status !== 'online') {
                rememberOfflineImage(link);
            }
            link.classList.remove('ViewerGallery');
            //viewer.update()
            ViewerList.delete(link);
            viewerUpdate();
            return null;
        }

        if (extractor && extractor.status !== 'online') {
            extractor.status = 'online';
            if (offlineImageLinks.get(extractor.id) && !retryingOfflineExtractors.has(extractor.id)) {
                console.log(`Retry Offline Images`);
                retryOfflineImages(extractor);
            }
        }

        try {
            const extractor = urlExtractor.getExtractorByHost(imageHost);
            if (extractor.viewMode === 'origin-download') {
                if (img.src.startsWith('blob:')) {
                    imageURL = img.src;
                } else {
                    imageURL = await image.loadAsBlob(imageURL);
                }
            }

        } catch {
            image.markAsBroken(link);
            link.setAttribute('target', '_blank');
        }

        link.dataset.ivImgUrl = imageURL;
        completedImageURLs.set(link.href, imageURL);
        link.classList.add('ViewerGallery');
        link.dataset.status = 'online';
        AddEvent(img);
        //viewer.update()
        ViewerList.add(link);
        viewerUpdate();
        return imageURL;
    },

    preload(url, onSizeGet) {
        return new Promise((resolve, reject) => {
            const imageObject = new Image();

            imageObject.addEventListener('load', () => resolve());
            imageObject.addEventListener('error', reject);

            imageObject.src = url;

            if (onSizeGet) {
                image.getSize(imageObject).then(onSizeGet);
            }
        });
    },


    CheckOnline(url) {
        return new Promise((resolve, reject) => {
            console.log(url);
            GM_xmlhttpRequest({
                method: "GET",
                url: url,
                responseType: 'blob',
                timeout: 600000,
                onload: function (resp) {
                    console.log(url, resp.status);
                    //resolve(resp.status)
                    if (resp.status == 200) {
                        resolve(window.URL.createObjectURL(resp.response));
                    }
                    else {
                        console.log(url, resp.status);
                        reject(resp.status);
                    }
                },
                onerror: function (error) {
                    console.log(url, error.status);
                    reject(error);
                },
                ontimeout: function (error) {
                    console.log(url, 'timeout');
                    reject(error);
                }
            });
        });
    },

    async loadAsBlob(url) {
        const origin = new URL(url).origin;

        const response = await request({
            url,
            headers: {
                referer: origin,
                origin,
            },
            responseType: 'blob',
        });
        //console.log(response, response.status);
        return URL.createObjectURL(response.response);
    },

    getSize(img) {
        img.removeAttribute('loading');
        return new Promise((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
                resolve({ width: img.naturalWidth, height: img.naturalHeight, isLoaded: img.complete });
            } else {

                const cleanEvent = (img) => {
                    img.removeEventListener('load', onImgLoad);
                    img.removeEventListener('error', onImgError);
                }

                const onImgLoad = () => {
                    cleanEvent(img);
                    resolve({ width: img.naturalWidth, height: img.naturalHeight, isLoaded: img.complete });
                };
                const onImgError = () => {
                    cleanEvent(img);
                    console.log('이미지 로딩 에러!', img);
                    resolve({ width: 0, height: 0, isLoaded: false }); // 에러 시 처리
                };
                img.addEventListener('load', onImgLoad);
                img.addEventListener('error', onImgError);
            }
        });
    },
    markAsBroken(link) {
        link.dataset.status = 'offline';
    },
    markAsAvailable(link) {
        const extractor = urlExtractor.getExtractorByHost(link.dataset.ivHost);
        const isNewTab = extractor.viewMode === 'new-tab';

        delete link.dataset.status;
        link.setAttribute('title', isNewTab ? 'Open in new tab' : 'Open viewer');
        link.classList.add(
            ...linkCommonClasses,
            ...(isNewTab
                ? [CLASSES.imageLinkOpenInNew, CLASSES.openInNewIcon]
                : [CLASSES.imageLink])
        );
    },
};

const mutCallback = (mutationsList) => {

    const addSet = new Set();
    const mixedSet = new Set();
    for (const { addedNodes } of mutationsList) {
        for (const node of addedNodes) {
            if (!(node instanceof HTMLElement)) continue;
            const skip = node.closest('div.viewer-container');

            if (skip) continue;

            if (node.tagName === 'IMG' && /imagebam|fastpic/i.test(node.src)) {
                const P = node.closest('div, section, article') || node.parentElement?.parentElement;
                if (P && P.nodeName !== 'BODY') {
                    mixedSet.add(P);
                }
            } else if (node.tagName === 'A' && /redirect\.php\?url|imagebam|fastpic/i.test(node.href)) {
                const P = node.closest('div, section, article') || node.parentElement?.parentElement;
                if (P && P.nodeName !== 'BODY') {
                    mixedSet.add(P);
                }
            } else if (node.querySelector('a[href*="/redirect.php?url"], a[href*="imagebam"], a[href*="fastpic"], img[src*="imagebam"], img[src*="fastpic"]')) {
                const P = node.closest('div, section, article') || node.parentElement;
                if (P && P.nodeName !== 'BODY') {
                    mixedSet.add(P);
                }
            }

            let imgs = [];

            // 1️⃣ node 자체가 img
            if (node.tagName === 'IMG') {
                imgs = [node];
            }
            // 2️⃣ node 안에 img 포함
            else {
                imgs = node.querySelectorAll?.('a img') || [];
            }

            for (const img of imgs) {
                /*
                if (/faleno\.jp\/top\/wp-content\/uploads/.test(img.src)) {
                    convertImages([img]);
                }
                    */
                const link = img.closest('a');
                if (!link || link.classList.contains('ivChecked')) continue;
                const P = link.closest('div, section, article') || link.parentElement?.parentElement;
                if (P && P.nodeName !== 'BODY') {
                    addSet.add(P);
                }
            }
        }
    }

    for (const node of mixedSet) {
        mixedContentUpGrade(node);
    }

    if (addSet.size) {
        for (const el of addSet) {
            queue.enqueue(el);
        }
        if (!ManagementWorking && !queue.isEmpty()) {
            Management();
        }
    }
};
// 옵저버 설정 (기존과 동일하지만, 대상 범위가 중요합니다)
const attributesobserver = new MutationObserver(mutCallback);

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}


document.addEventListener("DOMContentLoaded", () => {

    mixedContentUpGrade(document);

    if (/javarchive\.com\/.*\.html/.test(PageURL)) {
        let Links = document.querySelectorAll('a[href*="https://pixhost.to/show"]');
        Array.from(Links).forEach(async (el) => {
            if (el.innerText === 'CLICK HERE!') {
                el.children[0].remove();
                const ImageTag = document.createElement('img');
                ImageTag.src = await CheckThumbnail(el.href);
                el.appendChild(ImageTag);
            }
        });
        Links = document.querySelectorAll('a[href*="javstore.net/images"]');
        Array.from(Links).forEach(el => {
            if (el.innerText === 'CLICK HERE!') {
                el.children[0].remove();
                const ImageTag = document.createElement('img');
                const thumbnailExtension = el.href.split('.').pop() ?? '';
                ImageTag.src = el.href.replace('.' + thumbnailExtension, '.th.' + thumbnailExtension);
                el.appendChild(ImageTag);
            }
        });

        const container = document.getElementById('lightgallery');

        if (!container) return;

        // 1️⃣ 이벤트 제거 (clone)
        const newContainer = container.cloneNode(true);
        container.replaceWith(newContainer);

        // 2️⃣ 링크 변환 + img 수집 동시에 처리
        const imageLinks = [];

        newContainer.querySelectorAll('li').forEach(li => {
            const a = li.querySelector('a');
            const img = li.querySelector('img');

            if (!img) return;

            const original = li.dataset.src || img.src;

            // 링크 설정
            if (a) {
                a.href = original;
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
            }

            // 변환 대상 필터
            if (/^https:\/\/storage\d+-cdn\.contents\.fc2\.com\/file/i.test(img.src)) {
                imageLinks.push(img);
            }
        });

        if (imageLinks.length > 0) {
            convertImages(imageLinks).then(() => {
                console.log('이미지 변환 완료!');
                newContainer.querySelectorAll('li').forEach(li => {
                    li.querySelector('a').classList.remove('ivChecked');
                });
                initViewer(newContainer);
            });
        }
    }


}, { once: true });

window.addEventListener("load", () => {
    const viewerCss = GM_getResourceText("VIEWER_CSS");
    AddStyles(viewerCss, 'ViewerCSS');
    Start();
}, { once: true });


async function convertImages(list) {
    await Promise.all(list.map(async (el) => {
        try {
            const blobSrc = await image.loadAsBlob(el.src);
            el.src = blobSrc;
        } catch (e) {
            console.warn('이미지 실패:', el.src);
        }
    }));
}

async function Start() {
    startTime = performance.now();

    /*
    const falenoImages = document.querySelectorAll('img[src*="faleno.jp/top/wp-content/uploads/"]');

    Array.from(falenoImages).forEach(async (el) => {
        convertImages([el]);
    });
    */


    let Ex = [];
    if (/(rutracker\.org|pornolab\.net|trupornolabs.org)/.test(PageURL)) {
        const AutoExpandTag = '.sp-head.folded.clickable:not(.unfolded)';
        Ex = [...document.querySelectorAll(AutoExpandTag)];
        Ex.forEach(el => {
            ExpandTag.observe(el);
        });
    }

    if (!/javarchive\.com\/.*\.html/.test(PageURL) && !Ex?.length && !CheckViewerList(document.body)) {
        return (`No Image Viewer Item`);
    }

    console.log('Start Image Viewer!!!!!!');

    AddStyles(styles, 'Viewer');


    document.body.setAttribute('id', 'ViewerJS');

    AddViewer();

    Array.from(document.querySelectorAll('img[src*="filesor.com"]')).forEach((el) => {
        el.replaceWith(el);
    });

    initViewer(document.body)
        .then(async e => {
            if (e.length) {
                attributesobserver.observe(document.body, { subtree: true, childList: true });
            }
            else if (Ex?.length) {
                attributesobserver.observe(document.body, { subtree: true, childList: true });
            }
        })
        .catch(() => {
            console.log('initViewer Error');
        });



    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) getFullSizeManagement();
    });

    console.log(`Start Logic time: ${performance.now() - startTime} ms`);

}


function CheckThumbnail(url) {
    let Thumbnail, imageName;
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: "GET",
            url: url,
            responseType: 'document',
            headers: { referer: document.location.href, origin: document.location.href },
            onload: async function (resp) {
                if (resp.response) {
                    imageName = url.split('/').pop()?.replace('.html', '');
                    Thumbnail = resp.response.querySelector('img[src*="' + imageName + '"]');
                    if (Thumbnail) {
                        resolve(Thumbnail.src.replace('//img', '//t').replace('/images/', '/thumbs/'));
                    }
                }
                else {
                    console.log(resp);
                    reject(resp.response);
                }
            },
            onerror: function (error) {
                console.log(error);
                CheckThumbnail(url);
                //reject(resp.response);
            }
        });
    });
}



//Mutil images preload
function PreloadImages(PreLoadDB) {
    //console.log(PreLoadDB)
    if (PreLoadDB?.length > 0) {
        new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = function () {
                resolve(img);
            };
            img.onerror = img.onabort = function () {
                reject(img);
            };
            img.src = PreLoadDB[0];
        }).then(() => {
            PreLoadDB.shift();
            if (PreLoadDB?.length > 0) {
                PreloadImages(PreLoadDB);
            }
        })
            .catch((img) => {
                console.log(img);
                img.style.backgroundImage = "url(" + PreLoadDB[0] + ")";
            });
    }
}
