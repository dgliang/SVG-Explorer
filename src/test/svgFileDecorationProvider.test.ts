import * as assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import { SvgFileDecorationProvider } from '../svgFileDecorationProvider';

suite('SVG Explorer decorations', () => {
	let source: vscode.CancellationTokenSource;
	setup(() => { source = new vscode.CancellationTokenSource(); });
	teardown(() => source.dispose());

	test('skips the metadata lookup for non-SVG names and cancelled requests', async () => {
		const provider = new SvgFileDecorationProvider({
			stat: () => assert.fail('Unexpected metadata lookup')
		});
		const backup = vscode.Uri.file('example.svg.bak');
		assert.equal(await provider.provideFileDecoration(backup, source.token), undefined);
		source.cancel();
		assert.equal(await provider.provideFileDecoration(vscode.Uri.file('logo.svg'), source.token), undefined);
	});

	test('omits a decoration when the request is cancelled during the lookup', async () => {
		const provider = new SvgFileDecorationProvider({
			async stat() {
				source.cancel();
				return { type: vscode.FileType.File, size: 0, ctime: 0, mtime: 0 };
			}
		});
		assert.equal(await provider.provideFileDecoration(vscode.Uri.file('logo.SVG'), source.token), undefined);
		assert.ok(source.token.isCancellationRequested);
	});

	test('omits a file that disappears before the lookup completes', async () => {
		const provider = new SvgFileDecorationProvider({
			async stat(uri) { throw vscode.FileSystemError.FileNotFound(uri); }
		});
		assert.equal(await provider.provideFileDecoration(vscode.Uri.file('gone.svg'), source.token), undefined);
	});

	test('marks an unopened SVG file and skips text files and directories', async () => {
		const folder = await mkdtemp(join(tmpdir(), 'svg-explorer-'));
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
			await rm(folder, { recursive: true, force: true });
		}
	});
});
