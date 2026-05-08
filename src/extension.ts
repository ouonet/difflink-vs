import * as vscode from 'vscode';
import { ComparePathResolver } from './utils/ComparePathResolver';
import {
    CompareCodeLensProvider,
    SHOW_DIFF_COMMAND,
} from './markers/CompareCodeLensProvider';
import { GutterDecorationManager } from './markers/GutterDecorationManager';
import { showDiff } from './actions/CompareActionHandler';

export function activate(context: vscode.ExtensionContext): void {
    const resolver = new ComparePathResolver();
    const codeLensProvider = new CompareCodeLensProvider(resolver);
    const gutterManager = new GutterDecorationManager(context, resolver);

    context.subscriptions.push(
        vscode.languages.registerCodeLensProvider({ scheme: 'file' }, codeLensProvider),
        vscode.commands.registerCommand(
            SHOW_DIFF_COMMAND,
            async (sourceUri?: vscode.Uri, destinationUri?: vscode.Uri) => {
                if (!sourceUri || !destinationUri) {
                    vscode.window.showErrorMessage(
                        'DiffLink: missing source or destination URI.',
                    );
                    return;
                }
                await showDiff(sourceUri, destinationUri);
            },
        ),
        gutterManager,
        // Re-run CodeLens whenever the user edits a document or changes settings,
        // so newly-created target files are picked up without restart.
        vscode.workspace.onDidChangeTextDocument(() => codeLensProvider.refresh()),
        vscode.workspace.onDidCreateFiles(() => codeLensProvider.refresh()),
        vscode.workspace.onDidDeleteFiles(() => codeLensProvider.refresh()),
        vscode.workspace.onDidRenameFiles(() => codeLensProvider.refresh()),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration('difflink')) codeLensProvider.refresh();
        }),
    );
}

export function deactivate(): void {
    /* nothing to clean up — disposables are tracked on the context */
}
