"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Check, Code2, LineChart, Sparkles, Store } from "lucide-react";

import { cn } from "@cot/extension-ui/lib/utils";

interface TargetUser {
  icon: React.ReactNode;
  title: string;
  description: string;
  useCases: string[];
  iconColor: string;
  iconBgColor: string;
}

const targetUsers: TargetUser[] = [
  {
    icon: <Code2 className="h-6 w-6" />,
    title: "Developers",
    description:
      "Developers and tech professionals who need complex web automation tasks",
    useCases: [
      "Automate E2E testing workflows",
      "Scrape and extract API data from websites"
    ],
    iconColor: "text-blue-600 dark:text-blue-400",
    iconBgColor: "bg-blue-100 dark:bg-blue-900/30"
  },
  {
    icon: <LineChart className="h-6 w-6" />,
    title: "Business Analysts",
    description:
      "Business analysts and operations staff who need repetitive web operations",
    useCases: ["Monitor competitor pricing daily"],
    iconColor: "text-green-600 dark:text-green-400",
    iconBgColor: "bg-green-100 dark:bg-green-900/30"
  },
  {
    icon: <Store className="h-6 w-6" />,
    title: "Business Owners",
    description:
      "Small business owners who need to automate daily business processes",
    useCases: [
      "Manage e-commerce inventory across platforms",
      "Collect customer feedback automatically"
    ],
    iconColor: "text-purple-600 dark:text-purple-400",
    iconBgColor: "bg-purple-100 dark:bg-purple-900/30"
  },
  {
    icon: <Sparkles className="h-6 w-6" />,
    title: "AI Enthusiasts",
    description:
      "AI tool enthusiasts seeking privacy-first alternatives to commercial tools",
    useCases: [
      "Run local AI automation with privacy",
      "Experiment with multi-agent workflows"
    ],
    iconColor: "text-orange-600 dark:text-orange-400",
    iconBgColor: "bg-orange-100 dark:bg-orange-900/30"
  }
];

function TargetUsersSection() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-16 px-4 py-20">
      {/* Header Section */}
      <div className="mx-auto max-w-3xl space-y-4 text-center">
        <h2 className="text-4xl text-foreground md:text-5xl">
          Who Uses Onpiste?
        </h2>
        <p className="text-lg text-muted-foreground">
          Trusted by professionals across industries
        </p>
      </div>

      {/* Users Grid */}
      <div className="grid w-full grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {targetUsers.map((user, index) => (
          <Card
            key={`${index} + ${user.title}`}
            className="flex flex-col transition-shadow duration-300 hover:shadow-lg"
          >
            <CardHeader className="flex flex-col items-center space-y-4 pb-4 text-center">
              {/* Icon with colored background */}
              <div
                className={cn(
                  "rounded-full p-3 flex items-center justify-center",
                  user.iconBgColor
                )}
              >
                <div className={user.iconColor}>{user.icon}</div>
              </div>
              <h3 className="text-xl font-semibold text-foreground">
                {user.title}
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {user.description}
              </p>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="space-y-2">
                <p className="mb-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  Use Cases:
                </p>
                <ul className="space-y-2">
                  {user.useCases.map((useCase, idx) => (
                    <li
                      key={idx + useCase}
                      className="flex items-start gap-2 text-sm"
                    >
                      <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-green-500" />
                      <span className="text-foreground">{useCase}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default TargetUsersSection;
