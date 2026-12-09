<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests\Core;

use Calmfox\EasyEditor\Core\RemoteAddress;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class RemoteAddressTest extends TestCase
{
    public function testPlainWebAddressesOnTheStandardPortsPass(): void
    {
        self::assertSame(['scheme' => 'https', 'host' => 'example.org', 'port' => 443], RemoteAddress::parse('https://Example.org/a/b.png?c=1'));
        self::assertSame(['scheme' => 'http', 'host' => 'example.org', 'port' => 80], RemoteAddress::parse('HTTP://example.org/a.png'));
        self::assertSame(['scheme' => 'https', 'host' => 'example.org', 'port' => 443], RemoteAddress::parse('https://example.org:443/a.png'));
    }

    #[DataProvider('refused')]
    public function testEverythingElseIsRefused(string $url): void
    {
        self::assertNull(RemoteAddress::parse($url));
    }

    /** @return iterable<string, array{string}> */
    public static function refused(): iterable
    {
        yield 'a file on the server' => ['file:///etc/passwd'];
        yield 'another protocol' => ['ftp://example.org/a.png'];
        yield 'gopher, the classic' => ['gopher://127.0.0.1:6379/_FLUSHALL'];
        yield 'no protocol' => ['//example.org/a.png'];
        yield 'no host' => ['https:///a.png'];
        yield 'a service on another port' => ['http://example.org:8080/a.png'];
        yield 'https on the http port' => ['https://example.org:80/a.png'];
        yield 'credentials' => ['https://user:secret@example.org/a.png'];
        yield 'a user name that looks like a host' => ['https://example.org@127.0.0.1/a.png'];
        yield 'a space' => ['https://example.org/a b.png'];
        yield 'a line break' => ["https://example.org/a.png\r\nHost: internal"];
        yield 'nothing' => [''];
    }

    #[DataProvider('addresses')]
    public function testOnlyThePublicInternetIsPublic(string $ip, bool $public): void
    {
        self::assertSame($public, RemoteAddress::isPublic($ip));
    }

    /** @return iterable<string, array{string, bool}> */
    public static function addresses(): iterable
    {
        yield 'a public address' => ['93.184.216.34', true];
        yield 'another public address' => ['8.8.8.8', true];
        yield 'this machine' => ['127.0.0.1', false];
        yield 'this machine, another way' => ['127.8.8.8', false];
        yield 'any address' => ['0.0.0.0', false];
        yield 'private 10/8' => ['10.0.0.5', false];
        yield 'private 172.16/12' => ['172.20.1.1', false];
        yield 'private 192.168/16' => ['192.168.1.10', false];
        yield 'the cloud metadata service' => ['169.254.169.254', false];
        yield 'carrier-grade NAT' => ['100.64.0.1', false];
        yield 'IETF protocol assignments' => ['192.0.0.8', false];
        yield 'benchmarking' => ['198.18.0.1', false];
        yield 'multicast' => ['224.0.0.1', false];
        yield 'reserved' => ['240.0.0.1', false];
        yield 'broadcast' => ['255.255.255.255', false];
        yield 'IPv6 loopback' => ['::1', false];
        yield 'IPv6, public or not' => ['2001:4860:4860::8888', false];
        yield 'IPv4 in IPv6 clothes' => ['::ffff:127.0.0.1', false];
        yield 'a number' => ['2130706433', false];
        yield 'a name' => ['localhost', false];
        yield 'nothing' => ['', false];
    }

    public function testARedirectIsReadRelativeToWhereItCameFrom(): void
    {
        $base = 'https://example.org/photos/2026/team.png?size=large';

        self::assertSame('https://cdn.example.net/team.png', RemoteAddress::resolve($base, 'https://cdn.example.net/team.png'));
        self::assertSame('https://cdn.example.net/team.png', RemoteAddress::resolve($base, '//cdn.example.net/team.png'));
        self::assertSame('https://example.org/files/team.png', RemoteAddress::resolve($base, '/files/team.png'));
        self::assertSame('https://example.org/photos/2026/large/team.png', RemoteAddress::resolve($base, 'large/team.png'));
        self::assertSame('https://example.org/team.png', RemoteAddress::resolve('https://example.org', 'team.png'));
        self::assertNull(RemoteAddress::resolve($base, ''));
        self::assertNull(RemoteAddress::resolve($base, '   '));
    }

    /** A redirect may name anything; where it leads is checked like the first address. */
    public function testARedirectToSomewhereElseIsNotAnAddressToFetch(): void
    {
        $next = RemoteAddress::resolve('https://example.org/a.png', 'file:///etc/passwd');

        self::assertSame('file:///etc/passwd', $next);
        self::assertNull(RemoteAddress::parse((string) $next));
        self::assertNull(RemoteAddress::parse((string) RemoteAddress::resolve('https://example.org/a.png', 'http://127.0.0.1:8080/admin')));
    }
}
