/** An iPad or iPhone, where every browser is Safari underneath. An iPad says
 * it is a Mac, but no Mac has a touch screen. */
export const appleTouch =
  typeof navigator !== 'undefined' &&
  (/iPhone|iPad|iPod/.test(navigator.platform) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
