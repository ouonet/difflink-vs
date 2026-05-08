import * as fs from 'fs';
import * as path from 'path';

/**
 * Resolves and validates file paths from @DiffLink comments.
 *
 * Path resolution rules (mirrors the IntelliJ DiffLink plugin):
 * - Relative path (no leading separator / drive): resolved from the workspace root.
 * - Absolute path (leading "/" on POSIX, or a Windows drive like "C:\"):
 *   used directly as a filesystem path.
 * - Path traversal (".." / "~") is rejected.
 * - External URLs ("http", "file://") are rejected.
 *
 * The resolver intentionally has no dependency on `vscode` so it can be unit-tested
 * in plain Node.
 */
export type ResolveResult =
    | { kind: 'success'; absolutePath: string }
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

        if (trimmedPath.includes('..') || trimmedPath.includes('~')) {
            return { kind: 'error', message: 'Path traversal not allowed' };
        }

        if (trimmedPath.startsWith('http') || trimmedPath.startsWith('file://')) {
            return { kind: 'error', message: 'External URLs not allowed' };
        }

        try {
            const absolutePath = this.toAbsolutePath(trimmedPath, workspaceRoot);
            if (absolutePath.kind === 'error') {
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
