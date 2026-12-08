/**
 * Shared Print Settings Modal & Centered Paper Controller
 * Supports Short (8.5" x 11"), Long (8.5" x 13"), Letter, Legal, and A4 sizes
 * with horizontal centering across screen preview and @media print output.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'leyeco_print_prefs_v1';

  const PAPER_SIZES = {
    short: {
      id: 'short',
      shortName: 'Short',
      label: 'Short (8.5" x 11")',
      dimensions: '8.5 in x 11 in (Short Bond)',
      cssSize: '8.5in 11in',
      portraitMaxWidth: '7.65in',
      landscapeMaxWidth: '10.1in',
    },
    long: {
      id: 'long',
      shortName: 'Long',
      label: 'Long (8.5" x 13")',
      dimensions: '8.5 in x 13 in (Long / Folio)',
      cssSize: '8.5in 13in',
      portraitMaxWidth: '7.65in',
      landscapeMaxWidth: '12.1in',
    },
    letter: {
      id: 'letter',
      shortName: 'Letter',
      label: 'Letter (8.5" x 11")',
      dimensions: '8.5 in x 11 in (US Letter)',
      cssSize: 'letter',
      portraitMaxWidth: '7.65in',
      landscapeMaxWidth: '10.1in',
    },
    legal: {
      id: 'legal',
      shortName: 'Legal',
      label: 'Legal (8.5" x 14")',
      dimensions: '8.5 in x 14 in (US Legal)',
      cssSize: 'legal',
      portraitMaxWidth: '7.65in',
      landscapeMaxWidth: '13.1in',
    },
    a4: {
      id: 'a4',
      shortName: 'A4',
      label: 'A4 (210mm x 297mm)',
      dimensions: '210 mm x 297 mm (ISO A4)',
      cssSize: 'A4',
      portraitMaxWidth: '7.45in',
      landscapeMaxWidth: '10.8in',
    },
  };

  let activeTarget = null;
  let cleanupBound = false;

  function loadPrefs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return {
        paperSize: PAPER_SIZES[parsed?.paperSize] ? parsed.paperSize : 'short',
        orientation: parsed?.orientation === 'landscape' ? 'landscape' : 'portrait',
        margin: parsed?.margin || '0.4in',
      };
    } catch (e) {
      return { paperSize: 'short', orientation: 'portrait', margin: '0.4in' };
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {
      // ignore storage quota failures
    }
  }

  function ensurePrintStyles(prefs) {
    const spec = PAPER_SIZES[prefs.paperSize] || PAPER_SIZES.short;
    const isLandscape = prefs.orientation === 'landscape';
    const maxWidth = isLandscape ? spec.landscapeMaxWidth : spec.portraitMaxWidth;

    let styleEl = document.getElementById('leyecoDynamicPrintStyle');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'leyecoDynamicPrintStyle';
      document.head.appendChild(styleEl);
    }

    styleEl.textContent = `
      @page {
        size: ${spec.cssSize} ${prefs.orientation};
        margin: ${prefs.margin};
      }
      :root {
        --print-sheet-max-width: ${maxWidth};
      }
    `;
  }

  function ensurePrintStage() {
    let stage = document.getElementById('leyecoPrintStage');
    if (!stage) {
      stage = document.createElement('div');
      stage.id = 'leyecoPrintStage';
      document.body.appendChild(stage);
    }
    return stage;
  }

  function clearPrintStage() {
    document.body.classList.remove('leyeco-printing');
    const stage = document.getElementById('leyecoPrintStage');
    if (stage) stage.innerHTML = '';
  }

  function resolvePrintableElement(targetArg) {
    if (targetArg instanceof Element) return targetArg;
    if (typeof targetArg === 'string') {
      const el = document.querySelector(targetArg);
      if (el) return el;
    }

    const candidates = [
      '#fmModalFormContainer .fm-pur-05-sheet',
      '#fmPreviewContainer .fm-pur-05-sheet',
      '#fmReviewContainer .fm-pur-05-sheet',
      '#printablePoPaper',
      '.fm-pur-05-sheet',
    ];
    for (const selector of candidates) {
      const el = document.querySelector(selector);
      if (el && !el.closest('.hidden')) return el;
    }
    return document.querySelector('.fm-pur-05-sheet, .printable-paper');
  }

  function ensurePrintModal() {
    if (document.getElementById('leyecoPrintModal')) return;

    const prefs = loadPrefs();
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <div id="leyecoPrintModal" class="leyeco-print-backdrop hidden">
        <div class="leyeco-print-dialog" role="dialog" aria-modal="true" aria-labelledby="leyecoPrintTitle">
          <div class="leyeco-print-head">
            <div>
              <span class="eyebrow">Print Settings &bull; Page Setup</span>
              <h3 id="leyecoPrintTitle">Print Document Options</h3>
              <p>Select paper size and orientation. The form prints centered horizontally with signatures preserved.</p>
            </div>
          </div>

          <div class="print-field-group">
            <label for="printPaperSizeSelect">Paper Size Presets</label>
            <div class="print-size-chips" id="printSizeChips">
              ${Object.values(PAPER_SIZES)
                .map(
                  (spec) => `
                <button type="button" class="print-size-chip ${spec.id === prefs.paperSize ? 'active' : ''}" data-paper-preset="${spec.id}">
                  <strong>${spec.shortName}</strong>
                  <small>${spec.dimensions.split('(')[0].trim()}</small>
                </button>`
                )
                .join('')}
            </div>

            <select id="printPaperSizeSelect" class="print-select">
              ${Object.values(PAPER_SIZES)
                .map(
                  (spec) => `
                <option value="${spec.id}" ${spec.id === prefs.paperSize ? 'selected' : ''}>${spec.label}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="print-grid-2">
            <div class="print-field-group">
              <label for="printOrientationSelect">Orientation</label>
              <select id="printOrientationSelect" class="print-select">
                <option value="portrait" ${prefs.orientation === 'portrait' ? 'selected' : ''}>Portrait</option>
                <option value="landscape" ${prefs.orientation === 'landscape' ? 'selected' : ''}>Landscape</option>
              </select>
            </div>

            <div class="print-field-group">
              <label for="printMarginSelect">Page Margins</label>
              <select id="printMarginSelect" class="print-select">
                <option value="0.4in" ${prefs.margin === '0.4in' ? 'selected' : ''}>Standard (0.4 in)</option>
                <option value="0.25in" ${prefs.margin === '0.25in' ? 'selected' : ''}>Narrow (0.25 in)</option>
                <option value="0.6in" ${prefs.margin === '0.6in' ? 'selected' : ''}>Wide (0.6 in)</option>
              </select>
            </div>
          </div>

          <div id="printPaperSummary" class="print-summary-strip"></div>

          <div class="leyeco-print-actions">
            <button type="button" id="cancelPrintModalBtn" class="ghost-3d-btn">&larr; Back</button>
            <button type="button" id="confirmPrintModalBtn" class="primary-3d-btn">Print Document</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(wrapper.firstElementChild);

    const modalEl = document.getElementById('leyecoPrintModal');
    const paperSelect = document.getElementById('printPaperSizeSelect');
    const orientSelect = document.getElementById('printOrientationSelect');
    const marginSelect = document.getElementById('printMarginSelect');
    const chipsContainer = document.getElementById('printSizeChips');
    const summaryEl = document.getElementById('printPaperSummary');

    function syncUI(nextPrefs) {
      const spec = PAPER_SIZES[nextPrefs.paperSize] || PAPER_SIZES.short;
      if (paperSelect) paperSelect.value = spec.id;
      if (orientSelect) orientSelect.value = nextPrefs.orientation;
      if (marginSelect) marginSelect.value = nextPrefs.margin;

      chipsContainer?.querySelectorAll('[data-paper-preset]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.paperPreset === spec.id);
      });

      if (summaryEl) {
        const orientLabel = nextPrefs.orientation === 'landscape' ? 'Landscape' : 'Portrait';
        summaryEl.innerHTML = `
          <strong>Selected Layout:</strong> ${spec.label} &bull; ${orientLabel} &bull; Margins ${nextPrefs.margin} &bull; Centered Horizontally
        `;
      }

      savePrefs(nextPrefs);
      ensurePrintStyles(nextPrefs);
    }

    function readCurrentPrefs() {
      return {
        paperSize: paperSelect?.value || 'short',
        orientation: orientSelect?.value || 'portrait',
        margin: marginSelect?.value || '0.4in',
      };
    }

    chipsContainer?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-paper-preset]');
      if (!chip) return;
      const current = readCurrentPrefs();
      current.paperSize = chip.dataset.paperPreset;
      syncUI(current);
    });

    paperSelect?.addEventListener('change', () => syncUI(readCurrentPrefs()));
    orientSelect?.addEventListener('change', () => syncUI(readCurrentPrefs()));
    marginSelect?.addEventListener('change', () => syncUI(readCurrentPrefs()));

    document.getElementById('cancelPrintModalBtn')?.addEventListener('click', closePrintModal);

    let pointerDownOnBackdrop = false;
    modalEl?.addEventListener('pointerdown', (e) => {
      pointerDownOnBackdrop = e.target === modalEl;
    });
    modalEl?.addEventListener('click', (e) => {
      if (pointerDownOnBackdrop && e.target === modalEl) {
        closePrintModal();
      }
      pointerDownOnBackdrop = false;
    });

    document.getElementById('confirmPrintModalBtn')?.addEventListener('click', () => {
      const current = readCurrentPrefs();
      syncUI(current);

      const printableEl = resolvePrintableElement(activeTarget);
      if (printableEl) {
        const stage = ensurePrintStage();
        stage.innerHTML = '';
        const cloned = printableEl.cloneNode(true);
        if (cloned.classList?.contains('fm-pur-05-sheet')) {
          const scrollWrap = document.createElement('div');
          scrollWrap.className = 'fm-pur-05-scroll';
          scrollWrap.appendChild(cloned);
          stage.appendChild(scrollWrap);
        } else {
          stage.appendChild(cloned);
        }
        document.body.classList.add('leyeco-printing');
      }

      closePrintModal();

      if (!cleanupBound) {
        cleanupBound = true;
        global.addEventListener('afterprint', clearPrintStage);
      }

      requestAnimationFrame(() => {
        global.print();
      });
    });

    global.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
        closePrintModal();
      }
    });

    syncUI(prefs);
  }

  function openPrintModal(targetSelectorOrEl) {
    activeTarget = targetSelectorOrEl || null;
    ensurePrintModal();
    document.getElementById('leyecoPrintModal')?.classList.remove('hidden');
  }

  function closePrintModal() {
    document.getElementById('leyecoPrintModal')?.classList.add('hidden');
  }

  global.LeyecoPrintModal = {
    PAPER_SIZES,
    openPrintModal,
    closePrintModal,
  };
})(window);
