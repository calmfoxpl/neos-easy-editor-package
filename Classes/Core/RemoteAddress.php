<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Core;

/**
 * Decides which web addresses the server may fetch a picture from.
 *
 * The address comes out of a pasted document, so it is whatever the document's author
 * wrote. A server that fetches it blindly can be pointed at its own network: a database
 * console, a cloud metadata service, localhost. Only plain http(s) on the standard ports,
 * to an address on the public internet, passes.
 */
final class RemoteAddress
{
    /**
     * @return array{scheme: string, host: string, port: int}|null the parts of a URL worth
     *         resolving, or null if it is not an address a picture is fetched from
     */
    public static function parse(string $url): ?array
    {
        if (preg_match('/[\x00-\x20\x7f]/', $url) === 1) {
            return null;
        }
        $parts = parse_url($url);
        if (!is_array($parts) || isset($parts['user']) || isset($parts['pass'])) {
            return null;
        }
        $scheme = strtolower((string)($parts['scheme'] ?? ''));
        $host = strtolower(trim((string)($parts['host'] ?? ''), '[]'));
        if (!in_array($scheme, ['http', 'https'], true) || $host === '') {
            return null;
        }
        $default = $scheme === 'https' ? 443 : 80;
        $port = (int)($parts['port'] ?? $default);
        if ($port !== $default) {
            return null;
        }

        return ['scheme' => $scheme, 'host' => $host, 'port' => $port];
    }

    /**
     * Whether an IP address lies on the public internet: not private, loopback, link-local,
     * carrier-grade NAT, multicast or otherwise reserved.
     */
    public static function isPublic(string $ip): bool
    {
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
            if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false) {
                return false;
            }
            $long = ip2long($ip);

            // 100.64.0.0/10 (carrier-grade NAT), 192.0.0.0/24, 198.18.0.0/15 (benchmarking), 224.0.0.0/4 (multicast)
            return !self::within($long, '100.64.0.0', 10)
                && !self::within($long, '192.0.0.0', 24)
                && !self::within($long, '198.18.0.0', 15)
                && !self::within($long, '224.0.0.0', 4);
        }

        // IPv6 is not fetched from at all: the download is pinned to an IPv4 address.
        return false;
    }

    /**
     * Where a redirect leads: $location as an absolute URL, read relative to $base.
     */
    public static function resolve(string $base, string $location): ?string
    {
        $location = trim($location);
        if ($location === '') {
            return null;
        }
        if (preg_match('#^[a-z][a-z0-9+.-]*://#i', $location) === 1) {
            return $location;
        }
        $parts = parse_url($base);
        if (!is_array($parts) || !isset($parts['scheme'], $parts['host'])) {
            return null;
        }
        $origin = $parts['scheme'] . '://' . $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');
        if (str_starts_with($location, '//')) {
            return $parts['scheme'] . ':' . $location;
        }
        if (str_starts_with($location, '/')) {
            return $origin . $location;
        }
        $directory = preg_replace('#/[^/]*$#', '/', $parts['path'] ?? '/') ?: '/';

        return $origin . $directory . $location;
    }

    private static function within(int|false $long, string $network, int $bits): bool
    {
        if ($long === false) {
            return true;
        }
        $mask = -1 << (32 - $bits);

        return ($long & $mask) === (ip2long($network) & $mask);
    }
}
