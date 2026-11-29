import assert from 'node:assert/strict';
import test from 'node:test';
import '../classic/code/js/royal-exchange.js';

const { recipient, validSwap } = globalThis.royalExchange;
const left = ['preset-1','preset-2','preset-3','preset-4','preset-5'];
const right = ['preset-6','preset-7','preset-8','preset-9'];

test('the opposite captain receives the exchange only before the final pick', () => {
  assert.equal(recipient([left, right], 1), 1);
  assert.equal(recipient([right, left], 1), 0);
  assert.equal(recipient([left.slice(1), right], 2), null);
  assert.equal(recipient([left, [...right,'preset-10']], 0), null);
  assert.equal(recipient([left.slice(0,3), [...right,'preset-4','preset-5']], 1), null);
  assert.equal(recipient([['preset-1','preset-2','preset-3','preset-5','preset-10'], right], 1), null);
});

test('the exchange takes exactly one existing card from each team', () => {
  assert.equal(validSwap([left,right],1,['preset-6','preset-3']),true);
  assert.equal(validSwap([left,right],1,['preset-3','preset-6']),false);
  assert.equal(validSwap([left,right],1,['preset-6','preset-7']),false);
  assert.equal(validSwap([left,right],0,['preset-1','preset-10']),false);
  assert.equal(validSwap([left,right],null,['preset-1','preset-6']),false);
  assert.equal(validSwap([left,right],1,['preset-6','preset-3','preset-4']),false);
});
