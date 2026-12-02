/*
 * 俄罗斯方块（Tetris）
 *
 * 玩法与方块数据结构改编自 Jake Gordon 的 javascript-tetris：
 * https://github.com/jakesgordon/javascript-tetris （MIT License，声明见同目录 LICENSE）
 * 改编内容：中文界面、移动端触控、最高分本地保存、暂停/重开、幽灵落点、高 DPI 渲染。
 *
 * 渲染策略：requestAnimationFrame 驱动，每帧重绘 10×20 棋盘（约 200 个格子），
 * 对现代浏览器负担极小；画布按设备像素比缩放，保证高分屏清晰。
 */
(() => {
  'use strict'

  const COLS = 10
  const ROWS = 20
  const HIGH_SCORE_KEY = 'tetris:high-score'

  /**
   * 每个方块用 16 位整数表示 4×4 网格中的填充格，四个整数依次对应 0/90/180/270 度旋转。
   * 例如 I 的 0x0F00 = 0000 1111 0000 0000，表示第二行填满。
   */
  const PIECES = {
    I: { size: 4, color: '#22d3ee', blocks: [0x0f00, 0x2222, 0x00f0, 0x4444] },
    J: { size: 3, color: '#3b82f6', blocks: [0x44c0, 0x8e00, 0x6440, 0x0e20] },
    L: { size: 3, color: '#f59e0b', blocks: [0x4460, 0x0e80, 0xc440, 0x2e00] },
    O: { size: 2, color: '#facc15', blocks: [0xcc00, 0xcc00, 0xcc00, 0xcc00] },
    S: { size: 3, color: '#22c55e', blocks: [0x06c0, 0x8c40, 0x6c00, 0x4620] },
    T: { size: 3, color: '#a855f7', blocks: [0x0e40, 0x4c40, 0x4e00, 0x4640] },
    Z: { size: 3, color: '#ef4444', blocks: [0x0c60, 0x4c80, 0xc600, 0x2640] },
  }
  const PIECE_KEYS = Object.keys(PIECES)

  /** 消行得分基数，索引为一次消除的行数。 */
  const LINE_SCORES = [0, 100, 300, 500, 800]

  const els = {
    board: document.getElementById('board'),
    next: document.getElementById('next'),
    score: document.getElementById('score'),
    highScore: document.getElementById('high-score'),
    rows: document.getElementById('rows'),
    level: document.getElementById('level'),
    overlay: document.getElementById('overlay'),
    overlayTitle: document.getElementById('overlay-title'),
    overlayText: document.getElementById('overlay-text'),
    overlayBtn: document.getElementById('overlay-btn'),
    pauseBtn: document.getElementById('pause-btn'),
    restartBtn: document.getElementById('restart-btn'),
  }

  const ctx = els.board.getContext('2d')
  const nextCtx = els.next.getContext('2d')

  const state = {
    grid: [], // grid[y][x] = 颜色字符串或 null
    current: null, // { type, dir, x, y }
    next: null,
    bag: [], // 7-bag 随机池
    score: 0,
    rows: 0,
    level: 1,
    highScore: loadHighScore(),
    playing: false,
    paused: false,
    over: false,
    dropTimer: 0, // 当前方块已下落累计时间（秒）
    dropInterval: 0.8, // 自动下落间隔（秒）
    lastTime: 0,
    rafId: 0,
    cellW: 0,
    cellH: 0,
    overlayAction: null,
    ui: { score: -1, rows: -1, level: -1, highScore: -1 },
  }

  // ---------------------------------------------------------------------------
  // 基础工具
  // ---------------------------------------------------------------------------

  /** 读取本地最高分；存储不可用时回退为 0。 */
  function loadHighScore() {
    try {
      const value = parseInt(localStorage.getItem(HIGH_SCORE_KEY), 10)
      return Number.isFinite(value) && value > 0 ? value : 0
    } catch {
      return 0
    }
  }

  /** 保存最高分；隐私模式等存储不可用时静默忽略。 */
  function saveHighScore(value) {
    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(value))
    } catch {
      /* 忽略存储异常，不影响游戏 */
    }
  }

  /**
   * 遍历方块在指定位置和旋转方向下占用的所有格子。
   * @param {object} type 方块类型定义
   * @param {number} x 方块左上角所在列
   * @param {number} y 方块左上角所在行
   * @param {number} dir 旋转方向 0-3
   * @param {(x:number,y:number)=>void} fn 每个占用格的回调
   */
  function eachBlock(type, x, y, dir, fn) {
    const bits = type.blocks[dir & 3]
    for (let i = 0; i < 16; i++) {
      if (bits & (0x8000 >> i)) {
        fn(x + (i % 4), y + Math.floor(i / 4))
      }
    }
  }

  /** 判断方块在指定位置是否与边界或已有方块冲突。 */
  function collides(piece, x, y, dir) {
    let hit = false
    eachBlock(piece.type, x, y, dir, (cx, cy) => {
      if (cx < 0 || cx >= COLS || cy >= ROWS || (cy >= 0 && state.grid[cy][cx])) {
        hit = true
      }
    })
    return hit
  }

  /** 从 7-bag 随机池取出一个方块，保证每 7 个方块各出现一次。 */
  function makePiece() {
    if (state.bag.length === 0) {
      state.bag = PIECE_KEYS.slice()
      for (let i = state.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[state.bag[i], state.bag[j]] = [state.bag[j], state.bag[i]]
      }
    }
    const type = PIECES[state.bag.pop()]
    return {
      type,
      dir: 0,
      x: Math.floor(Math.random() * (COLS - type.size + 1)),
      y: 0,
    }
  }

  // ---------------------------------------------------------------------------
  // 游戏流程
  // ---------------------------------------------------------------------------

  /** 重置一局游戏，但暂不开始计时。 */
  function reset() {
    state.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null))
    state.score = 0
    state.rows = 0
    state.level = 1
    state.dropTimer = 0
    state.dropInterval = 0.8
    state.bag = []
    state.current = null
    state.next = makePiece()
    state.playing = false
    state.paused = false
    state.over = false
    spawnPiece()
    syncStats(true)
    drawNext()
  }

  /** 开始（或重开）一局游戏。 */
  function start() {
    reset()
    state.playing = true
    state.lastTime = performance.now()
    hideOverlay()
    updatePauseButton()
  }

  /** 把 next 方块放到场上，并生成新的 next；若出生点被占则游戏结束。 */
  function spawnPiece() {
    state.current = state.next
    state.next = makePiece()
    state.dropTimer = 0
    drawNext()

    if (collides(state.current, state.current.x, state.current.y, state.current.dir)) {
      state.current = null
      endGame()
    }
  }

  /** 结束当前对局并刷新最高分。 */
  function endGame() {
    state.playing = false
    state.over = true
    if (state.score > state.highScore) {
      state.highScore = state.score
      saveHighScore(state.highScore)
    }
    syncStats(true)
    showOverlay('游戏结束', `本局得分 ${state.score}　最高分 ${state.highScore}`, '再来一局', start)
    updatePauseButton()
  }

  /** 暂停 / 继续切换。 */
  function togglePause() {
    if (!state.playing) return
    if (state.paused) {
      resume()
    } else {
      state.paused = true
      showOverlay('已暂停', '按 P 或点击按钮继续游戏', '继续游戏', resume)
      updatePauseButton()
    }
  }

  /** 从暂停状态恢复。 */
  function resume() {
    if (!state.playing) return
    state.paused = false
    state.lastTime = performance.now()
    hideOverlay()
    updatePauseButton()
  }

  /** 当前是否允许接收操作。 */
  function canPlay() {
    return state.playing && !state.paused && state.current !== null
  }

  // ---------------------------------------------------------------------------
  // 操作
  // ---------------------------------------------------------------------------

  /** 水平移动当前方块。 */
  function move(dx) {
    if (!canPlay()) return
    const piece = state.current
    if (!collides(piece, piece.x + dx, piece.y, piece.dir)) {
      piece.x += dx
    }
  }

  /** 顺时针旋转当前方块，并尝试简单的左右墙踢。 */
  function rotate() {
    if (!canPlay()) return
    const piece = state.current
    const dir = (piece.dir + 1) & 3
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(piece, piece.x + kick, piece.y, dir)) {
        piece.x += kick
        piece.dir = dir
        return
      }
    }
  }

  /** 下落一格；若无法下落则锁定方块。 */
  function stepDown() {
    if (!canPlay()) return
    const piece = state.current
    if (!collides(piece, piece.x, piece.y + 1, piece.dir)) {
      piece.y += 1
    } else {
      lockPiece()
    }
  }

  /** 玩家主动加速下落一格，并加 1 分。 */
  function softDrop() {
    if (!canPlay()) return
    const piece = state.current
    if (!collides(piece, piece.x, piece.y + 1, piece.dir)) {
      piece.y += 1
      state.score += 1
      state.dropTimer = 0
      syncStats()
    } else {
      lockPiece()
    }
  }

  /** 直接落底并锁定，按下落距离加分。 */
  function hardDrop() {
    if (!canPlay()) return
    const piece = state.current
    let distance = 0
    while (!collides(piece, piece.x, piece.y + 1, piece.dir)) {
      piece.y += 1
      distance += 1
    }
    state.score += distance * 2
    lockPiece()
  }

  /** 把当前方块写入棋盘，消行、结算分数并生成下一个方块。 */
  function lockPiece() {
    const piece = state.current
    if (!piece) return

    eachBlock(piece.type, piece.x, piece.y, piece.dir, (x, y) => {
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
        state.grid[y][x] = piece.type.color
      }
    })

    const cleared = clearLines()
    if (cleared > 0) {
      state.score += LINE_SCORES[cleared] * state.level
      state.rows += cleared
      const level = Math.floor(state.rows / 10) + 1
      if (level !== state.level) {
        state.level = level
        state.dropInterval = Math.max(0.08, 0.8 - (state.level - 1) * 0.07)
      }
    }

    state.current = null
    syncStats()
    spawnPiece()
  }

  /** 删除所有满行，返回删除的行数。 */
  function clearLines() {
    let cleared = 0
    for (let y = ROWS - 1; y >= 0; y--) {
      if (state.grid[y].every(Boolean)) {
        state.grid.splice(y, 1)
        state.grid.unshift(Array(COLS).fill(null))
        cleared += 1
        y += 1 // 删除后上一行落到当前索引，需要重新检查
      }
    }
    return cleared
  }

  // ---------------------------------------------------------------------------
  // 每帧更新
  // ---------------------------------------------------------------------------

  /**
   * 推进游戏时间。
   * @param {number} dt 距离上一帧的秒数（已限制上限，避免切回标签页时跳帧）
   */
  function update(dt) {
    if (!state.playing || state.paused) return
    state.dropTimer += dt
    if (state.dropTimer >= state.dropInterval) {
      state.dropTimer = 0
      stepDown()
    }
  }

  /** requestAnimationFrame 主循环。 */
  function loop(now) {
    const dt = state.lastTime ? Math.min(0.1, (now - state.lastTime) / 1000) : 0
    state.lastTime = now
    update(dt)
    draw()
    state.rafId = requestAnimationFrame(loop)
  }

  // ---------------------------------------------------------------------------
  // 渲染
  // ---------------------------------------------------------------------------

  /** 根据容器尺寸和设备像素比重设画布分辨率。 */
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    const boardRect = els.board.getBoundingClientRect()
    const width = Math.max(1, Math.round(boardRect.width))
    const height = Math.max(1, Math.round(boardRect.height))

    els.board.width = Math.round(width * dpr)
    els.board.height = Math.round(height * dpr)
    state.cellW = width / COLS
    state.cellH = height / ROWS
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    const nextRect = els.next.getBoundingClientRect()
    els.next.width = Math.max(1, Math.round(nextRect.width * dpr))
    els.next.height = Math.max(1, Math.round(nextRect.height * dpr))
    nextCtx.setTransform(dpr, 0, 0, dpr, 0, 0)

    drawNext()
    draw()
  }

  /** 绘制整个棋盘。 */
  function draw() {
    const width = COLS * state.cellW
    const height = ROWS * state.cellH
    ctx.clearRect(0, 0, width, height)
    ctx.fillStyle = '#0b1020'
    ctx.fillRect(0, 0, width, height)
    drawGrid(width, height)

    if (state.current) {
      drawGhost(state.current)
    }

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const color = state.grid[y][x]
        if (color) paintCell(ctx, x * state.cellW, y * state.cellH, state.cellW, state.cellH, color)
      }
    }

    if (state.current) {
      const piece = state.current
      eachBlock(piece.type, piece.x, piece.y, piece.dir, (x, y) => {
        if (y >= 0) {
          paintCell(ctx, x * state.cellW, y * state.cellH, state.cellW, state.cellH, piece.type.color)
        }
      })
    }
  }

  /** 绘制淡色网格线。 */
  function drawGrid(width, height) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 1; x < COLS; x++) {
      const px = Math.round(x * state.cellW) + 0.5
      ctx.moveTo(px, 0)
      ctx.lineTo(px, height)
    }
    for (let y = 1; y < ROWS; y++) {
      const py = Math.round(y * state.cellH) + 0.5
      ctx.moveTo(0, py)
      ctx.lineTo(width, py)
    }
    ctx.stroke()
  }

  /** 绘制当前方块的落点预览。 */
  function drawGhost(piece) {
    let ghostY = piece.y
    while (!collides(piece, piece.x, ghostY + 1, piece.dir)) {
      ghostY += 1
    }
    if (ghostY === piece.y) return

    eachBlock(piece.type, piece.x, ghostY, piece.dir, (x, y) => {
      if (y < 0) return
      const px = x * state.cellW
      const py = y * state.cellH
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)'
      ctx.fillRect(px + 1, py + 1, state.cellW - 2, state.cellH - 2)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'
      ctx.lineWidth = 1
      ctx.strokeRect(px + 1.5, py + 1.5, state.cellW - 3, state.cellH - 3)
    })
  }

  /** 在指定像素位置绘制一个带简单立体感的方块。 */
  function paintCell(context, px, py, cellW, cellH, color) {
    const inset = 1
    const w = cellW - inset * 2
    const h = cellH - inset * 2
    const highlight = Math.max(1, Math.min(w, h) * 0.14)

    context.fillStyle = color
    context.fillRect(px + inset, py + inset, w, h)

    context.fillStyle = 'rgba(255, 255, 255, 0.32)'
    context.fillRect(px + inset, py + inset, w, highlight)
    context.fillRect(px + inset, py + inset, highlight, h)

    context.fillStyle = 'rgba(0, 0, 0, 0.26)'
    context.fillRect(px + inset, py + cellH - inset - highlight, w, highlight)
    context.fillRect(px + cellW - inset - highlight, py + inset, highlight, h)

    context.strokeStyle = 'rgba(0, 0, 0, 0.32)'
    context.lineWidth = 1
    context.strokeRect(px + inset + 0.5, py + inset + 0.5, w - 1, h - 1)
  }

  /** 绘制“下一个”预览。 */
  function drawNext() {
    const rect = els.next.getBoundingClientRect()
    const width = Math.max(1, rect.width)
    const height = Math.max(1, rect.height)
    nextCtx.clearRect(0, 0, width, height)

    const piece = state.next
    if (!piece) return

    const cell = Math.min(width, height) / 5
    const offsetX = (width - piece.type.size * cell) / 2
    const offsetY = (height - piece.type.size * cell) / 2

    eachBlock(piece.type, 0, 0, piece.dir, (x, y) => {
      paintCell(nextCtx, offsetX + x * cell, offsetY + y * cell, cell, cell, piece.type.color)
    })
  }

  // ---------------------------------------------------------------------------
  // 界面同步
  // ---------------------------------------------------------------------------

  /** 同步分数、行数、等级、最高分文本；仅在数值变化时写 DOM。 */
  function syncStats(force = false) {
    const best = Math.max(state.highScore, state.score)
    if (force || state.ui.score !== state.score) {
      els.score.textContent = String(state.score)
      state.ui.score = state.score
    }
    if (force || state.ui.rows !== state.rows) {
      els.rows.textContent = String(state.rows)
      state.ui.rows = state.rows
    }
    if (force || state.ui.level !== state.level) {
      els.level.textContent = String(state.level)
      state.ui.level = state.level
    }
    if (force || state.ui.highScore !== best) {
      els.highScore.textContent = String(best)
      state.ui.highScore = best
    }
  }

  /** 显示遮罩层。 */
  function showOverlay(title, text, buttonLabel, action) {
    els.overlayTitle.textContent = title
    els.overlayText.textContent = text
    els.overlayBtn.textContent = buttonLabel
    state.overlayAction = action
    els.overlay.hidden = false
  }

  /** 隐藏遮罩层。 */
  function hideOverlay() {
    els.overlay.hidden = true
    state.overlayAction = null
  }

  /** 更新暂停按钮的可用状态和文案。 */
  function updatePauseButton() {
    els.pauseBtn.disabled = !state.playing
    els.pauseBtn.textContent = state.paused ? '继续' : '暂停'
  }

  // ---------------------------------------------------------------------------
  // 输入
  // ---------------------------------------------------------------------------

  /** 键盘操作。 */
  function onKeyDown(event) {
    const key = event.key

    if (key === ' ' || key === 'Spacebar') {
      event.preventDefault()
      if (!state.playing || state.over) start()
      else if (!state.paused) hardDrop()
      return
    }

    if (key === 'Enter') {
      event.preventDefault()
      if (!state.playing || state.over) start()
      else if (state.paused) resume()
      return
    }

    if (key === 'p' || key === 'P' || key === 'Escape') {
      event.preventDefault()
      togglePause()
      return
    }

    if (key === 'r' || key === 'R') {
      event.preventDefault()
      start()
      return
    }

    if (!state.playing || state.paused) return

    switch (key) {
      case 'ArrowLeft':
        event.preventDefault()
        move(-1)
        break
      case 'ArrowRight':
        event.preventDefault()
        move(1)
        break
      case 'ArrowUp':
      case 'x':
      case 'X':
        event.preventDefault()
        rotate()
        break
      case 'ArrowDown':
        event.preventDefault()
        softDrop()
        break
    }
  }

  /** 执行触控按钮对应的操作。 */
  function handleAction(action) {
    switch (action) {
      case 'left':
        move(-1)
        break
      case 'right':
        move(1)
        break
      case 'rotate':
        rotate()
        break
      case 'down':
        softDrop()
        break
      case 'drop':
        hardDrop()
        break
    }
  }

  /** 触控按钮：支持左/右/下长按连续触发。 */
  function bindTouchControls() {
    const repeatable = new Set(['left', 'right', 'down'])
    let repeatDelay = null
    let repeatTimer = null

    const clearRepeat = () => {
      if (repeatDelay) clearTimeout(repeatDelay)
      if (repeatTimer) clearInterval(repeatTimer)
      repeatDelay = null
      repeatTimer = null
    }

    document.querySelectorAll('[data-action]').forEach((button) => {
      const action = button.dataset.action

      button.addEventListener('pointerdown', (event) => {
        event.preventDefault()
        handleAction(action)
        if (!repeatable.has(action)) return
        clearRepeat()
        repeatDelay = setTimeout(() => {
          repeatTimer = setInterval(() => handleAction(action), 70)
        }, 160)
      })

      ;['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => {
        button.addEventListener(type, clearRepeat)
      })
      button.addEventListener('contextmenu', (event) => event.preventDefault())
    })

    window.addEventListener('pointerup', clearRepeat)
    window.addEventListener('blur', clearRepeat)
  }

  /** 页面隐藏时自动暂停，避免后台回来时方块已经堆到底。 */
  function onVisibilityChange() {
    if (document.hidden && state.playing && !state.paused) {
      togglePause()
    }
  }

  // ---------------------------------------------------------------------------
  // 初始化
  // ---------------------------------------------------------------------------

  function init() {
    reset()
    showOverlay(
      '俄罗斯方块',
      '← → 移动　↑ 旋转　↓ 加速　空格 硬降\nP 暂停　R 重开',
      '开始游戏',
      start,
    )
    updatePauseButton()
    syncStats(true)
    resize()

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVisibilityChange)
    els.overlayBtn.addEventListener('click', () => {
      if (state.overlayAction) state.overlayAction()
    })
    els.pauseBtn.addEventListener('click', togglePause)
    els.restartBtn.addEventListener('click', start)

    bindTouchControls()

    if ('ResizeObserver' in window) {
      new ResizeObserver(resize).observe(els.board.parentElement)
    }

    state.lastTime = performance.now()
    state.rafId = requestAnimationFrame(loop)
  }

  init()
})()
