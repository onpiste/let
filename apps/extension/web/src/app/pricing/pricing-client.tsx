"use client";
// import PricingTable from "@/features/premium/components/PriceTable";
import PricingCards from "@/features/premium/components/PricingCards";

export default function PricingClient() {
  return (
    <div className="mx-auto max-w-[1280px]">
      <PricingCards />
      {/* <PricingTable /> */}
    </div>
  );
}
