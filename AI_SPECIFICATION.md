# AI specification

## Provider contract

The server calls Zhipu's chat completions endpoint with a text prompt or a text-and-image message. Environment variables select models and control activation. The defaults are `glm-4.7-flash` and `glm-4.6v-flash`. Both models appear in Zhipu's pricing catalog. The adapter requests a JSON object for text calls and validates every response with a feature-specific Zod schema. Vision calls request JSON in the prompt. The public docs establish supported request shapes. Credential entitlements, exact per-account limits, and live output conformance remain unverified. [Pricing catalog](https://docs.bigmodel.cn/cn/guide/start/pricing) · [Text model](https://docs.bigmodel.cn/cn/guide/models/text/glm-4.7) · [Vision model](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-4.6v) · [OpenAI-compatible API](https://docs.bigmodel.cn/cn/guide/develop/openai/introduction) · [Account concurrency](https://docs.bigmodel.cn/cn/guide/platform/equity-explain)

Requests time out after 18 seconds per attempt. Connection failures and busy services can retry once. Images are stripped of metadata and sent as raw base64 JPEG. The UI distinguishes disabled features, missing configuration, authentication and quota failures, model unavailability, rate limits, network failure, timeout, a busy service and malformed output. Usage records store error categories with the feature, model and duration. Receipt payloads and raw prompts stay out of usage records. Optional image requests require consent. [Zhipu error codes](https://docs.bigmodel.cn/cn/api/api-code) · [Vision request format](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-4.6v)

| Feature | Result and review |
| --- | --- |
| Snap & Sell | Suggested bilingual text and visible details. The server validates the suggested category against the taxonomy. Product type is editable free text. The user checks the fields and transfers verified content to registration. |
| Receipt extraction | Suggested purchase information with unknowns left empty. It remains unverified evidence. |
| Listing assistant | Staff receive draft bilingual copy. The publication flow requires manual confirmation and retains separately stored inspection condition and defects. |
| Dorm Planner | The provider interprets preferences into taxonomy slugs. The server selects available records and calculates integer prices within budget. Saved results revalidate availability and prices. When the service is disabled or fails, the planner labels the inventory-based mode. |

No price, payment, order or stock mutation accepts model output. Live verification requires authorized test credentials and quota confirmation. The existing workspace key was left unused.
