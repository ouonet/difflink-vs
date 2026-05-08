import * as vscode from 'vscode';
import { ComparePathResolver } from '../utils/ComparePathResolver';
import { scanMarkers } from './MarkerScanner';
import { resolveMarker } from './CompareCodeLensProvider';

/**
 * Maintains gutter icon decorations for visible editors. We re-run scan + resolve
 * on document change / editor switch and apply two decoration types:
 *  - blue diff icon  for resolvable markers (matches IntelliJ's AllIcons.Actions.Diff)
 *  - red error icon  for markers whose path doesn't resolve (AllIcons.General.Error)
 */
export class GutterDecorationManager implements vscode.Disposable {
    private readonly diffDecoration: vscode.TextEditorDecorationType;
    private readonly errorDecoration: vscode.TextEditorDecorationType;
    private readonly disposables: vscode.Disposable[] = [];

    constructor(
        context: vscode.ExtensionContext,
        private readonly resolver: ComparePathResolver,
    ) {
        const diffIcon = vscode.Uri.joinPath(context.extensionUri, 'media', 'gutter-diff.svg');
        const errorIcon = vscode.Uri.joinPath(context.extensionUri, 'media', 'gutter-error.svg');

        this.diffDecoration = vscode.window.createTextEditorDecorationType({
            gutterIconPath: diffIcon,
            gutterIconSize: 'contain',
        });
        this.errorDecoration = vscode.window.createTextEditorDecorationType({
            gutterIconPath: errorIcon,
            gutterIconSize: 'contain',
        });

        this.disposables.push(
            this.diffDecoration,
            this.errorDecoration,
            vscode.window.onDidChangeActiveTextEditor((editor) => {
                if (editor) this.refresh(editor);
            }),
            vscode.window.onDidChangeVisibleTextEditors((editors) => {
                for (const editor of editors) this.refresh(editor);
            }),
            vscode.workspace.onDidChangeTextDocument((event) => {
                for (const editor of vscode.window.visibleTextEditors) {
                    if (editor.document === event.document) this.refresh(editor);
                }
            }),
            vscode.workspace.onDidChangeConfiguration((event) => {
                if (event.affectsConfiguration('difflink')) {
                    this.refreshAll();
                }
            }),
        );

        this.refreshAll();
    }

    refreshAll(): void {
        for (const editor of vscode.window.visibleTextEditors) {
            this.refresh(editor);
        }
    }

    refresh(editor: vscode.TextEditor): void {
        const document = editor.document;
        const commentOnly = vscode.workspace
            .getConfiguration('difflink')
            .get<boolean>('commentOnly', true);

        const markers = scanMarkers(document.getText(), {
            languageId: document.languageId,
            commentOnly,
        });

        const okOptions: vscode.DecorationOptions[] = [];
        const errorOptions: vscode.DecorationOptions[] = [];

        for (const marker of markers) {
            const resolved = resolveMarker(marker, document, this.resolver);
            const range = new vscode.Range(
                marker.line,
                marker.startColumn,
                marker.line,
                marker.endColumn,
            );

            if (resolved.error) {
                errorOptions.push({
                    range,
                    hoverMessage: new vscode.MarkdownString(
                        `**DiffLink error:** ${resolved.error}`,
                    ),
                });
            } else {
                okOptions.push({
                    range,
                    hoverMessage: new vscode.MarkdownString(
                        `Compare \`${resolved.sourceLabel}\` with \`${resolved.destinationLabel}\``,
                    ),
                });
            }
        }

        editor.setDecorations(this.diffDecoration, okOptions);
        editor.setDecorations(this.errorDecoration, errorOptions);
    }

    dispose(): void {
        for (const d of this.disposables) {
            try {
                d.dispose();
            } catch {
                /* noop */
            }
        }
    }
}
