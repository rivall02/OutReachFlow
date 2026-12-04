/** Preserve line breaks in text nodes without changing tags or attributes. */
export function preserveEmailLineBreaks(html: string): string {
  let result = '';
  let text = '';
  let tag = '';
  let inTag = false;
  let quote = '';
  const flushText = () => {
    result += text.trim() ? text.replace(/\r\n?|\n/g, '<br>') : text;
    text = '';
  };
  for (const char of html) {
    if (!inTag) {
      if (char === '<') { flushText(); inTag = true; tag = char; }
      else text += char;
      continue;
    }
    tag += char;
    if (quote) { if (char === quote) quote = ''; }
    else if (char === '"' || char === "'") quote = char;
    else if (char === '>') { result += tag; tag = ''; inTag = false; }
  }
  result += tag;
  flushText();
  return result;
}
