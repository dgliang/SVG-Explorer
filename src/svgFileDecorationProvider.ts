import * as vscode from 'vscode';

export class SvgFileDecorationProvider implements vscode.FileDecorationProvider {
	async provideFileDecoration(uri: vscode.Uri, token: vscode.CancellationToken): Promise<vscode.FileDecoration | undefined> {
		if (token.isCancellationRequested || !uri.path.toLowerCase().endsWith('.svg')) {
			return undefined;
		}

		try {
			const { type } = await vscode.workspace.fs.stat(uri);
			if (!token.isCancellationRequested && (type & vscode.FileType.File) !== 0) {
				return new vscode.FileDecoration('[]');
			}
		} catch (error) {
			if (!(error instanceof vscode.FileSystemError)) {
				throw error;
			}
			// The file may have disappeared since Explorer requested its decoration.
		}
		return undefined;
	}
}
