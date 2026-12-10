<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Service\Content;

use Calmfox\EasyEditor\Service\Content;
use Neos\ContentRepository\Core\DimensionSpace\OriginDimensionSpacePoint;
use Neos\ContentRepository\Core\Feature\NodeCreation\Command\CreateNodeAggregateWithNode;
use Neos\ContentRepository\Core\Feature\NodeModification\Command\SetNodeProperties;
use Neos\ContentRepository\Core\Feature\NodeModification\Dto\PropertyValuesToWrite;
use Neos\ContentRepository\Core\NodeType\NodeTypeName;
use Neos\ContentRepository\Core\Projection\ContentGraph\Filter\FindSucceedingSiblingNodesFilter;
use Neos\ContentRepository\Core\SharedModel\Node\NodeAggregateClassification;
use Neos\ContentRepository\Core\SharedModel\Node\NodeAggregateId;
use Neos\ContentRepositoryRegistry\ContentRepositoryRegistry;
use Neos\Flow\Annotations as Flow;
use Neos\Flow\ObjectManagement\ObjectManagerInterface;
use Neos\Media\Domain\Model\Asset;
use Neos\Neos\Domain\Service\SiteService;

/**
 * The content repository of Neos 9: nodes are read from a subgraph and changed by commands.
 *
 * The registry of Neos 9 is fetched when it is needed and not injected, so that Neos 8,
 * which does not have it, can still load this class.
 *
 * @Flow\Scope("singleton")
 */
class GraphContent implements Content
{
    /**
     * @Flow\Inject
     * @var ObjectManagerInterface
     */
    protected $objectManager;

    public function parentOf(object $node): ?object
    {
        return $this->registry()->subgraphForNode($node)->findParentNode($node->aggregateId);
    }

    public function isOfType(object $node, string $nodeTypeName): bool
    {
        $nodeType = $this->nodeTypeManager($node)->getNodeType($node->nodeTypeName);

        return $nodeType !== null && $nodeType->isOfType($nodeTypeName);
    }

    public function hasNodeType(object $node, string $nodeTypeName): bool
    {
        return $this->nodeTypeManager($node)->hasNodeType($nodeTypeName);
    }

    /**
     * The rule the Neos UI itself applies before it creates a node: a tethered parent, such
     * as the main collection of a page, is constrained by the node type it belongs to.
     */
    public function allowsChild(object $parent, string $nodeTypeName): bool
    {
        $nodeTypeManager = $this->nodeTypeManager($parent);
        $parentNodeType = $nodeTypeManager->getNodeType($parent->nodeTypeName);
        $nodeType = $nodeTypeManager->getNodeType($nodeTypeName);
        if ($parentNodeType === null || $nodeType === null) {
            return false;
        }
        if ($parent->classification !== NodeAggregateClassification::CLASSIFICATION_TETHERED || $parent->name === null) {
            return $parentNodeType->allowsChildNodeType($nodeType);
        }
        $grandParent = $this->parentOf($parent);

        return $grandParent === null || $nodeTypeManager->isNodeTypeAllowedAsChildToTetheredNode(
            $grandParent->nodeTypeName,
            $parent->name,
            NodeTypeName::fromString($nodeTypeName)
        );
    }

    public function nextSibling(object $node): ?object
    {
        return $this->registry()->subgraphForNode($node)->findSucceedingSiblingNodes(
            $node->aggregateId,
            FindSucceedingSiblingNodesFilter::create(pagination: ['limit' => 1])
        )->first();
    }

    public function create(object $parent, string $nodeTypeName, array $properties, ?object $before): object
    {
        $nodeAggregateId = NodeAggregateId::create();
        $this->registry()->get($parent->contentRepositoryId)->handle(CreateNodeAggregateWithNode::create(
            $parent->workspaceName,
            $nodeAggregateId,
            NodeTypeName::fromString($nodeTypeName),
            OriginDimensionSpacePoint::fromDimensionSpacePoint($parent->dimensionSpacePoint),
            $parent->aggregateId,
            $before?->aggregateId,
            PropertyValuesToWrite::fromArray($properties)
        ));
        $node = $this->registry()->subgraphForNode($parent)->findNodeById($nodeAggregateId);
        if ($node === null) {
            throw new \RuntimeException(sprintf('The node %s was not created.', $nodeAggregateId->value), 1765324800);
        }

        return $node;
    }

    public function setProperty(object $node, string $propertyName, mixed $value): object
    {
        $this->registry()->get($node->contentRepositoryId)->handle(SetNodeProperties::create(
            $node->workspaceName,
            $node->aggregateId,
            $node->originDimensionSpacePoint,
            PropertyValuesToWrite::fromArray([$propertyName => $value])
        ));

        return $this->registry()->subgraphForNode($node)->findNodeById($node->aggregateId) ?? $node;
    }

    public function assignToSiteAssetCollection(Asset $asset, object $node, string $propertyName): void
    {
        $this->objectManager->get(SiteService::class)->assignUploadedAssetToSiteAssetCollection($asset, $node, $propertyName);
    }

    private function registry(): object
    {
        return $this->objectManager->get(ContentRepositoryRegistry::class);
    }

    private function nodeTypeManager(object $node): object
    {
        return $this->registry()->get($node->contentRepositoryId)->getNodeTypeManager();
    }
}
