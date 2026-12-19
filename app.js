import { planComparison } from './planner.mjs';

const scenarios = {
  success: {
    offcuts: [{ length: 1200, width: 600, quantity: 1 }, { length: 900, width: 500, quantity: 1 }, { length: 600, width: 400, quantity: 2 }, { length: 500, width: 400, quantity: 1 }],
    parts: [{ length: 1100, width: 500, quantity: 1 }, { length: 800, width: 450, quantity: 1 }, { length: 500, width: 350, quantity: 2 }, { length: 400, width: 300, quantity: 1 }],
    kerf: 3, sheet: { length: 2440, width: 1220 }
  },
  kerf: {
    offcuts: [{ length: 304, width: 204, quantity: 1 }],
    parts: [{ length: 300, width: 200, quantity: 1 }, { length: 301, width: 200, quantity: 1 }],
    kerf: 4, sheet: { length: 2440, width: 1220 }
  },
  newstock: {
    offcuts: [{ length: 300, width: 180, quantity: 1 }, { length: 240, width: 160, quantity: 2 }],
    parts: [{ length: 600, width: 400, quantity: 1 }, { length: 500, width: 350, quantity: 1 }, { length: 400, width: 300, quantity: 1 }],
    kerf: 3, sheet: { length: 2440, width: 1220 }
  }
};

const offcutRows = document.querySelector('#offcut-rows');
const partRows = document.querySelector('#part-rows');
const rowTemplate = document.querySelector('#dimension-row-template');
const errorBox = document.querySelector('#form-error');
let activeScenario = 'success';

function addRow(container, values = {}) {
  const row = rowTemplate.content.firstElementChild.cloneNode(true);
  const inputs = row.querySelectorAll('input');
  inputs[0].value = values.length ?? '';
  inputs[1].value = values.width ?? '';
  inputs[2].value = values.quantity ?? 1;
  row.querySelector('.remove-row').addEventListener('click', () => {
    const siblings = container.querySelectorAll('.input-row');
    if (siblings.length === 1) {
      inputs[0].value = '';
      inputs[1].value = '';
      inputs[2].value = '1';
    } else row.remove();
    markEdited();
  });
  container.append(row);
}

function updateCounts() {
  const countLines = container => [...container.querySelectorAll('.input-row')].reduce((sum, row) => sum + (Number(row.querySelectorAll('input')[2].value) || 0), 0);
  document.querySelector('#offcut-count').textContent = countLines(offcutRows);
  document.querySelector('#part-count').textContent = countLines(partRows);
}

function readRows(container, optional = false) {
  return [...container.querySelectorAll('.input-row')].map(row => {
    const [length, width, quantity] = [...row.querySelectorAll('input')].map(input => input.value === '' ? NaN : Number(input.value));
    return { length, width, quantity };
  }).filter(row => !(optional && Number.isNaN(row.length) && Number.isNaN(row.width) && row.quantity === 1));
}

function readInputs() {
  return {
    offcuts: readRows(offcutRows, true),
    parts: readRows(partRows),
    kerf: document.querySelector('#kerf').valueAsNumber,
    sheet: {
      length: Number(document.querySelector('#sheet-length').value),
      width: Number(document.querySelector('#sheet-width').value)
    }
  };
}

function setScenario(name) {
  activeScenario = name;
  const scenario = scenarios[name];
  offcutRows.replaceChildren();
  partRows.replaceChildren();
  scenario.offcuts.forEach(row => addRow(offcutRows, row));
  scenario.parts.forEach(row => addRow(partRows, row));
  document.querySelector('#kerf').value = scenario.kerf;
  document.querySelector('#sheet-length').value = scenario.sheet.length;
  document.querySelector('#sheet-width').value = scenario.sheet.width;
  updatePresetButtons();
  updateCounts();
  calculate();
}

function fmt(value) {
  return Number(value).toLocaleString('en-US', { maximumFractionDigits: 1 });
}

