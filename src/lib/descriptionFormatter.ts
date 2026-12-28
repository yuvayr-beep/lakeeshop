const HTML_BLOCK_OR_FORMAT_TAG_RE = /<(p|ul|ol|li|h[1-6]|strong|b|br|div)\b/i;
const STRUCTURED_LIST_OR_STRONG_RE = /<(ul|ol|li|strong|h[1-6])\b/i;

export const DESCRIPTION_FORMAT_ALLOWED_USER_IDS = new Set(['38', '39', '41', '42']);

/**
 * Decodes the current user's numeric ID from the stored JWT `accessToken` (`sub` claim).
 */
export function getLoggedInUserId(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  const token = localStorage.getItem('accessToken');
  if (token) {
    try {
      const base64Url = token.split('.')[1];
      if (base64Url) {
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const json = decodeURIComponent(
          atob(base64)
            .split('')
            .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
            .join('')
        );
        const payload = JSON.parse(json);
        const id = payload?.sub ?? payload?.userId ?? payload?.id;
        if (id !== undefined && id !== null && String(id).trim() !== '') {
          return String(id).trim();
        }
      }
    } catch {
      // Ignore malformed token
    }
  }
  const storedId = localStorage.getItem('userId');
  return storedId ? storedId.trim() : undefined;
}

/**
 * Restricts description formatting UI actions to approved user IDs (38, 39, 41, 42).
 */
export function canAccessDescriptionFormatter(userId?: string | number | null): boolean {
  const id = userId !== undefined && userId !== null ? String(userId).trim() : getLoggedInUserId();
  return Boolean(id && DESCRIPTION_FORMAT_ALLOWED_USER_IDS.has(id));
}

// Windows-1252 code points (0x80-0x9F) that differ from Latin-1
const WIN1252_UNICODE_TO_BYTE: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

function charToSingleByte(ch: string): number {
  const code = ch.charCodeAt(0);
  if (code <= 0xff) return code;
  return WIN1252_UNICODE_TO_BYTE[code] ?? -1;
}

function decodeUtf8Bytes(bytes: number[]): string | null {
  const len = bytes.length;
  if (len === 2) {
    const [b0, b1] = bytes;
    if (b0 < 0xc2 || b0 > 0xdf || b1 < 0x80 || b1 > 0xbf) return null;
    return String.fromCodePoint(((b0 & 0x1f) << 6) | (b1 & 0x3f));
  }
  if (len === 3) {
    const [b0, b1, b2] = bytes;
    if (
      b0 < 0xe0 ||
      b0 > 0xef ||
      b1 < 0x80 ||
      b1 > 0xbf ||
      b2 < 0x80 ||
      b2 > 0xbf ||
      (b0 === 0xe0 && b1 < 0xa0) ||
      (b0 === 0xed && b1 >= 0xa0)
    ) {
      return null;
    }
    return String.fromCodePoint(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
  }
  if (len === 4) {
    const [b0, b1, b2, b3] = bytes;
    if (
      b0 < 0xf0 ||
      b0 > 0xf4 ||
      b1 < 0x80 ||
      b1 > 0xbf ||
      b2 < 0x80 ||
      b2 > 0xbf ||
      b3 < 0x80 ||
      b3 > 0xbf ||
      (b0 === 0xf0 && b1 < 0x90) ||
      (b0 === 0xf4 && b1 > 0x8f)
    ) {
      return null;
    }
    return String.fromCodePoint(
      ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)
    );
  }
  return null;
}

function decodeMojibakePass(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const b0 = charToSingleByte(text[i]);
    let seqLen = 0;
    if (b0 >= 0xc2 && b0 <= 0xdf) seqLen = 2;
    else if (b0 >= 0xe0 && b0 <= 0xef) seqLen = 3;
    else if (b0 >= 0xf0 && b0 <= 0xf4) seqLen = 4;

    if (seqLen > 0 && i + seqLen <= text.length) {
      const bytes = [b0];
      let valid = true;
      for (let j = 1; j < seqLen; j++) {
        const bj = charToSingleByte(text[i + j]);
        if (bj < 0x80 || bj > 0xbf) {
          valid = false;
          break;
        }
        bytes.push(bj);
      }
      if (valid) {
        const decoded = decodeUtf8Bytes(bytes);
        if (decoded !== null) {
          out += decoded;
          i += seqLen;
          continue;
        }
      }
    }

    out += text[i];
    i++;
  }
  return out;
}

const KNOWN_GLUED_SECTION_HEADING_RE =
  /([^\s\n])((?:Product\s+Details|Product\s+Specifications|Technical\s+Specifications|Key\s+Features|Specifications|Features|Highlights|Manufacturing,\s*Packaging,?\s*and\s*Import\s+Info|Manufacturing\s*&\s*Packaging\s+Info|Packaging\s*(?:&|and)\s*Import\s+Info|Package\s+Contents|In\s+the\s+Box|Box\s+Contents|Care\s+Instructions|Safety\s+Instructions|Directions\s+for\s+Use|How\s+to\s+Use|About\s+this\s+item)\s*:)(?=\s*•)/gi;

