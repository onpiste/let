"use client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "@/components/ui/accordion";
import { BRAND_CONFIG } from "@/config/brand.config";

export default function FrequentlyQuestions() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-center gap-8 px-4 pt-20 pb-20">
      <h2 className="text-center text-3xl md:text-4xl">
        Frequently asked questions
      </h2>
      <Accordion type="single" collapsible className="w-full">
        {/* <AccordionItem value="item-3">
          <AccordionTrigger className="text-lg hover:no-underline font-normal">
            Is my data private when using {BRAND_CONFIG.name}?
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            Absolutely! {BRAND_CONFIG.name} runs entirely in your local browser. Your credentials,
            browsing data, and automation tasks never leave your machine. There&apos;s no cloud
            processing, no data collection, and no tracking. Your privacy is completely protected.
          </AccordionContent>
        </AccordionItem> */}

        <AccordionItem value="item-5">
          <AccordionTrigger className="text-lg font-normal hover:no-underline">
            How do the AI agents work together?
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            {BRAND_CONFIG.name} uses a sophisticated multi-agent system. The
            Navigator agent handles web interactions like clicking, scrolling,
            and typing. The Planner agent creates task strategies, breaks down
            complex requests, and adjusts plans based on progress. The Validator
            agent ensures tasks are completed correctly. These agents
            communicate through Chrome&apos;s messaging APIs, collaborating to
            accomplish even complex web automation tasks intelligently.
          </AccordionContent>
        </AccordionItem>

        <AccordionItem value="item-6">
          <AccordionTrigger className="text-lg font-normal hover:no-underline">
            Which browsers are supported?
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            {BRAND_CONFIG.name} officially supports Chrome and Microsoft Edge
            browsers. While it may function on other Chromium-based browsers
            (like Brave, Opera, or Arc), we recommend using Chrome or Edge for
            the best experience and guaranteed compatibility. Firefox and Safari
            are not currently supported due to different extension
            architectures.
          </AccordionContent>
        </AccordionItem>

        {/* <AccordionItem value="item-7">
          <AccordionTrigger className="text-lg hover:no-underline font-normal">
            How much does it cost to use {BRAND_CONFIG.name}?
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            The Chrome extension has no subscription fees or hidden costs. You only pay for the
            LLM API usage with your chosen provider. Alternatively, you can use Ollama to run models locally with zero API costs. This
            website offers premium features for users who want enhanced analytics and support.
          </AccordionContent>
        </AccordionItem> */}

        <AccordionItem value="item-8">
          <AccordionTrigger className="text-lg font-normal hover:no-underline">
            What is MCP (Model Context Protocol) support?
          </AccordionTrigger>
          <AccordionContent className="text-base text-muted-foreground">
            {BRAND_CONFIG.name} supports the Model Context Protocol (MCP), an
            open standard that allows AI agents to connect to external tools and
            data sources. With MCP, you can extend
            {BRAND_CONFIG.name}&apos;s capabilities by connecting to databases,
            APIs, file systems, and other services. All connections run locally
            in your browser, maintaining complete privacy and security. You can
            configure MCP servers through the extension settings.
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
