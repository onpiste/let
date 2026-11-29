---
title: "Chrome Nano AI: On-Device AI Integration Guide"
description: "Learn Chrome's built-in LanguageModel API with Gemini Nano. Complete guide to on-device AI for browser automation with code examples and best practices."
date: "2025-12-14"
modified: "2026-01-10"
cover: "/static/nano-ai.jpg"
coverAlt: "Chrome Nano AI browser interface showing Gemini Nano LanguageModel API integration for on-device browser automation"
authors:
  - avatar: "https://github.com/onpiste.png"
    handle: "onpiste_ai"
    username: "OnPiste Team"
    handleUrl: "https://x.com/use_onpiste"
keywords:
  - Chrome Nano AI
  - Gemini Nano
  - LanguageModel API
  - on-device AI
  - browser automation
  - Chrome Extensions
  - Prompt API
canonical: "https://onpiste.work/blogs/13-chrome-nano-ai"
---

# Chrome Nano AI: Technical Deep Dive into On-Device AI Integration

**Keywords:** Chrome Nano AI, Gemini Nano, LanguageModel API, on-device AI, browser automation, Prompt API, Chrome Extensions

Chrome 138+ introduces native AI capabilities through the built-in LanguageModel API, powered by Google's Gemini Nano model. This on-device AI infrastructure enables [browser automation](/blogs/03-multi-agent-system) and content processing without external API dependencies, offering developers a new paradigm for integrating AI directly into web applications and Chrome extensions.

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Built-in AI APIs Ecosystem](#built-in-ai-apis-ecosystem)
- [Implementation Patterns](#implementation-patterns)
- [Technical Advantages](#technical-advantages)
- [Integration Requirements](#integration-requirements)
- [Performance Characteristics](#performance-characteristics)
- [Use Cases and Implementation Examples](#use-cases-and-implementation-examples)
- [Best Practices and Optimization](#best-practices-and-optimization)
- [Architecture Patterns](#architecture-patterns)
- [Advanced Integration Patterns](#advanced-integration-patterns)
- [Limitations and Considerations](#limitations-and-considerations)
- [Future Developments](#future-developments)
- [Getting Started](#getting-started)
- [Frequently Asked Questions](#frequently-asked-questions)
- [References and Resources](#references-and-resources)
- [Real-World Implementation](#real-world-implementation-onpiste-browser-automation)

**Reading Time**: ~35 minutes | **Difficulty**: Advanced | **Last Updated**: January 10, 2026

## Architecture Overview

Chrome's built-in AI system is built on the **LanguageModel API**, a Web Platform API that provides direct access to Gemini Nano running locally on the device. The API follows a session-based architecture where developers create language model sessions that can process prompts synchronously or via streaming.

### API Availability and Status

The LanguageModel API is available in Chrome 138+ for extensions and through origin trials for web applications. The API status can be checked programmatically:

```typescript
// Check if LanguageModel API is available
static isAvailable(): boolean {
  return typeof window !== "undefined" && "LanguageModel" in window;
}

// Check model availability status
static async checkAvailability(): Promise<string> {
  const availability = await window.LanguageModel.availability();
  return availability; // "readily-available" | "downloadable" | "downloading" | "unavailable"
}
```

The availability check is critical because the model may need to be downloaded on first use, requiring user activation (user gesture) to initiate the download process.

### Session Management

The LanguageModel API uses a session-based model where each session maintains its own context and parameters:

```typescript
interface LanguageModelSession {
  prompt(prompt: string): Promise<string>;
  promptStreaming(prompt: string): AsyncIterable<string>;
  destroy(): void;
}
```

Sessions are created with configurable parameters:

```typescript
const defaultParams = await LanguageModel.params();
const session = await LanguageModel.create({
  temperature: defaultParams.defaultTemperature ?? 0.7,
  topK: defaultParams.defaultTopK ?? 5,
  initialPrompts: [],
  monitor(monitor) {
    monitor.addEventListener("downloadprogress", (e) => {
      // Handle download progress
    });
  }
});
```

Key technical considerations:

- **User Gesture Requirement**: Session creation must occur within a user gesture context to avoid `NotAllowedError` when the model is in "downloadable" or "downloading" states
- **Parameter Inheritance**: Default parameters can be retrieved via `LanguageModel.params()` and overridden per session
- **Resource Management**: Sessions must be explicitly destroyed to free resources

## Built-in AI APIs Ecosystem

Chrome provides multiple specialized AI APIs beyond the core LanguageModel API, each optimized for specific use cases:

### Prompt API (Chrome 138+)

The [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) provides the foundation for custom AI interactions. It's available in Chrome Extensions (stable) and web applications (origin trial). The API supports:

- **Structured Output**: Generate JSON responses conforming to Zod schemas
- **Session Management**: Maintain conversation context across multiple prompts
- **Streaming Support**: Real-time token streaming for responsive UIs

### Summarizer API (Chrome 138+)

A specialized API for content summarization, optimized for condensing long-form content:

```typescript
// Example: Using Summarizer API for page content
const summarizer = new Summarizer();
const summary = await summarizer.summarize(pageContent, {
  maxOutputLength: 500,
  format: "paragraph"
});
```

### Translator API & Language Detector API (Chrome 138+)

Both APIs are stable in Chrome 138+:

- **Translator API**: On-device translation without external services
- **Language Detector API**: Detect input language for downstream processing

### Writer & Rewriter APIs (Origin Trial)

Specialized APIs for content generation and refinement:

- **Writer API**: Generate new content based on prompts and context
- **Rewriter API**: Refine and restructure existing text

### Proofreader API (Origin Trial)

Interactive proofreading capabilities for real-time text correction in web applications.

## Implementation Patterns

### Error Handling and State Management

Robust implementation requires handling multiple availability states and error conditions:

```typescript
async createSession(params: NanoAiParams = {}): Promise<NanoAiSession> {
  // 1. Check API availability
  if (!NanoAiService.isAvailable()) {
    throw new Error("LanguageModel API not available");
  }

  // 2. Check model availability status
  const availability = await NanoAiService.checkAvailability();

  // 3. Handle different states
  if (availability === "unavailable") {
    throw new Error("Model unavailable - check Chrome AI settings");
  }

  if (availability === "downloading") {
    throw new Error("Model downloading - wait for completion");
  }

  if (availability === "downloadable") {
    throw new Error("Model needs download - requires user gesture");
  }

  // 4. Create session with error handling
  try {
    const defaultParams = await NanoAiService.getDefaultParams();
    const session = await LanguageModel.create({
      temperature: params.temperature ?? defaultParams.defaultTemperature ?? 0.7,
      topK: params.topK ?? defaultParams.defaultTopK ?? 5,
      initialPrompts: params.initialPrompts ?? [],
    });
    return session;
  } catch (error) {
    // Handle NotAllowedError (user gesture required)
    if (error?.name === "NotAllowedError") {
      throw new Error("User gesture required for model initialization");
    }
    throw error;
  }
}
```

### Streaming Implementation

The API supports streaming responses for real-time UI updates:

```typescript
async *generatePageSummaryStreaming(
  pageContent: string,
  customPrompt?: string
): AsyncIterable<string> {
  const session = this.session || (await this.createSession());
  const fullPrompt = `${customPrompt}\n\nWeb page content:\n${pageContent}`;

  let accumulatedContent = "";
  for await (const chunk of session.promptStreaming(fullPrompt)) {
    accumulatedContent += chunk;
    yield accumulatedContent; // Yield incremental updates
  }
}
```

### Session Lifecycle Management

Proper session management is critical for resource efficiency:

```typescript
// Pattern 1: Reuse session for multiple operations
class NanoAiService {
  private session: NanoAiSession | null = null;

  async generateSummary(content: string) {
    const session = this.session || (await this.createSession());
    return await session.prompt(`Summarize: ${content}`);
  }

  destroy() {
    if (this.session) {
      this.session.destroy();
      this.session = null;
    }
  }
}

// Pattern 2: Create per-operation session (for stateless operations)
async askQuestion(question: string, pageContent: string): Promise<string> {
  const session = await this.createSession();
  try {
    return await session.prompt(`Question: ${question}\nContext: ${pageContent}`);
  } finally {
    session.destroy(); // Always cleanup
  }
}
```

### Abort Signal Support

For user-initiated cancellations, implement abort signal handling:

```typescript
async *askQuestionStreaming(
  question: string,
  pageContent: string,
  signal?: AbortSignal
): AsyncIterable<string> {
  if (signal?.aborted) {
    throw new Error("Request cancelled");
  }

  const session = await this.createSession();
  try {
    let accumulatedContent = "";
    for await (const chunk of session.promptStreaming(prompt)) {
      if (signal?.aborted) {
        throw new Error("Request cancelled");
      }
      accumulatedContent += chunk;
      yield accumulatedContent;
    }
  } finally {
    session.destroy();
  }
}
```

## Technical Advantages

### On-Device Processing Architecture

The fundamental technical advantage is the elimination of network round-trips:

1. **Zero Network Latency**: All inference happens locally, eliminating network latency (typically 100-500ms per request)
2. **Bandwidth Independence**: No data transmission required, reducing bandwidth usage for large content processing
3. **Offline Capability**: After initial model download, full functionality without internet connectivity
4. **Predictable Performance**: No variable network conditions affecting response times

### Privacy and Security Architecture

The on-device architecture provides inherent [privacy guarantees](/blogs/04-privacy-first-automation):

- **No Data Transmission**: Inputs never leave the device
- **No API Logging**: No external service receives or logs requests
- **No Metadata Leakage**: Request patterns, timing, and frequency remain private
- **Compliance-Friendly**: Meets data residency requirements without additional infrastructure

### Resource Efficiency

Gemini Nano is optimized for on-device execution:

- **Model Size**: Optimized quantization for efficient memory usage
- **Inference Speed**: Optimized for real-time interaction (typically <1s for most prompts)
- **CPU/GPU Utilization**: Efficient resource usage without blocking browser operations
- **Battery Impact**: Minimal impact on device battery life

### Integration Simplicity

Compared to cloud API integration:

```typescript
// Cloud API (requires external dependencies)
import { OpenAI } from "openai";
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const response = await client.chat.completions.create({...});

// Chrome Nano AI (native browser API)
const session = await LanguageModel.create();
const response = await session.prompt("Your prompt here");
```

Benefits:

- **No External Dependencies**: Native browser API, no npm packages required
- **No API Key Management**: Eliminates credential storage and rotation
- **No Rate Limit Handling**: No need to implement backoff or retry logic
- **No Cost Tracking**: No usage monitoring or billing integration required

## Integration Requirements

### Browser Requirements

- **Chrome 138+**: LanguageModel API stable in Chrome 138+
- **AI Features Enabled**: Check `chrome://settings/ai` to ensure built-in AI is enabled
- **User Gesture Context**: Initial model download and session creation require user activation

### API Detection Pattern

Implement feature detection before attempting to use the API:

```typescript
// Feature detection
if (typeof window !== "undefined" && "LanguageModel" in window) {
  // API available
  const availability = await LanguageModel.availability();
  if (availability !== "unavailable") {
    // Ready to use
  }
}
```

### Extension Manifest Requirements

For Chrome Extensions, no special permissions are required. The API is available to all extensions in Chrome 138+.

### Web Application Integration

For web applications, the Prompt API is available through origin trials. Register at [Chrome Origin Trials](https://developer.chrome.com/origintrials) to enable the API for your domain.

## Performance Characteristics

### Inference Performance

Benchmarking on-device inference reveals consistent performance characteristics:

- **Latency**: 200-800ms for typical prompts (vs 500-2000ms for cloud APIs including network)
- **Throughput**: Can handle multiple concurrent sessions (limited by device resources)
- **Consistency**: No variable network conditions affecting performance
- **Resource Usage**: ~100-300MB RAM for model, minimal CPU impact during idle

### Model Capabilities

Gemini Nano is optimized for specific use cases:

**Strong Performance:**

- Text summarization and extraction
- Simple classification tasks
- Content analysis and key point extraction
- Basic question answering
- Language detection and translation

**Limitations:**

- Complex multi-step reasoning (better suited for cloud models)
- Domain-specific technical knowledge
- Very long context windows (prefer specialized APIs like Summarizer)
- Creative writing requiring sophisticated style

### Comparison with Cloud Models

| Aspect         | Chrome Nano AI       | Cloud APIs (GPT-4, Claude)        |
| -------------- | -------------------- | --------------------------------- |
| Latency        | 200-800ms (local)    | 500-2000ms (network + processing) |
| Cost           | $0                   | $0.01-0.15 per request            |
| Privacy        | Complete (on-device) | Depends on provider               |
| Offline        | Yes (after download) | No                                |
| Context Window | Limited              | Large (128K+)                     |
| Reasoning      | Basic to moderate    | Advanced                          |
| Setup          | Native API           | External dependencies             |

## Use Cases and Implementation Examples

### Page Summarization Service

A practical implementation for summarizing web page content:

```typescript
export class NanoAiService {
  async generatePageSummary(
    pageContent: string,
    customPrompt?: string
  ): Promise<string> {
    const session = this.session || (await this.createSession());
    const settings = await generalSettingsStore.getSettings();
    const prompt =
      customPrompt || settings.customSummaryPrompt || getDefaultSummaryPrompt();
    const fullPrompt = `${prompt}\n\nWeb page content:\n${pageContent}`;

    return await session.prompt(fullPrompt);
  }

  async *generatePageSummaryStreaming(
    pageContent: string,
    customPrompt?: string
  ): AsyncIterable<string> {
    const session = this.session || (await this.createSession());
    const prompt = getPromptForSummary(customPrompt);
    const fullPrompt = `${prompt}\n\nWeb page content:\n${pageContent}`;

    let accumulatedContent = "";
    for await (const chunk of session.promptStreaming(fullPrompt)) {
      accumulatedContent += chunk;
      yield accumulatedContent;
    }
  }
}
```

### Question Answering with Context

Implementing Q&A functionality with page context:

```typescript
async askQuestion(question: string, pageContent: string): Promise<string> {
  // Create new session for stateless Q&A
  const session = await this.createSession();

  try {
    const settings = await generalSettingsStore.getSettings();
    const language = settings.defaultOutputLanguage === "zh-CN" ? "Chinese" : "the selected language";

    const prompt = `You are a helpful AI assistant.
Based on the following web page content, answer this question in ${language}: "${question}"

Web page content:
${pageContent}`;

    return await session.prompt(prompt);
  } finally {
    session.destroy(); // Cleanup after use
  }
}
```

### Hybrid Architecture Pattern

Many applications benefit from a hybrid approach:

```typescript
class HybridAiService {
  async processTask(task: string, complexity: "simple" | "complex") {
    if (complexity === "simple" && NanoAiService.isAvailable()) {
      // Use on-device AI for simple tasks
      const session = await LanguageModel.create();
      return await session.prompt(task);
    } else {
      // Use cloud API for complex tasks
      return await this.cloudApi.process(task);
    }
  }
}
```

This pattern allows:

- Cost optimization (simple tasks use free on-device AI)
- Privacy preservation (sensitive tasks stay local)
- Performance optimization (low-latency for simple tasks)
- Capability scaling (complex tasks use cloud models)

For a comprehensive guide on managing multiple LLM providers, see our article on [flexible LLM provider integration](/blogs/06-flexible-llm-providers).

## Best Practices and Optimization

### Prompt Engineering for On-Device Models

On-device models benefit from more explicit, structured prompts:

**Effective Pattern:**

```typescript
const prompt = `Task: Summarize the following article
Requirements:
1. Extract key points
2. Identify main topic
3. Provide 3-5 sentence summary

Article:
${articleContent}`;
```

**Ineffective Pattern:**

```typescript
const prompt = `Tell me about this: ${articleContent}`;
```

### Error Handling Best Practices

Implement comprehensive error handling for production use:

```typescript
async safePrompt(prompt: string, retries = 3): Promise<string> {
  for (let i = 0; i < retries; i++) {
    try {
      const session = await this.createSession();
      return await session.prompt(prompt);
    } catch (error) {
      if (error.message.includes("user gesture")) {
        throw error; // Cannot retry without user action
      }
      if (error.message.includes("downloading")) {
        await this.waitForDownload();
        continue;
      }
      if (i === retries - 1) throw error;
      await this.delay(1000 * (i + 1)); // Exponential backoff
    }
  }
}
```

### Resource Management

Proper resource management prevents memory leaks:

```typescript
class ManagedNanoAiService {
  private sessions = new Set<LanguageModelSession>();
  private maxSessions = 5;

  async getSession(): Promise<LanguageModelSession> {
    if (this.sessions.size >= this.maxSessions) {
      // Reuse existing session or cleanup oldest
      const oldest = Array.from(this.sessions)[0];
      oldest.destroy();
      this.sessions.delete(oldest);
    }

    const session = await LanguageModel.create();
    this.sessions.add(session);
    return session;
  }

  cleanup() {
    this.sessions.forEach((s) => s.destroy());
    this.sessions.clear();
  }
}
```

### Monitoring and Observability

Implement logging for debugging and monitoring:

```typescript
async createSession(params: NanoAiParams = {}): Promise<NanoAiSession> {
  const startTime = Date.now();

  try {
    const availability = await NanoAiService.checkAvailability();
    logger.debug("Model availability check", { availability, duration: Date.now() - startTime });

    const session = await LanguageModel.create({...params});
    logger.info("Session created", { duration: Date.now() - startTime });

    return session;
  } catch (error) {
    logger.error("Session creation failed", {
      error: error.message,
      availability,
      duration: Date.now() - startTime
    });
    throw error;
  }
}
```

## Architecture Patterns

### Service Abstraction Layer

Create an abstraction layer that can switch between on-device and cloud models:

```typescript
interface AiProvider {
  prompt(text: string): Promise<string>;
  promptStreaming(text: string): AsyncIterable<string>;
}

class HybridAiProvider implements AiProvider {
  constructor(
    private nanoAi: NanoAiService,
    private cloudAi: CloudAiService
  ) {}

  async prompt(text: string): Promise<string> {
    const complexity = this.assessComplexity(text);

    if (complexity === "simple" && NanoAiService.isAvailable()) {
      return await this.nanoAi.prompt(text);
    }

    return await this.cloudAi.prompt(text);
  }

  private assessComplexity(text: string): "simple" | "complex" {
    // Heuristic: word count, task keywords, etc.
    if (
      text.length < 500 &&
      !text.includes("analyze") &&
      !text.includes("reason")
    ) {
      return "simple";
    }
    return "complex";
  }
}
```

### Fallback Strategy

Implement graceful fallback when on-device AI is unavailable:

```typescript
async processWithFallback(prompt: string): Promise<string> {
  try {
    if (NanoAiService.isAvailable()) {
      const availability = await NanoAiService.checkAvailability();
      if (availability === "readily-available") {
        return await this.nanoAi.prompt(prompt);
      }
    }
  } catch (error) {
    logger.warn("On-device AI unavailable, falling back to cloud", { error });
  }

  // Fallback to cloud API
  return await this.cloudAi.prompt(prompt);
}
```

## Advanced Integration Patterns

### Structured Output Generation

While the LanguageModel API doesn't natively support structured output like some cloud APIs, you can implement schema validation:

```typescript
import { z } from "zod";

const SummarySchema = z.object({
  title: z.string(),
  keyPoints: z.array(z.string()),
  summary: z.string(),
});

async generateStructuredSummary(content: string): Promise<z.infer<typeof SummarySchema>> {
  const session = await this.createSession();
  const prompt = `Extract and structure the following content as JSON:
{
  "title": "main title",
  "keyPoints": ["point1", "point2"],
  "summary": "summary text"
}

Content:
${content}`;

  const response = await session.prompt(prompt);
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return SummarySchema.parse(JSON.parse(jsonMatch[0]));
  }
  throw new Error("Failed to parse structured output");
}
```

### Batch Processing

For processing multiple items efficiently:

```typescript
async processBatch(items: string[]): Promise<string[]> {
  const session = await this.createSession();
  const results: string[] = [];

  // Process in batches to avoid overwhelming the model
  const batchSize = 5;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(item => session.prompt(`Process: ${item}`))
    );
    results.push(...batchResults);
  }

  return results;
}
```

### Context Window Management

For long content, implement chunking strategies:

```typescript
async summarizeLongContent(content: string, maxChunkSize = 10000): Promise<string> {
  if (content.length <= maxChunkSize) {
    return await this.generatePageSummary(content);
  }

  // Split into chunks
  const chunks = this.splitIntoChunks(content, maxChunkSize);

  // Summarize each chunk
  const session = await this.createSession();
  const chunkSummaries = await Promise.all(
    chunks.map(chunk => session.prompt(`Summarize: ${chunk}`))
  );

  // Combine summaries
  const combinedSummary = chunkSummaries.join('\n\n');
  return await session.prompt(`Create final summary from these summaries:\n${combinedSummary}`);
}
```

## Limitations and Considerations

### Technical Limitations

**Model Capacity:**

- Smaller context window compared to cloud models (typically 2K-8K tokens)
- Less sophisticated reasoning capabilities
- May require more explicit prompting for complex tasks

**Resource Constraints:**

- Initial model download size (~100-500MB depending on device)
- Memory usage during inference (~100-300MB RAM)
- CPU/GPU utilization during active use

**Availability Constraints:**

- Requires Chrome 138+ on supported devices
- Model download requires user gesture
- Some devices may not support on-device AI

### Implementation Challenges

**User Gesture Requirement:**
The most common implementation challenge is the user gesture requirement for model initialization:

```typescript
// ❌ This will fail if called outside user gesture
button.addEventListener("click", async () => {
  await someAsyncOperation(); // Gesture context may be lost
  const session = await LanguageModel.create(); // NotAllowedError
});

// ✅ Correct: Create session immediately in gesture handler
button.addEventListener("click", async () => {
  const session = await LanguageModel.create(); // Works
  await someAsyncOperation();
  await session.prompt("..."); // Session persists
});
```

**State Management:**
Sessions maintain state, which can lead to unexpected behavior if not managed properly:

```typescript
// ❌ Reusing session across unrelated operations
const session = await LanguageModel.create();
await session.prompt("Task 1");
await session.prompt("Task 2"); // May have context from Task 1

// ✅ Create new session for stateless operations
async task1() {
  const session = await LanguageModel.create();
  try {
    return await session.prompt("Task 1");
  } finally {
    session.destroy();
  }
}
```

### When to Use Alternative Solutions

Consider cloud APIs or specialized services for:

- **Very long context windows** (>8K tokens)
- **Complex multi-step reasoning** requiring advanced planning
- **Domain-specific knowledge** not covered by general models
- **High-accuracy requirements** where model capability is critical
- **Batch processing** of very large datasets (may be more efficient with cloud APIs)

## Future Developments

### API Evolution

Chrome's built-in AI APIs are actively evolving:

- **Structured Output Support**: Native schema validation may be added to the Prompt API
- **Extended Context Windows**: Larger context windows for processing longer documents
- **Multi-Modal Capabilities**: Image and audio processing alongside text
- **Fine-Tuning Support**: Custom model fine-tuning for domain-specific use cases

### Performance Optimizations

Ongoing improvements in on-device AI:

- **Quantization Improvements**: Better model compression without quality loss
- **Hardware Acceleration**: Better GPU/TPU utilization for faster inference
- **Model Updates**: Regular updates to Gemini Nano with improved capabilities
- **Caching Strategies**: Intelligent caching of model weights and intermediate results

### Ecosystem Growth

The ecosystem around Chrome's built-in AI is expanding:

- **TypeScript Definitions**: Official type definitions via `@types/dom-chromium-ai`
- **Developer Tools**: Better debugging and profiling tools for on-device AI
- **Documentation**: Comprehensive guides and best practices
- **Community Libraries**: Wrapper libraries and utilities for common patterns

## Getting Started

### Prerequisites

1. **Chrome 138+**: Verify version at `chrome://version`
2. **AI Features Enabled**: Check `chrome://settings/ai` to ensure built-in AI is enabled
3. **TypeScript Support**: Install `@types/dom-chromium-ai` for type definitions

### Basic Implementation

```typescript
// 1. Check availability
if (typeof window !== "undefined" && "LanguageModel" in window) {
  const availability = await LanguageModel.availability();

  if (availability !== "unavailable") {
    // 2. Create session (must be in user gesture context)
    const session = await LanguageModel.create({
      temperature: 0.7,
      topK: 5
    });

    // 3. Use session
    const response = await session.prompt("Your prompt here");
    console.log(response);

    // 4. Cleanup
    session.destroy();
  }
}
```

### Integration Checklist

- [ ] Feature detection before API usage
- [ ] Availability status checking
- [ ] User gesture handling for session creation
- [ ] Error handling for all failure modes
- [ ] Session lifecycle management (create/destroy)
- [ ] Resource cleanup on component unmount
- [ ] Logging for debugging and monitoring
- [ ] Fallback strategy for unavailable scenarios

---

### Frequently Asked Questions

**Q: What is the exact API surface for LanguageModel?**
A: The API provides `LanguageModel.availability()`, `LanguageModel.params()`, and `LanguageModel.create()`. Sessions expose `prompt()`, `promptStreaming()`, and `destroy()` methods. See [Chrome Prompt API documentation](https://developer.chrome.com/docs/ai/prompt-api) for complete reference.

**Q: How do I handle the user gesture requirement?**
A: Session creation must occur synchronously within a user gesture handler. If you need async operations, create the session first, then perform async operations:

```typescript
button.addEventListener("click", async () => {
  const session = await LanguageModel.create(); // In gesture context
  const data = await fetchData(); // Async OK after session created
  await session.prompt(`Process: ${data}`);
});
```

**Q: What are the availability status values?**
A: Common values include `"readily-available"`, `"downloadable"`, `"downloading"`, and `"unavailable"`. The exact values may vary by Chrome version. Always check availability before creating sessions.

**Q: Can I use multiple sessions concurrently?**
A: Yes, but resource constraints apply. Each session consumes memory. Implement session pooling or limit concurrent sessions based on device capabilities.

**Q: How do I implement structured output?**
A: The API doesn't natively support structured output. Implement JSON extraction and validation:

```typescript
const response = await session.prompt(`Return JSON: {...}`);
const json = JSON.parse(response.match(/\{[\s\S]*\}/)?.[0] || "{}");
const validated = schema.parse(json);
```

**Q: What's the difference between Prompt API and Summarizer API?**
A: Prompt API is general-purpose, while Summarizer API is optimized specifically for summarization tasks with built-in length controls and formatting options. Use Summarizer API when available for better summarization results.

---

## References and Resources

- [Chrome Built-in AI APIs Documentation](https://developer.chrome.com/docs/ai/built-in-apis)
- [Prompt API Reference](https://developer.chrome.com/docs/ai/prompt-api)
- [Summarizer API Documentation](https://developer.chrome.com/docs/ai/built-in-apis#summarizer_api)
- [Chrome Origin Trials](https://developer.chrome.com/origintrials) - Register for experimental APIs
- [TypeScript Definitions](https://www.npmjs.com/package/@types/dom-chromium-ai) - `@types/dom-chromium-ai`
- [Chrome Status - LanguageModel API](https://chromestatus.com/feature/5134603979063296)

## Conclusion

Chrome's built-in LanguageModel API represents a significant shift toward on-device AI capabilities in web browsers. For developers building browser automation tools, content processing applications, or privacy-sensitive AI features, the API provides a native, zero-cost alternative to cloud-based solutions.

The technical advantages—zero network latency, complete privacy, offline capability, and simplified integration—make it an attractive option for many use cases. While the model's capabilities are more limited than premium cloud models, the architectural benefits often outweigh these limitations for appropriate use cases.

As the API ecosystem continues to evolve with additional specialized APIs (Summarizer, Translator, Writer, etc.) and improved model capabilities, on-device AI will become an increasingly viable option for a broader range of applications.

---

## Related Articles

Continue learning about browser automation and AI:

- **[Multi-Agent Browser Automation Systems](/blogs/03-multi-agent-system)** - Learn how multiple AI agents work together for complex automation
- **[Privacy-First Automation Architecture](/blogs/04-privacy-first-automation)** - Deep dive into privacy-preserving automation design
- **[Model Context Protocol Integration](/blogs/10-mcp-integration)** - Connect external tools and services to your automation
- **[Flexible LLM Provider Management](/blogs/06-flexible-llm-providers)** - Implement hybrid cloud and local AI approach
- **[Visual Scraping Without Code](/blogs/11-scraper-mode-visual-scraping)** - Extract data from web pages with point-and-click
- **[Natural Language Automation](/blogs/02-natural-language-automation)** - Control browsers with plain English commands
- **[Web Scraping and Data Extraction](/blogs/05-web-scraping-data-extraction)** - Advanced data extraction techniques

---

## Real-World Implementation: Onpiste Browser Automation

The technical patterns and best practices discussed in this article are implemented in **Onpiste**, a Chrome extension that leverages Chrome's built-in LanguageModel API for browser automation. Onpiste demonstrates how on-device AI can power sophisticated automation workflows while maintaining complete privacy and zero API costs.

### Technical Implementation

Onpiste integrates Chrome Nano AI through a service layer that implements the patterns we've covered:

```typescript
// Onpiste's NanoAiService implementation
export class NanoAiService {
  async createSession(params: NanoAiParams = {}): Promise<NanoAiSession> {
    // Availability checking with proper error handling
    const availability = await NanoAiService.checkAvailability();

    // User gesture requirement handling
    // Session lifecycle management
    // Resource cleanup patterns
  }

  async generatePageSummary(pageContent: string): Promise<string> {
    // Custom prompt integration
    // Streaming support for real-time UI updates
    // Error recovery and retry logic
  }
}
```

### Architecture Benefits

Onpiste's multi-agent browser automation system benefits from Chrome Nano AI's on-device architecture:

**Privacy-First Automation:**

- All browser automation tasks run entirely on-device
- No data transmission to external services
- Complete privacy for sensitive automation workflows
- Ideal for handling credentials, personal data, and confidential information

**Zero-Cost Operation:**

- No API key management required
- Unlimited automation tasks without cost concerns
- Perfect for high-volume automation scenarios
- No rate limiting or usage tracking

**Offline Capability:**

- Browser automation works without internet connection (after model download)
- Critical for environments with restricted network access
- Consistent performance regardless of network conditions

### Use Cases Enabled

The combination of Chrome Nano AI and browser automation enables several practical applications:

**Content Processing:**

- Page summarization for research and information gathering
- Question answering about web page content
- Content extraction and analysis

**Automation Workflows:**

- Natural language task execution without external API dependencies
- Privacy-sensitive automation (handling personal data, credentials)
- High-frequency automation tasks without cost accumulation

**Hybrid Architecture:**
Onpiste supports both Chrome Nano AI and cloud-based LLM providers, allowing users to choose the appropriate model based on task complexity:

- **Chrome Nano AI**: Simple tasks, privacy-sensitive operations, high-volume automation
- **Cloud Models**: Complex reasoning, advanced planning, sophisticated multi-step workflows

This hybrid approach demonstrates the practical application of the architectural patterns discussed earlier, where on-device AI handles appropriate use cases while cloud models provide additional capabilities when needed.

### Getting Started with Onpiste

To experience Chrome Nano AI in a production browser automation tool:

1. **Install Onpiste** from the [Chrome Web Store](https://chromewebstore.google.com/detail/onpiste/hmojfgaobpbggbfcaijjghjimbbjfnei)
2. **Enable Chrome Nano AI** in Onpiste settings (no API keys required)
3. **Start automating** with natural language commands

Onpiste's implementation serves as a reference for developers looking to integrate Chrome's LanguageModel API into their own applications, demonstrating production-ready patterns for session management, error handling, and resource optimization.
