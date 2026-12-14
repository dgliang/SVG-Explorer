
import * as assert from 'node:assert/strict';
import {
    mkdtemp,
    readFile,
    rm,
    writeFile
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';

/**
 * Integration tests for the SVG Outline extension.
 *
 * These tests use the real extension activation and the
 * VS Code document symbol command.
 */
suite('SVG Outline Integration', () => {

    let extension: vscode.Extension<unknown> | undefined;
    let tempDirectory = '';

    /**
     * Locate and activate the actual SVG Explorer extension.
     *
     * This verifies the extension running in the test host,
     * rather than manually constructing a provider instance.
     */
    suiteSetup(async () => {
        const candidate = vscode.extensions.all.find(
            item => item.packageJSON.name === 'svg-explorer'
        );

        if (!candidate) {
            throw new Error(
                'SVG Explorer extension was not found in the test host'
            );
        }

        extension = candidate;

        await candidate.activate();

        assert.equal(
            candidate.isActive,
            true,
            'SVG Explorer extension should be activated'
        );
    });

    /**
     * Create an isolated temporary directory for every test.
     */
    setup(async () => {
        tempDirectory = await mkdtemp(
            join(tmpdir(), 'svg-outline-integration-')
        );
    });

    /**
     * Remove temporary files after each test.
     */
    teardown(async () => {
        if (tempDirectory) {
            await rm(tempDirectory, {
                recursive: true,
                force: true
            });
        }
    });

    /**
     * Create a real SVG or other document on disk,
     * then open it through the VS Code API.
     */
    async function openDocument(
        fileName: string,
        content: string
    ): Promise<vscode.TextDocument> {

        const filePath = join(tempDirectory, fileName);

        await writeFile(filePath, content, 'utf8');

        return vscode.workspace.openTextDocument(
            vscode.Uri.file(filePath)
        );
    }

    /**
     * Request document symbols through VS Code's built-in command.
     *
     * This invokes registered DocumentSymbolProvider instances.
     */
    async function getSymbols(
        document: vscode.TextDocument
    ): Promise<vscode.DocumentSymbol[] | undefined> {

        return vscode.commands.executeCommand<
            vscode.DocumentSymbol[] | undefined
        >(
            'vscode.executeDocumentSymbolProvider',
            document.uri
        );
    }

    /**
     * Replace the entire in-memory document using WorkspaceEdit.
     *
     * This does not save the file to disk.
     */
    async function replaceDocumentText(
        document: vscode.TextDocument,
        newContent: string
    ): Promise<void> {

        const edit = new vscode.WorkspaceEdit();

        const fullRange = new vscode.Range(
            document.positionAt(0),
            document.positionAt(document.getText().length)
        );

        edit.replace(
            document.uri,
            fullRange,
            newContent
        );

        const applied = await vscode.workspace.applyEdit(edit);

        assert.equal(
            applied,
            true,
            'WorkspaceEdit should be applied successfully'
        );
    }

    // ---------------------------------------------------------
    // 1. Real extension activation
    // ---------------------------------------------------------

    test('activates the real SVG Explorer extension', () => {

        assert.ok(
            extension,
            'SVG Explorer extension should exist'
        );

        assert.equal(
            extension.isActive,
            true,
            'SVG Explorer extension should be active'
        );
    });

    // ---------------------------------------------------------
    // 2. Real VS Code document symbol command
    // ---------------------------------------------------------

    test('provides nested SVG symbols through the VS Code command', async () => {

        const source = `
<svg xmlns="http://www.w3.org/2000/svg">
    <g id="diagram">
        <g id="groupA">
            <rect id="start"/>
            <circle/>
        </g>
        <g id="groupB">
            <text>SVG</text>
        </g>
    </g>
</svg>`;

        const document = await openDocument(
            'nested.svg',
            source
        );

        const symbols = await getSymbols(document);

        assert.ok(
            symbols,
            'VS Code should return document symbols'
        );

        assert.equal(symbols.length, 1);

        const root = symbols[0];

        assert.equal(root.name, 'svg');

        assert.deepEqual(
            root.children.map(child => child.name),
            ['g#diagram']
        );

        const diagram = root.children[0];

        assert.deepEqual(
            diagram.children.map(child => child.name),
            ['g#groupA', 'g#groupB']
        );

        const groupA = diagram.children[0];

        assert.deepEqual(
            groupA.children.map(child => child.name),
            ['rect#start', 'circle']
        );

        const groupB = diagram.children[1];

        assert.deepEqual(
            groupB.children.map(child => child.name),
            ['text']
        );
    });

    // ---------------------------------------------------------
    // 3. File extension matching
    // ---------------------------------------------------------

    test('recognizes SVG file extensions regardless of case', async () => {

        const supportedFiles = [
            'example.svg',
            'logo.SVG',
            'mixed.SvG'
        ];

        for (const fileName of supportedFiles) {

            const document = await openDocument(
                fileName,
                '<svg><rect id="r1"/></svg>'
            );

            const symbols = await getSymbols(document);

            assert.ok(
                symbols && symbols.length > 0,
                `${fileName} should be recognized as an SVG document`
            );

            assert.equal(
                symbols[0].name,
                'svg',
                `${fileName} should provide an SVG root symbol`
            );
        }
    });

    test('does not provide SVG symbols for non-SVG files', async () => {

        const unsupportedFiles = [
            'notes.txt',
            'example.svg.bak'
        ];

        for (const fileName of unsupportedFiles) {

            const document = await openDocument(
                fileName,
                '<svg><rect id="r1"/></svg>'
            );

            const symbols = await getSymbols(document);

            assert.ok(
                symbols === undefined || symbols.length === 0,
                `${fileName} should not be handled by the SVG provider`
            );
        }
    });

    // ---------------------------------------------------------
    // 4. Unsaved document updates
    // ---------------------------------------------------------

    test('updates SVG symbols after editing without saving', async () => {

        const originalContent =
            '<svg><rect id="before"/></svg>';

        const updatedContent =
            '<svg><rect id="after"/></svg>';

        const document = await openDocument(
            'unsaved-update.svg',
            originalContent
        );

        // Initial symbols.
        const initialSymbols = await getSymbols(document);

        assert.ok(initialSymbols);

        assert.equal(
            initialSymbols[0].children[0].name,
            'rect#before'
        );

        // Keep the original disk content for comparison.
        const originalDiskContent = await readFile(
            document.uri.fsPath,
            'utf8'
        );

        // Modify the editor buffer without saving.
        await replaceDocumentText(
            document,
            updatedContent
        );

        assert.equal(
            document.getText(),
            updatedContent
        );

        assert.equal(
            document.isDirty,
            true,
            'Document should contain unsaved changes'
        );

        // Verify the actual file on disk remains unchanged.
        const currentDiskContent = await readFile(
            document.uri.fsPath,
            'utf8'
        );

        assert.equal(
            currentDiskContent,
            originalDiskContent,
            'The test must not save the modified document'
        );

        // Request symbols again.
        const updatedSymbols = await getSymbols(document);

        assert.ok(updatedSymbols);

        assert.equal(
            updatedSymbols[0].children[0].name,
            'rect#after',
            'Outline should reflect the unsaved editor content'
        );
    });

    // ---------------------------------------------------------
    // 5. Malformed XML and recovery
    // ---------------------------------------------------------

    test('clears symbols for malformed XML and recovers after correction', async () => {

        const document = await openDocument(
            'recovery.svg',
            '<svg><rect id="before"/></svg>'
        );

        // First verify that valid XML produces symbols.
        const initialSymbols = await getSymbols(document);

        assert.ok(initialSymbols);

        assert.equal(
            initialSymbols[0].children[0].name,
            'rect#before'
        );

        // Introduce malformed XML.
        await replaceDocumentText(
            document,
            '<svg><rect id="broken"></svg>'
        );

        const invalidSymbols = await getSymbols(document);

        assert.ok(
            invalidSymbols === undefined || invalidSymbols.length === 0,
            'Malformed XML should temporarily clear the outline'
        );

        // Fix the XML without saving.
        await replaceDocumentText(
            document,
            '<svg><rect id="recovered"/></svg>'
        );

        const recoveredSymbols = await getSymbols(document);

        assert.ok(
            recoveredSymbols,
            'Symbols should be available again after fixing XML'
        );

        assert.equal(
            recoveredSymbols.length,
            1
        );

        assert.equal(
            recoveredSymbols[0].name,
            'svg'
        );

        assert.equal(
            recoveredSymbols[0].children[0].name,
            'rect#recovered'
        );

        assert.equal(
            extension?.isActive,
            true,
            'The extension should remain active after malformed XML'
        );
    });

});
