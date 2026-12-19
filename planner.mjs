const MAX_TOTAL_PARTS = 100;

export function validateInputs({ offcuts, parts, kerf, sheet }) {
  const errors = [];
  if (!Array.isArray(parts) || parts.length === 0) errors.push('Add at least one requested part.');
  if (!Number.isFinite(Number(kerf)) || Number(kerf) < 0) errors.push('Kerf must be zero or greater.');
  if (!sheet || !positive(sheet.length) || !positive(sheet.width)) errors.push('Enter positive new-sheet dimensions.');
  validateRows(offcuts ?? [], 'offcut', errors);
  validateRows(parts ?? [], 'part', errors);
  const total = (parts ?? []).reduce((sum, row) => sum + (Number(row.quantity) || 0), 0);
  if (total > MAX_TOTAL_PARTS) errors.push(`Keep the demo cut list to ${MAX_TOTAL_PARTS} parts or fewer.`);
  return errors;
}

function validateRows(rows, label, errors) {
  if (!Array.isArray(rows)) {
    errors.push(`The ${label} list is invalid.`);
    return;
  }
  rows.forEach((row, index) => {
    if (!positive(row.length) || !positive(row.width)) errors.push(`${label === 'offcut' ? 'Offcut' : 'Part'} ${index + 1}: enter a positive length and width.`);
    const quantity = Number(row.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) errors.push(`${label === 'offcut' ? 'Offcut' : 'Part'} ${index + 1}: quantity must be a whole number from 1 to 100.`);
  });
}

function positive(value) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function expandRows(rows, prefix) {
  const pieces = [];
  rows.forEach((row, rowIndex) => {
    for (let i = 0; i < Number(row.quantity); i += 1) {
      pieces.push({
        id: `${prefix}${String(rowIndex + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`,
        rowIndex,
        length: Number(row.length),
        width: Number(row.width)
      });
    }
  });
  return pieces;
}

function createBoard({ id, source, length, width, label, rowIndex = null }) {
  return {
    id, source, length, width, label, rowIndex,
    free: [{ x: 0, y: 0, width: Number(length), height: Number(width) }],
    placements: []
  };
}

function getBestPlacement(piece, boards, kerf) {
  let best = null;
  for (const board of boards) {
    for (let freeIndex = 0; freeIndex < board.free.length; freeIndex += 1) {
      const free = board.free[freeIndex];
      const orientations = [
        { length: piece.length, width: piece.width, rotated: false },
        ...(piece.length === piece.width ? [] : [{ length: piece.width, width: piece.length, rotated: true }])
      ];
      for (const orientation of orientations) {
        const usedWidth = orientation.length + kerf;
        const usedHeight = orientation.width + kerf;
        if (usedWidth > free.width || usedHeight > free.height) continue;
        const areaWaste = free.width * free.height - usedWidth * usedHeight;
        const shortSideWaste = Math.min(free.width - usedWidth, free.height - usedHeight);
        const candidate = { board, freeIndex, free, orientation, usedWidth, usedHeight, areaWaste, shortSideWaste };
        if (!best || areaWaste < best.areaWaste || (areaWaste === best.areaWaste && shortSideWaste < best.shortSideWaste) || (areaWaste === best.areaWaste && shortSideWaste === best.shortSideWaste && !orientation.rotated && best.orientation.rotated)) best = candidate;
      }
    }
  }
  return best;
}

function consumeFreeRect(board, candidate, piece, kerf) {
  const { free, freeIndex, usedWidth, usedHeight, orientation } = candidate;
  board.free.splice(freeIndex, 1);
  const remainWidth = free.width - usedWidth;
  const remainHeight = free.height - usedHeight;
  // Split into two disjoint residual rectangles so placements cannot overlap.
  if (remainWidth > remainHeight) {
    if (remainWidth > 0) board.free.push({ x: free.x + usedWidth, y: free.y, width: remainWidth, height: free.height });
    if (remainHeight > 0) board.free.push({ x: free.x, y: free.y + usedHeight, width: usedWidth, height: remainHeight });
  } else {
    if (remainWidth > 0) board.free.push({ x: free.x + usedWidth, y: free.y, width: remainWidth, height: usedHeight });
    if (remainHeight > 0) board.free.push({ x: free.x, y: free.y + usedHeight, width: free.width, height: remainHeight });
  }
  board.placements.push({
    ...piece,
    requestedLength: piece.length,
    requestedWidth: piece.width,
    x: free.x,
    y: free.y,
    length: orientation.length,
    width: orientation.width,
    slotLength: orientation.length + kerf,
    slotWidth: orientation.width + kerf,
    kerf,
    rotated: orientation.rotated
  });
}

