const STATE_TTL_MS = 2 * 24 * 60 * 60 * 1000;

interface RecipeState {
  checked: number[];
  servings?: number;
  activeStep?: number;
  savedAt: number;
}

function getStorageKey(): string {
  return `recipe-state:${window.location.pathname}`;
}

function isRecipePage(): boolean {
  return Boolean(document.getElementById('servings-input'));
}

function loadRecipeState(): RecipeState | null {
  try {
    const raw = localStorage.getItem(getStorageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RecipeState;
    if (!parsed || typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > STATE_TTL_MS) {
      localStorage.removeItem(getStorageKey());
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveRecipeState(
  items: NodeListOf<HTMLLIElement>,
  servings: number,
  baseServings: number,
  activeStep: number
) {
  try {
    const checked: number[] = [];
    items.forEach((li, index) => {
      if (li.classList.contains('is-done')) checked.push(index);
    });
    if (checked.length === 0 && servings === baseServings && activeStep === 0) {
      localStorage.removeItem(getStorageKey());
      return;
    }
    const state: RecipeState = { checked, servings, activeStep, savedAt: Date.now() };
    localStorage.setItem(getStorageKey(), JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

function initServingsScaler() {
  const input = document.getElementById('servings-input') as HTMLInputElement | null;
  const btnDec = document.getElementById('btn-dec');
  const btnInc = document.getElementById('btn-inc');
  const qtyElements = document.querySelectorAll<HTMLElement>('[data-qty]');
  const items = document.querySelectorAll<HTMLLIElement>('main ul li');
  const stepItems = document.querySelectorAll<HTMLLIElement>('main ol li');
  const choiceGroups = document.querySelectorAll<HTMLElement>('main recipe-choice');
  const savedState = loadRecipeState();
  const checkedSet = new Set(savedState?.checked ?? []);
  let activeStep = savedState?.activeStep ?? 0;

  if (!input || input.dataset.scalerInit) return;
  input.dataset.scalerInit = 'true';
  const baseServings = parseFloat(input.dataset.baseServings || '1') || 1;

  let resetBtn = document.getElementById('reset-recipe') as HTMLButtonElement | null;
  let copyListBtn = document.getElementById('copy-ingredients') as HTMLButtonElement | null;
  let progressEl = document.getElementById('ingredients-progress') as HTMLSpanElement | null;
  let resetSlot: HTMLSpanElement | null = null;
  let copySlot: HTMLSpanElement | null = null;
  const ingredientsHeading = document.querySelector<HTMLHeadingElement>('main h2');
  if (!resetBtn && ingredientsHeading) {
    ingredientsHeading.classList.add('has-section-action');
    const actions = document.createElement('span');
    actions.className = 'section-actions';

    progressEl = document.createElement('span');
    progressEl.id = 'ingredients-progress';
    progressEl.className = 'ingredients-progress';
    progressEl.setAttribute('aria-live', 'polite');

    resetSlot = document.createElement('span');
    resetSlot.className = 'action-slot';
    resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.id = 'reset-recipe';
    resetBtn.className = 'action-btn reset-btn';
    resetBtn.textContent = 'Reset';
    resetBtn.setAttribute('aria-hidden', 'true');
    resetBtn.tabIndex = -1;
    resetSlot.appendChild(resetBtn);

    copySlot = document.createElement('span');
    copySlot.className = 'action-slot is-visible';
    copyListBtn = document.createElement('button');
    copyListBtn.type = 'button';
    copyListBtn.id = 'copy-ingredients';
    copyListBtn.className = 'action-btn copy-list-btn';
    copyListBtn.textContent = 'Copy list';
    copySlot.appendChild(copyListBtn);

    actions.append(progressEl, resetSlot, copySlot);
    ingredientsHeading.appendChild(actions);

    if (!document.querySelector('.ingredients-note')) {
      let anchor: Element = ingredientsHeading;
      while (anchor.nextElementSibling && anchor.nextElementSibling.tagName !== 'H2') {
        anchor = anchor.nextElementSibling;
      }
      const note = document.createElement('p');
      note.className = 'ingredients-note';
      note.textContent = 'Stays checked for 2 days.';
      anchor.insertAdjacentElement('afterend', note);
    }
  }

  qtyElements.forEach((el) => {
    if (!el.dataset.baseQty) {
      el.dataset.baseQty = el.getAttribute('data-qty') || el.innerText.trim();
    }
  });

  let scaleFlashTimer: number | null = null;

  function updateQuantities(target: number, anchorEl?: HTMLElement, flash = false) {
    if (isNaN(target) || target <= 0) return;
    const factor = target / baseServings;
    const changed: HTMLElement[] = [];

    qtyElements.forEach((el) => {
      el.classList.toggle('is-anchor', el === anchorEl);
      if (el === anchorEl) return;
      const base = parseFloat(el.dataset.baseQty || '0');
      if (!isNaN(base)) {
        const nextText = (Math.round(base * factor * 100) / 100).toString();
        if (el.innerText !== nextText) {
          el.innerText = nextText;
          changed.push(el);
        }
      }
    });

    if (flash && changed.length > 0) {
      if (scaleFlashTimer !== null) window.clearTimeout(scaleFlashTimer);
      changed.forEach((el) => el.classList.add('is-scaled'));
      scaleFlashTimer = window.setTimeout(() => {
        qtyElements.forEach((el) => el.classList.remove('is-scaled'));
        scaleFlashTimer = null;
      }, 360);
    }
  }

  function syncResetButton() {
    const currentServings = parseFloat(input!.value) || baseServings;
    const checkedCount =
      Array.from(items).filter((li) => li.classList.contains('is-done')).length +
      Array.from(choiceGroups).filter((g) => g.classList.contains('is-done')).length;
    const totalCount = items.length + choiceGroups.length;

    if (progressEl) {
      if (checkedCount > 0 && totalCount > 0) {
        progressEl.textContent = `${checkedCount}/${totalCount}`;
        progressEl.classList.add('is-visible');
      } else {
        progressEl.classList.remove('is-visible');
      }
    }

    if (copyListBtn) {
      const hasIngredients = totalCount > 0;
      const isPartial = checkedCount > 0 && checkedCount < totalCount;
      copySlot?.classList.toggle('is-visible', hasIngredients);
      copyListBtn.setAttribute('aria-hidden', String(!hasIngredients));
      copyListBtn.tabIndex = hasIngredients ? 0 : -1;
      const idleLabel = isPartial ? 'Copy missing' : 'Copy list';
      copyListBtn.dataset.idleLabel = idleLabel;
      if (copyListBtn.dataset.flashing !== 'true') {
        copyListBtn.textContent = idleLabel;
      }
    }

    if (resetBtn) {
      const isDirty = checkedCount > 0 || currentServings !== baseServings || activeStep !== 0;
      resetSlot?.classList.toggle('is-visible', isDirty);
      resetBtn.setAttribute('aria-hidden', String(!isDirty));
      resetBtn.tabIndex = isDirty ? 0 : -1;
    }
  }

  function persist() {
    const currentServings = parseFloat(input!.value) || baseServings;
    saveRecipeState(items, currentServings, baseServings, activeStep);
    syncResetButton();
  }

  // Restore saved servings if within TTL
  if (savedState?.servings && savedState.servings > 0 && savedState.servings !== baseServings) {
    input.value = savedState.servings.toString();
    updateQuantities(savedState.servings);
  }

  // Anchor scaling: click any [data-qty] number to scale the whole recipe to match it
  qtyElements.forEach((el) => {
    el.title = 'Tap to scale recipe by this ingredient';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (el.dataset.editing === 'true') return;
      el.dataset.editing = 'true';

      const prevText = el.innerText.trim();
      const base = parseFloat(el.dataset.baseQty || prevText);
      const edit = document.createElement('input');
      edit.type = 'text';
      edit.inputMode = 'decimal';
      edit.className = 'qty-edit-input';
      edit.value = prevText;
      edit.setAttribute('aria-label', 'Scale by ingredient quantity');

      el.replaceWith(edit);
      edit.focus();
      edit.select();

      const applyFromInput = () => {
        const val = parseFloat(edit.value.replace(',', '.'));
        if (!isNaN(val) && val > 0 && base > 0) {
          const factor = val / base;
          const scaledServings = Math.round(baseServings * factor * 10) / 10;
          input!.value = scaledServings.toString();
          el.innerText = (Math.round(val * 100) / 100).toString();
          updateQuantities(scaledServings, el);
        }
      };

      const finish = (commitChanges: boolean) => {
        if (commitChanges) {
          applyFromInput();
          persist();
        } else {
          el.innerText = prevText;
        }
        delete el.dataset.editing;
        if (edit.parentNode) edit.replaceWith(el);
      };

      edit.addEventListener('input', applyFromInput);
      edit.addEventListener('blur', () => finish(true));
      edit.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') {
          ke.preventDefault();
          edit.blur();
        }
        if (ke.key === 'Escape') {
          ke.preventDefault();
          finish(false);
        }
      });
    });
  });

  // Step progress marking: tap step numeral (1., 2., ...) to mark current place
  function renderStepProgress() {
    stepItems.forEach((li, idx) => {
      const stepNum = idx + 1;
      li.classList.toggle('is-step-done', activeStep > 0 && stepNum < activeStep);
      li.classList.toggle('is-step-current', activeStep > 0 && stepNum === activeStep);
    });
  }

  stepItems.forEach((li, idx) => {
    if (li.querySelector('.step-marker')) return;
    const stepNum = idx + 1;
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'step-marker';
    marker.setAttribute('aria-label', `Mark step ${stepNum} as current`);
    marker.addEventListener('click', (e) => {
      e.stopPropagation();
      activeStep = activeStep === stepNum ? 0 : stepNum;
      renderStepProgress();
      persist();
    });
    li.appendChild(marker);
  });
  renderStepProgress();

  // Wrap list item children in .item-content so strike-through hugs ONLY the actual text length
  items.forEach((li, index) => {
    if (li.dataset.checkInit) return;
    li.dataset.checkInit = 'true';

    if (!li.querySelector('.item-content')) {
      const wrapper = document.createElement('span');
      wrapper.className = 'item-content';
      while (li.firstChild) {
        wrapper.appendChild(li.firstChild);
      }
      li.appendChild(wrapper);
    }

    const initiallyDone = checkedSet.has(index);
    li.classList.toggle('is-done', initiallyDone);
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'checkbox');
    li.setAttribute('aria-checked', initiallyDone ? 'true' : 'false');

    const toggle = () => {
      const isDone = li.classList.toggle('is-done');
      li.setAttribute('aria-checked', isDone ? 'true' : 'false');
      persist();
    };

    li.addEventListener('mousedown', (e) => {
      if ((e.target as HTMLElement).closest('[data-qty], .qty-edit-input')) return;
      e.preventDefault();
    });
    li.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-qty], .qty-edit-input')) return;
      toggle();
    });
    li.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        toggle();
      }
    });
  });

  btnDec?.addEventListener('click', () => {
    const current = Math.max(1, (parseInt(input.value, 10) || baseServings) - 1);
    input.value = current.toString();
    updateQuantities(current, undefined, true);
    persist();
  });

  btnInc?.addEventListener('click', () => {
    const current = Math.min(99, (parseInt(input.value, 10) || baseServings) + 1);
    input.value = current.toString();
    updateQuantities(current, undefined, true);
    persist();
  });

  input.addEventListener('input', () => {
    const val = parseFloat(input.value);
    if (!isNaN(val) && val >= 1 && val <= 99) {
      updateQuantities(val, undefined, true);
      persist();
    }
  });

  input.addEventListener('change', () => {
    let val = parseFloat(input.value);
    if (isNaN(val) || val < 1) val = 1;
    if (val > 99) val = 99;
    input.value = val.toString();
    updateQuantities(val, undefined, true);
    persist();
  });

  choiceGroups.forEach((group) => {
    group.addEventListener('click', () => {
      window.requestAnimationFrame(syncResetButton);
    });
  });

  copyListBtn?.addEventListener('click', async () => {
    const checkedCount =
      Array.from(items).filter((li) => li.classList.contains('is-done')).length +
      Array.from(choiceGroups).filter((g) => g.classList.contains('is-done')).length;
    const totalCount = items.length + choiceGroups.length;
    const onlyUnchecked = checkedCount > 0 && checkedCount < totalCount;
    const text = serializeIngredients(onlyUnchecked);
    if (!text) return;
    if (await copyText(text)) {
      flashButtonLabel(copyListBtn!, 'Copied', copyListBtn!.dataset.idleLabel || 'Copy list');
    }
  });

  resetBtn?.addEventListener('click', () => {
    items.forEach((li) => {
      li.classList.remove('is-done');
      li.setAttribute('aria-checked', 'false');
    });
    choiceGroups.forEach((group) => {
      if (group.classList.contains('is-done')) {
        group.querySelector<HTMLButtonElement>('.rc-check')?.click();
      }
    });
    activeStep = 0;
    renderStepProgress();
    input.value = baseServings.toString();
    updateQuantities(baseServings);
    persist();
  });

  syncResetButton();
}

