// js/tic-tac-toe.js
//
// Tic-tac-toe on /games/tic-tac-toe/: the board and the turns. The rules and the computer
// player live in lib/tic-tac-toe.js and are tested there.

import { chooseMove, emptyBoard, other, outcome } from './lib/tic-tac-toe.js';

// Long enough that the computer's reply reads as a turn of its own.
const REPLY_MS = 420;

const root = document.getElementById('tic-tac-toe');
if (root) init(root);

function init(root) {
  const modes = [...root.querySelectorAll('input[name="ttt-mode"]')];
  const cells = [...root.querySelectorAll('.ttt-cell')];
  const status = root.querySelector('#ttt-status');
  const again = root.querySelector('#ttt-again');
  const labels = { X: root.querySelector('#ttt-label-x'), O: root.querySelector('#ttt-label-o') };
  const tallies = {
    X: root.querySelector('#ttt-score-x'),
    O: root.querySelector('#ttt-score-o'),
    draw: root.querySelector('#ttt-score-draw')
  };

  let board = emptyBoard();
  let starter = 'X';
  let turn = 'X';
  let result = null;
  let reply = 0;
  let score = { X: 0, O: 0, draw: 0 };

  const mode = () => modes.find(m => m.checked)?.value || 'medium';
  const twoPlayers = () => mode() === 'two';
  const computersTurn = () => !result && !twoPlayers() && turn === 'O';

  modes.forEach(m => m.addEventListener('change', () => {
    // Scores against one opponent say nothing about another.
    score = { X: 0, O: 0, draw: 0 };
    starter = 'X';
    newRound();
  }));

  again.addEventListener('click', () => {
    // Whoever went second goes first next, but only once a round is finished.
    if (result) starter = other(starter);
    newRound();
  });

  cells.forEach((cell, i) => {
    cell.addEventListener('click', () => {
      if (result || board[i] || computersTurn()) return;
      play(i);
    });
    cell.addEventListener('keydown', event => onArrow(event, i));
  });

  newRound();

  function newRound() {
    clearTimeout(reply);
    board = emptyBoard();
    turn = starter;
    result = null;
    render();
    queueReply();
  }

  function play(i) {
    board[i] = turn;
    result = outcome(board);
    if (result) score[result.winner || 'draw'] += 1;
    else turn = other(turn);
    render();
    queueReply();
  }

  function queueReply() {
    if (!computersTurn()) return;
    reply = setTimeout(() => play(chooseMove(board, 'O', mode())), REPLY_MS);
  }

  function onArrow(event, i) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const to = {
      ArrowUp: [row - 1, col],
      ArrowDown: [row + 1, col],
      ArrowLeft: [row, col - 1],
      ArrowRight: [row, col + 1]
    }[event.key];
    if (!to) return;
    event.preventDefault();
    const [r, c] = to;
    if (r >= 0 && r < 3 && c >= 0 && c < 3) cells[r * 3 + c].focus();
  }

  function render() {
    const locked = Boolean(result) || computersTurn();
    cells.forEach((cell, i) => {
      const mark = board[i];
      cell.textContent = mark || '';
      cell.dataset.mark = mark || '';
      cell.classList.toggle('is-winning', Boolean(result?.line.includes(i)));
      cell.setAttribute('aria-label',
        `Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}, ${mark || 'empty'}`);
      // aria-disabled, not disabled, so keyboard focus is not lost mid-round.
      cell.setAttribute('aria-disabled', String(locked || Boolean(mark)));
    });

    labels.X.textContent = twoPlayers() ? 'X' : 'You (X)';
    labels.O.textContent = twoPlayers() ? 'O' : 'Computer (O)';
    tallies.X.textContent = String(score.X);
    tallies.O.textContent = String(score.O);
    tallies.draw.textContent = String(score.draw);
    again.textContent = result ? 'Next round' : 'Restart round';
    status.textContent = statusText();
  }

  function statusText() {
    if (result) {
      if (!result.winner) return "It's a draw.";
      if (twoPlayers()) return `${result.winner} wins.`;
      return result.winner === 'X' ? 'You win.' : 'The computer wins.';
    }
    if (twoPlayers()) return `${turn} to play.`;
    return turn === 'X' ? 'Your turn.' : 'The computer is thinking…';
  }
}
