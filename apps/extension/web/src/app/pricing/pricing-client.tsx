"use client";
// import PricingTable from "@/features/premium/components/PriceTable";
import PricingCards from "@/features/premium/components/PricingCards";

export default function PricingClient() {
  return (
    <div className="max-w-[1280px] mx-auto">
      <PricingCards />
      {/* <PricingTable /> */}
    </div>
  );
}
