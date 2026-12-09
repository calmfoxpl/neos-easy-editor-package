<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests\Core;

use Calmfox\EasyEditor\Core\PictureType;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PictureTypeTest extends TestCase
{
    public function testAPictureIsKnownByItsFirstBytes(): void
    {
        self::assertSame(['mediaType' => 'image/png', 'extension' => 'png'], PictureType::of("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"));
        self::assertSame(['mediaType' => 'image/jpeg', 'extension' => 'jpg'], PictureType::of("\xFF\xD8\xFF\xE0\x00\x10JFIF"));
        self::assertSame(['mediaType' => 'image/gif', 'extension' => 'gif'], PictureType::of('GIF89a' . "\x01\x00\x01\x00"));
        self::assertSame(['mediaType' => 'image/gif', 'extension' => 'gif'], PictureType::of('GIF87a' . "\x01\x00\x01\x00"));
        self::assertSame(['mediaType' => 'image/webp', 'extension' => 'webp'], PictureType::of("RIFF\x1a\x00\x00\x00WEBPVP8 "));
    }

    /** What a server calls a picture and is none: a page, a script, a vector drawing that can carry script. */
    public function testEverythingElseIsNoPicture(): void
    {
        self::assertNull(PictureType::of(''));
        self::assertNull(PictureType::of('<!DOCTYPE html><html><body>Sign in</body></html>'));
        self::assertNull(PictureType::of('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'));
        self::assertNull(PictureType::of('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>'));
        self::assertNull(PictureType::of("RIFF\x1a\x00\x00\x00WAVEfmt "));
        self::assertNull(PictureType::of('%PDF-1.7'));
    }

    #[DataProvider('names')]
    public function testAFetchedPictureGetsAUsableFileName(string $url, string $extension, string $expected): void
    {
        self::assertSame($expected, PictureType::fileName($url, $extension));
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function names(): iterable
    {
        yield 'the name it had, with the extension its bytes call for' => ['https://example.org/photos/team.jpeg?size=large', 'jpg', 'team.jpg'];
        yield 'an extension that lied' => ['https://example.org/photos/team.php', 'png', 'team.png'];
        yield 'spaces and other characters' => ['https://example.org/Hala%20sportowa%20(1).JPG', 'jpg', 'Hala-sportowa-1.jpg'];
        yield 'letters outside ASCII' => ['https://example.org/zdj%C4%99cie.png', 'png', 'zdj-cie.png'];
        yield 'no name at all' => ['https://example.org/', 'webp', 'picture.webp'];
        yield 'an address that is all query' => ['https://lh3.googleusercontent.com/?id=abc', 'png', 'picture.png'];
        yield 'a name too long to keep' => ['https://example.org/' . str_repeat('a', 120) . '.png', 'png', 'picture.png'];
        yield 'a name that tries to climb' => ['https://example.org/..%2F..%2Fetc%2Fpasswd', 'gif', 'passwd.gif'];
    }
}
