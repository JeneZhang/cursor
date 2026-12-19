(function () {
  const { DIFFICULTIES, createGame } = window.Minesweeper
  const BEST_PREFIX = 'minesweeper-best-'

  const boardEl = document.getElementById('board')
  const mineCountEl = document.getElementById('mine-count')
  const timerEl = document.getElementById('timer')
  const messageEl = document.getElementById('message')
  const bestEl = document.getElementById('best-time')
  const restartBtn = document.getElementById('restart-btn')
  const diffButtons = Array.from(document.querySelectorAll('.diff'))

  let difficulty = 'beginner'
  let game = createGame({ difficulty })
  let seconds = 0
  let timerId = null
  let startedAt = 0
  let chordCandidate = null

  function pad3(value) {
    const n = Math.max(-99, Math.min(999, value))
    const sign = n < 0 ? '-' : ''
    return sign + String(Math.abs(n)).padStart(n < 0 ? 2 : 3, '0')
  }

  function storageGet(key) {
    try {
      return window.localStorage.getItem(key)
    } catch {
      return null
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, value)
      return true
    } catch {
      return false
    }
  }

  function readBest(id) {
    const raw = storageGet(BEST_PREFIX + id)
    if (raw == null || raw === '') return null
    const n = Number(raw)
    return Number.isFinite(n) && n >= 0 ? n : null
  }

  function writeBest(id, time) {
    const prev = readBest(id)
    if (prev == null || time < prev) {
      storageSet(BEST_PREFIX + id, String(time))
    }
  }

  function stopTimer() {
    if (timerId != null) {
      clearInterval(timerId)
      timerId = null
    }
  }

  function renderTimer() {
    timerEl.textContent = pad3(seconds)
  }

  function startTimer() {
    if (timerId != null) return
    startedAt = Date.now()
    seconds = 0
    renderTimer()
    timerId = setInterval(() => {
      seconds = Math.min(999, Math.floor((Date.now() - startedAt) / 1000))
      renderTimer()
    }, 250)
  }

  function setMessage(text, kind) {
    messageEl.textContent = text
    messageEl.className = 'message' + (kind ? ' ' + kind : '')
  }

  function renderBest() {
    const best = readBest(difficulty)
    const label = DIFFICULTIES[difficulty].label
    bestEl.textContent =
      best == null ? `${label}最佳用时：暂无` : `${label}最佳用时：${best} 秒`
  }

  function cellLabel(cell, row, col, status) {
    const pos = `第 ${row + 1} 行第 ${col + 1} 列`
    if (cell.flagged && !cell.revealed) return `${pos}，已插旗`
    if (!cell.revealed) return `${pos}，未翻开`
    if (cell.mine) return `${pos}，地雷`
    if (cell.adjacent === 0) return `${pos}，空白`
    return `${pos}，周围 ${cell.adjacent} 颗雷`
  }

  function paintCell(btn, cell, row, col, state) {
    btn.className = 'cell'
    btn.textContent = ''
    btn.setAttribute('aria-label', cellLabel(cell, row, col, state.status))
    if (cell.revealed) {
      btn.classList.add('revealed')
      if (cell.mine) {
        btn.textContent = '✹'
        if (state.exploded && state.exploded.row === row && state.exploded.col === col) {
          btn.classList.add('exploded')
        }
      } else if (cell.adjacent > 0) {
        btn.textContent = String(cell.adjacent)
        btn.classList.add('n' + cell.adjacent)
      }
    } else if (cell.flagged) {
      btn.classList.add('flagged')
      btn.textContent = '⚑'
    } else {
      btn.classList.add('hidden')
    }
  }

  function renderBoard(state) {
    boardEl.style.gridTemplateColumns = `repeat(${state.cols}, var(--cell))`
    const expected = state.rows * state.cols
    if (boardEl.childElementCount !== expected) {
      boardEl.replaceChildren()
      for (let r = 0; r < state.rows; r += 1) {
        for (let c = 0; c < state.cols; c += 1) {
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'cell'
          btn.dataset.row = String(r)
          btn.dataset.col = String(c)
          btn.setAttribute('role', 'gridcell')
          boardEl.appendChild(btn)
        }
      }
    }
    for (let r = 0; r < state.rows; r += 1) {
      for (let c = 0; c < state.cols; c += 1) {
        const btn = boardEl.children[r * state.cols + c]
        paintCell(btn, state.cells[r][c], r, c, state)
      }
    }
  }

  function render() {
    const state = game.getState()
    mineCountEl.textContent = pad3(state.remainingMines)
    renderBoard(state)
    renderBest()
    diffButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.difficulty === difficulty)
    })

    if (state.status === 'ready') {
      stopTimer()
      seconds = 0
      renderTimer()
      setMessage('选好地雷难度，点开第一格开始。')
    } else if (state.status === 'playing') {
      startTimer()
      setMessage('继续排查。右键可以插旗或取消。')
    } else if (state.status === 'won') {
      stopTimer()
      writeBest(difficulty, seconds)
      renderBest()
      setMessage(`排雷成功！用时 ${seconds} 秒。`, 'win')
    } else if (state.status === 'lost') {
      stopTimer()
      setMessage('踩到地雷了。点「重开」再来一局。', 'lose')
    }
  }

  function newGame(nextDifficulty) {
    difficulty = nextDifficulty
    game = createGame({ difficulty })
    stopTimer()
    seconds = 0
    render()
  }

  function cellFromEvent(event) {
    const btn = event.target.closest('.cell')
    if (!btn || !boardEl.contains(btn)) return null
    return {
      row: Number(btn.dataset.row),
      col: Number(btn.dataset.col)
    }
  }

  boardEl.addEventListener('mousedown', (event) => {
    const pos = cellFromEvent(event)
    if (!pos) {
      chordCandidate = null
      return
    }
    const cell = game.getState().cells[pos.row][pos.col]
    chordCandidate = cell.revealed ? pos : null
  })

  boardEl.addEventListener('click', (event) => {
    const pos = cellFromEvent(event)
    if (!pos) return
    game.reveal(pos.row, pos.col)
    render()
  })

  boardEl.addEventListener('contextmenu', (event) => {
    const pos = cellFromEvent(event)
    if (!pos) return
    event.preventDefault()
    game.toggleFlag(pos.row, pos.col)
    render()
  })

  boardEl.addEventListener('dblclick', (event) => {
    const pos = cellFromEvent(event)
    if (!pos || !chordCandidate) return
    if (chordCandidate.row !== pos.row || chordCandidate.col !== pos.col) return
    event.preventDefault()
    game.chord(pos.row, pos.col)
    render()
  })

  restartBtn.addEventListener('click', () => {
    game.restart()
    stopTimer()
    seconds = 0
    render()
  })

  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      newGame(btn.dataset.difficulty)
    })
  })

  render()
})()
