// Tic-tac-toe on /games/tic-tac-toe/: the rules and the computer player in
// js/lib/tic-tac-toe.js, and the page that carries them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  LINES,
  bestMoves,
  chooseMove,
  emptyBoard,
  freeCells,
  other,
  outcome
} from '../js/lib/tic-tac-toe.js';

const parse = text => [...text].map(c => (c === '.' ? null : c));

test('every line wins for either player, and reports itself', () => {
  assert.equal(LINES.length, 8);
  for (const player of ['X', 'O']) {
    for (const line of LINES) {
      const board = emptyBoard();
      for (const i of line) board[i] = player;
      assert.deepEqual(outcome(board), { winner: player, line });
    }
  }
});

test('a full board with no line is a draw, and an open one is undecided', () => {
  assert.deepEqual(outcome(parse('XOXXOOOXX')), { winner: null, line: [] });
  assert.equal(outcome(parse('XO.......')), null);
  assert.equal(outcome(emptyBoard()), null);
});

test('the best move takes a win, and otherwise blocks one', () => {
  assert.deepEqual(bestMoves(parse('OO.XX....'), 'O'), [2]);
  assert.deepEqual(bestMoves(parse('XX..O....'), 'O'), [2]);
});

// Walks every game a visitor could play, with the computer making any of its
// best moves, rather than sampling some.
function visitorWins(board, turn) {
  const result = outcome(board);
  if (result) return result.winner === 'X' ? 1 : 0;
  const moves = turn === 'O' ? bestMoves(board, 'O') : freeCells(board);
  return moves.reduce((wins, i) => {
    const next = [...board];
    next[i] = turn;
    return wins + visitorWins(next, other(turn));
  }, 0);
}

test('hard cannot be beaten, whoever starts', () => {
  assert.equal(visitorWins(emptyBoard(), 'X'), 0);
  assert.equal(visitorWins(emptyBoard(), 'O'), 0);
});

test('hard always plays a best move, and easy does not', () => {
  const board = parse('XX..O....');
  for (const r of [0, 0.3, 0.6, 0.999]) assert.equal(chooseMove(board, 'O', 'hard', () => r), 2);
  assert.equal(chooseMove(board, 'O', 'easy', () => 0.999), 8);
});

test('medium mixes best moves with mistakes', () => {
  const board = parse('XX..O....');
  assert.equal(chooseMove(board, 'O', 'medium', () => 0.1), 2);
  assert.equal(chooseMove(board, 'O', 'medium', () => 0.9), 8);
});

test('every level only ever plays a free cell, and an unknown level is refused', () => {
  const board = parse('XOXOX.O..');
  for (const level of ['easy', 'medium', 'hard']) {
    for (let k = 0; k < 50; k++) assert.ok(freeCells(board).includes(chooseMove(board, 'O', level)));
  }
  assert.throws(() => chooseMove(board, 'O', 'expert'), /unknown level/);
});

test('the game has its own page, and the updates page links to it', () => {
  const page = readFileSync(new URL('../games/tic-tac-toe/index.html', import.meta.url), 'utf8');
  assert.match(page, /id="tic-tac-toe"/);
  assert.match(page, /src="\/js\/tic-tac-toe\.js\?v=/);
  assert.equal(page.match(/class="ttt-cell"/g).length, 9);
  for (const mode of ['easy', 'medium', 'hard', 'two']) {
    assert.ok(page.includes(`name="ttt-mode" value="${mode}"`), mode);
  }
  const updates = readFileSync(new URL('../updates/index.html', import.meta.url), 'utf8');
  assert.match(updates, /<a href="\/games\/tic-tac-toe\/">/);
});

test('the games page lists each game once and plays neither itself', () => {
  const games = readFileSync(new URL('../games/index.html', import.meta.url), 'utf8');
  assert.equal(games.match(/<article /g).length, 2);
  for (const slug of ['grid-balancer', 'tic-tac-toe']) {
    assert.equal(games.split(`href="/games/${slug}/"`).length - 1, 1, slug);
    const page = readFileSync(new URL(`../games/${slug}/index.html`, import.meta.url), 'utf8');
    assert.match(page, /<a href="\/games\/">/);
    assert.equal(page.match(/<h1 /g).length, 1);
  }
  assert.doesNotMatch(games, /type="module"/);
});
