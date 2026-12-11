import * as vscode from 'vscode';
import { SvgFileDecorationProvider } from './svgFileDecorationProvider';

export function activate(context: vscode.ExtensionContext) {
	context.subscriptions.push(
		vscode.window.registerFileDecorationProvider(new SvgFileDecorationProvider()),
		vscode.commands.registerCommand('svg-explorer.helloWorld', () => {
			vscode.window.showInformationMessage('Hello World from SVG Explorer!');
		})
	);
}
