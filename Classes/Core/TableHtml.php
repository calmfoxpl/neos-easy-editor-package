<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Core;

/**
 * A pasted table, reduced to its structure and the little formatting a cell may carry.
 * The browser already sends tables in this shape; the server does not take its word for it.
 */
final class TableHtml
{
    private const STRUCTURE = ['table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'];
    private const INLINE = ['strong', 'em', 'u', 'sub', 'sup', 'br', 'a'];

    public static function clean(string $html): string
    {
        if (!class_exists(\DOMDocument::class) || stripos($html, '<table') === false) {
            return '';
        }
        $document = new \DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $document->loadHTML(
            '<?xml encoding="utf-8"?><div id="calmfox-easy-editor">' . $html . '</div>',
            LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NONET
        );
        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $table = $document->getElementsByTagName('table')->item(0);
        if (!$table instanceof \DOMElement) {
            return '';
        }
        $result = self::element($table);

        return str_contains($result, '<td') || str_contains($result, '<th') ? $result : '';
    }

    private static function element(\DOMElement $element): string
    {
        $tag = strtolower($element->nodeName);
        $inner = '';
        foreach ($element->childNodes as $child) {
            if ($child instanceof \DOMText) {
                $inner .= htmlspecialchars($child->nodeValue ?? '', ENT_NOQUOTES | ENT_SUBSTITUTE, 'UTF-8');
            } elseif ($child instanceof \DOMElement) {
                $inner .= self::element($child);
            }
        }

        if (in_array($tag, ['script', 'style'], true)) {
            return '';
        }
        if ($tag === 'br') {
            return '<br>';
        }
        if ($tag === 'td' || $tag === 'th') {
            $attributes = '';
            foreach (['colspan', 'rowspan'] as $name) {
                $span = (int)$element->getAttribute($name);
                if ($span > 1 && $span <= 1000) {
                    $attributes .= sprintf(' %s="%d"', $name, $span);
                }
            }

            return '<' . $tag . $attributes . '>' . trim($inner) . '</' . $tag . '>';
        }
        if ($tag === 'a') {
            $href = trim($element->getAttribute('href'));
            if (preg_match('#^(https?://|mailto:|tel:|/|\#|node://|asset://)#i', $href) !== 1) {
                return $inner;
            }

            return '<a href="' . htmlspecialchars($href, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '">' . $inner . '</a>';
        }
        if ($tag === 'b' || $tag === 'i') {
            $tag = $tag === 'b' ? 'strong' : 'em';
        }
        if (in_array($tag, self::STRUCTURE, true) || in_array($tag, self::INLINE, true)) {
            return '<' . $tag . '>' . $inner . '</' . $tag . '>';
        }

        // Anything else (span, p, font, …) gives way to what it contains.
        return $inner;
    }
}
