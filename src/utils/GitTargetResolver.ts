import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

export type GitTargetResult =
    | { kind: 'success'; repositoryRoot: string; relativePath: string }
    | { kind: 'error'; message: string };

export function resolveGitTarget(ref: string, documentPath: string): GitTargetResult {
    if (!documentPath) {
        return { kind: 'error', message: 'Git target requires a file-backed document' };
    }

    const normalizedDocumentPath = normalizeFsPath(documentPath);
    const repositoryRoot = findRepositoryRoot(path.dirname(normalizedDocumentPath));
    if (!repositoryRoot) {
        return { kind: 'error', message: 'Git repository not found for current document' };
    }

    const relativePath = toGitRelativePath(repositoryRoot, normalizedDocumentPath);
    if (!relativePath) {
        return { kind: 'error', message: 'Current document is outside the git repository' };
    }

    // Handle colon syntax (e.g., "HEAD:src/path/to/file.ts")
    const colonIndex = ref.indexOf(':');
    if (colonIndex >= 0) {
        const refPart = ref.substring(0, colonIndex);
        const filePart = ref.substring(colonIndex + 1);

        // Verify the ref itself exists
        if (!gitObjectExists(repositoryRoot, `${refPart}^{commit}`)) {
            return { kind: 'error', message: `Git ref not found: ${refPart}` };
        }

        // Verify the complete ref:path exists
        if (!gitObjectExists(repositoryRoot, `${refPart}:${filePart}`)) {
            return {
                kind: 'error',
                message: `File not found at git ref: ${ref}`,
            };
        }

        // Extract and validate the path from the colon syntax
        const pathFromRef = toGitRelativePath(repositoryRoot, path.join(repositoryRoot, filePart));
        if (!pathFromRef) {
            return { kind: 'error', message: `Invalid path in git ref: ${filePart}` };
        }

        return { kind: 'success', repositoryRoot, relativePath: pathFromRef };
    }

    // Original logic for simple refs (e.g., "HEAD", "HEAD~1")
    if (!gitObjectExists(repositoryRoot, `${ref}^{tree}`)) {
        return { kind: 'error', message: `Git ref not found: ${ref}` };
    }

    if (!gitObjectExists(repositoryRoot, `${ref}:${relativePath}`)) {
        return {
            kind: 'error',
            message: `File not found at git ref: ${ref}:${relativePath}`,
        };
    }

    return { kind: 'success', repositoryRoot, relativePath };
}

function findRepositoryRoot(startPath: string): string | undefined {
    try {
        const repositoryRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
            cwd: startPath,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        return normalizeFsPath(repositoryRoot);
    } catch {
        return undefined;
    }
}

function normalizeFsPath(fsPath: string): string {
    try {
        return fs.realpathSync.native(fsPath);
    } catch {
        return path.resolve(fsPath);
    }
}

function toGitRelativePath(repositoryRoot: string, documentPath: string): string | undefined {
    const relativePath = path.relative(repositoryRoot, documentPath);
    if (
        relativePath.length === 0 ||
        relativePath.startsWith('..') ||
        path.isAbsolute(relativePath)
    ) {
        return undefined;
    }
    return relativePath.split(path.sep).join('/');
}

function gitObjectExists(repositoryRoot: string, objectName: string): boolean {
    try {
        execFileSync('git', ['cat-file', '-e', '--end-of-options', objectName], {
            cwd: repositoryRoot,
            stdio: 'ignore',
        });
        return true;
    } catch {
        return false;
    }
}