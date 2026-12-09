<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Tests;

use PHPUnit\Framework\TestCase;

/**
 * The parts of the package that only meet at runtime inside Neos: the translation ids the
 * script and the classes ask for, the change type the browser sends and the server maps to a
 * class, the script the settings point at. A mistake in any of them is a message that reads
 * "Calmfox.EasyEditor:Main:pasted" or a paste that silently does nothing, and neither shows
 * up until somebody pastes a document. Read from the files, so these tests need no Neos.
 */
final class WiringTest extends TestCase
{
    private const ROOT = __DIR__ . '/..';
    private const SOURCES = self::ROOT . '/Resources/Private/JavaScript/src';
    private const BUNDLE = self::ROOT . '/Resources/Public/JavaScript/Plugin.js';

    public function testEveryTranslationIdInUseExistsInEnglishAndPolish(): void
    {
        $english = $this->units('en');
        $polish = $this->units('pl');
        $used = $this->usedIds();

        self::assertNotEmpty($used);
        foreach ($used as $id) {
            self::assertArrayHasKey($id, $english, sprintf('"%s" is used but missing from en/Main.xlf', $id));
            self::assertArrayHasKey($id, $polish, sprintf('"%s" is used but missing from pl/Main.xlf', $id));
        }
    }

    public function testNothingIsTranslatedThatIsNotUsed(): void
    {
        $used = $this->usedIds();

        foreach (array_keys($this->units('en')) as $id) {
            self::assertContains($id, $used, sprintf('"%s" is in en/Main.xlf but nothing uses it', $id));
        }
    }

    public function testBothLanguagesHaveTheSameUnits(): void
    {
        self::assertSame(array_keys($this->units('en')), array_keys($this->units('pl')));
    }

    public function testPolishIsReallyTranslatedAndKeepsItsPlaceholders(): void
    {
        $english = $this->units('en');

        foreach ($this->units('pl') as $id => $unit) {
            self::assertNotSame('', trim($unit['target']), sprintf('"%s" has no Polish text', $id));
            self::assertSame($english[$id]['source'], $unit['source'], sprintf('"%s" has a different English source in the two files', $id));
            self::assertNotSame($unit['source'], $unit['target'], sprintf('"%s" repeats the English text instead of translating it', $id));
            self::assertSame(self::placeholders($unit['source']), self::placeholders($unit['target']), sprintf('"%s" lost or gained a placeholder', $id));
        }
    }

    /** The script falls back to the English text it carries; it has to be the text of the file. */
    public function testTheScriptsFallbackTextsAreTheEnglishTranslations(): void
    {
        $english = $this->units('en');
        preg_match_all("/translate\\('([\\w.]+)', '((?:[^'\\\\]|\\\\.)*)'/", $this->script(), $matches, PREG_SET_ORDER);

        self::assertNotEmpty($matches);
        foreach ($matches as [, $id, $fallback]) {
            self::assertSame($english[$id]['source'] ?? null, stripslashes($fallback), sprintf('the fallback of "%s" differs from en/Main.xlf', $id));
        }
    }

    /** House style: a sentence with a dash in it is two sentences. */
    public function testNoEmDashInWhatPeopleRead(): void
    {
        $files = array_merge(
            glob(self::ROOT . '/Resources/Private/Translations/*/*.xlf') ?: [],
            glob(self::ROOT . '/*.md') ?: []
        );

        self::assertNotEmpty($files);
        foreach ($files as $file) {
            self::assertStringNotContainsString('—', (string) file_get_contents($file), $file);
        }
    }

    /**
     * The browser sends a change of a type by name; the settings map the name to a class.
     * All three have to agree, or Neos answers the paste with an error.
     */
    public function testTheChangeTypeTheBrowserSendsIsTheOneTheServerKnows(): void
    {
        preg_match("/export const CHANGE_TYPE = '([^']+)'/", $this->script(), $sent);
        self::assertNotEmpty($sent, 'plugin.js no longer exports CHANGE_TYPE');

        preg_match("/^\\s+'" . preg_quote($sent[1], '/') . "': ([\\w\\\\]+)$/m", $this->settings(), $mapped);
        self::assertNotEmpty($mapped, sprintf('Settings.yaml does not map "%s" to a class', $sent[1]));

        $file = self::ROOT . '/Classes/' . str_replace(['Calmfox\\EasyEditor\\', '\\'], ['', '/'], $mapped[1]) . '.php';
        self::assertFileExists($file);

        $class = (string) file_get_contents($file);
        self::assertStringContainsString('extends AbstractChange', $class);
        foreach (['setPropertyName', 'setText', 'setBefore', 'setAfter'] as $setter) {
            self::assertStringContainsString('public function ' . $setter . '(', $class, sprintf('the payload has no setter %s()', $setter));
        }
        foreach (['propertyName', 'text', 'before', 'after'] as $key) {
            self::assertMatchesRegularExpression('/\b' . $key . '\b\s*[:,]/', $this->script(), sprintf('plugin.js sends no "%s"', $key));
        }
    }

