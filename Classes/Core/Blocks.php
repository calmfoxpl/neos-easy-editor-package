<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Core;

/**
 * The pieces of a pasted document as the browser reports them, reduced to what the server
 * is prepared to act on. Anything of an unknown kind or the wrong shape is dropped here,
 * so the code that creates content only ever sees well-formed blocks.
 *
 * A block is one of:
 *   ['type' => 'text',  'html' => string]
 *   ['type' => 'image', 'asset' => string, 'alt' => string]   a picture already in the media library
 *   ['type' => 'image', 'url' => string, 'alt' => string]     a picture to fetch from the web
 *   ['type' => 'table', 'html' => string]
 *   ['type' => 'video', 'id' => string]
 *   ['type' => 'heading', 'level' => 'h1'…'h6', 'html' => string]   the title as escaped plain text
 */
final class Blocks
{
    /** More elements than any document needs; a request asking for more is not a document. */
    public const LIMIT = 500;

    /**
     * @param mixed $payload
     * @return list<array<string, string>>
     */
    public static function fromPayload(mixed $payload): array
    {
        if (!is_array($payload)) {
            return [];
        }
        $blocks = [];
        foreach ($payload as $raw) {
            if (count($blocks) >= self::LIMIT) {
                break;
            }
            $block = is_array($raw) ? self::block($raw) : null;
            if ($block !== null) {
                $blocks[] = $block;
            }
        }

        return $blocks;
    }

    /**
     * @param array<mixed> $raw
     * @return array<string, string>|null
     */
    private static function block(array $raw): ?array
    {
        switch ($raw['type'] ?? null) {
            case 'text':
                $html = self::text($raw['html'] ?? null);

                return $html === '' ? null : ['type' => 'text', 'html' => $html];

            case 'image':
                $alt = trim(self::text($raw['alt'] ?? ''));
                $asset = self::text($raw['asset'] ?? '');
                if (preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i', $asset) === 1) {
                    return ['type' => 'image', 'asset' => strtolower($asset), 'alt' => $alt];
                }
                $url = trim(self::text($raw['url'] ?? ''));
                if (preg_match('#^https?://#i', $url) === 1 && strlen($url) <= 2048) {
                    return ['type' => 'image', 'url' => $url, 'alt' => $alt];
                }

                return null;

            case 'table':
                $html = TableHtml::clean(self::text($raw['html'] ?? null));

                return $html === '' ? null : ['type' => 'table', 'html' => $html];

            case 'video':
                $id = self::text($raw['id'] ?? '');

                return preg_match('/^[\w-]{11}$/', $id) === 1 ? ['type' => 'video', 'id' => $id] : null;

            case 'heading':
                $level = self::text($raw['level'] ?? '');
                $title = html_entity_decode(strip_tags(self::text($raw['html'] ?? '')), ENT_QUOTES | ENT_HTML5, 'UTF-8');
                $title = trim((string)preg_replace('/[\s\x{00a0}]+/u', ' ', $title));
                if (preg_match('/^h[1-6]$/', $level) !== 1 || $title === '') {
                    return null;
                }

                return ['type' => 'heading', 'level' => $level, 'html' => htmlspecialchars(mb_substr($title, 0, 500), ENT_QUOTES | ENT_HTML5, 'UTF-8')];
        }

        return null;
    }

    private static function text(mixed $value): string
    {
        return is_string($value) ? $value : '';
    }
}
