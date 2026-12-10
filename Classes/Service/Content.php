<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Service;

use Neos\Media\Domain\Model\Asset;

/**
 * What this package does to the content of a page, said without naming the content
 * repository it is done in.
 *
 * Neos 8 and Neos 9 store content in different ways: Neos 8 hands out node objects that
 * change themselves, Neos 9 has read-only nodes and commands. Each has an implementation
 * in Content\; BlockNodes picks the one that fits the installed Neos. A node is passed as
 * the object that Neos version uses for it, which is why the methods take `object`.
 */
interface Content
{
    public function parentOf(object $node): ?object;

    /**
     * Whether $node is of the node type $nodeTypeName or of one that extends it.
     */
    public function isOfType(object $node, string $nodeTypeName): bool;

    /**
     * Whether the content repository $node lives in knows the node type.
     */
    public function hasNodeType(object $node, string $nodeTypeName): bool;

    public function allowsChild(object $parent, string $nodeTypeName): bool;

    /**
     * The node that follows $node under the same parent, or null if it is the last one.
     */
    public function nextSibling(object $node): ?object;

    /**
     * Creates a node under $parent, in front of $before, or as the last child if $before
     * is null.
     *
     * @param array<string, mixed> $properties
     */
    public function create(object $parent, string $nodeTypeName, array $properties, ?object $before): object;

    /**
     * @return object the node as it is after the change
     */
    public function setProperty(object $node, string $propertyName, mixed $value): object;

    /**
     * Puts a picture that was fetched for $node into the asset collection of the node's
     * site, as Neos does with a picture uploaded in the inspector.
     */
    public function assignToSiteAssetCollection(Asset $asset, object $node, string $propertyName): void;
}
