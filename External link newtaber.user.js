// ==UserScript==
// @name            External link newtaber MOD (Pipeline Refactored)
// @version         2026.11.22
// @description     Fully refactored with a rule pipeline for maximum clarity and maintainability.
// @icon            https://cdn1.iconfinder.com/data/icons/feather-2/24/external-link-32.png
// @icon64          https://cdn1.iconfinder.com/data/icons/feather-2/24/external-link-128.png
// @run-at          document-body
// @include         *
// @exclude         /qqupload.com/
// @exclude         /drive.google.com/
// @exclude         /fruitpan.com/
// @exclude         /feimaoyun.com/
// @exclude         *.jpg
// @exclude         /bbs\/mypost\.php/
// @require         https://cdn.jsdelivr.net/npm/tldts@7.5.5/dist/index.umd.min.js
// @grant           GM_openInTab
// ==/UserScript==


function removeGscHash() {
    if (location.hash && location.hash.startsWith('#gsc.tab=')) {
        history.replaceState(null, '', location.pathname + location.search);
    }
}

// 페이지 로드 전에도 한번 제거
if (location.hash && location.hash.startsWith('#gsc.tab=')) {
    removeGscHash();
}

// 해시 변경 시 제거
window.addEventListener('hashchange', removeGscHash, false);

// 혹시 로드 완료 후 붙는 경우를 위해 딜레이 체크
window.addEventListener('load', () => {
    if (location.hash && location.hash.startsWith('#gsc.tab=')) {
        setTimeout(removeGscHash, 50);
    }
}, { once: true });


// --- 전역 변수 ---
const PageURL = window.location !== window.parent.location ? document.referrer : document.location.href;
const extractRootDomain = (url) => tldts.getDomain(url, { allowPrivateDomains: true });
const RootDomain = extractRootDomain(PageURL);

