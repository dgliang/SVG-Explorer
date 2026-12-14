import * as assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { SvgDocumentSymbolProvider } from '../svgDocumentSymbolProvider';

suite('SVG document symbol provider', () => {

    const provider = new SvgDocumentSymbolProvider();

    async function getSymbols(
        content: string
    ): Promise<vscode.DocumentSymbol[]> {

        const document = await vscode.workspace.openTextDocument({
            language: 'xml',
            content
        });

        const cancellation = new vscode.CancellationTokenSource();

        try {
            return provider.provideDocumentSymbols(
                document,
                cancellation.token
            );
        } finally {
            cancellation.dispose();
        }
    }

    test('converts nested SVG elements into hierarchical symbols', async () => {
        const symbols = await getSymbols(
            '<svg><g id="outer"><g id="inner">' +
            '<rect id="r1"/><circle/>' +
            '</g></g></svg>'
        );

        assert.equal(symbols.length, 1);

        const [root] = symbols;
        const [outer] = root.children;
        const [inner] = outer.children;

        assert.equal(root.name, 'svg');
        assert.equal(outer.name, 'g#outer');
        assert.equal(inner.name, 'g#inner');

        assert.deepEqual(
            inner.children.map(child => child.name),
            ['rect#r1', 'circle']
        );

        assert.equal(
            inner.children[0].children.length,
            0
        );
    });

    test('uses tag names with optional IDs', async () => {
        const [root] = await getSymbols(
            '<svg><rect id="r1"/><circle/><text id=""/></svg>'
        );

        assert.deepEqual(
            root.children.map(child => child.name),
            ['rect#r1', 'circle', 'text']
        );
    });

    test('converts element offsets into accurate source ranges', async () => {
        const source =
            '<svg>\n' +
            '  <g id="card">\n' +
            '    <rect id="r1"/>\n' +
            '  </g>\n' +
            '</svg>';

        const document = await vscode.workspace.openTextDocument({
            language: 'xml',
            content: source
        });

        const cancellation = new vscode.CancellationTokenSource();

        try {
            const [root] = provider.provideDocumentSymbols(
                document,
                cancellation.token
            );

            const [group] = root.children;
            const [rect] = group.children;

            assert.equal(
                document.getText(root.range),
                document.getText()
            );

            assert.equal(
                document.getText(rect.range),
                '<rect id="r1"/>'
            );

            assert.equal(
                document.getText(rect.selectionRange),
                'rect'
            );

            assert.equal(
                rect.selectionRange.start.line,
                2
            );

            assert.equal(
                rect.selectionRange.start.character,
                5
            );

            assert.ok(
                rect.range.contains(rect.selectionRange)
            );

            assert.ok(
                group.range.contains(rect.range)
            );

            assert.ok(
                root.range.contains(group.range)
            );

        } finally {
            cancellation.dispose();
        }
    });

    test('returns an empty outline for malformed SVG', async () => {
        const invalidSources = [
            '',
            '<svg><g',
            '<svg><rect></svg>',
            '<svg><rect/></svg'
        ];

        for (const source of invalidSources) {
            const symbols = await getSymbols(source);
            assert.deepEqual(symbols, []);
        }
    });

    test('returns symbols for valid content after a parse failure', async () => {
        const invalid = await getSymbols('<svg><g');
        assert.deepEqual(invalid, []);

        const [root] = await getSymbols(
            '<svg><rect id="recovered"/></svg>'
        );

        assert.equal(
            root.children[0].name,
            'rect#recovered'
        );
    });

    test('skips parsing when the request is already cancelled', async () => {
        let parseCalled = false;

        const cancelledProvider = new SvgDocumentSymbolProvider({
            parse() {
                parseCalled = true;
                return [];
            }
        });

        const document = await vscode.workspace.openTextDocument({
            language: 'xml',
            content: '<svg/>'
        });

        const cancellation = new vscode.CancellationTokenSource();

        try {
            cancellation.cancel();

            const symbols = cancelledProvider.provideDocumentSymbols(
                document,
                cancellation.token
            );

            assert.deepEqual(symbols, []);
            assert.equal(parseCalled, false);

        } finally {
            cancellation.dispose();
        }
    });

    test('does not hide unexpected parser errors', async () => {
        const failingProvider = new SvgDocumentSymbolProvider({
            parse() {
                throw new Error('Unexpected failure');
            }
        });

        const document = await vscode.workspace.openTextDocument({
            language: 'xml',
            content: '<svg/>'
        });

        const cancellation = new vscode.CancellationTokenSource();

        try {
            assert.throws(
                () => failingProvider.provideDocumentSymbols(
                    document,
                    cancellation.token
                ),
                /Unexpected failure/
            );

        } finally {
            cancellation.dispose();
        }
    });
});
