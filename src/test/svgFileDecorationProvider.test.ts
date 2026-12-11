import * as assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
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

	suite('unopened files in a temporary directory', () => {
		const provider = new SvgFileDecorationProvider();
		let folder: string;
		const decorationFor = (name: string) =>
			provider.provideFileDecoration(vscode.Uri.file(join(folder, name)), source.token);

		setup(async () => { folder = await mkdtemp(join(tmpdir(), 'svg-explorer-')); });
		teardown(async () => { await rm(folder, { recursive: true, force: true }); });

		for (const [name, content, expectedBadge] of [
			['example.svg', '<svg/>', '[]'],
			['empty.svg', '', '[]'],
			['unfinished.svg', '<svg><g', '[]'],
			['logo.SVG', '<svg/>', '[]'],
			['notes.txt', '<svg/>', undefined],
			['example.svg.bak', '<svg/>', undefined]
		] as const) {
			test(`returns ${expectedBadge ?? 'no decoration'} for ${name}`, async () => {
				await writeFile(join(folder, name), content);
				const decoration = await decorationFor(name);
				if (expectedBadge === undefined) {
					assert.equal(decoration, undefined);
				} else {
					assert.equal(decoration?.badge, expectedBadge);
				}
			});
		}

		test('keeps badges on files when parent folders contain SVGs', async () => {
			for (const directory of ['icons', 'assets.svg']) {
				await mkdir(join(folder, directory));
				const child = join(directory, 'dot.svg');
				await writeFile(join(folder, child), '<svg/>');
				const decoration = await decorationFor(child);
				assert.equal(decoration?.badge, '[]');
				assert.ok(!decoration.propagate);
				assert.equal(await decorationFor(directory), undefined);
			}
		});

		test('still decorates an existing SVG after a requested file was deleted', async () => {
			await writeFile(join(folder, 'example.svg'), '<svg/>');
			const gone = join(folder, 'gone.svg');
			await writeFile(gone, '<svg/>');
			await unlink(gone);
			assert.equal(await decorationFor('gone.svg'), undefined);
			assert.equal((await decorationFor('example.svg'))?.badge, '[]');
		});

		test('preserves directory entries and exact bytes on repeated requests', async () => {
			const name = 'original.svg';
			const path = join(folder, name);
			await writeFile(path, '\uFEFF<svg><text>示例</text></svg>\r\n');
			const names = await readdir(folder);
			const bytes = await readFile(path);
			for (let request = 0; request < 2; request++) {
				assert.equal((await decorationFor(name))?.badge, '[]');
				assert.deepEqual(await readdir(folder), names);
				assert.deepEqual(await readFile(path), bytes);
			}
		});
	});
});