function metricCard(title, tag, value, unit, foot, progress, featured = false, baseline = false) {
  return `<article class="metric-card ${featured ? 'is-featured' : ''} ${baseline ? 'baseline-card' : ''}">
    <div class="metric-title"><span>${title}</span><small>${tag}</small></div>
    <div class="metric-value-row"><span class="metric-value ${baseline ? 'baseline-value' : ''}">${value}</span><span class="metric-unit">${unit}</span></div>
    <div class="metric-foot">${foot}</div>
    <div class="metric-bar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, progress))}%"></span></div>
  </article>`;
}

function renderMetrics(result) {
  const plan = result.reuseFirst;
  const baseline = result.baseline;
  const reused = plan.offcutPartCount;
  const offcutFoot = reused ? `Matched to clean remnants` : 'no requested parts fit the entered offcuts';
  const delta = !result.comparable ? 'Not comparable: at least one plan leaves parts unplaced.' : result.sheetsAvoided ? `<span class="metric-delta">${result.sheetsAvoided} avoided</span> vs baseline` : 'compared with new-sheet-only baseline';
  document.querySelector('#comparison-cards').innerHTML =
    metricCard('Offcuts first', 'PLAN A', reused, `of ${result.totalParts} parts`, offcutFoot, result.offcutCoveragePercent, true) +
    metricCard('New sheets', 'A  /  B', plan.newSheetCount, `vs ${baseline.newSheetCount} ${baseline.newSheetCount === 1 ? "sheet" : "sheets"}`, delta, result.comparable && baseline.newSheetCount ? Math.round((plan.newSheetCount / baseline.newSheetCount) * 100) : 0, false, true);
}

function svgForBoard(board) {
  const length = board.length;
  const width = board.width;
  const minLabelLength = Math.min(length, width);
  const cells = board.placements.map((part, index) => {
    const label = `${part.id.replace('-', ' ')}`;
    const sizeText = `${fmt(part.length)} × ${fmt(part.width)}${part.rotated ? ' ↻' : ''}`;
    const className = index % 3 === 1 ? 'piece-fill alt' : 'piece-fill';
    const hasText = Math.min(part.length, part.width) >= minLabelLength * 0.13;
    const fontAnchor = hasText ? `<text class="piece-label" x="${part.x + part.length / 2}" y="${part.y + part.width * .43}" text-anchor="middle">${label}</text><text class="piece-size" x="${part.x + part.length / 2}" y="${part.y + part.width * .68}" text-anchor="middle">${sizeText}</text>` : '';
    return `<g><rect class="piece-slot" x="${part.x}" y="${part.y}" width="${part.slotLength}" height="${part.slotWidth}"/><rect class="${className}" x="${part.x}" y="${part.y}" width="${part.length}" height="${part.width}"/>${fontAnchor}<title>${label}: ${fmt(part.length)} × ${fmt(part.width)} mm${part.rotated ? ', rotated' : ''}; kerf allowance ${fmt(part.kerf)} mm</title></g>`;
  }).join('');
  const grainLines = [0.18, 0.34, 0.66, 0.82].map(y => `<path class="stock-grain" d="M 0 ${width * y} Q ${length * .48} ${width * (y + .025)} ${length} ${width * y}"/>`).join('');
  return `<svg class="board-svg" viewBox="0 0 ${length} ${width}" role="img" aria-label="${board.label}, ${fmt(length)} by ${fmt(width)} millimetres, with ${board.placements.length} placed parts">${grainLines}${cells}</svg>`;
}

function renderBoard(board) {
  const badge = board.source === 'offcut' ? '<span class="board-badge">RECLAIMED</span>' : '<span class="board-badge fresh">NEW SHEET</span>';
  return `<article class="board-card"><div class="board-card-head"><div><div class="board-name">${board.label}</div><div class="board-dims">${fmt(board.length)} × ${fmt(board.width)} mm · ${board.placements.length} ${board.placements.length === 1 ? 'part' : 'parts'}</div></div>${badge}</div><div class="board-svg-wrap">${svgForBoard(board)}</div><div class="board-legend"><span><i class="legend-square"></i>Part</span><span><i class="legend-kerf"></i>Kerf allowance</span></div></article>`;
}

