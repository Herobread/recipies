let activeController: AbortController | null = null;

/** Initialize search filtering, prep-time sorting, and keyboard navigation on the recipe index. */
export function initRecipeControls() {
  const list = document.getElementById('recipe-index');
  const toolbar = document.getElementById('toolbar');
  const indicator = document.getElementById('selection-indicator');
  const searchInput = document.getElementById('recipe-search') as HTMLInputElement | null;
  const searchClear = document.getElementById('search-clear') as HTMLButtonElement | null;
  const recipeCount = document.getElementById('recipe-count');
  const emptyState = document.getElementById('search-empty');
  const btnName = document.getElementById('sort-name');
  const btnPrep = document.getElementById('sort-prep');
  const prepDir = btnPrep?.querySelector('.sort-dir');
  if (!list || !btnName || !btnPrep || list.dataset.bound === 'true') return;
  list.dataset.bound = 'true';

  activeController?.abort();
  activeController = new AbortController();
  const { signal } = activeController;

  const allItems = Array.from(list.querySelectorAll<HTMLAnchorElement>('.recipe-item'));
  let prepAsc = true;
  let selectedItem: HTMLAnchorElement | null = null;
  let lastInput: 'pointer' | 'keyboard' = 'keyboard';
  let lastPointerX = -1;
  let lastPointerY = -1;

  function updateIndicator() {
    if (!indicator) return;
    const target =
      selectedItem && !selectedItem.hidden
        ? selectedItem
        : document.activeElement === searchInput
          ? toolbar
          : null;

    if (!target) {
      indicator.style.opacity = '0';
      return;
    }

    const top = target === toolbar ? target.offsetTop : (list?.offsetTop ?? 0) + target.offsetTop;
    indicator.style.transform = `translateY(${top}px)`;
    indicator.style.height = `${target.offsetHeight}px`;
    indicator.style.opacity = '1';
  }

  function setSelected(item: HTMLAnchorElement | null, { scroll = true } = {}) {
    if (selectedItem === item) {
      updateIndicator();
      return;
    }
    if (selectedItem) {
      selectedItem.classList.remove('is-selected');
      selectedItem.removeAttribute('aria-selected');
    }
    selectedItem = item;
    if (!selectedItem) {
      searchInput?.removeAttribute('aria-activedescendant');
      updateIndicator();
      return;
    }
    selectedItem.classList.add('is-selected');
    selectedItem.setAttribute('aria-selected', 'true');
    if (selectedItem.id) {
      searchInput?.setAttribute('aria-activedescendant', selectedItem.id);
    }
    updateIndicator();
    if (scroll) {
      selectedItem.scrollIntoView({ block: 'nearest' });
    }
  }

  function sortItems(mode: 'name' | 'prep') {
    if (!list || !btnName || !btnPrep) return;

    allItems.sort((a, b) => {
      const indexA = Number(a.dataset.index ?? 0);
      const indexB = Number(b.dataset.index ?? 0);
      if (mode === 'name') return indexA - indexB;

      const prepA = Number(a.dataset.prepMinutes ?? Number.MAX_SAFE_INTEGER);
      const prepB = Number(b.dataset.prepMinutes ?? Number.MAX_SAFE_INTEGER);
      if (prepA !== prepB) return prepAsc ? prepA - prepB : prepB - prepA;
      return indexA - indexB;
    });

    for (const item of allItems) list.appendChild(item);
    if (emptyState) list.appendChild(emptyState);
    if (selectedItem && !selectedItem.hidden) {
      updateIndicator();
      selectedItem.scrollIntoView({ block: 'nearest' });
    }

    const isPrep = mode === 'prep';
    btnName.setAttribute('aria-pressed', String(!isPrep));
    btnPrep.setAttribute('aria-pressed', String(isPrep));
    if (prepDir) prepDir.textContent = prepAsc ? '↑' : '↓';
  }

  function filterItems() {
    if (!searchInput) return;
    const raw = searchInput.value;
    const terms = raw.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let visibleCount = 0;

    for (const item of allItems) {
      const haystack = item.dataset.search ?? '';
      const matches = terms.length === 0 || terms.every((term) => haystack.includes(term));
      item.hidden = !matches;
      if (matches) visibleCount++;
    }

    if (searchClear) searchClear.hidden = raw.length === 0;
    if (recipeCount) {
      const total = Number(recipeCount.dataset.total ?? allItems.length);
      const noun = total === 1 ? 'recipe' : 'recipes';
      recipeCount.textContent =
        terms.length === 0 ? `${total} ${noun}` : `${visibleCount} of ${total} ${noun}`;
    }

    if (selectedItem?.hidden) setSelected(null);
    if (emptyState) emptyState.hidden = visibleCount > 0;
  }

  function stepSelection(direction: 1 | -1) {
    lastInput = 'keyboard';
    const visible = allItems.filter((item) => !item.hidden);
    if (visible.length === 0) return;

    const currentIdx = selectedItem ? visible.indexOf(selectedItem) : -1;
    if (direction === -1 && currentIdx <= 0) {
      setSelected(null);
      searchInput?.focus();
      return;
    }

    const nextIdx =
      direction === 1
        ? currentIdx < visible.length - 1
          ? currentIdx + 1
          : 0
        : currentIdx - 1;

    if (document.activeElement === searchInput) searchInput?.blur();
    setSelected(visible[nextIdx], { scroll: true });
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.isComposing) return;

    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchInput?.focus();
      searchInput?.select();
      return;
    }

    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const active = document.activeElement;
    const isEditable =
      active instanceof HTMLInputElement ||
      active instanceof HTMLTextAreaElement ||
      (active instanceof HTMLElement && active.isContentEditable);

    if (e.key === '/' && !isEditable) {
      e.preventDefault();
      searchInput?.focus();
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      stepSelection(e.key === 'ArrowDown' ? 1 : -1);
      return;
    }

    const canActivateSelected =
      active === searchInput || active === document.body || active === document.documentElement;
    if (e.key === 'Enter' && selectedItem && !selectedItem.hidden && canActivateSelected) {
      e.preventDefault();
      selectedItem.click();
      return;
    }

    if (e.key === 'Escape') {
      if (selectedItem) {
        e.preventDefault();
        setSelected(null);
      } else if (searchInput && searchInput.value) {
        e.preventDefault();
        searchInput.value = '';
        filterItems();
        updateIndicator();
      } else if (document.activeElement === searchInput) {
        e.preventDefault();
        searchInput.blur();
      }
      return;
    }
  }

  list.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (e.clientX === lastPointerX && e.clientY === lastPointerY) return;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    const item = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('.recipe-item') ?? null;
    if (item && !item.hidden) {
      lastInput = 'pointer';
      setSelected(item, { scroll: false });
    }
  });

  list.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (lastInput === 'pointer') {
      setSelected(null);
    }
  });

  list.addEventListener('focusin', (e) => {
    const item = (e.target as HTMLElement | null)?.closest<HTMLAnchorElement>('.recipe-item') ?? null;
    if (item && !item.hidden) {
      lastInput = 'keyboard';
      setSelected(item, { scroll: false });
    }
  });

  searchInput?.addEventListener('focus', () => {
    setSelected(null);
    updateIndicator();
  });
  searchInput?.addEventListener('blur', updateIndicator);
  searchInput?.addEventListener('input', () => {
    filterItems();
    updateIndicator();
  });
  searchClear?.addEventListener('click', () => {
    if (!searchInput) return;
    searchInput.value = '';
    filterItems();
    searchInput.focus();
    updateIndicator();
  });
  document.addEventListener('keydown', handleKeydown, { signal });
  window.addEventListener('resize', updateIndicator, { signal });
  document.addEventListener(
    'astro:before-swap',
    () => {
      activeController?.abort();
      activeController = null;
    },
    { once: true, signal }
  );

  btnName.addEventListener('click', () => {
    prepAsc = true;
    sortItems('name');
  });

  btnPrep.addEventListener('click', () => {
    prepAsc = btnPrep.getAttribute('aria-pressed') === 'true' ? !prepAsc : true;
    sortItems('prep');
  });

  try {
    const lastUrl = sessionStorage.getItem('last-recipe-url');
    if (lastUrl) {
      sessionStorage.removeItem('last-recipe-url');
      const normalizedLast = lastUrl.replace(/\/$/, '');
      const match = allItems.find(
        (item) => new URL(item.href).pathname.replace(/\/$/, '') === normalizedLast
      );
      if (match && !match.hidden) {
        setSelected(match);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

document.addEventListener('astro:page-load', initRecipeControls);
if (document.readyState !== 'loading') initRecipeControls();
else document.addEventListener('DOMContentLoaded', initRecipeControls);
