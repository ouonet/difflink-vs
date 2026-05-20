import * as path from 'path';
import * as vscode from 'vscode';
import { ComparePathResolver, ResolveResult } from '../utils/ComparePathResolver';
import { resolveGitTarget } from '../utils/GitTargetResolver';
import { scanMarkers, ScannedMarker } from './MarkerScanner';

export const SHOW_DIFF_COMMAND = 'difflink.showDiff';

/**
 * Resolves a marker pair into source + destination URIs (or an error message).
 */
export interface ResolvedMarker {
    marker: ScannedMarker;
    /** Display text for the source side (filename when implicit, raw path otherwise). */
    sourceLabel: string;
    /** Display text for the destination side. */
    destinationLabel: string;
    /** When `error` is undefined, both URIs are present. */
    sourceUri?: vscode.Uri;
    destinationUri?: vscode.Uri;
    error?: string;
}

export function resolveMarker(
    marker: ScannedMarker,
    document: vscode.TextDocument,
    resolver: ComparePathResolver,
): ResolvedMarker {
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);
    const workspaceRoot = workspaceFolder?.uri.fsPath;

    let sourceResult: ResolveResult;
    let sourceLabel: string;
    if (marker.source.length === 0) {
        // Implicit source: the current document.
        sourceResult = { kind: 'success', absolutePath: document.uri.fsPath };
        sourceLabel = document.fileName.split(/[\\/]/).pop() ?? document.fileName;
    } else {
        sourceResult = resolver.resolvePath(marker.source, workspaceRoot);
        sourceLabel = marker.source;
    }

    const destinationResult = resolver.resolvePath(marker.destination, workspaceRoot);
    const destinationLabel = marker.destination;

    if (sourceResult.kind === 'error') {
        return {
            marker,
            sourceLabel,
            destinationLabel,
            error: sourceResult.message,
        };
    }
    if (destinationResult.kind === 'error') {
        return {
            marker,
            sourceLabel,
            destinationLabel,
            error: destinationResult.message,
        };
    }
    const sourceUri = toUri(sourceResult, document.uri);
    if (sourceUri.kind === 'error') {
        return {
            marker,
            sourceLabel,
            destinationLabel,
            error: sourceUri.message,
        };
    }

    const destinationUri = toUri(destinationResult, document.uri);
    if (destinationUri.kind === 'error') {
        return {
            marker,
            sourceLabel,
            destinationLabel,
            error: destinationUri.message,
        };
    }

    return {
        marker,
        sourceLabel,
        destinationLabel,
        sourceUri: sourceUri.uri,
        destinationUri: destinationUri.uri,
    };
}

function toUri(
    result: Exclude<ResolveResult, { kind: 'error' }>,
    documentUri: vscode.Uri,
): { kind: 'success'; uri: vscode.Uri } | { kind: 'error'; message: string } {
    if (result.kind === 'git') {
        if (documentUri.scheme !== 'file') {
            return { kind: 'error', message: 'Git target requires a file-backed document' };
        }

        const gitTarget = resolveGitTarget(result.ref, documentUri.fsPath);
        if (gitTarget.kind === 'error') {
            return gitTarget;
        }

        // Extract only the ref part (before colon, if present)
        // e.g., "HEAD:src/file.ts" -> "HEAD", "HEAD~1" -> "HEAD~1"
        const refPart = result.ref.split(':')[0];
        const targetPath = path.join(gitTarget.repositoryRoot, gitTarget.relativePath);

        return {
            kind: 'success',
            uri: documentUri.with({
                scheme: 'git',
                query: JSON.stringify({
                    path: targetPath,
                    ref: refPart,
                }),
            }),
        };
    }
    return { kind: 'success', uri: vscode.Uri.file(result.absolutePath) };
}

/**
 * Provides a clickable CodeLens above each @DiffLink marker line. CodeLens is
 * VSCode's nearest analogue to IntelliJ's clickable gutter marker.
 */
export class CompareCodeLensProvider implements vscode.CodeLensProvider {
    private readonly _onDidChange = new vscode.EventEmitter<void>();
    readonly onDidChangeCodeLenses = this._onDidChange.event;

    constructor(private readonly resolver: ComparePathResolver) {}

    refresh(): void {
        this._onDidChange.fire();
    }

    provideCodeLenses(
        document: vscode.TextDocument,
        _token: vscode.CancellationToken,
    ): vscode.CodeLens[] {
        const commentOnly = vscode.workspace
            .getConfiguration('difflink')
            .get<boolean>('commentOnly', true);

        const markers = scanMarkers(document.getText(), {
            languageId: document.languageId,
            commentOnly,
        });

        const lenses: vscode.CodeLens[] = [];
        for (const marker of markers) {
            const resolved = resolveMarker(marker, document, this.resolver);
            const range = new vscode.Range(
                marker.line,
                marker.startColumn,
                marker.line,
                marker.endColumn,
            );

            if (resolved.error) {
                lenses.push(
                    new vscode.CodeLens(range, {
                        title: `$(error) DiffLink: ${resolved.error}`,
                        command: '',
                        tooltip: resolved.error,
                    }),
                );
                continue;
            }

            lenses.push(
                new vscode.CodeLens(range, {
                    title: `$(diff) Compare ${resolved.sourceLabel} ↔ ${resolved.destinationLabel}`,
                    command: SHOW_DIFF_COMMAND,
                    tooltip: `Compare ${resolved.sourceLabel} with ${resolved.destinationLabel}`,
                    arguments: [resolved.sourceUri, resolved.destinationUri],
                }),
            );
        }
        return lenses;
    }
}
