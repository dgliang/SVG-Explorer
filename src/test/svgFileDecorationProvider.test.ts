import * as assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { SvgFileDecorationProvider } from '../svgFileDecorationProvider';

suite('SVG Explorer decorations', () => {
	test('marks an unopened SVG file and skips text files and directories', async () => {
		const folder = await mkdtemp(join(tmpdir(), 'svg-explorer-'));
		const source = new vscode.CancellationTokenSource();
		try {
			await writeFile(join(folder, 'example.svg'), '<svg/>');
			await writeFile(join(folder, 'notes.txt'), '');
			await mkdir(join(folder, 'assets.svg'));

			const provider = new SvgFileDecorationProvider();
			const decorationFor = (name: string) =>
				provider.provideFileDecoration(vscode.Uri.file(join(folder, name)), source.token);
			assert.equal((await decorationFor('example.svg'))?.badge, '[]');
			assert.equal(await decorationFor('notes.txt'), undefined);
			assert.equal(await decorationFor('assets.svg'), undefined);
		} finally {
			source.dispose();
			await rm(folder, { recursive: true, force: true });
		}
	});
});
