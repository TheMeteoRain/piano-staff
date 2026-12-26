// Asks the test backend (backend.mjs) to do something: DO is /reset or
// /other-device?name=…, or /state, which waits until it holds RECORDS
// records.
const url = 'http://localhost:5691' + DO
const ask = () => {
  const answer = http.get(url)
  if (!answer.ok) throw new Error('backend.mjs: ' + answer.status)
  return JSON.parse(answer.body)
}
let got = ask()
if (typeof RECORDS !== 'undefined') {
  const until = Date.now() + 20000
  while (got.records.length < Number(RECORDS) && Date.now() < until) got = ask()
  if (got.records.length < Number(RECORDS))
    throw new Error('only ' + got.records.length + ' records arrived')
}
