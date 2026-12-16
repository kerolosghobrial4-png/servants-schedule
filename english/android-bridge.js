/* When the app runs inside the Android app, the phone's own text-to-speech and speech recognition
   are exposed as window.AndroidSpeech. This file makes them look like the normal Web Speech API,
   which Android's built-in web view does not provide. In a normal browser it does nothing. */
(function () {
  'use strict';
  var A = window.AndroidSpeech;
  if (!A) return;
  var seq = 0, utts = {}, recs = {}, voices = [];
  function parseVoices(json) {
    try { return JSON.parse(json || '[]').map(function (v) { return { name: v.name, lang: v.lang, voiceURI: v.name, localService: true, default: false }; }); } catch (e) { return []; }
  }
  function Utterance(text) { this.text = text || ''; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.onstart = this.onend = this.onerror = null; }
  var synth = {
    speaking: false, pending: false, paused: false, onvoiceschanged: null,
    getVoices: function () { return voices; },
    speak: function (u) {
      var id = ++seq; utts[id] = u;
      A.speak(id, String(u.text || ''), String(u.lang || ''), Number(u.rate) || 1, u.voice ? String(u.voice.name) : '');
    },
    cancel: function () {
      A.stopSpeaking();
      Object.keys(utts).forEach(function (id) { var u = utts[id]; delete utts[id]; if (u.onerror) try { u.onerror({ error: 'canceled' }); } catch (e) {} });
    },
    pause: function () {}, resume: function () {},
    addEventListener: function (t, f) { if (t === 'voiceschanged') synth.onvoiceschanged = f; }
  };
  window.__androidTts = function (id, type) {
    var u = utts[id]; if (!u) return;
    if (type === 'start') { synth.speaking = true; if (u.onstart) u.onstart({}); return; }
    delete utts[id]; synth.speaking = false;
    var f = type === 'end' ? u.onend : u.onerror;
    if (f) try { f(type === 'end' ? {} : { error: 'synthesis-failed' }); } catch (e) {}
  };
  window.__androidVoices = function (json) {
    voices = parseVoices(json);
    if (synth.onvoiceschanged) try { synth.onvoiceschanged({}); } catch (e) {}
  };
  voices = parseVoices(A.voices());

  function Recognition() { this.lang = 'en-US'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.onresult = this.onerror = this.onend = this.onstart = null; this._id = 0; }
  Recognition.prototype.start = function () { var id = ++seq; this._id = id; recs[id] = this; A.listen(id, String(this.lang || ''), Math.max(1, this.maxAlternatives | 0)); };
  Recognition.prototype.stop = function () { A.stopListening(this._id); };
  Recognition.prototype.abort = function () { A.abortListening(this._id); };
  window.__androidStt = function (id, type, data) {
    var r = recs[id]; if (!r) return;
    if (type === 'result') {
      var alts = []; try { alts = JSON.parse(data); } catch (e) {}
      var res = alts.map(function (t) { return { transcript: t, confidence: 1 }; }); res.isFinal = true;
      if (r.onresult) try { r.onresult({ results: [res], resultIndex: 0 }); } catch (e) {}
    } else if (type === 'error') { if (r.onerror) try { r.onerror({ error: data }); } catch (e) {} }
    else if (type === 'end') { delete recs[id]; if (r.onend) try { r.onend({}); } catch (e) {} }
  };
  try { Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true }); } catch (e) { window.speechSynthesis = synth; }
  window.SpeechSynthesisUtterance = Utterance;
  window.SpeechRecognition = window.webkitSpeechRecognition = Recognition;
})();
