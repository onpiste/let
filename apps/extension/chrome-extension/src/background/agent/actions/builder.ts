import { ActionResult, type AgentContext } from "@src/background/agent/types";
import { z } from "zod";

import { t } from "@cot/extension-i18n";
import { createLogger } from "@cot/extension-logger";

import { Actors, ExecutionState } from "../event/types";
import { wrapUntrustedContent } from "../messages/utils";
import { MAX_CACHE_SIZE } from "../types";
import { type ActionSchema, actionSchemaRegistry } from "./schemas";

const logger = createLogger("Action");

class InvalidInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidInputError";
  }
}

/**
 * An action is a function that takes an input and returns an ActionResult
 */
export class Action {
  constructor(
    private readonly handler: (input: any) => Promise<ActionResult>,
    public readonly schema: ActionSchema,
    // Whether this action has an index argument
    public readonly hasIndex: boolean = false
  ) {}

  async call(input: unknown): Promise<ActionResult> {
    // Validate input before calling the handler
    const schema = this.schema.schema;

    // check if the schema is schema: z.object({}), if so, ignore the input
    const isEmptySchema =
      schema instanceof z.ZodObject &&
      Object.keys(
        (schema as z.ZodObject<Record<string, z.ZodTypeAny>>).shape || {}
      ).length === 0;

    if (isEmptySchema) {
      return await this.handler({});
    }

    const parsedArgs = this.schema.schema.safeParse(input);
    if (!parsedArgs.success) {
      const errorMessage = parsedArgs.error.message;
      throw new InvalidInputError(errorMessage);
    }
    return await this.handler(parsedArgs.data);
  }

  name() {
    return this.schema.name;
  }

  /**
   * Returns the prompt for the action
   * @returns {string} The prompt for the action
   */
  prompt() {
    const schemaShape = (this.schema.schema as z.ZodObject<any>).shape || {};
    const schemaProperties = Object.entries(schemaShape).map(([key, value]) => {
      const zodValue = value as z.ZodTypeAny;
      return `'${key}': {'type': '${zodValue.description}', ${zodValue.isOptional() ? "'optional': true" : "'required': true"}}`;
    });

    const schemaStr =
      schemaProperties.length > 0
        ? `{${this.name()}: {${schemaProperties.join(", ")}}}`
        : `{${this.name()}: {}}`;

    return `${this.schema.description}:\n${schemaStr}`;
  }

  /**
   * Get the index argument from the input if this action has an index
   * @param input The input to extract the index from
   * @returns The index value if found, null otherwise
   */
  getIndexArg(input: unknown): number | null {
    if (!this.hasIndex) {
      return null;
    }
    if (input && typeof input === "object" && "index" in input) {
      return (input as { index: number }).index;
    }
    return null;
  }

  /**
   * Set the index argument in the input if this action has an index
   * @param input The input to update the index in
   * @param newIndex The new index value to set
   * @returns Whether the index was set successfully
   */
  setIndexArg(input: unknown, newIndex: number): boolean {
    if (!this.hasIndex) {
      return false;
    }
    if (input && typeof input === "object") {
      (input as { index: number }).index = newIndex;
      return true;
    }
    return false;
  }
}

// TODO: can not make every action optional, don't know why
function buildDynamicActionSchema(actions: Action[]): z.ZodType {
  let schema = z.object({});
  for (const action of actions) {
    // create a schema for the action, it could be action.schema.schema or null
    // but don't use default: null as it causes issues with Google Generative AI
    const actionSchema = action.schema.schema;
    schema = schema.extend({
      [action.name()]: actionSchema
        .nullable()
        .optional()
        .describe(action.schema.description)
    });
  }
  return schema;
}

export class ActionBuilder {
  private readonly context: AgentContext;

  constructor(context: AgentContext) {
    this.context = context;
  }

  buildDefaultActions() {
    const actions = [];

    const done = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.done.schema>) => {
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          actionSchemaRegistry.done.name
        );

        let fullText = input.text;

