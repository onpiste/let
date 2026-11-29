"use client";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PriceActions } from "@/features/premium/components/PriceActions";
import { Check } from "lucide-react";

import {
  generatePlanCards,
  type PeriodType,
  PLAN_PRICING,
  type PlanCardData
} from "../config/pricing.config";

// Generate plan data from configuration, avoid hardcoding
const plans = generatePlanCards();

function PricingCards() {
  const periods: PeriodType[] = ["monthly", "yearly"];

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col justify-center gap-8 px-4 py-20">
      <h2 className="text-center text-3xl md:text-4xl">
        Always a pricing plan that fits
      </h2>

      <div className="w-full">
        <Tabs defaultValue="yearly" className="w-full">
          <div className="mb-8 flex justify-center">
            <TabsList>
              {periods.map((period) => (
                <TabsTrigger key={period} value={period} className="capitalize">
                  {period}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {periods.map((period) => (
            <TabsContent key={period} value={period}>
              <div className="grid gap-4 md:grid-cols-3">
                {plans[period].map((plan: PlanCardData) => (
                  <Card
                    key={plan.name}
                    className={`relative flex flex-col shadow-none ${
                      plan.isPopular ? "border-2 border-blue-500" : "border"
                    }`}
                  >
                    {plan.isPopular && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                        <span className="rounded-full bg-blue-500 px-4 py-1 text-xs font-semibold text-white">
                          Most Popular
                        </span>
                      </div>
                    )}
                    <CardHeader>
                      <div className="flex flex-col justify-between gap-5">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xl">{plan.name}</h3>
                          {plan.icon && (
                            <span className="text-2xl">{plan.icon}</span>
                          )}
                          {plan.savings && (
                            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs text-blue-600">
                              {plan.savings}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col gap-2">
                          <div className="flex items-baseline gap-2">
                            <span className="text-4xl">${plan.price}</span>
                            {period === "yearly" && plan.price !== "0" && (
                              <span className="text-xl text-gray-400 line-through">
                                ${PLAN_PRICING[plan.name].monthly}
                              </span>
                            )}
                          </div>
                          <span className="text-sm text-gray-500">
                            per month
                          </span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <PriceActions
                        plan={plan.name}
                        isPopular={plan.isPopular}
                        buttonText={plan.buttonText}
                        period={period}
                      />
                    </CardContent>
                    <CardFooter className="flex">
                      <ul className="flex flex-col gap-3">
                        {plan.features.map((feature: string) => (
                          <li
                            key={feature}
                            className="flex items-center text-base"
                          >
                            <Check className="mr-2 h-5 w-5 flex-shrink-0 text-green-500" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </CardFooter>
                  </Card>
                ))}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  );
}

export default PricingCards;
