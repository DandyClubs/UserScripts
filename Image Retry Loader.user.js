// ==UserScript==
// @name         Image Retry Loader
// @namespace    http://tampermonkey.net/
// @version      2026.11.22
// @description  Automatically retries loading failed images by checking their existence with GM_xmlhttpRequest.
// @author       Your Name
// @match        *://*/*
// @exclude      https://xhamster.com/*
// @exclude      https://jgirl.org/*
// @grant        GM_xmlhttpRequest
// @connect      *
// @run-at       document-body
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_listValues
// @require      https://cdn.jsdelivr.net/npm/tldts@7.5.5/dist/index.umd.min.js
// @noframes
// ==/UserScript==

(function () {
    'use strict';

    // 이미지 재시도 큐
    const retryQueue = [];
    const retrySet = new Set();
    const failedImagesSet = new Set();
    const imageCheckCache = new WeakMap();

    // 재시도 간격 및 횟수
    const RETRY_INTERVAL = 5000;
    const MAX_RETRY_COUNT = 3;
    const LOAD_TIMEOUT = 30000;
    const DECODE_TIMEOUT = 5000; // 개별 디코딩 처리 타임아웃
    const PROXY_LOAD_TIMEOUT = 30000;

    const tryProxy = ['https://wsrv.nl/?url=', 'https://proxy.duckduckgo.com/iu/?u='];
    const SUCCESSFUL_PROXY_STORAGE_PREFIX = 'successfulProxy:';
    const STORAGE_EXPIRATION = 5 * 24 * 60 * 60 * 1000;
    const BAD_URL_PREFIX = 'badUrl:';
    const PROXY_URL_CACHE_PREFIX = 'imageRetryProxyUrl:';
    const PROXY_URL_CACHE_EXPIRATION = 2 * 24 * 60 * 60 * 1000;
    const successfulProxyByDomain = new Map();

    const extractRootDomain = (url) => tldts.getDomain(url, { allowPrivateDomains: true }) || new URL(url).hostname.toLowerCase();

    class Queue {
        constructor() {
            this.items = {};
            this.front = 0;
            this.rear = 0;
        }
        enqueue(item) { this.items[this.rear++] = item; }
        dequeue(predicate = () => true) {
            for (let index = this.front; index < this.rear; index++) {
                const item = this.items[index];
                if (item === undefined || !predicate(item)) continue;

                delete this.items[index];
                while (this.front < this.rear && !Object.prototype.hasOwnProperty.call(this.items, this.front)) {
                    this.front++;
                }
                return item;
            }
            return undefined;
        }
        remove(item) {
            let removed = false;
            for (let index = this.front; index < this.rear; index++) {
                if (this.items[index] === item) {
                    delete this.items[index];
                    removed = true;
                }
            }
            while (this.front < this.rear && !Object.prototype.hasOwnProperty.call(this.items, this.front)) {
                this.front++;
            }
            while (this.rear > this.front && !Object.prototype.hasOwnProperty.call(this.items, this.rear - 1)) {
                this.rear--;
            }
            if (this.front === this.rear) {
                this.front = 0;
                this.rear = 0;
            }
            return removed;
        }
        get size() { return this.rear - this.front; }
        isEmpty() { return this.size === 0; }
    }

    // =========================================================================
    // [개선] img.decode() 전용 전역 순차 처리 큐 (디코딩 타임아웃 안전장치 포함)
    // =========================================================================
    const decodeQueue = new Queue();
    let isDecoding = false;

    function imageDimensions(img) {
        return img.naturalWidth > 1 && img.naturalHeight > 1;
    }

    function enqueueDecode(img) {
        return new Promise((resolve) => {
            if (!img || !img.isConnected) {
                return resolve(false);
            }
            if (img.complete && !imageDimensions(img)) {
                return resolve(false);
            }
            const targetSrc = img.src;

            decodeQueue.enqueue({
                img,
                targetSrc,
                resolve
            });
            if (!isDecoding) {
                processDecodeQueue();
            }
        });
    }

    async function processDecodeQueue() {
        if (isDecoding) return;
        isDecoding = true;

        while (!decodeQueue.isEmpty()) {
            const task = decodeQueue.dequeue();
            if (!task) continue;

            const { img, targetSrc, resolve } = task;

            // 대기 중 DOM에서 제거된 경우 스킵 및 상세 로그
            if (!img || !img.isConnected) {
                console.warn('[ImageRetry] decode() 스킵 - DOM 연결 해제됨:', {
                    targetSrc,
                    isConnected: Boolean(img?.isConnected),
                });
                resolve(false);
                continue;
            }

            // 대기 중 src가 다른 값으로 변경된 경우 체크
            const currentSrc = img.src;
            if (targetSrc && currentSrc && currentSrc !== targetSrc) {
                console.warn('[ImageRetry] decode() 경고 - 대기 중 src 변경됨:', {
                    targetSrc,
                    currentSrc,
                });
            }

            const startTime = performance.now();
            let decodeTimer;

            try {
                if ('decode' in img) {
                    const decodePromise = img.decode().then(
                        () => true,
                        (err) => {
                            const elapsedMs = Math.round(performance.now() - startTime);
                            console.warn('[ImageRetry] decode() 실패:', {
                                targetSrc,
                                currentSrc: img.src,
                                elapsedMs,
                                complete: img.complete,
                                naturalWidth: img.naturalWidth,
                                naturalHeight: img.naturalHeight,
                                errorName: err?.name,
                                errorMessage: err?.message,
                                error: err,
                            });
                            return false;
                        }
                    );

                    const timeoutPromise = new Promise((resolveTimeout) => {
                        decodeTimer = setTimeout(() => {
                            const elapsedMs = Math.round(performance.now() - startTime);
                            console.warn('[ImageRetry] decode() 처리 타임아웃:', {
                                targetSrc,
                                currentSrc: img.src,
                                timeoutMs: DECODE_TIMEOUT,
                                elapsedMs,
                                complete: img.complete,
                                naturalWidth: img.naturalWidth,
                                naturalHeight: img.naturalHeight,
                            });
                            resolveTimeout(false);
                        }, DECODE_TIMEOUT);
                    });

                    const decoded = await Promise.race([decodePromise, timeoutPromise]);
                    resolve(decoded && imageDimensions(img));
                } else {
                    resolve(imageDimensions(img));
                }
            } catch (err) {
                const elapsedMs = Math.round(performance.now() - startTime);
                console.warn('[ImageRetry] decode() 큐 처리 중 예외 발생:', {
                    targetSrc,
                    currentSrc: img?.src,
                    elapsedMs,
                    errorName: err?.name,
                    errorMessage: err?.message,
                    error: err,
                });
                resolve(false);
            } finally {
                clearTimeout(decodeTimer);
            }
        }

        isDecoding = false;
    }
    // =========================================================================

    const lazyImageQueue = new Queue();
    const queuedLazyImages = new WeakSet();
    const checkingLazyImages = new WeakSet();
    const pendingLazyImageChecks = new WeakSet();
    const waitingForSrcImages = new WeakSet();
    const appliedCachedProxyUrls = new WeakMap();

    const checkImageVisibility = async (img) => {
        if (!img?.isConnected || queuedLazyImages.has(img)) return;
        if (!hasImageSource(img)) {
            waitingForSrcImages.add(img);
            return;
        }
        waitingForSrcImages.delete(img);

        if (checkingLazyImages.has(img)) {
            pendingLazyImageChecks.add(img);
            return;
        }

        checkingLazyImages.add(img);
        try {
            if (await isListImage(img) && img.isConnected && !queuedLazyImages.has(img)) {
                queuedLazyImages.add(img);
                img.setAttribute('loading', 'lazy');
                lazyImageQueue.enqueue(img);
                startLazyWorkers();
            }
        } catch (error) {
            console.error('[ImageRetry] 이미지 검사 중 오류가 발생했습니다:', error, img);
        } finally {
            checkingLazyImages.delete(img);
            if (pendingLazyImageChecks.has(img)) {
                pendingLazyImageChecks.delete(img);
                checkImageVisibility(img);
            }
        }
    };

    async function waitForImage(img, timeout) {
        if (!img || !img.isConnected) {
            console.warn('[ImageRetry] 이미지가 연결되지 않았습니다:', img);
            return 'skipped';
        }
        return new Promise((resolve) => {
            const currentSrc = img.getAttribute('src');

            img.removeAttribute('loading');

            if (!currentSrc || currentSrc === "" || img.src === window.location.href) {
                console.warn('[ImageRetry] src가 비어있거나 잘못된 이미지:', img.src, img);
                img.dataset.loaded = "false";
                return resolve('skipped');
            }

            if (img.src.startsWith('blob:')) {
                img.dataset.loaded = "true";
                return resolve('loaded');
            }

            // 이미 브라우저에 로드된 상태라면 네트워크 타이머 없이 바로 디코드 큐로 진입            

            //console.log(`[ImageRetry] 이미지 로딩 상태 확인: complete=${img.complete}, naturalWidth=${img.naturalWidth}, naturalHeight=${img.naturalHeight} => ${img.src} Dimensions = ${imageDimensions(img)}`, img);
            if (img.complete && imageDimensions(img)) {
                enqueueDecode(img).then((ok) => {
                    if (ok) {
                        img.dataset.loaded = "true";
                        resolve('loaded');
                    } else {
                        console.warn(`[ImageRetry] decode 결과: corrupted => ${img.src}: ${img.complete}`, img, `${img.naturalWidth} x ${img.naturalHeight}`);
                        resolve('corrupted');
                    }
                });
                return;
            } else if (img.complete && !imageDimensions(img)) {
                console.warn(`[ImageRetry] 이미지가 깨진 상태로 로드 완료됨 => ${img.src}: ${img.complete}`, img, `${img.naturalWidth} x ${img.naturalHeight}`);
                img.dataset.loaded = "false";
                return resolve('corrupted');
            }

            const originalSrc = img.src;
            const fallbackSrc = originalSrc.replace(
                /^(https?:\/\/(?:[^/?#]*\.)?pixhost)\.(to|cc)(?=[:/?#]|$)/i,
                (_, host, tld) => `${host}.${tld.toLowerCase() === 'to' ? 'cc' : 'to'}`
            );
            const isPixhost = /pixhost\.(to|cc)/i.test(originalSrc) && fallbackSrc !== originalSrc;

            const FALLBACK_DELAY_MS = 5000;
            let switchedToFallback = isPixhost ? false : true;
            let finished = false;

            const totalTimeoutMs = isPixhost ? timeout + FALLBACK_DELAY_MS : timeout;
            const networkTimer = setTimeout(() => {
                console.warn(`[ImageRetry] 네트워크 로딩 타임아웃: ${img.src}`);
                finish('timeout');
            }, totalTimeoutMs);

            const fallbackTimer = isPixhost
                ? setTimeout(() => {
                    if (!finished && !switchedToFallback) {
                        console.warn(`[ImageRetry] 5초 내 무응답 → 대체 도메인 전환: ${fallbackSrc}`);
                        switchToFallback();
                    }
                }, FALLBACK_DELAY_MS)
                : null;

            function cleanup() {
                clearTimeout(networkTimer);
                if (fallbackTimer) clearTimeout(fallbackTimer);
                img.removeEventListener('load', onLoad);
                img.removeEventListener('error', onError);
            }

            function finish(result) {
                if (finished) return;
                finished = true;
                //console.warn(`[ImageRetry] 이미지 로딩 종료: ${result} => ${img.src}`, img);
                cleanup();
                resolve(result);
            }

            function finishLoaded() {
                if (finished) return;
                finished = true;
                cleanup();

                if (!img || !img.isConnected) {
                    console.warn('[ImageRetry] finishLoaded: 이미지가 연결되지 않았습니다:', img);
                    resolve('skipped');
                    return;
                }

                enqueueDecode(img).then((ok) => {
                    //console.log(`[ImageRetry] decode 결과: ${ok} => ${img.src}: ${img.complete}`, img, `${img.naturalWidth} x ${img.naturalHeight}`);
                    if (ok) {
                        img.dataset.loaded = "true";
                        resolve('loaded');
                    } else {
                        console.log(`[ImageRetry] decode 결과 (onLoad 이후): corrupted => ${img.src}: ${img.complete}`, img, `${img.naturalWidth} x ${img.naturalHeight}`);
                        resolve('corrupted');
                    }
                });
            }

            function switchToFallback() {
                if (!isPixhost || switchedToFallback || finished) return;
                switchedToFallback = true;
                if (fallbackTimer) clearTimeout(fallbackTimer);
                img.src = fallbackSrc;
                // 이미 캐시되어 있거나 즉시 실패한 상태일 수 있으므로 확인
                if (img.complete && imageDimensions(img)) {
                    finishLoaded();
                } else if (img.complete && !imageDimensions(img)) {
                    console.warn('[ImageRetry] switchToFallback: 이미지 차원 확인 실패:', img);
                    finish('error');
                }
            }

            function onLoad() {
                if (!img || !img.isConnected) {
                    console.warn('[ImageRetry] onLoad: 이미지가 연결되지 않았습니다:', img);
                    finish('skipped');
                    return;
                }
                // 혹시 늦게 도착한 이전 요청의 load 이벤트가 새 fallbackSrc와 꼬이지 않도록 확인
                if (img.complete && imageDimensions(img)) {
                    finishLoaded();
                }
            }

            function onError() {
                if (!img || !img.isConnected) {
                    console.warn('[ImageRetry] onError: 이미지가 연결되지 않았습니다:', img);
                    finish('skipped');
                    return;
                }
                if (!isPixhost) {
                    finish('error');
                    return;
                }
                if (!switchedToFallback) {
                    console.warn(`[ImageRetry] 원본 로드 실패 → 대체 도메인 즉시 전환: ${fallbackSrc}`);
                    switchToFallback();
                } else {
                    finish('error');
                }
            }

            img.addEventListener('load', onLoad);
            img.addEventListener('error', onError);
        });
    }

    const CONCURRENCY = 3;
    const activeWorkersByDomain = new Map();

    function getImageDomain(img) {
        try {
            return extractRootDomain(img.src).toLowerCase();
        } catch {
            console.warn(`error ${img.src}`)
        }
    }

    function startLazyWorkers() {
        let img;
        while ((img = lazyImageQueue.dequeue((queuedImage) =>
            (activeWorkersByDomain.get(getImageDomain(queuedImage)) || 0) < CONCURRENCY
        ))) {
            const domain = getImageDomain(img);
            activeWorkersByDomain.set(domain, (activeWorkersByDomain.get(domain) || 0) + 1);
            runLazyWorker(img, domain);
        }
    }

    async function runLazyWorker(img, domain) {
        try {
            if (img && img.isConnected) {
                const result = await waitForImage(img, LOAD_TIMEOUT);
                if (result === 'error' || result === 'corrupted' || result === 'timeout') {
                    console.warn(`[ImageRetry] 이미지 로딩 결과: ${result} => ${img.src}`, img);
                    const originalSrc = appliedCachedProxyUrls.get(img);
                    if (originalSrc) {
                        appliedCachedProxyUrls.delete(img);
                        removeProxyUrl(originalSrc);
                        img.src = originalSrc;
                    }
                    if (!retrySet.has(getPureUrl(img.src))) {
                        enqueueFailedImage(img, result);
                    }
                } else if (result === 'skipped') {
                    console.warn(`[ImageRetry] 이미지 로딩 결과: ${result} => ${img.src}`, img);
                } else {
                    appliedCachedProxyUrls.delete(img);
                }
            }
        } finally {
            queuedLazyImages.delete(img);
            const activeWorkers = activeWorkersByDomain.get(domain) - 1;
            if (activeWorkers === 0) {
                activeWorkersByDomain.delete(domain);
            } else {
                activeWorkersByDomain.set(domain, activeWorkers);
            }
            startLazyWorkers();
        }
    }

    function getHeader(headers, name) {
        const match = headers.match(new RegExp(`^${name}:\\s*(.*)$`, 'im'));
        return match ? match[1].trim() : null;
    }

    function isCloudflareChallenge(response) {
        const headers = response.responseHeaders || '';

        const contentType = getHeader(headers, 'content-type');
        const server = getHeader(headers, 'server');
        const finalUrl = response.finalUrl || '';

        if (finalUrl.includes('challenges.cloudflare.com')) return true;

        if (server && server.toLowerCase().includes('cloudflare') &&
            contentType && contentType.includes('text/html')) {
            return true;
        }

        return false;
    }

    function isImageResponse(response) {
        const contentType = getHeader(response.responseHeaders, 'content-type');
        return contentType && contentType.startsWith('image/');
    }

    function getContentLength(response) {
        const len = getHeader(response.responseHeaders, 'content-length');
        return len ? parseInt(len, 10) : null;
    }

    async function checkImage(url, options = {}) {
        const {
            timeout = 10000,
            minSize = 300,
            retry = true
        } = options;

        const headResult = await request(url, 'HEAD', timeout);
        const judged = judgeResponse(headResult, { minSize });

        if (judged.final) {
            return judged.result;
        }

        if (retry) {
            const getResult = await request(url, 'GET', timeout, {
                Range: 'bytes=0-1023'
            });

            return judgeResponse(getResult, { minSize, forceFinal: true }).result;
        }

        return { exists: false, retry: true, reason: 'uncertain' };
    }

    function request(url, method, timeout, headers = {}) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method,
                url,
                headers,
                timeout,
                onload: (res) => resolve({ type: 'load', res }),
                onerror: () => resolve({ type: 'error' }),
                ontimeout: () => resolve({ type: 'timeout' }),
                onabort: () => resolve({ type: 'abort' })
            });
        });
    }

    function getProxyUrlCacheKey(originalUrl) {
        return `${PROXY_URL_CACHE_PREFIX}${originalUrl}`;
    }

    function readProxyUrlCache(originalUrl) {
        let serialized;
        try {
            serialized = localStorage.getItem(getProxyUrlCacheKey(originalUrl));
        } catch (error) {
            console.error('[ImageRetry] 프록시 URL 캐시를 읽을 수 없습니다:', error);
            return null;
        }

        if (!serialized) return null;

        try {
            const saved = JSON.parse(serialized);
            if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
                return saved;
            }
            console.error('[ImageRetry] 프록시 URL 캐시 형식이 올바르지 않습니다.');
        } catch (error) {
            console.error('[ImageRetry] 프록시 URL 캐시를 파싱할 수 없습니다:', error);
        }

        try {
            localStorage.removeItem(getProxyUrlCacheKey(originalUrl));
        } catch (error) {
            console.error('[ImageRetry] 손상된 프록시 URL 캐시를 삭제할 수 없습니다:', error);
        }
        return null;
    }

    function writeProxyUrlCache(originalUrl, saved) {
        try {
            localStorage.setItem(getProxyUrlCacheKey(originalUrl), JSON.stringify(saved));
        } catch (error) {
            console.error('[ImageRetry] 프록시 URL 캐시를 저장할 수 없습니다:', error);
        }
    }

    function cleanProxyUrlCache() {
        let cacheKeys;
        try {
            cacheKeys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
                .filter(key => key && key.startsWith(PROXY_URL_CACHE_PREFIX));
        } catch (error) {
            console.error('[ImageRetry] 프록시 URL 캐시 목록을 읽을 수 없습니다:', error);
            return;
        }

        for (const cacheKey of cacheKeys) {
            const originalUrl = cacheKey.slice(PROXY_URL_CACHE_PREFIX.length);
            getSavedProxyUrl(originalUrl);
        }
    }

    function saveProxyUrl(originalUrl, proxyUrl) {
        if (!originalUrl || !proxyUrl || !isProxyUrl(proxyUrl)) return;

        writeProxyUrlCache(originalUrl, {
            proxyUrl,
            savedAt: Date.now()
        });
    }

    function removeProxyUrl(originalUrl) {
        try {
            localStorage.removeItem(getProxyUrlCacheKey(originalUrl));
        } catch (error) {
            console.error('[ImageRetry] 프록시 URL 캐시를 삭제할 수 없습니다:', error);
        }
    }

    function getSavedProxyUrl(originalUrl) {
        const saved = readProxyUrlCache(originalUrl);
        if (!saved) return null;

        if (typeof saved.proxyUrl !== 'string' ||
            !isProxyUrl(saved.proxyUrl) ||
            !Number.isFinite(saved.savedAt) ||
            Date.now() - saved.savedAt > PROXY_URL_CACHE_EXPIRATION) {
            removeProxyUrl(originalUrl);
            return null;
        }

        return saved.proxyUrl;
    }

    async function getCachedProxyUrl(originalUrl) {
        const proxyUrl = getSavedProxyUrl(originalUrl);
        if (!proxyUrl) return null;

        const result = await checkImage(proxyUrl, { timeout: PROXY_LOAD_TIMEOUT, minSize: 0 });
        if (result.exists) return proxyUrl;

        removeProxyUrl(originalUrl);
        return null;
    }

    function findFirstWorkingProxy(url, proxyUrls) {
        if (proxyUrls.length === 0) return Promise.resolve(null);

        return new Promise((resolve) => {
            let remaining = proxyUrls.length;
            let found = false;

            for (const proxyUrl of proxyUrls) {
                const candidateUrl = `${proxyUrl}${encodeURIComponent(url)}`;
                checkImage(candidateUrl, { timeout: PROXY_LOAD_TIMEOUT, minSize: 0 }).then(result => {
                    if (result.exists && !found) {
                        found = true;
                        resolve(candidateUrl);
                        return;
                    } else {
                        console.warn(url, result, candidateUrl);
                    }

                    remaining--;
                    if (remaining === 0 && !found) resolve(null);
                });
            }
        });
    }

    function getSuccessfulProxy(imageDomain) {
        const storageKey = `${SUCCESSFUL_PROXY_STORAGE_PREFIX}${imageDomain}`;
        const saved = successfulProxyByDomain.get(imageDomain) || GM_getValue(storageKey);
        if (!saved) return null;

        if (!tryProxy.includes(saved.proxyUrl) ||
            !Number.isFinite(saved.savedAt) ||
            Date.now() - saved.savedAt > STORAGE_EXPIRATION) {
            successfulProxyByDomain.delete(imageDomain);
            GM_deleteValue(storageKey);
            return null;
        }

        successfulProxyByDomain.set(imageDomain, saved);
        return saved.proxyUrl;
    }

    function saveSuccessfulProxy(imageDomain, proxyUrl) {
        const saved = {
            proxyUrl,
            savedAt: Date.now()
        };
        successfulProxyByDomain.set(imageDomain, saved);
        GM_setValue(`${SUCCESSFUL_PROXY_STORAGE_PREFIX}${imageDomain}`, saved);
    }

    async function findWorkingProxy(url) {


        const cachedProxyUrl = await getCachedProxyUrl(url);
        if (cachedProxyUrl) return cachedProxyUrl;

        let imageDomain;
        try {
            imageDomain = extractRootDomain(url).toLowerCase();
        } catch {
            imageDomain = null;
        }

        const preferredProxy = imageDomain ? getSuccessfulProxy(imageDomain) : null;
        if (preferredProxy) {
            const candidateUrl = `${preferredProxy}${encodeURIComponent(url)}`;
            const result = await checkImage(candidateUrl, { timeout: PROXY_LOAD_TIMEOUT, minSize: 0 });
            //console.log(`[ImageRetry] 도메인 프록시 테스트 결과: ${candidateUrl} => `, result);
            if (result.exists) {
                saveProxyUrl(url, candidateUrl);
                return candidateUrl;
            }
            successfulProxyByDomain.delete(imageDomain);
            GM_deleteValue(`${SUCCESSFUL_PROXY_STORAGE_PREFIX}${imageDomain}`);
        }

        const fallbackProxies = tryProxy.filter(proxyUrl => proxyUrl !== preferredProxy);
        const workingProxy = await findFirstWorkingProxy(url, fallbackProxies);
        if (workingProxy && imageDomain) {
            const successfulProxy = tryProxy.find(proxyUrl => workingProxy.startsWith(proxyUrl));
            if (successfulProxy) saveSuccessfulProxy(imageDomain, successfulProxy);
        }
        if (workingProxy) saveProxyUrl(url, workingProxy);
        return workingProxy;
    }

    function isProxyUrl(url) {
        return tryProxy.some(proxyUrl => url.startsWith(proxyUrl));
    }

    function judgeResponse(responseWrapper, options = {}) {
        const { minSize = 300, forceFinal = false } = options;

        if (!responseWrapper || responseWrapper.type !== 'load') {
            return {
                final: true,
                result: { exists: false, retry: true, reason: responseWrapper?.type || 'fail' }
            };
        }

        const res = responseWrapper.res;
        const status = res.status;

        if (isCloudflareChallenge(res) && status === 200) {
            return {
                final: true,
                result: { exists: false, reason: 'cloudflare_block' }
            };
        }

        const isImage = isImageResponse(res);
        const size = getContentLength(res);

        if (status === 200 || status === 206 || status === 304) {
            if (!isImage) {
                return {
                    final: true,
                    result: { exists: false, reason: 'not_image' }
                };
            }

            if (size !== null && size < minSize) {
                return {
                    final: true,
                    result: { exists: false, reason: 'too_small', size }
                };
            }

            return {
                final: true,
                result: { exists: true, reason: 'ok', size }
            };
        }

        if (status === 400) {
            return {
                final: true,
                result: { exists: false, reason: '400' }
            };
        }

        if (status === 403) {
            if (isImage) {
                return {
                    final: true,
                    result: { exists: true, reason: 'forbidden_but_image' }
                };
            }

            return forceFinal
                ? { final: true, result: { exists: false, reason: 'Region restrictions', status } }
                : { final: false };
        }

        if (status === 404) {
            return {
                final: true,
                result: { exists: false, reason: '404' }
            };
        }

        if (status >= 500) {
            return forceFinal
                ? { final: true, result: { exists: false, reason: 'server_error' } }
                : { final: false };
        }

        return forceFinal
            ? { final: true, result: { exists: false, reason: 'unknown' } }
            : { final: false };
    }

    const RETRY_CONCURRENCY = 2;
    let retryWorkers = 0;

    let lastQueuedByDomain = null;

    function enqueueFailedImage(imgElement, reason = '') {
        if (!imgElement || !imgElement.isConnected) {
            return;
        }
        const pureSrc = getPureUrl(imgElement.src);

        if (pureSrc.startsWith('blob:') || pureSrc.startsWith('data:')) {
            return;
        }

        if (retrySet.has(pureSrc) && failedImagesSet.has(pureSrc)) {
            return;
        }

        imgElement.dataset.retryCount = imgElement.dataset.retryCount ? parseInt(imgElement.dataset.retryCount) : 1;

        const queuedDomain = extractRootDomain(imgElement.src).toLowerCase();
        if (retryQueue.length) {
            const lastItem = retryQueue[retryQueue.length - 1];
            lastQueuedByDomain = extractRootDomain(lastItem?.imgElement?.src).toLowerCase();
        } else {
            lastQueuedByDomain = null;
        }

        const shouldDelay = retryQueue.length === 0 || /(?:^|\.)pixhost\.(?:to|cc)$/i.test(queuedDomain) || (isProxyUrl(queuedDomain) && queuedDomain === lastQueuedByDomain);

        retryQueue.push({ imgElement, reason, shouldDelay });
        retrySet.add(pureSrc);
        console.log(`[ImageRetry] 큐에 이미지 추가됨: \n${imgElement.src}\n`, imgElement, `\n${reason}`);
        startRetryWorkers();
    }

    function startRetryWorkers() {
        while (retryWorkers < RETRY_CONCURRENCY && retryQueue.length > 0) {
            runRetryWorker();
        }
    }

    async function runRetryWorker() {
        if (retryQueue.length === 0) {
            return;
        }
        retryWorkers++;

        const item = retryQueue.shift();
        retrySet.delete(getPureUrl(item.imgElement.src));

        await sleep(item.shouldDelay ? RETRY_INTERVAL : 0);

        try {
            const imgElement = item.imgElement;
            if (!imgElement || !imgElement.isConnected) {
                return;
            }

            const imgElementSrc = imgElement.src;

            if (!imgElementSrc || imgElementSrc.startsWith('blob:') || imgElementSrc.startsWith('data:')) {
                return;
            }

            let retryCount = parseInt(imgElement.dataset.retryCount);

            let workingProxy = null;

            if (isProxyUrl(imgElementSrc)) {
                workingProxy = imgElementSrc;
            }

            let checkResult = imageCheckCache.get(imgElement);

            if (!workingProxy && (!checkResult || checkResult.src !== imgElementSrc)) {
                checkResult = {
                    src: imgElementSrc,
                    result: await checkImage(imgElementSrc)
                };
                imageCheckCache.set(imgElement, checkResult);
            }

            if (!imgElement || !imgElement.isConnected) {
                return;
            }

            if (checkResult) {
                console.log(`[ImageRetry] 이미지 존재 여부 확인 결과: `, checkResult.result, imgElement);
            }

            const { exists, reason, status = null } = checkResult?.result || {};

            const blockProxy = new RegExp(`(${blockTryProxyPattern})`, 'i').test(imgElementSrc);

            if (exists && !blockProxy && !workingProxy && item.reason === 'timeout' &&
                (getDomainForComparison(new URL(imgElementSrc).hostname) !== getDomainForComparison(window.location.hostname) &&
                    retryCount > 2)) {
                console.log('[ImageRetry] 타임아웃 후 로드 가능한 프록시를 시도합니다:', imgElementSrc, imgElement);
                imgElement.dataset.loaded = "pending";
                workingProxy = await findWorkingProxy(imgElementSrc);
                if (workingProxy) {
                    console.log('[ImageRetry] 타임아웃 후 로드 가능한 프록시를 적용합니다:', workingProxy);
                } else {
                    imgElement.dataset.loaded = "false";
                    console.warn('[ImageRetry] 타임아웃된 이미지의 프록시 후보에서 로드에 실패했습니다:', imgElementSrc, imgElement);
                    return;
                }
            }

            if (!blockProxy && exists && !workingProxy && retryCount >= MAX_RETRY_COUNT) {
                console.warn(`[ImageRetry] 최대 재시도 횟수(${MAX_RETRY_COUNT}회)에 도달했습니다.`, imgElement);
                imgElement.dataset.loaded = "pending";
                workingProxy = await findWorkingProxy(imgElementSrc);
                if (workingProxy) {
                    console.log('[ImageRetry] 로드 가능한 프록시를 적용합니다:', workingProxy);
                } else {
                    imgElement.dataset.loaded = "false";
                    console.warn('[ImageRetry] 프록시 후보에서 이미지 로드에 실패했습니다:', imgElementSrc, imgElement);
                    return;
                }
            }

            if (!workingProxy && !exists && (reason === '400' || reason === '404' || reason === 'server_error' || reason === 'not_image')) {
                console.warn(`[ImageRetry] 서버에 존재하지 않는 이미지입니다. 재시도하지 않습니다: ${status ? 'HTTP ' + status : ''} => ${reason}`, imgElement);
                failedImagesSet.add(getPureUrl(imgElement.src));
                saveBadLink(imgElement.src);
                imgElement.dataset.loaded = "false";
                //imgElement.style.display = 'none';
                return;
            }

            if (!blockProxy && !workingProxy && !exists && reason === 'Region restrictions') {
                console.log('[ImageRetry] 지역 제한 감지, 프록시 이미지 로드 확인 중:', imgElementSrc, imgElement);
                imgElement.dataset.loaded = "pending";
                workingProxy = await findWorkingProxy(imgElementSrc);
                if (workingProxy) {
                    console.log('[ImageRetry] 로드 가능한 프록시를 적용합니다:', workingProxy);
                } else {
                    imgElement.dataset.loaded = "false";
                    console.warn('[ImageRetry] 프록시 후보에서 이미지 로드에 실패했습니다:', imgElementSrc, imgElement);
                    return;
                }
            }

            if (!blockProxy && !workingProxy && !exists && reason === 'timeout') {
                console.log('[ImageRetry] 타임아웃, 프록시 이미지 로드 확인 중:', imgElementSrc, imgElement);
                imgElement.dataset.loaded = "pending";
                workingProxy = await findWorkingProxy(imgElementSrc);
                if (workingProxy) {
                    console.log('[ImageRetry] 로드 가능한 프록시를 적용합니다:', workingProxy);
                } else {
                    imgElement.dataset.loaded = "false";
                    console.warn('[ImageRetry] 프록시 후보에서 이미지 로드에 실패했습니다:', imgElementSrc, imgElement);
                    return;
                }
            }

            if (!exists && !blockProxy && !workingProxy && reason === 'too_small') {
                console.log('[ImageRetry] 이미지가 너무 작음:', imgElementSrc, imgElement);
                imgElement.dataset.loaded = "false";
                return;
            }


            function removeRetryListeners() {
                imgElement.removeEventListener('load', retryLoad);
                imgElement.removeEventListener('error', retryError);
            }

            const retrySrc = workingProxy || imgElementSrc;

            let retryLoadTimer;
            let retryFinished = false;

            function retryLoad() {
                if (retryFinished) return;
                const loadedSrc = imgElement.src;
                removeRetryListeners();

                // 재시도 이미지 역시 순차 디코드 큐에서 1개씩 검증
                enqueueDecode(imgElement).then((ok) => {
                    if (ok) {
                        if (!retryFinished && imgElement.src === loadedSrc) {
                            imgElement.dataset.loaded = "true";
                        }
                        retryFinished = true;
                        clearTimeout(retryLoadTimer);
                    } else {
                        console.warn('[ImageRetry] 재시도 이미지 decode 실패:', loadedSrc);
                        if (imgElement.src === loadedSrc) {
                            retryError();
                        } else {
                            retryFinished = true;
                            clearTimeout(retryLoadTimer);
                        }
                    }
                });
            }

            function retryError(reason = 'retry_error') {
                if (retryFinished) return;
                if (reason !== 'timeout') reason = 'retry_error';
                retryFinished = true;
                clearTimeout(retryLoadTimer);
                removeRetryListeners();
                if (retryCount >= MAX_RETRY_COUNT) {
                    imgElement.dataset.loaded = "false";
                    console.warn(`[ImageRetry] 최대 재시도 횟수(${MAX_RETRY_COUNT}회)에 도달했습니다. 이미지 로드 실패: `, imgElement);
                } else if (isProxyUrl(imgElement.src)) {
                    imgElement.dataset.loaded = "false";
                    console.warn('[ImageRetry] 프록시 이미지 로드에 실패했습니다:', imgElement);
                } else {
                    if (exists && !retrySet.has(getPureUrl(imgElement.src))) {
                        imgElement.dataset.retryCount = ++retryCount;
                        console.log(`[ImageRetry] 이미지 재시도 대기열에 추가 (${retryCount}회차): `, imgElement);
                        enqueueFailedImage(imgElement, reason);
                    } else if (!exists && reason !== 'error') {
                        console.log(`[ImageRetry] 이미지 로드 실패: `, checkResult.result, imgElement);
                        imgElement.dataset.loaded = "false";
                    }
                }
            }

            imgElement.addEventListener('load', retryLoad);
            imgElement.addEventListener('error', retryError);
            retryLoadTimer = setTimeout(() => {
                if (imgElement.src !== retrySrc) {
                    retryFinished = true;
                    removeRetryListeners();
                    return;
                }
                console.warn(`[ImageRetry] 재시도 이미지 로딩 타임아웃 (${LOAD_TIMEOUT}ms):`, imgElement);
                retryError('timeout');
            }, LOAD_TIMEOUT);

            imgElement.setAttribute('src', retrySrc);

        } finally {
            retryWorkers--;
            startRetryWorkers();
        }
    }

    // MutationObserver: 새 이미지 등록 및 큐 대기 이미지 제거 감시
    const observer = new MutationObserver((mutationsList) => {
        const addSet = new Set();
        const removeSet = new Set();
        for (const mutation of mutationsList) {
            if (mutation.type === 'attributes') {
                if (mutation.attributeName === 'src' &&
                    mutation.target.tagName === 'IMG' &&
                    mutation.target.isConnected) {
                    if (!hasImageSource(mutation.target)) {
                        waitingForSrcImages.add(mutation.target);
                    } else if (waitingForSrcImages.has(mutation.target)) {
                        waitingForSrcImages.delete(mutation.target);
                        addSet.add(mutation.target);
                    }
                }
                continue;
            }
            if (mutation.type !== 'childList') continue;

            mutation.removedNodes.forEach(node => {
                if (node.nodeType !== Node.ELEMENT_NODE) return;
                const imgs = node.tagName === 'IMG' ? [node] : [...node.querySelectorAll('img')];
                imgs.forEach(img => {
                    if (lazyImageQueue.remove(img)) {
                        removeSet.add(img);
                    }
                });
            });

            if (mutation.addedNodes.length > 0) {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType !== Node.ELEMENT_NODE) return;
                    const imgs = node.tagName === 'IMG' ? [node] : [...node.querySelectorAll('img')];
                    imgs.forEach(img => {
                        if (img.isConnected) {
                            addSet.add(img);
                        }
                    });
                });
            }
        }
        if (removeSet.size > 0) {
            //console.log('[ImageRetry] 제거된 이미지가 큐에서 삭제됨:', removeSet);
            removeSet.forEach(img => {
                queuedLazyImages.delete(img);
            });
        }
        if (addSet.size > 0) {
            //console.log('[ImageRetry] 새 이미지가 큐에 추가됨:', addSet);
            addSet.forEach(img => {
                checkImageVisibility(img);
            });
        }

    });

    function isRealDomain(url) {
        try {
            const u = new URL(url);
            const hostname = u.hostname;

            const regex = /^(?!-)([a-zA-Z0-9-]{1,63}\.)+[a-zA-Z]{2,}$/;
            return regex.test(hostname);
        } catch {
            return false;
        }
    }

    function getDomainForComparison(hostname) {
        return tldts.getDomain(hostname, { allowPrivateDomains: true }) || hostname.toLowerCase();
    }

    function getPureUrl(url) {
        if (!url) return '';

        if (isProxyUrl(url)) {
            return url;
        }
        try {
            let absoluteUrl = url;

            if (url.startsWith('//')) {
                absoluteUrl = window.location.protocol + url;
            }
            else if (/^https?:\/\/\//.test(url)) {
                absoluteUrl = url.replace(/^https?:\/\/\//, window.location.origin + '/');
            }
            const u = new URL(absoluteUrl, window.location.href);
            return u.origin + u.pathname;

        } catch (e) {
            console.error(`[Error] URL 파싱 실패: ${url}`, e);
            return url;
        }
    }

    function getFixUrl(videoPageUrl, brokenSrc) {
        return new Promise((resolve, reject) => {
            const fileNameMatch = brokenSrc.match(/\/([^\/]+\.(jpg|jpeg|png|gif|webp))/i);
            if (!fileNameMatch) {
                return reject('파일명 추출 실패');
            }
            const targetFileName = fileNameMatch[1].split('.')[0];

            GM_xmlhttpRequest({
                method: 'GET',
                url: videoPageUrl,
                onload: function (result) {
                    if (result.status === 200) {
                        const parser = new DOMParser();
                        const doc = parser.parseFromString(result.responseText, 'text/html');

                        const matchedImg = doc.querySelector(`img[src*="${targetFileName}"]`);

                        if (matchedImg) {
                            const realSrc = matchedImg.getAttribute('src');
                            console.log(`[Success] 매칭 성공: ${realSrc}`);
                            resolve(realSrc);
                        } else {
                            reject(`[Fail] 해당 파일명을 가진 이미지를 찾을 수 없음: ${targetFileName}`);
                        }
                    } else {
                        reject(`서버 응답 에러: ${result.status}`);
                    }
                },
                onerror: reject
            });
        });
    }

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
        "ess-data",
    ];

    let lazyAttributesMap = [];
    lazyAttributes.forEach(function (name) {
        lazyAttributesMap[name] = true;
    });

    function hasImageSource(img) {
        const src = img.getAttribute('src');
        if (src && src.trim()) return true;

        for (const attr of img.attributes) {
            if (lazyAttributesMap[attr.name] && attr.value.trim()) return true;
        }
        return false;
    }

    const targetDomains = `
                imagebam.com
                fastpic.(org|ru|net)
                static-file.com
                dmm.co.jp
                faleno.jp
                eleggp.com
                javstore.net
                `;

    const domainpattern = targetDomains
        .trim()
        .split('\n')
        .map(d => d.replace(/\./g, '\\.').trim())
        .filter(Boolean)
        .join('|');

    const domainRegex = new RegExp(`(${domainpattern})`, 'i');

    const tryProxyPattern = `
    gifyu.com
    11img.com    
    casimages.com
    `.trim()
        .split('\n')
        .map(d => d.replace(/\./g, '\\.').trim())
        .filter(Boolean)
        .join('|');

    const blockTryProxyPattern = `
    ymawv.la
    `.trim()
        .split('\n')
        .map(d => d.replace(/\./g, '\\.').trim())
        .filter(Boolean)
        .join('|');

    async function isListImage(img) {

        if (!img || !img.isConnected) return false;
        if (img.dataset.isFixing) return false;
        if (img.closest('.hiddenbox')) return false;
        if (img.closest('.viewer-container')) return false;
        if (img.closest('div.preview-parent section.preview div.preview-container figure.figure')) return false;
        if (img.dataset.slider) return false;


        let rawSrc = img.src;
        if (/counter\.yadro\.ru/.test(rawSrc)) return false;

        if (rawSrc.startsWith('http://data:image')) {
            img.src = rawSrc.replace('http://', '');
            rawSrc = img.src;
        }

        for (const attr of img.attributes) {
            if (lazyAttributesMap[attr.name]) {
                if (attr.value && attr.value.trim() !== '') {
                    img.src = attr.value;
                    img.removeAttribute(attr.name);
                    rawSrc = attr.value;
                    break;
                }
            }
        }

        if (!rawSrc || rawSrc.startsWith('blob:') || rawSrc.startsWith('data:') || rawSrc.startsWith('https://cm-exchange.toast.com/pixel')) {
            console.warn(`[Skip] 이미지 src가 비어있거나 blob/data URL입니다: ${rawSrc}`, img);
            return false;
        }

        const imageDomain = extractRootDomain(rawSrc).toLowerCase();
        if (imageDomain) {
            const storageKey = `${SUCCESSFUL_PROXY_STORAGE_PREFIX}${imageDomain}`;
            const saved = successfulProxyByDomain.get(imageDomain) || GM_getValue(storageKey);
            if (saved) {
                const alreadyProxy = localStorage.getItem(getProxyUrlCacheKey(rawSrc));
                if (alreadyProxy) {
                    const check = await getCachedProxyUrl(rawSrc);
                    if (check) {
                        img.src = check;
                        return true;
                    }
                }
            }
        }

        if (rawSrc.startsWith('https:///e/attach')) {
            const videoLink = img.closest('a[href*="video.php"]');
            if (videoLink) {
                img.dataset.isFixing = "true";
                console.log(`[Fixing] 이미지 복구 시도 중: ${rawSrc}`);

                getFixUrl(videoLink.href, rawSrc)
                    .then(realUrl => {
                        img.src = realUrl;
                        checkImageVisibility(img);
                    })
                    .catch(err => console.warn(`[Fix-Error] ${err}`));
            }
            return false;
        }

        else if (rawSrc.startsWith('http://')) {
            if (domainRegex.test(rawSrc)) {
                img.src = rawSrc.replace('http://', 'https://');
                rawSrc = img.src;
                console.log(`[HTTPS-Upgrade] 프로토콜 변경 완료: ${img.src}`);
            }
        }

        else if (rawSrc.startsWith('https://i.maxjav.com/')) {
            img.src = getRedirectUrl(rawSrc, "url");
            rawSrc = img.src;
        }

        if (!isRealDomain(rawSrc)) {
            console.warn(`정상적인 도메인이 아닙니다. ${rawSrc} `, img);
            return false;
        }

        if (isBadLink(rawSrc)) {
            console.warn(`[Skip] 이미 404로 기록된 링크입니다: ${rawSrc}`, img);
            img.dataset.loaded = "false";
            //img.style.display = 'none';
            return false;
        }

        if (rawSrc && !isProxyUrl(rawSrc) &&
            !img.dataset.proxyTestFailed &&
            new RegExp(`(${tryProxyPattern})`, 'i').test(rawSrc)) {
            const cachedProxyUrl = getSavedProxyUrl(rawSrc);
            if (cachedProxyUrl) {
                appliedCachedProxyUrls.set(img, rawSrc);
                img.src = cachedProxyUrl;
                rawSrc = cachedProxyUrl;
                return true;
            }

            if (!img.dataset.isProxyTesting) {
                img.dataset.isProxyTesting = 'true';
                img.dataset.loaded = "pending";
                findWorkingProxy(rawSrc)
                    .then(workingProxy => {
                        delete img.dataset.isProxyTesting;
                        if (workingProxy) {
                            img.src = workingProxy;
                            checkImageVisibility(img);
                        } else {
                            console.warn('[ImageRetry] 도메인 프록시 후보에서 이미지 로드에 실패했습니다:', rawSrc, img);
                            img.dataset.proxyTestFailed = 'true';
                            img.dataset.loaded = "false";
                        }
                    })
                    .catch(error => {
                        delete img.dataset.isProxyTesting;
                        console.error('[ImageRetry] 도메인 프록시 테스트 실패:', rawSrc, error, img);
                        img.dataset.proxyTestFailed = 'true';
                        img.dataset.loaded = "false";
                    });
            }
            return false;
        }

        const finalRawSrc = img.src;

        if (!finalRawSrc || finalRawSrc.trim() === "" || finalRawSrc === window.location.href) {
            console.warn(`[Skip] 이미지 src가 비어있거나 현재 페이지 URL과 동일합니다: ${finalRawSrc}`, img);
            return false;
        }
        return true;
    }

    function getRedirectUrl(url, paramName) {
        try {
            const urlObj = new URL(url);
            const params = new URLSearchParams(urlObj.search);
            const redirectUrl = params.get(paramName);

            return redirectUrl ? decodeURIComponent(redirectUrl) : url;
        } catch (e) {
            console.error("Error_getRedirectUrl: " + e);
            return url;
        }
    }

    function saveBadLink(url) {
        const now = Date.now();
        GM_setValue(BAD_URL_PREFIX + getPureUrl(url), now);
    }

    function isBadLink(url) {
        const cleanUrl = getPureUrl(url);
        return GM_getValue(BAD_URL_PREFIX + cleanUrl) !== undefined;
    }

    function cleanOldBadLinks() {
        const now = Date.now();
        const keys = GM_listValues();

        keys.forEach(key => {
            const savedTime = GM_getValue(key);
            if (key.startsWith(SUCCESSFUL_PROXY_STORAGE_PREFIX)) {
                if (!savedTime ||
                    !Number.isFinite(savedTime.savedAt) ||
                    now - savedTime.savedAt > STORAGE_EXPIRATION) {
                    GM_deleteValue(key);
                    console.log(`[Storage] 시간 경과 프록시 데이터 삭제: ${key}`);
                }
            } else if (now - savedTime > STORAGE_EXPIRATION) {
                GM_deleteValue(key);
                console.log(`[Storage] 24시간 경과 데이터 삭제: ${key}`);
            }
        });
    }


    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    document.addEventListener("DOMContentLoaded", () => {
        cleanOldBadLinks();
        cleanProxyUrlCache();
        [...document.querySelectorAll('img')].forEach(img => {
            checkImageVisibility(img);
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['src']
        });
        console.log('[ImageRetry] 스크립트 활성화 완료');

    }, { once: true });

})();