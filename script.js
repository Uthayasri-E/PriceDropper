(function () {
  const STORAGE_KEYS = {
    DEALS: "pricedropper_deals_v1",
    CURRENCY: "pricedropper_currency_v1"
  };

  let memoryStorage = {};

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return Object.prototype.hasOwnProperty.call(memoryStorage, key)
        ? memoryStorage[key]
        : null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memoryStorage[key] = value;
    }
  }

  function loadDeals() {
    try {
      const raw = readStorage(STORAGE_KEYS.DEALS);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  const state = {
    currency: readStorage(STORAGE_KEYS.CURRENCY) || "₹",
    deals: loadDeals(),
    lastCalculation: null
  };

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function saveDeals(deals) {
    state.deals = deals;
    writeStorage(STORAGE_KEYS.DEALS, JSON.stringify(deals));
    updateNavBadge();
  }

  function formatMoney(amount) {
    const num = Number.isFinite(amount) ? amount : 0;
    return `${state.currency}${num.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }

  function updateCurrencySymbols() {
    document.querySelectorAll(".currency-symbol").forEach((el) => {
      el.textContent = state.currency;
    });
    const select = document.getElementById("currencySelect");
    if (select) select.value = state.currency;
  }

  function updateNavBadge() {
    setText("navDealsCount", String(state.deals.length));
  }

  function initHeader() {
    updateCurrencySymbols();
    updateNavBadge();

    const currencySelect = document.getElementById("currencySelect");
    if (currencySelect) {
      currencySelect.addEventListener("change", (e) => {
        state.currency = e.target.value;
        writeStorage(STORAGE_KEYS.CURRENCY, state.currency);
        updateCurrencySymbols();

        if (document.body.dataset.page === "calculator") {
          runCalculation(false);
        } else if (document.body.dataset.page === "deals") {
          renderDealsPage();
          runComparator();
        }
      });
    }
  }

  function parseNum(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  /* ================= PAGE 1: CALCULATOR ================= */
  function initCalculatorPage() {
    const form = document.getElementById("discountForm");
    const priceInput = document.getElementById("originalPrice");
    const discountInput = document.getElementById("discountPercent");
    const couponInput = document.getElementById("extraCoupon");
    const taxInput = document.getElementById("taxPercent");
    const itemNameInput = document.getElementById("itemName");
    const clearBtn = document.getElementById("clearBtn");
    const toggleAdvancedBtn = document.getElementById("toggleAdvancedBtn");
    const advancedFields = document.getElementById("advancedFields");
    const saveDealBtn = document.getElementById("saveDealBtn");
    const chips = document.querySelectorAll(".chip");

    [priceInput, discountInput, couponInput, taxInput].forEach((input) => {
      if (!input) return;
      input.addEventListener("input", () => {
        syncChipHighlight();
        runCalculation(false);
      });
    });

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        runCalculation(true);
      });
    }

    chips.forEach((chip) => {
      chip.addEventListener("click", () => {
        if (discountInput) {
          discountInput.value = chip.dataset.discount;
          syncChipHighlight();
          runCalculation(true);
        }
      });
    });

    function syncChipHighlight() {
      const val = discountInput && discountInput.value !== "" ? parseNum(discountInput.value) : NaN;
      chips.forEach((chip) => {
        chip.classList.toggle("active", parseNum(chip.dataset.discount) === val);
      });
    }

    if (toggleAdvancedBtn && advancedFields) {
      toggleAdvancedBtn.addEventListener("click", () => {
        const isHidden = advancedFields.classList.toggle("hidden");
        toggleAdvancedBtn.setAttribute("aria-expanded", String(!isHidden));
        toggleAdvancedBtn.textContent = isHidden
          ? "+ Add Extra Coupon or Sales Tax / GST"
          : "− Hide Extra Coupon & Tax";
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        if (form) form.reset();
        syncChipHighlight();
        clearErrors();
        state.lastCalculation = null;
        resetResultsDisplay();
        setText("saveFeedback", "");
      });
    }

    if (saveDealBtn) {
      saveDealBtn.addEventListener("click", () => {
        const valid = runCalculation(true);
        if (!valid || !state.lastCalculation || state.lastCalculation.originalPrice <= 0) {
          return;
        }

        const rawName = itemNameInput ? itemNameInput.value.trim() : "";
        const name = rawName || `Item #${state.deals.length + 1}`;
        const newDeal = {
          id: Date.now(),
          name,
          ...state.lastCalculation,
          savedAt: new Date().toLocaleDateString()
        };

        saveDeals([newDeal, ...state.deals]);
        setText("saveFeedback", `Saved "${name}" to Saved Deals!`);
        setTimeout(() => {
          setText("saveFeedback", "");
        }, 3000);
      });
    }

    resetResultsDisplay();
  }

  function clearErrors() {
    ["priceError", "discountError", "couponError", "taxError"].forEach((id) => {
      setText(id, "");
    });
  }

  function runCalculation(showValidationErrors) {
    clearErrors();

    const priceEl = document.getElementById("originalPrice");
    const discountEl = document.getElementById("discountPercent");
    const couponEl = document.getElementById("extraCoupon");
    const taxEl = document.getElementById("taxPercent");

    const priceRaw = priceEl ? priceEl.value.trim() : "";
    const discountRaw = discountEl ? discountEl.value.trim() : "";
    const couponRaw = couponEl ? couponEl.value.trim() : "";
    const taxRaw = taxEl ? taxEl.value.trim() : "";

    const originalPrice = priceRaw === "" ? 0 : parseNum(priceRaw);
    const discountPercent = discountRaw === "" ? 0 : parseNum(discountRaw);
    const extraCoupon = couponRaw === "" ? 0 : parseNum(couponRaw);
    const taxPercent = taxRaw === "" ? 0 : parseNum(taxRaw);

    let isValid = true;

    if (showValidationErrors && (priceRaw === "" || originalPrice <= 0)) {
      setText("priceError", "Enter an original price greater than 0.");
      isValid = false;
    } else if (originalPrice < 0) {
      setText("priceError", "Price cannot be negative.");
      isValid = false;
    }

    if (discountPercent < 0 || discountPercent > 100) {
      setText("discountError", "Discount must be between 0% and 100%.");
      isValid = false;
    }

    if (extraCoupon < 0 || extraCoupon > 100) {
      setText("couponError", "Coupon must be between 0% and 100%.");
      isValid = false;
    }

    if (taxPercent < 0 || taxPercent > 100) {
      setText("taxError", "Tax must be between 0% and 100%.");
      isValid = false;
    }

    if (!isValid) return false;

    const primaryDiscountAmount = originalPrice * (discountPercent / 100);
    const afterPrimary = Math.max(0, originalPrice - primaryDiscountAmount);
    const couponDiscountAmount = afterPrimary * (extraCoupon / 100);
    const discountedSubtotal = Math.max(0, afterPrimary - couponDiscountAmount);
    const totalSavings = primaryDiscountAmount + couponDiscountAmount;
    const taxAmount = discountedSubtotal * (taxPercent / 100);
    const finalPrice = discountedSubtotal + taxAmount;

    const effectiveDiscountPercent =
      originalPrice > 0 ? Math.min(100, Math.max(0, (totalSavings / originalPrice) * 100)) : 0;

    state.lastCalculation = {
      originalPrice,
      discountPercent,
      extraCoupon,
      taxPercent,
      primaryDiscountAmount,
      couponDiscountAmount,
      totalSavings,
      taxAmount,
      finalPrice,
      effectiveDiscountPercent
    };

    setText("savingsOutput", formatMoney(totalSavings));
    setText("finalPriceOutput", formatMoney(finalPrice));
    setText("effectiveBadge", `${effectiveDiscountPercent.toFixed(1)}% Effective Off`);

    const payRatio = Math.max(0, 100 - effectiveDiscountPercent);
    const barEl = document.getElementById("savingsBar");
    if (barEl) barEl.style.width = `${effectiveDiscountPercent}%`;
    setText("payRatioLabel", `You Pay: ${payRatio.toFixed(0)}%`);
    setText("saveRatioLabel", `You Save: ${effectiveDiscountPercent.toFixed(0)}%`);

    setText("receiptOriginal", formatMoney(originalPrice));
    setText("receiptPrimaryDiscount", `-${formatMoney(primaryDiscountAmount)}`);

    const couponRow = document.getElementById("receiptCouponRow");
    if (couponRow) {
      if (extraCoupon > 0) {
        couponRow.classList.remove("hidden");
        setText("receiptCouponDiscount", `-${formatMoney(couponDiscountAmount)}`);
      } else {
        couponRow.classList.add("hidden");
      }
    }

    const taxRow = document.getElementById("receiptTaxRow");
    if (taxRow) {
      if (taxPercent > 0) {
        taxRow.classList.remove("hidden");
        setText("receiptTaxAmount", `+${formatMoney(taxAmount)}`);
      } else {
        taxRow.classList.add("hidden");
      }
    }

    setText("receiptFinalTotal", formatMoney(finalPrice));
    return true;
  }

  function resetResultsDisplay() {
    setText("savingsOutput", formatMoney(0));
    setText("finalPriceOutput", formatMoney(0));
    setText("effectiveBadge", "0% Effective Off");
    const barEl = document.getElementById("savingsBar");
    if (barEl) barEl.style.width = "0%";
    setText("payRatioLabel", "You Pay: 100%");
    setText("saveRatioLabel", "You Save: 0%");
    setText("receiptOriginal", formatMoney(0));
    setText("receiptPrimaryDiscount", `-${formatMoney(0)}`);
    const couponRow = document.getElementById("receiptCouponRow");
    const taxRow = document.getElementById("receiptTaxRow");
    if (couponRow) couponRow.classList.add("hidden");
    if (taxRow) taxRow.classList.add("hidden");
    setText("receiptFinalTotal", formatMoney(0));
  }

  /* ================= PAGE 2: SAVED DEALS & COMPARATOR ================= */
  function initDealsPage() {
    renderDealsPage();
    initComparator();

    const clearHistoryBtn = document.getElementById("clearHistoryBtn");
    if (clearHistoryBtn) {
      clearHistoryBtn.addEventListener("click", () => {
        if (state.deals.length === 0) return;
        saveDeals([]);
        renderDealsPage();
      });
    }
  }

  function renderDealsPage() {
    const listEl = document.getElementById("dealsList");
    const emptyEl = document.getElementById("emptyDealsState");

    const totalItems = state.deals.length;
    const totalSaved = state.deals.reduce((sum, d) => sum + parseNum(d.totalSavings), 0);
    const avgDiscount =
      totalItems > 0
        ? state.deals.reduce((sum, d) => sum + parseNum(d.effectiveDiscountPercent), 0) / totalItems
        : 0;

    setText("kpiTotalItems", String(totalItems));
    setText("kpiTotalSaved", formatMoney(totalSaved));
    setText("kpiAvgDiscount", `${avgDiscount.toFixed(1)}%`);

    if (!listEl || !emptyEl) return;

    if (totalItems === 0) {
      emptyEl.classList.remove("hidden");
      listEl.innerHTML = "";
      return;
    }

    emptyEl.classList.add("hidden");
    listEl.innerHTML = state.deals
      .map(
        (deal) => `
        <article class="deal-item">
          <div class="deal-info">
            <h3>${escapeHtml(deal.name || "Saved Item")}</h3>
            <p class="deal-meta">
              Original: ${formatMoney(parseNum(deal.originalPrice))} &bull;
              ${parseNum(deal.effectiveDiscountPercent).toFixed(1)}% off
              ${parseNum(deal.taxPercent) > 0 ? `&bull; +${parseNum(deal.taxPercent)}% tax` : ""}
              &bull; ${escapeHtml(deal.savedAt || "")}
            </p>
          </div>
          <div class="deal-numbers">
            <div class="deal-price-group">
              <span class="deal-final">${formatMoney(parseNum(deal.finalPrice))}</span>
              <span class="deal-saved">Saved ${formatMoney(parseNum(deal.totalSavings))}</span>
            </div>
            <button
              type="button"
              class="btn btn-danger-ghost btn-sm"
              data-delete-id="${escapeHtml(String(deal.id))}"
              aria-label="Delete ${escapeHtml(deal.name || "Saved Item")}"
            >
              Remove
            </button>
          </div>
        </article>
      `
      )
      .join("");

    listEl.querySelectorAll("[data-delete-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-delete-id");
        saveDeals(state.deals.filter((d) => String(d.id) !== id));
        renderDealsPage();
      });
    });
  }

  function initComparator() {
    ["compPriceA", "compDiscA", "compPriceB", "compDiscB"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", runComparator);
    });
    runComparator();
  }

  function runComparator() {
    const priceA = Math.max(0, parseNum(document.getElementById("compPriceA")?.value));
    const discA = Math.min(100, Math.max(0, parseNum(document.getElementById("compDiscA")?.value)));
    const priceB = Math.max(0, parseNum(document.getElementById("compPriceB")?.value));
    const discB = Math.min(100, Math.max(0, parseNum(document.getElementById("compDiscB")?.value)));

    const saveA = priceA * (discA / 100);
    const finalA = Math.max(0, priceA - saveA);
    const saveB = priceB * (discB / 100);
    const finalB = Math.max(0, priceB - saveB);

    setText("compFinalA", formatMoney(finalA));
    setText("compSaveA", formatMoney(saveA));
    setText("compFinalB", formatMoney(finalB));
    setText("compSaveB", formatMoney(saveB));

    const cardA = document.getElementById("dealACard");
    const cardB = document.getElementById("dealBCard");
    if (cardA) cardA.classList.remove("winner");
    if (cardB) cardB.classList.remove("winner");

    if (priceA <= 0 || priceB <= 0) {
      setText("winnerBadge", "Enter two offers to compare");
      return;
    }

    if (finalA < finalB) {
      if (cardA) cardA.classList.add("winner");
      setText("winnerBadge", `Offer A wins by ${formatMoney(finalB - finalA)}`);
    } else if (finalB < finalA) {
      if (cardB) cardB.classList.add("winner");
      setText("winnerBadge", `Offer B wins by ${formatMoney(finalA - finalB)}`);
    } else {
      setText("winnerBadge", "Both offers cost the exact same!");
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  document.addEventListener("DOMContentLoaded", () => {
    initHeader();
    const page = document.body.dataset.page;
    if (page === "calculator") {
      initCalculatorPage();
    } else if (page === "deals") {
      initDealsPage();
    }
  });
})();