// ==UserScript==
// @name         eyny Copy Links
// @namespace    http://tampermonkey.net/
// @version      2026.11.22
// @description  try to take over the world!
// @author       You
// @include      /eyny\.com\/forum\.php\?mod=viewthread/
// @include      /eyny\.com\/thread-.*\.html/
// @include      https://*.eyny.com/home.php?mod=space*
// @include      https://*.eyny.com/forum.php?mod=forumdisplay*
// @grant        GM_setClipboard
// @grant		 GM_addStyle
// @grant		 GM_openInTab
// @run-at       document-body
// @grant		 GM_xmlhttpRequest
// @connect      localhost
// @connect      *
// @grant        unsafeWindow
// @require      https://cdn.jsdelivr.net/npm/tldts@7.5.5/dist/index.umd.min.js
// @require      https://raw.githubusercontent.com/DandyClubs/CopyLinksCommonJS/main/CopyLinksCommonJS.js
// @require      https://raw.githubusercontent.com/DandyClubs/CopyLinksCommonJS/main/Masonry.js
// @require      https://raw.githubusercontent.com/DandyClubs/CopyLinksCommonJS/main/extractMetaInfoLinks.user.js
// @require      https://code.jquery.com/jquery-4.0.0.min.js
// @require      https://cdn.jsdelivr.net/npm/viewerjs@1.15.2/dist/viewer.min.js
// @resource     VIEWER_CSS https://cdn.jsdelivr.net/npm/viewerjs@1.15.2/dist/viewer.min.css
// @grant        GM_getResourceText
// @exclude      /www\.eyny\.com\/forum\.php\?mod=viewthread.*dateline$/
// @noframes
// ==/UserScript==

// ====================================================================================
// 전역 변수 및 상수 정의
// ====================================================================================

const FontAwesomeCSS = function () {
    let css = document.createElement('link')
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css'
    css.rel = 'stylesheet'
    css.type = 'text/css'
    document.getElementsByTagName('head')[0].appendChild(css)
}
const viewerCss = GM_getResourceText("VIEWER_CSS");
GM_addStyle(viewerCss);

GM_addStyle(`
    @import url('https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c&family=Nanum+Gothic&family=ZCOOL+KuaiLe&display=swap');

    .CopyItemIcon, .CloseIcon, .ThanksReply {
        cursor: pointer !important;
        color: dodgerblue !important;
        vertical-align: middle;
    }

    .CopyNotice {
        position: fixed !important;
        font-family: 'Nanum Gothic', 'M PLUS Rounded 1c', 'ZCOOL+KuaiLe', sans-serif !important;
        margin-left: auto;
        margin-right: auto;
        border-radius: 4px;
        color: white !important;
        background: rgba(255, 165, 0, 0.85) !important;
        padding: .25em 1em;
        z-index: 999999999 !important;
        white-space: pre;
        text-shadow: initial !important;
        text-align: left;
        line-height: 1.25em;
        font-weight: initial !important;
        font-style: initial !important;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 20;
        -webkit-box-orient: vertical;
    }

    .CopyItemBox{
        right: 25%;
        left: auto;
        top: 40%;
        margin: 0 auto;
        max-width: max-content;
        position: fixed !important;
        word-spacing: .5rem;
        padding: .25em;
        font-style: initial !important;
        text-align: center;
        color: dodgerblue !important;
        background-color:transparent !important;
        text-shadow: -1px 0px white, 0px 1px white, 1px 0px white, 0px -1px white;
        display: flex;
        align-items: center;
    }

    .CopyItemBox i{
        margin: .25em;
        padding: .25em;
    }
    .CenterBox {
        right: 50%;
        left: auto;
        margin: 0 auto;
        max-width: max-content;
        position: fixed !important;
        word-spacing: .5rem;
        font-style: initial !important;
        text-align: center;
        color: dodgerblue !important;
        padding: 1px 0.5em 1px 0.25em !important;
        border-radius: .25em !important;
        -webkit-box-sizing: border-box !important;
        box-sizing: border-box !important;
        z-index: 9999 !important;
    }

    .ToTop {
        font-style: initial !important;
        text-align: center;
        cursor: pointer;
        padding: .25em !important;
        background-color:transparent !important;
        text-shadow: -1px 0px white, 0px 1px white, 1px 0px white, 0px -1px white;
    }

    .State {
        display: inline;
        font-weight: bold;
        text-align: center;
        vertical-align: middle;
        font-family: 'Noto Sans', sans-serif !important;
        padding: .25em !important;
        font-style: italic !important;
        background-color:transparent !important;
    }

    .CopyButton, .ClearButton {
        font-style: initial !important;
        word-spacing: .5rem;
        cursor: pointer;
        background-color:transparent !important;
        text-shadow: -1px 0px white, 0px 1px white, 1px 0px white, 1px -1px white;
    }
        .image-masonry {
    position: relative;
    width: 100%;
    background: rgba(0, 0, 0, 0.03);
    border-radius: 10px;
    transition: opacity 0.6s ease, height 0.3s ease;
    opacity: 0;
    visibility: hidden;
}

/* 완료 시 스피너 숨기기 및 본체 보이기 */
.image-masonry.layout-done {
    opacity: 1;
    visibility: visible;
    background: transparent;
    background: none !important;
}
.image-masonry-item {
	position: absolute;
	box-sizing: border-box;
	transition: all 0.4s cubic-bezier(0.25, 0.1, 0.25, 1);
	overflow: hidden !important;
}

.image-masonry-item img {
    width: 100%;
    height: 100%;
    object-fit: cover; /* 비율 유지하며 꽉 채우기 */
    border-radius: 8px;
    display: block;
}

.viewer-backdrop {
        background-color: rgba(0, 0, 0, 0.8) !important;
    }

.image-loader {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 15px;
    padding: 20px;
}

/* 원형 프로그레스 바 */
.progress-circle {
    width: 60px;
    height: 60px;
    border-radius: 50%;
    /* --p 변수에 따라 채워짐 */
    background: radial-gradient(closest-side, white 80%, transparent 0),
                conic-gradient(#4da3ff calc(var(--p) * 1%), #d9e9ff 0);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: --p 0.3s ease; /* 부드러운 애니메이션 (브라우저 지원 필요) */
}

`);



