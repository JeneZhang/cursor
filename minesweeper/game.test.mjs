import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { describe, it } from 'node:test'

const require = createRequire(import.meta.url)
const { DIFFICULTIES, createGame } = require('./game.js')

function countMines(state) {
  return state.cells.flat().filter((cell) => cell.mine).length
}

function mulberry32(seed) {
  let t = seed >>> 0
  return function rng() {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

describe('difficulties', () => {
  it('uses classic beginner, intermediate, and expert sizes', () => {
    assert.deepEqual(DIFFICULTIES.beginner, {
      id: 'beginner',
      label: '初级',
      rows: 9,
      cols: 9,
      mines: 10
    })
    assert.deepEqual(DIFFICULTIES.intermediate, {
      id: 'intermediate',
      label: '中级',
      rows: 16,
      cols: 16,
      mines: 40
    })
    assert.deepEqual(DIFFICULTIES.expert, {
      id: 'expert',
      label: '高级',
      rows: 16,
      cols: 30,
      mines: 99
    })
  })
})

describe('mine placement', () => {
  it('does not place mines until the first reveal', () => {
    const game = createGame({ difficulty: 'beginner', rng: mulberry32(1) })
    const before = game.getState()
    assert.equal(before.minesPlaced, false)
    assert.equal(countMines(before), 0)
    game.reveal(4, 4)
    const after = game.getState()
    assert.equal(after.minesPlaced, true)
    assert.equal(countMines(after), 10)
  })

  it('places the configured number of mines for each difficulty', () => {
    for (const difficulty of Object.values(DIFFICULTIES)) {
      const game = createGame({ difficulty: difficulty.id, rng: mulberry32(7) })
      game.reveal(0, 0)
      assert.equal(countMines(game.getState()), difficulty.mines)
    }
  })

  it('computes adjacent counts from placed mines', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.reveal(2, 2)
    const state = game.getState()
    assert.equal(state.cells[0][0].mine, true)
    assert.equal(state.cells[0][1].adjacent, 1)
    assert.equal(state.cells[1][0].adjacent, 1)
    assert.equal(state.cells[1][1].adjacent, 1)
    assert.equal(state.cells[2][2].adjacent, 0)
  })
})

describe('first-click safety', () => {
  it('never puts a mine on the first revealed cell', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const game = createGame({ difficulty: 'beginner', rng: mulberry32(seed) })
      const row = seed % 9
      const col = (seed * 3) % 9
      const state = game.reveal(row, col)
      assert.equal(state.cells[row][col].mine, false)
      assert.equal(state.cells[row][col].revealed, true)
      assert.notEqual(state.status, 'lost')
    }
  })

  it('relocates a preset mine if the first click lands on it', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[1, 1]]
    })
    const state = game.reveal(1, 1)
    assert.equal(state.cells[1][1].mine, false)
    assert.equal(state.cells[1][1].revealed, true)
    assert.equal(countMines(state), 1)
    assert.notEqual(state.status, 'lost')
  })
})

describe('flood fill', () => {
  it('opens connected empty cells and their numbered border', () => {
    const game = createGame({
      rows: 5,
      cols: 5,
      mines: 5,
      minePositions: [
        [0, 2],
        [1, 2],
        [2, 2],
        [3, 2],
        [4, 2]
      ]
    })
    const state = game.reveal(4, 0)
    assert.equal(state.cells[4][0].revealed, true)
    assert.equal(state.cells[4][0].adjacent, 0)
    assert.equal(state.cells[2][0].revealed, true)
    assert.equal(state.cells[0][0].revealed, true)
    assert.equal(state.cells[0][1].revealed, true)
    assert.equal(state.cells[4][1].revealed, true)
    assert.equal(state.cells[0][2].revealed, false)
    assert.equal(state.cells[4][4].revealed, false)
    assert.equal(state.status, 'playing')
  })

  it('does not open flagged cells during flood fill', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.toggleFlag(2, 2)
    const state = game.reveal(2, 1)
    assert.equal(state.cells[2][2].flagged, true)
    assert.equal(state.cells[2][2].revealed, false)
  })
})

