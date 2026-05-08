import { expect } from 'chai';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ComparePathResolver } from '../utils/ComparePathResolver';

describe('ComparePathResolver', () => {
    let tempDir: string;
    let resolver: ComparePathResolver;

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'difflink-resolver-'));
        resolver = new ComparePathResolver();
    });

    afterEach(() => {
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    it('resolves an existing relative path against the workspace root', () => {
        const filePath = path.join(tempDir, 'TestFile.ts');
        fs.writeFileSync(filePath, 'export {};');
        const result = resolver.resolvePath('TestFile.ts', tempDir);
        expect(result.kind).to.equal('success');
        if (result.kind === 'success') {
            expect(path.normalize(result.absolutePath)).to.equal(path.normalize(filePath));
        }
    });

    it('returns an error for a missing relative path', () => {
        const result = resolver.resolvePath('NonExistent.ts', tempDir);
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('File not found');
        }
    });

    it('returns an error for a missing absolute path', () => {
        const result = resolver.resolvePath('/nonexistent/path/File.ts', tempDir);
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('File not found');
            expect(result.message).to.contain('/nonexistent/path/File.ts');
            expect(result.message).to.not.contain('Project root');
        }
    });

    it('rejects directory traversal', () => {
        const result = resolver.resolvePath('/../etc/passwd', tempDir);
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('traversal');
        }
    });

    it('rejects ~ home shorthand', () => {
        const result = resolver.resolvePath('~/secret.txt', tempDir);
        expect(result.kind).to.equal('error');
    });

    it('rejects empty path', () => {
        const result = resolver.resolvePath('', tempDir);
        expect(result.kind).to.equal('error');
    });

    it('rejects http URLs', () => {
        const result = resolver.resolvePath('http://example.com/file.ts', tempDir);
        expect(result.kind).to.equal('error');
    });

    it('rejects file:// URLs', () => {
        const result = resolver.resolvePath('file:///etc/passwd', tempDir);
        expect(result.kind).to.equal('error');
    });

    it('accepts a git revision target', () => {
        const result = resolver.resolvePath('git://HEAD~1', tempDir);
        expect(result.kind).to.equal('git');
        if (result.kind === 'git') {
            expect(result.ref).to.equal('HEAD~1');
        }
    });

    it('rejects an empty git revision target', () => {
        const result = resolver.resolvePath('git://', tempDir);
        expect(result.kind).to.equal('error');
    });

    it('rejects git revision targets containing a colon payload', () => {
        const result = resolver.resolvePath('git://HEAD:path/to/file.ts', tempDir);
        expect(result.kind).to.equal('error');
    });

    it('relative path resolves from workspace root', () => {
        const subdir = path.join(tempDir, 'src');
        fs.mkdirSync(subdir);
        fs.writeFileSync(path.join(subdir, 'Test.ts'), 'export {};');
        const result = resolver.resolvePath('src/Test.ts', tempDir);
        expect(result.kind).to.equal('success');
    });

    it('errors when workspace root is missing for a relative path', () => {
        const result = resolver.resolvePath('Test.ts', undefined);
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('Project root');
        }
    });

    it('trims whitespace before resolving', () => {
        const filePath = path.join(tempDir, 'Test.ts');
        fs.writeFileSync(filePath, 'export {};');
        const a = resolver.resolvePath('  Test.ts  ', tempDir);
        const b = resolver.resolvePath('Test.ts', tempDir);
        expect(a.kind).to.equal(b.kind);
        expect(a.kind).to.equal('success');
    });

    it('errors when path is a directory', () => {
        const result = resolver.resolvePath(tempDir, tempDir);
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('directory');
        }
    });
});
