import * as vscode from 'vscode';
import { SvgElement } from './svgElement';
import { SvgParser, SvgParseError } from './svgParser';

/**
 * Converts parsed SVG elements into VS Code document symbols.
 */
export class SvgDocumentSymbolProvider
    implements vscode.DocumentSymbolProvider {

    constructor(
        private readonly parser: Pick<SvgParser, 'parse'> = new SvgParser()
    ) {}

    provideDocumentSymbols(
        document: vscode.TextDocument,
        token: vscode.CancellationToken
    ): vscode.DocumentSymbol[] {

        if (token.isCancellationRequested) {
            return [];
        }

        try {
            const elements = this.parser.parse(document.getText());

            if (token.isCancellationRequested) {
                return [];
            }

            return elements.map(element =>
                this.toDocumentSymbol(element, document)
            );

        } catch (error) {
            // Invalid or incomplete XML is expected during editing.
            if (error instanceof SvgParseError) {
                return [];
            }

            // Do not silently hide unexpected programming errors.
            throw error;
        }
    }

    private toDocumentSymbol(
        element: SvgElement,
        document: vscode.TextDocument
    ): vscode.DocumentSymbol {

        const name = element.id
            ? `${element.tagName}#${element.id}`
            : element.tagName;

        const range = new vscode.Range(
            document.positionAt(element.startOffset),
            document.positionAt(element.endOffset)
        );

        const selectionRange = new vscode.Range(
            document.positionAt(element.nameStartOffset),
            document.positionAt(element.nameEndOffset)
        );

        const kind = element.children.length > 0
            ? vscode.SymbolKind.Object
            : vscode.SymbolKind.Field;

        const symbol = new vscode.DocumentSymbol(
            name,
            '',
            kind,
            range,
            selectionRange
        );

        symbol.children = element.children.map(child =>
            this.toDocumentSymbol(child, document)
        );

        return symbol;
    }
}
