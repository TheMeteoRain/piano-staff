// Puts the visitor's system first, and moves the two devices between syncing
// and keeping everything on one. The page is complete without it.
const LATER = {
  android:
    'The Android app comes later. In the browser it works today, offline too.',
  ios: 'The iPhone and iPad app comes later. Until then, open it in Safari and choose Share, then Add to Home Screen.',
}

function system() {
  const ua = navigator.userAgent
  if (/android/i.test(ua)) return 'android'
  // an iPad says it is a Mac, but a Mac has no touch screen
  if (
    /iphone|ipad|ipod/i.test(ua) ||
    (/mac/i.test(ua) && navigator.maxTouchPoints > 1)
  )
    return 'ios'
  if (/mac/i.test(ua)) return 'mac'
  if (/windows/i.test(ua)) return 'windows'
  // a Chromebook runs no AppImage
  return /linux/i.test(ua) && !/cros/i.test(ua) ? 'linux' : undefined
}

const os = system()
const row = document.querySelector(`[data-os="${os}"]`)
if (row) {
  const main = document.getElementById('main')
  const under = document.getElementById('under')
  const download = row.querySelector('a')
  if (download) {
    main.href = download.href
    main.querySelector('svg').replaceWith(download.querySelector('svg'))
    main.querySelector('span').textContent = download.ariaLabel
    under.textContent = row.querySelector('.f').textContent
    if (row.dataset.note)
      under.append(document.createElement('br'), row.dataset.note)
  } else under.textContent = LATER[os]
  row.remove()
}

const ways = document.querySelectorAll('.tabs button')
for (const way of ways)
  way.onclick = () => {
    document.querySelector('.sheet').dataset.way = way.value
    document.querySelector('.dock p').textContent = way.dataset.say
    for (const other of ways) other.ariaPressed = String(other === way)
  }