function runPacking(pieces, initialBoards, kerf, sheet, allowNewSheets) {
  const boards = initialBoards;
  const uncovered = [];
  const ordered = [...pieces].sort((a, b) => (b.length * b.width) - (a.length * a.width) || Math.max(b.length, b.width) - Math.max(a.length, a.width));
  let sheetNumber = 0;
  for (const piece of ordered) {
    let candidate = getBestPlacement(piece, boards, kerf);
    if (!candidate && allowNewSheets) {
      const newBoard = createBoard({
        id: `new-${++sheetNumber}`,
        source: 'new',
        length: Number(sheet.length),
        width: Number(sheet.width),
        label: `New sheet ${sheetNumber}`
      });
      candidate = getBestPlacement(piece, [newBoard], kerf);
      if (candidate) {
        boards.push(newBoard);
        candidate = getBestPlacement(piece, [newBoard], kerf);
      }
    }
    if (candidate) consumeFreeRect(candidate.board, candidate, piece, kerf);
    else uncovered.push(piece);
  }
  return { boards: boards.filter(board => board.placements.length), uncovered };
}

function buildPlan({ pieces, offcuts, sheet, kerf, useOffcuts }) {
  const initialBoards = useOffcuts
    ? expandRows(offcuts, 'O').map((offcut, index) => createBoard({
      id: `offcut-${index + 1}`,
      source: 'offcut',
      length: offcut.length,
      width: offcut.width,
      label: `Offcut ${index + 1}`,
      rowIndex: offcut.rowIndex
    }))
    : [];
  let packed;
  if (useOffcuts) {
    const offcutPass = runPacking(pieces, initialBoards, kerf, sheet, false);
    const newSheetPass = runPacking(offcutPass.uncovered, [], kerf, sheet, true);
    packed = { boards: [...offcutPass.boards, ...newSheetPass.boards], uncovered: newSheetPass.uncovered };
  } else {
    packed = runPacking(pieces, [], kerf, sheet, true);
  }
  const offcutBoards = packed.boards.filter(board => board.source === 'offcut');
  const newSheets = packed.boards.filter(board => board.source === 'new');
  const offcutPartCount = offcutBoards.reduce((sum, board) => sum + board.placements.length, 0);
  return {
    offcutBoards,
    newSheets,
    uncovered: packed.uncovered,
    offcutPartCount,
    newSheetCount: newSheets.length
  };
}

export function planComparison({ offcuts, parts, kerf, sheet }) {
  const input = { offcuts, parts, kerf, sheet };
  const errors = validateInputs(input);
  if (errors.length) throw new Error(errors.join(' '));
  const cleanKerf = Number(kerf);
  const pieces = expandRows(parts, 'P');
  const reuseFirst = buildPlan({ pieces, offcuts, sheet, kerf: cleanKerf, useOffcuts: true });
  const baseline = buildPlan({ pieces, offcuts: [], sheet, kerf: cleanKerf, useOffcuts: false });
  const totalParts = pieces.length;
  const comparable = !reuseFirst.uncovered.length && !baseline.uncovered.length;
  return {
    totalParts,
    reuseFirst,
    baseline,
    comparable,
    sheetsAvoided: comparable ? Math.max(0, baseline.newSheetCount - reuseFirst.newSheetCount) : null,
    offcutCoveragePercent: totalParts ? Math.round((reuseFirst.offcutPartCount / totalParts) * 100) : 0,
    sheet: { length: Number(sheet.length), width: Number(sheet.width) },
    kerf: cleanKerf
  };
}