// 폰트 크기 및 DPI 관련 변수를 최상위에 선언
const getDPI = window.devicePixelRatio;
const defaultFontSize = getDefaultFontSize();
const PAGE_URL = window.location.href;
const extractRootDomain = (url) => tldts.getDomain(url, { allowPrivateDomains: true }) || new URL(url).hostname.toLowerCase();
const ROOT_DOMAIN = extractRootDomain(PAGE_URL);

// 필터링 및 정규식 상수를 최상위에 정의
const SKIP_FILTER = new RegExp('rapidgator\\.net\\/folder\\/|windfiles\\.com|mypikpak\\.com|pricing\\?aff|mega\\.nz\\/aff|katfile\\..+\\/(free|users\\/)\\d+|developershome|md5file\\.com|attachment|premium|upgrade|javascript|search|SKIP|#$|^\\/|^(?=.*' + ROOT_DOMAIN + ').*$');
const SKIP_CLASS_NAMES = ['adead_link', 'autohyperlink', 'social-icon'];
const TITLE_KEYS = ['影片名稱', '電子書名稱', '檔案名稱', '資源格式', '影片名称', '本片名稱'];
const TITLE_EXPR = new RegExp(`(?:${TITLE_KEYS.join('|')})`);
// 1) 라벨 앞부분(【影片名稱】： 등) 제거용
const PREFIX_RE = new RegExp(
  `^[\\s\\S]*?(?:${TITLE_KEYS.join('|')})\\s*】?\\s*[：:＝=\\-–—]*\\s*`
);

// 2) 제목 뒤 꼬리표(용량, 포맷 태그, 깨진 【9.15Gb 등) 제거용
const SUFFIX_MARKER_RE = /용량|影片大小|檔案大小|容量|格式|\d+(?:\.\d+)?\s*(?:MB|GB|TB|M|G)(?![A-Za-z0-9])|\b(?:KF|WF)\b|無碼|有碼|中字|繁中|簡中/i;
const BRACKET_PAIRS = new Map([
  ['(', ')'],
  ['[', ']'],
  ['【', '】'],
  ['（', '）']
]);
const SUFFIX_RE = new RegExp(
  `(?:` +
    `\\s*[\\[\\(]\\s*(?:MP4|MKV|AVI|WMV|ISO|ZIP|RAR|7Z)[^\\]\\)]*[\\]\\)].*$` +
    `|\\s+[@＠]?(?:KF|WF|無碼|有碼|中字|繁中|簡中).*$` +
    `|\\s*$` +
  `)`,
  'i'
);
const SkipTitle = `@KF(無限速，KF更網域,舊檔址 katfile.com 改 katfile.cloud 即可)`;
const containerSelector = 'div#postlist td[id^="postmessage"]';
let titles = [];

// 동적으로 할당될 변수들
let area, infoArea;
let titleDBIndex = [];
let rootDomainDB;
let folderLinksExpand = false;
let linksDB = [];
let analysisResultsPromise;

// DOM 요소 변수들
let centerBox = null;
let toTopButton = null;
let clearButton = null;
let copyButton = null;
let stateElement = null;


const PageURL = window.location !== window.parent.location ? document.referrer : document.location.href;

const forumList = document.querySelectorAll('div#wp.wp div#pt.bm.cl div.z a');
const matchText = [...forumList].some((elem) => elem.textContent === '18+收藏俱樂部');

if (matchText) {
    return;
}

const siteRules = [
    {
        regex: /eyny\.com\/(forum\.php\?mod=viewthread|thread.+\.html)/,
        separatorSelector: ['title-row'],
        area: extractContent(document.querySelector('div#postlist td[id^="postmessage"]')),
        priority: ['3840', '1920', '1280', '720'],
        coverImage: '',
        useResolution: true,
        getPureTitle: (raw) => extractPureTitle(raw),        
        passwordRegex: /(解壓密碼|解壓縮密碼)】[：:]?(.*?)\s*(.+)/,
        breakPoint: [
            // [소스코드 기반] 빨간색(#ff0000) font 태그 내부에 어떤 문자/문장/줄바꿈이 와도 중단점으로 감지
            // /<font[^>]*size="\d"[^>]*>\s*<font[^>]*color="#ff0000"[^>]*>[\s\S]*?<\/font>\s*<\/font>/i,
            /<font[^>]*style="background-color:red"[^>]*>[\s\S]*?<font[^>]*size="\d"[^>]*>\s*<strong>\w+<\/strong>\s*<\/font>\s*<\/font>/i,
            /<font[^>]*style="background-color:yellow"[^>]*>[\s\S]*?<font[^>]*size="\d"[^>]*>\s*\w+\s*<\/font>\s*<\/font>/i,

            // [텍스트 기반] 기존 중단점 목록
            '需要存取權',
            '想看A片更多:',
            '複製代碼',
            '溫馨小小建議及下載小技巧',
            '更多優質影片',
            '解壓縮出現錯誤',
            '其他影片分享',
            '其他精彩主題',
            '其他影片載點',
            'uBlock Origin',
        ],
        filterLinksRegex: /frdl\.(io|my)\/|filefox\.cc|katfile\.|clicknupload\.click|mega\.nz\/file|drive\.google\.com\/file\/|ddownload\.com|krakenfiles\.com|send\.now|rg\.to|rapidgator\.net|uploadgig\.com/,
        SKIPFILTER: new RegExp('rapidgator\\.net\\/folder\\/|windfiles\\.com|mypikpak\\.com|pricing\\?aff|mega\\.nz\\/aff|katfile\\.(com|cloud|online)\\/(free|users\\/)|developershome|md5file\\.com|attachment|premium|upgrade|javascript|search|SKIP|#$|^\\/|^(?=.*' + ROOT_DOMAIN + ').*$'),
    },
]


