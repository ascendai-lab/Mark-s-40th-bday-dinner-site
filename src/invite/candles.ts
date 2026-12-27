const COUNT = 40;

/** Heights rise and fall like a row of tapers that were not all lit on the same night. */
function height(i: number): number {
  const wave = Math.sin(i * 0.52) * 0.5 + Math.sin(i * 1.37 + 1.2) * 0.32 + Math.sin(i * 2.9) * 0.18;
  return 58 + wave * 26;
}

/** One candle for every year, lit from left to right when the page opens. */
export function lightCandles(row: HTMLElement): void {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < COUNT; i++) {
    const candle = document.createElement('i');
    candle.style.setProperty('--h', `${height(i).toFixed(1)}%`);
    candle.style.setProperty('--lit', `${(350 + i * 42).toFixed(0)}ms`);
    candle.style.setProperty('--beat', `${(1.9 + ((i * 7) % 11) / 9).toFixed(2)}s`);
    candle.append(document.createElement('b'));
    fragment.append(candle);
  }
  row.replaceChildren(fragment);
}