describe('flags', () => {
  it('toggles flags and updates the remaining mine count', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 2,
      minePositions: [
        [0, 0],
        [0, 1]
      ]
    })
    assert.equal(game.remainingMines(), 2)
    game.toggleFlag(2, 2)
    assert.equal(game.getState().cells[2][2].flagged, true)
    assert.equal(game.remainingMines(), 1)
    game.toggleFlag(2, 1)
    assert.equal(game.remainingMines(), 0)
    game.toggleFlag(2, 2)
    assert.equal(game.getState().cells[2][2].flagged, false)
    assert.equal(game.remainingMines(), 1)
  })

  it('does not reveal a flagged cell and does not flag a revealed cell', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.toggleFlag(2, 2)
    game.reveal(2, 2)
    assert.equal(game.getState().cells[2][2].revealed, false)
    game.toggleFlag(2, 2)
    game.reveal(2, 2)
    game.toggleFlag(2, 2)
    const state = game.getState()
    assert.equal(state.cells[2][2].revealed, true)
    assert.equal(state.cells[2][2].flagged, false)
  })
})

describe('chord', () => {
  it('opens neighbors when the flag count matches the number', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.reveal(0, 1)
    assert.equal(game.getState().cells[0][1].adjacent, 1)
    game.toggleFlag(0, 0)
    const state = game.chord(0, 1)
    assert.equal(state.cells[0][2].revealed, true)
    assert.equal(state.cells[1][0].revealed, true)
    assert.equal(state.cells[1][1].revealed, true)
    assert.equal(state.cells[1][2].revealed, true)
    assert.equal(state.status, 'won')
  })

  it('does nothing when the flag count does not match', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.reveal(0, 1)
    const before = game.getState()
    const after = game.chord(0, 1)
    assert.equal(after.cells[1][1].revealed, before.cells[1][1].revealed)
    assert.equal(after.status, 'playing')
  })

  it('loses if a chord opens a mine because flags were wrong', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.reveal(0, 1)
    game.toggleFlag(0, 2)
    const state = game.chord(0, 1)
    assert.equal(state.status, 'lost')
    assert.equal(state.cells[0][0].revealed, true)
  })
})

describe('win and loss', () => {
  it('wins after every safe cell is revealed', () => {
    const game = createGame({
      rows: 2,
      cols: 2,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.reveal(1, 1)
    game.reveal(0, 1)
    const state = game.reveal(1, 0)
    assert.equal(state.status, 'won')
    assert.equal(state.cells[0][0].flagged, true)
  })

  it('loses when a mine is revealed and uncovers the other mines', () => {
    const game = createGame({
      rows: 3,
      cols: 3,
      mines: 2,
      minePositions: [
        [0, 0],
        [2, 2]
      ]
    })
    game.reveal(1, 1)
    const state = game.reveal(0, 0)
    assert.equal(state.status, 'lost')
    assert.deepEqual(state.exploded, { row: 0, col: 0 })
    assert.equal(state.cells[0][0].revealed, true)
    assert.equal(state.cells[2][2].revealed, true)
  })

  it('ignores further moves after the game ends, and restart clears the board', () => {
    const game = createGame({
      rows: 2,
      cols: 2,
      mines: 1,
      minePositions: [[0, 0]]
    })
    game.reveal(1, 1)
    game.reveal(0, 0)
    assert.equal(game.getState().status, 'lost')
    game.reveal(0, 1)
    game.toggleFlag(1, 0)
    assert.equal(game.getState().cells[0][1].revealed, false)
    const reset = game.restart()
    assert.equal(reset.status, 'ready')
    assert.equal(reset.minesPlaced, false)
    assert.equal(reset.flagCount, 0)
    assert.equal(countMines(reset), 0)
    assert.equal(reset.cells[1][1].revealed, false)
  })
})