    /**
     * The quick menu cuts a text in two with a change of its own. The same three have to
     * agree, or an element added in the middle of a text lands behind all of it.
     */
    public function testTheChangeThatCutsATextIsTheOneTheServerKnows(): void
    {
        preg_match("/export const SPLIT_TYPE = '([^']+)'/", $this->script(), $sent);
        self::assertNotEmpty($sent, 'quickmenu.js no longer exports SPLIT_TYPE');

        preg_match("/^\\s+'" . preg_quote($sent[1], '/') . "': ([\\w\\\\]+)$/m", $this->settings(), $mapped);
        self::assertNotEmpty($mapped, sprintf('Settings.yaml does not map "%s" to a class', $sent[1]));

        $file = self::ROOT . '/Classes/' . str_replace(['Calmfox\\EasyEditor\\', '\\'], ['', '/'], $mapped[1]) . '.php';
        self::assertFileExists($file);

        // The Neos UI's own class for changes that add elements: it reads the two addresses
        // below and renders the new element into the page without reloading it.
        $class = (string) file_get_contents($file);
        self::assertStringContainsString('extends AbstractStructuralChange', $class);
        self::assertStringContainsString('public function getMode()', $class);
        foreach (['setPropertyName', 'setText', 'setRest'] as $setter) {
            self::assertStringContainsString('public function ' . $setter . '(', $class, sprintf('the payload has no setter %s()', $setter));
        }
        foreach (['propertyName', 'text', 'rest', 'siblingDomAddress', 'parentDomAddress'] as $key) {
            self::assertMatchesRegularExpression('/\b' . $key . '\b\s*[:,]/', $this->script(), sprintf('quickmenu.js sends no "%s"', $key));
        }
    }

    /** The settings of the quick menu reach the browser, and each of them is read there. */
    public function testTheQuickMenuIsConfiguredWhereTheScriptLooks(): void
    {
        $settings = $this->settings();
        $script = $this->script();

        self::assertStringContainsString("quickMenu: '\${Configuration.setting(''Calmfox.EasyEditor.quickMenu'')}'", $settings);
        self::assertStringContainsString('configuration.quickMenu', $script);
        foreach (['enabled', 'keystroke', 'slash', 'favourites', 'recent'] as $key) {
            self::assertMatchesRegularExpression('/^      ' . $key . ':/m', $settings, sprintf('Settings.yaml has no default for quickMenu.%s', $key));
            self::assertStringContainsString('settings.' . $key, $script, sprintf('the script does not read quickMenu.%s', $key));
        }

        // Without the setting the script opens the menu with the keystroke the settings ship.
        preg_match("/const DEFAULT_KEYSTROKE = '([^']+)'/", $script, $fallback);
        preg_match("/^      keystroke: '([^']+)'$/m", $settings, $shipped);
        self::assertNotEmpty($fallback);
        self::assertSame($shipped[1] ?? null, $fallback[1]);
    }

    public function testTheScriptTheSettingsPointAtIsShipped(): void
    {
        preg_match("#resource: 'resource://Calmfox\\.EasyEditor/(Public/[\\w/.]+)'#", $this->settings(), $resource);
        self::assertNotEmpty($resource);
        self::assertFileExists(self::ROOT . '/Resources/' . $resource[1]);
        self::assertSame(realpath(self::BUNDLE), realpath(self::ROOT . '/Resources/' . $resource[1]));
    }

