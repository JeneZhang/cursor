/**
 * 扫雷核心规则：布雷、首击安全、翻开、插旗、双击展开、胜负。
 * 不依赖 DOM，方便用 node --test 覆盖。
 */
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) {
    module.exports = api
  }
  root.Minesweeper = api
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const DIFFICULTIES = {
    beginner: { id: 'beginner', label: '初级', rows: 9, cols: 9, mines: 10 },
    intermediate: { id: 'intermediate', label: '中级', rows: 16, cols: 16, mines: 40 },
    expert: { id: 'expert', label: '高级', rows: 16, cols: 30, mines: 99 }
  }

  function cloneCell(cell) {
    return {
      mine: cell.mine,
      revealed: cell.revealed,
      flagged: cell.flagged,
      adjacent: cell.adjacent
    }
  }

  function inBounds(rows, cols, row, col) {
    return row >= 0 && row < rows && col >= 0 && col < cols
  }

  function neighbors(rows, cols, row, col) {
    const list = []
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue
        const nr = row + dr
        const nc = col + dc
        if (inBounds(rows, cols, nr, nc)) list.push([nr, nc])
      }
    }
    return list
  }

  function shuffle(items, rng) {
    const arr = items.slice()
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = arr[i]
      arr[i] = arr[j]
      arr[j] = tmp
    }
    return arr
  }

  function createGame(options = {}) {
    const preset = options.difficulty && DIFFICULTIES[options.difficulty]
    const rows = options.rows ?? preset?.rows ?? DIFFICULTIES.beginner.rows
    const cols = options.cols ?? preset?.cols ?? DIFFICULTIES.beginner.cols
    const mines = options.mines ?? preset?.mines ?? DIFFICULTIES.beginner.mines
    const difficulty = options.difficulty ?? preset?.id ?? null
    const rng = typeof options.rng === 'function' ? options.rng : Math.random
    const presetMines = Array.isArray(options.minePositions) ? options.minePositions : null

    if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) {
      throw new Error('棋盘尺寸无效')
    }
    if (!Number.isInteger(mines) || mines < 0 || mines >= rows * cols) {
      throw new Error('地雷数量无效')
    }

    let cells
    let minesPlaced
    let status
    let flagCount
    let revealedSafe
    let exploded

    function emptyBoard() {
      cells = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => ({
          mine: false,
          revealed: false,
          flagged: false,
          adjacent: 0
        }))
      )
      minesPlaced = false
      status = 'ready'
      flagCount = 0
      revealedSafe = 0
      exploded = null
    }

    function recountAdjacent() {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (cells[r][c].mine) {
            cells[r][c].adjacent = 0
            continue
          }
          let count = 0
          for (const [nr, nc] of neighbors(rows, cols, r, c)) {
            if (cells[nr][nc].mine) count += 1
          }
          cells[r][c].adjacent = count
        }
      }
    }

    function applyMineSet(positions) {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          cells[r][c].mine = false
        }
      }
      for (const [r, c] of positions) {
        cells[r][c].mine = true
      }
      recountAdjacent()
      minesPlaced = true
    }

    function candidateCells(safeRow, safeCol, spareNeighbors) {
      const blocked = new Set([`${safeRow},${safeCol}`])
      if (spareNeighbors) {
        for (const [nr, nc] of neighbors(rows, cols, safeRow, safeCol)) {
          blocked.add(`${nr},${nc}`)
        }
      }
      const list = []
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (!blocked.has(`${r},${c}`)) list.push([r, c])
        }
      }
      return list
    }

    function relocatePresetMines(safeRow, safeCol) {
      const positions = presetMines.map(([r, c]) => [r, c])
      const occupied = new Set(positions.map(([r, c]) => `${r},${c}`))
      const moved = []
      for (const pos of positions) {
        if (pos[0] === safeRow && pos[1] === safeCol) {
          let replacement = null
          for (let r = 0; r < rows && !replacement; r += 1) {
            for (let c = 0; c < cols; c += 1) {
              const key = `${r},${c}`
              if ((r === safeRow && c === safeCol) || occupied.has(key)) continue
              replacement = [r, c]
              break
            }
          }
          if (!replacement) {
            throw new Error('无法保证首击安全')
          }
          occupied.delete(`${safeRow},${safeCol}`)
          occupied.add(`${replacement[0]},${replacement[1]}`)
          moved.push(replacement)
        } else {
          moved.push(pos)
        }
      }
      applyMineSet(moved)
    }

    function placeMines(safeRow, safeCol) {
      if (presetMines) {
        relocatePresetMines(safeRow, safeCol)
        return
      }
      let pool = candidateCells(safeRow, safeCol, true)
      if (pool.length < mines) {
        pool = candidateCells(safeRow, safeCol, false)
      }
      const chosen = shuffle(pool, rng).slice(0, mines)
      applyMineSet(chosen)
    }

    function snapshot() {
      return {
        rows,
        cols,
        mines,
        difficulty,
        status,
        minesPlaced,
        flagCount,
        remainingMines: mines - flagCount,
        revealedSafe,
        exploded: exploded ? { row: exploded.row, col: exploded.col } : null,
        cells: cells.map((row) => row.map(cloneCell))
      }
    }

    function revealAllMines() {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (cells[r][c].mine) cells[r][c].revealed = true
        }
      }
    }

    function flagRemainingMines() {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (cells[r][c].mine && !cells[r][c].flagged) {
            cells[r][c].flagged = true
            flagCount += 1
          }
        }
      }
    }

    function checkWin() {
      if (revealedSafe === rows * cols - mines) {
        status = 'won'
        flagRemainingMines()
      }
    }

    function floodReveal(startRow, startCol) {
      const stack = [[startRow, startCol]]
      while (stack.length > 0) {
        const [row, col] = stack.pop()
        const cell = cells[row][col]
        if (cell.revealed || cell.flagged) continue
        cell.revealed = true
        if (cell.mine) {
          status = 'lost'
          exploded = { row, col }
          revealAllMines()
          return
        }
        revealedSafe += 1
        if (cell.adjacent === 0) {
          for (const [nr, nc] of neighbors(rows, cols, row, col)) {
            const next = cells[nr][nc]
            if (!next.revealed && !next.flagged) stack.push([nr, nc])
          }
        }
      }
    }

    function reveal(row, col) {
      if (status === 'won' || status === 'lost') return snapshot()
      if (!inBounds(rows, cols, row, col)) return snapshot()
      const cell = cells[row][col]
      if (cell.revealed || cell.flagged) return snapshot()

      if (!minesPlaced) {
        placeMines(row, col)
        status = 'playing'
      }

      floodReveal(row, col)
      if (status !== 'lost') checkWin()
      return snapshot()
    }

    function toggleFlag(row, col) {
      if (status === 'won' || status === 'lost') return snapshot()
      if (!inBounds(rows, cols, row, col)) return snapshot()
      const cell = cells[row][col]
      if (cell.revealed) return snapshot()
      cell.flagged = !cell.flagged
      flagCount += cell.flagged ? 1 : -1
      return snapshot()
    }

    function adjacentFlagCount(row, col) {
      let count = 0
      for (const [nr, nc] of neighbors(rows, cols, row, col)) {
        if (cells[nr][nc].flagged) count += 1
      }
      return count
    }

    function chord(row, col) {
      if (status === 'won' || status === 'lost') return snapshot()
      if (!inBounds(rows, cols, row, col)) return snapshot()
      const cell = cells[row][col]
      if (!cell.revealed || cell.mine || cell.adjacent === 0) return snapshot()
      if (adjacentFlagCount(row, col) !== cell.adjacent) return snapshot()

      for (const [nr, nc] of neighbors(rows, cols, row, col)) {
        const next = cells[nr][nc]
        if (!next.revealed && !next.flagged) {
          floodReveal(nr, nc)
          if (status === 'lost') return snapshot()
        }
      }
      if (status !== 'lost') checkWin()
      return snapshot()
    }

    function restart() {
      emptyBoard()
      return snapshot()
    }

    emptyBoard()

    return {
      reveal,
      toggleFlag,
      chord,
      restart,
      getState: snapshot,
      remainingMines() {
        return mines - flagCount
      }
    }
  }

  return {
    DIFFICULTIES,
    neighbors,
    createGame
  }
})
