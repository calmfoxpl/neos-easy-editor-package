<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Core;

/**
 * A YouTube video in the form a project's video element stores it: some keep the bare
 * id, some the address people watch it at, some the address it is embedded from.
 */
final class VideoValue
{
    public static function of(string $id, string $format): string
    {
        return match ($format) {
            'url' => 'https://www.youtube.com/watch?v=' . $id,
            'embedUrl' => 'https://www.youtube.com/embed/' . $id,
            default => $id,
        };
    }
}
