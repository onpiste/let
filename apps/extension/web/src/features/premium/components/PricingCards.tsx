"use client";
import { Check } from "lucide-react";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PriceActions } from "@/features/premium/components/PriceActions";
import {
  generatePlanCards,
  type PeriodType,
  PLAN_PRICING,
  type PlanCardData,
} from "../config/pricing.config";

// Generate plan data from configuration, avoid hardcoding
const plans = generatePlanCards();

function PricingCards() {
  const periods: PeriodType[] = ["monthly", "yearly"];

  return (
    <div className="mx-auto max-w-[1280px] flex flex-col justify-center px-4 gap-8 py-20">
      <h2 className="text-3xl md:text-4xl  text-center">Always a pricing plan that fits</h2>

      <div className="w-full">
        <Tabs defaultValue="yearly" className="w-full">
          <div className="flex justify-center mb-8">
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
              <div className="grid md:grid-cols-3 gap-4">
                {plans[period].map((plan: PlanCardData) => (
                  <Card
                    key={plan.name}
                    className={`flex flex-col shadow-none relative ${
                      plan.isPopular ? "border-2 border-blue-500" : "border"
                    }`}
                  >
                    {plan.isPopular && (
                      <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                        <span className="bg-blue-500 text-white px-4 py-1 rounded-full text-xs font-semibold">
                          Most Popular
                        </span>
                      </div>
                    )}
                    <CardHeader>
                      <div className="flex flex-col justify-between gap-5">
                        <div className="flex gap-2 items-center">
                          <h3 className="text-xl ">{plan.name}</h3>
                          {plan.icon && <span className="text-2xl">{plan.icon}</span>}
                          {plan.savings && (
                            <span className="bg-blue-100 text-blue-600 px-3 py-1 rounded-full text-xs">
                              {plan.savings}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col gap-2">
                          <div className="flex items-baseline gap-2">
                            <span className="text-4xl ">${plan.price}</span>
                            {period === "yearly" && plan.price !== "0" && (
                              <span className="text-xl text-gray-400 line-through">
                                ${PLAN_PRICING[plan.name].monthly}
                              </span>
                            )}
                          </div>
                          <span className="text-sm text-gray-500">per month</span>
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
                          <li key={feature} className="flex items-center text-base">
                            <Check className="h-5 w-5 text-green-500 mr-2 flex-shrink-0" />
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