    /**
     * The bundle is built from the sources and committed, because a Composer install runs no
     * build. CI rebuilds it and compares; this catches the coarse case without Node.
     */
    public function testTheShippedScriptIsBuiltFromTheseSources(): void
    {
        $bundle = (string) file_get_contents(self::BUNDLE);

        self::assertStringContainsString('Calmfox.EasyEditor:InsertBlocks', $bundle);
        self::assertStringContainsString('CalmfoxEasyPaste', $bundle);
        self::assertStringContainsString('Calmfox.EasyEditor:SplitText', $bundle);
        self::assertStringContainsString('CalmfoxEasyQuickMenu', $bundle);
        self::assertStringContainsString('@Neos:HostPluginAPI', $bundle);
        foreach ($this->usedIds('js') as $id) {
            self::assertStringContainsString($id, $bundle, sprintf('the bundle does not know the message "%s": run npm run build', $id));
        }
    }

    /** The browser reads the mapping of node types from a key the settings have to fill. */
    public function testTheBrowserIsToldTheProjectsNodeTypes(): void
    {
        $settings = $this->settings();

        self::assertMatchesRegularExpression("/frontendConfiguration:\\s+'Calmfox\\.EasyEditor':\\s+blocks: '\\$\\{Configuration\\.setting\\(''Calmfox\\.EasyEditor\\.blocks''\\)\\}'/", $settings);
        self::assertStringContainsString("['Calmfox.EasyEditor']", (string) file_get_contents(self::SOURCES . '/index.js'));
        self::assertMatchesRegularExpression("/autoInclude:\\s+'Calmfox\\.EasyEditor':\\s+- Main/", $settings);
    }

    /** Every kind of content the script and the server know has a place in the settings. */
    public function testEveryKindOfContentHasADefault(): void
    {
        $settings = $this->settings();

        foreach (['text', 'image', 'table', 'video', 'heading'] as $kind) {
            self::assertMatchesRegularExpression('/^      ' . $kind . ':/m', $settings, sprintf('Settings.yaml has no default for "%s"', $kind));
        }
    }

    /** Classes/Core is what the unit tests cover; it stays free of Flow and Neos. */
    public function testTheCoreKnowsNothingAboutNeos(): void
    {
        $files = glob(self::ROOT . '/Classes/Core/*.php') ?: [];

        self::assertNotEmpty($files);
        foreach ($files as $file) {
            self::assertDoesNotMatchRegularExpression('/^use (Neos|Doctrine|Psr)\\\\/m', (string) file_get_contents($file), $file);
        }
    }

    /** @return array<string, array{source: string, target: string}> */
    private function units(string $language): array
    {
        $xml = simplexml_load_file(self::ROOT . "/Resources/Private/Translations/$language/Main.xlf");
        self::assertNotFalse($xml, "$language/Main.xlf is not well-formed");
        $xml->registerXPathNamespace('x', 'urn:oasis:names:tc:xliff:document:1.2');

        $units = [];
        foreach ($xml->xpath('//x:trans-unit') ?: [] as $unit) {
            $units[(string) $unit['id']] = ['source' => (string) $unit->source, 'target' => (string) $unit->target];
        }

        return $units;
    }

    /**
     * @param 'all'|'js' $where
     * @return list<string>
     */
    private function usedIds(string $where = 'all'): array
    {
        preg_match_all("/translate\\('([\\w.]+)'/", $this->script(), $script);
        $ids = $script[1];

        if ('all' === $where) {
            $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(self::ROOT . '/Classes'));
            foreach ($files as $file) {
                if ($file->isFile() && 'php' === $file->getExtension()) {
                    preg_match_all("/translateById\\('([\\w.]+)'/", (string) file_get_contents($file->getPathname()), $class);
                    $ids = array_merge($ids, $class[1]);
                }
            }
        }

        return array_values(array_unique($ids));
    }

    /** @return list<string> */
    private static function placeholders(string $text): array
    {
        preg_match_all('/\{\w+\}/', $text, $matches);
        sort($matches[0]);

        return $matches[0];
    }

    /** Every source file of the script, one after another. */
    private function script(): string
    {
        $files = glob(self::SOURCES . '/*.js') ?: [];
        sort($files);

        return implode("\n", array_map(static fn (string $file): string => (string) file_get_contents($file), $files));
    }

    private function settings(): string
    {
        return (string) file_get_contents(self::ROOT . '/Configuration/Settings.yaml');
    }
}
