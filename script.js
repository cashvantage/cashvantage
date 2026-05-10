const CONFIG = {
    earnKaroToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJfaWQiOiI2OTIwMjVlMzAxY2Y1MGMxMDllZjU5MDgiLCJlYXJua2FybyI6IjQ2NzA1NjYiLCJpYXQiOjE3NzgxNjY2MTZ9.DoDZlM0mdFAPg3XRr_5N6DCpiUuUjBfMETow-soBQe4",
    dealsCsv: "https://docs.google.com/spreadsheets/d/1WLkBaMbR3ohPLqSVdLoMKVEAFjg6c8_4zRLn9HYq4MM/tq?tqx=out:csv",
    ratesCsv: "https://docs.google.com/spreadsheets/d/1OL_xTlpVOlV1NSYF1ZkPp-EGjRU1ULnqJVLxr_qBSVE/tq?tqx=out:csv",
    claimFormUrl: "https://docs.google.com/forms/d/e/1FAIpQLSeRNxKRUmIufNFmevUic790P73ctNihCo0-0DTlrpXpYqb8bA/viewform",
    fallbackImage: "fallback.png"
};

const DEALS_API = "https://script.google.com/macros/s/AKfycbyuuVQkKRx70q2SFZ_U7-7ggST0fk_80PTlIGCIwSyUP1rSiXNeENriUqKJ77ZiX3tvPA/exec";
const RATES_API = "https://script.google.com/macros/s/AKfycbw_7dPZAQv8bTA5_jnRSishB4dhwbfvnwiPsjgpCcJCz5kJBEfBfgFNdPI56UkuvSk/exec";

const state = {
    finalLink: "",
    dealsLoaded: false,
    ratesLoaded: false,
    rateRows: [],
    activeRateStore: "All",
    theme: "light"
};

const els = {
    html: document.documentElement,
    themeToggle: document.getElementById("themeToggle"),
    themeColorMeta: document.getElementById("themeColorMeta"),
    claimBox: document.getElementById("claimBox"),
    referBox: document.getElementById("refer-box"),
    referralLink: document.getElementById("myReferralLink"),
    productInput: document.getElementById("inputUrl"),
    inputSection: document.getElementById("inputSection"),
    outputBox: document.getElementById("outputBox"),
    finalLink: document.getElementById("finalLink"),
    msg: document.getElementById("msg"),
    dealsView: document.getElementById("dealsView"),
    ratesFilter: document.getElementById("ratesFilter"),
    ratesTable: document.getElementById("ratesTable")
};

async function generateEarnKaroLink(productUrl) {
    const response = await fetch(
        "https://ekaro-api.affiliaters.in/api/converter/public",
        {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${CONFIG.earnKaroToken}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                deal: productUrl,
                convert_option: "convert_share"
            })
        }
    );

    const data = await response.json();

    if (data.message?.includes("authenticate")) {
        throw new Error("Invalid API Token");
    }

    if (data.message?.includes("Url not found")) {
        throw new Error("Paste a valid product URL");
    }

    if (data.message?.includes("could not locate")) {
        throw new Error("This website is not supported");
    }

    if (data.message?.includes("Too many requests")) {
        throw new Error("Too many requests. Try again after 1 minute");
    }

    if (!data.success) {
        throw new Error(data.message || "This product is not supported by CashVantage yet");
    }

    return data.data;
}

async function generateAffiliateLink() {
    if (!els.productInput || !els.inputSection || !els.outputBox) return;
    const input = els.productInput.value.trim();
    const productUrl = extractFirstValidUrl(input);
    const generateBtn = document.querySelector("#inputSection button");

    if (!input) {
        showToast("Paste a product link first", "error");
        return;
    }

    if (!productUrl) {
        showToast("No valid product URL found in pasted text", "error");
        return;
    }

    generateBtn.disabled = true;
    generateBtn.innerText = "⏳ Generating...";
    try {
        showInlineMessage("Generating affiliate link...");

        const finalLink = await generateEarnKaroLink(productUrl);

        state.finalLink = finalLink;

        setFinalLink(finalLink);

        els.inputSection.classList.add("hidden");
        els.outputBox.classList.remove("hidden");

        showToast("Affiliate link generated successfully");
        generateBtn.disabled = false;
        generateBtn.innerText = "💸 Create Earning Link";
    } catch (error) {
        console.warn("EarnKaro conversion failed:", error.message || error);

        generateBtn.disabled = false;
        generateBtn.innerText = "💸 Create Earning Link";
        showToast(error.message || "Failed to generate affiliate link", "error");
        return;
    }
}

