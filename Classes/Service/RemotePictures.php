<?php

declare(strict_types=1);

namespace Calmfox\EasyEditor\Service;

use Calmfox\EasyEditor\Core\PictureType;
use Calmfox\EasyEditor\Core\RemoteAddress;
use Neos\Flow\Annotations as Flow;
use Neos\Flow\ResourceManagement\ResourceManager;
use Neos\Media\Domain\Model\Image;
use Neos\Media\Domain\Model\ImageInterface;
use Neos\Media\Domain\Repository\AssetRepository;

/**
 * Brings a picture that a pasted document only links to (Google Docs, a web page) into
 * the media library.
 *
 * @Flow\Scope("singleton")
 */
class RemotePictures
{
    private const REDIRECTS = 4;

    /**
     * @Flow\InjectConfiguration(path="images")
     * @var array<string, mixed>
     */
    protected $settings = [];

    /**
     * @Flow\Inject
     * @var ResourceManager
     */
    protected $resourceManager;

    /**
     * @Flow\Inject
     * @var AssetRepository
     */
    protected $assetRepository;

    public function isEnabled(): bool
    {
        return ($this->settings['fetchRemote'] ?? true) === true && function_exists('curl_init');
    }

    public function fetch(string $url): ?ImageInterface
    {
        if (!$this->isEnabled()) {
            return null;
        }
        $bytes = $this->download($url);
        $type = $bytes === null ? null : PictureType::of($bytes);
        if ($bytes === null || $type === null) {
            return null;
        }

        $known = $this->assetRepository->findOneByResourceSha1(sha1($bytes));
        if ($known instanceof ImageInterface) {
            return $known;
        }

        $resource = $this->resourceManager->importResourceFromContent($bytes, PictureType::fileName($url, $type['extension']));
        $image = new Image($resource);
        $this->assetRepository->add($image);

        return $image;
    }

    /**
     * The body behind $url, or null. Every hop is checked: the address has to be plain
     * http(s) on the public internet, and the connection goes to the very IP address
     * that was checked, so a name that resolves differently the second time gains nothing.
     */
    private function download(string $url): ?string
    {
        $limit = max(1, (int)($this->settings['maxBytes'] ?? 20971520));
        $timeout = max(1, (int)($this->settings['timeout'] ?? 15));

        for ($hop = 0; $hop <= self::REDIRECTS; $hop++) {
            $address = RemoteAddress::parse($url);
            if ($address === null) {
                return null;
            }
            $ip = $this->publicIp($address['host']);
            if ($ip === null) {
                return null;
            }

            $body = '';
            $tooLarge = false;
            $handle = curl_init($url);
            curl_setopt_array($handle, [
                CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
                CURLOPT_RESOLVE => [$address['host'] . ':' . $address['port'] . ':' . $ip],
                CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_CONNECTTIMEOUT => min(10, $timeout),
                CURLOPT_TIMEOUT => $timeout,
                CURLOPT_HEADER => false,
                CURLOPT_HTTPHEADER => ['Accept: image/png, image/jpeg, image/gif, image/webp'],
                CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; NeosEasyEditor)',
                CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body, &$tooLarge, $limit): int {
                    if (strlen($body) + strlen($chunk) > $limit) {
                        $tooLarge = true;

                        return 0; // stops the transfer
                    }
                    $body .= $chunk;

                    return strlen($chunk);
                },
            ]);
            $completed = curl_exec($handle);
            $status = (int)curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
            $location = (string)curl_getinfo($handle, CURLINFO_REDIRECT_URL);
            curl_close($handle);

            if ($tooLarge) {
                return null;
            }
            if (in_array($status, [301, 302, 303, 307, 308], true)) {
                $next = $location !== '' ? RemoteAddress::resolve($url, $location) : null;
                if ($next === null) {
                    return null;
                }
                $url = $next;
                continue;
            }

            return $completed !== false && $status === 200 && $body !== '' ? $body : null;
        }

        return null;
    }

    private function publicIp(string $host): ?string
    {
        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return RemoteAddress::isPublic($host) ? $host : null;
        }
        $addresses = gethostbynamel($host);
        if ($addresses === false || $addresses === []) {
            return null;
        }
        foreach ($addresses as $address) {
            if (!RemoteAddress::isPublic($address)) {
                return null;
            }
        }

        return $addresses[0];
    }
}
