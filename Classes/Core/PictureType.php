<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Core;

/**
 * What kind of picture a run of bytes is, told from the bytes themselves. A web server's
 * Content-Type and a file's name are claims; the first bytes are the picture.
 *
 * Only formats a browser shows and that cannot carry script are recognised, which leaves
 * SVG out on purpose.
 */
final class PictureType
{
    /**
     * @return array{mediaType: string, extension: string}|null
     */
    public static function of(string $bytes): ?array
    {
        if (str_starts_with($bytes, "\x89PNG\r\n\x1a\n")) {
            return ['mediaType' => 'image/png', 'extension' => 'png'];
        }
        if (str_starts_with($bytes, "\xFF\xD8\xFF")) {
            return ['mediaType' => 'image/jpeg', 'extension' => 'jpg'];
        }
        if (str_starts_with($bytes, 'GIF87a') || str_starts_with($bytes, 'GIF89a')) {
            return ['mediaType' => 'image/gif', 'extension' => 'gif'];
        }
        if (str_starts_with($bytes, 'RIFF') && substr($bytes, 8, 4) === 'WEBP') {
            return ['mediaType' => 'image/webp', 'extension' => 'webp'];
        }

        return null;
    }

    /**
     * A file name for a picture fetched from $url: the name it had there if that is usable,
     * with the extension its bytes call for.
     */
    public static function fileName(string $url, string $extension): string
    {
        $path = (string)parse_url($url, PHP_URL_PATH);
        $name = pathinfo(rawurldecode($path), PATHINFO_FILENAME);
        $name = trim((string)preg_replace('/[^A-Za-z0-9._-]+/', '-', $name), '-.');
        if ($name === '' || strlen($name) > 80) {
            $name = 'picture';
        }

        return $name . '.' . $extension;
    }
}
