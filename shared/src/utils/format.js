const vndFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
});

const dateTimePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function extractParts(input) {
  const date = input instanceof Date ? input : new Date(input);
  const parts = {};
  for (const part of dateTimePartsFormatter.formatToParts(date)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }
  return parts;
}

export function formatCurrency(amount) {
  return vndFormatter.format(Number(amount ?? 0));
}

export function formatDateTime(date) {
  const { day, month, year, hour, minute } = extractParts(date);
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

export function formatDate(date) {
  const { day, month, year } = extractParts(date);
  return `${day}/${month}/${year}`;
}