let recipeKeyController: AbortController | null = null;

function initRecipeEscape() {
  recipeKeyController?.abort();
  if (!isRecipePage()) return;
  recipeKeyController = new AbortController();

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const servingsInput = document.getElementById('servings-input');
      if (document.activeElement === servingsInput) {
        (servingsInput as HTMLElement).blur();
        return;
      }
      const backLink = document.querySelector<HTMLAnchorElement>('.back-link');
      if (backLink) {
        e.preventDefault();
        backLink.click();
      }
    },
    { signal: recipeKeyController.signal }
  );
}

let wakeLock: WakeLockSentinel | null = null;
let wakeLockActive = false;
let onVisibilityChange: (() => void) | null = null;

async function acquireWakeLock() {
  if (!wakeLockActive || !isRecipePage() || wakeLock) return;
  try {
    const sentinel = await navigator.wakeLock?.request('screen');
    if (!sentinel) return;
    if (!wakeLockActive || !isRecipePage()) {
      sentinel.release().catch(() => {});
      return;
    }
    wakeLock = sentinel;
    wakeLock.addEventListener('release', () => {
      if (wakeLock === sentinel) {
        wakeLock = null;
      }
    });
  } catch {
    // Fail silently on unsupported browsers or permission denials
  }
}

function releaseWakeLock() {
  wakeLockActive = false;
  if (onVisibilityChange) {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    onVisibilityChange = null;
  }
  if (wakeLock) {
    const sentinel = wakeLock;
    wakeLock = null;
    sentinel.release().catch(() => {});
  }
}

