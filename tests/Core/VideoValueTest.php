<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests\Core;

use Calmfox\EasyEditor\Core\VideoValue;
use PHPUnit\Framework\TestCase;

final class VideoValueTest extends TestCase
{
    public function testAVideoIsStoredTheWayTheProjectsElementWantsIt(): void
    {
        self::assertSame('3t--xESnQ3w', VideoValue::of('3t--xESnQ3w', 'id'));
        self::assertSame('https://www.youtube.com/watch?v=3t--xESnQ3w', VideoValue::of('3t--xESnQ3w', 'url'));
        self::assertSame('https://www.youtube.com/embed/3t--xESnQ3w', VideoValue::of('3t--xESnQ3w', 'embedUrl'));
    }

    public function testAnUnknownFormatMeansTheBareId(): void
    {
        self::assertSame('3t--xESnQ3w', VideoValue::of('3t--xESnQ3w', 'somethingElse'));
    }
}