function copyLink() {
    if (!state.finalLink) {
        showToast("⚠️ First create your cashback link", "error");
        return;
    }

    navigator.clipboard.writeText(state.finalLink).then(() => {
        showToast("✅ Link copied! Share & earn cashback 💸", "success");
        showInlineMessage("Copied to clipboard");
    }).catch(() => {
        showToast("Copy failed. Select and copy the link manually.", "error");
    });
}

function openDeal() {
    if (!state.finalLink) {
        showToast("⚠️ First create your cashback link", "error");
        return;
    }

    trackEvent("deal_clicked");
    window.open(state.finalLink, "_blank", "noopener,noreferrer");
}

function goBack() {
    if (!els.productInput || !els.inputSection || !els.outputBox) return;
    els.productInput.value = "";
    setFinalLink("");
    els.inputSection.classList.remove("hidden");
    els.outputBox.classList.add("hidden");
    els.productInput.focus();
    showInlineMessage("");
}

async function loadDeals() {
    if (!els.dealsView) return;
    if (state.dealsLoaded) return;
    renderDealSkeleton();

    try {
        const res = await fetch(DEALS_API);
        const deals = await res.json();
        const cards = deals.map(createDealCard).filter(Boolean).join("");
        els.dealsView.innerHTML = cards || renderGridMessage("No deals available right now. Check back soon!");
        state.dealsLoaded = true;
    } catch {
        els.dealsView.innerHTML = renderGridMessage("Unable to load deals right now. Please try again later.");
    }
}

async function loadRates() {
    if (!els.ratesTable || !els.ratesFilter) return;
    if (state.ratesLoaded) return;
    renderRatesSkeleton();

    try {
        const res = await fetch(RATES_API);
        const payload = await res.json();
        const rates = Array.isArray(payload) ? payload : (payload.data || payload.rates || []);
        state.rateRows = rates.map(normalizeRateRow).filter(row => row.store && row.rate);
        renderRateFilters(state.rateRows);
        renderRatesTable(state.rateRows);
        state.ratesLoaded = true;
    } catch {
        els.ratesTable.innerHTML = `<tr><td colspan="3" class="px-6 py-6 text-slate-400">Unable to load rates right now.</td></tr>`;
    }
}

function switchTab(tab) {
    const tabMap = {
        "How it works": { viewId: "worksView",  btnId: "tabHow it Works" },
        "Deals":        { viewId: "dealsView",  btnId: "tabDeals" },
        "Rates":        { viewId: "ratesView",  btnId: "tabRates" },
        "Help":         { viewId: "helpView",   btnId: "tabHelp" }
    };

    Object.entries(tabMap).forEach(([item, { viewId, btnId }]) => {
        const viewEl = document.getElementById(viewId);
        const btnEl  = document.getElementById(btnId);
        if (viewEl) viewEl.classList.toggle("hidden", item !== tab);
        if (btnEl)  btnEl.classList.toggle("tab-active", item === tab);
    });

    if (tab === "Deals") loadDeals();
    if (tab === "Rates") loadRates();
}

function copyReferral() {
    const referral = els.referralLink.innerText.trim();

    if (!referral) {
        showToast("Referral link is unavailable.", "error");
        return;
    }

    navigator.clipboard.writeText(referral).then(() => {
        showToast("Referral link copied.", "success");
        trackEvent("referral_link_copied");
    }).catch(() => {
        showToast("Copy failed. Please copy the referral link manually.", "error");
    });
}

function renderRateFilters(rows) {
    if (!els.ratesFilter) return;

    const stores = Array.from(rows.reduce((map, row) => {
        const key = row.store.toLowerCase();
        if (!map.has(key)) map.set(key, row.store);
        return map;
    }, new Map()).values());

    const filterItems = ["All", ...stores];

    els.ratesFilter.innerHTML = filterItems.map(store => `
        <button type="button" class="${getRateFilterClass(store)}" data-store="${escapeHTML(store)}">
            ${escapeHTML(store)}
        </button>
    `).join("");

    els.ratesFilter.querySelectorAll("[data-store]").forEach(button => {
        button.addEventListener("click", () => filterRates(button.dataset.store || "All"));
    });
}

function filterRates(store) {
    state.activeRateStore = store || "All";
    renderRateFilters(state.rateRows);
    renderRatesTable(state.rateRows);
}

