import * as vscode from 'vscode';

/**
 * Opens VSCode's built-in diff viewer for the given source and destination URIs.
 * Equivalent to the IntelliJ plugin's CompareActionHandler.navigateToComparison.
 */
// @DiffLink:src/actions/CompareActionHandler.ts
// @DiffLink:git://HEAD:src/actions/CompareActionHandler.ts
export async function showDiff(
    sourceUri: vscode.Uri,
    destinationUri: vscode.Uri,
): Promise<void> {
    try {
        const sourceName = sourceUri.path.split('/').pop() ?? sourceUri.fsPath;
        const destName = destinationUri.path.split('/').pop() ?? destinationUri.fsPath;
        const title = `${sourceName} ↔ ${destName}`;
        await vscode.commands.executeCommand(
            'vscode.diff',
            sourceUri,
            destinationUri,
            title,
        );
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`DiffLink: failed to open comparison: ${message}`);
    }
}
