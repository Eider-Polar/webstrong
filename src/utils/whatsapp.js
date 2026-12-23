/**
 * Abre una conversación de WhatsApp evitando el bug de redirección de wa.me
 * que corrompe emojis de 4 bytes (surrogate pairs) mostrándolos como "" en WhatsApp Web / Desktop.
 */
export function sanitizeWhatsAppText(text = '') {
  return String(text)
    // Eliminar pares subrogados (emojis de 4 bytes U+10000+) y selectores de variación que WhatsApp Web corrompe a ""
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    .replace(/[\u200D\uFE0E\uFE0F]/g, '')
    // Limpiar espacios dobles accidentales al inicio de línea tras remover un emoji
    .replace(/^[ \t]+/gm, '')
    .replace(/ {2,}/g, ' ')
    .trim();
}

export function openWhatsAppMessage(text, phone = '') {
  const cleanText = sanitizeWhatsAppText(text);
  const cleanPhone = String(phone || '').replace(/[^0-9]/g, '');

  const baseUrl = 'https://api.whatsapp.com/send';
  const params = cleanPhone
    ? `?phone=${cleanPhone}&text=${encodeURIComponent(cleanText)}`
    : `?text=${encodeURIComponent(cleanText)}`;

  window.open(`${baseUrl}${params}`, '_blank', 'noopener,noreferrer');
}
