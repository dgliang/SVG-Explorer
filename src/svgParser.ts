import { SaxesParser } from 'saxes';
import { SvgElement } from './svgElement';

/**
 * Indicates that an SVG document cannot be parsed.
 */
export class SvgParseError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SvgParseError';
    }
}

/**
 * Internal mutable representation used while building the tree.
 */
interface MutableSvgElement {
    tagName: string;
    id?: string;
    startOffset: number;
    endOffset: number;
    nameStartOffset: number;
    nameEndOffset: number;
    children: MutableSvgElement[];
}

/**
 * Parses SVG text into a tree without depending on VS Code.
 */
export class SvgParser {
    parse(source: string): readonly SvgElement[] {
        const roots: MutableSvgElement[] = [];
        const stack: MutableSvgElement[] = [];

        const parser = new SaxesParser({
            xmlns: true,
            position: true
        });

        let pendingStartOffset = -1;

        parser.on('error', error => {
            throw new SvgParseError(error.message);
        });

        // DTD processing is outside the scope of the outline.
        parser.on('doctype', () => {
            throw new SvgParseError(
                'DOCTYPE declarations are not supported'
            );
        });

        // The opening tag name is available before its attributes.
        parser.on('opentagstart', tag => {
            pendingStartOffset = source.lastIndexOf(
                '<',
                parser.position - 1
            );

            if (
                pendingStartOffset < 0 ||
                source.slice(
                    pendingStartOffset + 1,
                    pendingStartOffset + 1 + tag.name.length
                ) !== tag.name
            ) {
                throw new SvgParseError(
                    'Cannot determine opening tag position'
                );
            }
        });

        parser.on('opentag', tag => {
            // Only accept an SVG document root.
            if (
                stack.length === 0 &&
                (
                    tag.local !== 'svg' ||
                    (
                        tag.uri !== '' &&
                        tag.uri !== 'http://www.w3.org/2000/svg'
                    )
                )
            ) {
                throw new SvgParseError(
                    'Expected an SVG root element'
                );
            }

            const element: MutableSvgElement = {
                tagName: tag.name,
                id: tag.attributes.id?.value,
                startOffset: pendingStartOffset,
                endOffset: parser.position,
                nameStartOffset: pendingStartOffset + 1,
                nameEndOffset:
                    pendingStartOffset + 1 + tag.name.length,
                children: []
            };

            const parent = stack[stack.length - 1];

            if (parent) {
                parent.children.push(element);
            } else {
                roots.push(element);
            }

            stack.push(element);
        });

        parser.on('closetag', tag => {
            const element = stack.pop();

            if (!element || element.tagName !== tag.name) {
                throw new SvgParseError(
                    'Unexpected closing tag'
                );
            }

            element.endOffset = parser.position;
        });

        parser.write(source).close();

        if (roots.length !== 1 || stack.length !== 0) {
            throw new SvgParseError(
                'Incomplete SVG document'
            );
        }

        return roots;
    }
}