// 사이트별 특별 규칙 적용
const rule = siteRules.find((r) => r.regex.test(PageURL));

function extractTitles(rule) {

    if (!rule.area) {
        console.error("대상 요소가 유효하지 않습니다.");
        return [];
    }

    const textGroups = [];
    let currentGroup = [];

    const flushGroup = () => {
        if (currentGroup.length > 0) {
            textGroups.push(currentGroup);
            currentGroup = [];
        }
    };

    const collectTextGroups = (node) => {
        for (const child of node.childNodes) {
            if (child.nodeType === Node.TEXT_NODE) {
                currentGroup.push(child);
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                if (child.nodeName === 'BR' || child.nodeName === 'HR') {
                    if (child.nodeName === 'BR' && currentGroup.length > 0) {
                        const currentText = currentGroup.map(textNode => textNode.textContent).join('');
                        const hasTitleWithoutValue =
                            TITLE_EXPR.test(currentText) &&
                            !currentText.replace(PREFIX_RE, '').trim();

                        if (hasTitleWithoutValue) continue;
                    }

                    flushGroup();
                } else if (child.nodeName === 'P') {
                    flushGroup();
                    collectTextGroups(child);
                    flushGroup();
                } else if (child.matches('img, .ignore_js_op, .image-masonry, .image-masonry-item')) {
                    flushGroup();
                } else {
                    collectTextGroups(child);
                }
            }
        }
    };

    collectTextGroups(rule.area);
    flushGroup();

    const collectTitles = [];
    const seenTitles = new Set();

    for (const textNodes of textGroups) {
        const raw = textNodes.map(node => node.textContent).join('');
        const titleMatch = TITLE_EXPR.test(raw);
        if (titleMatch) {
            const titleText = extractPureTitle(raw);
            if (titleText && !seenTitles.has(titleText)) {
                seenTitles.add(titleText);
                collectTitles.push({ textNodes });
            }
        }
    }

    console.log("제목 UI 대상 텍스트 노드 그룹:", collectTitles);
    return collectTitles;
}

function linkifyNodes(root) {
    // TreeWalker를 사용하여 실제 텍스트 노드만 골라냅니다.
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    const nodes = [];

    while (walker.nextNode()) {
        const node = walker.currentNode;
        // 이미 <a> 태그 안에 있는 텍스트는 건너뜁니다.
        cleanContent(node);
        if (node.parentNode.tagName === 'A' || node.parentNode.closest('a')) {
            if (node.textContent.startsWith('[url]http')) {
                nodes.push(node);
            } else {
                continue;
            }
        }
        nodes.push(node);
    }

    // URL 정규식 (http/https로 시작하는 문자열)
    const urlRegex = /(https?:\/\/[^\s()<>]+\b)/gi;

    nodes.forEach(node => {
        const text = node.textContent.replace(/\[\/?url\]/gi, '');
        const parentA = node.parentNode?.closest('a');
        if (parentA) {
            /**
             * CASE 1: 기존 <a> 태그 내부에 URL 텍스트가 중첩된 경우
             * 기존 <a>의 텍스트를 청소하고, 새 <a>를 형제로 삽입합니다.
             */
            const matches = text.match(urlRegex);
            if (matches) {
                matches.forEach(url => {
                    // (1) 기존 노드에서 [url], [/url] 및 해당 URL 주소 텍스트 제거
                    node.textContent = node.textContent
                        .replace(/\[\/?url\]/gi, '')
                        .replace(url, '')
                        .trim();

                    // (2) 새로운 <a> 태그 생성
                    const newA = document.createElement('a');
                    newA.href = url;
                    newA.textContent = url;
                    newA.target = "_blank";
                    newA.rel = "noopener noreferrer";

                    // (3) 기존 <a> 태그의 바로 뒤에 삽입 (이웃 노드화)
                    parentA.parentNode.insertBefore(newA, parentA.nextSibling);
                });
            }
        } else {
            if (urlRegex.test(text)) {
                const fragment = document.createDocumentFragment();
                let lastIndex = 0;

                // 정규식을 초기화하고 매칭되는 모든 URL 처리
                urlRegex.lastIndex = 0;
                let match;
                while ((match = urlRegex.exec(text)) !== null) {
                    // URL 이전의 일반 텍스트 추가
                    if (match.index > lastIndex) {
                        fragment.appendChild(document.createTextNode(text.substring(lastIndex, match.index)));
                    }

                    // <a> 태그 생성 및 추가
                    const url = match[0];
                    const a = document.createElement('a');
                    a.href = url;
                    a.textContent = url;
                    a.target = "_blank"; // 새창 열기
                    a.rel = "noopener noreferrer";
                    fragment.appendChild(a);

                    lastIndex = urlRegex.lastIndex;
                }

                // 남은 뒷부분 텍스트 추가
                if (lastIndex < text.length) {
                    fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
                }
                node.parentNode.replaceChild(fragment, node);
            }
        }
    });
    return root;
}

