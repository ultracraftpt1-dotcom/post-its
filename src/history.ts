import type { Board } from './model'

export interface History {
  past: Board[]
  present: Board
  future: Board[]
  /** Alterações seguidas com a mesma chave contam como um só passo. */
  key: string | null
}

export type Action =
  | { type: 'change'; change: (board: Board) => Board; key?: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; board: Board }

const LIMIT = 200

export function start(board: Board): History {
  return { past: [], present: board, future: [], key: null }
}

export function historyReducer(h: History, action: Action): History {
  switch (action.type) {
    case 'change': {
      const present = action.change(h.present)
      if (present === h.present) return h
      const key = action.key ?? null
      const past = key && key === h.key ? h.past : [...h.past, h.present].slice(-LIMIT)
      return { past, present, future: [], key }
    }
    case 'undo': {
      const present = h.past.at(-1)
      if (!present) return h
      return { past: h.past.slice(0, -1), present, future: [h.present, ...h.future], key: null }
    }
    case 'redo': {
      const [present, ...future] = h.future
      if (!present) return h
      return { past: [...h.past, h.present], present, future, key: null }
    }
    case 'reset':
      return start(action.board)
  }
}
