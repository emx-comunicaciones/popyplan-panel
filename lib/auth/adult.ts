/**
 * Mayoría de edad del registro (invariante 8). Misma regla que
 * `users/validators.py::validate_adult` del backend: la fecha de
 * nacimiento tiene que ser **anterior o igual** a «hoy hace 18 años» (un
 * 29 de febrero cuenta como 28). El backend es quien manda; esto solo
 * evita un viaje de ida y vuelta y fija el `max` del campo de fecha.
 */
function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toIso(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Última fecha de nacimiento válida (`YYYY-MM-DD`) para ser mayor de 18 a `today`. */
export function latestAdultBirthDate(today: Date = new Date()): string {
  const year = today.getFullYear() - 18;
  const month = today.getMonth() + 1;
  let day = today.getDate();
  // 29 de febrero sin equivalente 18 años atrás.
  if (month === 2 && day === 29) day = 28;
  return toIso(year, month, day);
}

/** `value` es `YYYY-MM-DD` (formato de `<input type="date">`); vacío o mal formado no es adulto. */
export function isAdultBirthDate(value: string, today: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return value <= latestAdultBirthDate(today);
}