function cleanContent(node) {

    node.textContent = node.textContent.replace(
        /\[(backcolor|color)=rgb\[\s*\d+\s*,\s*\d+\s*,\s*\d+\]\]/gi,
        ''
    );

}

function extractContent(element) {
    if (!element) {
        console.error("대상 요소가 유효하지 않습니다.");
        return null;
    }


    Array.from(element.querySelectorAll('div.aimg_tip')).forEach(el => el.remove());


    // 1. 복사된 내용을 담을 새로운 가상 컨테이너(<div>)를 생성합니다.
    const Container = document.createElement('div');

    const matchedTitles = Array.from(element.querySelectorAll('*')).filter(el =>
        TITLE_EXPR.test(el.textContent)
    );


    const lastTitleElement = matchedTitles[matchedTitles.length - 1];

    let strongKF = null;

    if (lastTitleElement) {
        // 3. 모든 strong 태그 중 조건에 맞고, '마지막 타이틀'보다 뒤에 있는 첫 번째 요소 찾기
        strongKF = Array.from(element.querySelectorAll('strong')).find(el => {
            const isKF = /k\s*[\u00A0\s]*f\s*:/i.test(el.textContent);
            const isAfterLastTitle = (lastTitleElement.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);

            return isKF && isAfterLastTitle;
        });
    }

    if (!strongKF) {
        console.log("KF strong 태그를 찾지 못했습니다. 원본 전체를 복사하여 반환합니다.");
        // KF 태그를 찾지 못하면 원본 <td>의 내용을 모두 복사하여 반환합니다.
        return linkifyNodes(element);
    }

    // 3. strongKF가 포함된 가장 바깥쪽의 <td> 직계 자식 노드를 찾습니다.
    let childNodesContainer = strongKF;
    // 부모가 원본 <td> 요소(element)가 아닐 때까지 거슬러 올라갑니다.
    while (childNodesContainer.parentNode !== element && childNodesContainer.parentNode) {
        childNodesContainer = childNodesContainer.parentNode;
    }

    // 4. 복사를 중단할 노드(첫 번째 <br>)를 찾습니다.
    // linkContainer의 다음 형제 노드부터 시작합니다.
    let stopNode = null;
    let current = childNodesContainer.nextSibling;

    while (current) {
        // 요소 노드인지 확인하고, <br> 태그인지 확인합니다.
        if (current.nodeType === 1 && current.nodeName.toUpperCase() === 'BR') {
            stopNode = current;
            break; // 복사를 중단할 첫 번째 <br> 노드를 찾으면 중단
        }
        current = current.nextSibling;
    }

    // 5. <td>의 자식 노드를 처음부터 순회하며 stopNode 직전까지 복사합니다.
    const childNodesToCopy = Array.from(element.childNodes);
    let copyStopped = false;

    for (const node of childNodesToCopy) {

        // 6. 복사를 멈춰야 하는 노드(<br>)를 만나면 복사 플래그를 설정하고 루프를 종료합니다.
        if (node === stopNode) {
            copyStopped = true;
            break;
        }

        // 7. 현재 노드를 복사하여 새로운 컨테이너에 추가합니다.
        // deep: true를 사용하여 노드와 그 자식 노드까지 모두 복사합니다.
        const clonedNode = node.cloneNode(true);
        Container.appendChild(clonedNode);
    }

    if (copyStopped) {
        console.log("필요한 내용만 복사하여 가상 요소에 담았습니다. (첫 번째 <br> 직전까지)");
    } else {
        console.log("복사를 멈출 <br> 노드를 찾지 못해 모든 내용을 복사했습니다.");
    }

    // 8. 조작된 내용만 담고 있는 새로운 가상 컨테이너(<div>)를 반환합니다.
    return linkifyNodes(Container);
}


async function getAnalysisResults() {
    if (!analysisResultsPromise) {
        analysisResultsPromise = analyzePage(rule);
    }

    try {
        return await analysisResultsPromise;
    } catch (error) {
        analysisResultsPromise = null;
        throw error;
    }
}

window.addEventListener('storage', (e) => {
    rootDomainDB = JSON.parse(localStorage.getItem(ROOT_DOMAIN)) || [];
    if (centerBox) {
        stateElement.innerText = `${rootDomainDB?.length} | ${PackageList(rootDomainDB)?.length}`;
        clearButton.style.color = "dodgerblue";
        copyButton.style.color = "dodgerblue";
    }
});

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

function getViewportCenterPivot() {
    return {
        x: window.innerWidth / 2,
        y: window.innerHeight / 2,
    };
}

function initImageGallery(wrappers) {
    wrappers.forEach(wrapper => {
        // Viewer.js 인스턴스 생성
        const viewer = new Viewer(wrapper, {
            url: (img) => {
                // 원본 이미지가 data-src 등에 있다면 해당 주소를 리턴
                return img.src;
            },
            viewed({ detail: { image } }) {
                autoFitImage(viewer, image);
            },
        });

        const zoom = viewer.zoom;
        viewer.zoom = function (ratio, showTooltip, pivot) {
            return zoom.call(this, ratio, showTooltip, pivot || getViewportCenterPivot());
        };
        viewer.toggle = function () {
            const ratio = this.imageData.ratio === 1 ? this.imageData.oldRatio : 1;
            this.zoomTo(ratio, true, getViewportCenterPivot());
            return this;
        };

        // Masonry 아이템 내의 이미지 클릭 시 이벤트 전파를 통해 Viewer 실행
        wrapper.querySelectorAll('img').forEach(img => {
            img.style.cursor = 'pointer';
            img.addEventListener('click', (e) => {
                // Viewer.js가 내부적으로 클릭을 감지하지만,
                // 명시적으로 실행하고 싶을 때 사용
                viewer.view(e.target);
            });
        });
    });
}



