import { expect } from 'chai';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { resolveGitTarget } from '../utils/GitTargetResolver';

describe('GitTargetResolver', () => {
    let tempDir: string;

    beforeEach(function () {
        if (!hasGit()) {
            this.skip();
        }

        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'difflink-git-resolver-'));
        runGit(['init'], tempDir);
        runGit(['config', 'user.name', 'DiffLink Test'], tempDir);
        runGit(['config', 'user.email', 'difflink@example.invalid'], tempDir);

        const srcDir = path.join(tempDir, 'src');
        fs.mkdirSync(srcDir);
        fs.writeFileSync(path.join(srcDir, 'file.ts'), 'export const value = 1;');
        runGit(['add', 'src/file.ts'], tempDir);
        runGit(['commit', '-m', 'initial'], tempDir);

        fs.writeFileSync(path.join(srcDir, 'file.ts'), 'export const value = 2;');
        runGit(['add', 'src/file.ts'], tempDir);
        runGit(['commit', '-m', 'second'], tempDir);
    });

    afterEach(() => {
        if (tempDir) {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    });

    it('resolves a valid git revision for the current document', () => {
        const result = resolveGitTarget('HEAD~1', path.join(tempDir, 'src', 'file.ts'));
        expect(result.kind).to.equal('success');
        if (result.kind === 'success') {
            expect(result.relativePath).to.equal('src/file.ts');
        }
    });

    it('returns an error for an invalid git revision', () => {
        const result = resolveGitTarget('HEAD~99', path.join(tempDir, 'src', 'file.ts'));
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('Git ref not found');
        }
    });

    it('returns an error when the file is missing at the git revision', () => {
        const missingPath = path.join(tempDir, 'src', 'missing.ts');
        fs.writeFileSync(missingPath, 'export {};');

        const result = resolveGitTarget('HEAD~1', missingPath);
        expect(result.kind).to.equal('error');
        if (result.kind === 'error') {
            expect(result.message).to.contain('File not found at git ref');
        }
    });

    it('resolves git revision with colon syntax (e.g., HEAD:src/file.ts)', () => {
        const filePath = path.join(tempDir, 'src', 'file.ts');
        const result = resolveGitTarget('HEAD:src/file.ts', filePath);
        expect(result.kind).to.equal('success');
        if (result.kind === 'success') {
            expect(result.relativePath).to.equal('src/file.ts');
        }
    });

    it('returns error for invalid ref in colon syntax', () => {
        const filePath = path.join(tempDir, 'src', 'file.ts');
        const result = resolveGitTarget('INVALID:src/file.ts', filePath);
        expect(result.kind).to.equal('error');
    });
});

function hasGit(): boolean {
    try {
        execFileSync('git', ['--version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
}

function runGit(args: string[], cwd: string): void {
    execFileSync('git', args, { cwd, stdio: 'ignore' });
}