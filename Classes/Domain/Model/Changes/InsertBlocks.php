<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Domain\Model\Changes;

use Calmfox\EasyEditor\Core\Blocks;
use Calmfox\EasyEditor\Service\BlockNodes;
use Neos\Flow\Annotations as Flow;
use Neos\Flow\I18n\Translator;
use Neos\Neos\Ui\Domain\Model\AbstractChange;
use Neos\Neos\Ui\Domain\Model\Feedback\Messages\Warning;
use Neos\Neos\Ui\Domain\Model\Feedback\Operations\UpdateNodeInfo;

/**
 * A document pasted into a text element, written to the page.
 *
 * The browser has already taken the document apart (see Resources/Private/JavaScript).
 * The subject is the text element that was pasted into. It keeps the first stretch of
 * text; the blocks in `before` become elements in front of it and those in `after`
 * elements behind it, in order.
 *
 *     {
 *         "type": "Calmfox.EasyEditor:InsertBlocks",
 *         "subject": "/sites/…/main/node-abc@user-jane",
 *         "payload": {
 *             "propertyName": "text",
 *             "text": "<p>What the element keeps.</p>",
 *             "before": [],
 *             "after": [
 *                 {"type": "image", "asset": "0f1e…", "alt": "The team"},
 *                 {"type": "text", "html": "<p>And the rest.</p>"}
 *             ]
 *         }
 *     }
 */
class InsertBlocks extends AbstractChange
{
    /**
     * @Flow\Inject
     * @var BlockNodes
     */
    protected $blockNodes;

    /**
     * @Flow\Inject
     * @var Translator
     */
    protected $translator;

    /**
     * @var string
     */
    protected $propertyName = '';

    /**
     * @var string
     */
    protected $text = '';

    /**
     * @var array
     */
    protected $before = [];

    /**
     * @var array
     */
    protected $after = [];

    /**
     * @param string $propertyName
     */
    public function setPropertyName($propertyName): void
    {
        $this->propertyName = (string)$propertyName;
    }

    /**
     * @param string $text
     */
    public function setText($text): void
    {
        // Whatever the request's JSON held; an element left with no text gets an empty one.
        $this->text = (string)$text;
    }

    /**
     * @param array $before
     */
    public function setBefore(array $before): void
    {
        $this->before = Blocks::fromPayload($before);
    }

    /**
     * @param array $after
     */
    public function setAfter(array $after): void
    {
        $this->after = Blocks::fromPayload($after);
    }

    /**
     * Only the project's text element, in its text property, is ever pasted apart.
     */
    public function canApply(): bool
    {
        $subject = $this->getSubject();
        $text = $this->blockNodes->configurationFor('text');

        return $subject !== null
            && $subject->getParent() !== null
            && $text !== null
            && $subject->getNodeType()->isOfType((string)$text['nodeType'])
            && $this->propertyName === (string)$text['property'];
    }

    public function apply(): void
    {
        if (!$this->canApply()) {
            return;
        }
        $subject = $this->getSubject();
        $parent = $subject->getParent();
        $missing = 0;

        foreach ($this->before as $block) {
            $node = $this->blockNodes->create($parent, $block);
            if ($node === null) {
                $missing++;
                continue;
            }
            $node->moveBefore($subject);
        }

        $previous = $subject;
        foreach ($this->after as $block) {
            $node = $this->blockNodes->create($parent, $block);
            if ($node === null) {
                $missing++;
                continue;
            }
            $node->moveAfter($previous);
            $previous = $node;
        }

        $subject->setProperty($this->propertyName, $this->text);
        $this->persistenceManager->persistAll();

        $updateParent = new UpdateNodeInfo();
        $updateParent->setNode($parent);
        $updateParent->recursive();
        $this->feedbackCollection->add($updateParent);

        $this->updateWorkspaceInfo();
        $this->reloadDocument($subject);

        if ($missing > 0) {
            $warning = new Warning();
            $warning->setMessage(
                $this->translator->translateById('server.missing', [$missing], $missing, null, 'Main', 'Calmfox.EasyEditor')
                ?? sprintf('Some elements of the pasted document could not be created (%d).', $missing)
            );
            $this->feedbackCollection->add($warning);
        }
    }
}