// ====================================================================================
// 함수 정의
// ====================================================================================

function MakeIcon() {
    // CenterBox 아이콘 생성 로직 (이전 응답과 동일)
    const iconHTML = `
        <div class="CenterBox">
            <i class="ToTop fa-solid fa-circle-chevron-up"></i>
            <i class="ClearButton far fa-minus-square"></i>
            <i class="CopyButton fas fa-paste"></i>
            <i class="State"></i>
        </div>
    `;
    document.querySelector("body").insertAdjacentHTML('afterbegin', iconHTML);

    centerBox = document.querySelector(".CenterBox");
    if (centerBox) {
        toTopButton = centerBox.querySelector(".ToTop");
        clearButton = centerBox.querySelector(".ClearButton");
        copyButton = centerBox.querySelector(".CopyButton");
        stateElement = centerBox.querySelector('.State');
    }

    const baseFontSize = (1 / (getDPI / 1.5)) * (16 / defaultFontSize);
    const stateFontSize = baseFontSize * 0.65;

    if (centerBox) {
        centerBox.style.setProperty('font-size', baseFontSize + 'rem', 'important');
    }
    if (stateElement) {
        stateElement.style.setProperty('font-size', stateFontSize + 'rem', 'important');
    }

    if (toTopButton) {
        toTopButton.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (clearButton) {
        clearButton.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            clearUrls();
        });
    }

    if (copyButton) {
        copyButton.addEventListener("click", event => {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            clipPaste();
        });
    }

    (async () => {
        rootDomainDB = JSON.parse(localStorage.getItem(ROOT_DOMAIN)) || [];
        if (stateElement) {
            stateElement.innerText = `${rootDomainDB?.length} | ${PackageList(rootDomainDB)?.length}`;
        }
    })();

    if (!document.querySelector('.CopyItemIcon') && document.querySelector('.pg_viewthread') && document.querySelector('.plc.ptm.pbn > div.y')) {

        const copyItemHTML = `
        <div class="CopyItemBox">
            <i class="CopyItemIcon fa-regular fa-clipboard"></i>            
            <i class="CloseIcon fa-regular fa-circle-xmark"></i>
            <i class="ThanksReply fa-solid fa-heart"></i>
        </div>
    `;

        document.querySelector('body').insertAdjacentHTML('beforeend', copyItemHTML);
        document.querySelector('body').insertAdjacentHTML('afterend', '&nbsp;&nbsp;<div class="CopyNotice" style="display: none;"></div>');

        // 삽입된 DOM 요소들을 변수에 저장하여 재사용합니다.


        const copyItemBox = document.querySelector('.CopyItemBox');
        const copyItemIcon = copyItemBox.querySelector('.CopyItemIcon');
        const closeIcon = copyItemBox.querySelector('.CloseIcon');
        const thanksReplyIcon = copyItemBox.querySelector('.ThanksReply');

        const textarea = document.querySelector("div.area textarea#fastpostmessage");
        const submitButton = document.querySelector('form#fastpostform table tbody tr td.plc p.ptm.pnpost button#fastpostsubmit.pn.pnc.vm');
        if (textarea && submitButton) {
            thanksReplyIcon.style.visibility = 'visible';
        } else {
            thanksReplyIcon.style.visibility = 'hidden';
        }

        const copyTitleArea = document.querySelector('div#postlist.pl table tbody tr td.plc.ptm.pbn h1.ts');

        const fontHeight = parseFloat(window.getComputedStyle(copyTitleArea).fontSize) / defaultFontSize;
        const iconSize = Math.min((1 / (getDPI / 1.5)) * (16 / defaultFontSize), fontHeight);

        copyItemIcon.style.setProperty('font-size', `${iconSize}rem`, 'important');

        // 이벤트 리스너 할당
        copyItemIcon.addEventListener("click", function (e) {
            e.preventDefault();
            copyItemIcon.style.setProperty('color', 'Orange', 'important');
            CopyProcess();
        });

        closeIcon.addEventListener("click", function (e) {
            e.preventDefault();
            window.open('', '_self').close();
        });

        thanksReplyIcon.addEventListener("click", function (e) {
            e.preventDefault();

            if (textarea && submitButton) {
                textarea.value = '謝謝大大分享讓我們有影片可以看';
                submitButton.click();
                thanksReplyIcon.style.setProperty('color', 'Orange', 'important');
            }
        });
    }
}

async function clearUrls() {
    if (clearButton) {
        clearButton.style.color = "Orange";
        clearButton.style.setProperty('font-size', `${(1 / (getDPI / 1.5)) * (16 / defaultFontSize)}rem`, 'important');
    }
    localStorage.removeItem(ROOT_DOMAIN);
    rootDomainDB = [];
    if (stateElement) {
        stateElement.innerText = `${rootDomainDB?.length} | ${PackageList(rootDomainDB)?.length}`;
    }
}

async function clipPaste() {
    if (copyButton) {
        copyButton.style.color = "Orange";
        copyButton.style.setProperty('font-size', `${(1 / (getDPI / 1.5)) * (16 / defaultFontSize)}rem`, 'important');
    }
    rootDomainDB = JSON.parse(localStorage.getItem(ROOT_DOMAIN)) || [];
    JDownloaderDB(rootDomainDB);
}

