// ==UserScript==
// @name         Universal Image Previewer (CORS Bypass)
// @grant        GM_xmlhttpRequest
// @connect      *
// @match        https://sukebei.nyaa.si/view/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=nyaa.si
// @grant        GM_addStyle
// ==/UserScript==
(function () {
    'use strict';

    GM_addStyle(`
.image-masonry {
    display: flex;
    align-items: flex-start;
    box-sizing: border-box;
    flex-wrap: wrap;
    gap: 5px;
}

.image-masonry > a,
.image-masonry > img {
    width: auto;
    max-width: calc(40% - 10px) !important;
    height: auto;
    display: block;
    border-radius: 5px;
    cursor: zoom-in;
}

.image-masonry img {
   border-radius: 5px;
}

#img-zoom-container {
    position: fixed;
    top: 0; left: 0;
    width: 100vw;
    height: 100vh;
    background: rgba(0, 0, 0, 0.85);
    z-index: 10000;
    display: none;
    overflow-y: auto;
    cursor: zoom-out;
    text-align: center;
    padding: 20px 0;
    align-items: center;
    justify-content: center;
}

#img-zoom-container img {
    display: inline-block;
    vertical-align: middle;
    max-width: 95vw;
    max-height: 95vh;
    height: auto !important;    
    box-shadow: 0 0 30px rgba(0,0,0,0.5);
    border-radius: 5px;
    cursor: zoom-out;
}

body.modal-open {
    overflow: hidden;
}

.pending-deep-preview {
    display: block !important;
    width: 100%;
    min-height: 200px;
    background: #f0f0f0 url('https://i.gifer.com/ZKZg.gif') no-repeat center !important;
    background-size: 50px 50px !important;
}
`);

    const SITE_CONFIGS = [
        {
            id: 'imagetwist',
            domains: [],
            pathPattern: /imagetwist\.com\/[a-z0-9]{8,15}\//i,
            imageSourceSelector: 'img.pic.img.img-responsive[src]',
            getReferer: (url) => url,
            directLoad: false
        },
        {
            id: 'xxxwebdlxxx',
            domains: ['xxxwebdlxxx.top', 'xxxwebdlxxx.org'],
            pathPattern: /^https:\/\/xxxwebdlxxx\.(top|org)\/.*\.html/i,
            imageSourceRegExp: /img class='centred_resized' src='([^"]+?)'/i,
            getReferer: (url) => url,
            directLoad: true
        },
        {
            id: 'pixhost',
            domains: ['pixhost.to'],
            pathPattern: /\/upload\/(?!ib\/)/i,
            imageSourceRegExp: /img id="image" src="([^"]+)"/i,
            getReferer: (url) => url,
            directLoad: true
        },
        {
            id: 'imagevenue',
            domains: ['imagevenue.com'],
            pathPattern: /\/upload\/(?!ib\/)/i,
            imageSourceRegExp: /<img src="([^"]+)" class="img-fluid"/i,
            getReferer: (url) => url,
            directLoad: true
        },
        {
            id: 'cosplay18',
            domains: ['cosplay18.pics', 'pig69.com', 'ai18.pics'],
            pathPattern: /\/upload\/(?!ib\/)/i,
            transform: (url) => {
                if (url.includes('/upload/') && !url.includes('/upload/ib/')) {
                    return url.replace('/upload/', '/upload/ib/');
                }
                return url;
            },
            directLoad: true
        },
        {
            id: 'papakatsu',
            domains: ['papakatsu.co'],
            pathPattern: /papakatsu\.co\/upload\/image/i,
            imageSourceRegExp: /<img src="([^"]+?\.papakatsu\.co\/upload\/uploads\/[^"]+)"/i,
            getReferer: (url) => url,
            directLoad: true
        },
        {
            id: 'krav',
            domains: ['kr-av.com', 'xxpics.org'],
            pathPattern: /\/upload/i,
            imageSourceRegExp: /<img src="([^"]+?\/upload\/Application[^"]+)"/i,
            getReferer: (url) => url,
            directLoad: true
        },
        {
            id: 'fileviewer',
            domains: [],
            pathPattern: /\/uploads?\/(?!Application\/)/i,
            imageSourceSelector: '.fileviewer-file img[src], img.fileviewer-file[src]',
            directLoad: true
        },        
        {
            id: 'african18',
            domains: [],
            pathPattern: /african18\.com\/a\//i,
            imageSourceSelector: '.fileviewer-file img[src], img.fileviewer-file[src]',
            directLoad: true
        },
        {
            id: 'imagehaha',
            domains: ['imagehaha.com'],
            pathPattern: /\/[a-z0-9]{8,15}\//i,
            imageSourceRegExp: /<img[^>]+src="([^"]+)"[^>]+class="pic img img-responsive"/i,
            directLoad: true,
            getReferer: (url) => url
        }
    ];

    // ==========================================
    // ⚡ 1. getConfig 빠른 조회를 위한 Domain Map 인덱싱 (O(1))
    // ==========================================
    const configDomainMap = new Map();
    const pathOnlyConfigs = SITE_CONFIGS.filter(cfg => cfg.domains.length === 0);
    SITE_CONFIGS.forEach(cfg => {
        cfg.domains.forEach(domain => {
            const lowerDomain = domain.toLowerCase();
            if (!configDomainMap.has(lowerDomain)) {
                configDomainMap.set(lowerDomain, []);
            }
            configDomainMap.get(lowerDomain).push(cfg);
        });
    });

    const getConfig = (url) => {
        try {
            const hostname = new URL(url).hostname.toLowerCase();

            // Map에서 해당 도메인을 정확히 매칭하거나, 서브도메인을 포함하는 설정 검색
            for (const [domain, configs] of configDomainMap.entries()) {
                if (hostname === domain || hostname.endsWith('.' + domain)) {
                    const matchedConfig = configs.find(cfg =>
                        !cfg.pathPattern || cfg.pathPattern.test(url)
                    );
                    if (matchedConfig) return matchedConfig;
                }
            }

            return pathOnlyConfigs.find(cfg => cfg.pathPattern.test(url)) || null;
        } catch (e) {
            // 잘못된 URL 형태일 경우 예외 처리
            return null;
        }
        return null;
    };

    // 중복 요청 방지를 위한 실행 중인 URL Map
    const activeRequests = new Set();
    const imageSourceCachePrefix = 'universal-image-previewer:src:';

    function getCachedImageSource(pageUrl) {
        try {
            return localStorage.getItem(imageSourceCachePrefix + pageUrl);
        } catch (error) {
            console.warn('이미지 URL 캐시를 읽지 못했습니다:', error);
            return null;
        }
    }

    function cacheImageSource(pageUrl, imageSource) {
        try {
            localStorage.setItem(imageSourceCachePrefix + pageUrl, imageSource);
        } catch (error) {
            console.warn('이미지 URL 캐시를 저장하지 못했습니다:', error);
        }
    }

    function removeCachedImageSource(pageUrl) {
        try {
            localStorage.removeItem(imageSourceCachePrefix + pageUrl);
        } catch (error) {
            console.warn('이미지 URL 캐시를 삭제하지 못했습니다:', error);
        }
    }

    const skipTags = new Set(['script', 'style', 'textarea', 'code', 'pre']);
    const urlRegex = /https?:\/\/[^\s<>"'\[\]()]+(?:\([^\s<>"'\[\]()]+\)|[^\s<>"'\[\]().,?!:;\"'\]\)])/gi;
    const imageRegex = /\.(jpg|jpeg|png|gif|webp|bmp)(?:\?.*)?$/i;

    // ==========================================
    // ⚡ 2. console.log(config); 중복 실행 완전 방지
    // ==========================================
    async function loadDeepPreview(pageUrl, imgElement) {
        // 이미 완료되었거나 요청 중인 Element는 즉시 반환
        if (imgElement.dataset.status === 'loading' || imgElement.dataset.status === 'done') {
            return;
        }

        const config = getConfig(pageUrl);
        if (!config) return;

        // 동일 URL로 이미 진행 중인 network call이 있다면 element 상태만 지정 후 대기
        imgElement.dataset.status = 'loading';

        function displayImageSource(imageSource, fromCache = false) {
            const handleLoadFailure = () => {
                imgElement.dataset.status = 'failed';
                if (fromCache) {
                    removeCachedImageSource(pageUrl);
                    imgElement.dataset.status = 'loading';
                    fetchPage(pageUrl);
                }
            };

            imgElement.onload = () => {
                imgElement.dataset.status = 'done';
                imgElement.classList.remove('pending-deep-preview');
                imgElement.style.minHeight = "auto";
                imgElement.style.background = "none";
                imgElement.style.opacity = "1";
            };
            imgElement.onerror = handleLoadFailure;

            if (config.directLoad) {
                imgElement.src = imageSource;
            } else {
                GM_xmlhttpRequest({
                    method: "GET",
                    url: imageSource,
                    responseType: "blob",
                    headers: { "Referer": config.getReferer ? config.getReferer(pageUrl) : "" },
                    onload: function (imgRes) {
                        if (imgRes.status === 200) {
                            imgElement.src = URL.createObjectURL(imgRes.response);
                        } else {
                            handleLoadFailure();
                        }
                    },
                    onerror: handleLoadFailure
                });
            }
        }

        const cachedImageSource = getCachedImageSource(pageUrl);
        if (cachedImageSource) {
            displayImageSource(cachedImageSource, true);
            return;
        }

        function fetchPage(currentUrl) {
            // 리다이렉트 중복 추적 방지
            if (activeRequests.has(currentUrl)) return;
            activeRequests.add(currentUrl);

            GM_xmlhttpRequest({
                method: "GET",
                url: currentUrl,
                headers: {
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
                    "Accept-Language": "ja-JP,jp;q=0.9,en-US;q=0.8,en;q=0.7",
                    "Sec-Fetch-Dest": "document",
                    "Sec-Fetch-Mode": "navigate",
                    "Sec-Fetch-Site": "cross-site",
                    "Sec-Fetch-User": "?1",
                    "Upgrade-Insecure-Requests": "1",
                    "User-Agent": navigator.userAgent,
                    "Referer": currentUrl
                },
                onload: function (res) {
                    activeRequests.delete(currentUrl);

                    const refreshMatch = res.responseText.match(/<meta\s+http-equiv=["']refresh["']\s+content=["']\d+;\s*url=['"]?([^'"]+?)['"]?["']/i);

                    if (refreshMatch && refreshMatch[1]) {
                        let redirectUrl = refreshMatch[1];
                        if (!redirectUrl.startsWith('http://') && !redirectUrl.startsWith('https://')) {
                            try {
                                redirectUrl = new URL(redirectUrl, currentUrl).href;
                            } catch (e) {
                                console.error("URL 변환 실패:", e);
                            }
                        }
                        fetchPage(redirectUrl);
                        return;
                    }

                    let finalUrl;
                    if (config.imageSourceSelector) {
                        const responseDocument = new DOMParser().parseFromString(res.responseText, 'text/html');
                        const image = responseDocument.querySelector(config.imageSourceSelector);
                        const imageSource = image?.getAttribute('src');
                        if (imageSource) {
                            finalUrl = imageSource;
                        }
                    } else {
                        const match = res.responseText.match(config.imageSourceRegExp);
                        if (match && match[1]) finalUrl = match[1];
                    }

                    if (finalUrl) {
                        try {
                            finalUrl = new URL(finalUrl, currentUrl).href;
                        } catch (error) {
                            console.error('이미지 URL 변환 실패:', error);
                            imgElement.dataset.status = 'failed';
                            return;
                        }
                        cacheImageSource(pageUrl, finalUrl);
                        displayImageSource(finalUrl);
                    } else {
                        imgElement.dataset.status = 'failed';
                        imgElement.classList.remove('pending-deep-preview');
                        imgElement.alt = "Image not found";
                    }
                },
                onerror: () => {
                    activeRequests.delete(currentUrl);
                    imgElement.dataset.status = 'failed';
                }
            });
        }

        fetchPage(pageUrl);
    }

    function createImgTag(url) {
        const config = getConfig(url);

        if (config) {
            if (typeof config.transform === 'function') {
                const transformedUrl = config.transform(url);
                if (transformedUrl !== url) {
                    return `<img src="${transformedUrl}">`;
                }
            }

            if (config.imageSourceRegExp || config.imageSourceSelector) {
                return `<img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                 class="pending-deep-preview"
                 data-status="pending"
                 data-preview="${url}">`;
            }
        }

        else if (imageRegex.test(url)) {
            return `<img src="${url}">`;
        }

        return null;
    }

    function createFullLinkHTML(url) {
        const imgTag = createImgTag(url);
        if (imgTag) {
            return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="processed-link">${imgTag}</a>`;
        }
        return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="processed-link">${url}</a>`;
    }

    function processNodes(root = document.body) {
        if (root.classList && root.classList.contains('processed-link')) return;

        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null, false);
        let currentNode;
        const nodesToProcess = [];

        while (currentNode = walker.nextNode()) {
            const tagName = currentNode.nodeType === 1 ? currentNode.tagName.toLowerCase() : "";

            if (currentNode.nodeType === 1 && currentNode.classList.contains('processed-link')) continue;

            if (currentNode.nodeType === 1 && tagName === 'a') {
                if (skipTags.has(currentNode.parentNode?.tagName.toLowerCase())) continue;
                if (currentNode.querySelectorAll('img').length === 0) {
                    if (imageRegex.test(currentNode.href) || getConfig(currentNode.href)) {
                        nodesToProcess.push({ type: 'existing-link', node: currentNode });
                    }
                }
            }
            else if (currentNode.nodeType === 3 && !skipTags.has(currentNode.parentNode?.tagName.toLowerCase())) {
                if (currentNode.parentNode?.tagName.toLowerCase() !== 'a' && urlRegex.test(currentNode.nodeValue)) {
                    nodesToProcess.push({ type: 'text', node: currentNode });
                }
            }
        }

        nodesToProcess.forEach(item => {
            const { type, node } = item;
            if (!node || !node.parentNode) return;

            try {
                if (type === 'existing-link') {
                    const imgHtml = createImgTag(node.href);
                    if (imgHtml) {
                        node.classList.add('processed-link');
                        node.innerHTML = imgHtml;
                    }
                } else if (type === 'text') {
                    const text = node.nodeValue;
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = text.replace(urlRegex, url => createFullLinkHTML(url));

                    const fragment = document.createDocumentFragment();
                    while (tempDiv.firstChild) {
                        fragment.appendChild(tempDiv.firstChild);
                    }
                    node.replaceWith(fragment);
                }
            } catch (err) { console.warn(err); }
        });

        // ⚡ pending 상태인 img 태그들만 구별하여 호출
        root.querySelectorAll('.pending-deep-preview[data-status="pending"]').forEach(img => {
            loadDeepPreview(img.dataset.preview, img);
        });
    }

    function splitImageParagraphs() {
        const container = document.querySelector('#torrent-description');
        if (!container) return;

        const paragraphs = Array.from(container.querySelectorAll('p'));

        paragraphs.forEach(p => {
            const processedLinks = Array.from(p.querySelectorAll('a.processed-link')).filter(a => a.querySelector('img'));
            const soloImages = Array.from(p.querySelectorAll('img')).filter(img => !img.closest('a.processed-link'));
            const itemsToMove = [...processedLinks, ...soloImages];

            if (itemsToMove.length === 0) return;

            const masonry = document.createElement('div');
            masonry.className = 'image-masonry';

            itemsToMove.forEach(item => {
                masonry.appendChild(item);
            });

            p.querySelectorAll('br').forEach(br => br.remove());

            if (!p.textContent.trim()) {
                p.replaceWith(masonry);
            } else {
                p.after(masonry);
            }
        });
    }

    processNodes();
    splitImageParagraphs();

    // Zoom 모달 생성
    const zoomContainer = document.createElement('div');
    zoomContainer.id = 'img-zoom-container';
    document.body.appendChild(zoomContainer);

    const zoomImg = document.createElement('img');
    zoomContainer.appendChild(zoomImg);

    zoomContainer.onclick = () => {
        zoomContainer.style.display = 'none';
        document.body.classList.remove('modal-open');
        zoomImg.src = '';
    };

    document.addEventListener('click', (e) => {
        const clickedImg = e.target.closest('.image-masonry img');
        if (!clickedImg) return;

        e.preventDefault();
        zoomImg.src = clickedImg.src;
        zoomContainer.style.display = 'flex';
        document.body.classList.add('modal-open');
        zoomContainer.scrollTop = 0;
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            zoomContainer.style.display = 'none';
            document.body.classList.remove('modal-open');
            zoomImg.src = '';
        }
    });

    // ⚡ Observer 중복 바인딩 제거 및 최적화
    const observer = new MutationObserver((mutations) => {
        const parentsToProcess = new Set();

        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType === 1 && node.classList.contains('processed-link')) continue;

                const parent = node.parentNode;
                if (parent && parent.nodeType === 1) {
                    if (parent.classList.contains('processed-link')) continue;
                    parentsToProcess.add(parent);
                }
            }
        }

        if (parentsToProcess.size > 0) {
            parentsToProcess.forEach(parent => processNodes(parent));
            splitImageParagraphs();
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });
})();