const GENERAL_GLUED_SECTION_HEADING_RE =
  /([a-z0-9.)\]])([A-Z][A-Za-z]+(?:[\s,&/-]+[A-Za-z0-9'()]+){0,7}:)(?=\s*•)/g;

const TITLE_PARAGRAPH_STARTER_RE =
  /([a-z]{2,}|\d[A-Za-z]?|\))(?=(?:The|This|These|Its|Our|Your|A|An|Designed|Crafted|Engineered|Built|Made|Prepare|Experience|Enjoy|Discover|Upgrade|Elevate|Keep|Carry|Organize|Introducing|Featuring|With|Meet|Say|Stay|Get|Make|Transform|Protect|Ideal|Perfect|Redefine|Simplify|Cook|Clean|Brew|Blend)\s+[A-Za-z0-9])/;

const MOJIBAKE_ARTIFACT_RE =
  /Ã¢|â€|â‚¹|Ã—|Â(?=\s|[•°®©™±¼½¾×€₹£¥]|$)|[\uFFFD\u200B\uFEFF\u0080-\u009F]/;

/**
 * Repairs UTF-8 decoded as Windows-1252/Latin-1 mojibake (e.g. `â€¢` -> `•`,
 * `â€“` -> `–`, `â€™` -> `’`, `Â°` -> `°`, `â‚¹` -> `₹`) and strips invisible control junk.
 */
export function repairEncodingMojibake(rawText?: string | null): string {
  if (typeof rawText !== 'string' || !rawText) return '';

  let result = decodeMojibakePass(rawText);
  // Run a second pass for double-encoded strings (e.g. `Ã¢â‚¬Â¢` -> `â€¢` -> `•`)
  if (decodeMojibakePass(result) !== result) {
    result = decodeMojibakePass(result);
  }

  return result
    .replace(/\u00C3\u00D7/g, '×')
    .replace(/\u00C2(?=\s|[•°®©™±¼½¾×€₹£¥]|$)/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B\uFEFF\u00AD\uFFFD]/g, '');
}

export function hasEncodingMojibake(rawText?: string | null): boolean {
  if (typeof rawText !== 'string' || !rawText) return false;
  if (MOJIBAKE_ARTIFACT_RE.test(rawText)) return true;
  return decodeMojibakePass(rawText) !== rawText;
}

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function cleanNullableDescription(value?: string | null): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.replace(/\r\n?/g, '\n').trim();
  if (!trimmed) return '';
  const upper = trimmed
    .replace(/<[^>]*>/g, '')
    .trim()
    .toUpperCase();
  if (upper === 'NULL' || upper === 'UNDEFINED') return '';
  return trimmed;
}

/**
 * Converts HTML markup into clean, multi-line plain text suitable for `longDescription`
 * and Excel export cells (preserving paragraphs, headings, and `•` bullet lines).
 */
export function htmlToFormattedPlainText(rawHtml?: string | null): string {
  const input = cleanNullableDescription(rawHtml);
  if (!input) return '';

  if (!HTML_BLOCK_OR_FORMAT_TAG_RE.test(input)) {
    return normalizePlainDescriptionLines(input);
  }

  let text = input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>[ \t]*\n?/gi, '\n')
    .replace(/<\/ul>|<\/ol>/gi, '\n\n')
    .replace(/<\/p>|<\/div>|<\/h[1-6]>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  text = repairEncodingMojibake(decodeHtmlEntities(text));

  const lines = text.split('\n').map((line) => line.replace(/[ \t]+/g, ' ').trim());

  const collapsed: string[] = [];
  let blankCount = 0;
  for (const line of lines) {
    if (!line) {
      if (collapsed.length > 0 && blankCount === 0) {
        collapsed.push('');
        blankCount = 1;
      }
    } else {
      collapsed.push(line);
      blankCount = 0;
    }
  }

  return normalizePlainDescriptionLines(collapsed.join('\n').trim());
}

/**
 * Normalizes plain text so inline bullets (e.g. "Product details: • A • B")
 * split onto separate `• ` lines cleanly while preserving paragraph breaks.
 */
