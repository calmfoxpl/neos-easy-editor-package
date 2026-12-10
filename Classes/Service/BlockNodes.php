<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Service;

use Calmfox\EasyEditor\Core\HeadingLevel;
use Calmfox\EasyEditor\Core\VideoValue;
use Calmfox\EasyEditor\Service\Content\GraphContent;
use Calmfox\EasyEditor\Service\Content\LegacyContent;
use Neos\ContentRepositoryRegistry\ContentRepositoryRegistry;
use Neos\Flow\Annotations as Flow;
use Neos\Flow\ObjectManagement\ObjectManagerInterface;
use Neos\Media\Domain\Model\Asset;
use Neos\Media\Domain\Model\ImageInterface;
use Neos\Media\Domain\Repository\AssetRepository;

/**
 * Turns one block of a pasted document into a content element, as the project's
 * `Calmfox.EasyEditor.blocks` setting maps it.
 *
 * @Flow\Scope("singleton")
 */
class BlockNodes
{
    /**
     * @Flow\InjectConfiguration(path="blocks")
     * @var array<string, mixed>
     */
    protected $blocks = [];

    /**
     * @Flow\Inject
     * @var ObjectManagerInterface
     */
    protected $objectManager;

    /**
     * @Flow\Inject
     * @var AssetRepository
     */
    protected $assetRepository;

    /**
     * @Flow\Inject
     * @var RemotePictures
     */
    protected $remotePictures;

    /**
     * The content repository of the installed Neos: the one of Neos 9 if it is there,
     * otherwise the one of Neos 8.
     */
    public function content(): Content
    {
        return $this->objectManager->get(
            class_exists(ContentRepositoryRegistry::class) ? GraphContent::class : LegacyContent::class
        );
    }

    /**
     * The mapping of one kind of content, or null if the project does not use that kind.
     *
     * @param object $node any node of the page that is edited
     * @return array<string, mixed>|null
     */
    public function configurationFor(string $kind, object $node): ?array
    {
        $configuration = $this->blocks[$kind] ?? null;
        if (!is_array($configuration) || empty($configuration['nodeType']) || empty($configuration['property'])) {
            return null;
        }
        if (!$this->content()->hasNodeType($node, (string)$configuration['nodeType'])) {
            return null;
        }

        return $configuration;
    }

    /**
     * Creates the element for $block under $parent, in front of $before, or as the last
     * child if $before is null.
     *
     * @param array<string, string> $block a block as Core\Blocks::fromPayload() returns it
     * @return object|null the new node, or null if the project has no element for this
     *         kind of content, $parent does not take it, or its picture could not be had
     */
    public function create(object $parent, array $block, ?object $before = null): ?object
    {
        $configuration = $this->configurationFor($block['type'], $parent);
        if ($configuration === null) {
            return null;
        }
        $nodeTypeName = (string)$configuration['nodeType'];
        if (!$this->content()->allowsChild($parent, $nodeTypeName)) {
            return null;
        }
        $properties = $this->properties($block, $configuration, $parent);
        if ($properties === null) {
            return null;
        }

        return $this->content()->create($parent, $nodeTypeName, $properties, $before);
    }

    /**
     * @param array<string, string> $block
     * @param array<string, mixed> $configuration
     * @return array<string, mixed>|null
     */
    private function properties(array $block, array $configuration, object $parent): ?array
    {
        $property = (string)$configuration['property'];

        switch ($block['type']) {
            case 'text':
            case 'table':
                return [$property => $block['html']];

            case 'heading':
                $properties = [$property => $block['html']];
                $levelProperty = $configuration['levelProperty'] ?? null;
                if (is_string($levelProperty) && $levelProperty !== '') {
                    $properties[$levelProperty] = HeadingLevel::of($block['level'], (array)($configuration['levels'] ?? []));
                }

                return $properties;

            case 'video':
                return [$property => VideoValue::of($block['id'], (string)($configuration['value'] ?? 'id'))];

            case 'image':
                $image = $this->image($block, $parent, $property);
                if ($image === null) {
                    return null;
                }
                $properties = [$property => $image];
                $alternativeText = $configuration['alternativeTextProperty'] ?? null;
                if (is_string($alternativeText) && $alternativeText !== '' && $block['alt'] !== '') {
                    $properties[$alternativeText] = $block['alt'];
                }

                return $properties;
        }

        return null;
    }

    /**
     * @param array<string, string> $block
     */
    private function image(array $block, object $parent, string $property): ?ImageInterface
    {
        if (isset($block['asset'])) {
            $asset = $this->assetRepository->findByIdentifier($block['asset']);

            return $asset instanceof ImageInterface ? $asset : null;
        }

        $image = $this->remotePictures->fetch($block['url']);
        if ($image instanceof Asset) {
            // The same thing Neos does with a picture uploaded in the inspector.
            $this->content()->assignToSiteAssetCollection($image, $parent, $property);
        }

        return $image;
    }
}
