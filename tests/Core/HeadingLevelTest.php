<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests\Core;

use Calmfox\EasyEditor\Core\Blocks;
use Calmfox\EasyEditor\Core\HeadingLevel;
use PHPUnit\Framework\TestCase;

final class HeadingLevelTest extends TestCase
{
    public function testALevelTheElementOffersIsKept(): void
    {
        self::assertSame('h3', HeadingLevel::of('h3', ['h2', 'h3', 'h4']));
        self::assertSame('h5', HeadingLevel::of('h5', []));
    }

    public function testAnotherLevelGetsTheNearestOne(): void
    {
        self::assertSame('h2', HeadingLevel::of('h1', ['h2', 'h3', 'h4']));
        self::assertSame('h4', HeadingLevel::of('h6', ['h2', 'h3', 'h4']));
        self::assertSame('h2', HeadingLevel::of('h3', ['h2', 'bogus', 7]));
    }

    public function testAHeadingBlockIsReducedToPlainText(): void
    {
        self::assertSame(
            [['type' => 'heading', 'level' => 'h2', 'html' => 'Tom &amp; Jerry &lt;3']],
            Blocks::fromPayload([
                ['type' => 'heading', 'level' => 'h2', 'html' => ' <b>Tom</b> &amp; Jerry  &lt;3 '],
                ['type' => 'heading', 'level' => 'h7', 'html' => 'Title'],
                ['type' => 'heading', 'level' => 'h2', 'html' => '<br> '],
            ])
        );
    }
}