function renderRatesTable(rows) {
    const filteredRows = state.activeRateStore === "All"
        ? rows
        : rows.filter(row => row.store.toLowerCase() === state.activeRateStore.toLowerCase());

    const rateRows = filteredRows.map(createRateRow).filter(Boolean).join("");
    els.ratesTable.innerHTML = rateRows || `<tr><td colspan="3" class="px-6 py-6 text-slate-400">No rates available for this store.</td></tr>`;
}

function getRateFilterClass(store) {
    return [
        "rate-filter-button",
        store === state.activeRateStore ? "rate-filter-active" : ""
    ].filter(Boolean).join(" ");
}

function setFinalLink(link) {
    if (!els.finalLink) return;
    if ("value" in els.finalLink) {
        els.finalLink.value = link;
        return;
    }
    els.finalLink.innerText = link;
}

function setReferralLink() {
    if (!els.referralLink) return;
    const isLocalhost =
        window.location.hostname === "127.0.0.1" ||
        window.location.hostname === "localhost";

    const baseUrl = isLocalhost
        ? "https://yourdomain.vercel.app"
        : window.location.origin;

    els.referralLink.innerText = `${baseUrl}/?ref=CVREFER`;
}

function createDealCard(cols) {
    if (!cols || !cols.title) return "";

    const nameRaw = String(cols.title || "").trim();
    const priceRaw = String(cols.price || "").trim();
    const mrpRaw = String(cols.mrp || "").trim();
    const cashbackRaw = String(cols.cashback || "").trim();
    const linkRaw = String(cols.link || "").trim();
    const imageRaw = String(cols.image || "").trim();
    const couponRaw = String(cols.coupon || "").trim();

    const image = validImageUrl(imageRaw)
        ? imageRaw
        : CONFIG.fallbackImage;

    const offerUrl = parseHttpUrl(linkRaw);
    const isPriceNumber = hasNumber(priceRaw);
    const isMrpNumber = hasNumber(mrpRaw);

    return `
        <article class="bento-card group overflow-hidden">
            <div class="deal-image-shell flex h-52 items-center justify-center p-5">
                <img src="${escapeHTML(image)}" alt="${escapeHTML(nameRaw)}" loading="lazy" decoding="async" onerror="this.src='${CONFIG.fallbackImage}'; this.onerror=null;" class="h-full w-full object-contain transition duration-300 group-hover:scale-105">
            </div>
            <div class="p-6">
                <span class="cashback-text inline-flex rounded-full bg-green-50 px-3 py-1.5 text-xs uppercase tracking-widest">${escapeHTML(formatCashback(cashbackRaw))}</span>
                <h4 class="mt-4 line-clamp-2 min-h-[3rem] text-base font-black leading-6 text-slate-900">${escapeHTML(nameRaw)}</h4>
                <div class="mt-3 flex flex-wrap items-baseline gap-2">
                ${couponRaw ? `
<span class="inline-flex rounded-full bg-yellow-100 px-3 py-1 text-xs font-semibold text-yellow-800">
🎟 Coupon: ${escapeHTML(couponRaw)}
</span>
` : ""}
                    <span class="${isPriceNumber ? "price-big" : "price-text"}">${escapeHTML(priceRaw)}</span>
                    ${mrpRaw ? `<span class="${isMrpNumber ? "price-mrp" : "price-text line-through"}">${escapeHTML(mrpRaw)}</span>` : ""}
                </div>
                <a href="${escapeHTML(offerUrl ? offerUrl.href : "#")}" target="_blank" rel="noopener noreferrer" data-track="deal_click" class="btn-primary mt-6 flex py-4 text-[10px]">🔥 Grab Deal Now</a>
            </div>
        </article>`;
}

function createRateRow(row) {
    const { store, category, rate } = normalizeRateRow(row);

    if (!rate) return "";

    return `
        <tr class="border-b border-slate-100 transition hover:bg-blue-50/50">
            <td class="px-6 py-5 font-black text-slate-900">${escapeHTML(store)}</td>
            <td class="px-6 py-5 text-slate-600">${escapeHTML(category)}</td>
            <td class="cashback-text px-6 py-5">${escapeHTML(formatCashback(rate).replace(" Cashback", ""))}</td>
        </tr>`;
}

