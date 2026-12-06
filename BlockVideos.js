// ==UserScript==
// @name         동영상 사이트 채널 및 제목 필터 (사이트별 분리 관리)
// @namespace    http://tampermonkey.net/
// @version      1.3
// @description  동영상 차단과 사이트별 채널 및 제목 필터 관리를 제공합니다.
// @match        https://www.pornhub.com/*
// @match        https://www.xvideos.com/*
// @match        https://xhamster.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
    'use strict';

    // 1. 사이트별 선택자 설정
    const SITE_CONFIGS = [
        {
            host: 'pornhub.com',
            cardSelector: '#singleFeedSection .pcVideoListItem, ul li.pcVideoListItem',
            titleSelector: 'div.vidTitleWrapper span.title a, div.thumbnail-info span.title a',
            channelSelector: 'div.usernameWrap a',
            insertSelector: 'div.vidTitleWrapper, div.thumbnail-info',
            className: 'hidden'
        },
        {
            host: 'xvideos.com',
            cardSelector: 'div.mozaique div.thumb-block',
            titleSelector: 'div.thumb-under p.title a',
            channelSelector: 'p.metadata span.bg span a span.name',
            insertSelector: 'p.metadata',
            className: 'hidden'
        },
        {
            host: 'xhamster.com',
            cardSelector: 'div.mixed-section div.thumb-list div.video-thumb',
            titleSelector: 'div.video-thumb-info > div > a.video-thumb-info__name',
            channelSelector: 'div.video-uploader-data a.video-uploader__name',
            insertSelector: 'div.video-thumb-info',
            className: 'hiddenbox'
        }
    ];

    const currentConfig = SITE_CONFIGS.find(cfg => location.hostname.includes(cfg.host));
    if (!currentConfig) return;

    const STORAGE_KEY = `video_filters_${currentConfig.host}`;
    let filters = GM_getValue(STORAGE_KEY, { channels: [], titles: [] });
    let filtersNeedRefresh = false;



    // 새로 추가되어 처리가 필요한 요소들을 모아두는 큐(Set)
    const pendingNodes = new Set();
    let idleHandle = null;
    let observerSettleTimer = null;
    const observerQuietPeriod = 500;

    // requestIdleCallback 호환성 폴리필 (지원하지 않는 브라우저 대응)
    const scheduleIdle = window.requestIdleCallback
        ? (cb, options) => window.requestIdleCallback(cb, options)
        : function (cb) {
            return window.setTimeout(() => {
                cb({ timeRemaining: () => 50, didTimeout: false });
            }, 50);
        };

    const cancelIdle = window.cancelIdleCallback
        ? id => window.cancelIdleCallback(id)
        : id => window.clearTimeout(id);

    function saveFilters() {
        GM_setValue(STORAGE_KEY, filters);
        filtersNeedRefresh = true;
    }


    // 카드를 숨기는 공통 처리 함수
    function hideCard(card) {
        if (!card) return;
        const className = currentConfig.className || 'hiddenbox';
        card.dataset.tmFilterBlocked = 'true';
        card.classList.add(className);
        console.log('Card hidden:', card);

    }

    // 뷰포트 하단 200px 감지 Observer

    function processCard(card, force = false) {
        if (!card || !(card instanceof HTMLElement)) return;
        if (
            card.classList.contains(currentConfig.className) ||
            card.style.display === 'none' ||
            (!force && (card.offsetParent === null || card.dataset.tmProcessed === 'true'))
        ) {
            return;
        }

        const titleEl = card.querySelector(currentConfig.titleSelector);
        const channelEl = card.querySelector(currentConfig.channelSelector);
        const titleText = titleEl ? titleEl.textContent.trim() : '';
        const channelText = channelEl ? channelEl.textContent.trim() : '';

        const matchedChannel = filters.channels.find(ch =>
            ch && channelText.toLowerCase() === ch.toLowerCase()
        );
        const matchedTitle = filters.titles.find(keyword =>
            keyword && titleText.toLowerCase().includes(keyword.toLowerCase())
        );
        let matchedFilter = null;
        if (matchedChannel) {
            matchedFilter = { type: 'channel', value: matchedChannel };
        } else if (matchedTitle) {
            matchedFilter = { type: 'title', value: matchedTitle };
        }

        const isBlocked = matchedFilter !== null;

        if (isBlocked) {
            console.info('[Video filter] 차단됨:', {
                filterType: matchedFilter.type,
                filterText: matchedFilter.value,
                matchedText: matchedFilter.type === 'channel' ? channelText : titleText,
                title: titleText,
                channel: channelText
            });
            hideCard(card);
            return;
        }

        if (card.style.display === 'none' || card.offsetParent === null) return;
        if (card.dataset.tmProcessed !== 'true') {
            card.dataset.tmProcessed = 'true';

            // 마우스가 카드에 들어올 때 (mouseenter) 버튼 및 데이터 동적 확인
            card.addEventListener('mouseenter', () => {
                handleCardHover(card);
            });
        }
    }

    // 3. 카드 mouseenter 시 실행할 동적 검사 및 버튼 주입
    function handleCardHover(card) {
        // 이미 차단된 요소거나 버튼이 이미 존재하는 경우 스킵
        if (card.classList.contains('hidden') || card.querySelector('.tm-block-btn-container')) return;

        const titleEl = card.querySelector(currentConfig.titleSelector);
        const channelEl = card.querySelector(currentConfig.channelSelector);
        const titleText = titleEl ? titleEl.textContent.trim() : '';
        const channelText = channelEl ? channelEl.textContent.trim() : '';

        // 지연 로딩된 insertEl 동적 재탐색
        const insertEl = card.querySelector(currentConfig.insertSelector);
        if (insertEl) {
            injectBlockButton(card, insertEl, channelText, titleText);
        }
    }

    function enqueueCardsFromNode(node) {
        const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        if (!element) return false;

        let foundCard = false;
        const containingCard = element.closest(currentConfig.cardSelector);
        if (containingCard && containingCard.dataset.tmProcessed !== 'true') {
            pendingNodes.add(containingCard);
            foundCard = true;
        }

        element.querySelectorAll(currentConfig.cardSelector).forEach(card => {
            if (card.dataset.tmProcessed === 'true') return;
            pendingNodes.add(card);
            foundCard = true;
        });

        return foundCard;
    }

    // 3. Idle 상태일 때 큐에 쌓인 요소 일괄 처리
    function processBatchInIdle(deadline) {
        idleHandle = null;

        console.log('Processing batch in idle. Pending:', pendingNodes, 'Time remaining:', deadline.timeRemaining(), 'Did timeout:', deadline.didTimeout);

        // 브라우저의 여유 시간이 남아있거나, 대기 시간이 만료(didTimeout)되었을 때 실행
        while ((deadline.timeRemaining() > 0 || deadline.didTimeout) && pendingNodes.size > 0) {            
            //while ((deadline.timeRemaining() > 0 || deadline.didTimeout) && pendingNodes.size > 0) {            
            const node = pendingNodes.values().next().value;
            pendingNodes.delete(node);

            if (!node || !node.isConnected || node.dataset.tmProcessed === 'true') continue;
            processCard(node);
        }

        // 아직 처리할 항목이 남아있다면 다음 Idle 타임에 이어서 실행
        if (pendingNodes.size > 0) {            
            idleHandle = scheduleIdle(processBatchInIdle, { timeout: 2000 });
        } else {
            idleHandle = null;
        }
    }

    // 초기 실행 시 기존 카드를 처리한다.
    function scanAllExistingCards() {
        const safeClass = CSS.escape(currentConfig.className);
        const selector = `${currentConfig.cardSelector}:not(.${safeClass})`;
        const cards = document.querySelectorAll(selector);
        cards.forEach(card => processCard(card));
    }

    function reprocessExistingCards() {
        const cards = Array.from(document.querySelectorAll(currentConfig.cardSelector));

        cards.forEach(card => {
            if (card.dataset.tmFilterBlocked === 'true') {
                card.classList.remove(currentConfig.className);
                delete card.dataset.tmFilterBlocked;
            }
        });

        cards.forEach(card => processCard(card, true));
    }

    // 4. 차단 버튼 삽입
    function injectBlockButton(card, insertEl, channelName, videoTitle) {
        if (card.querySelector('.tm-block-btn-container')) return;

        const pos = getComputedStyle(card).position;
        if (pos === 'static') {
            card.style.position = 'relative';
        }

        const container = document.createElement('div');
        container.className = 'tm-block-btn-container';

        const btn = document.createElement('button');
        btn.className = 'tm-block-btn';
        btn.innerHTML = '🚫';
        btn.title = `${currentConfig.host} 차단 설정`;

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();

            const oldPopup = container.querySelector('.tm-block-popup');
            if (oldPopup) {
                oldPopup.remove();
                return;
            }

            const popup = createPopup(card, channelName, videoTitle);
            container.appendChild(popup);
        });

        container.appendChild(btn);
        insertEl.appendChild(container);
    }

    // 5. 차단 옵션 팝업 생성
    function createPopup(card, channelName, videoTitle) {
        const popup = document.createElement('div');
        popup.className = 'tm-block-popup';

        // 채널 차단 버튼
        if (channelName) {
            const chBtn = document.createElement('button');
            chBtn.className = 'tm-popup-btn';
            chBtn.textContent = `채널 차단: "${channelName}"`;
            chBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (!filters.channels.includes(channelName)) {
                    filters.channels.push(channelName);
                    popup.remove();
                    saveFilters();
                    hideCard(card);
                } else {
                    popup.remove();
                    hideCard(card);
                }
            });
            popup.appendChild(chBtn);
        }

        // 제목 키워드 입력 필터
        const inputContainer = document.createElement('div');
        inputContainer.className = 'tm-input-container';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'tm-popup-input';
        input.placeholder = '제목 필터 단어 입력...';
        if (videoTitle) input.value = videoTitle;

        const titleBtn = document.createElement('button');
        titleBtn.className = 'tm-popup-btn tm-add-btn';
        titleBtn.textContent = '제목 키워드 추가';

        const addTitleFilter = (e) => {
            e.stopPropagation();
            const val = input.value.trim();
            if (val) {
                if (!filters.titles.includes(val)) {
                    filters.titles.push(val);
                    popup.remove();
                    saveFilters();
                    hideCard(card);
                } else {
                    popup.remove();
                    hideCard(card);
                }
            }
        };

        titleBtn.addEventListener('click', addTitleFilter);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') addTitleFilter(e);
        });

        inputContainer.appendChild(input);
        inputContainer.appendChild(titleBtn);
        popup.appendChild(inputContainer);

        return popup;
    }

    function createFilterManager() {
        const selectedFilters = new Set();
        const filterTypes = [
            { key: 'channels', type: 'channel', label: '채널' },
            { key: 'titles', type: 'title', label: '제목' }
        ];

        const toggle = document.createElement('button');
        toggle.className = 'tm-filter-manager-toggle';
        toggle.type = 'button';
        toggle.textContent = '☰';
        toggle.title = `${currentConfig.host} 필터 관리`;
        toggle.setAttribute('aria-label', `${currentConfig.host} 필터 관리`);
        toggle.setAttribute('aria-expanded', 'false');

        const panel = document.createElement('section');
        panel.className = 'tm-filter-manager-panel';
        panel.hidden = true;
        panel.setAttribute('aria-label', '필터 관리');

        const header = document.createElement('div');
        header.className = 'tm-filter-manager-header';
        const heading = document.createElement('strong');
        heading.textContent = `${currentConfig.host} 필터 관리`;
        header.appendChild(heading);

        const list = document.createElement('div');
        list.className = 'tm-filter-manager-list';
        const sectionLists = {};
        const sectionControls = {};
        for (const { key, type, label } of filterTypes) {
            const section = document.createElement('section');
            section.className = 'tm-filter-manager-section';

            const sectionHeading = document.createElement('div');
            sectionHeading.className = 'tm-filter-manager-section-heading';
            const sectionTitle = document.createElement('strong');
            sectionTitle.textContent = label;

            const sectionToolbar = document.createElement('div');
            sectionToolbar.className = 'tm-filter-manager-section-toolbar';
            const selectAll = document.createElement('button');
            selectAll.className = 'tm-filter-manager-select-all';
            selectAll.type = 'button';
            selectAll.textContent = '전체 선택';
            selectAll.setAttribute('aria-pressed', 'false');

            const deleteSelected = document.createElement('button');
            deleteSelected.className = 'tm-filter-manager-delete';
            deleteSelected.type = 'button';
            deleteSelected.textContent = '선택 삭제';
            deleteSelected.disabled = true;
            sectionToolbar.append(selectAll, deleteSelected);
            sectionHeading.append(sectionTitle, sectionToolbar);

            const sectionList = document.createElement('div');
            sectionList.className = 'tm-filter-manager-section-list';
            sectionLists[type] = sectionList;
            sectionControls[type] = { key, selectAll, deleteSelected };
            section.append(sectionHeading, sectionList);
            list.appendChild(section);
        }
        panel.append(header, list);

        function clearSelectedFilters(type) {
            Array.from(selectedFilters).forEach(filterId => {
                if (filterId.startsWith(`${type}:`)) selectedFilters.delete(filterId);
            });
        }

        function renderFilters() {
            for (const { key, type, label } of filterTypes) {
                const sectionList = sectionLists[type];
                const controls = sectionControls[type];
                sectionList.textContent = '';

                if (filters[key].length === 0) {
                    const emptyRow = document.createElement('div');
                    emptyRow.className = 'tm-filter-manager-empty-row';
                    emptyRow.setAttribute('aria-hidden', 'true');
                    sectionList.appendChild(emptyRow);
                }

                const sortedFilters = filters[key]
                    .map((value, index) => ({ value, index }))
                    .sort((a, b) => a.value.localeCompare(b.value, undefined, { sensitivity: 'base' }));
                for (const { value, index } of sortedFilters) {
                    const filterId = `${type}:${index}`;

                    const row = document.createElement('div');
                    row.className = 'tm-filter-manager-row';

                    const checkbox = document.createElement('input');
                    checkbox.className = 'tm-filter-manager-checkbox';
                    checkbox.type = 'checkbox';
                    checkbox.checked = selectedFilters.has(filterId);
                    checkbox.setAttribute('aria-label', `${label} 필터 선택: ${value}`);
                    checkbox.addEventListener('change', () => {
                        if (checkbox.checked) {
                            selectedFilters.add(filterId);
                        } else {
                            selectedFilters.delete(filterId);
                        }
                        renderFilters();
                    });

                    const valueContainer = document.createElement('div');
                    valueContainer.className = 'tm-filter-manager-value';
                    const valueText = document.createElement('span');
                    valueText.className = 'tm-filter-manager-text';
                    valueText.textContent = value;

                    const editButton = document.createElement('button');
                    editButton.className = 'tm-filter-manager-icon';
                    editButton.type = 'button';
                    editButton.textContent = '✎';
                    editButton.title = '수정';
                    editButton.setAttribute('aria-label', `${label} 필터 수정: ${value}`);
                    editButton.addEventListener('click', () => {
                        const input = document.createElement('input');
                        input.className = 'tm-filter-manager-input';
                        input.type = 'text';
                        input.value = value;
                        input.setAttribute('aria-label', `${label} 필터 내용`);

                        const saveButton = document.createElement('button');
                        saveButton.className = 'tm-filter-manager-icon';
                        saveButton.type = 'button';
                        saveButton.textContent = '✓';
                        saveButton.title = '저장';
                        saveButton.setAttribute('aria-label', '필터 수정 저장');

                        const cancelButton = document.createElement('button');
                        cancelButton.className = 'tm-filter-manager-icon';
                        cancelButton.type = 'button';
                        cancelButton.textContent = '×';
                        cancelButton.title = '취소';
                        cancelButton.setAttribute('aria-label', '수정 취소');
                        cancelButton.addEventListener('click', renderFilters);

                        const saveEdit = () => {
                            const newValue = input.value.trim();
                            if (!newValue) {
                                alert('필터 내용은 비워둘 수 없습니다.');
                                input.focus();
                                return;
                            }

                            const duplicate = filters[key].some((existing, existingIndex) =>
                                existingIndex !== index &&
                                existing.toLowerCase() === newValue.toLowerCase()
                            );
                            if (duplicate) {
                                alert('같은 종류의 필터에 이미 등록된 내용입니다.');
                                input.focus();
                                return;
                            }

                            if (newValue === value) {
                                renderFilters();
                                return;
                            }

                            filters[key][index] = newValue;
                            saveFilters();
                            renderFilters();
                        };

                        saveButton.addEventListener('click', saveEdit);
                        input.addEventListener('keydown', (event) => {
                            if (event.key === 'Enter') saveEdit();
                            if (event.key === 'Escape') renderFilters();
                        });
                        valueContainer.replaceChildren(input, saveButton, cancelButton);
                        input.focus();
                        input.select();
                    });

                    const deleteButton = document.createElement('button');
                    deleteButton.className = 'tm-filter-manager-icon tm-filter-manager-row-delete';
                    deleteButton.type = 'button';
                    deleteButton.textContent = '🗑';
                    deleteButton.title = '삭제';
                    deleteButton.setAttribute('aria-label', `${label} 필터 삭제: ${value}`);
                    deleteButton.addEventListener('click', () => {
                        if (!confirm(`"${value}" ${label} 필터를 삭제하시겠습니까?`)) return;

                        filters[key].splice(index, 1);
                        clearSelectedFilters(type);
                        saveFilters();
                        renderFilters();
                    });

                    valueContainer.append(valueText, editButton, deleteButton);
                    row.append(checkbox, valueContainer);
                    sectionList.appendChild(row);
                }

                const selectedCount = Array.from(selectedFilters)
                    .filter(filterId => filterId.startsWith(`${type}:`))
                    .length;
                const allSelected =
                    filters[key].length > 0 && selectedCount === filters[key].length;
                controls.selectAll.textContent = allSelected ? '전체 해제' : '전체 선택';
                controls.selectAll.setAttribute('aria-pressed', String(allSelected));
                controls.selectAll.disabled = filters[key].length === 0;
                controls.deleteSelected.disabled = selectedCount === 0;
            }
        }

        for (const { key, type, label } of filterTypes) {
            const { selectAll, deleteSelected } = sectionControls[type];

            selectAll.addEventListener('click', () => {
                const allSelected =
                    filters[key].length > 0 &&
                    filters[key].every((_, index) => selectedFilters.has(`${type}:${index}`));
                filters[key].forEach((_, index) => {
                    const filterId = `${type}:${index}`;
                    if (allSelected) selectedFilters.delete(filterId);
                    else selectedFilters.add(filterId);
                });
                renderFilters();
            });

            deleteSelected.addEventListener('click', () => {
                const selectedIds = Array.from(selectedFilters)
                    .filter(filterId => filterId.startsWith(`${type}:`));
                if (selectedIds.length === 0) return;
                if (!confirm(`선택한 ${selectedIds.length}개 ${label} 필터를 삭제하시겠습니까?`)) return;

                const indexesToDelete = new Set(
                    selectedIds.map(filterId => Number(filterId.slice(type.length + 1)))
                );
                filters[key] = filters[key].filter((_, index) => !indexesToDelete.has(index));
                clearSelectedFilters(type);
                saveFilters();
                renderFilters();
            });
        }

        function canScrollVertically(element, deltaY) {
            if (deltaY < 0) return element.scrollTop > 0;
            return element.scrollTop + element.clientHeight < element.scrollHeight;
        }

        function containWheelScroll(event) {
            event.stopPropagation();
            if (event.deltaY === 0) {
                event.preventDefault();
                return;
            }

            const target = event.target;
            if (!(target instanceof Element) || !target.closest('.tm-filter-manager-list')) {
                event.preventDefault();
                return;
            }

            const sectionList = target.closest('.tm-filter-manager-section-list');
            if (sectionList && canScrollVertically(sectionList, event.deltaY)) return;
            if (canScrollVertically(list, event.deltaY)) return;
            event.preventDefault();
        }

        panel.addEventListener('wheel', containWheelScroll, { passive: false });
        toggle.addEventListener('wheel', (event) => {
            event.stopPropagation();
            event.preventDefault();
        }, { passive: false });

        toggle.addEventListener('click', () => {
            if (panel.hidden) {
                panel.hidden = false;
                renderFilters();
            } else {
                panel.hidden = true;
                if (filtersNeedRefresh) {
                    reprocessExistingCards();
                    filtersNeedRefresh = false;
                }
            }
            toggle.setAttribute('aria-expanded', String(!panel.hidden));
        });

        document.body.append(toggle, panel);
    }

    // 6. CSS 스타일
    const style = document.createElement('style');
    style.textContent = `
        .tm-block-btn-container {
            position: absolute !important;
            top: 10px !important;
            right: 10px !important;
            z-index: 999999 !important;
            opacity: 0;
            transition: opacity 0.2s ease-in-out;
            pointer-events: auto !important;
        }
        ${currentConfig.cardSelector}:hover .tm-block-btn-container {
            opacity: 1 !important;
        }
        .tm-block-btn {
            background: transparent !important;
            border: none !important;
            border-radius: 0 !important;
            width: 20px !important;
            height: 20px !important;
            cursor: pointer !important;
            font-size: 16px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            color: white !important;
            padding: 0 !important;
            filter: drop-shadow(-1px -1px 1px rgba(255, 255, 255, 0.6)) 
                    drop-shadow(2px 2px 2px rgba(0, 0, 0, 0.9)) !important;
            transition: transform 0.15s ease, filter 0.15s ease !important;
        }
        .tm-block-btn:hover {
            transform: scale(1.15) !important;
            filter: drop-shadow(-1px -1px 2px rgba(255, 255, 255, 0.9)) 
                    drop-shadow(2px 2px 3px rgba(0, 0, 0, 0.9)) !important;
        }
        .tm-block-btn:active {
            transform: scale(0.95) !important;
            filter: drop-shadow(0px 0px 1px rgba(0, 0, 0, 0.8)) !important;
        }
        .tm-block-popup {
            position: absolute !important;
            bottom: 40px !important;
            right: 0 !important;
            background: #1f1f23 !important;
            border: 1px solid #3a3a3d !important;
            border-radius: 8px !important;
            padding: 10px !important;
            box-shadow: 0 4px 16px rgba(0,0,0,0.7) !important;
            display: flex !important;
            flex-direction: column !important;
            gap: 8px !important;
            min-width: 220px !important;
            z-index: 1000000 !important;
        }
        .tm-popup-btn {
            background: #2f2f35 !important;
            color: #fff !important;
            border: none !important;
            padding: 8px 12px !important;
            border-radius: 4px !important;
            cursor: pointer !important;
            text-align: left !important;
            font-size: 12px !important;
            white-space: nowrap !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
        }
        .tm-popup-btn:hover {
            background: #3f3f46 !important;
        }
        .tm-input-container {
            display: flex !important;
            flex-direction: column !important;
            gap: 6px !important;
        }
        .tm-popup-input {
            background: #0f0f12 !important;
            color: #fff !important;
            border: 1px solid #3a3a3d !important;
            padding: 6px 10px !important;
            border-radius: 4px !important;
            font-size: 12px !important;
        }
        .tm-add-btn {
            background: #e50914 !important;
            text-align: center !important;
            font-weight: bold !important;
        }
        .tm-add-btn:hover {
            background: #b80710 !important;
        } 
        .tm-filter-manager-toggle {
            position: fixed !important;
            top: 12px !important;
            right: 12px !important;
            z-index: 2147483647 !important;
            width: 30px !important;
            height: 30px !important;
            border: 1px solid #555 !important;
            border-radius: 50% !important;
            background: #1f1f23 !important;
            color: #fff !important;
            font-size: 16px !important;
            cursor: pointer !important;
            box-shadow: 0 2px 8px rgba(0, 0, 0, .6) !important;
        }
        .tm-filter-manager-panel {
            position: fixed !important;
            top: 58px !important;
            right: 12px !important;
            z-index: 2147483647 !important;
            display: flex !important;
            flex-direction: column !important;
            width: min(380px, calc(100vw - 20px)) !important;
            max-height: calc(100vh - 70px) !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            padding: 10px !important;
            border: 1px solid #444 !important;
            border-radius: 8px !important;
            background: #1f1f23 !important;
            color: #fff !important;
            font: 12px/1.35 Arial, sans-serif !important;
            box-shadow: 0 4px 18px rgba(0, 0, 0, .7) !important;
        }
        .tm-filter-manager-panel[hidden] {
            display: none !important;
        }
        .tm-filter-manager-header,
        .tm-filter-manager-section-heading {
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 6px !important;
        }
        .tm-filter-manager-header {
            margin-bottom: 8px !important;
            font-size: 12px !important;
        }
        .tm-filter-manager-section-toolbar {
            display: flex !important;
            align-items: center !important;
            gap: 6px !important;
        }
        .tm-filter-manager-select-all,
        .tm-filter-manager-delete,
        .tm-filter-manager-icon {
            border: 0 !important;
            border-radius: 4px !important;
            background: #34343a !important;
            color: #fff !important;
            cursor: pointer !important;
        }
        .tm-filter-manager-select-all,
        .tm-filter-manager-delete {
            padding: 4px 8px !important;
            font-size: 12px !important;
        }
        .tm-filter-manager-select-all:disabled,
        .tm-filter-manager-delete:disabled {
            opacity: .45 !important;
            cursor: default !important;
        }
        .tm-filter-manager-list {
            overflow-y: auto !important;
            min-height: 0 !important;
            flex: 1 1 auto !important;
            padding-top: 4px !important;
        }
        .tm-filter-manager-section {
            margin-bottom: 8px !important;
        }
        .tm-filter-manager-section-heading {
            margin-bottom: 3px !important;
            padding-bottom: 2px !important;
            border-bottom: 1px dashed #666 !important;
            color: #ddd !important;
            font-weight: bold !important;
        }
        .tm-filter-manager-section-list {
            max-height: 260px !important;
            overflow-y: auto !important;
        }
        .tm-filter-manager-row {
            display: grid !important;
            grid-template-columns: 18px minmax(0, 1fr) !important;
            align-items: center !important;
            gap: 6px !important;
            height: 26px !important;
            box-sizing: border-box !important;
            border-bottom: 1px solid #34343a !important;
        }
        .tm-filter-manager-row > .tm-filter-manager-checkbox[type="checkbox"] {
            display: block !important;
            visibility: visible !important;
            opacity: 1 !important;
            appearance: auto !important;
            width: 14px !important;
            height: 14px !important;
            margin: 0 !important;
            cursor: pointer !important;
        }
        .tm-filter-manager-empty-row {
            height: 26px !important;
            box-sizing: border-box !important;
            border-bottom: 1px solid #34343a !important;
        }
        .tm-filter-manager-value {
            display: flex !important;
            align-items: center !important;
            gap: 4px !important;
            min-width: 0 !important;
        }
        .tm-filter-manager-text {
            flex: 1 !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
        }
        .tm-filter-manager-icon {
            flex: 0 0 auto !important;
            min-width: 22px !important;
            min-height: 22px !important;
            font-size: 12px !important;
        }
        .tm-filter-manager-row-delete:hover {
            background: #8c1d24 !important;
        }
        .tm-filter-manager-input {
            flex: 1 !important;
            min-width: 0 !important;
            padding: 4px !important;
            border: 1px solid #666 !important;
            border-radius: 4px !important;
            background: #111 !important;
            color: #fff !important;
            font-size: 12px !important;
        }
            .hiddenbox{
                display: none !important;
                }
            
    `;



    const observer = new MutationObserver((mutations) => {
        let hasRelevantChanges = false;

        for (const mutation of mutations) {
            for (const node of mutation.addedNodes) {
                if (enqueueCardsFromNode(node)) hasRelevantChanges = true;
            }
        }

        if (!hasRelevantChanges) return;

        if (observerSettleTimer !== null) clearTimeout(observerSettleTimer);
        if (idleHandle !== null) {
            cancelIdle(idleHandle);
            idleHandle = null;
        }

        observerSettleTimer = setTimeout(() => {
            observerSettleTimer = null;
            console.log('MutationObserver settled, processing pending nodes. Pending count:', pendingNodes.size, hasRelevantChanges);
            if (pendingNodes.size > 0 && idleHandle === null) {
                idleHandle = scheduleIdle(processBatchInIdle, { timeout: 2000 });
            }
        }, observerQuietPeriod);
    });



    document.addEventListener("DOMContentLoaded", () => {
        document.head.appendChild(style);
        createFilterManager();

        // Observer 관찰 시작
        observer.observe(document.body, { childList: true, subtree: true });

        // 초기 실행
        scanAllExistingCards();

        // 메뉴 등록
        GM_registerMenuCommand(`현재 사이트(${currentConfig.host}) 필터 초기화`, () => {
            if (confirm(`[${currentConfig.host}]의 모든 필터를 초기화하시겠습니까?`)) {
                GM_setValue(STORAGE_KEY, { channels: [], titles: [] });
                location.reload();
            }
        });
    }, { once: true });


})();
