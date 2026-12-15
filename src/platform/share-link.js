// SPDX-License-Identifier: GPL-3.0-or-later
// Share a song as a link (UIX-032): the whole song packed into the part of the app's own address after
// the #, compressed by the browser and never sent to any server. A link read back gives the song as a
// project file would. Versions kept inside the project (UIX-034) are never packed: they leave only when
// the user saves the project file.
//
//   App.platform.shareLink.make(song, base)  -> promise of { ok, link } or { ok: false, error }
//   App.platform.shareLink.read(text)        -> promise of { ok, song } or { ok: false, error, none }
//   App.platform.shareLink.packedIn(text)    -> the packed text of a link or a hash, or '' when there is none
//   App.platform.shareLink.baseAddress(loc)  -> the app's own address, without a hash
'use strict';
(function () {
  var App = window.App = window.App || {};
  var platform = App.platform = App.platform || {};
  var KEY = 's=';

  function toBase64Url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return window.btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function fromBase64Url(text) {
    var b64 = text.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    var bin = window.atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  // Pushes bytes through one of the browser's own compression streams.
  function pipe(bytes, stream) {
    var blob = new window.Blob([bytes]);
    return new window.Response(blob.stream().pipeThrough(stream)).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  }
  function available() { return typeof window.CompressionStream === 'function' && typeof window.DecompressionStream === 'function'; }

  function withoutVersions(song) {
    var out = {};
    Object.keys(song).forEach(function (k) { if (k !== 'versions') out[k] = song[k]; });
    return out;
  }

  function baseAddress(loc) {
    var l = loc || window.location;
    return String(l.href || '').replace(/#.*$/, '');
  }

  function make(song, base) {
    if (!available()) return Promise.resolve({ ok: false, error: 'This browser cannot pack a song into a link.' });
    var file = App.core.writeProject(withoutVersions(song));
    if (!file.ok) return Promise.resolve({ ok: false, error: file.error });
    return pipe(file.bytes, new window.CompressionStream('deflate')).then(function (packed) {
      return { ok: true, link: (base === undefined ? baseAddress() : base) + '#' + KEY + toBase64Url(packed) };
    }, function () { return { ok: false, error: 'The song could not be packed into a link.' }; });
  }

  // What follows "s=" in a pasted link or in a hash; '' when there is none.
  function packedIn(text) {
    var s = String(text || '').trim();
    var hash = s.indexOf('#') === -1 ? s : s.slice(s.indexOf('#') + 1);
    // The link this app writes is #s=; #song= (the word the boards show) is read too.
    var key = hash.indexOf('song=') === 0 ? 'song=' : KEY;
    var at = hash.indexOf(key);
    if (at !== 0 && !(at > 0 && /[&?]/.test(hash.charAt(at - 1)))) return '';
    var rest = hash.slice(at + key.length);
    var end = rest.search(/[&\s]/);
    return end === -1 ? rest : rest.slice(0, end);
  }

  function read(text) {
    var packed = packedIn(text);
    if (!packed) return Promise.resolve({ ok: false, none: true, error: 'There is no song in this link.' });
    if (!available()) return Promise.resolve({ ok: false, error: 'This browser cannot read a song from a link.' });
    var bytes;
    try { bytes = fromBase64Url(packed); } catch { return Promise.resolve({ ok: false, error: 'This link is damaged: it is not a song.' }); }
    return pipe(bytes, new window.DecompressionStream('deflate')).then(function (raw) {
      return App.core.readProjectReady(raw);
    }, function () { return { ok: false, error: 'This link is damaged: it is not a song.' }; }).then(function (r) {
      return r.ok ? { ok: true, song: r.song } : { ok: false, error: r.error };
    });
  }

  platform.shareLink = { make: make, read: read, packedIn: packedIn, baseAddress: baseAddress, available: available };
})();
