# Centralized media moderation

## Architecture
Web, Android and iOS continue uploading through the existing PHP endpoints. PHP sends image/video/GIF bytes to a private self-hosted moderation service. Only an explicit `approved` response permits the existing endpoint to persist the file. Rejected, uncertain, timeout, malformed response, missing credentials and service outages fail closed.

The moderation service uses NudeNet on CPU and FFmpeg to sample video frames. Animated GIFs are decoded frame-by-frame. The model runs locally; no paid moderation API is used.

## Service deployment
Build and run on a private VM/container host with Docker:
```sh
cd moderation-service
cp .env.example .env
# Set a unique MODERATION_API_KEY in .env
docker build -t cloudcomai-moderation .
docker run -d --name cloudcomai-moderation --restart unless-stopped \
  --env-file .env -p 127.0.0.1:8080:8080 cloudcomai-moderation
```
Expose the service only over a private network or TLS reverse proxy with IP allowlisting. Never expose the moderation endpoint publicly without TLS and API-key protection. The PHP host needs outbound HTTPS access and the PHP cURL extension.

Add to the server-only `backend/config/config.php`:
```php
'media_moderation' => [
    'endpoint' => 'https://moderation.internal.example',
    'api_key' => 'same-long-random-secret-as-MODERATION_API_KEY',
    'timeout_seconds' => 240,
],
```
Do not commit production keys. Configure thresholds with `NSFW_REJECT_THRESHOLD` and `NSFW_REVIEW_THRESHOLD`. A score at/above reject is blocked; between review and reject is held from publication (fail-closed).

## Detection scope and limitations
- Images: NudeNet detects configured exposed/covered anatomy classes. This is a nudity detector, not a perfect semantic porn classifier.
- GIFs: frames are decoded and inspected, up to `VIDEO_MAX_FRAMES`; very long/high-frame-count GIFs may not have every frame inspected.
- Videos: FFmpeg samples at `VIDEO_FRAME_INTERVAL_SECONDS`, up to `VIDEO_MAX_FRAMES`. Brief content between sampled frames can be missed.
- False positives/negatives are possible, especially for medical, educational, artistic, low-resolution, occluded or unusual-angle imagery.
- The current service returns a review decision but the application gateway does not yet provide an administrator adjudication UI or promotion workflow. Review-range media is therefore not published and the sender is asked to retry after review capability is deployed.
- Audio, documents and non-visual files are outside NudeNet's visual moderation scope.

## Resource profile
NudeNet runs on CPU with one Uvicorn worker to limit memory use. FFmpeg frame sampling and image inference are synchronous; tune frame interval, max frames, upload limits, worker count and timeouts against actual host capacity. Model weights are downloaded during first model initialization and should be cached in the container image/volume for predictable startup.

## Operational security
Keep quarantine/temp storage outside the web root; this service only inspects PHP's private upload temp file and does not persist a public copy. Existing application upload handlers must call the PHP moderation gateway before moving visual media into permanent storage. The API key must be stored only in server config/environment. Publication must remain disabled if the service is unhealthy.

## Validation status
The service source and deployment notes are committed separately from existing chat/UI code. Runtime model download, Docker build, PHP integration, live API upload tests, WebSocket publication checks and Android/iOS end-to-end tests must be completed in a deployment-capable environment before enabling enforcement in production.
