<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Domain\Model\Changes;

use Calmfox\EasyEditor\Core\Blocks;
use Calmfox\EasyEditor\Service\BlockNodes;
use Neos\Flow\Annotations as Flow;
use Neos\Neos\Ui\Domain\Model\Changes\AbstractStructuralChange;
use Neos\Neos\Ui\Domain\Model\Feedback\Operations\ReloadContentOutOfBand;
use Neos\Neos\Ui\Domain\Model\Feedback\Operations\UpdateNodeInfo;

/**
 * A text element cut in two, to make room for an element in between.
 *
 * The quick menu sends this when an element is added in the middle of a text: the subject
 * keeps the text above the cursor, the text below it moves to a new text element right
 * behind the subject. The element itself is then created by the Neos UI, after the subject,
 * and so lands between the two halves.
 *
 *     {
 *         "type": "Calmfox.EasyEditor:SplitText",
 *         "subject": "/sites/…/main/node-abc@user-jane",
 *         "payload": {
 *             "propertyName": "text",
 *             "text": "<p>Above the cursor.</p>",
 *             "rest": "<p>Below the cursor.</p>",
 *             "siblingDomAddress": {"contextPath": "/sites/…/main/node-abc@user-jane", "fusionPath": "…"},
 *             "parentDomAddress": {"contextPath": "/sites/…/main@user-jane", "fusionPath": "…"}
 *         }
 *     }
 *
 * The browser does not change the text it shows: both halves are rendered here and sent
 * back, so a change that cannot be applied leaves the text whole.
 */
class SplitText extends AbstractStructuralChange
{
    /**
     * @Flow\Inject
     * @var BlockNodes
     */
    protected $blockNodes;

    /**
     * @var string
     */
    protected $propertyName = '';

    /**
     * @var string
     */
    protected $text = '';

    /**
     * @var string
     */
    protected $rest = '';

    public function setPropertyName(string $propertyName): void
    {
        $this->propertyName = $propertyName;
    }

    public function setText(string $text): void
    {
        $this->text = $text;
    }

    public function setRest(string $rest): void
    {
        $this->rest = $rest;
    }

    /**
     * The second half is rendered behind the first.
     */
    public function getMode(): string
    {
        return 'after';
    }

    /**
     * Only the project's text element, in its text property, is ever cut.
     */
    public function canApply(): bool
    {
        $subject = $this->getSubject();
        $content = $this->blockNodes->content();
        $text = $this->blockNodes->configurationFor('text', $subject);

        return $text !== null
            && $content->parentOf($subject) !== null
            && $content->isOfType($subject, (string)$text['nodeType'])
            && $this->propertyName === (string)$text['property'];
    }

    public function apply(): void
    {
        if (!$this->canApply()) {
            return;
        }
        $subject = $this->getSubject();
        $content = $this->blockNodes->content();
        $parent = $content->parentOf($subject);
        $halves = Blocks::fromPayload([
            ['type' => 'text', 'html' => $this->text],
            ['type' => 'text', 'html' => $this->rest],
        ]);
        if (count($halves) !== 2) {
            return; // one half is empty: there is nothing to cut
        }

        $second = $this->blockNodes->create($parent, $halves[1], $content->nextSibling($subject));
        if ($second === null) {
            return; // a text element may not stand here: the text stays whole
        }
        $subject = $content->setProperty($subject, $this->propertyName, $halves[0]['html']);

        $updateSubject = new UpdateNodeInfo();
        $updateSubject->setNode($subject);
        $this->feedbackCollection->add($updateSubject);

        $updateSecond = new UpdateNodeInfo();
        $updateSecond->setNode($second);
        $updateSecond->recursive();
        $this->feedbackCollection->add($updateSecond);

        // The first half, shown again with the text it has now. Where the Neos UI cannot
        // replace one element in the page, finish() below reloads the document anyway.
        $address = $this->getSiblingDomAddress();
        if ($address !== null
            && $address->getFusionPath()
            && $content->isOfType($subject, 'Neos.Neos:Content')
            && $content->isOfType($parent, 'Neos.Neos:ContentCollection')
        ) {
            $reloadSubject = new ReloadContentOutOfBand();
            $reloadSubject->setNode($subject);
            $reloadSubject->setNodeDomAddress($address);
            $this->feedbackCollection->add($reloadSubject);
        }

        $this->finish($second);
    }
}
