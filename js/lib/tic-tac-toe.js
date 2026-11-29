// js/lib/tic-tac-toe.js
//
// The rules and the computer player behind tic-tac-toe on /games/tic-tac-toe/. No DOM, so
// it can be tested on its own; js/tic-tac-toe.js draws the board.
//
// A board is nine cells, row by row, each 'X', 'O' or null.

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

// How often the computer plays its best move rather than any free cell.
export const SKILL = { easy: 0, medium: 0.6, hard: 1 };

export function emptyBoard() {
  return Array(9).fill(null);
}

export function other(player) {
  return player === 'X' ? 'O' : 'X';
}

export function freeCells(board) {
  return board.flatMap((mark, i) => (mark ? [] : [i]));
}

// { winner, line } once the round is over, with winner null for a draw; null
// while there is still something to play for.
export function outcome(board) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return board.every(Boolean) ? { winner: null, line: [] } : null;
}

// Plays the rest of the round perfectly for both sides. A quicker win and a
// slower loss score better, so the computer finishes when it can.
function value(board, toMove, player, depth) {
  const result = outcome(board);
  if (result) {
    if (!result.winner) return 0;
    return result.winner === player ? 10 - depth : depth - 10;
  }
  const scores = freeCells(board).map(i => {
    const next = [...board];
    next[i] = toMove;
    return value(next, other(toMove), player, depth + 1);
  });
  return toMove === player ? Math.max(...scores) : Math.min(...scores);
}

export function bestMoves(board, player) {
  const scored = freeCells(board).map(i => {
    const next = [...board];
    next[i] = player;
    return { i, score: value(next, other(player), player, 1) };
  });
  const top = Math.max(...scored.map(s => s.score));
  return scored.filter(s => s.score === top).map(s => s.i);
}

export function chooseMove(board, player, level, random = Math.random) {
  if (!(level in SKILL)) throw new Error(`unknown level: ${level}`);
  const options = random() < SKILL[level] ? bestMoves(board, player) : freeCells(board);
  return options[Math.floor(random() * options.length)];
}