        // Auto-retrieve all cached content or specified cache_ids
        if (this.context.structuredCache.size > 0) {
          let cacheEntries: Array<{ id: string; content: string }>;

          if (input.cache_ids && input.cache_ids.length > 0) {
            // Use specific cache IDs if provided
            cacheEntries = input.cache_ids
              .map((id: string) => {
                const item = this.context.structuredCache.get(id);
                return item
                  ? {
                      id: item.id,
                      content:
                        typeof item.content === "string"
                          ? item.content
                          : JSON.stringify(item.content)
                    }
                  : null;
              })
              .filter(
                (item): item is { id: string; content: string } => item !== null
              );
          } else {
            // Auto-include all cached data if no specific IDs provided
            cacheEntries = Array.from(
              this.context.structuredCache.values()
            ).map((item) => ({
              id: item.id,
              content:
                typeof item.content === "string"
                  ? item.content
                  : JSON.stringify(item.content)
            }));
          }

          if (cacheEntries.length > 0) {
            const cachedData = cacheEntries
              .map((entry) => `[${entry.id}]: ${entry.content}`)
              .join("\n\n");
            fullText = `${input.text}\n\n--- Cached Data ---\n${cachedData}`;
          }
        }

        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_OK,
          fullText
        );
        return new ActionResult({
          isDone: true,
          extractedContent: fullText,
          success: input.success
        });
      },
      actionSchemaRegistry.done
    );
    actions.push(done);

    const searchGoogle = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.search_google.schema>
      ) => {
        const context = this.context;
        const intent =
          input.intent || t("act_searchGoogle_start", [input.query]);
        context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_START, intent);

        await context.browserContext.navigateTo(
          `https://www.google.com/search?q=${input.query}`
        );

        const msg2 = t("act_searchGoogle_ok", [input.query]);
        context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg2);
        return new ActionResult({
          extractedContent: msg2,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.search_google
    );
    actions.push(searchGoogle);

    const goToUrl = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.go_to_url.schema>) => {
        const intent = input.intent || t("act_goToUrl_start", [input.url]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        if (input.url === "about:blank") {
          logger.warn("[AgentTab] Navigator go_to_url with about:blank", {
            url: input.url
          });
        }

        await this.context.browserContext.navigateTo(input.url);
        const msg2 = t("act_goToUrl_ok", [input.url]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg2);
        return new ActionResult({
          extractedContent: msg2,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.go_to_url
    );
    actions.push(goToUrl);

    const goBack = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.go_back.schema>) => {
        const intent = input.intent || t("act_goBack_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        await page.goBack();
        const msg2 = t("act_goBack_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg2);
        return new ActionResult({
          extractedContent: msg2,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.go_back
    );
    actions.push(goBack);

    const wait = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.wait.schema>) => {
        const seconds = input.seconds || 3;
        const intent =
          input.intent || t("act_wait_start", [seconds.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        const msg = t("act_wait_ok", [seconds.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.wait
    );
    actions.push(wait);

    // Element Interaction Actions
    const clickElement = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.click_element.schema>
      ) => {
        const intent =
          input.intent || t("act_click_start", [input.index.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        const state = await page.getState();

        const elementNode = state?.selectorMap.get(input.index);
        if (!elementNode) {
          throw new Error(
            t("act_errors_elementNotExist", [input.index.toString()])
          );
        }

        // Check if element is a file uploader
        if (page.isFileUploader(elementNode)) {
          const msg = t("act_click_fileUploader", [input.index.toString()]);
          logger.info(msg);
          return new ActionResult({
            extractedContent: msg,
            includeInMemory: true
          });
        }

        try {
          const initialTabIds =
            await this.context.browserContext.getAllTabIds();
          // Force vision off at runtime.
          // Previous behavior: page.clickElementNode(this.context.options.useVision, elementNode)
          await page.clickElementNode(false, elementNode);
          let msg = t("act_click_ok", [
            input.index.toString(),
            elementNode.getAllTextTillNextClickableElement(2)
          ]);
          logger.info(msg);

          // TODO: could be optimized by chrome extension tab api
          const currentTabIds =
            await this.context.browserContext.getAllTabIds();
          let newTabOpened = false;
          if (currentTabIds.size > initialTabIds.size) {
            const newTabMsg = t("act_click_newTabOpened");
            msg += ` - ${newTabMsg}`;
            logger.info(newTabMsg);
            // find the tab id that is not in the initial tab ids
            const newTabId = Array.from(currentTabIds).find(
              (id) => !initialTabIds.has(id)
            );
            if (newTabId) {
              await this.context.browserContext.switchTab(newTabId);
              newTabOpened = true;
            }
          }
          this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
          return new ActionResult({
            extractedContent: msg,
            includeInMemory: true,
            tabChanged: newTabOpened
          });
        } catch (error) {
          const msg = t("act_errors_elementNoLongerAvailable", [
            input.index.toString()
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            msg
          );
          return new ActionResult({
            error: error instanceof Error ? error.message : String(error)
          });
        }
      },
      actionSchemaRegistry.click_element,
      true
    );
    actions.push(clickElement);

    const inputText = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.input_text.schema>) => {
        const intent =
          input.intent || t("act_inputText_start", [input.index.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        const state = await page.getState();

        const elementNode = state?.selectorMap.get(input.index);
        if (!elementNode) {
          throw new Error(
            t("act_errors_elementNotExist", [input.index.toString()])
          );
        }

        // Force vision off at runtime.
        // Previous behavior: page.inputTextElementNode(this.context.options.useVision, elementNode, input.text)
        await page.inputTextElementNode(false, elementNode, input.text);
        const msg = t("act_inputText_ok", [input.text, input.index.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.input_text,
      true
    );
    actions.push(inputText);

    // Tab Management Actions
    const switchTab = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.switch_tab.schema>) => {
        const intent =
          input.intent || t("act_switchTab_start", [input.tab_id.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        await this.context.browserContext.switchTab(input.tab_id);
        const msg = t("act_switchTab_ok", [input.tab_id.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.switch_tab
    );
    actions.push(switchTab);

    const openTab = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.open_tab.schema>) => {
        const intent = input.intent || t("act_openTab_start", [input.url]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        if (input.url === "about:blank") {
          logger.warn("[AgentTab] Navigator open_tab with about:blank", {
            url: input.url
          });
        }
        await this.context.browserContext.openTab(input.url);
        const msg = t("act_openTab_ok", [input.url]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.open_tab
    );
    actions.push(openTab);

    const closeTab = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.close_tab.schema>) => {
        const intent =
          input.intent || t("act_closeTab_start", [input.tab_id.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        await this.context.browserContext.closeTab(input.tab_id);
        const msg = t("act_closeTab_ok", [input.tab_id.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.close_tab
    );
    actions.push(closeTab);

    // Content Actions
    // TODO: this is not used currently, need to improve on input size
    // const extractContent = new Action(async (input: z.infer<typeof extractContentActionSchema.schema>) => {
    //   const goal = input.goal;
    //   const intent = input.intent || `Extracting content from page`;
    //   this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_START, intent);
    //   const page = await this.context.browserContext.getCurrentPage();
    //   const content = await page.getReadabilityContent();
    //   const promptTemplate = PromptTemplate.fromTemplate(
    //     'Your task is to extract the content of the page. You will be given a page and a goal and you should extract all relevant information around this goal from the page. If the goal is vague, summarize the page. Respond in json format. Extraction goal: {goal}, Page: {page}',
    //   );
    //   const prompt = await promptTemplate.invoke({ goal, page: content.content });

    //   try {
    //     const output = await this.extractorLLM.invoke(prompt);
    //     const msg = `📄  Extracted from page\n: ${output.content}\n`;
    //     return new ActionResult({
    //       extractedContent: msg,
    //       includeInMemory: true,
    //     });
    //   } catch (error) {
    //     logger.error(`Error extracting content: ${error instanceof Error ? error.message : String(error)}`);
    //     const msg =
    //       'Failed to extract content from page, you need to extract content from the current state of the page and store it in the memory. Then scroll down if you still need more information.';
    //     return new ActionResult({
    //       extractedContent: msg,
    //       includeInMemory: true,
    //     });
    //   }
    // }, extractContentActionSchema);
    // actions.push(extractContent);

    // cache content for future use
    const cacheContent = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.cache_content.schema>
      ) => {
        const intent = input.intent || t("act_cache_start", [input.content]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        // Check for duplicate content to avoid redundant caching
        const contentString =
          typeof input.content === "string"
            ? input.content
            : JSON.stringify(input.content);
        for (const [
          existingId,
          existingItem
        ] of this.context.structuredCache.entries()) {
          const existingString =
            typeof existingItem.content === "string"
              ? existingItem.content
              : JSON.stringify(existingItem.content);
          if (contentString === existingString) {
            const msg = t("act_cache_ok_ref", [existingId]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_OK,
              `${msg} (duplicate detected)`
            );
            return new ActionResult({
              extractedContent: wrapUntrustedContent(msg),
              includeInMemory: true
            });
          }
        }

        // Check cache size limit
        if (this.context.structuredCache.size >= MAX_CACHE_SIZE) {
          // Evict oldest entry (LRU)
          const oldestKey = Array.from(this.context.structuredCache.keys())[0];
          this.context.structuredCache.delete(oldestKey);
          logger.debug(
            `Cache size limit reached. Evicted oldest entry: ${oldestKey}`
          );
        }

        // Generate unique cache ID using a counter that never decreases
        const cacheId = `cache_${this.context.nSteps}_${Date.now()}`;

        // Store in structured cache
        this.context.structuredCache.set(cacheId, {
          id: cacheId,
          timestamp: Date.now(),
          content: input.content
        });

        // Return confirmation with reference, not full content
        const rawMsg = t("act_cache_ok_ref", [cacheId]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, rawMsg);

        const msg = wrapUntrustedContent(rawMsg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.cache_content
    );
    actions.push(cacheContent);

    // Scroll to percent
    const scrollToPercent = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.scroll_to_percent.schema>
      ) => {
        const intent = input.intent || t("act_scrollToPercent_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        const page = await this.context.browserContext.getCurrentPage();

        if (input.index) {
          const state = await page.getCachedState();
          const elementNode = state?.selectorMap.get(input.index);
          if (!elementNode) {
            const errorMsg = t("act_errors_elementNotExist", [
              input.index.toString()
            ]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_FAIL,
              errorMsg
            );
            return new ActionResult({ error: errorMsg, includeInMemory: true });
          }
          logger.info(
            `Scrolling to percent: ${input.yPercent} with elementNode: ${elementNode.xpath}`
          );
          await page.scrollToPercent(input.yPercent, elementNode);
        } else {
          await page.scrollToPercent(input.yPercent);
        }
        const msg = t("act_scrollToPercent_ok", [input.yPercent.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.scroll_to_percent
    );
    actions.push(scrollToPercent);

    // Scroll to top
    const scrollToTop = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.scroll_to_top.schema>
      ) => {
        const intent = input.intent || t("act_scrollToTop_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        const page = await this.context.browserContext.getCurrentPage();
        if (input.index) {
          const state = await page.getCachedState();
          const elementNode = state?.selectorMap.get(input.index);
          if (!elementNode) {
            const errorMsg = t("act_errors_elementNotExist", [
              input.index.toString()
            ]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_FAIL,
              errorMsg
            );
            return new ActionResult({ error: errorMsg, includeInMemory: true });
          }
          await page.scrollToPercent(0, elementNode);
        } else {
          await page.scrollToPercent(0);
        }
        const msg = t("act_scrollToTop_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.scroll_to_top
    );
    actions.push(scrollToTop);

    // Scroll to bottom
    const scrollToBottom = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.scroll_to_bottom.schema>
      ) => {
        const intent = input.intent || t("act_scrollToBottom_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        const page = await this.context.browserContext.getCurrentPage();
        if (input.index) {
          const state = await page.getCachedState();
          const elementNode = state?.selectorMap.get(input.index);
          if (!elementNode) {
            const errorMsg = t("act_errors_elementNotExist", [
              input.index.toString()
            ]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_FAIL,
              errorMsg
            );
            return new ActionResult({ error: errorMsg, includeInMemory: true });
          }
          await page.scrollToPercent(100, elementNode);
        } else {
          await page.scrollToPercent(100);
        }
        const msg = t("act_scrollToBottom_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.scroll_to_bottom
    );
    actions.push(scrollToBottom);

    // Scroll to previous page
    const previousPage = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.previous_page.schema>
      ) => {
        const intent = input.intent || t("act_previousPage_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        const page = await this.context.browserContext.getCurrentPage();

        if (input.index) {
          const state = await page.getCachedState();
          const elementNode = state?.selectorMap.get(input.index);
          if (!elementNode) {
            const errorMsg = t("act_errors_elementNotExist", [
              input.index.toString()
            ]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_FAIL,
              errorMsg
            );
            return new ActionResult({ error: errorMsg, includeInMemory: true });
          }

          // Check if element is already at top of its scrollable area
          try {
            const [elementScrollTop] =
              await page.getElementScrollInfo(elementNode);
            if (elementScrollTop === 0) {
              const msg = t("act_errors_alreadyAtTop", [
                input.index.toString()
              ]);
              this.context.emitEvent(
                Actors.NAVIGATOR,
                ExecutionState.ACT_OK,
                msg
              );
              return new ActionResult({
                extractedContent: msg,
                includeInMemory: true
              });
            }
          } catch (error) {
            // If we can't get scroll info, let the scrollToPreviousPage method handle it
            logger.warning(
              `Could not get element scroll info: ${error instanceof Error ? error.message : String(error)}`
            );
          }

          await page.scrollToPreviousPage(elementNode);
        } else {
          // Check if page is already at top
          const [initialScrollY] = await page.getScrollInfo();
          if (initialScrollY === 0) {
            const msg = t("act_errors_pageAlreadyAtTop");
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_OK,
              msg
            );
            return new ActionResult({
              extractedContent: msg,
              includeInMemory: true
            });
          }

          await page.scrollToPreviousPage();
        }
        const msg = t("act_previousPage_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.previous_page
    );
    actions.push(previousPage);

    // Scroll to next page
    const nextPage = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.next_page.schema>) => {
        const intent = input.intent || t("act_nextPage_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );
        const page = await this.context.browserContext.getCurrentPage();

        if (input.index) {
          const state = await page.getCachedState();
          const elementNode = state?.selectorMap.get(input.index);
          if (!elementNode) {
            const errorMsg = t("act_errors_elementNotExist", [
              input.index.toString()
            ]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_FAIL,
              errorMsg
            );
            return new ActionResult({ error: errorMsg, includeInMemory: true });
          }

          // Check if element is already at bottom of its scrollable area
          try {
            const [elementScrollTop, elementClientHeight, elementScrollHeight] =
              await page.getElementScrollInfo(elementNode);
            if (elementScrollTop + elementClientHeight >= elementScrollHeight) {
              const msg = t("act_errors_alreadyAtBottom", [
                input.index.toString()
              ]);
              this.context.emitEvent(
                Actors.NAVIGATOR,
                ExecutionState.ACT_OK,
                msg
              );
              return new ActionResult({
                extractedContent: msg,
                includeInMemory: true
              });
            }
          } catch (error) {
            // If we can't get scroll info, let the scrollToNextPage method handle it
            logger.warning(
              `Could not get element scroll info: ${error instanceof Error ? error.message : String(error)}`
            );
          }

          await page.scrollToNextPage(elementNode);
        } else {
          // Check if page is already at bottom
          const [
            initialScrollY,
            initialVisualViewportHeight,
            initialScrollHeight
          ] = await page.getScrollInfo();
          if (
            initialScrollY + initialVisualViewportHeight >=
            initialScrollHeight
          ) {
            const msg = t("act_errors_pageAlreadyAtBottom");
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_OK,
              msg
            );
            return new ActionResult({
              extractedContent: msg,
              includeInMemory: true
            });
          }

          await page.scrollToNextPage();
        }
        const msg = t("act_nextPage_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.next_page
    );
    actions.push(nextPage);

    // Scroll to text
    const scrollToText = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.scroll_to_text.schema>
      ) => {
        const intent =
          input.intent ||
          t("act_scrollToText_start", [input.text, input.nth.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        try {
          const scrolled = await page.scrollToText(input.text, input.nth);
          const msg = scrolled
            ? t("act_scrollToText_ok", [input.text, input.nth.toString()])
            : t("act_scrollToText_notFound", [
                input.text,
                input.nth.toString()
              ]);
          this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
          return new ActionResult({
            extractedContent: msg,
            includeInMemory: true
          });
        } catch (error) {
          const msg = t("act_scrollToText_failed", [
            error instanceof Error ? error.message : String(error)
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            msg
          );
          return new ActionResult({ error: msg, includeInMemory: true });
        }
      },
      actionSchemaRegistry.scroll_to_text
    );
    actions.push(scrollToText);

    // Keyboard Actions
    const sendKeys = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.send_keys.schema>) => {
        const intent = input.intent || t("act_sendKeys_start", [input.keys]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        await page.sendKeys(input.keys);
        const msg = t("act_sendKeys_ok", [input.keys]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.send_keys
    );
    actions.push(sendKeys);

    // Get all options from a native dropdown
    const getDropdownOptions = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.get_dropdown_options.schema>
      ) => {
        const intent =
          input.intent ||
          t("act_getDropdownOptions_start", [input.index.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        const state = await page.getState();

        const elementNode = state?.selectorMap.get(input.index);
        if (!elementNode) {
          const errorMsg = t("act_errors_elementNotExist", [
            input.index.toString()
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            errorMsg
          );
          return new ActionResult({
            error: errorMsg,
            includeInMemory: true
          });
        }

        try {
          // Use the existing getDropdownOptions method
          const options = await page.getDropdownOptions(input.index);

          if (options && options.length > 0) {
            // Format options for display
            const formattedOptions: string[] = options.map((opt) => {
              // Encoding ensures AI uses the exact string in select_dropdown_option
              const encodedText = JSON.stringify(opt.text);
              return `${opt.index}: text=${encodedText}`;
            });

            let msg = formattedOptions.join("\n");
            msg += `\n${t("act_getDropdownOptions_useExactText")}`;
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_OK,
              t("act_getDropdownOptions_ok", [options.length.toString()])
            );
            return new ActionResult({
              extractedContent: msg,
              includeInMemory: true
            });
          }

          // This code should not be reached as getDropdownOptions throws an error when no options found
          // But keeping as fallback
          const msg = t("act_getDropdownOptions_noOptions");
          this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
          return new ActionResult({
            extractedContent: msg,
            includeInMemory: true
          });
        } catch (error) {
          const errorMsg = t("act_getDropdownOptions_failed", [
            error instanceof Error ? error.message : String(error)
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            errorMsg
          );
          return new ActionResult({
            error: errorMsg,
            includeInMemory: true
          });
        }
      },
      actionSchemaRegistry.get_dropdown_options,
      true
    );
    actions.push(getDropdownOptions);

    // Select dropdown option for interactive element index by the text of the option you want to select'
    const selectDropdownOption = new Action(
      async (
        input: z.infer<
          typeof actionSchemaRegistry.select_dropdown_option.schema
        >
      ) => {
        const intent =
          input.intent ||
          t("act_selectDropdownOption_start", [
            input.text,
            input.index.toString()
          ]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        const state = await page.getState();

        const elementNode = state?.selectorMap.get(input.index);
        if (!elementNode) {
          const errorMsg = t("act_errors_elementNotExist", [
            input.index.toString()
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            errorMsg
          );
          return new ActionResult({
            error: errorMsg,
            includeInMemory: true
          });
        }

        // Validate that we're working with a select element
        if (
          !elementNode.tagName ||
          elementNode.tagName.toLowerCase() !== "select"
        ) {
          const errorMsg = t("act_selectDropdownOption_notSelect", [
            input.index.toString(),
            elementNode.tagName || "unknown"
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            errorMsg
          );
          return new ActionResult({
            error: errorMsg,
            includeInMemory: true
          });
        }

        logger.debug(
          `Attempting to select '${input.text}' using xpath: ${elementNode.xpath}`
        );

        try {
          const result = await page.selectDropdownOption(
            input.index,
            input.text
          );
          const msg = t("act_selectDropdownOption_ok", [
            input.text,
            input.index.toString()
          ]);
          this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
          return new ActionResult({
            extractedContent: result,
            includeInMemory: true
          });
        } catch (error) {
          const errorMsg = t("act_selectDropdownOption_failed", [
            error instanceof Error ? error.message : String(error)
          ]);
          this.context.emitEvent(
            Actors.NAVIGATOR,
            ExecutionState.ACT_FAIL,
            errorMsg
          );
          return new ActionResult({
            error: errorMsg,
            includeInMemory: true
          });
        }
      },
      actionSchemaRegistry.select_dropdown_option,
      true
    );
    actions.push(selectDropdownOption);

    // Go Forward Action
    const goForward = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.go_forward.schema>) => {
        const intent = input.intent || t("act_goForward_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        await page.goForward();

        const msg = t("act_goForward_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.go_forward
    );
    actions.push(goForward);

    // Refresh Page Action
    const refreshPage = new Action(
      async (
        input: z.infer<typeof actionSchemaRegistry.refresh_page.schema>
      ) => {
        const intent = input.intent || t("act_refreshPage_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        await page.refreshPage();

        const msg = t("act_refreshPage_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.refresh_page
    );
    actions.push(refreshPage);

    // Press Key Action
    const pressKey = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.press_key.schema>) => {
        const intent = input.intent || t("act_pressKey_start", [input.key]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        await page.sendKeys(input.key);

        const msg = t("act_pressKey_ok", [input.key]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.press_key
    );
    actions.push(pressKey);

    // Scroll By Action
    const scrollBy = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.scroll_by.schema>) => {
        const intent =
          input.intent || t("act_scrollBy_start", [input.y.toString()]);
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();

        if (input.index) {
          const state = await page.getCachedState();
          const elementNode = state?.selectorMap.get(input.index);
          if (!elementNode) {
            const errorMsg = t("act_errors_elementNotExist", [
              input.index.toString()
            ]);
            this.context.emitEvent(
              Actors.NAVIGATOR,
              ExecutionState.ACT_FAIL,
              errorMsg
            );
            return new ActionResult({ error: errorMsg, includeInMemory: true });
          }
          await page.scrollBy(input.y, elementNode);
        } else {
          await page.scrollBy(input.y);
        }

        const msg = t("act_scrollBy_ok", [input.y.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.scroll_by
    );
    actions.push(scrollBy);

    // Get Tabs Action
    const getTabs = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.get_tabs.schema>) => {
        const intent = input.intent || t("act_getTabs_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const tabs = await this.context.browserContext.getTabInfos();
        const tabsInfo = tabs
          .map((tab) => `Tab ${tab.id}: ${tab.title} (${tab.url})`)
          .join("\n");

        const msg = t("act_getTabs_ok", [tabs.length.toString()]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: `${msg}\n${tabsInfo}`,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.get_tabs
    );
    actions.push(getTabs);

    // Get URL Action
    const getUrl = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.get_url.schema>) => {
        const intent = input.intent || t("act_getUrl_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        const url = page.url();

        const msg = t("act_getUrl_ok", [url]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.get_url
    );
    actions.push(getUrl);

    // Get Title Action
    const getTitle = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.get_title.schema>) => {
        const intent = input.intent || t("act_getTitle_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        const title = await page.title();

        const msg = t("act_getTitle_ok", [title]);
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.get_title
    );
    actions.push(getTitle);

    // Screenshot Action
    const screenshot = new Action(
      async (input: z.infer<typeof actionSchemaRegistry.screenshot.schema>) => {
        const intent = input.intent || t("act_screenshot_start");
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_START,
          intent
        );

        const page = await this.context.browserContext.getCurrentPage();
        await page.takeScreenshot(input.fullPage);

        const msg = t("act_screenshot_ok");
        this.context.emitEvent(Actors.NAVIGATOR, ExecutionState.ACT_OK, msg);
        return new ActionResult({
          extractedContent: msg,
          includeInMemory: true
        });
      },
      actionSchemaRegistry.screenshot
    );
    actions.push(screenshot);

    return actions;
  }
}
