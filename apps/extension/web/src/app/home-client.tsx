"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect } from "react";
import FeatureSections from "@/features/landingPage/FeatureSections";

import FrequentlyQuestions from "@/features/landingPage/FrequentlyQuestions";
import HeroSection from "@/features/landingPage/HeroSection";
import TargetUsersSection from "@/features/landingPage/TargetUsersSection";
// import UserComments from "@/features/landingPage/UserComments";
import PricingCards from "@/features/premium/components/PricingCards";

export default function HomeClient() {
  const { data: session, status } = useSession();
  const router = useRouter();

  // Redirect authenticated users to dashboard page
  useEffect(() => {
    if (status === "authenticated" && session) {
      router.push("/dashboard");
    }
  }, [status, session, router]);

  return (
    <div className="relative text-lg leading-8">
      {/* Section 1: HeroSection - White background */}
      <section className="w-full bg-white dark:bg-background">
        <div className="mx-auto max-w-[1280px]">
          <HeroSection />
        </div>
      </section>

      {/* Section 2: TargetUsersSection - Gray background */}
      <section className="w-full bg-gray-200 dark:bg-gray-800">
        <div className="mx-auto max-w-[1280px]">
          <TargetUsersSection />
        </div>
      </section>

      {/* Section 3: FeatureSections - White background */}
      <section className="w-full bg-white dark:bg-background">
        <div className="mx-auto max-w-[1280px]">
          <FeatureSections />
        </div>
      </section>

      {/* <UserComments /> */}

      {/* Section 4: PricingCards - Gray background */}
      <section className="w-full bg-gray-200 dark:bg-gray-800">
        <div className="mx-auto max-w-[1280px]">
          <PricingCards />
        </div>
      </section>

      {/* Section 5: FrequentlyQuestions - White background */}
      <section className="w-full bg-white dark:bg-background">
        <div className="mx-auto max-w-[1280px]">
          <FrequentlyQuestions />
        </div>
      </section>
    </div>
  );
}
