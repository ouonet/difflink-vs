import * as fs from 'fs';
import * as path from 'path';

/**
 * Resolves and validates file paths from @DiffLink comments.
 *
 * Path resolution rules (mirrors the IntelliJ DiffLink plugin):
 * - Relative path (no leading separator / drive): resolved from the workspace root.
 * - Absolute path (leading "/" on POSIX, or a Windows drive like "C:\"):
 *   used directly as a filesystem path.
 * - Git revision target ("git://HEAD~1"): syntactically parsed here, then
 *   resolved and validated by the VSCode layer against the current document path.
 * - Path traversal (".." / "~") is rejected for filesystem paths.
 * - External URLs ("http", "file://") are rejected.
 *
 * The resolver intentionally has no dependency on `vscode` so it can be unit-tested
 * in plain Node.
 */
export type ResolveResult =
    | { kind: 'success'; absolutePath: string }
    | { kind: 'git'; ref: string }
    | { kind: 'error'; message: string };

export class ComparePathResolver {
    /**
     * @param workspaceRoot Absolute path to the workspace root (or undefined if the
     *                      caller has no open workspace).
     */
    resolvePath(rawPath: string, workspaceRoot: string | undefined): ResolveResult {
        const trimmedPath = rawPath.trim();

        if (trimmedPath.length === 0) {
            return { kind: 'error', message: 'Path cannot be empty' };
        }

        if (trimmedPath.startsWith('git://')) {
            return this.resolveGitRef(trimmedPath);
        }

        if (trimmedPath.includes('..') || trimmedPath.includes('~')) {
            return { kind: 'error', message: 'Path traversal not allowed' };
        }

        if (trimmedPath.startsWith('http') || trimmedPath.startsWith('file://')) {
            return { kind: 'error', message: 'External URLs not allowed' };
        }

        try {
            const absolutePath = this.toAbsolutePath(trimmedPath, workspaceRoot);
            if (absolutePath.kind !== 'success') {
                return absolutePath;
            }

            const resolved = absolutePath.absolutePath;

            let stat: fs.Stats;
            try {
                stat = fs.statSync(resolved);
            } catch {
                return { kind: 'error', message: `File not found: ${resolved}` };
            }

            if (stat.isDirectory()) {
                return {
                    kind: 'error',
                    message: `Path is a directory, not a file: ${resolved}`,
                };
            }

            return { kind: 'success', absolutePath: resolved };
        } catch {
            return { kind: 'error', message: 'Error resolving path: Unknown error' };
        }
    }

    private resolveGitRef(trimmedPath: string): ResolveResult {
        const ref = trimmedPath.slice('git://'.length).trim();
        if (ref.length === 0) {
            return { kind: 'error', message: 'Git ref cannot be empty' };
        }
        // 允许冒号，冒号用于 git show <ref>:<path> 语法
        if (ref.includes('\0') || ref.includes('\n') || ref.includes('\r')) {
            return { kind: 'error', message: 'Invalid git ref' };
        }
        return { kind: 'git', ref };
    }

    private toAbsolutePath(
        trimmedPath: string,
        workspaceRoot: string | undefined,
    ): ResolveResult {
        if (path.isAbsolute(trimmedPath) || /^[a-zA-Z]:[\\/]/.test(trimmedPath)) {
            // POSIX absolute, or Windows drive-letter path — use directly.
            return { kind: 'success', absolutePath: path.normalize(trimmedPath) };
        }
        if (!workspaceRoot) {
            return { kind: 'error', message: 'Project root not found' };
        }
        return {
            kind: 'success',
            absolutePath: path.normalize(path.join(workspaceRoot, trimmedPath)),
        };
    }
}
