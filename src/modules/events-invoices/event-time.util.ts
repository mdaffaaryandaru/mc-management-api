export type ParsedEventTimeSlot =
  | { kind: 'EMPTY' }
  | { kind: 'INTERVAL'; startMinutes: number; endMinutes: number }
  | { kind: 'TEXT'; normalized: string };

export function parseEventTimeSlot(
  rawTime?: string | null,
  fallbackDurationMinutes = 60,
): ParsedEventTimeSlot {
  const trimmed = (rawTime ?? '').trim();
  if (!trimmed) {
    return { kind: 'EMPTY' };
  }

  const matches: number[] = [];
  const timeRegex = /\b(24[:.]00|(?:2[0-3]|[01]?\d)[:.][0-5]\d)\b/g;
  let match: RegExpExecArray | null = timeRegex.exec(trimmed);
  while (match !== null) {
    const [hourStr, minStr] = match[1].replace('.', ':').split(':');
    matches.push(Number(hourStr) * 60 + Number(minStr));
    match = timeRegex.exec(trimmed);
  }

  if (matches.length >= 2) {
    const startMinutes = matches[0];
    let endMinutes = matches[1];
    if (endMinutes < startMinutes) {
      endMinutes += 24 * 60;
    } else if (endMinutes === startMinutes) {
      endMinutes = startMinutes + fallbackDurationMinutes;
    }
    return { kind: 'INTERVAL', startMinutes, endMinutes };
  }

  if (matches.length === 1) {
    const startMinutes = matches[0];
    return {
      kind: 'INTERVAL',
      startMinutes,
      endMinutes: startMinutes + fallbackDurationMinutes,
    };
  }

  return {
    kind: 'TEXT',
    normalized: trimmed.toLowerCase().replace(/\s+/g, ' '),
  };
}

export function eventsTimesOverlap(
  timeA?: string | null,
  timeB?: string | null,
  fallbackDurationMinutes = 60,
): boolean {
  const slotA = parseEventTimeSlot(timeA, fallbackDurationMinutes);
  const slotB = parseEventTimeSlot(timeB, fallbackDurationMinutes);

  if (slotA.kind === 'EMPTY' || slotB.kind === 'EMPTY') {
    return true;
  }

  if (slotA.kind === 'INTERVAL' && slotB.kind === 'INTERVAL') {
    return (
      slotA.startMinutes < slotB.endMinutes &&
      slotB.startMinutes < slotA.endMinutes
    );
  }

  const normalizedA = (timeA ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const normalizedB = (timeB ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return normalizedA !== '' && normalizedA === normalizedB;
}