function normalizeRateRow(row) {
    if (Array.isArray(row)) {
        const isLegacyTwoColumnRow = row.length < 3;
        return {
            store: String(row[0] || "").trim(),
            category: String(isLegacyTwoColumnRow ? "All Products" : (row[1] || "All Products")).trim(),
            rate: String(isLegacyTwoColumnRow ? (row[1] || "") : (row[2] || "")).trim()
        };
    }

    return {
        store: String(row?.store || row?.Store || row?.name || row?.Name || "").trim(),
        category: String(row?.category || row?.Category || "All Products").trim(),
        rate: String(row?.rate || row?.Rate || row?.cashback || row?.Cashback || "").trim()
    };
}

function renderDealSkeleton() {
    if (!els.dealsView) return;
    els.dealsView.innerHTML = Array.from({ length: 6 }).map(() => `
        <article class="bento-card overflow-hidden">
            <div class="skeleton h-52"></div>
            <div class="space-y-4 p-6">
                <div class="skeleton h-6 w-28 rounded-full"></div>
                <div class="skeleton h-5 w-5/6 rounded-full"></div>
                <div class="skeleton h-5 w-2/3 rounded-full"></div>
                <div class="skeleton h-12 w-full rounded-full"></div>
            </div>
        </article>`).join("");
}

function renderRatesSkeleton() {
    if (!els.ratesTable) return;
    els.ratesTable.innerHTML = Array.from({ length: 5 }).map(() => `
        <tr class="border-b border-slate-100">
            <td class="px-6 py-5"><div class="skeleton h-4 w-32 rounded-full"></div></td>
            <td class="px-6 py-5"><div class="skeleton h-4 w-40 rounded-full"></div></td>
            <td class="px-6 py-5"><div class="skeleton h-4 w-24 rounded-full"></div></td>
        </tr>`).join("");
}

async function fetchCsv(url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("CSV request failed");
    return parseCSV(await res.text());
}

function parseHttpUrl(value) {
    try {
        const url = new URL(String(value || "").trim());
        return ["http:", "https:"].includes(url.protocol) ? url : null;
    } catch {
        return null;
    }
}

function extractFirstValidUrl(value) {
    const text = String(value || "").trim();
    if (!text) return "";

    const urlPattern = /(?:https?:\/\/|www\.|(?:[a-z0-9-]+\.)+(?:com|in|co|net|org|shop|store|app|io|me|ly|to|cc))(?:[^\s<>"'`]*)/gi;
    const matches = text.match(urlPattern) || [];

    for (const match of matches) {
        const normalizedUrl = normalizeDetectedUrl(match);
        if (parseHttpUrl(normalizedUrl)) return normalizedUrl;
    }

    return "";
}

function normalizeDetectedUrl(value) {
    let url = String(value || "").trim();
    url = url.replace(/^[([{<]+/, "").replace(/[)\]},.!?;:]+$/g, "");

    while ((url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
        url = url.slice(0, -1);
    }

    if (/^www\./i.test(url)) return `https://${url}`;
    if (!/^https?:\/\//i.test(url)) return `https://${url}`;
    return url;
}

function hasNumber(value) {
    return /\d/.test(String(value || "").replace(/[^0-9]/g, ""));
}

function validImageUrl(value) {
    try {
        const url = new URL(value || "");
        const host = url.hostname.toLowerCase();
        const path = url.pathname.toLowerCase();
        const isImagePath = /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(path);
        const isKnownImageHost = /googleusercontent|gstatic|cloudinary|imgur|shopifycdn|cdn|images|media/.test(host);
        const isLikelyProductPage = /amazon\.|flipkart\.|myntra\.|ajio\./.test(host) && !isImagePath;
        return ["http:", "https:"].includes(url.protocol) && !isLikelyProductPage && (isImagePath || isKnownImageHost);
    } catch {
        return false;
    }
}

function formatCashback(value) {
    const cleanValue = String(value || "").trim();
    if (!cleanValue) return "Cashback";
    return /[₹$%]/.test(cleanValue) ? `${cleanValue} Cashback` : `₹${cleanValue} Cashback`;
}

function formatPrice(value) {
    const cleanValue = String(value || "").trim();
    if (!cleanValue) return "";
    return /[₹$]/.test(cleanValue) ? cleanValue : `₹${cleanValue}`;
}

function renderGridMessage(message) {
    return `
        <div class="bento-card p-8 text-center sm:col-span-2 lg:col-span-3">
            <p class="text-sm font-bold text-slate-500">${escapeHTML(message)}</p>
        </div>`;
}

function showInlineMessage(message) {
    if (els.msg) els.msg.innerText = message;
}

function showToast(message, type = "info") {
    const root = document.getElementById("toastRoot") || createToastRoot();
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    root.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("toast-visible"));
    setTimeout(() => {
        toast.classList.remove("toast-visible");
        setTimeout(() => toast.remove(), 220);
    }, 3200);
}

function createToastRoot() {
    const root = document.createElement("div");
    root.id = "toastRoot";
    root.className = "toast-root";
    root.setAttribute("aria-live", "polite");
    root.setAttribute("aria-atomic", "true");
    document.body.appendChild(root);
    return root;
}

function trackEvent(eventName, payload = {}) {
    window.cashVantageAnalyticsQueue = window.cashVantageAnalyticsQueue || [];
    window.cashVantageAnalyticsQueue.push({
        eventName,
        payload,
        timestamp: new Date().toISOString()
    });
}

function parseCSV(csvText) {
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < csvText.length; i += 1) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (char === '"' && inQuotes && nextChar === '"') {
            field += '"';
            i += 1;
        } else if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
            row.push(field);
            field = "";
        } else if ((char === "\n" || char === "\r") && !inQuotes) {
            if (char === "\r" && nextChar === "\n") i += 1;
            row.push(field);
            if (row.some(value => value.trim() !== "")) rows.push(row);
            row = [];
            field = "";
        } else {
            field += char;
        }
    }

    row.push(field);
    if (row.some(value => value.trim() !== "")) rows.push(row);

    return rows;
}