async function FoldertoFileLinks(targetLink) {
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET',
            url: targetLink,
            onload: function (response) {
                linksDB.push({ U: targetLink, R: AddDB(response.responseText, 'div#files_list div.file-item div.link a') });
                resolve(response.responseText);
            },
            onerror: function (error) {
                console.error('Request failed for', targetLink, ':', error);
                reject(error);
            }
        });
    });
}

function AddDB(data, selector) {
    const container = document.implementation.createHTMLDocument().documentElement;
    container.innerHTML = data;
    const links = container.querySelectorAll(selector);
    return Array.from(links).map(link => link.href);
}


async function CopyItems(titleIndex = null) {
    const linksDB = [];
    let noticeText = '';

    const copyNotice = document.querySelector('.CopyNotice');
    if (rule) {
        const results = await getAnalysisResults();
        if (titleIndex !== null && results.length !== titles.length) {
            console.error(`제목 UI와 분석 결과 개수가 달라 개별 복사를 중단합니다. UI: ${titles.length}, 분석 결과: ${results.length}`);
            return;
        }

        const selectedResult = titleIndex === null ? null : results[titleIndex];
        if (titleIndex !== null && !selectedResult) {
            console.warn(`해당 인덱스의 분석 결과를 찾을 수 없습니다: ${titleIndex}`);
            return;
        }
        const matchingResults = selectedResult ? [selectedResult] : results;

        for (const x of matchingResults) {
            console.log('current Object: ', x)
            if (SkipTitle === x.title) continue;
            const title = byteLengthOfCheck(x.title) > 241 ? byteLengthOf(x.title, 241).trim() : x.title
            for (const currentlink of x.links) {

                if (SKIP_FILTER.test(currentlink)) {
                    continue;
                }
                const U = currentlink;
                const T = title;
                const P = x.password;
                const S = PAGE_URL;
                linksDB.push({ U, T, P, S });
                updateDB(U, T, P, S);
            }
        }

        if (!linksDB.length) return;

        const uniqueTitle = [...new Set(linksDB.map(x => x.T))];
        for (const title of uniqueTitle) {
            noticeText += title + "\n";
            noticeText += GetMatchLinks(title, linksDB) + "\n";
        }

        if (copyNotice) {
            copyNotice.innerHTML = `<code>${noticeText}</code>`;
        }
        localStorage.setItem(ROOT_DOMAIN, JSON.stringify(rootDomainDB));
        if (stateElement) {
            stateElement.innerText = `${rootDomainDB?.length} | ${PackageList(rootDomainDB)?.length}`;
        }
        JDownloaderDB(linksDB);
    }
}
function PackageList(linksDB) {
    if (linksDB?.length > 0) {
        let uniqueTitle = [...new Set(linksDB.map(x => x.T))];
        return uniqueTitle;
    } else {
        return [];
    }
}

function updateDB(target, urlTitle, password, source) {
    const searchResult = rootDomainDB.find((x) => x.U === target);
    if (searchResult) {
        searchResult.T = urlTitle;
        searchResult.P = password;
        searchResult.S = source;
    } else {
        rootDomainDB.push({ U: target, T: urlTitle, P: password, S: source });
    }
    return rootDomainDB;
}

function FindPassWord(db, start, end) {
    const passwordLine = db.slice(start, end + 1)
        .find(line => /【解壓密碼】：|【密碼】:|【解压密码】：/.test(line));

    if (passwordLine) {
        return passwordLine.replace(/【解壓密碼】：|【密碼】:|【解压密码】：/, '')
            .replace(/^\s?無/, '')
            .trim();
    }
    return null;
}

function JDownloader(JdownloaderData, PackageName, PW, Source) {
    if (!JdownloaderData) return;

    // JDownloader API 규격에 맞춘 Payload 구조 ({ params: [...] })
    const payload = {
        params: [
            {
                autostart: false,
                autoExtract: true,
                packageName: PackageName || null,
                sourceUrl: Source || null,
                links: JdownloaderData,
                extractPassword: PW || null,
                //downloadPassword: PW || null             
            }
        ]
    };

    GM_xmlhttpRequest({
        method: "POST",
        url: "http://localhost:3128/linkgrabberv2/addLinks",
        headers: {
            "Content-Type": "application/json"
        },
        data: JSON.stringify(payload),
        onload: function (response) {
            //console.log("JDownloader 3128 응답 성공:", response.status, response.responseText);
        },
        onerror: function (err) {
            console.error("JDownloader 3128 통신 오류:", err);
            alert("JDownloader 통신에 실패했습니다.");
        }
    });
}

function JDownloaderDB(linksDB) {
    const uniqueTitle = [...new Set(linksDB.map(x => x.T))] || [...new Set(linksDB.map(x => x.U))];
    uniqueTitle.forEach(title => JDownloader(GetMatchLinks(title, linksDB), title, GetMatchPassWord(title, linksDB), GetMatchSource(title, linksDB)));
}

function GetMatchLinks(text, linksDB) {
    try {
        const matchingLinks = linksDB
            .filter(u => text.includes(u.T))
            .map(l => l.U)
            .join('\r\n');
        return matchingLinks;
    } catch (err) {
        console.error(err, text, linksDB);
        return '';
    }
}

function GetMatchProperty(text, linksDB, property) {
    try {
        const match = linksDB.find(u => text.includes(u.T));
        return match ? match[property] : false;
    } catch (err) {
        console.error(err, text, linksDB);
        return false;
    }
}

function GetMatchPassWord(text, linksDB) {
    return GetMatchProperty(text, linksDB, 'P');
}

