<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Core;

/**
 * The level a pasted heading gets in the project's heading element.
 */
final class HeadingLevel
{
    /**
     * @param string $level the heading's tag in the document, 'h1' to 'h6'
     * @param array<mixed> $levels the levels the element offers, e.g. ['h2', 'h3', 'h4'];
     *        empty if it takes any
     * @return string $level if the element offers it, otherwise the nearest level it offers
     */
    public static function of(string $level, array $levels): string
    {
        $offered = [];
        foreach ($levels as $candidate) {
            if (is_string($candidate) && preg_match('/^h([1-6])$/', $candidate, $match) === 1) {
                $offered[(int)$match[1]] = $candidate;
            }
        }
        if ($offered === [] || preg_match('/^h([1-6])$/', $level, $match) !== 1) {
            return $level;
        }
        $wanted = (int)$match[1];
        ksort($offered);
        $nearest = null;
        foreach ($offered as $number => $candidate) {
            if ($nearest === null || abs($number - $wanted) < abs($nearest - $wanted)) {
                $nearest = $number;
            }
        }

        return $offered[$nearest];
    }
}
