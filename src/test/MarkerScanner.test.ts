import { expect } from 'chai';
import { parseMarkerContent, scanMarkers } from '../markers/MarkerScanner';

describe('parseMarkerContent', () => {
    it('parses a single destination', () => {
        const result = parseMarkerContent('src/main/file.ts');
        expect(result.source).to.equal('');
        expect(result.destination).to.equal('src/main/file.ts');
    });

    it('parses two paths separated by a comma', () => {
        const result = parseMarkerContent('src/v1/file.ts, src/v2/file.ts');
        expect(result.source).to.equal('src/v1/file.ts');
        expect(result.destination).to.equal('src/v2/file.ts');
    });

    it('strips trailing block-comment terminator */', () => {
        const result = parseMarkerContent('src/main/file.ts */');
        expect(result.destination).to.equal('src/main/file.ts');
    });

    it('strips trailing HTML comment terminator -->', () => {
        const result = parseMarkerContent('docs/old.md, docs/new.md -->');
        expect(result.source).to.equal('docs/old.md');
        expect(result.destination).to.equal('docs/new.md');
    });

    it('trims whitespace inside the two-path form', () => {
        const result = parseMarkerContent('  src/file.ts  ,  dst/file.ts  ');
        expect(result.source).to.equal('src/file.ts');
        expect(result.destination).to.equal('dst/file.ts');
    });
});

describe('scanMarkers', () => {
    it('finds a marker in a Java-style line comment', () => {
        const text = 'public class Foo {\n    // @DiffLink: src/Bar.java\n}';
        const markers = scanMarkers(text, { languageId: 'java', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/Bar.java');
        expect(markers[0].line).to.equal(1);
    });

    it('finds a marker inside a /* ... */ block', () => {
        const text = '/* @DiffLink: src/Bar.java */\n';
        const markers = scanMarkers(text, { languageId: 'java', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/Bar.java');
    });

    it('finds a marker inside an HTML comment', () => {
        const text = '<!-- @DiffLink: docs/old.md, docs/new.md -->\n';
        const markers = scanMarkers(text, { languageId: 'html', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].source).to.equal('docs/old.md');
        expect(markers[0].destination).to.equal('docs/new.md');
    });

    it('finds a marker on a Python comment line', () => {
        const text = '# @DiffLink: other.py\n';
        const markers = scanMarkers(text, { languageId: 'python', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
    });

    it('skips a marker that is not in a comment when commentOnly is true', () => {
        const text = 'const x = "@DiffLink: src/Bar.java";\n';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(0);
    });

    it('matches a marker anywhere in a markdown file', () => {
        const text = '# Docs\n@DiffLink: docs/old.md, docs/new.md\nsome content\n';
        const markers = scanMarkers(text, { languageId: 'markdown', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].source).to.equal('docs/old.md');
    });

    it('matches a marker anywhere in a plain-text file', () => {
        const text = 'plain text line\n@DiffLink: a.txt, b.txt\n';
        const markers = scanMarkers(text, { languageId: 'plaintext', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
    });

    it('finds multiple markers across the document', () => {
        const text = [
            '// @DiffLink: a.ts',
            'code',
            '// @DiffLink: b.ts, c.ts',
        ].join('\n');
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(2);
        expect(markers[1].source).to.equal('b.ts');
        expect(markers[1].destination).to.equal('c.ts');
    });

    it('handles extra whitespace after the colon', () => {
        const text = '//   @DiffLink:   src/file.ts\n';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].destination).to.equal('src/file.ts');
    });

    it('records the start and end columns of the matched marker', () => {
        const text = 'abc // @DiffLink: file.ts more\n';
        const markers = scanMarkers(text, { languageId: 'typescript', commentOnly: true });
        expect(markers).to.have.lengthOf(1);
        expect(markers[0].startColumn).to.equal(text.indexOf('@DiffLink:'));
        // End column should point past "@DiffLink: file.ts more" (the regex is greedy on .+)
        expect(markers[0].endColumn).to.be.greaterThan(markers[0].startColumn);
    });

    it('ignores lines without the marker', () => {
        const text = '// regular comment\nprint("hello")\n';
        const markers = scanMarkers(text, { languageId: 'python', commentOnly: true });
        expect(markers).to.have.lengthOf(0);
    });
});
