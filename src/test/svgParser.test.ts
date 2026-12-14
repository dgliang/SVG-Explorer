import * as assert from 'node:assert/strict';
import { SvgParser, SvgParseError } from '../svgParser';

suite('SVG parser', () => {
    const parser = new SvgParser();

    test('parses a self-closing SVG root', () => {
        const source = '<svg/>';
        const roots = parser.parse(source);

        assert.equal(roots.length, 1);
        assert.equal(roots[0].tagName, 'svg');
        assert.equal(roots[0].id, undefined);
        assert.deepEqual(roots[0].children, []);

        assert.equal(roots[0].startOffset, 0);
        assert.equal(roots[0].endOffset, source.length);
        assert.equal(roots[0].nameStartOffset, 1);
        assert.equal(roots[0].nameEndOffset, 4);
    });

    test('preserves nested groups and sibling order', () => {
        const source = `
<svg>
    <g id="outer">
        <g id="inner">
            <rect id="r1"/>
            <circle/>
        </g>
        <text>SVG</text>
    </g>
</svg>`;

        const [root] = parser.parse(source);
        const [outer] = root.children;
        const [inner, text] = outer.children;

        assert.equal(root.tagName, 'svg');
        assert.equal(outer.id, 'outer');
        assert.equal(inner.id, 'inner');
        assert.equal(text.tagName, 'text');

        assert.deepEqual(
            inner.children.map(child => child.tagName),
            ['rect', 'circle']
        );
    });

    test('preserves explicit IDs without generating new IDs', () => {
        const [root] = parser.parse(
            '<svg><rect id="r1"/><circle/><text/></svg>'
        );

        assert.equal(root.children[0].id, 'r1');
        assert.equal(root.children[1].id, undefined);
        assert.equal(root.children[2].id, undefined);
    });

    test('preserves SVG elements outside the Phase 1 shape model', () => {
        const [root] = parser.parse(
            '<svg><defs/><path/><polygon/><use/></svg>'
        );

        assert.deepEqual(
            root.children.map(child => child.tagName),
            ['defs', 'path', 'polygon', 'use']
        );
    });

    test('ignores comments and CDATA as structural elements', () => {
        const source = `
<svg>
    <!-- <rect id="fake"/> -->
    <text><![CDATA[<circle/>]]></text>
    <rect id="real"/>
</svg>`;

        const [root] = parser.parse(source);

        assert.deepEqual(
            root.children.map(child => child.tagName),
            ['text', 'rect']
        );

        assert.equal(root.children[1].id, 'real');
        assert.equal(root.children[0].children.length, 0);
    });

    test('handles multiline attributes and quoted characters', () => {
        const source = `<svg>
    <rect
        id='r1'
        data-value="a > b"
    />
</svg>`;

        const [root] = parser.parse(source);
        const [rect] = root.children;

        assert.equal(rect.tagName, 'rect');
        assert.equal(rect.id, 'r1');

        assert.equal(
            source.slice(rect.startOffset, rect.endOffset),
            `<rect
        id='r1'
        data-value="a > b"
    />`
        );
    });

    test('records complete element and tag-name ranges', () => {
        const source =
            '<svg><g id="card"><rect/><text>SVG</text></g></svg>';

        const [root] = parser.parse(source);
        const [group] = root.children;
        const [rect, text] = group.children;

        assert.equal(
            source.slice(root.startOffset, root.endOffset),
            source
        );

        assert.equal(
            source.slice(group.startOffset, group.endOffset),
            '<g id="card"><rect/><text>SVG</text></g>'
        );

        assert.equal(
            source.slice(rect.startOffset, rect.endOffset),
            '<rect/>'
        );

        assert.equal(
            source.slice(text.startOffset, text.endOffset),
            '<text>SVG</text>'
        );

        for (const element of [root, group, rect, text]) {
            assert.equal(
                source.slice(
                    element.nameStartOffset,
                    element.nameEndOffset
                ),
                element.tagName
            );

            assert.ok(
                element.startOffset <= element.nameStartOffset
            );

            assert.ok(
                element.nameEndOffset <= element.endOffset
            );
        }
    });

    test('preserves offsets with CRLF and Unicode text', () => {
        const source =
            '\uFEFF<svg>\r\n' +
            '    <text>示例😀</text>\r\n' +
            '    <rect id="r1"/>\r\n' +
            '</svg>';

        const [root] = parser.parse(source);
        const rect = root.children[1];

        assert.equal(root.startOffset, 1);
        assert.equal(root.endOffset, source.length);

        assert.equal(
            rect.startOffset,
            source.indexOf('<rect')
        );

        assert.equal(
            source.slice(rect.startOffset, rect.endOffset),
            '<rect id="r1"/>'
        );

        assert.equal(
            source.slice(
                rect.nameStartOffset,
                rect.nameEndOffset
            ),
            'rect'
        );
    });

    test('supports SVG namespaces', () => {
        const source =
            '<s:svg xmlns:s="http://www.w3.org/2000/svg">' +
            '<s:rect id="r1"/>' +
            '</s:svg>';

        const [root] = parser.parse(source);

        assert.equal(root.tagName, 's:svg');
        assert.equal(root.children[0].tagName, 's:rect');
        assert.equal(root.children[0].id, 'r1');
    });

    test('rejects empty and malformed XML documents', () => {
        const invalidSources = [
            '',
            '   ',
            '<svg><g',
            '<svg><g></svg>',
            '<svg><rect/></svg',
            '<svg><rect id="r1></rect></svg>',
            '<svg/><svg/>'
        ];

        for (const source of invalidSources) {
            assert.throws(
                () => parser.parse(source),
                SvgParseError,
                `Expected invalid XML: ${source}`
            );
        }
    });

    test('rejects documents without an SVG root', () => {
        assert.throws(
            () => parser.parse('<html/>'),
            SvgParseError
        );
    });

    test('rejects DOCTYPE declarations', () => {
        assert.throws(
            () => parser.parse('<!DOCTYPE svg><svg/>'),
            SvgParseError
        );
    });

    test('can parse valid content after a failed parse', () => {
        assert.throws(
            () => parser.parse('<svg><g'),
            SvgParseError
        );

        const [root] = parser.parse(
            '<svg><rect id="recovered"/></svg>'
        );

        assert.equal(
            root.children[0].id,
            'recovered'
        );
    });
});