export function normalizePlainDescriptionLines(rawText?: string | null): string {
  const cleaned = cleanNullableDescription(rawText);
  if (!cleaned) return '';

  // Decode HTML entities & repair mojibake (`â€¢` -> `•`, `&amp;` -> `&`), then split glued headings/titles
  const input = repairEncodingMojibake(decodeHtmlEntities(cleaned))
    .replace(KNOWN_GLUED_SECTION_HEADING_RE, '$1\n\n$2\n')
    .replace(GENERAL_GLUED_SECTION_HEADING_RE, '$1\n\n$2\n')
    .replace(/([.!?])\s*([A-Z][A-Za-z0-9\s,&/'()-]{2,70}:)(?=\s*•)/g, '$1\n\n$2\n');

  const splitLines: string[] = [];
  for (const rawLine of input.split('\n')) {
    const trimmed = rawLine.replace(/[ \t]+/g, ' ').trim();
    if (!trimmed) {
      if (splitLines.length > 0 && splitLines[splitLines.length - 1] !== '') {
        splitLines.push('');
      }
      continue;
    }

    // Split multiple inline `•` bullets on a single line onto individual lines
    if (trimmed.includes('•')) {
      const parts = trimmed.split(/\s*•\s*/);
      const prefix = parts[0]?.trim();
      if (prefix) {
        splitLines.push(prefix);
      }
      for (let i = 1; i < parts.length; i++) {
        const bulletBody = parts[i]?.trim();
        if (bulletBody) {
          splitLines.push(`• ${bulletBody}`);
        }
      }
    } else {
      splitLines.push(trimmed);
    }
  }

  while (splitLines.length > 0 && splitLines[splitLines.length - 1] === '') {
    splitLines.pop();
  }

  // Separate a glued product title from the opening paragraph (e.g. "...RaincoverThe Orchid...")
  if (splitLines.length > 0 && !splitLines[0].includes('•') && !splitLines[0].endsWith(':')) {
    const firstLine = splitLines[0];
    const match = TITLE_PARTER_SAFE_MATCH(firstLine);
    if (match) {
      splitLines.splice(0, 1, match.title, '', match.rest);
    }
  }

  return splitLines.join('\n');
}

function TITLE_PARTER_SAFE_MATCH(line: string): { title: string; rest: string } | null {
  const m = TITLE_PARAGRAPH_STARTER_RE.exec(line);
  if (!m || m.index === undefined) return null;
  const splitIdx = m.index + m[1].length;
  const title = line.slice(0, splitIdx).trim();
  const rest = line.slice(splitIdx).trim();
  if (!title || !rest) return null;
  if (title.length > 140 || /[.!?]/.test(title)) return null;
  if (title.split(/\s+/).length < 2) return null;
  if (rest.split(/\s+/).length < 4 || !rest.includes('.')) return null;
  return { title, rest };
}

function isBulletLine(line: string): boolean {
  return /^(?:•|[-*●▪◦])\s+/.test(line);
}

function stripBulletPrefix(line: string): string {
  return line.replace(/^(?:•|[-*●▪◦])\s+/, '').trim();
}

function isSectionHeadingLine(line: string, nextLine?: string): boolean {
  if (!line || isBulletLine(line)) return false;
  if (line.endsWith(':') && line.length <= 120) return true;
  if (nextLine && isBulletLine(nextLine) && line.length <= 90 && !/[.!?]$/.test(line)) {
    return true;
  }
  return false;
}

/**
 * Converts plain multi-line (or collapsed) product description text into structured HTML matching:
 * `<p><strong>Heading</strong></p>`, `<p>Paragraph</p>`, and `<ul>\n    <li>...</li>\n</ul>`.
 */
export function plainTextToStructuredHtml(rawInput?: string | null): string {
  const cleaned = cleanNullableDescription(rawInput);
  if (!cleaned) return '';

  // Normalize through plain text if input contains messy/inline HTML without real list/strong formatting
  const plain = HTML_BLOCK_OR_FORMAT_TAG_RE.test(cleaned)
    ? htmlToFormattedPlainText(cleaned)
    : normalizePlainDescriptionLines(cleaned);

  if (!plain) return '';

  const lines = plain.split('\n');
  const blocks: string[] = [];

  const nonEmptyLines = lines.filter((l) => l.trim().length > 0);
  const firstNonEmpty = nonEmptyLines[0] || '';
  const shouldBoldFirstTitle =
    nonEmptyLines.length > 1 &&
    firstNonEmpty.length <= 140 &&
    !isBulletLine(firstNonEmpty) &&
    !/[.!?]$/.test(firstNonEmpty);

  let handledFirstNonEmpty = false;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    // Group consecutive bullet lines into <ul>...</ul>
    if (isBulletLine(line)) {
      const listItems: string[] = [];
      while (i < lines.length) {
        const curr = lines[i].trim();
        if (!curr) {
          // Peek ahead: if another bullet immediately follows one blank line inside same list, keep grouping
          const nextNonBlank =
            lines
              .slice(i + 1)
              .find((l) => l.trim().length > 0)
              ?.trim() || '';
          if (isBulletLine(nextNonBlank)) {
            i++;
            continue;
          }
          break;
        }
        if (!isBulletLine(curr)) break;
        const body = stripBulletPrefix(curr);
        if (body) {
          listItems.push(`    <li>${escapeHtmlText(body)}</li>`);
        }
        i++;
      }
      if (listItems.length > 0) {
        blocks.push(`<ul>\n${listItems.join('\n')}\n</ul>`);
      }
      handledFirstNonEmpty = true;
      continue;
    }

    // Peek next non-empty line
    const nextNonEmpty = lines
      .slice(i + 1)
      .find((l) => l.trim().length > 0)
      ?.trim();
    const isTitle = !handledFirstNonEmpty && shouldBoldFirstTitle;
    const isHeading = isTitle || isSectionHeadingLine(line, nextNonEmpty);
    handledFirstNonEmpty = true;

    if (isHeading) {
      blocks.push(`<p><strong>${escapeHtmlText(line)}</strong></p>`);
      i++;
      continue;
    }

    // Collect normal paragraph lines until blank line, bullet, or heading
    const paraLines: string[] = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next) {
        i++;
        break;
      }
      const peekAfter = lines
        .slice(i + 1)
        .find((l) => l.trim().length > 0)
        ?.trim();
      if (isBulletLine(next) || isSectionHeadingLine(next, peekAfter)) {
        break;
      }
      paraLines.push(next);
      i++;
    }

    blocks.push(`<p>${escapeHtmlText(paraLines.join(' '))}</p>`);
  }

  return blocks.join('\n\n');
}

