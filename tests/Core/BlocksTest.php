<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests\Core;

use Calmfox\EasyEditor\Core\Blocks;
use PHPUnit\Framework\TestCase;

final class BlocksTest extends TestCase
{
    private const ASSET = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

    public function testWellFormedBlocksComeThroughInOrder(): void
    {
        $blocks = Blocks::fromPayload([
            ['type' => 'text', 'html' => '<p>One</p>'],
            ['type' => 'image', 'asset' => self::ASSET, 'alt' => ' The team '],
            ['type' => 'image', 'url' => 'https://example.org/a.png'],
            ['type' => 'table', 'html' => '<table><tr><td>1</td></tr></table>'],
            ['type' => 'video', 'id' => '3t--xESnQ3w', 'url' => 'https://www.youtube.com/watch?v=3t--xESnQ3w'],
        ]);

        self::assertSame([
            ['type' => 'text', 'html' => '<p>One</p>'],
            ['type' => 'image', 'asset' => self::ASSET, 'alt' => 'The team'],
            ['type' => 'image', 'url' => 'https://example.org/a.png', 'alt' => ''],
            ['type' => 'table', 'html' => '<table><tr><td>1</td></tr></table>'],
            ['type' => 'video', 'id' => '3t--xESnQ3w'],
        ], $blocks);
    }

    public function testAPayloadThatIsNoListOfBlocksIsEmpty(): void
    {
        self::assertSame([], Blocks::fromPayload(null));
        self::assertSame([], Blocks::fromPayload('<p>text</p>'));
        self::assertSame([], Blocks::fromPayload(['text', 7, null]));
    }

    public function testUnknownKindsAndWrongShapesAreDropped(): void
    {
        self::assertSame([], Blocks::fromPayload([
            [],
            ['type' => 'script', 'html' => '<script>alert(1)</script>'],
            ['type' => 'text'],
            ['type' => 'text', 'html' => ''],
            ['type' => 'text', 'html' => ['<p>nested</p>']],
            ['type' => 'image'],
            ['type' => 'image', 'asset' => 'not-an-identifier'],
            ['type' => 'image', 'asset' => self::ASSET . "' OR 1=1"],
            ['type' => 'image', 'url' => 'javascript:alert(1)'],
            ['type' => 'image', 'url' => 'file:///etc/passwd'],
            ['type' => 'image', 'url' => 'https://example.org/' . str_repeat('a', 2048)],
            ['type' => 'table', 'html' => '<p>no table here</p>'],
            ['type' => 'video', 'id' => 'short'],
            ['type' => 'video', 'id' => '3t--xESnQ3w&autoplay=1'],
            ['type' => 'video', 'id' => 42],
        ]));
    }

    public function testAnAssetIdentifierIsLowerCasedAndWinsOverAnAddress(): void
    {
        self::assertSame(
            [['type' => 'image', 'asset' => self::ASSET, 'alt' => '']],
            Blocks::fromPayload([['type' => 'image', 'asset' => strtoupper(self::ASSET), 'url' => 'https://example.org/a.png']])
        );
    }

    public function testATableIsCleanedOnTheWayIn(): void
    {
        $blocks = Blocks::fromPayload([
            ['type' => 'table', 'html' => '<table class="x" onclick="alert(1)"><tr><td style="color:red">1<script>alert(1)</script></td></tr></table>'],
        ]);

        self::assertSame([['type' => 'table', 'html' => '<table><tr><td>1</td></tr></table>']], $blocks);
    }

    public function testNoDocumentHasMoreBlocksThanTheLimit(): void
    {
        $payload = array_fill(0, Blocks::LIMIT + 100, ['type' => 'text', 'html' => '<p>x</p>']);

        self::assertCount(Blocks::LIMIT, Blocks::fromPayload($payload));
    }
}
