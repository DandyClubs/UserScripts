// ==UserScript==
// @name         xhamster Toggle comment
// @namespace    http://tampermonkey.net/
// @version      2026-10-04
// @description  try to take over the world!
// @author       You
// @match        https://xhamster.com/videos/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=xhamster.com
// @grant		 GM_addStyle
// ==/UserScript==

(function () {
    // 1. 선택자 설정
    const commentBtnSelector = 'div.comments-control div[class*="commentsToggle-"] button';
    const commentContentSelector = 'div.comments-section.comments-container';
    const showMore = 'div.comments-section.comments-container div#commentBox div[class*="showMoreContainer-"]';

    const btn = document.querySelector(commentBtnSelector);
    if (!btn) {
        console.error('코멘트 버튼을 찾을 수 없습니다.');
        return;
    }

    // 2. 플로팅 컨테이너 및 닫기 버튼 생성
    const floatingSidebar = document.createElement('div');
    floatingSidebar.id = 'custom-comment-sidebar';

    // 스타일 설정 (75% 반투명 + 애니메이션)
    Object.assign(floatingSidebar.style, {
        position: 'fixed',
        top: '10px',
        right: '10px',
        height: 'auto',
        maxHeight: 'calc(100vh - 20px)',
        maxWidth: '650px',
        backgroundColor: 'rgba(20, 20, 20, 0.75)',
        backdropFilter: 'blur(10px)',
        webkitBackdropFilter: 'blur(10px)',
        color: '#ffffff',
        boxShadow: '-4px 0 20px rgba(0, 0, 0, 0.3)',
        zIndex: '99999',
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        borderRadius: '15px',
        boxSizing: 'border-box',

        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center', // 자식 요소(width-wrap)를 가로 중앙 정렬
        opacity: '0',
        visibility: 'hidden',
        transition: 'transform 0.3s ease-in-out, opacity 0.3s ease-in-out, visibility 0.3s',
    });
    const closeFloatingSidebar = document.createElement('div');
    closeFloatingSidebar.textContent = '✕';
    Object.assign(closeFloatingSidebar.style, {
        position: 'absolute',
        top: '5px',
        left: '5px',
        height: 'auto',
        color: '#000000',
        boxShadow: '-2px -2px 4px rgba(255,255,255,0.8), 2px 4px 8px rgba(0,0,0,0.2)',
        borderRadius: '5px',
        boxSizing: 'border-box',
        fontSize: '12px',
        background: 'linear-gradient(145deg, #ffffffe3, #e6e6e6)',
        textShadow: '2px 4px 4px rgba(0,0,0,0.2), 0px -5px 10px rgba(255,255,255,0.15)',
    });
    closeFloatingSidebar.addEventListener('click', () => {
        hideSidebar();
    });
    floatingSidebar.appendChild(closeFloatingSidebar);

    document.body.appendChild(floatingSidebar);

    GM_addStyle(`
#commentBox {
	margin: 0;
}
    `);

    // 3. 상태 제어 변수
    let isOpen = false;

    function showSidebar() {
        isOpen = true;
        floatingSidebar.style.visibility = 'visible';
        floatingSidebar.style.opacity = '1';
    }

    function hideSidebar() {
        isOpen = false;
        floatingSidebar.style.opacity = '0';
        setTimeout(() => {
            if (!isOpen) floatingSidebar.style.visibility = 'hidden';
        }, 300);
    }

    function toggleSidebar() {
        if (isOpen) {
            hideSidebar();
        } else {
            showSidebar();
        }
    }


    function handleCommentElement(commentContent) {
        if (commentContent && commentContent.parentElement !== floatingSidebar) {
            floatingSidebar.appendChild(commentContent);

            // width-wrap 요소 중앙 정렬 스타일 강제 적용
            commentContent.style.margin = '0 auto';
            commentContent.style.width = '100%'; // 필요시 원하는 너비(예: '90%')로 조절 가능            
        }
    }

    // 4. 댓글 요소 동적 감지 (MutationObserver)
    function ensureCommentMovedAndShow() {
        const commentContent = document.querySelector(commentContentSelector);
        handleCommentElement(commentContent);
        showSidebar();
    }

    const observer = new MutationObserver(() => {
        const commentContent = document.querySelector(commentContentSelector);
        handleCommentElement(commentContent);
        const showMorebtn = document.querySelector(showMore);
        if (showMorebtn) {
            showMorebtn.click();
        }

    });


    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // 5. 버튼 클릭 시 (기존 통신 이벤트 실행 허용)
    btn.addEventListener('click', function () {
        // 이미 열려있는 상태라면 닫기
        if (isOpen) {
            hideSidebar();
            return;
        }

        // 열리는 시점: 댓글 요소가 이미 존재하면 바로 보여주고, 없으면 통신 후 DOM 생성을 관찰
        ensureCommentMovedAndShow();
    });



})();