/**
 * A structural SVG element with its original source ranges.
 *
 * All offsets are zero-based UTF-16 offsets.
 * End offsets are exclusive.
 */
export interface SvgElement {
    readonly tagName: string;
    readonly id?: string;

    readonly startOffset: number;
    readonly endOffset: number;

    readonly nameStartOffset: number;
    readonly nameEndOffset: number;

    readonly children: readonly SvgElement[];
}
