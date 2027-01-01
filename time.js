// Display whole seconds by default, or hundredths for the playback clocks.
export function formatTime(totalSeconds, precise = false) {
  const sign = totalSeconds < 0 ? '-' : '';
  const units = precise
    ? Math.round(Math.abs(totalSeconds) * 100)
    : Math.floor(Math.abs(totalSeconds));
  const whole = precise ? Math.floor(units / 100) : units;
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = String(whole % 60).padStart(2, '0');
  const fraction = precise ? `.${String(units % 100).padStart(2, '0')}` : '';
  if (hours === 0) return `${sign}${minutes}:${seconds}${fraction}`;
  return `${sign}${hours}:${String(minutes).padStart(2, '0')}:${seconds}${fraction}`;
}

// Accept seconds, minutes:seconds or hours:minutes:seconds, with fractional seconds.
export function parseTime(text) {
  const parts = text.trim().split(':');
  if (parts.length > 3 || parts.some((part, index) =>
    !(index === parts.length - 1 ? /^(?:\d+(?:\.\d+)?|\.\d+)$/ : /^\d+$/).test(part))) {
    return null;
  }
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0);
  return Number.isFinite(seconds) ? seconds : null;
}