function GetMatchSource(text, linksDB) {
    return GetMatchProperty(text, linksDB, 'S');
}


function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function processCopy(actionToPerform) {
    if (!centerBox) {
        console.error('CenterBox element not found.');
        return;
    }

    const fixTop = centerBox.offsetTop + centerBox.offsetHeight;
    const fixLeft = centerBox.offsetLeft;
    $('.CopyNotice').css({
        "fontSize": ((1 / (getDPI / 1.5)) * 0.65 * (16 / defaultFontSize)) + 'rem',
        "top": fixTop,
        "left": fixLeft,
        "position": "absolute"
    });
    await actionToPerform();
    $('.CopyNotice').slideToggle('fast', 'linear');
    await sleep(2000);
    $('.CopyNotice').slideToggle('slow');
}

async function CopyProcess() {
    await processCopy(CopyItems);
}


function getDefaultFontSize() {
    const element = document.createElement('div');
    element.style.width = '1rem';
    element.style.display = 'none';
    document.body.append(element);

    const widthMatch = window.getComputedStyle(element).getPropertyValue('width').match(/\d+/);
    element.remove();
    if (!widthMatch || widthMatch.length < 1) {
        return null;
    }
    const result = Number(widthMatch[0]);
    return !isNaN(result) ? result : null;
}

function MatchRegex(area, regex, attributeToSearch) {
    const output = [];
    if (attributeToSearch) {
        for (let element of area.querySelectorAll(`[${attributeToSearch}]`)) {
            if (regex.test(element.getAttribute(attributeToSearch))) {
                output.push(element);
            }
        }
    } else {
        for (let element of area.querySelectorAll('*')) {
            for (let attribute of element.attributes) {
                if (regex.test(attribute.value)) {
                    output.push(element);
                }
            }
        }
    }
    return output;
}

function byteLengthOf(titleText, maxByte) {
    let result;
    let lineByte = 0;
    for (let i = 0; i < titleText.length; i++) {
        const code = titleText.charCodeAt(i);
        let charByte;
        if (code < 0x0080) {
            charByte = 1;
        } else if (code < 0x0800) {
            charByte = 2;
        } else if (code < 0xD800) {
            charByte = 3;
        } else if (code < 0xDC00) {
            const lo = titleText.charCodeAt(++i);
            if (i < titleText.length && lo >= 0xDC00 && lo <= 0xDFFF) {
                charByte = 4;
            } else {
                throw new Error("UCS-2 String malformed");
            }
        } else if (code < 0xE000) {
            throw new Error("UCS-2 String malformed");
        } else {
            charByte = 3;
        }
        lineByte += charByte;
        if (lineByte >= maxByte) {
            titleText = titleText.substr(0, i).replace(/(、|,)$/, '').trim();
            result = titleText + '…';
            break;
        }
    }
    return result ? result.trim() : titleText;
}

function byteLengthOfCheck(titleText) {
    let lineByte = 0;
    for (let i = 0; i < titleText.length; i++) {
        const code = titleText.charCodeAt(i);
        if (code < 0x0080) {
            lineByte += 1;
        } else if (code < 0x0800) {
            lineByte += 2;
        } else if (code < 0xD800) {
            lineByte += 3;
        } else if (code < 0xDC00) {
            const lo = titleText.charCodeAt(++i);
            if (i < titleText.length && lo >= 0xDC00 && lo <= 0xDFFF) {
                lineByte += 4;
            } else {
                throw new Error("UCS-2 String malformed");
            }
        } else if (code < 0xE000) {
            throw new Error("UCS-2 String malformed");
        } else {
            lineByte += 3;
        }
    }
    return lineByte;
}

function removeMarkedBracketGroups(text) {
    let result = '';

    for (let index = 0; index < text.length;) {
        const firstClosingBracket = BRACKET_PAIRS.get(text[index]);
        if (!firstClosingBracket) {
            result += text[index];
            index++;
            continue;
        }

        const closingBrackets = [firstClosingBracket];
        let end = index + 1;
        while (end < text.length && closingBrackets.length) {
            const nestedClosingBracket = BRACKET_PAIRS.get(text[end]);
            if (nestedClosingBracket) {
                closingBrackets.push(nestedClosingBracket);
            } else if (text[end] === closingBrackets[closingBrackets.length - 1]) {
                closingBrackets.pop();
            }
            end++;
        }

        const contentEnd = closingBrackets.length ? text.length : end - 1;
        if (SUFFIX_MARKER_RE.test(text.slice(index + 1, contentEnd))) {
            index = closingBrackets.length ? text.length : end;
        } else {
            result += text[index];
            index++;
        }
    }

    return result;
}