function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function escapeHTML(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
function checkOfflineStatus() {
    if (!els.dealsView) return;
    if (!navigator.onLine) {
        els.dealsView.innerHTML = renderGridMessage("🚫 No internet — reconnect to unlock latest cashback deals 💸");
    }
}

window.addEventListener("offline", () => {
    if (els.dealsView) {
        els.dealsView.innerHTML = renderGridMessage("🚫 No internet — reconnect to unlock latest cashback deals 💸");
    }
});

window.addEventListener("online", () => {
    loadDeals();
});

function getPreferredTheme() {
    let savedTheme = null;
    try {
        savedTheme = localStorage.getItem("cashvantage-theme");
    } catch {
        savedTheme = null;
    }
    if (savedTheme === "dark" || savedTheme === "light") return savedTheme;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme, persist = false) {
    const normalizedTheme = theme === "dark" ? "dark" : "light";
    state.theme = normalizedTheme;
    els.html.dataset.theme = normalizedTheme;
    document.body.dataset.theme = normalizedTheme;

    if (els.themeColorMeta) {
        els.themeColorMeta.setAttribute("content", normalizedTheme === "dark" ? "#020617" : "#2563EB");
    }

    if (els.themeToggle) {
        const isDark = normalizedTheme === "dark";
        els.themeToggle.setAttribute("aria-pressed", String(isDark));
        els.themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
        els.themeToggle.querySelector(".theme-toggle__icon").textContent = isDark ? "☀" : "☾";
        els.themeToggle.querySelector(".theme-toggle__text").textContent = isDark ? "Light" : "Dark";
    }

    if (persist) {
        try {
            localStorage.setItem("cashvantage-theme", normalizedTheme);
        } catch {}
    }
}

function initTheme() {
    applyTheme(getPreferredTheme(), false);

    if (els.themeToggle) {
        els.themeToggle.addEventListener("click", () => {
            applyTheme(state.theme === "dark" ? "light" : "dark", true);
        });
    }

    if (window.matchMedia) {
        const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        const handleSystemThemeChange = event => {
            let hasSavedTheme = false;
            try {
                hasSavedTheme = Boolean(localStorage.getItem("cashvantage-theme"));
            } catch {
                hasSavedTheme = false;
            }

            if (!hasSavedTheme) {
                applyTheme(event.matches ? "dark" : "light", false);
            }
        };

        if (mediaQuery.addEventListener) {
            mediaQuery.addEventListener("change", handleSystemThemeChange);
        } else if (mediaQuery.addListener) {
            mediaQuery.addListener(handleSystemThemeChange);
        }
    }
}

initTheme();
setReferralLink();
checkOfflineStatus();

window.generateAffiliateLink = generateAffiliateLink;
window.copyLink = copyLink;
window.openDeal = openDeal;
window.goBack = goBack;
window.copyReferral = copyReferral;
window.switchTab = switchTab;
