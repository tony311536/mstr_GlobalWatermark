/* global mstrmojo */
(() => {
    mstrmojo.requiresCls("mstrmojo.CustomVisBase");

    if (!mstrmojo.plugins.GlobalWatermark) {
        mstrmojo.plugins.GlobalWatermark = {};
    }

    const WATERMARK_ROOT_ID = "global-mstr-watermark";
    const log = (...args) => console.log("[GlobalWatermark]", ...args);

    /* ================= 用户信息异步获取 ================= */
    async function fetchCurrentUser() {
        try {
            const r1 = await fetch("/MicroStrategyLibrary/api/sessions/userInfo", {
                method: "GET",
                credentials: "include",
                headers: { Accept: "application/json" }
            });
            if (!r1.ok) return null;

            const ui = await r1.json();
            const userId = ui?.id;
            if (!userId) return null;

            const r2 = await fetch(`/MicroStrategyLibrary/api/users/${encodeURIComponent(userId)}`, {
                method: "GET",
                credentials: "include",
                headers: { Accept: "application/json" }
            });
            if (!r2.ok) return null;

            const u = await r2.json();
            const username = u?.username || u?.abbreviation;
            
            return {
                id: userId,
                username,
                fullName: u?.fullName || ui?.fullName
            };
        } catch (err) {
            log("Fetch API Error:", err);
            return null;
        }
    }

    /* ================= 水印 DOM 构建 ================= */
    function renderWatermark(usernameText, dashId) {
        if (document.getElementById(WATERMARK_ROOT_ID)) return;

        const settings = {
            textRotate: -30,
            font: '14px "Arial", sans-serif'
        };

        const watermark = document.createElement('div');
        watermark.style.position = 'absolute';
        watermark.style.top = '50%';
        watermark.style.left = '50%';
        watermark.style.transform = `translate(-50%, -50%) rotate(${settings.textRotate}deg)`;
        watermark.style.pointerEvents = 'none';
        watermark.style.font = settings.font; 

        const div2 = document.createElement('div');
        div2.style.display = "flex";
        div2.style.color = "rgba(0, 0, 0, 0.1)"; 
        div2.style.gap = "100px"; 
        watermark.appendChild(div2);

        for (let i = 0; i < 8; i++) {
            const div3 = document.createElement('div');
            div3.style.display = 'flex';
            div3.style.flexDirection = 'column';
            div3.style.whiteSpace = 'nowrap';
            
            for (let j = 0; j < 85; j++) {
                let p = document.createElement('p');
                p.innerHTML = usernameText;
                p.style.textAlign = 'center';
                p.style.margin = '35px 0'; 
                p.style.lineHeight = '1.5';
                div3.appendChild(p);
            }
            div2.appendChild(div3);
        }

        const wrapperDiv = document.createElement('div');
        wrapperDiv.id = WATERMARK_ROOT_ID;
        wrapperDiv.className = "wrapper-watermark";
        wrapperDiv.dataset.dashId = dashId; // 给水印打上当前 Dashboard 的 ID 标签
        wrapperDiv.appendChild(watermark);

        document.body.appendChild(wrapperDiv);
        log("Watermark rendered successfully.");
    }

    async function initWatermark(dashId) {
        if (window._watermarkIsLoading) return;
        window._watermarkIsLoading = true;

        const user = await fetchCurrentUser();
        window._watermarkIsLoading = false;
        
        if (!user || (!user.username && !user.fullName)) {
            log("Could not fetch valid user information.");
            return;
        }
        const displayText = (user.fullName || user.username).toUpperCase();
        renderWatermark(displayText, dashId);
    }

    /* ================= 【核心突破】永不死去的全局守护进程 (Daemon) ================= */
    function startGlobalDaemon() {
        if (window._watermarkDaemon) return; // 确保全局只有一个守护进程

        const getDashId = (url) => {
            const match = url.match(/\/app\/[A-F0-9]{32}\/([A-F0-9]{32})/i);
            return match ? match[1] : null;
        };

        window._watermarkDaemon = setInterval(() => {
            const activeDashId = getDashId(location.href);
            const wm = document.getElementById(WATERMARK_ROOT_ID);

            if (activeDashId) {
                // 场景 1：在 Dashboard 里面，但没看到水印 -> 立刻触发生成
                if (!wm && !window._watermarkIsLoading) {
                    log("Entered dashboard detected, creating watermark...");
                    initWatermark(activeDashId);
                } 
                // 场景 2：在 Dashboard 里，但是切换到了另外一个不同的 Dashboard -> 销毁旧的，生成新的
                else if (wm && wm.dataset.dashId !== activeDashId) {
                    log("Switched to a different dashboard, regenerating watermark...");
                    wm.remove();
                    if (!window._watermarkIsLoading) {
                        initWatermark(activeDashId);
                    }
                }
            } else {
                // 场景 3：退回到了 Library 首页 -> 无情销毁
                if (wm) {
                    wm.remove();
                    window._watermarkIsLoading = false;
                    log("Exited dashboard, watermark removed.");
                }
            }
        }, 800); // 依然保持 0.8秒 的静默巡视
        log("Global Daemon started.");
    }

    function boot() {
        startGlobalDaemon(); // 文件一加载，立刻启动守护进程
    }

    if (!window.__gwm_boot) {
        window.__gwm_boot = boot;
        boot();
    } else {
        window.__gwm_boot();
    }

    /* ================= Mojo 注册 ================= */
    mstrmojo.plugins.GlobalWatermark.GlobalWatermark = mstrmojo.declare(
        mstrmojo.CustomVisBase,
        null,
        {
            scriptClass: "mstrmojo.plugins.GlobalWatermark.GlobalWatermark",
            cssClass: "GlobalWatermark",
            errorMessage: "Config Error",
            errorTitle: "Watermark",
            
            cardinality: { params: [], attributes: [], metrics: [] },
            supportNEE: true,

            plot: function () {
                // 此时 MSTR 的生命周期已经被架空，只要清空它自带的占位 DOM 即可。
                // 真正的水印生命周期全部交由 Global Daemon 接管！
                this.domNode.innerHTML = ""; 
                return this;
            }
        }
    );
})();