function extractPureTitle(raw) {
    if (!raw || !TITLE_EXPR.test(raw)) return '';

    const lines = raw.split(/\r?\n/).map(line => line.trim());
    const titleLineIndex = lines.findIndex(line => TITLE_EXPR.test(line));
    let targetLine = raw;

    if (titleLineIndex !== -1) {
        const titleLine = lines[titleLineIndex];
        const titleOnLabelLine = titleLine.replace(PREFIX_RE, '').trim();
        const followingTitleLine = lines.slice(titleLineIndex + 1).find(Boolean);
        targetLine = titleOnLabelLine || !followingTitleLine
            ? titleLine
            : `${titleLine} ${followingTitleLine}`;
    }

    return removeMarkedBracketGroups(targetLine.replace(PREFIX_RE, ''))
        .replace(SUFFIX_RE, '')
        .replace(/\s+\[/g, ' [')
        .replace(/^[\s:：]+|[\s:：]+$/g, '')
        .trim();
}


async function init(container) {
    const modifyContainerHtml = (element) => {
        element.querySelectorAll('p[align="left"]').forEach((paragraph) => {
            const firstChild = paragraph.firstChild;
            if (
                paragraph.childNodes.length === 1 &&
                firstChild?.nodeType === Node.TEXT_NODE &&
                firstChild.textContent === ']'
            ) {
                paragraph.remove();
            } else if (
                firstChild?.nodeType === Node.TEXT_NODE &&
                firstChild.textContent.startsWith(']')
            ) {
                firstChild.textContent = firstChild.textContent.slice(1);
            }
        });

        element.querySelectorAll('br').forEach((lineBreak) => {
            let sibling = lineBreak.nextSibling;
            const whitespaceNodes = [];

            while (
                sibling &&
                sibling.nodeType === Node.TEXT_NODE &&
                /^\s*$/.test(sibling.textContent)
            ) {
                whitespaceNodes.push(sibling);
                sibling = sibling.nextSibling;
            }

            if (whitespaceNodes.length && sibling?.nodeName === 'BR') {
                whitespaceNodes.forEach((node) => node.remove());
            }
        });
    };

    modifyContainerHtml(container);

    const wrappers = createSectionMasonry(container);
    initImageGallery(wrappers);
    const loaders = new Map();

    for (const wrapper of wrappers) {
        //wrapper.style.visibility = 'visible';

        // 첨부파일 이미지 형태의 로더 생성
        const loader = document.createElement("div");
        loader.className = "image-loader";
        loader.innerHTML = `
            <div class="progress-circle" style="--p: 0"></div>
        `;

        wrapper.before(loader);
        loaders.set(wrapper, loader);
    }

    // --- 3개 병렬 처리 로직 시작 ---
    const concurrency = 3; // 동시 실행 개수
    const queue = [...wrappers]; // 복사본 생성

    // 개별 wrapper를 처리하는 핵심 로직을 별도 함수로 분리
    const processWrapper = async (wrapper) => {
        try {
            const currentLoader = loaders.get(wrapper);

            await smartImageLoader(wrapper, currentLoader);

            void wrapper.offsetWidth;
            // 2. 레이아웃 최적화 (scaleMap 및 minHeightMap 적용)
            const imgCount = wrapper.querySelectorAll('img').length;
            const columnCount = imgCount > 2 ? 3 : 2;
            const maxHeight = imgCount > 2 ? 600 : 800;
            optimizeSingleLayout(wrapper, columnCount, maxHeight);

            // 3. UI 정리
            if (currentLoader) currentLoader.remove();
            wrapper.classList.add('layout-done');
            //wrapper.style.visibility = '';
        } catch (err) {
            console.error("Layout error:", err);
        }
    };

    // 일꾼(Worker) 생성: 큐가 빌 때까지 계속해서 processWrapper를 실행
    const workers = Array(concurrency).fill(null).map(async () => {
        while (queue.length > 0) {
            const wrapper = queue.shift(); // 큐에서 맨 앞의 wrapper를 꺼냄
            if (wrapper) {
                await processWrapper(wrapper);
            }
        }
    });

    // 3개의 일꾼이 모두 작업을 마칠 때까지 대기
    await Promise.all(workers);
    // --- 3개 병렬 처리 로직 끝 ---

    console.log("모든 렌더링이 완료되었습니다.");
}

document.addEventListener("DOMContentLoaded", async () => {
    const container = document.querySelector(containerSelector);

    FontAwesomeCSS();
    MakeIcon();

    if (!container) return;
    
    if (!rule) return;

    await init(container);

    titles = extractTitles(rule);

    if (titles.length > 0) {
        titles.forEach((item, index) => {

            const span = document.createElement('span');
            span.className = 'title-row';
            span.style.position = 'relative';
            span.style.display = 'inline-block';
            span.style.width = '100%';
            span.style.whiteSpace = 'normal';
            span.style.boxSizing = 'border-box';
            //span.style.paddingRight = '180px';
            span.style.minHeight = '1.4em';

            const range = document.createRange();
            const firstNode = item.textNodes[0];
            const lastNode = item.textNodes[item.textNodes.length - 1];
            range.setStart(firstNode, 0);
            range.setEnd(lastNode, lastNode.textContent.length);
            span.appendChild(range.extractContents());
            range.insertNode(span);

            span.insertAdjacentHTML('beforeend', `
            <i class="title-ui"
                  data-title-index="${index}"
                  style="position:absolute;
                         left: 95%;
                         top: 17.6px;
                         transform: translateY(-50%);
                         display:flex;
                         color: dodgerblue !important;
                         align-items:center;
                         gap:10px;
                         font-size:12px;">

                <i class="copy-icon fa-regular fa-clipboard"
                      title="Copy"
                      style="cursor:pointer;color: dodgerblue !important;font-size:16px;"></i>

        `);
        });


        document.addEventListener('click', e => {
            if (!(e.target instanceof Element)) return;

            const copyIcon = e.target.closest('.copy-icon');
            if (!copyIcon) return;

            const ui = copyIcon.closest('.title-ui');
            const titleIndex = Number(ui?.dataset.titleIndex);
            if (!ui || !Number.isInteger(titleIndex) || !titles[titleIndex]) {
                console.error('개별 제목 복사 대상을 찾을 수 없습니다.');
                return;
            }

            copyIcon.style.setProperty('color', 'Orange', 'important');
            void processCopy(() => CopyItems(titleIndex)).catch(error => {
                console.error('개별 제목 복사에 실패했습니다.', error);
            });
        });
    }


}, { once: true });
