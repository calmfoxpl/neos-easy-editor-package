<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests\Core;

use Calmfox\EasyEditor\Core\TableHtml;
use PHPUnit\Framework\TestCase;

final class TableHtmlTest extends TestCase
{
    public function testStructureAndSpansStay(): void
    {
        $html = '<table><thead><tr><th colspan="2">Season</th></tr></thead>'
            . '<tbody><tr><td rowspan="2">Home</td><td>81:74</td></tr><tr><td>90:88</td></tr></tbody></table>';

        self::assertSame($html, TableHtml::clean($html));
    }

    public function testAttributesClassesAndStylesGo(): void
    {
        self::assertSame(
            '<table><tr><td>Kowalski</td><td>21</td></tr></table>',
            TableHtml::clean('<table class="MsoTableGrid" border="1" style="width:100%" onclick="alert(1)"><tr><td width="302" style="color:red" id="x">Kowalski</td><td align="right">21</td></tr></table>')
        );
    }

    public function testCellFormattingIsReducedToTheLittleThatIsAllowed(): void
    {
        self::assertSame(
            '<table><tr><td><strong>Bold</strong> <em>italic</em> <u>under</u> x<sup>2</sup><br>next</td></tr></table>',
            TableHtml::clean('<table><tr><td><p><b>Bold</b> <i>italic</i> <u>under</u> <span style="font-size:20pt">x</span><sup>2</sup><br/>next</p></td></tr></table>')
        );
    }

    public function testScriptsAndStylesAreRemovedWithTheirContent(): void
    {
        self::assertSame(
            '<table><tr><td>safe</td></tr></table>',
            TableHtml::clean('<table><tr><td>safe<script>alert(1)</script><style>td{color:red}</style></td></tr></table>')
        );
    }

    public function testOnlyLinksThatLeadSomewhereSafeStayLinks(): void
    {
        $clean = TableHtml::clean(
            '<table><tr>'
            . '<td><a href="https://example.org/a?b=1&amp;c=2" target="_blank" onclick="x()">web</a></td>'
            . '<td><a href="mailto:office@example.org">mail</a></td>'
            . '<td><a href="node://0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0">page</a></td>'
            . '<td><a href="javascript:alert(1)">script</a></td>'
            . '<td><a href=" data:text/html,x">data</a></td>'
            . '</tr></table>'
        );

        self::assertSame(
            '<table><tr>'
            . '<td><a href="https://example.org/a?b=1&amp;c=2">web</a></td>'
            . '<td><a href="mailto:office@example.org">mail</a></td>'
            . '<td><a href="node://0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0">page</a></td>'
            . '<td>script</td>'
            . '<td>data</td>'
            . '</tr></table>',
            $clean
        );
    }

    public function testTextKeepsItsLettersAndIsEscaped(): void
    {
        self::assertSame(
            '<table><tr><td>Zażółć gęślą jaźń</td><td>a &lt; b &amp; c</td></tr></table>',
            TableHtml::clean('<table><tr><td>Zażółć gęślą jaźń</td><td>a &lt; b &amp; c</td></tr></table>')
        );
    }

    public function testSpansOutOfRangeAreIgnored(): void
    {
        self::assertSame(
            '<table><tr><td>a</td><td>b</td><td>c</td><td colspan="3">d</td></tr></table>',
            TableHtml::clean('<table><tr><td colspan="1">a</td><td colspan="0">b</td><td rowspan="100000">c</td><td colspan="3">d</td></tr></table>')
        );
    }

    public function testWhatIsNoTableIsNothing(): void
    {
        self::assertSame('', TableHtml::clean(''));
        self::assertSame('', TableHtml::clean('<p>A paragraph</p>'));
        self::assertSame('', TableHtml::clean('<table></table>'));
        self::assertSame('', TableHtml::clean('<table><caption>Only a caption</caption></table>'));
    }

    public function testOnlyTheFirstTableIsTaken(): void
    {
        self::assertSame(
            '<table><tr><td>first</td></tr></table>',
            TableHtml::clean('<p>before</p><table><tr><td>first</td></tr></table><table><tr><td>second</td></tr></table>')
        );
    }
}
