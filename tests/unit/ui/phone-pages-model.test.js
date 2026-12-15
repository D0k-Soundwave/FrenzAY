// SPDX-License-Identifier: GPL-3.0-or-later
// REQ: UIX-021, UIX-034. The phone's music page (boards phone-201 to phone-214, phone-266, phone-302):
// the eight edge buttons, what each list page holds, which quick bar a choice asks for and its five
// actions, the length line, and the Flip between the last two versions heard.
'use strict';
const { describe, it, expect, load } = require('../../helpers/harness.js');
const App = load('src/ui/phone-pages-model.js');
const m = App.ui.phonePagesModel;

describe('the edge buttons', () => {
  it('are the eight of board phone-204, in order', () => {
    expect(m.edges()).toEqual(['sounds', 'chords', 'beats', 'movements', 'song', 'versions', 'share', 'settings']);
  });
  it('read Export where Simple reads Share, only in Pro', () => {
    expect(m.edgeWord('share', 'simple')).toBe('share');
    expect(m.edgeWord('share', 'pro')).toBe('export');
    expect(m.edgeWord('sounds', 'pro')).toBe('sounds');
  });
  it('give every list page items with an id, an icon and a place to go', () => {
    m.edges().forEach((id) => m.listItems(id, 'pro').forEach((item) => {
      expect(typeof item.id).toBe('string');
      expect(typeof item.icon).toBe('string');
      expect(!!(item.to && (item.to.stage || item.to.act || item.to.page))).toBe(true);
    }));
  });
  it('hold the items of the boards', () => {
    const ids = (e, v) => m.listItems(e, v || 'simple').map((i) => i.id);
    expect(ids('sounds')).toEqual(['palette', 'choose', 'make', 'mine', 'effects', 'draw', 'shape', 'more']);
    expect(ids('chords')).toEqual(['backing', 'pick', 'channel', 'mood', 'fill', 'menu']);
    expect(ids('beats')).toEqual(['palette', 'styles', 'block', 'kit', 'options', 'setups']);
    expect(ids('movements')).toEqual(['part', 'note', 'more']);
    expect(ids('settings').length).toBe(9);
  });
  it('open their own pages from the Beats, Movements and Song lists (boards phone-238, 251, 254)', () => {
    const act = (e, id) => m.listItems(e, 'simple').filter((i) => i.id === id)[0].to.act;
    expect(['palette', 'styles', 'block', 'kit', 'options', 'setups'].map((id) => act('beats', id))).toEqual(
      ['beats-palette', 'beats-styles', 'beats-pick', 'beats-kit', 'beats-options', 'beats-setups']);
    expect(['part', 'note', 'more'].map((id) => act('movements', id))).toEqual(['moves-part', 'moves-note', 'moves-more']);
    expect(['blocks', 'songs', 'check', 'parts'].map((id) => act('song', id))).toEqual(['song-blocks', 'song-songs', 'song-check', 'song-parts']);
  });
  it('keep Convert and Export for Pro', () => {
    const ids = (e, v) => m.listItems(e, v).map((i) => i.id);
    expect(ids('song', 'simple').indexOf('convert')).toBe(-1);
    expect(ids('song', 'pro').indexOf('convert') !== -1).toBe(true);
    expect(ids('share', 'simple').indexOf('export')).toBe(-1);
    expect(ids('share', 'pro').indexOf('export') !== -1).toBe(true);
  });
  it('open a page of their own for every Share item (boards phone-270 to phone-279)', () => {
    const acts = m.listItems('share', 'pro').map((i) => i.to.act);
    expect(acts).toEqual(['share-spectrum', 'share-wav', 'share-link', 'share-open', 'share-steps', 'share-formats', 'share-save', 'share-earlier', 'share-export']);
    expect(m.listItems('share', 'simple').length).toBe(8);
  });
});

describe('the quick bar', () => {
  const base = { view: 'simple', part: 'tune', notes: 0, hits: 0, cell: false, room: false };
  it('is not there while nothing is chosen', () => {
    expect(m.quickKind(base)).toBe(null);
    expect(m.quickKind(null)).toBe(null);
  });
  it('asks for the bar of what is chosen', () => {
    expect(m.quickKind(Object.assign({}, base, { notes: 1 }))).toBe('note');
    expect(m.quickKind(Object.assign({}, base, { notes: 3 }))).toBe('several');
    expect(m.quickKind(Object.assign({}, base, { hits: 1, part: 'drums' }))).toBe('drum');
    expect(m.quickKind(Object.assign({}, base, { notes: 1, part: 'chords' }))).toBe('chord');
    expect(m.quickKind(Object.assign({}, base, { view: 'pro', cell: true }))).toBe('pro');
    expect(m.quickKind(Object.assign({}, base, { room: true, notes: 1 }))).toBe('room');
  });
  it('has the five actions of each board, More last', () => {
    expect(m.quickActions('note')).toEqual(['sound', 'length', 'delete', 'copy', 'more']);
    expect(m.quickActions('several')).toEqual(['sound', 'move', 'copy', 'delete', 'more']);
    expect(m.quickActions('drum')).toEqual(['sound', 'louder', 'copy', 'delete', 'more']);
    expect(m.quickActions('chord')).toEqual(['change-chord', 'longer', 'copy', 'delete', 'more']);
    expect(m.quickActions('pro')).toEqual(['sound', 'effect', 'copy', 'delete', 'more']);
    expect(m.quickActions('room')).toEqual(['later', 'trick', 'why']);
    ['note', 'several', 'drum', 'chord', 'pro'].forEach((k) => expect(m.quickActions(k)[4]).toBe('more'));
    expect(m.quickActions('nothing')).toEqual([]);
  });
  it('says the length in seconds and steps, as board phone-206 does', () => {
    const w = m.lengthWords(3, 0.12);
    expect(w.seconds).toBe('0.4 s');
    expect(w.stepsWord).toBe('3 steps');
    expect(m.lengthWords(1, 0.12).stepsWord).toBe('1 step');
  });
});

describe('Flip', () => {
  it('swaps between the last two versions heard', () => {
    let heard = [];
    expect(m.flipTarget(heard)).toBe(null);
    heard = m.heardAfter(heard, 0);
    expect(m.flipTarget(heard)).toBe(null);
    heard = m.heardAfter(heard, 1);
    expect(m.flipTarget(heard)).toBe(0);
    heard = m.heardAfter(heard, m.flipTarget(heard));
    expect(heard).toEqual([1, 0]);
    expect(m.flipTarget(heard)).toBe(1);
  });
  it('keeps only two and never the same one twice', () => {
    let heard = [];
    ['now', 0, 1, 1, 'now'].forEach((k) => { heard = m.heardAfter(heard, k); });
    expect(heard).toEqual([1, 'now']);
  });
  it('shows once the song has two or more versions', () => {
    expect(m.flipShows(0)).toBe(false);
    expect(m.flipShows(1)).toBe(false);
    expect(m.flipShows(2)).toBe(true);
  });
});
