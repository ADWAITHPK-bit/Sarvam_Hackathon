# Chat and multilingual verification record

This record preserves the earlier local app and deployment-preparation checks. The app was subsequently deployed publicly on 28 December 2026; see [public deployment results](public-deployment.md) for the 24 public browser checks and their scope. All voice samples and test identities in these checks are synthetic. Native-speaker accuracy, real email delivery and external submission approval are not established by this record.

| Area | Recorded result | Scope |
| --- | --- | --- |
| Backend unit checks | 64 passed | Includes language schemas, frozen language pairs, recipient assets and grounded dates; isolated test doubles are not live evidence. |
| Real Sarvam provider matrix | 11/11 passed | Both translation directions, back-translation, native synthetic speech/STT, reply audio and grounded dates/topics. One initial English assertion failed; its explicit rerun passed. |
| General browser checks | 10 distinct checks verified | Authentication 2, interface 3, family-language 1, landscape-phone 1, same-origin proxy 2, sharing/offline-recovery contract 1. Initial incorrect proxy-header assertion corrected; targeted proxy rerun 2 passed. Email-request and separate sharing/offline-recovery contracts explicitly stubbed. |
| Recipient locale UI contract checks | 11 passed | Stubbed card documents; actual static WAV files, phone-width rendering and localized revoked-link feedback. |
| Full API/worker language round trips | 11/11 unique languages passed | Cooperating real-service shards plus English rerun; initial incorrect nonempty-topic assertion and its correction are preserved in the artifact. Earlier interrupted progress is not counted. |
| Extended real browser family loop | Passed — 6.9 minutes | Actual recording, edit/re-approval, playback, mobile/desktop state, offline recovery, sharing, no-login reply, topic editing/lifecycle, call preparation, revocation and durable deletion. Synthetic accounts/audio and real services; scoped cleanup completed. |
| Linux Docker image and local runtime | Passed | Build approximately 1.9 GB on disk. At 512 MiB/0.1 CPU: frontend/API/supervisor healthy, anonymous family 401; peak 402.1 MiB, idle 273.4 MiB, zero OOM events. Initial readiness timeout corrected and rerun passed. |
| Final production entry point and local launcher | Passed | Docker production entry point verified; persistent Windows preview serves website/API and IPv6, blocks anonymous family access, and has three live services with a fresh supervisor heartbeat. |
| Render public deployment | LIVE — 28 December 2026 | Subsequent public verification is recorded separately in [the public deployment report](public-deployment.md). |

Provider evidence: [structured real-call results](multilingual-provider-results.json). Application evidence: [all-eleven-language real API results](multilingual-app-results.json). The general 10, recipient 11 and complete family-loop regression total 22 distinct browser checks. See [full-loop result](browser-family-loop-results.json). Container evidence: [local runtime results](docker-runtime-results.json). Persistent preview: [final local readiness](local-final-preview.json). Implementation: [multilingual guide](../multilingual-chat.md), [actual UI/UX](../UI-UX-README.md). Deployment: [free complete-app setup](../deployment.md).

The new recipient locales and spoken instructions require native-speaker review. Malayalam and Odia currently use the configured shared multilingual v4 persona. Physical phone and older-adult usability checks remain pending. Render Free sleeps while idle and pauses its cohosted worker; it does not provide continuous idle processing.

The initial sharing crash after offline recovery was fixed by separating the portal host from root-owned error feedback. Topic ordering now has a stable tie-breaker, edits update the saved topic immediately, and the browser follows its identifier rather than its position. The final real-service rerun passed. Subsequent cloud results come from the actual public deployment and are linked above. Keep private tokens, sign-in URLs, service credentials and actual family recordings out of evidence files.
