/**
 * Pure-logic scanning of @DiffLink markers in document text.
 *
 * Has no dependency on `vscode` so it can be unit-tested in plain Node.
 *
 * Marker formats (mirrors the IntelliJ plugin):
 *   @DiffLink:path/to/file                       (single-target — current file vs. path)
 *   @DiffLink:source/path, destination/path      (explicit two-file compare)
 *
 * Trailing block-comment terminators ("* /" and "-->") are stripped.
 */

export interface ParsedMarker {
    /** Source path as written in the marker, or empty string if not specified. */
    source: string;
    /** Destination path as written in the marker. */
    destination: string;
}

export interface ScannedMarker extends ParsedMarker {
    /** Zero-based line number where the marker was found. */
    line: number;
    /** Column where "@DiffLink" begins on that line. */
    startColumn: number;
    /** Column one past the last character of the matched marker text. */
    endColumn: number;
    /** The full matched text (e.g. "@DiffLink: src/foo.ts, src/bar.ts"). */
    matchedText: string;
}

const MARKER_PATTERN = /@DiffLink:\s*(.+)/i;

/**
 * Languages where we should match markers anywhere on the line, not only inside
 * comments. Matches the IDEA plugin's behavior for plain text and Markdown.
 */
const TEXTUAL_LANGUAGES = new Set<string>([
    'plaintext',
    'markdown',
    'mdx',
    'rst',
    'asciidoc',
    'txt',
]);

/**
 * Returns true if `prefix` (the text on the line before "@DiffLink:") looks like
 * the start of a comment in some common language. Used as a cheap stand-in for
 * IntelliJ's PsiComment-aware filtering.
 */
function looksLikeCommentPrefix(prefix: string): boolean {
    const trimmed = prefix.trimEnd();
    if (trimmed.length === 0) {
        // Empty prefix: the line starts with @DiffLink: — accept (could be a plain
        // marker line in any file).
        return true;
    }
    // Strip leading whitespace too.
    const inner = trimmed.replace(/^\s+/, '');

    // Common single-line comment openers: //, #, ;, --, ', %, REM
    // Block-comment openers/continuations: /*, *, <!--, <%--, ///
    // The check is intentionally loose: as long as the prefix consists of comment
    // markers and incidental whitespace/punctuation, accept it.
    const commentOpeners = [
        '//',
        '///',
        '#',
        ';',
        '--',
        "'",
        '%',
        'REM ',
        '/*',
        '*',
        '<!--',
        '<%--',
    ];
    for (const opener of commentOpeners) {
        if (inner.endsWith(opener) || inner === opener) {
            return true;
        }
        // Allow patterns like " * @DiffLink:" inside a /* ... */ block.
        if (opener === '*' && /^[\s*]*\*\s*$/.test(inner)) {
            return true;
        }
    }
    // Also accept lines that are just whitespace followed by a comment opener at
    // the very start (covers e.g. "   // ").
    return false;
}

export function parseMarkerContent(rawContent: string): ParsedMarker {
    // Strip trailing block-comment terminators: "*/" (C-style) and "-->" (HTML/XML).
    let content = rawContent.trimEnd();
    if (content.endsWith('*/')) {
        content = content.slice(0, -2).trimEnd();
    }
    if (content.endsWith('-->')) {
        content = content.slice(0, -3).trim();
    } else {
        content = content.trim();
    }

    const parts = content.split(',', 2).map((p) => p.trim());
    const second = parts[1] && parts[1].length > 0 ? parts[1] : undefined;

    if (second !== undefined) {
        return { source: parts[0], destination: second };
    }
    return { source: '', destination: parts[0] };
}

export interface ScanOptions {
    /** VSCode languageId (e.g. 'typescript', 'markdown', 'plaintext'). */
    languageId: string;
    /** If true, restrict matching to comment-looking lines for non-textual languages. */
    commentOnly: boolean;
}

/**
 * Scan an entire document body for @DiffLink markers.
 */
export function scanMarkers(text: string, options: ScanOptions): ScannedMarker[] {
    const lines = text.split(/\r?\n/);
    const isTextual = TEXTUAL_LANGUAGES.has(options.languageId);

    const out: ScannedMarker[] = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // 查找 @DiffLink: 的位置，大小写不敏感
        const idx = line.search(/@difflink:/i);
        if (idx < 0) continue;

        if (!isTextual && options.commentOnly) {
            const prefix = line.slice(0, idx);
            if (!looksLikeCommentPrefix(prefix)) continue;
        }

        const match = MARKER_PATTERN.exec(line.slice(idx));
        if (!match) continue;

        const matchedText = match[0];
        const parsed = parseMarkerContent(match[1]);
        out.push({
            line: i,
            startColumn: idx,
            endColumn: idx + matchedText.length,
            matchedText,
            source: parsed.source,
            destination: parsed.destination,
        });
    }
    return out;
}
