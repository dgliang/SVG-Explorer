import * as vscode from 'vscode';
import { SvgFileDecorationProvider } from './svgFileDecorationProvider';
import { SvgDocumentSymbolProvider } from './svgDocumentSymbolProvider';

export function activate(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.window.registerFileDecorationProvider(
            new SvgFileDecorationProvider()
        ),

        vscode.languages.registerDocumentSymbolProvider(
            { pattern: '**/*.[sS][vV][gG]' },
            new SvgDocumentSymbolProvider()
        ),

        vscode.commands.registerCommand('svg-explorer.helloWorld', () => {
            vscode.window.showInformationMessage(
                'Hello World from SVG Explorer!'
            );
        })
    );
}