function initWakeLock() {
  if (!isRecipePage()) return;
  wakeLockActive = true;
  if (!onVisibilityChange) {
    onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isRecipePage()) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  void acquireWakeLock();
}

function initFullscreen() {
  const fsToggle = document.getElementById('fs-toggle') as HTMLButtonElement | null;
  if (!fsToggle) return;
  if (!document.documentElement.requestFullscreen) {
    fsToggle.hidden = true;
    return;
  }
  const syncFs = () => {
    const isFs = Boolean(document.fullscreenElement);
    fsToggle.setAttribute('aria-pressed', String(isFs));
    fsToggle.textContent = isFs ? 'Exit fullscreen' : 'Fullscreen';
  };
  syncFs();
  if (!fsToggle.dataset.bound) {
    fsToggle.dataset.bound = 'true';
    fsToggle.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Ignore if blocked
      }
    });
    document.addEventListener('fullscreenchange', syncFs);
  }
}

function extractCleanText(el: Element): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.step-marker, .section-actions, .reset-btn').forEach((m) => m.remove());
  clone.querySelectorAll<HTMLElement>('[data-qty]').forEach((qty) => {
    qty.after(document.createTextNode(' '));
  });
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

function extractBlockquoteLines(bq: Element): string[] {
  const parts = Array.from(bq.querySelectorAll('p'))
    .map((p) => extractCleanText(p))
    .filter(Boolean);
  return parts.length ? parts : [extractCleanText(bq)].filter(Boolean);
}