function renderPlanSummary(plan, totalParts, includeOffcuts) {
  const chips = [];
  if (includeOffcuts) chips.push(`<span class="summary-chip"><strong>${plan.offcutPartCount}</strong> from offcuts</span>`);
  chips.push(`<span class="summary-chip"><strong>${plan.newSheetCount}</strong> new ${plan.newSheetCount === 1 ? 'sheet' : 'sheets'}</span>`);
  chips.push(`<span class="summary-chip"><strong>${plan.uncovered.length}</strong> uncovered of ${totalParts}</span>`);
  return chips.join('');
}

function renderBoards(result) {
  const reuse = result.reuseFirst;
  const reuseBoards = [...reuse.offcutBoards, ...reuse.newSheets];
  document.querySelector('#reuse-summary').innerHTML = renderPlanSummary(reuse, result.totalParts, true);
  document.querySelector('#baseline-summary').innerHTML = renderPlanSummary(result.baseline, result.totalParts, false);
  document.querySelector('#reuse-boards').innerHTML = reuseBoards.length
    ? reuseBoards.map(renderBoard).join('')
    : '<div class="empty-plan">No usable offcut or new sheet was opened. All requested parts are listed below.</div>';
  document.querySelector('#baseline-boards').innerHTML = result.baseline.newSheets.length
    ? result.baseline.newSheets.map(renderBoard).join('')
    : '<div class="empty-plan">No requested part fits on an empty standard sheet.</div>';
  const needNewMaterial = [
    ...reuse.newSheets.flatMap(board => board.placements.map(part => ({ ...part, status: 'Cut from a new sheet' }))),
    ...reuse.uncovered.map(part => ({ ...part, status: 'No available board fits' }))
  ];
  const unique = new Map();
  needNewMaterial.forEach(item => {
    const length = item.requestedLength ?? item.length;
    const width = item.requestedWidth ?? item.width;
    const key = `${item.status}-${length}x${width}`;
    if (!unique.has(key)) unique.set(key, { ...item, quantity: 0 });
    unique.get(key).quantity += 1;
  });
  const section = document.querySelector('#uncovered-section');
  if (unique.size) {
    section.hidden = false;
    section.innerHTML = `<h3 class="uncovered-title">New material required</h3><p class="need-new-note">These parts could not be sourced from the available offcuts.</p><div class="uncovered-list">${[...unique.values()].map(item => `<div class="uncovered-item"><span>${item.status}</span><span><code>${fmt(item.requestedLength ?? item.length)} × ${fmt(item.requestedWidth ?? item.width)} mm</code> · qty ${item.quantity}</span></div>`).join('')}</div>`;
  } else {
    section.hidden = true;
    section.replaceChildren();
  }
}

const resultsStatus = document.querySelector('#results-status');
const resultSections = document.querySelectorAll('.comparison-cards, .plan-section, #uncovered-section');

function clearResults(message) {
  resultSections.forEach(section => { section.style.display = 'none'; });
  resultsStatus.textContent = message;
  resultsStatus.hidden = false;
}

function updatePresetButtons() {
  document.querySelectorAll('.preset-button').forEach(button => {
    const active = button.dataset.scenario === activeScenario;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function markEdited() {
  activeScenario = null;
  updatePresetButtons();
  updateCounts();
  errorBox.hidden = true;
  clearResults('Inputs changed. Build both cut plans to see updated results.');
}

function calculate() {
  errorBox.hidden = true;
  errorBox.textContent = '';
  try {
    const result = planComparison(readInputs());
    renderMetrics(result);
    renderBoards(result);
    resultSections.forEach(section => { section.style.removeProperty('display'); });
    resultsStatus.hidden = true;
    updateCounts();
  } catch (error) {
    clearResults('Correct the input issue, then build both cut plans again.');
    errorBox.textContent = error.message;
    errorBox.hidden = false;
  }
}

document.querySelector('#add-offcut').addEventListener('click', () => { addRow(offcutRows); markEdited(); offcutRows.lastElementChild.querySelector('input').focus(); });
document.querySelector('#add-part').addEventListener('click', () => { addRow(partRows); markEdited(); partRows.lastElementChild.querySelector('input').focus(); });
document.querySelector('#run-plan').addEventListener('click', calculate);
document.querySelectorAll('.preset-button').forEach(button => button.addEventListener('click', () => setScenario(button.dataset.scenario)));
document.querySelector('.input-panel').addEventListener('input', markEdited);

setScenario(activeScenario);
