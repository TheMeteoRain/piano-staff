// Asks the test keyboard (keyboard.mjs) to do something: DO is /plug,
// /unplug, /play, /down or /up, KEYS the keys' names in any text.
const url = 'http://localhost:5690' + DO
const keys = typeof KEYS === 'undefined' ? '' : KEYS
const answer = http.get(url + '?keys=' + encodeURIComponent(keys))
if (!answer.ok) throw new Error('keyboard.mjs: ' + answer.status + ' ' + answer.body)