// --- 재사용 가능한 행동(Action) 정의 ---
const RuleActions = {
    NEW_TAB: (el) => el.setAttribute('target', '_blank'),
    SAME_TAB: (el) => el.setAttribute('target', '_self'),
    REMOVE_TARGET: (el) => el.removeAttribute('target'),
    NEW_TAB_NO_HASH: (el) => {
        el.href = el.href.replace(/#.*/, '');
        el.setAttribute('target', '_blank');
    },
};
// --- 규칙 데이터 ---
const alwaysNewTabPatterns = [
    // 개별 사이트 및 패턴 규칙
    /^https:\/\/redir\.me\//,
    /20pie\.com.*\.html/,
    /avcensdownload.pro\/video(?!tag)/,
    /hdreactor\.club.*\.html/,
    /hiderefer/,
    /girlscanner\.org\/.+\.html$/,
    /itorrents.+torrent$/,
    /javarchive\.com\/\d{6}.*\.html/,
    /javfree\.me\/\d+/,
    /javpink\.com\/\?p=/,
    /foamgirl\.net\/\d+\.html/,
    /jpavs.net\/.+htm/,
    /justjavhd\.com\/\d{4}\//,
    /k2sporn\.com\/\d+.*\.html/,
    /k2sprn\.com\/\d+.*\.html/,
    /littlecaprice-dreams\.com\/project/,
    /namethatporn\.com\/post\/\d+/,
    /porndoe\.com\/watch\//,
    /pornrips\.cc.*\.html/,
    /showthread\.php\?(p|t)\d+/,
    /sukebei.nyaa.si\/view/,
    /teenpornb.com\/.+.html$/,
    /top-modelz\.org.*\.html/,
    /trupornolabs.org\/torrent\/\d/,
    /hidefporn\.ws\/\d+.*\.html/,
    /ultoporn\.com\/\d+.*\.html/,
    /wdupload.com/,
    /xxxclub\.to\/torrents\/details\//,
    /\/torrent\/.+/,
    /cosplay\.jav\.pw\/\d{4,5}/,
    /pornofetishx\.com\/\d+.+\.html$/,
    /clubwarp\.com\/threads/,
    /jgirl\.org\/post\//,
];

const sameNewTabPatterns = [
    // 특정 프로토콜 및 파일 확장자
    /^javascript/,
    /^magnet:/,
    /attachments\/.*torrent/,
    /debrid\.cloud\/d\//,

    // 다운로드 및 리디렉션 사이트
    /bdzone.xyz/,
    /busdisk.net\/dl.php/,
    /filecrypt.cc\/Container\/.+\.html/,
    /gomoviz/,
    /hentaiprn/,
    /rosefile.net\/d/,

    // 페이지네이션
    /\/page\/\d+/,

    // 광고 또는 링크 단축 서비스
    /destyy/,
    /ecotechi/,
    /infotaxco/,
    /indian4uh/,
    /keettech/,
    /newsteez/,
    /parentingss/,
    /pustkala/,
    /sankakucomplex/,
    /shrtfly/,
    /slink/,
    /smwebs/,
    /techgul/,
    /techodrop/,
    /trendlouds/,
    /wikiall/,
];

const specializedRulesData = [
    { site: /allasiangirls\.net/, c: el => el.classList.contains('plain'), a: 'NEW_TAB' },
    { site: /pornolab\.net/, c: el => el.classList.contains('tLink'), a: 'NEW_TAB' },
    { site: /asianscan\.biz/, c: el => el.closest('div.mainf'), a: 'NEW_TAB' },
    { site: /bo_table=(AVSubs_E|AVSubs_M|AVSubs_S|AVSubs_C)/, c: el => /bo_table=(AVSubs_E|AVSubs_M|AVSubs_S|AVSubs_C)&wr_id/.test(el.href), a: 'NEW_TAB' },
    { site: /eyny\.com/, c: el => /圖片模式/.test(el.textContent), a: 'SAME_TAB' },
    { site: /bolixianwei\.net/, c: el => el.closest('.menu-item'), a: 'SAME_TAB' },
    { site: /porndude\.tv/, c: el => el.closest('article.movie-item'), a: 'NEW_TAB' },
    { site: /xchina\.co/, c: el => el.closest('div.list div.item, .group.block'), a: 'NEW_TAB' },
    { site: /thotsbay|cyberleaks/, c: el => el.parentElement.classList.contains('structItem-title'), a: 'NEW_TAB' },
    { site: /theleaksbay\.com/, c: el => el.classList.contains('image-link'), a: 'NEW_TAB' },
    { site: /planetsuzy\.org/, c: el => el.closest('td')?.getAttribute('id')?.match(/td_threadtitle/), a: 'NEW_TAB' },
    { site: /sis001\.com/, c: el => el.closest('tbody')?.getAttribute('id')?.match(/normalthread|stickthread/), a: 'NEW_TAB' },
    { site: /xxx-sharing\.net/, c: el => el.getAttribute('id')?.match(/thread_title/), a: 'NEW_TAB' },
    { site: /yandex\.com\/search/, c: el => el.classList.contains('OrganicTitle-Link') || el.closest('a.OrganicTitle-Link'), a: 'NEW_TAB' },
    { site: /naughtyblog/, c: el => el.closest('a.post-link-overlay'), a: 'NEW_TAB' },
    { site: /avruby\.com/, c: el => el.closest('li.post'), a: 'NEW_TAB' },
    { site: /turbobitxxx\.com/, c: el => el.closest('div.postThumb'), a: 'NEW_TAB' },
    { site: /.*/, c: el => el.closest('.infy-scroll-divider'), a: 'SAME_TAB' },
    { site: /.*/, c: (el, ctx) => !/google\.com\/search/.test(ctx.PageURL) && /\/bbs\/board\.php.*wr_id|category\/movie\/av/.test(el.href), a: 'REMOVE_TARGET' },
    { site: /^https:\/\/section\.cafe\.naver\.com\/ca-fe\/home\/search\/articles/, c: el => /cafe\.naver\.com\/.+\?iframe_url/.test(el.href), a: 'SAME_TAB' },
    { site: /mypikpak\.kdns\.fr/, c: el => el.closest('article'), a: 'NEW_TAB' },
];

const classBasedNewTabPatterns = {
    class: [
        /edn/,
        /entry-title/,
        /item_media/,
        /item_title/,
        /more-link/,
        /ou_item/,
        /PreviewTooltip/,
        /preview_post/,
        /rel-link/,
        /screenshot/,
        /td-image-wrap/,
        /th-title/,
        /title.threadtitle/,
        /xst/,
    ],
    id: [
        /js-XFUniqueId/,
        /thread_title/,
    ],
    parentClass: [
        /article/,
        /ast-blog-single-element/,
        /elementor-post/,
        /entry-featured-media/,
        /entry-title/,
        /featured-image/,
        /post-content/,
        /post-thumbnail/,
        /post-title/,
        /post_category/,
        /post_thumb_top/,
        /short-title/,
        /structItem-iconContainer/,
        /td-image-wrap/,
        /topnews-x/,
        /thumbnail-link/,
        /thumbnail/,
        /topic-title/,
        /topictitle/,
        /post-box-title/,
        /list-row/,
        /torTopic/,
        /structItem-title/,
        /topic-card/,

    ]
};

const classBasedBlockPatterns = [
    /btn-success/,
    /down_now/,
    /page/,
    /lslink/,
];

const downloadLinkPatterns = [
    /\.(?:zip|rar|7z|torrent|exe)$/i
];

const newTabNoHashPatterns = [
    /edn/,
    /entry-title/,
    /item_media/,
    /item_title/,
    /more-link/,
    /ou_item/,
    /PreviewTooltip/,
    /preview_post/,
    /rel-link/,
    /screenshot/,
    /td-image-wrap/,
    /th-title/,
    /title.threadtitle/,
    /xst/,
];


function findLinkElement(target) {
    let currentElement = target;
    let depth = 0;
    const maxDepth = 5;

    while (currentElement && depth < maxDepth) {
        if (currentElement.nodeName === "BUTTON" || currentElement.nodeName === "INPUT" || currentElement.nodeName === "BODY") {
            console.log(`Clicked on a button or input, returning ${currentElement.nodeName}`)
            return null;
        }
        if (currentElement.nodeName === 'A') {
            return currentElement;
        }
        currentElement = currentElement.parentElement;
        depth++;
    }

    return null;
}

// --- ✨ 통합 규칙 파이프라인 ✨ ---
const rulePipeline = [
    // 1. 최우선: 항상 새 탭 규칙
    {
        name: 'Always New Tab',
        condition: (el) => alwaysNewTabPatterns.some(rx => el.href && rx.test(el.href)),
        action: RuleActions.NEW_TAB,
    },
    // 2. 차단 규칙
    {
        name: 'Block New Tab',
        condition: (el) => sameNewTabPatterns.some(rx => el.href && rx.test(el.href)),
        action: RuleActions.REMOVE_TARGET,
    },

    // 3. 사이트별 특수 규칙
    ...specializedRulesData.map(rule => ({
        name: `Specialized: ${rule.site.toString().slice(1, 20)}...`,
        condition: (el, context) => rule.site.test(context.PageURL) && rule.c(el, context),
        action: RuleActions[rule.a],
    })),

    // --- ✨ 규칙 재구성 ✨ ---
    // 4. 다운로드 링크 규칙
    {
        name: 'Download Link',
        condition: (el) => downloadLinkPatterns.some(rx => rx.test(el.href)) && !/nitroflare|rapidgator|k2s\.cc/.test(el.href),
        action: RuleActions.REMOVE_TARGET,
    },
    // 5. 클래스 기반 차단 규칙
    {
        name: 'Class: Download/Page Button',
        condition: (el) => Array.from(el.classList).some(cls => classBasedBlockPatterns.some(rx => rx.test(cls))),
        action: RuleActions.REMOVE_TARGET,
    },
    // 6. 클래스/ID 기반 새 탭 규칙
    {
        name: 'Class/ID: Thread Title & Preview Post',
        condition: (el) =>
            (classBasedNewTabPatterns.id.some(rx => MatchRegexElement(el, rx, 'id'))) ||
            (classBasedNewTabPatterns.class.some(rx => MatchRegexElement(el, rx, 'class'))) ||
            (classBasedNewTabPatterns.parentClass.some(rx => {
                // 정규식의 소스를 사용하여 CSS 선택자를 만듭니다 (예: "/post-title/" -> ".post-title")
                const selector = '.' + rx.source.replace(/\\/g, '');
                // closest()를 사용하여 가장 가까운 조상 요소가 선택자와 일치하는지 확인합니다.
                return el.closest(selector) !== null;
            })),
        action: RuleActions.NEW_TAB,
    },
    // 7. 해시(#) 제거 규칙
    {
        name: 'Class: Preview Post with no hash',
        condition: (el) => Array.from(el.classList).some(cls => newTabNoHashPatterns.some(rx => rx.test(cls))),
        action: RuleActions.NEW_TAB_NO_HASH,
    },
    // --- ✨ 규칙 재구성 끝 ✨ ---


    // 8. 최후 규칙: 도메인이 다를 경우
    {
        name: 'Different Domain',
        condition: (el, context) => extractRootDomain(el.href) !== context.RootDomain,
        action: RuleActions.NEW_TAB,
    },
];

/**
 * 규칙 파이프라인을 실행하여 링크에 적용합니다.
 * @param {HTMLAnchorElement} el - 클릭된 앵커(<a>) 태그 요소
 */
function applyLinkRules(el, isAltKeyPressed) {
    const context = { PageURL, RootDomain };

    for (const rule of rulePipeline) {
        if (rule.condition(el, context)) {
            if (isAltKeyPressed) {
                console.log(`Rule Matched: ${el} ${rule.name}`); // 디버깅 시 이 줄의 주석을 해제하세요.
                return rule.name;
            }
            //console.log(`Rule Matched: ${rule.name}`); // 디버깅 시 이 줄의 주석을 해제하세요.
            rule.action(el);
            return; // 첫 번째 일치하는 규칙을 적용하고 즉시 종료
        }
    }
    return 'No Matching Rule';
}





// --- 통합된 클릭 이벤트 리스너 ---
if (/google\.com\/search/.test(location.href)) {
    document.addEventListener('click', (event) => {
        // 1. 버튼, 인풋, 바디 클릭 시 무시
        if (event.target.nodeName === "BUTTON" || event.target.nodeName === "INPUT" || event.target.nodeName === "BODY") {
            return;
        }

        const linkElement = findLinkElement(event.target);
        const isAltKeyPressed = event.altKey;

        // 2. Alt 키 클릭 시 디버깅 처리
        if (isAltKeyPressed) {
            event.preventDefault();
            let ruleName;
            if (linkElement && linkElement.href) {
                ruleName = applyLinkRules(linkElement, isAltKeyPressed);
            }
            console.log(`[ALT 클릭]`, {
                '링크 요소': event.target,
                '링크 URL': linkElement?.href,
                '적용된 규칙': ruleName
            });
            return;
        }

        if (!linkElement || !linkElement.href || linkElement.href.startsWith(location.href + '#')) {
            return;
        }

        // 3. 구글 검색 결과 페이지의 jsaction 가로채기 처리    
        const hasJsAction = linkElement.hasAttribute('jsaction');

        if (hasJsAction) {
            // 구글 스크립트 동작 및 이벤트 버블링 완벽 차단
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();

            // DOM 상에서 jsaction 제거
            linkElement.removeAttribute('jsaction');
            const jsactionParent = linkElement.closest('[jsaction]');
            if (jsactionParent) {
                jsactionParent.removeAttribute('jsaction');
            }

            // insert: false로 설정하여 탭이 역순(4,3,2,1)으로 열리지 않고 맨 우측 끝에 순서대로(1,2,3,4) 열리도록 처리
            if (typeof GM_openInTab === 'function') {
                GM_openInTab(linkElement.href, { active: false, insert: false });
            } else {
                window.open(linkElement.href, '_blank', 'noopener,noreferrer');
            }
            return;
        }


        // 4. 일반 사이트용 파이프라인 규칙 적용
        applyLinkRules(linkElement);
    }, true); // 👈 capture: true 옵션으로 구글의 jsaction보다 먼저 실행
} else {
    document.addEventListener('click', (event) => {
        const isAltKeyPressed = event.altKey
        if (event.target.nodeName === "BUTTON" || event.target.nodeName === "INPUT" || event.target.nodeName === "BODY") {
            return;
        }
        const linkElement = findLinkElement(event.target);
        if (event.altKey) {
            event.preventDefault();
            let ruleName
            if (linkElement && linkElement.href) {
                ruleName = applyLinkRules(linkElement, isAltKeyPressed)
            }
            console.log(`[ALT 클릭]`, {
                '링크 요소': event.target,
                '링크 URL': linkElement?.href,
                '적용된 규칙': ruleName
            });
            return
        }
        if (linkElement && linkElement.href && !linkElement.href.startsWith(location.href + '#')) {
            applyLinkRules(linkElement);
        }
    }, true);


}
function MatchRegexElement(target, regex, attributeToSearch) {
    if (attributeToSearch === 'class') {
        return Array.from(target.classList).some(className => regex.test(className));
    } else {
        const attributeValue = target.getAttribute(attributeToSearch);
        return attributeValue ? regex.test(attributeValue) : false;
    }
}
