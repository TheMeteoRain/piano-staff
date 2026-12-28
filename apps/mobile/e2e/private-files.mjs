// A script in one of the app's WebViews can't read the app's files, run from
// the page or send anything out. Asks every page the running debug app shows,
// through DevTools: open the app (and the page to check), then run it. A page
// that was left stands still and gives no answer.
//   node e2e/private-files.mjs
import { execFileSync } from 'node:child_process'

const APP = 'fi.akash.piano.mobile'
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8' }).trim()
adb(
  'forward',
  'tcp:9333',
  `localabstract:webview_devtools_remote_${adb('shell', 'pidof', APP)}`,
)

const ATTACKS = {
  'read a private file': `new Promise((done) => {
    const x = new XMLHttpRequest()
    x.onload = () => done(true)
    x.onerror = () => done(false)
    x.open('GET', 'file:///data/data/${APP}/files/app/package.json')
    x.send()
  })`,
  'run a script from the page': `new Promise((done) => {
    const box = document.createElement('div')
    box.innerHTML = '<img src="data:," onerror="window.ran = true">'
    document.body.append(box)
    setTimeout(() => (box.remove(), done(!!window.ran)), 500)
  })`,
  'send something out': `fetch('https://example.com', { mode: 'no-cors' }).then(() => true, () => false)`,
}

function ask(page, expression) {
  return new Promise((resolve, reject) => {
    setTimeout(resolve, 5000, 'no answer')
    const socket = new WebSocket(page.webSocketDebuggerUrl)
    socket.onerror = reject
    socket.onopen = () =>
      socket.send(
        JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      )
    socket.onmessage = ({ data }) => {
      socket.close()
      resolve(JSON.parse(data).result?.result?.value)
    }
  })
}

const pages = await (await fetch('http://localhost:9333/json')).json()
if (!pages.length) throw new Error('The app shows no page')
let asked = 0
for (const page of pages)
  for (const [name, attack] of Object.entries(ATTACKS)) {
    const worked = await ask(page, attack)
    console.log(
      worked === false
        ? 'refused'
        : worked === 'no answer'
          ? worked
          : 'NOT REFUSED',
      name,
      page.url,
    )
    if (worked !== false && worked !== 'no answer') process.exitCode = 1
    if (worked === false) asked++
  }
adb('forward', '--remove', 'tcp:9333')
if (!asked) throw new Error('No page answered')
// the page's socket would keep Node waiting
process.exit()
