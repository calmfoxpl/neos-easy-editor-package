<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Service;

use Calmfox\EasyEditor\Core\HeadingLevel;
use Calmfox\EasyEditor\Core\VideoValue;
use Neos\ContentRepository\Domain\Model\NodeInterface;
use Neos\ContentRepository\Domain\Service\NodeServiceInterface;
use Neos\ContentRepository\Domain\Service\NodeTypeManager;
use Neos\Flow\Annotations as Flow;
use Neos\Media\Domain\Model\Asset;
use Neos\Media\Domain\Model\ImageInterface;
use Neos\Media\Domain\Repository\AssetRepository;
use Neos\Neos\Domain\Service\SiteService;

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
     * @var NodeTypeManager
     */
    protected $nodeTypeManager;

    /**
     * @Flow\Inject
     * @var NodeServiceInterface
     */
    protected $nodeService;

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
     * @Flow\Inject
     * @var SiteService
     */
    protected $siteService;

    /**
     * The mapping of one kind of content, or null if the project does not use that kind.
     *
     * @return array<string, mixed>|null
     */
    public function configurationFor(string $kind): ?array
    {
        $configuration = $this->blocks[$kind] ?? null;
        if (!is_array($configuration) || empty($configuration['nodeType']) || empty($configuration['property'])) {
            return null;
        }
        if (!$this->nodeTypeManager->hasNodeType((string)$configuration['nodeType'])) {
            return null;
        }

        return $configuration;
    }

    /**
     * Creates the element for $block as the last child of $parent.
     *
     * @param array<string, string> $block a block as Core\Blocks::fromPayload() returns it
     * @return NodeInterface|null null if the project has no element for this kind of
     *         content, $parent does not take it, or its picture could not be had
     */
    public function create(NodeInterface $parent, array $block): ?NodeInterface
    {
        $configuration = $this->configurationFor($block['type']);
        if ($configuration === null) {
            return null;
        }
        $nodeType = $this->nodeTypeManager->getNodeType((string)$configuration['nodeType']);
        if (!$parent->isNodeTypeAllowedAsChildNode($nodeType)) {
            return null;
        }
        $properties = $this->properties($block, $configuration, $parent);
        if ($properties === null) {
            return null;
        }

        $node = $parent->createNode($this->nodeService->generateUniqueNodeName($parent->getPath()), $nodeType);
        foreach ($properties as $name => $value) {
            $node->setProperty($name, $value);
        }

        return $node;
    }

    /**
     * @param array<string, string> $block
     * @param array<string, mixed> $configuration
     * @return array<string, mixed>|null
     */
    private function properties(array $block, array $configuration, NodeInterface $parent): ?array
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
    private function image(array $block, NodeInterface $parent, string $property): ?ImageInterface
    {
        if (isset($block['asset'])) {
            $asset = $this->assetRepository->findByIdentifier($block['asset']);

            return $asset instanceof ImageInterface ? $asset : null;
        }

        $image = $this->remotePictures->fetch($block['url']);
        if ($image instanceof Asset) {
            // The same thing Neos does with a picture uploaded in the inspector.
            $this->siteService->assignUploadedAssetToSiteAssetCollection($image, $parent, $property);
        }

        return $image;
    }
}
