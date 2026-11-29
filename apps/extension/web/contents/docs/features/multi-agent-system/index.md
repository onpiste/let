---
title: Multi-Agent System
description: Understanding how OnPiste's AI agents work together
---

# Multi-Agent System

OnPiste uses a sophisticated multi-agent architecture where specialized AI agents collaborate to accomplish complex web automation tasks.

## The Three Agents

### 🧭 Navigator Agent

**Role**: Web Interaction Handler

The Navigator is responsible for all direct interactions with web pages:

- **Clicking** buttons, links, and elements
- **Typing** into input fields and text areas
- **Scrolling** to find elements
- **Extracting** information from the page
- **Navigating** between pages

**Recommended Models**:

- Claude Haiku 3.5 (fast, cost-effective)
- Gemini 2.5 Flash (very fast, cheap)
- GPT-4o-mini (good balance)

### 🎯 Planner Agent

**Role**: Strategy & Decision Making

The Planner creates and adjusts high-level strategies:

- **Analyzes** task requirements
- **Creates** step-by-step plans
- **Adapts** when obstacles are encountered
- **Decides** next actions based on progress
- **Validates** if tasks are on track

**Recommended Models**:

- Claude Sonnet 4 (best reasoning)
- GPT-4o (strong performance)
- Claude Haiku (cost-effective alternative)

### ✅ Validator Agent

**Role**: Quality Assurance

The Validator ensures tasks complete successfully:

- **Verifies** task completion
- **Checks** for errors
- **Confirms** data accuracy
- **Triggers** corrections if needed

## How They Work Together

### 1. Task Initiation

When you submit a task, the **Planner** receives it first:

```
User: "Find portable Bluetooth speakers on Amazon under $50"

Planner analyzes:
- Goal: Find products matching criteria
- Website: Amazon
- Constraints: Price < $50, Type = Bluetooth speakers, Portable
- Steps needed: Navigate → Search → Filter → Extract
```

### 2. Strategy Creation

The Planner breaks down the task into executable steps:

```
Plan:
1. Navigate to Amazon.com
2. Search for "portable bluetooth speakers"
3. Apply price filter (max $50)
4. Extract product information
5. Present results to user
```

### 3. Execution

The **Navigator** executes each step:

```
Step 1: Navigating to Amazon.com
  → Opening URL
  → Waiting for page load
  → Confirming successful load

Step 2: Searching for products
  → Locating search box
  → Typing search query
  → Clicking search button
  → Waiting for results
```

### 4. Adaptation

If the Navigator encounters obstacles, the Planner adapts:

```
Issue: Price filter not visible

Planner adjusts:
- New Step 3a: Scroll to filters section
- New Step 3b: Expand price filter menu
- Continue with original Step 3: Apply filter
```

### 5. Validation

The **Validator** checks results:

```
Validator checks:
- Were products found? ✅ Yes
- Are they under $50? ✅ All match
- Are they Bluetooth speakers? ✅ Confirmed
- Are they portable? ✅ Verified

Result: Task completed successfully
```

## Communication Protocol

Agents communicate through Chrome's messaging system:

```typescript
// Planner → Navigator
{
  type: "EXECUTE_ACTION",
  action: "click",
  target: "button#search-submit",
  context: "Searching for products"
}

// Navigator → Planner
{
  type: "ACTION_RESULT",
  success: true,
  data: { resultsFound: 24 },
  nextStepRecommendation: "Apply filters"
}
```

## Agent Coordination Examples

### Example 1: Search and Extract

```
User: "Search for 'best wireless headphones' on Amazon and extract the top 5 product names and prices"

Planner:
1. Navigate to Amazon
2. Enter search query
3. Extract product names
4. Extract prices
5. Format results

Navigator executes each step, reporting back progress

Validator:
- Confirms data extraction success
- Verifies data quality
```

### Example 2: Price Comparison

```
User: "Compare price of iPhone 15 on Amazon and Best Buy"

Planner:
1. Visit Amazon, search iPhone 15, get price
2. Visit Best Buy, search iPhone 15, get price
3. Compare prices, present results

Navigator handles navigation and extraction

Planner adapts if:
- Product not found → Search with alternative terms
- Multiple variants → Clarify with user
- Page layout changed → Update selectors
```

### Example 3: Research Task

```
User: "Research top 3 project management tools and compare features"

Planner:
1. Search for "best project management tools 2025"
2. Identify top 3 from results
3. Visit each tool's website
4. Extract key features
5. Create comparison

Navigator:
- Executes searches
- Navigates to sites
- Extracts information
- Compiles data

Validator:
- Ensures data completeness
- Verifies feature accuracy
```

## Optimizing Agent Performance

### Choose the Right Models

**Performance Priority**:

- Planner: Claude Sonnet 4 (superior reasoning)
- Navigator: Claude Haiku 3.5 (fast execution)

**Cost Priority**:

- Planner: GPT-4o or Claude Haiku
- Navigator: Gemini Flash or GPT-4o-mini

**Privacy Priority** (Local):

- Both: Qwen3-30B via Ollama (runs offline)

### Model Configuration Tips

1. **Planner needs reasoning** - Use more capable models
2. **Navigator needs speed** - Use faster, lighter models
3. **Balance cost vs performance** - Mix and match
4. **Test different combinations** - Find what works for your use case

### Prompt Engineering for Local Models

When using Ollama or local models:

**❌ Vague Prompts**:

```
"Get me some speakers"
```

**✅ Specific Prompts**:

```
"Go to Amazon.com, search for 'portable bluetooth speakers',
apply price filter $0-$50, and extract the top 5 products
with their names, prices, and ratings"
```

## Advanced Features

### Context Awareness

Agents maintain context across interactions:

```
User: "Find iPhone 15 Pro on Amazon"
[Agent completes task]

User: "What about the Max version?"
[Agent understands context, searches for Pro Max]
```

### Error Recovery

Agents can recover from errors:

```
Navigator: "Element not found"
Planner: "Try alternative selector"
Navigator: "Success with alternative"
```

### Learning from Feedback

Agents improve through conversation:

```
User: "That's not what I wanted"
Planner: "Let me clarify - would you like me to..."
User: "Yes, exactly"
Planner: "Adjusting strategy..."
```

## Monitoring Agent Activity

In the OnPiste side panel, you can see:

- **Current Agent**: Which agent is active
- **Current Action**: What it's doing
- **Progress**: Step completion
- **Decisions**: Planning choices made

This transparency helps you understand what's happening and intervene if needed.

## Limitations & Considerations

### What Agents Handle Well:

- ✅ Standard web navigation
- ✅ Data extraction
- ✅ Text input and interaction
- ✅ Multi-step workflows

### What Can Be Challenging:

- ❌ Heavy JavaScript SPAs
- ❌ CAPTCHAs (requires manual intervention)
- ❌ Sites with aggressive anti-bot measures
- ❌ Dynamic content that changes rapidly

## Future Enhancements

Planned improvements to the multi-agent system:

- **Memory Agent**: Long-term context retention
- **Scheduling Agent**: Time-based automation
- **Collaboration Agent**: Multi-tab coordination
- **Learning Agent**: Improve from past executions

## Learn More

- [LLM Configuration](/docs/features/llm-configuration)
- [Task Automation](/docs/features/task-automation)
- [Quick Start Guide](/docs/getting-started/quick-start-guide)