export function isProperlyFormattedHtml(rawHtml?: string | null): boolean {
  const html = cleanNullableDescription(rawHtml);
  if (!html) return false;
  if (!HTML_BLOCK_OR_FORMAT_TAG_RE.test(html)) return false;
  if (hasEncodingMojibake(html)) return false;

  // Unformatted if raw bullet symbols exist outside <li> tags (e.g. `<p>• Brand: impex</p>`)
  const withoutLi = html.replace(/<li\b[^>]*>[\s\S]*?<\/li>/gi, '');
  if (/(?:^|>|\n)\s*[•●▪]\s+/m.test(withoutLi)) {
    return false;
  }

  return STRUCTURED_LIST_OR_STRONG_RE.test(html) || /<p>[\s\S]*<\/p>/i.test(html);
}

/**
 * Checks whether a product needs description conversion, special-character repair,
 * or plain-text line-break repair.
 */
export function needsDescriptionFormatting(
  longDescription?: string | null,
  longDescriptionHtml?: string | null
): boolean {
  const plain = cleanNullableDescription(longDescription);
  const html = cleanNullableDescription(longDescriptionHtml);
  if (!plain && !html) return false;

  if (hasEncodingMojibake(plain) || hasEncodingMojibake(html)) {
    return true;
  }

  // 1. HTML missing or not properly formatted
  if (!html || !isProperlyFormattedHtml(html)) {
    return true;
  }

  // 2. HTML is valid, check if plain description is missing, contains raw tags, or collapsed newlines
  const expectedPlain = htmlToFormattedPlainText(html);
  if (!plain) return Boolean(expectedPlain);
  if (HTML_BLOCK_OR_FORMAT_TAG_RE.test(plain)) return true;

  const expectedLineCount = expectedPlain.split('\n').filter(Boolean).length;
  const currentLineCount = plain.split('\n').filter(Boolean).length;
  if (expectedLineCount > 1 && currentLineCount < expectedLineCount) {
    return true;
  }

  return false;
}

/**
 * Produces both clean structured HTML (`longDescriptionHtml`) and properly formatted
 * multi-line plain text (`longDescription`), and indicates whether anything changed.
 */
export function formatProductDescriptionPair(
  longDescription?: string | null,
  longDescriptionHtml?: string | null
): {
  longDescription: string;
  longDescriptionHtml: string;
  changed: boolean;
} {
  const currentPlain = cleanNullableDescription(longDescription);
  const currentHtml = cleanNullableDescription(longDescriptionHtml);

  if (!currentPlain && !currentHtml) {
    return { longDescription: '', longDescriptionHtml: '', changed: false };
  }

  let nextHtml: string;
  if (currentHtml && isProperlyFormattedHtml(currentHtml)) {
    nextHtml = repairEncodingMojibake(currentHtml);
  } else {
    const source = currentPlain || currentHtml;
    nextHtml = plainTextToStructuredHtml(source);
  }

  const nextPlain = nextHtml
    ? htmlToFormattedPlainText(nextHtml)
    : normalizePlainDescriptionLines(currentPlain);

  const changed = nextHtml !== currentHtml || nextPlain !== currentPlain;

  return {
    longDescription: nextPlain,
    longDescriptionHtml: nextHtml,
    changed,
  };
}
