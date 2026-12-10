<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Service\Content;

use Calmfox\EasyEditor\Service\Content;
use Neos\ContentRepository\Domain\Service\NodeServiceInterface;
use Neos\ContentRepository\Domain\Service\NodeTypeManager;
use Neos\Flow\Annotations as Flow;
use Neos\Flow\ObjectManagement\ObjectManagerInterface;
use Neos\Media\Domain\Model\Asset;
use Neos\Neos\Domain\Service\SiteService;

/**
 * The content repository of Neos 8: nodes are objects that change themselves.
 *
 * The services of Neos 8 are fetched when they are needed and not injected, so that Neos 9,
 * which does not have them, can still load this class.
 *
 * @Flow\Scope("singleton")
 */
class LegacyContent implements Content
{
    /**
     * @Flow\Inject
     * @var ObjectManagerInterface
     */
    protected $objectManager;

    public function parentOf(object $node): ?object
    {
        return $node->getParent();
    }

    public function isOfType(object $node, string $nodeTypeName): bool
    {
        return $node->getNodeType()->isOfType($nodeTypeName);
    }

    public function hasNodeType(object $node, string $nodeTypeName): bool
    {
        return $this->objectManager->get(NodeTypeManager::class)->hasNodeType($nodeTypeName);
    }

    public function allowsChild(object $parent, string $nodeTypeName): bool
    {
        $nodeTypeManager = $this->objectManager->get(NodeTypeManager::class);

        return $nodeTypeManager->hasNodeType($nodeTypeName)
            && $parent->isNodeTypeAllowedAsChildNode($nodeTypeManager->getNodeType($nodeTypeName));
    }

    public function nextSibling(object $node): ?object
    {
        $found = false;
        foreach ($node->getParent()->getChildNodes() as $sibling) {
            if ($found) {
                return $sibling;
            }
            $found = $sibling === $node || $sibling->getIdentifier() === $node->getIdentifier();
        }

        return null;
    }

    public function create(object $parent, string $nodeTypeName, array $properties, ?object $before): object
    {
        $node = $parent->createNode(
            $this->objectManager->get(NodeServiceInterface::class)->generateUniqueNodeName($parent->getPath()),
            $this->objectManager->get(NodeTypeManager::class)->getNodeType($nodeTypeName)
        );
        foreach ($properties as $name => $value) {
            $node->setProperty($name, $value);
        }
        if ($before !== null) {
            $node->moveBefore($before);
        }

        return $node;
    }

    public function setProperty(object $node, string $propertyName, mixed $value): object
    {
        $node->setProperty($propertyName, $value);

        return $node;
    }

    public function assignToSiteAssetCollection(Asset $asset, object $node, string $propertyName): void
    {
        $this->objectManager->get(SiteService::class)->assignUploadedAssetToSiteAssetCollection($asset, $node, $propertyName);
    }
}
