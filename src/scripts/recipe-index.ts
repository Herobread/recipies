let activeController: AbortController | null = null;

/** Initialize search filtering and 2D keyboard/mouse navigation on the recipe index. */
export function initRecipeControls() {
  const indexBody = document.getElementById('index-body');
  const list = document.getElementById('recipe-index');
  const indicator = document.getElementById('selection-indicator');
  const searchWrap = document.getElementById('search-wrap');
  const searchToggle = document.getElementById('search-toggle') as HTMLButtonElement | null;
  const searchInput = document.getElementById('recipe-search') as HTMLInputElement | null;
  const searchClear = document.getElementById('search-clear') as HTMLButtonElement | null;
  const emptyState = document.getElementById('search-empty');
  if (!indexBody || !list || list.dataset.bound === 'true') return;
  list.dataset.bound = 'true';

  function openSearch({ select = false } = {}) {
    if (!searchWrap || !searchInput) return;
    searchWrap.classList.add('is-open');
    searchInput.tabIndex = 0;
    searchInput.focus();
    if (select) searchInput.select();
  }

  function closeSearchIfEmpty() {
    if (!searchWrap || !searchInput) return;
    if (searchInput.value.trim().length > 0) return;
    searchWrap.classList.remove('is-open');
    searchInput.tabIndex = -1;
  }

  activeController?.abort();
  activeController = new AbortController();
  const { signal } = activeController;

  const sections = Array.from(list.querySelectorAll<HTMLElement>('.menu-section'));
  const allItems = Array.from(list.querySelectorAll<HTMLAnchorElement>('.recipe-item'));

  let selectedItem: HTMLAnchorElement | null = null;
  let lastInput: 'pointer' | 'keyboard' = 'keyboard';
  let lastPointerX = -1;
  let lastPointerY = -1;

  function updateIndicator() {
    if (!indicator || !indexBody) return;
    const target = selectedItem && !selectedItem.hidden ? selectedItem : null;

    if (!target) {
      indicator.style.opacity = '0';
      return;
    }

    const padX = 12;
    const bodyRect = indexBody.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const left = targetRect.left - bodyRect.left - padX;
    const top = targetRect.top - bodyRect.top;
    indicator.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    indicator.style.width = `${targetRect.width + padX * 2}px`;
    indicator.style.height = `${targetRect.height}px`;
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

    sections.forEach((section) => {
      const hasVisible = Array.from(section.querySelectorAll<HTMLAnchorElement>('.recipe-item')).some(
        (item) => !item.hidden
      );
      section.hidden = !hasVisible;
    });

    if (searchClear) searchClear.hidden = raw.length === 0;
    if (selectedItem?.hidden) setSelected(null);
    if (emptyState) emptyState.hidden = visibleCount > 0;
  }

  function stepSelection(direction: 'up' | 'down' | 'left' | 'right') {
    lastInput = 'keyboard';
    const visible = allItems.filter((item) => !item.hidden);
    if (visible.length === 0) return;

    if (!selectedItem || selectedItem.hidden) {
      if (direction === 'down' || direction === 'right') {
        if (document.activeElement === searchInput) searchInput?.blur();
        setSelected(visible[0], { scroll: true });
      }
      return;
    }

    const cur = selectedItem.getBoundingClientRect();
    const candidates = visible
      .filter((item) => item !== selectedItem)
      .map((item) => ({ item, rect: item.getBoundingClientRect() }));

    if (direction === 'left' || direction === 'right') {
      const sameRow = candidates.filter(({ rect }) => {
        if (Math.abs(rect.top - cur.top) >= 16) return false;
        return direction === 'right' ? rect.left > cur.left + 10 : rect.left < cur.left - 10;
      });
      if (sameRow.length === 0) return;
      sameRow.sort((a, b) => Math.abs(a.rect.left - cur.left) - Math.abs(b.rect.left - cur.left));
      setSelected(sameRow[0].item, { scroll: true });
      return;
    }

    const vertical = candidates.filter(({ rect }) =>
      direction === 'down' ? rect.top > cur.top + 10 : rect.top < cur.top - 10
    );

    if (vertical.length === 0) {
      if (direction === 'up') {
        setSelected(null);
        openSearch();
      } else {
        setSelected(visible[0], { scroll: true });
      }
      return;
    }

    const minDy = Math.min(
      ...vertical.map(({ rect }) => (direction === 'down' ? rect.top - cur.top : cur.top - rect.top))
    );
    const nearestRow = vertical.filter(({ rect }) => {
      const dy = direction === 'down' ? rect.top - cur.top : cur.top - rect.top;
      return Math.abs(dy - minDy) <= 16;
    });
    nearestRow.sort((a, b) => Math.abs(a.rect.left - cur.left) - Math.abs(b.rect.left - cur.left));

    if (document.activeElement === searchInput) searchInput?.blur();
    setSelected(nearestRow[0].item, { scroll: true });
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.isComposing) return;

    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch({ select: true });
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
      openSearch();
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      stepSelection(e.key === 'ArrowDown' ? 'down' : 'up');
      return;
    }

    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !isEditable && selectedItem) {
      e.preventDefault();
      stepSelection(e.key === 'ArrowRight' ? 'right' : 'left');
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
        closeSearchIfEmpty();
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

  searchToggle?.addEventListener('click', () => {
    openSearch();
  });

  searchInput?.addEventListener('focus', () => {
    setSelected(null);
    updateIndicator();
  });
  searchInput?.addEventListener('blur', () => {
    window.requestAnimationFrame(() => {
      if (document.activeElement !== searchClear) {
        closeSearchIfEmpty();
      }
      updateIndicator();
    });
  });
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