function serializeIngredients(onlyUnchecked: boolean): string {
  const main = document.getElementById('main-content');
  const ingredientsHeading = main?.querySelector('h2');
  if (!main || !ingredientsHeading) return '';

  const title = document.querySelector('header h1')?.textContent?.trim() || '';
  const servings = (document.getElementById('servings-input') as HTMLInputElement | null)?.value?.trim();
  const itemLines: string[] = [];
  let pendingSubheading: string | null = null;

  let cursor = ingredientsHeading.nextElementSibling;
  while (cursor && cursor.tagName !== 'H2') {
    const tag = cursor.tagName;
    if (tag === 'H3') {
      pendingSubheading = extractCleanText(cursor);
    } else if (tag === 'UL') {
      cursor.querySelectorAll(':scope > li').forEach((li) => {
        if (onlyUnchecked && li.classList.contains('is-done')) return;
        const text = extractCleanText(li);
        if (!text) return;
        if (pendingSubheading) {
          itemLines.push('', `${pendingSubheading}:`);
          pendingSubheading = null;
        }
        itemLines.push(`- ${text}`);
      });
    } else if (tag === 'RECIPE-CHOICE') {
      if (!(onlyUnchecked && cursor.classList.contains('is-done'))) {
        const label = cursor.getAttribute('label')?.trim() || '';
        const selected = Array.from(cursor.querySelectorAll('recipe-option.is-selected'))
          .map((opt) => extractCleanText(opt))
          .filter(Boolean);
        const opts =
          selected.length > 0
            ? selected
            : Array.from(cursor.querySelectorAll('recipe-option'))
                .map((opt) => extractCleanText(opt))
                .filter(Boolean);
        if (opts.length > 0) {
          if (pendingSubheading) {
            itemLines.push('', `${pendingSubheading}:`);
            pendingSubheading = null;
          }
          const sep = selected.length > 0 ? ', ' : ' / ';
          itemLines.push(label ? `- ${label}: ${opts.join(sep)}` : `- ${opts.join(sep)}`);
        }
      }
    }
    cursor = cursor.nextElementSibling;
  }

  if (itemLines.length === 0) return '';

  const headerParts: string[] = [];
  if (title) headerParts.push(title);
  if (servings) {
    const unit = servings === '1' ? 'serving' : 'servings';
    headerParts.push(`(${servings} ${unit})`);
  }

  const lines = headerParts.length ? [headerParts.join(' '), ...itemLines] : itemLines;
  return lines.join('\n').trim();
}

function serializeRecipe(): string {
  const title = document.querySelector('header h1')?.textContent?.trim() || '';
  const time = document.querySelector('.time-pill')?.textContent?.trim() || '';
  const servings = (document.getElementById('servings-input') as HTMLInputElement | null)?.value?.trim();
  const main = document.getElementById('main-content');
  if (!main) return '';

  const lines: string[] = [];
  if (title) lines.push(`# ${title}`);
  const meta: string[] = [];
  if (time) meta.push(`Time: ${time}`);
  if (servings) meta.push(`Servings: ${servings}`);
  if (meta.length) lines.push(meta.join(' | '));

  let stepCounter = 0;
  Array.from(main.children).forEach((child) => {
    const tag = child.tagName;
    if (tag === 'H2') {
      lines.push('', `## ${extractCleanText(child)}`);
    } else if (tag === 'H3') {
      lines.push('', `### ${extractCleanText(child)}`);
    } else if (tag === 'UL') {
      lines.push('');
      child.querySelectorAll(':scope > li').forEach((li) => {
        const text = extractCleanText(li);
        if (text) lines.push(`- ${text}`);
      });
    } else if (tag === 'RECIPE-CHOICE') {
      const label = child.getAttribute('label')?.trim() || '';
      const selected = Array.from(child.querySelectorAll('recipe-option.is-selected'))
        .map((opt) => extractCleanText(opt))
        .filter(Boolean);
      const opts =
        selected.length > 0
          ? selected
          : Array.from(child.querySelectorAll('recipe-option'))
              .map((opt) => extractCleanText(opt))
              .filter(Boolean);
      if (opts.length > 0) {
        const sep = selected.length > 0 ? ', ' : ' / ';
        lines.push(label ? `- ${label}: ${opts.join(sep)}` : `- ${opts.join(sep)}`);
      }
    } else if (tag === 'OL') {
      lines.push('');
      child.querySelectorAll(':scope > li').forEach((li) => {
        stepCounter += 1;
        const clone = li.cloneNode(true) as HTMLElement;
        const nestedQuotes = Array.from(clone.querySelectorAll('blockquote'));
        nestedQuotes.forEach((bq) => bq.remove());
        const text = extractCleanText(clone);
        if (text) lines.push(`${stepCounter}. ${text}`);
        nestedQuotes.forEach((bq) => {
          extractBlockquoteLines(bq).forEach((q) => lines.push(`   > ${q}`));
        });
      });
    } else if (tag === 'BLOCKQUOTE') {
      const quoteLines = extractBlockquoteLines(child);
      if (quoteLines.length) {
        lines.push('');
        quoteLines.forEach((q) => lines.push(`> ${q}`));
      }
    } else if (tag === 'P' && !child.classList.contains('ingredients-note')) {
      const text = extractCleanText(child);
      if (text) lines.push('', text);
    }
  });

  return lines.join('\n').trim();
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy copy
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const buttonTimers = new WeakMap<HTMLButtonElement, number>();

function flashButtonLabel(btn: HTMLButtonElement, activeLabel: string, idleLabel: string) {
  btn.dataset.flashing = 'true';
  btn.textContent = activeLabel;
  btn.setAttribute('aria-pressed', 'true');
  window.clearTimeout(buttonTimers.get(btn));
  const id = window.setTimeout(() => {
    delete btn.dataset.flashing;
    btn.textContent = btn.dataset.idleLabel || idleLabel;
    btn.setAttribute('aria-pressed', 'false');
  }, 1800);
  buttonTimers.set(btn, id);
}

function initCopyRecipe() {
  const copyBtn = document.getElementById('copy-recipe') as HTMLButtonElement | null;
  if (!copyBtn || copyBtn.dataset.bound) return;
  copyBtn.dataset.bound = 'true';

  copyBtn.addEventListener('click', async () => {
    const text = serializeRecipe();
    if (!text) return;
    if (await copyText(text)) {
      flashButtonLabel(copyBtn, 'Copied', 'Copy recipe');
    }
  });
}

function initCopyLink() {
  const linkBtn = document.getElementById('copy-link') as HTMLButtonElement | null;
  if (!linkBtn || linkBtn.dataset.bound) return;
  linkBtn.dataset.bound = 'true';

  linkBtn.addEventListener('click', async () => {
    if (await copyText(window.location.href)) {
      flashButtonLabel(linkBtn, 'Copied', 'Copy link');
    }
  });
}

function onPageLoad() {
  if (isRecipePage()) {
    try {
      sessionStorage.setItem('last-recipe-url', window.location.pathname);
    } catch {
      // Ignore storage errors
    }
  }
  initServingsScaler();
  initWakeLock();
  initRecipeEscape();
  initFullscreen();
  initCopyRecipe();
  initCopyLink();
}

document.addEventListener('astro:page-load', onPageLoad);
document.addEventListener('astro:before-swap', () => {
  releaseWakeLock();
  recipeKeyController?.abort();
  recipeKeyController = null;
});
if (document.readyState !== 'loading') onPageLoad();
else document.addEventListener('DOMContentLoaded', onPageLoad);
